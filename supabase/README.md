# إعداد قاعدة بيانات Supabase لمشروع Gemini

## 1. إنشاء المشروع وتشغيل المخطط
1. ادخل إلى [Supabase](https://supabase.com/) وأنشئ مشروعاً جديداً (اختر أقرب منطقة مثل Frankfurt أو Bahrain).
2. من القائمة الجانبية افتح **SQL Editor** → **New query**.
3. انسخ محتوى الملف `supabase/schema.sql` بالكامل والصقه، ثم اضغط **Run**.

سيقوم السكريبت تلقائياً بإنشاء:
- الجداول: `profiles`, `user_settings`, `categories`, `activities`, `habits`, `activity_logs`, `habit_logs`, `daily_notes`, `focus_sessions`, `alarm_logs`, `user_sync_snapshots`.
- تفعيل **Row Level Security (RLS)** على كل الجداول بحيث لا يرى أي مستخدم إلا بياناته (`auth.uid() = user_id`).
- محفّز `on_auth_user_created` ينشئ الملف الشخصي والإعدادات و6 تصنيفات افتراضية لكل مستخدم جديد.
- حاويتي تخزين: `avatars` (للصور الشخصية) و`tones` (لنغمات المنبه الخاصة).

## 2. تفعيل طرق تسجيل الدخول
من **Authentication → Providers**:
- **Email**: مفعّل افتراضياً (لتجربة أسرع يمكنك إيقاف *Confirm email* مؤقتاً أثناء التطوير ثم إعادته قبل الإطلاق).
- **Google** (اختياري): أنشئ OAuth Client ID في Google Cloud Console وأضف Callback URL الظاهر في Supabase.

من **Authentication → URL Configuration**:
- ضع رابط موقعك على Cloudflare Pages في **Site URL** (مثال: `https://gemini-schedule.pages.dev`).
- أضفه أيضاً في **Redirect URLs**.

## 3. ربط الواجهة (Web / Cloudflare / Flutter لاحقاً)
من **Project Settings → API** انسخ:
- **Project URL** (`https://xxxxx.supabase.co`)
- **anon public key**

لا تضع `service_role key` في الواجهة أو في GitHub أبداً! استخدم فقط `anon public key`.
يمكنك لصق القيمتين في:
- `preview/js/config.js` (للاستضافة الثابتة) أو
- متغيرات البيئة في Cloudflare Worker (`SUPABASE_URL`, `SUPABASE_ANON_KEY`) أو
- مباشرة داخل التطبيق من **شاشة الدخول ← إعداد Supabase**.
