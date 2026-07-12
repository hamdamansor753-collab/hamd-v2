/**
 * src/app/api/products/route.ts
 *
 * Reference implementation for the tenant-isolation pattern EVERY future
 * API route must follow:
 *   1. requireScopedSession() — tenantId comes ONLY from the verified
 *      session, never from the request body/query string.
 *   2. scope.where(...) / scope.data(...) on every Prisma call.
 *   3. zod validation of the request body before touching the DB.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@hamd/database';
import { requireScopedSession } from '@/lib/session';

const CreateProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  unitId: z.string().min(1),
  costPrice: z.number().nonnegative(),
  categoryId: z.string().optional(),
  barcode: z.string().optional(),
});

export async function GET() {
  try {
    const { scope } = await requireScopedSession();

    const products = await prisma.product.findMany({
      where: scope.where({ isActive: true }),
      orderBy: { name: 'asc' },
      take: 100,
    });

    return NextResponse.json({ products });
  } catch (err) {
    return handleAuthError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { scope, session } = await requireScopedSession();

    const body = await req.json();
    const parsed = CreateProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const product = await prisma.product.create({
      // scope.data() injects tenantId server-side — a client can never
      // set tenantId itself, even if it tried to include one in the body.
      data: scope.data(parsed.data),
    });

    await prisma.auditLog.create({
      data: {
        tenantId: scope.id,
        userId: session.userId,
        action: 'product.create',
        entityType: 'Product',
        entityId: product.id,
        afterValue: parsed.data,
      },
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return handleAuthError(err);
  }
}

function handleAuthError(err: unknown) {
  if (err instanceof Error && (err.message === 'UNAUTHENTICATED' || err.message === 'UNAUTHENTICATED_OR_MISSING_TENANT')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  console.error(err);
  return NextResponse.json({ error: 'Internal error' }, { status: 500 });
}
