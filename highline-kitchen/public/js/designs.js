// Catalog of styles, colors, countertops and layouts. Ids must be lowercase slugs
// (the server only accepts [a-z0-9-]).

export const LAYOUTS = {
  straight: { nameAr: 'مستقيم', descAr: 'جدار واحد — مثالي للمساحات الضيقة' },
  l: { nameAr: 'حرف L', descAr: 'جداران متلاصقان — الأكثر طلباً' },
  u: { nameAr: 'حرف U', descAr: 'ثلاث جهات مع بار جلسة' },
  island: { nameAr: 'L مع جزيرة', descAr: 'جزيرة وسطية للجلسات العائلية' },
};

export const CABINETS = {
  white: { nameAr: 'أبيض ثلجي', color: '#f3f1ec' },
  cream: { nameAr: 'كريمي', color: '#e6d9c2' },
  greige: { nameAr: 'رمادي دافئ', color: '#bdb3a6' },
  sage: { nameAr: 'أخضر زيتي', color: '#7f8f72' },
  navy: { nameAr: 'كحلي', color: '#22324a' },
  charcoal: { nameAr: 'فحمي', color: '#2e2f31' },
  black: { nameAr: 'أسود ملكي', color: '#121212' },
  oak: { nameAr: 'خشب بلوط', color: '#c49a6c', wood: true, dark: '#8f6a43' },
  walnut: { nameAr: 'خشب جوز', color: '#6b4630', wood: true, dark: '#3d2617' },
};

export const COUNTERS = {
  calacatta: { nameAr: 'رخام كلكتا', kind: 'marble', base: '#f4f1ec', vein: '#b49a72', swatch: 'linear-gradient(135deg,#f6f3ee 40%,#c8b08a 50%,#f6f3ee 60%)' },
  carrara: { nameAr: 'رخام كرارا', kind: 'marble', base: '#eceef0', vein: '#8f959c', swatch: 'linear-gradient(135deg,#eef0f2 40%,#9ba1a8 50%,#eef0f2 60%)' },
  marquina: { nameAr: 'رخام أسود', kind: 'marble', base: '#151515', vein: '#d8d4cc', swatch: 'linear-gradient(135deg,#161616 42%,#cfcac0 50%,#161616 58%)' },
  quartz: { nameAr: 'كوارتز أبيض', kind: 'speckle', base: '#f1efea', dots: ['#d9d5cd', '#c7c2b8', '#ffffff'], swatch: 'radial-gradient(circle,#d0cbc2 1px,#f2f0eb 1.5px) 0 0/6px 6px' },
  concrete: { nameAr: 'خرسانة رمادية', kind: 'concrete', base: '#9d9b97', swatch: 'linear-gradient(135deg,#a3a19d,#8c8a86)' },
  granite: { nameAr: 'جرانيت داكن', kind: 'speckle', base: '#2c2c2e', dots: ['#5a5a5c', '#77746f', '#141414'], swatch: 'radial-gradient(circle,#66635e 1px,#2c2c2e 1.5px) 0 0/5px 5px' },
};

export const STYLES = {
  modern: {
    nameAr: 'مودرن', descAr: 'أسطح لامعة وخطوط نظيفة ومقابض طولية',
    door: 'slab', handle: 'bar', handleColor: '#b9bcc0', roughness: 0.18, crown: false, led: true,
    defaults: { layout: 'island', cabinet: 'white', counter: 'calacatta' },
  },
  classic: {
    nameAr: 'كلاسيك', descAr: 'أبواب بإطارات ومقابض نحاسية وكرنيش علوي',
    door: 'shaker', handle: 'knob', handleColor: '#b08d57', roughness: 0.55, crown: true, led: false,
    defaults: { layout: 'u', cabinet: 'cream', counter: 'carrara' },
  },
  neoclassic: {
    nameAr: 'نيو كلاسيك', descAr: 'إطارات رفيعة مع لمسات ذهبية هادئة',
    door: 'shaker', handle: 'bar', handleColor: '#c9a55c', roughness: 0.45, crown: true, led: true,
    defaults: { layout: 'l', cabinet: 'greige', counter: 'calacatta' },
  },
  minimal: {
    nameAr: 'مينيمال', descAr: 'بدون مقابض — بساطة مطلقة وألوان مطفية',
    door: 'slab', handle: 'none', handleColor: '#222222', roughness: 0.75, crown: false, led: false,
    defaults: { layout: 'l', cabinet: 'sage', counter: 'concrete' },
  },
  wood: {
    nameAr: 'خشبي', descAr: 'دفء الخشب الطبيعي مع مقابض سوداء',
    door: 'slab', handle: 'bar', handleColor: '#1b1b1b', roughness: 0.6, crown: false, led: true,
    defaults: { layout: 'island', cabinet: 'oak', counter: 'quartz' },
  },
  luxury: {
    nameAr: 'فاخر', descAr: 'أسود ملكي مع ذهبي وإضاءة مخفية',
    door: 'slab', handle: 'edge', handleColor: '#d4af37', roughness: 0.12, crown: false, led: true,
    defaults: { layout: 'u', cabinet: 'black', counter: 'marquina' },
  },
};

/** Fill missing/unknown fields of a design from its style defaults. */
export function resolveDesign(d = {}) {
  const style = STYLES[d.style] ? d.style : 'modern';
  const def = STYLES[style].defaults;
  return {
    style,
    layout: LAYOUTS[d.layout] ? d.layout : def.layout,
    cabinet: CABINETS[d.cabinet] ? d.cabinet : def.cabinet,
    counter: COUNTERS[d.counter] ? d.counter : def.counter,
  };
}

export function describeDesign(d) {
  const r = resolveDesign(d);
  return `${STYLES[r.style].nameAr} • ${LAYOUTS[r.layout].nameAr} • خزائن ${CABINETS[r.cabinet].nameAr} • ${COUNTERS[r.counter].nameAr}`;
}
