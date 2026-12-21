// HighLine company system: the vocabulary every part shares (stages, roles, lists) and who may do what.
// Pure data, used by the browser, the Netlify function and the tests.

/** A project's life, from first contact to handover. p = typical chance of becoming a contract (for the forecast). */
export const STAGES = [
  { id: 'new', ar: 'عميل جديد', short: 'جديد', p: 0.1, c: '#6b7280' },
  { id: 'contacted', ar: 'تم التواصل', short: 'تواصل', p: 0.2, c: '#4f6bd8' },
  { id: 'visit', ar: 'زيارة قياس مجدولة', short: 'زيارة قياس', p: 0.35, c: '#2f7fc4' },
  { id: 'measured', ar: 'تم القياس والتصميم', short: 'تم القياس', p: 0.5, c: '#1690a7' },
  { id: 'quoted', ar: 'عرض سعر مُرسل', short: 'عرض سعر', p: 0.65, c: '#b7791f' },
  { id: 'contract', ar: 'عقد موقّع', short: 'عقد', p: 1, c: '#15803d' },
  { id: 'production', ar: 'قيد التصنيع', short: 'تصنيع', p: 1, c: '#7c4fc4' },
  { id: 'install', ar: 'قيد التركيب', short: 'تركيب', p: 1, c: '#a8447f' },
  { id: 'delivered', ar: 'تم التسليم', short: 'تسليم', p: 1, c: '#0f5132' },
  { id: 'lost', ar: 'لم يكتمل', short: 'لم يكتمل', p: 0, c: '#9ca3af' },
];
export const STAGE = Object.fromEntries(STAGES.map((s, i) => [s.id, { ...s, i }]));
export const WON = ['contract', 'production', 'install', 'delivered'];
export const isWon = (p) => WON.includes(p.stage);
export const isOpenLead = (p) => STAGE[p.stage].i < STAGE.contract.i;

export const ROLES = {
  owner: { ar: 'المدير العام', d: 'يرى ويدير كل شيء، بما فيه الموظفون والإعدادات' },
  manager: { ar: 'مدير عمليات', d: 'كل المشاريع والمالية والتقارير، دون حسابات الموظفين والإعدادات' },
  sales: { ar: 'مبيعات', d: 'عملاؤه فقط، عروض الأسعار والعقود، وعمولته' },
  accountant: { ar: 'محاسب', d: 'الدفعات والسندات والتكاليف والمصروفات والتقارير المالية' },
  designer: { ar: 'مصمم وقياس', d: 'مشاريعه وزيارات القياس، دون أي بيانات مالية' },
  installer: { ar: 'تصنيع وتركيب', d: 'مهام التنفيذ والتركيب والصيانة المسندة إليه، دون أي بيانات مالية' },
};
const CAPS = {
  owner: ['all', 'money', 'cost', 'assign', 'pay', 'quote', 'work', 'reports', 'expenses', 'people', 'settings', 'del'],
  manager: ['all', 'money', 'cost', 'assign', 'pay', 'quote', 'work', 'reports', 'expenses', 'del'],
  accountant: ['all', 'money', 'cost', 'pay', 'reports', 'expenses'],
  sales: ['money', 'quote', 'work'],
  designer: ['work'],
  installer: ['work'],
};
export const can = (user, cap) => !!user && user.active !== false && (CAPS[user.role] || []).includes(cap);

