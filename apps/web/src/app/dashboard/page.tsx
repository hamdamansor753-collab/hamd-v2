import { redirect } from 'next/navigation';
import { getHamdSession } from '@/lib/session';
import { prisma } from '@hamd/database';

export default async function DashboardPage() {
  const session = await getHamdSession();
  if (!session) redirect('/login');

  // Simple tenant-scoped read to prove the tenant-isolation pattern end to
  // end for Phase 0 — every real feature should follow this exact shape.
  const productCount = await prisma.product.count({
    where: { tenantId: session.tenantId },
  });

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-white p-8">
      <h1 className="text-2xl font-bold mb-1">لوحة التحكم</h1>
      <p className="text-slate-400 mb-8">
        أهلًا {session.fullName ?? session.email} — دورك: {session.roleName}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <p className="text-slate-400 text-sm">عدد الأصناف</p>
          <p className="text-3xl font-bold mt-1">{productCount}</p>
        </div>
      </div>

      <p className="text-xs text-slate-600 mt-10">
        Tenant ID: {session.tenantId} — هذا الرقم أُخذ من الـ session المُوقَّعة فقط، وليس من أي معطى واصل من العميل.
      </p>
    </div>
  );
}
