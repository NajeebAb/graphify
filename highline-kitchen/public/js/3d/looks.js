// What every surface is really made of: which picture covers it, how large that picture is in metres, how shiny it is.
// The pictures are in /img/tex (written by scripts/photoreal/web-textures.py). Pure data, no Three.js.
//   t picture · s its size in metres [u, v] · c colour (or tint) · ro roughness · me metal · h/hs relief picture and depth in metres
//   cloth: t is a weave, dyed c · j: every part gets its own piece of the picture · run: grain follows the longest side · bev: rounded edge
//   em: gives light { c: colour, v: brightness seen, w: strength as a lamp, day: share by day } · glass · mirror · leaf · skip: not drawn
import { STYLES, CABINETS, WALLS, TVSTYLES } from '../designs.js';

/** Average colour of each picture, for light bouncing off it and for the moment before it has loaded. */
const AVG = Object.fromEntries(('art1:cabba8 art2:dfd7c6 art3:cbbfac cab-al-blakesh:5b3d2e cab-al-brownesh:743d18 cab-al-mable:d0af90 cab-al-n04:c0b8a2 cab-al-natural:bb906c cab-al-oka:ced6d3 '
  + 'cab-al-sindiyan:826a56 cab-cb-h1113:8f897c cab-cb-h1145:9c8775 cab-cb-h13398:97684b cab-cb-h1399:738091 cab-cb-h309:645251 cab-cb-h3198:857e6e cab-cb-u1362:ab9d87 cab-fb-126-1:999d9b cab-fb-153-3:797980 '
  + 'cab-fb-194-1:888988 cab-fb-36-3:8f695b cab-fb-g27704:656b78 cab-fb-g30401:a3816d cab-fb-g31202:939494 floor-checker:a09e9a floor-herringbone:9b7a5b floor-marble:dcd8d1 floor-nero:0b0b0b floor-planks:baa489 '
  + 'floor-porcelain:a7a19c floor-travertine:d5c2a2 m-apple:9a3a22 m-bark:4f5038 m-lemon:cda62a m-pachira:3a4f22 m-plant:5f6a48 m-stems:5f7040 m-table:8b6b4c rug1:cdc1ad rug2:c3b8a5 rug3:ddd5c7 '
  + 'st-calacatta:dfdad2 st-carrara:d5d5d5 st-concrete:a19e96 st-granite:303031 st-grey:d5d4d0 st-marquina:0b0b0b st-quartz:eae6e0 st-villa:e6e3dc st-villa-front:e3dfd5 floor-beige:e2dcce panel-v:fbfbfb st-wall:b5b0aa wd-oak:9e7e5b wd-gold:b9874a wd-walnut:9a715b wd-walnutdark:52382c').split(' ').map((x) => x.split(':')));
