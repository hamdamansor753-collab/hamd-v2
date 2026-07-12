/**
 * lib/stock-movement-service.ts
 *
 * ⭐ THE single entry point for changing inventory. No other code in this
 * app is allowed to write to StockMovement or StockBalance directly.
 * See spec kit 02-stock-ledger-architecture.md for the full rationale.
 */
import { prisma } from './client';
import type { Prisma } from '@prisma/client';

export type MovementType =
  | 'PURCHASE_IN'
  | 'SALE_OUT'
  | 'RETURN_IN'
  | 'RETURN_OUT'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT'
  | 'INITIAL_STOCK';

const OUTBOUND_TYPES: MovementType[] = ['SALE_OUT', 'TRANSFER_OUT', 'ADJUSTMENT_OUT', 'RETURN_OUT'];

export class InsufficientStockError extends Error {
  constructor(productId: string, available: number, requested: number) {
    super(`Insufficient stock for product ${productId}: available=${available}, requested=${requested}`);
    this.name = 'InsufficientStockError';
  }
}

export interface CreateMovementInput {
  tenantId: string;
  productId: string;
  warehouseId: string;
  locationId?: string;
  batchId?: string;
  type: MovementType;
  quantity: number; // always positive; direction comes from `type`
  unitCost: number;
  referenceType: string; // e.g. "SalesInvoice", "PurchaseInvoice", "StockCount"
  referenceId: string; // idempotency key alongside tenantId/type/productId
  performedByUserId: string;
  notes?: string;
}

/**
 * Records a single stock movement atomically:
 *  1. (if outbound) locks the relevant balance row and checks availability
 *  2. inserts the immutable StockMovement row (idempotent per
 *     tenantId+referenceType+referenceId+productId+type — safe to retry)
 *  3. upserts the StockBalance cache row
 *  4. writes an AuditLog entry
 *
 * Throws InsufficientStockError if an outbound movement would take the
 * balance negative — callers must roll back any invoice/transaction that
 * depends on this succeeding.
 */
export async function recordMovement(input: CreateMovementInput) {
  return prisma.$transaction(async (tx) => {
    const isOutbound = OUTBOUND_TYPES.includes(input.type);

    if (isOutbound) {
      // Row-level lock via raw SQL FOR UPDATE prevents two concurrent
      // sales of the same product/warehouse from both reading a
      // stale balance and both succeeding (classic race condition).
      const rows = await tx.$queryRaw<{ quantity: Prisma.Decimal }[]>`
        SELECT quantity FROM "StockBalance"
        WHERE "tenantId" = ${input.tenantId}
          AND "productId" = ${input.productId}
          AND "warehouseId" = ${input.warehouseId}
          AND "batchId" IS NOT DISTINCT FROM ${input.batchId ?? null}
        FOR UPDATE
      `;
      const available = rows[0] ? Number(rows[0].quantity) : 0;
      if (available < input.quantity) {
        throw new InsufficientStockError(input.productId, available, input.quantity);
      }
    }

    // Idempotent insert: if this exact movement was already recorded
    // (e.g. a retried offline-sync request), skip re-applying it rather
    // than double-counting.
    const existing = await tx.stockMovement.findUnique({
      where: {
        tenantId_referenceType_referenceId_productId_type: {
          tenantId: input.tenantId,
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          productId: input.productId,
          type: input.type,
        },
      },
    });
    if (existing) {
      return existing;
    }

    const movement = await tx.stockMovement.create({
      data: {
        tenantId: input.tenantId,
        productId: input.productId,
        warehouseId: input.warehouseId,
        locationId: input.locationId,
        batchId: input.batchId,
        type: input.type,
        quantity: input.quantity,
        unitCost: input.unitCost,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        performedByUserId: input.performedByUserId,
        notes: input.notes,
      },
    });

    const signedDelta = isOutbound ? -input.quantity : input.quantity;
    await tx.stockBalance.upsert({
      where: {
        tenantId_productId_warehouseId_batchId: {
          tenantId: input.tenantId,
          productId: input.productId,
          warehouseId: input.warehouseId,
          batchId: input.batchId ?? null,
        },
      },
      create: {
        tenantId: input.tenantId,
        productId: input.productId,
        warehouseId: input.warehouseId,
        batchId: input.batchId,
        quantity: signedDelta,
        lastMovementId: movement.id,
      },
      update: {
        quantity: { increment: signedDelta },
        lastMovementId: movement.id,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: input.tenantId,
        userId: input.performedByUserId,
        action: 'stock_movement.create',
        entityType: 'StockMovement',
        entityId: movement.id,
        afterValue: { ...input, quantity: String(input.quantity) },
      },
    });

    return movement;
  });
}

/** Read-side helper — always derives from StockBalance (the cache), never
 *  from summing StockMovement on every request (too slow at scale). A
 *  nightly reconciliation job should periodically verify StockBalance
 *  matches SUM(StockMovement) and alert on drift — not implemented yet,
 *  tracked as a Phase 1 follow-up. */
export async function getAvailableBalance(
  tenantId: string,
  productId: string,
  warehouseId: string,
  batchId?: string
): Promise<number> {
  const row = await prisma.stockBalance.findUnique({
    where: {
      tenantId_productId_warehouseId_batchId: {
        tenantId,
        productId,
        warehouseId,
        batchId: batchId ?? null,
      },
    },
  });
  return row ? Number(row.quantity) : 0;
}
