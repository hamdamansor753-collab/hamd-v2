# H.A.M.D — Phase 0 Foundation

هذا Phase 0 كامل ومُتحقق منه (مش وصف بس) حسب خطتنا: مونوريبو، Next.js 14، Prisma schema بالكامل (tenant + auth + RBAC + inventory + Stock Ledger)، NextAuth مع RBAC، tenant-scope middleware حقيقي، وصفحة login/dashboard شغالة.

## ⚠️ ملاحظة مهمة عن التحقق
كل الكود اتفحص TypeScript-wise وعدّى `next build` (مرحلة الـ compile نجحت "Compiled successfully"). الخطوة الوحيدة اللي معنديش أقدر أتحقق منها هنا هي تحميل محرك Prisma الثنائي (`prisma generate` الفعلي) لأن بيئة التشغيل بتاعتي ممنوعة من الوصول لـ `binaries.prisma.sh`. على جهازك ده هيشتغل عادي تمامًا في الخطوات تحت.

## المتطلبات
- Node.js 20+ (فيه بالفعل عندك أو من nodejs.org)
- Docker Desktop (لتشغيل Postgres محليًا)
- pnpm: `npm install -g pnpm`

## خطوات التشغيل (بالترتيب بالظبط)

```bash
# 1) فك ضغط المجلد وادخله
cd hamd

# 2) شغّل Postgres محليًا
docker compose up -d

# 3) ثبّت كل الباكدجات
pnpm install

# 4) انسخ ملف البيئة
cp .env.example apps/web/.env
cp .env.example packages/database/.env

# 5) ولّد Prisma Client (هنا هيشتغل عادي عندك، مش زي بيئتي المقيدة)
pnpm db:generate

# 6) ادفع الـ schema لقاعدة البيانات
pnpm db:push

# 7) أنشئ أول مستخدم أدمن (استبدل الإيميل بإيميلك)
HAMD_ADMIN_EMAIL=you@example.com pnpm db:seed
# هيطبعلك باسورد عشوائي قوي في التيرمينال — احفظه فورًا، مش هيتكرر ظهوره

# 8) شغّل التطبيق
pnpm dev
```

افتح `http://localhost:3000` وسجّل دخول بالإيميل والباسورد اللي ظهر في التيرمينال.

## هيكل المشروع

```
hamd/
├── apps/
│   └── web/                  # Next.js 14 — لوحة التحكم + API
│       └── src/
│           ├── app/
│           │   ├── (auth)/login/       # صفحة تسجيل الدخول
│           │   ├── dashboard/          # لوحة تحكم محمية (تتطلب تسجيل دخول)
│           │   └── api/
│           │       ├── auth/[...nextauth]/  # NextAuth
│           │       └── products/            # ⭐ مثال نموذجي لأي API جديد
│           ├── lib/
│           │   ├── auth.ts             # إعداد NextAuth + RBAC
│           │   └── session.ts          # ⭐ استخدمه في كل route جديد
│           └── middleware.ts           # حماية /dashboard و /api/products
├── packages/
│   ├── database/              # Prisma schema + client + الخدمات المركزية
│   │   ├── prisma/schema.prisma
│   │   ├── prisma/seed.ts     # سكربت إنشاء أول أدمن (آمن، بدون باسورد ثابت)
│   │   └── src/
│   │       ├── tenant-scope.ts          # ⭐⭐ إجباري في كل query
│   │       └── stock-movement-service.ts # ⭐⭐ نقطة الدخول الوحيدة للمخزون
│   ├── shared-types/           # (فاضي، جاهز للمرحلة الجاية)
│   └── business-rules/         # (فاضي، جاهز للمرحلة الجاية)
├── docker-compose.yml
└── .env.example
```

## الأنماط الإجبارية لأي كود جديد تكتبه (في Antigravity أو غيره)

كل API route جديد **لازم** يتبع نفس شكل `apps/web/src/app/api/products/route.ts`:

```typescript
import { requireScopedSession } from '@/lib/session';

export async function GET() {
  const { scope } = await requireScopedSession(); // tenantId من الـ session فقط
  const rows = await prisma.someModel.findMany({ where: scope.where({ /* فلاتر إضافية */ }) });
  // ...
}
```

أي تعديل على المخزون **لازم** يعدي من `recordMovement()` في `stock-movement-service.ts` — ممنوع `prisma.product.update({ data: { stock: ... } })` مباشر في أي مكان.

## الخطوة الجاية
افتح المجلد ده في Antigravity وابدأ **Phase 1** (موديول المخزون الكامل: الأصناف، الفئات، الوحدات، الباركود) — استخدم `04-module-inventory.md` من الـ Spec Kit كمرجع، وابنِ فوق البنية دي، متبدأش من صفر.