const lin = (h, i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const linear = (hex) => { const h = hex.replace('#', ''); return [lin(h, 0), lin(h, 2), lin(h, 4)]; };
/** Share of light a surface gives back, per colour. */
export function albedo(l) {
  const c = l.c ? linear(l.c) : [1, 1, 1], t = l.t && !l.cloth ? linear(AVG[l.t] || '999999') : [1, 1, 1], k = l.me ? 0.75 : 0.96;
  return c.map((x, i) => Math.min(0.88, x * t[i] * k));
}

const WARM = [1, 0.8, 0.58];
const metal = (c, ro = 0.26) => ({ c, ro, me: 1, bev: 0.0006 });
const paint = (c, ro = 0.62) => ({ c, ro, bev: 0 });
const cloth = (c, weave = 'linen', o = {}) => ({ t: 'cl-' + weave, s: [weave === 'boucle' ? 0.22 : 0.2, weave === 'boucle' ? 0.22 : 0.2], c, ro: 0.94, cloth: true, hs: weave === 'boucle' ? 0.0022 : 0.0009, ...o });
const wood = (t, o = {}) => ({ t, s: [1.3, 1.3], ro: 0.42, j: true, run: true, hs: 0.0004, h: t, bev: 0.0012, ...o });
const FLOOR = { marble: [4.8, 0.09], porcelain: [2.4, 0.32], checker: [3.2, 0.08], planks: [3.6, 0.36], travertine: [2.4, 0.4], herringbone: [3.4, 0.32], nero: [2.4, 0.1], beige: [3.6, 0.3] };
const STONE = { calacatta: [2.9, 0.1], carrara: [2.3, 0.1], marquina: [2.6, 0.09], quartz: [0.6, 0.16], granite: [0.6, 0.14], concrete: [2.4, 0.5], villa: [2.9, 0.13] };
const BRASS = '#d9b36c', BRONZE = '#b88752';

/** The company's cabinet colour as a surface: its sample photo for woods and textures, its measured colour for plain ones. */
export function cabinetLook(design) {
  const cab = CABINETS[design.cabinet], fin = STYLES[design.style].finish, ro = { gloss: 0.11, satin: 0.3, matte: 0.46, wood: 0.4 }[fin] ?? 0.4;
  if (cab.tex) return { t: 'cab-' + design.cabinet, s: [1.12, 1.12], ro: cab.wood && fin === 'gloss' ? 0.24 : Math.max(ro, 0.2), j: true, h: 'cab-' + design.cabinet, hs: 0.0003, bev: 0.0014 };
  if (cab.wood) return wood(design.cabinet === 'walnut' ? 'wd-walnut' : 'wd-oak', { run: false });
  return { c: cab.color, ro, bev: 0.0014 };
}

/** name → look for everything a palette makes. Names: p.<palette key>, fm.<furniture key>, tv.<TV key>, counter, floor. */
export function looksFor(design) {
  const st = STYLES[design.style], hc = st.handleColor, gold = ['#d4af37', '#c9a55c'].includes(hc), hm = hc === '#b9bcc0' ? metal('#c4c3c1', 0.24) : hc === '#1b1b1b' || hc === '#222222' ? metal('#35332f', 0.36) : metal(gold ? BRASS : BRONZE, 0.2);
  const front = cabinetLook(design), flat = st.handle === 'flat', black = { c: '#1b1b1c', ro: 0.36, bev: 0.001 }, steel = metal('#c2c1bf', 0.24), dark = metal('#59595b', 0.3), [fs, fr] = FLOOR[design.floor] || FLOOR.porcelain, [cs, cr] = STONE[design.counter] || STONE.calacatta;
  const led = (v, w, day = 0.45) => ({ em: { c: WARM, v, w, day } }), wall = (WALLS[design.wall] || WALLS['warm-white']).color, tv = TVSTYLES[design.tvstyle];
  const oak = wood('wd-oak'), walnut = wood('wd-walnutdark'), wframe = design.wframe === 'black' ? metal('#2f2d2b', 0.34) : metal(BRASS, 0.2), SCAN = (t, ro, o) => ({ t, s: null, ro, ...o });
  const L = {
    'p.front': front, 'p.carcass': front, 'p.upper': st.upper === 'oak' ? wood('wd-oak', { c: '#f6dbb0', ro: 0.44, s: [1.1, 1.5] }) : front, 'p.islandOak': st.upper === 'oak' ? wood('wd-gold', { ro: 0.44, s: [1.1, 1.5] }) : front, 'p.gap': { em: { c: [1, 0.92, 0.84], v: 0.045, w: 0, day: 1 } }, 'p.plinth': st.plinth === 'front' ? front : black, 'p.handle': flat ? { c: '#161616', ro: 0.42, bev: 0.0008 } : hm, 'p.accent': hm, 'p.steel': steel, 'p.brushed': steel, 'p.basin': metal('#b9b8b6', 0.34), 'p.darkSteel': dark, 'p.chrome': metal('#eeeeee', 0.07), 'p.blackGlass': { c: '#111112', ro: 0.05, bev: 0.001 },
    'p.clearGlass': { glass: true }, 'p.smokeGlass': { glass: true, dim: 0.5 }, 'p.shadow': { c: '#0c0c0c', ro: 0.9 }, 'p.led': led(9, 1.6), 'p.toe': led(6, 0.26, 0.35), 'p.display': { em: { c: [0.35, 0.68, 1], v: 1.1, w: 0, day: 1 } }, 'p.wall': paint(wall), 'p.ceiling': paint('#f5f3ee', 0.8), 'p.bulkhead': paint(wall), 'p.skirting': { c: '#f3f1ec', ro: 0.32, bev: 0.002 },
    'p.trim': { c: '#f3f1ec', ro: 0.32 }, 'p.frame': black, 'p.sky': { sky: true }, 'p.spot': led(26, 0.34, 0.8), 'p.spotMain': led(26, 8, 0.034), 'p.spotRing': { c: '#e8e6e1', ro: 0.4 }, 'p.bulb': led(30, 1.1, 0.35), 'p.shade': st.pendant === 'dome' ? { c: '#191919', ro: 0.16, both: true } : { ...metal(BRASS, 0.24), both: true }, 'p.opal': led(4.2, 0.95, 0.4),
    'p.rattan': { c: '#c9ad80', ro: 0.6, both: true }, 'p.fabric': cloth(st.stool === 'gold' ? '#ece4d8' : st.stool === 'classic' ? '#e2d8c9' : '#4b4c4e', st.stool === 'gold' ? 'boucle' : 'linen'), 'p.oak': oak, 'p.darkWood': walnut, 'p.ceramic': { c: '#e9e4dc', ro: 0.26 }, 'p.ceramicDark': { c: '#3b3835', ro: 0.42 }, 'p.terracotta': { c: '#b9775a', ro: 0.8 },
    'p.soil': { c: '#33271d', ro: 0.95 }, 'p.leaf': { c: '#46622f', ro: 0.5, both: true }, 'p.leaf2': { c: '#64803f', ro: 0.5, both: true }, 'p.orange': { c: '#d9812f', ro: 0.45 }, 'p.lemon': { c: '#d9bb3a', ro: 0.45 }, 'p.apple': { c: '#8d3a26', ro: 0.35 }, 'p.book1': cloth('#7d4a35'), 'p.book2': cloth('#d9cdb8'), 'p.book3': cloth('#36423b'), 'p.paper': { c: '#ece4d4', ro: 0.9 },
    'p.stoolLeg': st.stool === 'wood' ? oak : st.stool === 'gold' ? metal(BRASS, 0.24) : st.stool === 'classic' ? walnut : metal('#33312f', 0.36), 'p.wframe': wframe, 'p.mirror': { mirror: true, c: '#f0f2f2', ro: 0.02, me: 1 }, 'p.rug': { t: 'rug1', s: null, fit: true, ro: 0.97 }, 'p.velvet': cloth('#4a4242'), 'p.leather': { c: '#7d5236', ro: 0.42, bev: 0.004 }, 'p.garden': { sky: true },
    // the grand plan (villa.js)
    'p.panel': { t: 'panel-v', c: '#e3dccd', s: [0.115, 0.115], ro: 0.5, h: 'panel-v-h', hs: 0.002, bev: 0 }, 'p.track': { c: '#131313', ro: 0.46, bev: 0.0006 }, 'p.visor': { c: '#0c0c0d', ro: 0.1, bev: 0.001 }, 'p.iron': { c: '#1c1c1d', ro: 0.62, bev: 0.0008 }, 'p.socket': { c: '#141415', ro: 0.28, bev: 0.0008 }, 'p.ovenIn': { c: '#1d1712', ro: 0.12 }, 'p.redDigits': { em: { c: [1, 0.06, 0.03], v: 2.2, w: 0, day: 1 } },
    'p.fridgeSide': metal('#8b8c8e', 0.42), 'p.lidGlass': { c: '#c3cccb', ro: 0.03, bev: 0 }, 'p.slabFront': design.counter === 'villa' ? { t: 'st-villa-front', c: '#e4e0d6', s: null, fit: true, ro: 0.13, bev: 0 } : { t: 'st-' + (design.counter || 'calacatta'), s: [cs, cs], ro: cr, bev: 0 }, 'p.shellBlack': { c: '#0d0d0e', ro: 0.52 }, 'p.leafDark': { c: '#2b4220', ro: 0.46, both: true }, 'p.petal': { c: '#f4f0e4', ro: 0.7, both: true },
    'p.ledSoft': { em: { c: [1, 0.86, 0.67], v: 9, w: 0.62, day: 0.45 } }, 'p.frost': { sky: true, frost: true }, 'p.globe': { em: { c: [1, 0.98, 0.955], v: 7, w: 0.42, day: 0.4 } }, 'p.spotCool': { em: { c: [0.95, 0.975, 1], v: 26, w: 1.2, day: 0.4 } }, 'p.hoodSpot': { em: { c: [0.24, 0.38, 1], v: 20, w: 4.4, day: 0.8 } }, 'p.bulbWarm': { em: { c: WARM, v: 16, w: 0.4, day: 0.45 } },
    'p.pot': { c: '#3a3836', ro: 0.6 }, 'p.potLight': { c: '#dcd4c7', ro: 0.6 }, 'p.steelDark': dark, 'p.art': { t: 'art1', s: null, fit: true, ro: 0.75 },
    't-apple': SCAN('m-apple', 0.34), 't-lemon': SCAN('m-lemon', 0.42), 't-stems': SCAN('m-stems', 0.5, { leaf: true, cut: 0.45, both: true, thin: true }), 't-plant': SCAN('m-plant', 0.6, { both: true }), 't-pachira': SCAN('m-pachira', 0.42, { leaf: true, both: true, thin: true }), 't-bark': SCAN('m-bark', 0.85), 't-table': SCAN('m-table', 0.4),
    counter: { t: 'st-' + (design.counter || 'calacatta'), s: [cs, cs], ro: cr, bev: 0.002, ...(design.counter === 'concrete' ? { h: 'st-concrete-h', hs: 0.0008 } : {}) }, floor: { floor: true, t: 'floor-' + (design.floor || 'porcelain'), s: [fs, fs], ro: fr, h: `floor-${design.floor || 'porcelain'}-h`, hs: 0.0007 },
    'tv.accent': paint(tv?.accent || '#3b3c3e', 0.6), 'tv.joint': { c: '#77736d', ro: 0.9 }, 'tv.backing': { c: '#24211f', ro: 0.8 }, 'tv.bezel': black, 'tv.screen': { c: '#08080a', ro: 0.16 }, 'tv.speaker': cloth('#1f1f20'), 'tv.stone': { t: 'st-wall', s: [2.6, 2.6], ro: 0.6, h: 'st-wall-h', hs: 0.0015, j: true }, 'tv.marble': { t: 'st-calacatta', s: [2.9, 2.9], ro: 0.09, j: true },
    'fm.sofa': cloth('#d8cfc1', 'wool'), 'fm.boucle': cloth('#ece5da', 'boucle'), 'fm.linen': cloth('#e2d8c9'), 'fm.velvet': cloth('#4a4f48'), 'fm.pillows0': cloth('#9c6549'), 'fm.pillows1': cloth('#e9dfce'), 'fm.pillows2': cloth('#4d5d4e'), 'fm.pillows3': cloth('#b99a68'), 'fm.marble': { t: 'st-calacatta', s: [2.2, 2.2], ro: 0.1, bev: 0.002 }, 'fm.walnut': walnut, 'fm.oak': oak,
    'fm.brass': metal(BRASS, 0.24), 'fm.black': metal('#33312f', 0.36), 'fm.lacquer': { c: '#ece8e0', ro: 0.28, bev: 0.0015 }, 'fm.sheer': { sheer: true, c: '#f7f4ee' }, 'fm.drape': cloth('#cdbda6', 'linen', { both: true, thin: true }), 'fm.gypsum': paint('#f5f3ee', 0.8), 'fm.led': led(7, 1.4), 'fm.mirror': { mirror: true, c: '#f0f2f2', ro: 0.02, me: 1 },
    'fm.table': wood('wd-oak', { ro: 0.36, j: false }), 'fm.runner': cloth('#8d8474'), 'fm.shade': { em: { c: [1, 0.84, 0.64], v: 1.5, w: 0.5, day: 0.4 } }, 'fm.cove': led(6, 0.9, 0.3), 'fm.halo': led(6, 0.7, 0.5),
    'fm.rugs0': { t: 'rug1', s: null, fit: true, ro: 0.97 }, 'fm.rugs1': { t: 'rug2', s: null, fit: true, ro: 0.97 }, 'fm.rugs2': { t: 'rug3', s: null, fit: true, ro: 0.97 }, 'fm.arts0': { t: 'art1', s: null, fit: true, ro: 0.8 }, 'fm.arts1': { t: 'art2', s: null, fit: true, ro: 0.8 }, 'fm.arts2': { t: 'art3', s: null, fit: true, ro: 0.8 },
    // the home model seen from outside: plain surfaces, not part of the light calculation
    'sh.outside': { flat: true, both: true, c: '#e6e0d6' }, 'sh.cut': { flat: true, c: '#8b8175' }, 'sh.base': { flat: true, c: '#cfc7ba' }, 'sh.trim': { c: '#f1eee8', ro: 0.35, bev: 0.002 }, 'sh.door': { c: '#ebe7df', ro: 0.4, bev: 0.002 },
    'fm.books0': cloth('#2f3a34'), 'fm.books1': cloth('#c9b79c'), 'fm.books2': cloth('#8a4a2f'), 'fm.books3': cloth('#e8e2d6'), 'fm.paper': { c: '#f0eadf', ro: 0.85 },
  };
  ['#ece6dc', '#b49f86', '#7c6c5b', '#3a3734', '#f1ede6', '#5f7080', '#9b958d', '#56463a'].forEach((c, i) => { L['p.cloth' + i] = cloth(c, 'linen'); });
  return L;
}
