/**
 * lib/tenant-scope.ts
 *
 * ⭐ MANDATORY use on every Prisma query in the app. Never read tenantId
 * from the request body/query string — always from the verified session
 * (see lib/auth.ts). This is the single choke point that enforces tenant
 * isolation across the whole codebase; if this file is bypassed anywhere,
 * that's a cross-tenant data leak waiting to happen.
 */
import { prisma } from './client';

export class TenantScope {
  constructor(private readonly tenantId: string) {
    if (!tenantId) {
      throw new Error('TenantScope constructed without a tenantId — refusing to proceed.');
    }
  }

  /** Merges { tenantId } into a Prisma `where` clause, always overriding any
   *  tenantId a caller might have tried to sneak into extra. */
  where<T extends Record<string, unknown>>(extra: T = {} as T) {
    return { ...extra, tenantId: this.tenantId };
  }

  /** Merges tenantId into `data` for create() calls. */
  data<T extends Record<string, unknown>>(extra: T): T & { tenantId: string } {
    return { ...extra, tenantId: this.tenantId };
  }

  get id(): string {
    return this.tenantId;
  }
}

/**
 * Builds a TenantScope from a verified session/JWT. Throws if there's no
 * authenticated tenant context — callers should let this throw and return
 * 401/403 rather than catching and silently proceeding without a tenant.
 */
export function requireTenantScope(session: { tenantId?: string } | null | undefined): TenantScope {
  if (!session?.tenantId) {
    throw new Error('UNAUTHENTICATED_OR_MISSING_TENANT');
  }
  return new TenantScope(session.tenantId);
}
