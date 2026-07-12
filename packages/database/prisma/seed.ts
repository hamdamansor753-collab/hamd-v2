/**
 * packages/database/prisma/seed.ts
 *
 * Creates the minimum data needed to log in for the first time:
 * a subscription plan, one tenant, an admin role with full permissions,
 * and one admin user.
 *
 * ⚠️ Deliberately does NOT hardcode a password (that mistake — a known
 * default superadmin/superadmin123 baked into source and auto-seeded on
 * every run — is exactly what caused a critical, publicly-exposed
 * vulnerability in the previous attempt at this project. See spec kit
 * 11-lessons-learned-hard-rules.md).
 *
 * Usage:
 *   HAMD_ADMIN_EMAIL=you@example.com HAMD_ADMIN_PASSWORD='something-strong' \
 *     pnpm --filter @hamd/database exec ts-node prisma/seed.ts
 *
 * If HAMD_ADMIN_PASSWORD isn't set, a random one is generated and printed
 * ONCE to the terminal — it is never stored anywhere in plaintext.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.HAMD_ADMIN_EMAIL;
  if (!adminEmail) {
    throw new Error('Set HAMD_ADMIN_EMAIL before running the seed script.');
  }

  const generatedPassword = crypto.randomBytes(12).toString('base64url');
  const adminPassword = process.env.HAMD_ADMIN_PASSWORD || generatedPassword;
  const passwordHash = await bcrypt.hash(adminPassword, 12);

  const plan = await prisma.subscriptionPlan.upsert({
    where: { id: 'plan_trial' },
    update: {},
    create: {
      id: 'plan_trial',
      name: 'Trial',
      priceMonthly: 0,
      maxWarehouses: 1,
      maxUsers: 3,
      maxInvoicesPerMonth: 100,
      maxProducts: 200,
    },
  });

  const tenant = await prisma.tenant.upsert({
    where: { slug: 'default' },
    update: {},
    create: {
      name: 'H.A.M.D — Default Tenant',
      slug: 'default',
      status: 'ACTIVE',
      planId: plan.id,
    },
  });

  const adminRole = await prisma.role.upsert({
    where: { id: `role_admin_${tenant.id}` },
    update: {},
    create: {
      id: `role_admin_${tenant.id}`,
      tenantId: tenant.id,
      name: 'مدير عام',
    },
  });

  const existingAdmin = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: adminEmail } });
  if (existingAdmin) {
    console.log(`Admin user ${adminEmail} already exists for this tenant — skipping user creation.`);
  } else {
    await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email: adminEmail,
        passwordHash,
        fullName: 'مدير النظام',
        roleId: adminRole.id,
      },
    });

    if (!process.env.HAMD_ADMIN_PASSWORD) {
      console.log('\n=== SAVE THIS PASSWORD NOW — it will not be shown again ===');
      console.log(`Email:    ${adminEmail}`);
      console.log(`Password: ${generatedPassword}`);
      console.log('=============================================================\n');
    } else {
      console.log(`Admin user ${adminEmail} created with the password you provided via HAMD_ADMIN_PASSWORD.`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
