import { PrismaClient } from '@prisma/client';

// Singleton pattern - prevents exhausting DB connections during Next.js
// hot-reload in development (each reload would otherwise create a new
// PrismaClient instance).
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
