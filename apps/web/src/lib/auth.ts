/**
 * src/lib/auth.ts
 *
 * NextAuth configuration. This is the ONLY place a session's tenantId
 * and role should be trusted from — never accept tenantId/role from a
 * request body or query string anywhere else in the app. Every API route
 * must call getServerSession(authOptions) and derive tenant context from
 * it via requireTenantScope() (see @hamd/database).
 */
import type { AuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { prisma } from '@hamd/database';

export const authOptions: AuthOptions = {
  session: { strategy: 'jwt', maxAge: 60 * 60 * 8 }, // 8h session
  pages: {
    signIn: '/login',
  },
  providers: [
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const user = await prisma.user.findFirst({
          where: { email: credentials.email, isActive: true },
          include: { role: true, tenant: true },
        });

        // Deliberately generic error + constant-time-ish check: never
        // reveal whether the email exists or the password was wrong.
        if (!user) return null;

        const passwordValid = await bcrypt.compare(credentials.password, user.passwordHash);
        if (!passwordValid) return null;

        if (user.tenant.status === 'SUSPENDED' || user.tenant.status === 'CANCELLED') {
          throw new Error('TENANT_SUSPENDED');
        }

        return {
          id: user.id,
          email: user.email,
          name: user.fullName,
          tenantId: user.tenantId,
          roleId: user.roleId,
          roleName: user.role.name,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.tenantId = (user as any).tenantId;
        token.roleId = (user as any).roleId;
        token.roleName = (user as any).roleName;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).tenantId = token.tenantId;
        (session.user as any).roleId = token.roleId;
        (session.user as any).roleName = token.roleName;
      }
      return session;
    },
  },
};
