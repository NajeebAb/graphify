// The photo tour's map: where each 360° photo was rendered from, which photos lead to which, and the detail tags.
// The rooms are the showroom set (PHOTO_HOME in homeplan.js) with a walnut TV wall. Positions are apartment-plan metres.
export const TOUR = {
  eye: 1.52,
  sizes: [{ id: 'xl', w: 6144 }, { id: 'l', w: 4096 }], // the folders each photo is published in and their greatest width, largest first (plus 's', a 1024 preview)
  rooms: { kitchen: 'kitchen', living: 'living', closet: 'closet' }, // where a room button lands
  tour: ['hall', 'kitchen', 'cook', 'dining', 'tv', 'living', 'closet', 'island', 'wardrobe', 'vanity'],
  points: {
    hall: { x: 6.05, z: 5.8, room: 'kitchen', nameAr: 'المدخل المفتوح', look: [2.4, 1.15, 1.6], links: ['kitchen', 'living', 'dining', 'tv'] },
    kitchen: { x: 4.75, z: 3.75, room: 'kitchen', nameAr: 'المطبخ', look: [1.7, 1.2, 0.9], links: ['cook', 'dining', 'hall', 'tv', 'living'] },
    cook: { x: 2.6, z: 1.25, room: 'kitchen', nameAr: 'داخل المطبخ', look: [1.0, 1.15, 0.5], links: ['kitchen', 'dining', 'tv'] },
    dining: { x: 0.95, z: 4.0, room: 'kitchen', nameAr: 'طاولة الطعام', look: [4.4, 1.05, 4.6], links: ['kitchen', 'cook', 'hall'] },
    tv: { x: 8.0, z: 1.6, room: 'living', nameAr: 'وحدة التلفزيون', look: [7.2, 1.3, 0.0], links: ['kitchen', 'living', 'hall', 'cook'] },
    living: { x: 8.75, z: 5.85, room: 'living', nameAr: 'الجلسة', look: [7.8, 1.15, 0.4], links: ['hall', 'tv', 'closet', 'kitchen'] },
    closet: { x: 12.75, z: 6.0, room: 'closet', nameAr: 'غرفة الملابس', look: [13.3, 1.2, 0.8], links: ['living', 'island', 'vanity', 'wardrobe'] },
    island: { x: 13.35, z: 3.75, room: 'closet', nameAr: 'جزيرة الإكسسوارات', look: [12.7, 1.2, 0.4], links: ['closet', 'vanity', 'wardrobe'] },
    wardrobe: { x: 12.42, z: 1.36, room: 'closet', nameAr: 'داخل الدواليب', look: [12.9, 1.3, 0.2], links: ['island', 'closet', 'vanity'] },
    vanity: { x: 15.25, z: 3.95, room: 'closet', nameAr: 'التسريحة', look: [16.8, 1.2, 4.5], links: ['island', 'closet', 'wardrobe'] },
  },
  // furniture footprints for the little map [x0, z0, x1, z1]
  floor: [[0, 0, 4.1, 0.6], [0, 0.6, 0.6, 3.1], [1.6, 1.85, 3.98, 2.75], [1.75, 4.97, 3.75, 5.93], [6.75, 4.1, 9.25, 5.1], [7.27, 2.72, 8.23, 3.68], [5.9, 0, 10.1, 0.42], [11.26, 0, 14.86, 0.6], [11.26, 0.6, 11.86, 2.8], [12.82, 1.95, 14.19, 2.65], [16.38, 4.05, 16.84, 5.15]],
  // type: which designer the "design one like it" link opens
  tags: [
    { id: 'front', type: 'kitchen', at: [0.61, 1.15, 0.92], title: 'واجهات جوز عسلي', text: 'خشب تشيبورد بلون الجوز H13398 ST12 من كتالوج هاي لاين، والعِرق متصل من درج لدرج.' },
    { id: 'top', type: 'kitchen', at: [2.55, 0.93, 0.34], title: 'رخام كلكتا', text: 'سطح العمل وظهر المطبخ من نفس الرخام بعروقه الذهبية، قطعة تكمّل الثانية.' },
    { id: 'oven', type: 'kitchen', at: [0.62, 1.32, 2.1], title: 'أفران مدمجة', text: 'عمود مرتفع للأفران بارتفاع مريح، جنب الثلاجة المخفية خلف نفس الواجهات.' },
    { id: 'led', type: 'kitchen', at: [3.8, 1.4, 0.33], title: 'إضاءة تحت الخزائن', text: 'شريط مخفي ينوّر سطح العمل بدون ما يبان مصدره.' },
    { id: 'isle', type: 'kitchen', at: [3.99, 0.55, 2.05], title: 'جزيرة بجوانب رخام', text: 'الرخام ينزل للأرض من الجانب، مع أدراج من الداخل وجلسة لثلاثة من الخارج.' },
    { id: 'wall', type: 'tv', at: [8.0, 2.28, 0.06], reach: 6.2, title: 'جدار تلفزيون رخام', text: 'تكسية رخام بعروق متقابلة خلف شاشة 85 بوصة، بدون سلك ظاهر.' },
    { id: 'shelves', type: 'tv', at: [6.3, 1.75, 0.43], reach: 6.2, title: 'رفوف عرض بإضاءة مخفية', text: 'عمودان من الجوز على جانبي الشاشة، وكل رف له إضاءته.' },
    { id: 'float', type: 'tv', at: [8.75, 0.36, 0.45], reach: 6.2, title: 'وحدة معلّقة', text: 'أدراج طويلة مرفوعة عن الأرض، سهلة التنظيف وتعطي الجلسة خفّة.' },
    { id: 'glass', type: 'wardrobe', at: [13.75, 1.45, 0.62], reach: 5.8, title: 'دواليب زجاج بإضاءة', text: 'أبواب زجاج مدخّن بإطار أسود، تشوف ملابسك كلها ومحميّة من الغبار.' },
    { id: 'acc', type: 'wardrobe', at: [13.51, 0.95, 2.3], title: 'جزيرة الإكسسوارات', text: 'ستة أدراج بسطح زجاج أسود للساعات والعطور والإكسسوارات.' },
    { id: 'long', type: 'wardrobe', at: [11.86, 1.3, 1.55], title: 'تقسيم على مقاسك', text: 'علاقات طويلة وقصيرة وأدراج وأحذية، نقسمها حسب ملابسك.' },
  ],
};
