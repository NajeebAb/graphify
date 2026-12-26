# هاي لاين للمطابخ — الموقع + استوديو تصميم المطابخ 3D

- `public/index.html` الصفحة الرئيسية (من نحن، الخدمات، المميزات، كيف نعمل، الأعمال، الشركاء، الضمان، التواصل والخريطة)
- `public/design.html` صفحة **صمّم مطبخك 3D**: مقدمة متحركة، خيارات التصميم، إضاءة نهارية/مسائية، ونموذج طلب زيارة القياس
- `public/admin.html` لوحة الطلبات للموظفين (`/admin`)
- `public/js/config.js` **بيانات الشركة: الأرقام، الواتساب، الإيميل، العنوان، الخريطة، حسابات التواصل** — عدّلها ثم أعد النشر
- `public/js/designs.js` الأنماط والألوان والرخام والأرضيات والجدران
- `public/js/kitchen3d.js` و`public/js/3d/` محرك الـ 3D (Three.js)
- `public/img/site/` صور الشركة والشعار والشركاء (من highline-kitchen.com)، و`public/img/designs/` صور جاهزة لكل نمط
- `netlify/functions/` الـ API: حفظ الطلبات (Netlify Blobs) وتسجيل دخول الموظفين

## تشغيل محلي
```
npm install && npm run vendor
npm test
npm run dev   # http://localhost:8888  — لوحة التحكم /admin بكلمة المرور admin
```

## النشر (Netlify)
1. متغير بيئة `ADMIN_PASSWORD` (سري) = كلمة مرور لوحة التحكم.
2. Forms → Enable form detection، ثم Forms → Notifications → Email: أضف إيميل الموظف.
3. Publish directory: `public` — Functions: `netlify/functions` (موجودة في netlify.toml).

## Google Ads

- `scripts/google-ads.mjs` holds the Jeddah search campaign (keywords, ads, extras) and checks it against Google's limits. `node scripts/google-ads.mjs <folder>` writes the file for Google Ads Editor. Everything starts paused. The file has not been tried on a real account yet.
- Result counting (order, WhatsApp, call) is on: `googleAds` in `public/js/config.js` has the account id and one label per result. An empty id turns it off. After changing it: tests, deploy, and a new Hostinger zip.

## Visitors

- `public/js/visits.js` counts each browser once a day (visit, designer opened, WhatsApp, call, order) with the place it came from. Only totals per day are kept, in the Blobs store `visits`; nothing about any one visitor.
- `HK_ADMIN_PASSWORD=… node scripts/visits.mjs [from] [to]` prints them day by day. The weekly and monthly reports include them. It counts only on highline-kitchen.com, not on the Netlify copy. The source `test` is for our own checks and is kept apart from the days.
