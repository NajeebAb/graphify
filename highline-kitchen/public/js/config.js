// Company settings (from highline-kitchen.com). Edit these values, then redeploy.
export const CONFIG = {
  brandAr: 'هاي لاين للمطابخ',
  brandEn: 'HighLine Kitchen',
  // WhatsApp number in international format, digits only
  whatsapp: '966506573897',
  phones: [{ display: '+966 50 657 3897', tel: '+966506573897' }], // the only contact number shown on the site
  email: 'Info@highline-kitchen.com',
  address: 'جدة – حي السلامة – شارع قريش',
  responseTime: 'خلال 24 إلى 48 ساعة',
  // Showroom hours (Saudi time). days: 0 = Sunday … 6 = Saturday; periods as HH:MM.
  hours: {
    daysAr: 'من السبت إلى الخميس', closedAr: 'الجمعة: مغلق',
    periodsAr: ['9:00 صباحاً – 12:00 ظهراً', '5:00 عصراً – 10:30 مساءً'],
    days: [6, 0, 1, 2, 3, 4], periods: [['09:00', '12:00'], ['17:00', '22:30']],
  },
  // Showroom location
  mapUrl: 'https://maps.app.goo.gl/7oJuj83j1J5Q8PcK6',
  mapEmbed: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3709.7142718192217!2d39.1583165!3d21.5970735!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x15c3d1ed40d8fb4d%3A0x43970641b992ef0b!2zSGlnaExpbmUgS2l0Y2hlbiB8INmH2KfZiiDZhNin2YrZhiDZhNmE2YXYt9in2KjYrg!5e0!3m2!1sar!2ssa!4v1788371871326!5m2!1sar!2ssa',
  socials: {
    instagram: 'https://www.instagram.com/highline_kitchen',
    tiktok: 'https://www.tiktok.com/@highline.kitchen',
    snapchat: 'https://www.snapchat.com/add/highlinekitchen',
    x: 'https://x.com/HighlineKitchen',
    facebook: 'https://www.facebook.com/profile.php?id=61560584368715',
    linkedin: 'https://www.linkedin.com/company/highline-kitchen/',
  },
  // Where orders are saved. Empty = this same site (Netlify). The Hostinger copy (npm run build:hostinger) sets the Netlify address here.
  api: '',
  // Google Ads account id (AW-…) and the label of each result. Empty id = nothing is loaded or sent.
  googleAds: { id: 'AW-17869612447', order: 'qMFUCPy8n9MdEJ_L8shC', whatsapp: '4chTCJe9n9MdEJ_L8shC', call: '47WHCICandMdEJ_L8shC' },
  // Policy pages (moved from the old WordPress site)
  links: { warranty: '/warranty', privacy: '/privacy', terms: '/terms' },

  cities: ['جدة', 'مكة المكرمة', 'المدينة المنورة', 'الطائف', 'رابغ', 'ينبع', 'الرياض', 'الدمام', 'الخبر', 'أبها', 'خميس مشيط', 'جازان', 'تبوك', 'أخرى'],
  contactTimes: ['صباحاً (9 - 12)', 'ظهراً (12 - 4)', 'مساءً (4 - 9)', 'أي وقت'],
};