export const SOURCES = { site: 'الموقع', design3d: 'مصمم الـ 3D', whatsapp: 'واتساب', showroom: 'زيارة المعرض', call: 'اتصال', referral: 'توصية عميل', instagram: 'انستقرام', tiktok: 'تيك توك', snapchat: 'سناب شات', google: 'خرائط قوقل', other: 'أخرى' };
export const PRODUCTS = { kitchen: 'مطبخ', wardrobe: 'دواليب', dressing: 'غرفة ملابس', tv: 'وحدة تلفزيون', vanity: 'مغاسل', other: 'أخرى' };
export const PRIORITY = { high: 'عاجل', normal: 'عادي', low: 'منخفض' };
export const LOST = { price: 'السعر أعلى من ميزانيته', competitor: 'اختار جهة أخرى', delay: 'أجّل المشروع', noreply: 'لم يعد يرد', scope: 'خارج نطاق عملنا', dup: 'طلب مكرر', other: 'سبب آخر' };
export const COSTS = { material: 'خامات وألواح', hardware: 'إكسسوارات ومفصلات', counter: 'أسطح ورخام', labor: 'أجور تصنيع', install: 'أجور تركيب', transport: 'نقل', other: 'أخرى' };
export const EXPENSES = { rent: 'إيجار', salary: 'رواتب', marketing: 'تسويق وإعلانات', utilities: 'كهرباء وماء واتصالات', fuel: 'وقود ومركبات', maintenance: 'صيانة معدات', gov: 'رسوم حكومية', office: 'مستلزمات مكتبية', other: 'أخرى' };
export const METHODS = { transfer: 'تحويل بنكي', mada: 'مدى', cash: 'نقداً', card: 'بطاقة ائتمان', cheque: 'شيك' };
export const UNITS = { lm: 'م طولي', m2: 'م²', pc: 'قطعة', set: 'طقم', job: 'مقطوعية' };
export const EVENTS = { visit: { ar: 'زيارة قياس', c: '#2f7fc4' }, showroom: { ar: 'موعد في المعرض', c: '#b7791f' }, delivery: { ar: 'توريد للموقع', c: '#7c4fc4' }, install: { ar: 'تركيب', c: '#a8447f' }, service: { ar: 'صيانة', c: '#c2410c' }, call: { ar: 'متابعة هاتفية', c: '#4f6bd8' } };
export const TICKET = { open: 'مفتوح', planned: 'مجدول', done: 'منجز' };
/** Workshop checklist after a contract; each step carries its weight in the progress figure. */
export const STEPS = [
  { id: 'drawings', ar: 'اعتماد المخططات النهائية', w: 10 }, { id: 'materials', ar: 'توفير الخامات والإكسسوارات', w: 15 },
  { id: 'cutting', ar: 'القص والتلبيس', w: 20 }, { id: 'assembly', ar: 'التجميع وفحص الجودة', w: 20 },
  { id: 'counter', ar: 'تجهيز الأسطح', w: 10 }, { id: 'shipped', ar: 'التوريد للموقع', w: 5 },
  { id: 'installed', ar: 'التركيب', w: 15 }, { id: 'handover', ar: 'التسليم وتوقيع العميل', w: 5 },
];
export const WARRANTY_YEARS = 25; // confirmed by the owner

export const DEFAULT_SETTINGS = {
  company: { name: 'هاي لاين للمطابخ', nameEn: 'HighLine Kitchen', phone: '+966 50 657 3897', email: 'Info@highline-kitchen.com', address: 'جدة – حي السلامة – شارع قريش', cr: '', vatNo: '' },
  vatOn: false, vatRate: 15, quoteDays: 14, monthTarget: 0, commOn: 'collected', leadDays: 45,
  plan: [{ label: 'دفعة العقد', pct: 50, after: 0 }, { label: 'قبل التوريد', pct: 40, after: 35 }, { label: 'عند التسليم', pct: 10, after: 45 }],
  terms: 'الأسعار تشمل التوريد والتركيب داخل مدينة جدة.\nمدة التنفيذ تبدأ من تاريخ اعتماد المخططات النهائية واستلام دفعة العقد.\nأي تعديل بعد اعتماد المخططات يُسعّر بملحق مستقل.\nالضمان حسب سياسة الضمان المعتمدة لدى الشركة.',
};

/** Website order statuses and the stage each one means here. */
export const FROM_ORDER = { new: 'new', contacted: 'contacted', scheduled: 'visit', measured: 'measured', closed: 'delivered', cancelled: 'lost' };
export const TO_ORDER = { new: 'new', contacted: 'contacted', visit: 'scheduled', measured: 'measured', quoted: 'measured', contract: 'measured', production: 'measured', install: 'measured', delivered: 'closed', lost: 'cancelled' };
