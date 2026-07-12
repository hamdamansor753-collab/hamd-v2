/**
 * src/lib/session.ts
 *
 * Thin wrapper so every API route/server component gets tenant context
 * the same way. Do not read tenantId from anywhere else.
 */
import { getServerSession } from 'next-auth';
import { authOptions } from './auth';
import { requireTenantScope, TenantScope } from '@hamd/database';

export interface HamdSession {
  userId: string;
  email: string;
  fullName: string | null;
  tenantId: string;
  roleId: string;
  roleName: string;
}

export async function getHamdSession(): Promise<HamdSession | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  const u = session.user as any;
  return {
    userId: u.id,
    email: u.email,
    fullName: u.name ?? null,
    tenantId: u.tenantId,
    roleId: u.roleId,
    roleName: u.roleName,
  };
}

/** Use in API routes: throws (caller should catch -> 401) if not logged in. */
export async function requireHamdSession(): Promise<HamdSession> {
  const session = await getHamdSession();
  if (!session) throw new Error('UNAUTHENTICATED');
  return session;
}

/** Convenience: session + ready-to-use TenantScope in one call. */
export async function requireScopedSession(): Promise<{ session: HamdSession; scope: TenantScope }> {
  const session = await requireHamdSession();
  const scope = requireTenantScope({ tenantId: session.tenantId });
  return { session, scope };
}
