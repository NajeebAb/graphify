// Catalog of styles, colors, countertops, floors, walls and layouts. Ids must be lowercase
// slugs (the server only accepts [a-z0-9-]).

export const LAYOUTS = {
  straight: { nameAr: 'مستقيم', descAr: 'جدار واحد — مثالي للمساحات الضيقة' },
  l: { nameAr: 'حرف L', descAr: 'جداران متلاصقان — الأكثر طلباً' },
  u: { nameAr: 'حرف U', descAr: 'ثلاث جهات مع بار جلسة' },
  island: { nameAr: 'L مع جزيرة', descAr: 'جزيرة وسطية للجلسات العائلية' },
  grand: { nameAr: 'U مع طاولة', descAr: 'ثلاث جهات وجزيرة موصولة بطاولة طعام' },
};

// HighLine's own material lines; `def` is the colour picked when a customer switches line.
export const MATS = {
  chipboard: { nameAr: 'خشب تشيبورد', def: 'cb-u1362' },
  alu: { nameAr: 'فل ألمنيوم', def: 'al-white' },
  foam: { nameAr: 'فوم بورد', def: 'fb-g30401' },
};

// Colours: HighLine's catalogue (code as printed on the sample, photo in /img/materials; tex: the photo is the 3D texture),
// then the earlier generic colours, kept so old shared links and old orders still open (not offered any more).
export const CABINETS = {
  'cb-u1362': { nameAr: 'بلوط فاتح', code: 'U1362 ST12', mat: 'chipboard', color: '#a99b85', img: '/img/materials/cb-u1362.jpg', tex: true, wood: true },
  'cb-h3198': { nameAr: 'خشب رمادي بني', code: 'H3198 ST19', mat: 'chipboard', color: '#867f6f', img: '/img/materials/cb-h3198.jpg', tex: true, wood: true },
  'cb-h1113': { nameAr: 'بلوط ريفي رمادي', code: 'H1113 ST10', mat: 'chipboard', color: '#918a7e', img: '/img/materials/cb-h1113.jpg', tex: true, wood: true },
  'cb-h1145': { nameAr: 'بلوط بني', code: 'H1145 ST10', mat: 'chipboard', color: '#9c8876', img: '/img/materials/cb-h1145.jpg', tex: true, wood: true },
  'cb-h13398': { nameAr: 'جوز عسلي', code: 'H13398 ST12', mat: 'chipboard', color: '#9a694c', img: '/img/materials/cb-h13398.jpg', tex: true, wood: true },
  'cb-u727': { nameAr: 'رمادي حجري', code: 'U727 ST9', mat: 'chipboard', color: '#94968f', img: '/img/materials/cb-u727.jpg' },
  'cb-u113': { nameAr: 'بيج كريمي', code: 'U113 ST9', mat: 'chipboard', color: '#e9ddc5', img: '/img/materials/cb-u113.jpg' },
  'cb-u156': { nameAr: 'رمادي فاتح دافئ', code: 'U156 ST9', mat: 'chipboard', color: '#dedace', img: '/img/materials/cb-u156.jpg' },
  'cb-u732': { nameAr: 'رمادي متوسط', code: 'U732 ST9', mat: 'chipboard', color: '#999d9c', img: '/img/materials/cb-u732.jpg' },
  'cb-u963': { nameAr: 'رمادي غامق', code: 'U963 ST9', mat: 'chipboard', color: '#767877', img: '/img/materials/cb-u963.jpg' },
  'cb-h1399': { nameAr: 'خشب أزرق رمادي', code: 'H1399 ST10', mat: 'chipboard', color: '#728091', img: '/img/materials/cb-h1399.jpg', tex: true, wood: true },
  'cb-h309': { nameAr: 'جوز داكن', code: 'H309 ST12', mat: 'chipboard', color: '#635251', img: '/img/materials/cb-h309.jpg', tex: true, wood: true },
  'cb-u999': { nameAr: 'أسود', code: 'U999 ST07', mat: 'chipboard', color: '#161617', img: '/img/materials/cb-u999.jpg' },
  'cb-u767': { nameAr: 'رمادي بني', code: 'U767 ST9', mat: 'chipboard', color: '#9a9286', img: '/img/materials/cb-u767.jpg' },
  'cb-u638': { nameAr: 'أزرق رمادي فاتح', code: 'U638 ST9', mat: 'chipboard', color: '#93a9b3', img: '/img/materials/cb-u638.jpg' },
  'cb-u645': { nameAr: 'أخضر زيتي غامق', code: 'U645 ST9', mat: 'chipboard', color: '#636d63', img: '/img/materials/cb-u645.jpg' },
  'cb-u104': { nameAr: 'أبيض', code: 'U104 ST9', mat: 'chipboard', color: '#ebebe9', img: '/img/materials/cb-u104.jpg' },
  'cb-u708': { nameAr: 'أزرق سماوي فاتح', code: 'U708 ST9', mat: 'chipboard', color: '#a8bdd0', img: '/img/materials/cb-u708.jpg' },
  'al-sindiyan': { nameAr: 'سنديان', code: 'SINDIYAN', mat: 'alu', color: '#806854', img: '/img/materials/al-sindiyan.jpg', tex: true, wood: true },
  'al-oka': { nameAr: 'أبيض محبّب', code: 'OKA', mat: 'alu', color: '#cfd6d3', img: '/img/materials/al-oka.jpg', tex: true },
  'al-natural': { nameAr: 'خشب طبيعي', code: 'NATURAL', mat: 'alu', color: '#ba8f6b', img: '/img/materials/al-natural.jpg', tex: true, wood: true },
  'al-n04': { nameAr: 'كريمي محبّب', code: 'N04', mat: 'alu', color: '#bfb6a0', img: '/img/materials/al-n04.jpg', tex: true },
  'al-mable': { nameAr: 'مابل فاتح', code: 'MABLE', mat: 'alu', color: '#d1b092', img: '/img/materials/al-mable.jpg', tex: true, wood: true },
  'al-brownesh': { nameAr: 'بني محمر', code: 'BROWNESH', mat: 'alu', color: '#743d18', img: '/img/materials/al-brownesh.jpg', tex: true, wood: true },
  'al-blakesh': { nameAr: 'بني داكن', code: 'BLAKESH', mat: 'alu', color: '#5b3d2f', img: '/img/materials/al-blakesh.jpg', tex: true, wood: true },
  'al-creamy': { nameAr: 'كريمي', code: 'CREAMY', mat: 'alu', color: '#d1c2a5', img: '/img/materials/al-creamy.jpg' },
  'al-champagne': { nameAr: 'شامبين', code: 'CHAMPAGNE', mat: 'alu', color: '#b3b19c', img: '/img/materials/al-champagne.jpg' },
  'al-white': { nameAr: 'أبيض', code: 'WHITE', mat: 'alu', color: '#f3f3f3', img: '/img/materials/al-white.jpg' },
  'al-beige': { nameAr: 'بيج', code: 'BEIGE', mat: 'alu', color: '#d4d7c1', img: '/img/materials/al-beige.jpg' },
  'al-gray': { nameAr: 'رمادي', code: 'CONCORD GRAY', mat: 'alu', color: '#cdd1cc', img: '/img/materials/al-gray.jpg' },
  'al-coral-green': { nameAr: 'أخضر مرجاني', code: 'CORAL GREEN', mat: 'alu', color: '#90ada5', img: '/img/materials/al-coral-green.jpg' },
  'al-titanium': { nameAr: 'فضي تيتانيوم', code: 'TITANIUM SILVER', mat: 'alu', color: '#c2ccc5', img: '/img/materials/al-titanium.jpg' },
  'fb-ly018': { nameAr: 'أزرق رمادي', code: 'LY018', mat: 'foam', color: '#647988', img: '/img/materials/fb-ly018.jpg' },
  'fb-ly016': { nameAr: 'أخضر رمادي', code: 'LY016', mat: 'foam', color: '#69786d', img: '/img/materials/fb-ly016.jpg' },
  'fb-g27704': { nameAr: 'خشب فحمي', code: 'G27704', mat: 'foam', color: '#626976', img: '/img/materials/fb-g27704.jpg', tex: true, wood: true },
  'fb-g30401': { nameAr: 'جوز فاتح', code: 'G30401', mat: 'foam', color: '#a07f6b', img: '/img/materials/fb-g30401.jpg', tex: true, wood: true },
  'fb-36-3': { nameAr: 'بلوط بني داكن', code: '36-3', mat: 'foam', color: '#8d6759', img: '/img/materials/fb-36-3.jpg', tex: true, wood: true },
  'fb-153-3': { nameAr: 'خشب رمادي ريفي', code: '153-3', mat: 'foam', color: '#76747c', img: '/img/materials/fb-153-3.jpg', tex: true, wood: true },
  'fb-g31202': { nameAr: 'خشب رمادي ناعم', code: 'G31202', mat: 'foam', color: '#919292', img: '/img/materials/fb-g31202.jpg', tex: true, wood: true },
  'fb-126-1': { nameAr: 'خرساني فاتح', code: '126-1', mat: 'foam', color: '#9a9d9c', img: '/img/materials/fb-126-1.jpg', tex: true },
  'fb-194-1': { nameAr: 'خرساني غامق', code: '194-1', mat: 'foam', color: '#878888', img: '/img/materials/fb-194-1.jpg', tex: true },
  white: { nameAr: 'أبيض ثلجي', color: '#f2f0eb' },
  cream: { nameAr: 'كريمي', color: '#e4d6bd' },
  greige: { nameAr: 'رمادي دافئ', color: '#b9ae9f' },
  sage: { nameAr: 'أخضر زيتي', color: '#7d8c70' },
  navy: { nameAr: 'كحلي', color: '#1f2e45' },
  charcoal: { nameAr: 'فحمي', color: '#2d2e30' },
  black: { nameAr: 'أسود ملكي', color: '#101010' },
  oak: { nameAr: 'خشب بلوط', color: '#c29a6b', wood: true, dark: '#8a6440' },
  walnut: { nameAr: 'خشب جوز', color: '#6a4631', wood: true, dark: '#3b2416' },
};
/** Material line of a colour id, or null for the old generic colours. */
export const matOf = (id) => CABINETS[id]?.mat || null;
/** Relative luminance (0 black … 1 white) of a colour id; unknown ids read as mid-tone. */
export function lum(id) {
  const hex = CABINETS[id]?.color || '#808080';
  const ch = (i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(1) + 0.7152 * ch(3) + 0.0722 * ch(5);
}
/** Colour as customers see it: line, name and sample code for catalogue colours. */
export const cabName = (id) => { const c = CABINETS[id]; return !c ? '' : c.mat ? `${MATS[c.mat].nameAr} ${c.nameAr} (${c.code})` : c.nameAr; };

export const COUNTERS = {
  villa: { nameAr: 'رخام بعروق بيج', kind: 'marble', base: '#efebe3', vein: '#a59a86', swatch: 'linear-gradient(125deg,#f2eee7 30%,#b7ab97 38%,#efeae1 46%,#f3efe8 62%,#c4b9a6 68%,#f2eee7 76%)' },
  calacatta: { nameAr: 'رخام كلكتا', kind: 'marble', base: '#f5f2ed', vein: '#a88d62', swatch: 'linear-gradient(135deg,#f6f3ee 40%,#c8b08a 50%,#f6f3ee 60%)' },
  carrara: { nameAr: 'رخام كرارا', kind: 'marble', base: '#eceef0', vein: '#878e96', swatch: 'linear-gradient(135deg,#eef0f2 40%,#9ba1a8 50%,#eef0f2 60%)' },
  marquina: { nameAr: 'رخام أسود', kind: 'marble', base: '#141414', vein: '#dcd8cf', swatch: 'linear-gradient(135deg,#161616 42%,#cfcac0 50%,#161616 58%)' },
  quartz: { nameAr: 'كوارتز أبيض', kind: 'speckle', base: '#f1efea', dots: ['#d9d5cd', '#c7c2b8', '#ffffff'], swatch: 'radial-gradient(circle,#d0cbc2 1px,#f2f0eb 1.5px) 0 0/6px 6px' },
  concrete: { nameAr: 'خرسانة رمادية', kind: 'concrete', base: '#9b9994', swatch: 'linear-gradient(135deg,#a3a19d,#8c8a86)' },
  granite: { nameAr: 'جرانيت داكن', kind: 'speckle', base: '#2b2b2d', dots: ['#5a5a5c', '#77746f', '#141414'], swatch: 'radial-gradient(circle,#66635e 1px,#2c2c2e 1.5px) 0 0/5px 5px' },
};

export const FLOORS = {
  beige: { nameAr: 'بورسلان بيج كبير', swatch: 'linear-gradient(135deg,#ddd3c1,#cfc3ae)' },
  marble: { nameAr: 'رخام أبيض فاخر', swatch: 'linear-gradient(135deg,#f3f1ec 45%,#c9c3b8 50%,#f3f1ec 55%)' },
  porcelain: { nameAr: 'بورسلان رمادي', swatch: 'linear-gradient(135deg,#bdbab4,#a9a69f)' },
  herringbone: { nameAr: 'باركيه متعرّج', swatch: 'repeating-linear-gradient(45deg,#b98d5f 0 6px,#a77b4e 6px 7px,#c49a6c 7px 13px,#9c7046 13px 14px)' },
  planks: { nameAr: 'ألواح خشب', swatch: 'repeating-linear-gradient(0deg,#c8a47a 0 9px,#9f7a52 9px 10px)' },
  travertine: { nameAr: 'ترافرتين بيج', swatch: 'linear-gradient(135deg,#e3d3b8,#cdb995)' },
  checker: { nameAr: 'شطرنج كلاسيك', swatch: 'conic-gradient(#1b1b1b 25%,#efede8 0 50%,#1b1b1b 0 75%,#efede8 0) 0 0/14px 14px' },
  nero: { nameAr: 'رخام داكن', swatch: 'linear-gradient(135deg,#1d1d1f 45%,#8d8a85 50%,#1d1d1f 55%)' },
};

export const WALLS = {
  'warm-white': { nameAr: 'أبيض دافئ', color: '#eee8df' },
  linen: { nameAr: 'كتّاني', color: '#e2d6c4' },
  greige: { nameAr: 'رمادي فاتح', color: '#d3cdc4' },
  sage: { nameAr: 'نعناعي هادئ', color: '#c7cdbd' },
  terracotta: { nameAr: 'طوبي ناعم', color: '#d6b39b' },
  charcoal: { nameAr: 'فحمي', color: '#47484a' },
};

// hood: chimney | canopy | integrated ; pendant: dome | globe | lantern | linear | rattan
// stool: modern | classic | gold | wood ; shelves: open shelves instead of one wall cabinet
// Wall units: solid fronts, glass on the end units, or glass everywhere (lit inside, dishes on shelves)
import { clampSize, clampW, clampT } from './3d/layout.js';

export const GLASS = {
  none: { nameAr: 'بدون زجاج' },
  accent: { nameAr: 'زجاج جزئي' },
  full: { nameAr: 'زجاج كامل' },
};

// upper: 'oak' = wall units (and the island) in timber; plinth: 'front' = plinth in the cabinets' colour
export const STYLES = {
  villa: { // copied from a kitchen HighLine built (photos projects/kitchen-6 to 8)
    nameAr: 'من شغلنا', descAr: 'نسخة 3D من مطبخ نفّذناه: كريمي مع خشب ورخام',
    door: 'slab', handle: 'flat', handleColor: '#1b1b1b', finish: 'matte', crown: false, led: true, upper: 'oak', plinth: 'front',
    hood: 'chimney', pendant: 'dome', stool: 'modern', shelves: false,
    defaults: { layout: 'grand', cabinet: 'cb-u113', counter: 'villa', floor: 'beige', wall: 'warm-white' },
  },
  modern: {
    nameAr: 'مودرن', descAr: 'أسطح لامعة وخطوط نظيفة ومقابض طولية',
    door: 'slab', handle: 'bar', handleColor: '#b9bcc0', finish: 'gloss', crown: false, led: true,
    hood: 'chimney', pendant: 'dome', stool: 'modern', shelves: false,
    defaults: { layout: 'island', cabinet: 'al-white', counter: 'calacatta', floor: 'porcelain', wall: 'warm-white' },
  },
  classic: {
    nameAr: 'كلاسيك', descAr: 'أبواب بإطارات ومقابض نحاسية وكرنيش علوي',
    door: 'shaker', handle: 'knob', handleColor: '#b08d57', finish: 'satin', crown: true, led: false,
    hood: 'canopy', pendant: 'lantern', stool: 'classic', shelves: false,
    defaults: { layout: 'u', cabinet: 'cb-u113', counter: 'carrara', floor: 'checker', wall: 'linen' },
  },
  neoclassic: {
    nameAr: 'نيو كلاسيك', descAr: 'إطارات رفيعة مع لمسات ذهبية هادئة',
    door: 'shaker', handle: 'bar', handleColor: '#c9a55c', finish: 'satin', crown: true, led: true,
    hood: 'canopy', pendant: 'globe', stool: 'gold', shelves: false,
    defaults: { layout: 'l', cabinet: 'al-champagne', counter: 'calacatta', floor: 'marble', wall: 'warm-white', glass: 'accent' },
  },
  minimal: {
    nameAr: 'مينيمال', descAr: 'بدون مقابض — بساطة مطلقة وألوان مطفية',
    door: 'slab', handle: 'none', handleColor: '#222222', finish: 'matte', crown: false, led: true,
    hood: 'integrated', pendant: 'linear', stool: 'wood', shelves: false,
    defaults: { layout: 'l', cabinet: 'al-coral-green', counter: 'concrete', floor: 'planks', wall: 'greige' },
  },
  wood: {
    nameAr: 'خشبي', descAr: 'دفء الخشب الطبيعي مع رفوف مفتوحة',
    door: 'slab', handle: 'bar', handleColor: '#1b1b1b', finish: 'wood', crown: false, led: true,
    hood: 'chimney', pendant: 'rattan', stool: 'wood', shelves: true,
    defaults: { layout: 'island', cabinet: 'cb-u1362', counter: 'quartz', floor: 'travertine', wall: 'warm-white' },
  },
  luxury: {
    nameAr: 'فاخر', descAr: 'أسود ملكي مع ذهبي وإضاءة مخفية',
    door: 'slab', handle: 'edge', handleColor: '#d4af37', finish: 'gloss', crown: false, led: true,
    hood: 'integrated', pendant: 'globe', stool: 'gold', shelves: false,
    defaults: { layout: 'u', cabinet: 'cb-u999', counter: 'marquina', floor: 'marble', wall: 'greige', glass: 'accent' },
  },
};

// ---------------- wardrobes ----------------
export const TYPES = { kitchen: { nameAr: 'مطبخ' }, wardrobe: { nameAr: 'دولاب' }, tv: { nameAr: 'وحدة تلفزيون' } };
// Presets match HighLine's own wardrobe lines; `kstyle` picks finish, handles and lamps.
export const WSTYLES = {
  glass: { nameAr: 'دولاب زجاج', img: '/img/site/projects/wardrobe-glass.webp', kstyle: 'neoclassic', defaults: { wfront: 'glass', wframe: 'gold', cabinet: 'al-champagne', wlayout: 'l', floor: 'marble', wall: 'warm-white' } },
  open: { nameAr: 'دولاب مفتوح', img: '/img/site/projects/wardrobe-open.webp', kstyle: 'wood', defaults: { wfront: 'open', wframe: 'black', cabinet: 'cb-u1362', wlayout: 'l', floor: 'travertine', wall: 'warm-white' } },
  modern: { nameAr: 'دولاب مودرن', img: '/img/site/projects/wardrobe-modern.webp', kstyle: 'modern', defaults: { wfront: 'slab', wframe: 'gold', cabinet: 'cb-u113', wlayout: 'wall', floor: 'porcelain', wall: 'linen' } },
  dark: { nameAr: 'دولاب عصري', img: '/img/site/projects/wardrobe-dark.webp', kstyle: 'luxury', defaults: { wfront: 'glass', wframe: 'black', cabinet: 'cb-h309', wlayout: 'l', floor: 'nero', wall: 'greige' } },
};
export const WLAYOUTS = { wall: { nameAr: 'جدار واحد' }, l: { nameAr: 'غرفة ملابس L' } };
export const WFRONTS = { glass: { nameAr: 'زجاج بإضاءة' }, open: { nameAr: 'مفتوح' }, slab: { nameAr: 'أبواب' }, sliding: { nameAr: 'سحّاب' } };
export const WFRAMES = { gold: { nameAr: 'ذهبي', color: '#c9a55c' }, black: { nameAr: 'أسود', color: '#1d1d1d' } };
export const ISLANDS = { yes: { nameAr: 'مع جزيرة' }, no: { nameAr: 'بدون جزيرة' } };

// ---------------- TV units ----------------
// Presets follow HighLine's living-room work: walnut + grey stone (the showroom unit), marble, wood slats, plain white.
// `accent` colours the niche panel; `kstyle` picks finish and handles.
export const TVSTYLES = {
  walnut: { nameAr: 'جوز ورمادي', kstyle: 'minimal', accent: '#3b3c3e', defaults: { tvwall: 'stone', display: 'right', niche: 'yes', cabinet: 'cb-h13398', floor: 'porcelain', wall: 'warm-white', tvsize: '75' } },
  marble: { nameAr: 'رخام فاخر', kstyle: 'luxury', accent: '#232325', defaults: { tvwall: 'marble', display: 'both', niche: 'no', cabinet: 'cb-u999', floor: 'marble', wall: 'greige', tvsize: '85' } },
  slats: { nameAr: 'شرائح خشب', kstyle: 'wood', accent: '#3b3c3e', defaults: { tvwall: 'slats', display: 'left', niche: 'no', cabinet: 'cb-u1362', floor: 'planks', wall: 'linen', tvsize: '65' } },
  white: { nameAr: 'أبيض بسيط', kstyle: 'modern', accent: '#d9d3c9', defaults: { tvwall: 'paint', display: 'both', niche: 'no', cabinet: 'cb-u104', floor: 'travertine', wall: 'greige', tvsize: '65' } },
};
export const TVWALLS = { stone: { nameAr: 'حجر رمادي' }, marble: { nameAr: 'رخام' }, slats: { nameAr: 'شرائح خشب' }, paint: { nameAr: 'دهان' } };
export const DISPLAYS = { right: { nameAr: 'يمين' }, left: { nameAr: 'يسار' }, both: { nameAr: 'الجهتين' }, none: { nameAr: 'بدون' } };
export const NICHES = { yes: { nameAr: 'مع لوح وفتحة مضيئة' }, no: { nameAr: 'بدون' } };
export const TVSIZES = { 55: { nameAr: '55 بوصة' }, 65: { nameAr: '65 بوصة' }, 75: { nameAr: '75 بوصة' }, 85: { nameAr: '85 بوصة' } };

/** Fill missing/unknown fields of a design from its style defaults. */
export function resolveDesign(d = {}) {
  if (d.type === 'wardrobe') return resolveWardrobe(d);
  if (d.type === 'tv') return resolveTv(d);
  const style = STYLES[d.style] ? d.style : 'modern';
  const def = STYLES[style].defaults;
  const out = {
    style,
    layout: LAYOUTS[d.layout] ? d.layout : def.layout,
    cabinet: CABINETS[d.cabinet] ? d.cabinet : def.cabinet,
    counter: COUNTERS[d.counter] ? d.counter : def.counter,
    floor: FLOORS[d.floor] ? d.floor : def.floor,
    wall: WALLS[d.wall] ? d.wall : def.wall,
    glass: GLASS[d.glass] ? d.glass : def.glass || 'none',
  };
  out.wa = clampSize(d.wa, 'wa', out.layout); // wall lengths in cm
  out.wb = clampSize(d.wb, 'wb', out.layout);
  out.type = 'kitchen';
  return out;
}

function resolveWardrobe(d) {
  const wstyle = WSTYLES[d.wstyle] ? d.wstyle : 'glass', def = WSTYLES[wstyle].defaults;
  return {
    type: 'wardrobe', wstyle, style: WSTYLES[wstyle].kstyle,
    wlayout: WLAYOUTS[d.wlayout] ? d.wlayout : def.wlayout,
    wfront: WFRONTS[d.wfront] ? d.wfront : def.wfront,
    wframe: WFRAMES[d.wframe] ? d.wframe : def.wframe,
    island: ISLANDS[d.island] ? d.island : 'yes',
    cabinet: CABINETS[d.cabinet] ? d.cabinet : def.cabinet,
    floor: FLOORS[d.floor] ? d.floor : def.floor,
    wall: WALLS[d.wall] ? d.wall : def.wall,
    ww: clampW(d.ww, 'ww'), wd: clampW(d.wd, 'wd'),
    // kitchen-only fields keep neutral values so shared code never sees undefined
    layout: 'l', counter: 'quartz', glass: 'none', wa: 0, wb: 0,
  };
}

function resolveTv(d) {
  const tvstyle = TVSTYLES[d.tvstyle] ? d.tvstyle : 'walnut', def = TVSTYLES[tvstyle].defaults;
  return {
    type: 'tv', tvstyle, style: TVSTYLES[tvstyle].kstyle,
    tvwall: TVWALLS[d.tvwall] ? d.tvwall : def.tvwall,
    display: DISPLAYS[d.display] ? d.display : def.display,
    niche: NICHES[d.niche] ? d.niche : def.niche,
    tvsize: TVSIZES[d.tvsize] ? String(d.tvsize) : def.tvsize,
    cabinet: CABINETS[d.cabinet] ? d.cabinet : def.cabinet,
    floor: FLOORS[d.floor] ? d.floor : def.floor,
    wall: WALLS[d.wall] ? d.wall : def.wall,
    tw: clampT(d.tw),
    // fields of the other types keep neutral values so shared code never sees undefined
    layout: 'l', counter: 'quartz', glass: 'none', wa: 0, wb: 0,
  };
}

const m = (cm) => (cm / 100).toFixed(1);
export function describeDesign(d) {
  const r = resolveDesign(d);
  if (r.type === 'wardrobe') {
    const size = r.wlayout === 'wall' ? `الجدار ${m(r.ww)}م` : `الجداران ${m(r.ww)}م × ${m(r.wd)}م`;
    return `${WSTYLES[r.wstyle].nameAr} • ${WLAYOUTS[r.wlayout].nameAr} • واجهات ${WFRONTS[r.wfront].nameAr}${r.wfront === 'glass' ? ' بإطار ' + WFRAMES[r.wframe].nameAr : ''} • لون ${cabName(r.cabinet)} • ${ISLANDS[r.island].nameAr} • أرضية ${FLOORS[r.floor].nameAr} • جدار ${WALLS[r.wall].nameAr} • ${size} (تقريبي)`;
  }
  if (r.type === 'tv') {
    return `وحدة تلفزيون ${TVSTYLES[r.tvstyle].nameAr} • جدار ${TVWALLS[r.tvwall].nameAr} • رفوف عرض ${DISPLAYS[r.display].nameAr} • ${r.niche === 'yes' ? NICHES.yes.nameAr : 'بدون لوح جانبي'} • شاشة ${TVSIZES[r.tvsize].nameAr} • لون ${cabName(r.cabinet)} • أرضية ${FLOORS[r.floor].nameAr} • جدار ${WALLS[r.wall].nameAr} • طول الجدار ${m(r.tw)}م (تقريبي)`;
  }
  const size = r.layout === 'straight' ? `الجدار ${m(r.wa)}م` : `الجداران ${m(r.wa)}م × ${m(r.wb)}م`;
  return `${STYLES[r.style].nameAr} • ${LAYOUTS[r.layout].nameAr} • خزائن ${cabName(r.cabinet)} • ${COUNTERS[r.counter].nameAr} • أرضية ${FLOORS[r.floor].nameAr} • جدار ${WALLS[r.wall].nameAr}${r.glass === 'none' ? '' : ' • خزائن علوية ' + GLASS[r.glass].nameAr} • ${size} (تقريبي)`;
}

// ---------------- projects: several designs (kitchen, wardrobe, TV unit) in one summary and one order ----------------
export const TYPE_ORDER = ['kitchen', 'wardrobe', 'tv'];
export const TYPE_NAME = { kitchen: 'مطبخ', wardrobe: 'دولاب', tv: 'وحدة تلفزيون' };
const ltr = (s) => `\u2066${s}\u2069`; // keeps "4.1 × 3.1" in order inside right-to-left text
const colourShort = (id) => { const c = CABINETS[id]; return !c ? '' : c.mat ? `${MATS[c.mat].nameAr} ${c.nameAr} (${ltr(c.code)})` : `لون ${c.nameAr}`; };

/** Title and two short lines for a design's tile in the project summary image. */
export function summaryLines(d) {
  const r = resolveDesign(d), colour = colourShort(r.cabinet);
  if (r.type === 'wardrobe') {
    const size = r.wlayout === 'wall' ? `${ltr(m(r.ww))} م` : `${ltr(`${m(r.ww)} × ${m(r.wd)}`)} م`;
    return { title: 'الدولاب', lines: [`${WSTYLES[r.wstyle].nameAr} • ${WLAYOUTS[r.wlayout].nameAr} • واجهات ${WFRONTS[r.wfront].nameAr}`, `${colour} • ${size}`] };
  }
  if (r.type === 'tv') {
    return { title: 'وحدة التلفزيون', lines: [`${TVSTYLES[r.tvstyle].nameAr} • جدار ${TVWALLS[r.tvwall].nameAr} • شاشة ${TVSIZES[r.tvsize].nameAr}`, `${colour} • جدار ${ltr(m(r.tw))} م`] };
  }
  const size = r.layout === 'straight' ? `${ltr(m(r.wa))} م` : `${ltr(`${m(r.wa)} × ${m(r.wb)}`)} م`;
  return { title: 'المطبخ', lines: [`${STYLES[r.style].nameAr} • ${LAYOUTS[r.layout].nameAr} • ${COUNTERS[r.counter].nameAr}`, `${colour} • ${size}`] };
}

export const sortByType = (ds) => [...ds].map((d) => resolveDesign(d)).sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));
/** "مشروع: مطبخ + دولاب + وحدة تلفزيون" for two or more designs, '' otherwise. */
export const projectTitle = (ds) => (ds && ds.length > 1 ? 'مشروع: ' + sortByType(ds).map((d) => TYPE_NAME[d.type]).join(' + ') : '');
/** An order's design text: every design of a project numbered, or the single design of an older order. */
export function describeOrderDesigns(o) {
  if (o?.designs?.length > 1) return sortByType(o.designs).map((d, i) => `${i + 1}) ${describeDesign(d)}`).join('\n');
  return o?.design?.style || o?.design?.type ? describeDesign(o.design) : '—';
}

