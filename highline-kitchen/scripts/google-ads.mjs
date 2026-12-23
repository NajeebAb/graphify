// The Google Search campaign for Jeddah: keywords, ads and extras in one place, checked against Google's limits.
//   node scripts/google-ads.mjs <folder>  ->  <folder>/google-ads-highline.csv  (for Google Ads Editor > Import)
// Everything starts paused. Texts use only facts the owner confirmed (25-year warranty on chosen materials, +25 years of experience).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SITE = 'https://highline-kitchen.com/';
const COMMON = {
  headlines: ['هاي لاين للمطابخ', 'خبرة أكثر من 25 سنة', 'تصميم وتصنيع وتركيب', 'اطلب زيارة قياس', 'معرضنا في جدة حي السلامة', 'تواصل معنا واتساب', 'خامات من إيطاليا وألمانيا'],
};

export const campaign = {
  name: 'هاي لاين | بحث | جدة', status: 'Paused', dailyBudgetSar: 100, location: 'Jeddah, Makkah Province, Saudi Arabia', languages: 'ar;en',
  groups: [
    {
      name: 'مطابخ جدة', url: SITE, path: ['مطابخ', 'جدة'],
      keywords: ['مطابخ جدة', 'مطابخ في جدة', 'تفصيل مطابخ جدة', 'تفصيل مطبخ جدة', 'شركة مطابخ جدة', 'محلات مطابخ جدة', 'معرض مطابخ جدة', 'افضل مطابخ جدة', 'مطابخ مودرن جدة', 'مطابخ حديثة جدة',
        'مطابخ خشب جدة', 'تركيب مطابخ جدة', 'اسعار المطابخ في جدة', 'kitchens jeddah', 'custom kitchen jeddah', 'kitchen company jeddah'],
      headlines: ['مطابخ تفصيل في جدة', 'مطبخك على مقاس بيتك', 'صمّم مطبخك 3D من جوالك', 'شوف مطبخك قبل ما يتنفّذ', 'ضمان يصل إلى 25 سنة', '41 لون للخزائن', ...COMMON.headlines],
      descriptions: ['نصمّم ونصنّع ونركّب مطبخك في جدة. صمّمه بنفسك 3D مجاناً، وبعدها نحدد لك زيارة قياس.', 'مطابخ ألمنيوم وخشب وفوم بورد على مقاسك. ضمان يصل إلى 25 سنة على خامات مختارة.',
        'خبرة أكثر من 25 سنة ومعرض في حي السلامة. زرنا أو راسلنا على الواتساب.', 'اختر الشكل واللون من جوالك، وشوف مطبخك بالنهار والليل قبل لا ينبني.'],
    },
    {
      name: 'مطابخ ألمنيوم', url: SITE + '#materials', path: ['مطابخ-ألمنيوم', 'جدة'],
      keywords: ['مطابخ المنيوم جدة', 'مطابخ المنيوم في جدة', 'مطابخ الومنيوم جدة', 'تفصيل مطابخ المنيوم جدة', 'مطابخ فل المنيوم', 'مطبخ المنيوم تفصيل', 'مطابخ فوم بورد', 'اسعار مطابخ المنيوم جدة', 'مطابخ ضد الماء', 'aluminum kitchen jeddah'],
      headlines: ['مطابخ ألمنيوم في جدة', 'فل ألمنيوم ما يصدأ', 'ضمان 25 سنة فل ألمنيوم', 'ضد الماء والرطوبة', 'مطبخ ألمنيوم على مقاسك', 'صمّم مطبخك 3D من جوالك', ...COMMON.headlines],
      descriptions: ['مطابخ فل ألمنيوم ضد الماء والرطوبة والحرارة ولا تصدأ، بضمان 25 سنة. اطلب زيارة قياس.', 'كابينة فل ألمنيوم سماكة 18 ملم، وأرفف تتحمل حتى 150 كيلو، وأدراج هيدروليك.',
        'اختر لون الدرفات وشوف مطبخك 3D من جوالك مجاناً، وفريقنا يتواصل معك.', 'تصميم وتصنيع وتركيب في جدة، بخبرة أكثر من 25 سنة.'],
    },
    {
      name: 'دواليب وغرف ملابس', url: SITE + 'design?type=wardrobe', path: ['دواليب', 'غرف-ملابس'],
      keywords: ['تفصيل دواليب جدة', 'دواليب تفصيل جدة', 'دواليب ملابس جدة', 'غرف ملابس جدة', 'تفصيل غرف ملابس', 'غرفة ملابس تفصيل', 'دولاب ملابس تفصيل', 'دواليب المنيوم جدة', 'خزائن ملابس جدة', 'دواليب قزاز', 'walk in closet jeddah', 'wardrobe jeddah'],
      headlines: ['دواليب تفصيل في جدة', 'غرف ملابس على مقاسك', 'صمّم دولابك 3D بنفسك', 'دواليب بواجهات زجاج', 'شوف دولابك قبل ما يتنفّذ', 'دولاب يناسب مساحتك', ...COMMON.headlines],
      descriptions: ['غرف ملابس ودواليب تفصيل على مقاس غرفتك. صمّم دولابك 3D من جوالك مجاناً.', 'اختر الشكل واللون والواجهات، وفريقنا يتواصل معك ويحدد زيارة القياس.',
        'تصميم وتصنيع وتركيب في جدة، بخبرة أكثر من 25 سنة ومعرض في حي السلامة.', 'دواليب بواجهات زجاج أو خشب، مع جزيرة في الوسط إذا مساحتك تسمح.'],
    },
    {
      name: 'وحدات تلفزيون', url: SITE + 'design?type=tv', path: ['وحدات-تلفزيون', 'جدة'],
      keywords: ['وحدات تلفزيون جدة', 'وحدة تلفزيون تفصيل', 'ديكور تلفزيون جدة', 'ديكورات تلفزيون جدة', 'مكتبة تلفزيون تفصيل', 'مكتبات تلفزيون جدة', 'خلفية تلفزيون جدة', 'جدار تلفزيون تفصيل', 'tv unit jeddah'],
      headlines: ['وحدات تلفزيون في جدة', 'جدار تلفزيون على مقاسك', 'صمّم وحدة التلفزيون 3D', 'رفوف بإضاءة مخفية', 'مكتبة تلفزيون تفصيل', 'شوف صالتك قبل التنفيذ', ...COMMON.headlines],
      descriptions: ['وحدة تلفزيون معلّقة ورفوف بإضاءة مخفية وتكسيات حجر أو رخام أو خشب، على مقاسك.', 'صمّم جدار التلفزيون 3D من جوالك مجاناً، وفريقنا يتواصل معك ويحدد زيارة القياس.',
        'تصميم وتصنيع وتركيب في جدة، بخبرة أكثر من 25 سنة.', 'اختر الجدار واللون وحجم الشاشة، وشوف النتيجة قبل ما ندخل بيتك.'],
    },
    {
      name: 'تصميم مطابخ 3D', url: SITE + 'design', path: ['صمّم-مطبخك', '3D'],
      keywords: ['تصميم مطابخ جدة', 'تصميم مطبخ جدة', 'تصميم مطبخ 3d', 'تصميم مطابخ 3d', 'صمم مطبخك بنفسك', 'تصميم مطبخ اون لاين', 'مصمم مطابخ جدة', 'kitchen design jeddah'],
      headlines: ['صمّم مطبخك 3D مجاناً', 'بدون تسجيل ولا برنامج', 'صمّمه من جوالك الحين', 'غيّر اللون والشكل بنفسك', 'شوف مطبخك قبل ما يتنفّذ', 'إحنا ننفّذه لك في جدة', ...COMMON.headlines],
      descriptions: ['صمّم مطبخك 3D من جوالك مجاناً وبدون تسجيل، وأرسله لنا وإحنا ننفّذه لك في جدة.', '6 أنماط و41 لون للخزائن، على مقاس جدرانك، وتشوفه بالنهار والليل.',
        'عجبك التصميم؟ اطلب زيارة قياس، وفريقنا يعتمد معك الخامات والسعر قبل التصنيع.', 'تصميم وتصنيع وتركيب، بخبرة أكثر من 25 سنة ومعرض في حي السلامة.'],
    },
    {
      name: 'اسم الشركة', url: SITE, path: ['هاي-لاين', 'جدة'],
      keywords: ['هاي لاين للمطابخ', 'مطابخ هاي لاين', 'هايلاين للمطابخ', 'highline kitchen', 'high line kitchen jeddah'],
      headlines: ['الموقع الرسمي لهاي لاين', 'هاي لاين للمطابخ جدة', 'صمّم مطبخك 3D مجاناً', 'مطابخ ودواليب تفصيل', 'ضمان يصل إلى 25 سنة', 'شوف أعمالنا المنفّذة', ...COMMON.headlines.filter((h) => h !== 'هاي لاين للمطابخ')],
      descriptions: ['مطابخ ودواليب ووحدات تلفزيون تفصيل في جدة. صمّم 3D مجاناً أو اطلب زيارة قياس.', 'معرضنا في حي السلامة، شارع قريش. من السبت إلى الخميس، صباحاً ومساءً.',
        'خبرة أكثر من 25 سنة في التصميم والتصنيع والتركيب.', 'شوف مشاريعنا المنفّذة، وتواصل معنا مباشرة على الواتساب.'],
    },
  ],
  // "مطابخ" in Saudi searches also means catering kitchens (feasts, mandi), so those are shut out, with jobs, used goods, utensils and games
  negatives: ['ولائم', 'ذبائح', 'ذبايح', 'مندي', 'مفطحات', 'حنيذ', 'بوفيه', 'عزايم', 'مناسبات', 'افراح', 'طباخ', 'طبخ', 'اكل', 'وجبات', 'مطعم', 'مطاعم', 'مطابخ مركزية', 'مطابخ شعبية', 'catering', 'restaurant',
    'مستعمل', 'مستعملة', 'مستعمله', 'حراج', 'used', 'وظائف', 'وظيفة', 'توظيف', 'راتب', 'jobs', 'ايكيا', 'ikea', 'ادوات مطبخ', 'ادوات المطبخ', 'اواني', 'العاب', 'لعبة', 'games', 'دورة', 'كورس', 'course', 'pdf', 'تحميل', 'كراك',
    'للايجار', 'ايجار', 'فك وتركيب', 'نقل عفش', 'هاي لاين السيارات', 'toyota', 'تويوتا'],
  sitelinks: [
    { text: 'صمّم مطبخك 3D', d1: 'مجاناً من جوالك وبدون تسجيل', d2: 'غيّر الشكل واللون وشوفه فوراً', url: SITE + 'design' },
    { text: 'كتالوج التصاميم', d1: 'أفكار مطابخ ودواليب', d2: 'نفصّل أي تصميم على مقاسك', url: SITE + 'catalog' },
    { text: 'أعمالنا المنفّذة', d1: 'صور وفيديوهات من مشاريعنا', d2: 'مطابخ ودواليب نفّذناها', url: SITE + '#projects' },
    { text: 'جولة داخل بيت 3D', d1: 'امشِ بين المطبخ والصالة', d2: 'من جوالك، بالنهار والليل', url: SITE + 'home3d' },
    { text: 'خاماتنا وألوانها', d1: 'ألمنيوم وفوم بورد وخشب', d2: '41 لون للخزائن', url: SITE + '#materials' },
    { text: 'اطلب زيارة قياس', d1: 'عبّي بياناتك ونتواصل معك', d2: 'نقيس المساحة في موقعك', url: SITE + 'design#order' },
  ],
  callouts: ['خبرة أكثر من 25 سنة', 'ضمان يصل إلى 25 سنة', 'تصميم 3D مجاناً', 'خامات أوروبية', 'معرض في جدة', 'خدمة مجانية لمدة عامين'],
  snippet: { header: 'Types', values: ['مطابخ ألمنيوم', 'مطابخ خشب', 'فوم بورد', 'دواليب ملابس', 'وحدات تلفزيون'] },
  phone: { number: '+966506573897', country: 'SA' },
};

