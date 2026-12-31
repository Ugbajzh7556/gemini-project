# نشر Gemini على Cloudflare Pages

## خطوات النشر (مباشرة من GitHub)
1. افتح [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
2. اختر المستودع `Ugbajzh7556/gemini-project` وفرع `main`.
3. اضبط إعدادات البناء:
   - **Framework preset**: `None`
   - **Build command**: *(اتركه فارغاً)*
   - **Build output directory**: `preview`
4. اضغط **Save and Deploy**.

سيُطبّق ملف `preview/_headers` تلقائياً لتفعيل ترويسات الأمان وضمان وصول تحديثات `sw.js` فوراً.

## ربط الإعدادات بـ Supabase
- لوضع المفاتيح العامة بشكل آمن، استخدم فقط `SUPABASE_URL` و`SUPABASE_ANON_KEY` (المفتاح العام `anon` فقط، **وليس** `service_role`).
- إذا أردت أيضاً تشغيل `cloudflare/worker.js`، انشره بـ:
  ```bash
  npx wrangler deploy cloudflare/worker.js --name gemini-api
  ```
  ثم أضف المتغيرات `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`ALLOWED_ORIGIN` من لوحة تحكم Cloudflare.