// ---------------- project links: ?p=… carries every design of a project ----------------
/** The fields each design type keeps in a link (the rest come back from its style defaults). */
export const DESIGN_KEYS = {
  kitchen: ['style', 'layout', 'cabinet', 'counter', 'floor', 'wall', 'glass', 'wa', 'wb'],
  wardrobe: ['type', 'wstyle', 'wlayout', 'wfront', 'wframe', 'island', 'cabinet', 'floor', 'wall', 'ww', 'wd'],
  tv: ['type', 'tvstyle', 'tvwall', 'display', 'niche', 'tvsize', 'cabinet', 'floor', 'wall', 'tw'],
};
export const slimDesign = (d) => ({ type: d.type, ...Object.fromEntries(DESIGN_KEYS[d.type].map((k) => [k, d[k]])) });
/** URL-safe base64 of the designs' slim JSON. */
export const encodeProject = (ds) => btoa(JSON.stringify(ds.map((d) => slimDesign(resolveDesign(d))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Designer ⇄ home link: every design, the first one on screen, and the types the customer left out of the order (x). */
export const projectQuery = (ds, excluded = []) => { const x = [...excluded].filter((t) => ds.some((d) => d.type === t)); return `p=${encodeProject(ds)}${x.length && x.length < ds.length ? `&x=${x.join(',')}` : ''}`; };
export const excludedIn = (params, ds) => { const x = (params.get('x') || '').split(',').filter((t) => ds.some((d) => d.type === t)); return x.length < ds.length ? x : []; };
/** Designs from a project link, one per type, in link order; null for anything unreadable. */
export function decodeProject(s) {
  try {
    if (!s) return null;
    const list = JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/')));
    if (!Array.isArray(list)) return null;
    const seen = new Set(), out = [];
    for (const x of list.slice(0, 3)) { const d = resolveDesign(x); if (!seen.has(d.type)) { seen.add(d.type); out.push(d); } }
    return out.length ? out : null;
  } catch { return null; }
}