const len = (s) => [...s].length;
export function check(c) {
  const out = [];
  const max = (where, s, n) => { if (len(s) > n) out.push(`${where}: ${len(s)}/${n} «${s}»`); };
  const uniq = (where, a) => { if (new Set(a).size !== a.length) out.push(`${where}: repeated text`); };
  for (const g of c.groups) {
    if (g.headlines.length < 3 || g.headlines.length > 15) out.push(`${g.name}: ${g.headlines.length} headlines`);
    if (g.descriptions.length < 2 || g.descriptions.length > 4) out.push(`${g.name}: ${g.descriptions.length} descriptions`);
    g.headlines.forEach((h) => max(`${g.name} headline`, h, 30)); g.descriptions.forEach((d) => max(`${g.name} description`, d, 90)); g.path.forEach((p) => max(`${g.name} path`, p, 15));
    uniq(`${g.name} headlines`, g.headlines); uniq(`${g.name} descriptions`, g.descriptions); uniq(`${g.name} keywords`, g.keywords);
    for (const k of g.keywords) for (const n of c.negatives) if (` ${k} `.includes(` ${n} `)) out.push(`${g.name}: keyword «${k}» is shut out by «${n}»`);
  }
  uniq('keywords across groups', c.groups.flatMap((g) => [...new Set(g.keywords)])); uniq('negatives', c.negatives);
  for (const s of c.sitelinks) { max('sitelink', s.text, 25); max('sitelink line', s.d1, 35); max('sitelink line', s.d2, 35); }
  c.callouts.forEach((t) => max('callout', t, 25)); c.snippet.values.forEach((t) => max('snippet', t, 25));
  return out;
}

