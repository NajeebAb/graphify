# هايلاين كتشن — موقع تصميم المطابخ 3D

- `public/` الموقع (الصفحة الرئيسية + `admin.html` لوحة الطلبات)
- `public/js/config.js` **إعدادات الشركة: رقم الواتساب، الإيميل، المدن** — عدّلها ثم أعد النشر
- `public/js/designs.js` الأنماط والألوان والرخام
- `public/js/kitchen3d.js` محرك الـ 3D (Three.js)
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