const H = Array.from({ length: 15 }, (_, i) => `Headline ${i + 1}`), D = Array.from({ length: 4 }, (_, i) => `Description ${i + 1}`);
const COLS = ['Campaign', 'Campaign Type', 'Networks', 'Budget', 'Budget type', 'EU political ads', 'Languages', 'Bid Strategy Type', 'Targeting method', 'Location', 'Ad Group', 'Keyword', 'Criterion Type', 'Ad type',
  ...H, ...D, 'Path 1', 'Path 2', 'Final URL', 'Link Text', 'Description Line 1', 'Description Line 2', 'Callout text', 'Header', 'Snippet Values', 'Phone Number', 'Country of Phone', 'Campaign Status', 'Ad Group Status', 'Status'];
export function toCsv(c) {
  const rows = [], add = (o) => rows.push(COLS.map((k) => String(o[k] ?? '').replace(/[\t\n"]/g, ' ')).join('\t'));
  const C = { Campaign: c.name };
  add({ ...C, 'Campaign Type': 'Search', Networks: 'Google search', Budget: c.dailyBudgetSar, 'Budget type': 'Daily', 'EU political ads': "Doesn't have EU political ads", Languages: c.languages,
    'Bid Strategy Type': 'Maximize clicks', 'Targeting method': 'Location of presence', 'Campaign Status': c.status });
  add({ ...C, Location: c.location, Status: 'Enabled' });
  for (const n of c.negatives) add({ ...C, Keyword: n, 'Criterion Type': 'Campaign Negative Phrase', Status: 'Enabled' });
  for (const g of c.groups) {
    const G = { ...C, 'Ad Group': g.name };
    add({ ...G, 'Ad Group Status': 'Enabled' });
    for (const k of g.keywords) for (const t of ['Phrase', 'Exact']) add({ ...G, Keyword: k, 'Criterion Type': t, Status: 'Enabled' });
    add({ ...G, 'Ad type': 'Responsive search ad', ...Object.fromEntries(g.headlines.map((h, i) => [H[i], h])), ...Object.fromEntries(g.descriptions.map((d, i) => [D[i], d])), 'Path 1': g.path[0], 'Path 2': g.path[1], 'Final URL': g.url, Status: 'Enabled' });
  }
  for (const s of c.sitelinks) add({ ...C, 'Link Text': s.text, 'Description Line 1': s.d1, 'Description Line 2': s.d2, 'Final URL': s.url, Status: 'Enabled' });
  for (const t of c.callouts) add({ ...C, 'Callout text': t, Status: 'Enabled' });
  add({ ...C, Header: c.snippet.header, 'Snippet Values': c.snippet.values.join(';'), Status: 'Enabled' });
  add({ ...C, 'Phone Number': c.phone.number, 'Country of Phone': c.phone.country, Status: 'Enabled' });
  return [COLS.join('\t'), ...rows].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bad = check(campaign);
  if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
  const dir = process.argv[2] || '.'; mkdirSync(dir, { recursive: true });
  const file = join(dir, 'google-ads-highline.csv');
  writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(toCsv(campaign), 'utf16le')])); // UTF-16 with tabs, as Editor itself exports
  console.log(`${file}: ${campaign.groups.length} ad groups, ${campaign.groups.reduce((n, g) => n + g.keywords.length, 0)} keywords, ${campaign.negatives.length} negatives`);
}
