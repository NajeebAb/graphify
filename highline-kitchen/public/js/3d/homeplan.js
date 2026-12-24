// Apartment plan: the customer's kitchen, living room (TV wall + sofa) and walk-in closet side by side along one
// back wall. Kitchen and living room share one open space; a partition with a door closes off the closet.
// Pure data (no Three.js) so it can be unit-tested in Node.
// World: inside face of the back wall at z = 0, of the left wall at x = 0; rooms open toward +z; 1 unit = 1 m.
// Each room keeps the coordinates its own designer uses (back wall z = 0, left wall x = 0), shifted right by `ox`.
import { layoutSpec, wardrobeSpec, tvSpec } from './layout.js';
import { resolveDesign } from '../designs.js';

export const HOME = {
  ZONE: 5.6, // room width the single-room plans are made for
  D: 7.2, // depth: a walkway behind the sofa, and a dining table in front of the kitchen
  WALL: 0.2, PART: 0.12, // outer wall and partition thickness
  CEIL: 2.75, SILL: 1.1, WIN_TOP: 2.2, WIN_W: 0.86,
  DOOR_W: 1.0, DOOR_H: 2.15, EYE: 1.62,
};

/** Showroom designs for the rooms the customer has not designed yet: the kitchen we really built, and rooms that go with it. */
export const SHOWROOM = {
  kitchen: { type: 'kitchen', style: 'villa' },
  wardrobe: { type: 'wardrobe', wstyle: 'glass', cabinet: 'cb-h13398', wframe: 'black', floor: 'herringbone', wall: 'warm-white' },
  tv: { type: 'tv', tvstyle: 'marble', wall: 'linen' },
};
/** The apartment in the 360° photos: one walnut + black family, with an island kitchen. The photo tour's map is drawn from it. */
export const PHOTO_HOME = { ...SHOWROOM, kitchen: { type: 'kitchen', style: 'modern', layout: 'island', cabinet: 'cb-h13398', floor: 'marble', wall: 'warm-white' } };

/** { kitchen, wardrobe, tv } from a project's design list (any order, any subset; null = showroom only). */
export function homeDesigns(list) {
  const out = {};
  for (const d of list || []) { const r = resolveDesign(d); if (!out[r.type]) out[r.type] = r; }
  for (const t of Object.keys(SHOWROOM)) if (!out[t]) out[t] = resolveDesign(SHOWROOM[t]);
  return out;
}

const win = (centre, w = HOME.WIN_W) => ({ kind: 'window', from: centre - w / 2, to: centre + w / 2, y0: HOME.SILL, y1: HOME.WIN_TOP });
/** Tall glass doors to the garden. */
const glazing = (centre, w) => ({ kind: 'window', from: centre - w / 2, to: centre + w / 2, y0: 0.06, y1: 2.42 });
/** A standing point and the direction to look (yaw 0 = toward -z, the back wall; positive turns left). */
const stand = (x, z, lookX, lookZ, lookY = 1.25) => ({ pos: [x, z], yaw: Math.atan2(-(lookX - x), -(lookZ - z)), pitch: Math.atan2(lookY - HOME.EYE, Math.hypot(lookX - x, lookZ - z)) });

/**
 * The floor plan. Most kitchens share one open space with the living room. The real kitchen (the grand plan) has cabinets on
 * three walls, so it is a room of its own, as built: a wall with a wide opening leads to the living room.
 */
export function homePlan({ kitchen, wardrobe, tv }) {
  const { ZONE, D, WALL, PART } = HOME;
  const k = layoutSpec(kitchen), t = tvSpec(tv), w = wardrobeSpec(wardrobe), G = k.grand;
  const kx = G ? G.W : ZONE, lx = G ? G.W + WALL : ZONE; // where the kitchen ends and the living room begins
  const px = lx + ZONE; // centre line of the living | closet partition
  const cx0 = px + PART / 2, W = cx0 + ZONE;
  const zones = [
    { id: 'kitchen', nameAr: 'المطبخ', x0: 0, x1: kx, ox: 0, ceil: G ? G.C : HOME.CEIL, spec: k, design: kitchen },
    { id: 'living', nameAr: 'الجلسة', x0: lx, x1: px - PART / 2, ox: lx, ceil: HOME.CEIL, spec: t, design: tv },
    { id: 'closet', nameAr: 'غرفة الملابس', x0: cx0, x1: W, ox: cx0, ceil: HOME.CEIL, spec: w, design: wardrobe },
  ];
  for (const z of zones) z.label = [(z.x0 + z.x1) / 2, z.ceil + 0.35, D / 2];

  // where to stand in each room: a step back from its main wall, looking at it
  const [kz, lz, cz] = zones;
  const sofa = t.sofa, tvX = lz.ox + 0.3 + t.tv.x;
  kz.stand = G ? stand(G.mid - 0.55, D - 0.5, G.mid + 0.1, 1.6, 1.15) : stand(4.3, 4.9, 1.9, 1.0);
  lz.stand = stand(tvX, Math.min(D - 0.5, sofa.z + 1.6), tvX, 0, 1.2); // behind the sofa, the whole seating area in view
  cz.stand = stand(cx0 + 4.2, 5.0, cx0 + 1.8, 0.8);

  // closet door: near the front, clear of a wardrobe run on the partition
  const door = { kind: 'door', from: D - 0.3 - HOME.DOOR_W, to: D - 0.3, y0: 0, y1: HOME.DOOR_H };
  const entranceX = (lz.x0 + lz.x1) / 2 + 1.2;
  // the living room gets its daylight through the open kitchen, or, when the kitchen is a room of its own, through a window of its own
  const front = G ? [...G.open.map(([a, b]) => ({ kind: 'window', from: a, to: b, y0: 0.06, y1: 2.42 })), glazing(lx + 1.65, 2.2)] : [glazing(2.6, 2.4)];
  const walls = [
    { id: 'back', axis: 'x', at: -WALL / 2, t: WALL, from: -WALL, to: W + WALL, normal: [0, -1],
      openings: zones.filter((z) => z.spec.windowX != null).map((z) => win(z.ox + z.spec.windowX)) },
    { id: 'front', axis: 'x', at: D + WALL / 2, t: WALL, from: -WALL, to: W + WALL, normal: [0, 1],
      openings: [...front, { kind: 'entrance', from: entranceX - 0.5, to: entranceX + 0.5, y0: 0, y1: HOME.DOOR_H }, glazing(cx0 + 3.2, 2.4)] },
    { id: 'left', axis: 'z', at: -WALL / 2, t: WALL, from: 0, to: D, normal: [-1, 0], openings: [] },
    { id: 'right', axis: 'z', at: W + WALL / 2, t: WALL, from: 0, to: D, normal: [1, 0], openings: [] },
    { id: 'partition', axis: 'z', at: px, t: PART, from: 0, to: D, normal: null, sides: ['living', 'closet'], openings: [door] },
  ];
  // the kitchen's own wall: its window over the sink looks into a light shaft, so only the kitchen's side is cut for it; past the cabinets it opens wide
  if (G) walls.push({ id: 'kitchen-wall', axis: 'z', at: G.W + WALL / 2, t: WALL, from: 0, to: D, normal: null, sides: ['kitchen', 'living'], openings: [
    { kind: 'niche', side: 'kitchen', from: G.win.z0, to: G.win.z1, y0: G.win.y0, y1: G.win.y1 }, { kind: 'opening', from: Math.max(5.2, G.B + 0.35), to: D - 0.4, y0: 0, y1: 2.3 }] });
  for (const wl of walls) wl.openings.sort((a, b) => a.from - b.from);

  const splits = walls.filter((q) => !q.normal).map((q) => q.at).sort((a, b) => a - b);
  return {
    zones, walls, size: { W, D },
    /** Which closed room x lies in, counted from the left: each has its own light and reflections. */
    spaceAt: (x) => splits.filter((s) => x > s).length,
    // the walk starts where the kitchen meets the living room, looking across the open plan into the kitchen; a kitchen of its own is entered at once
    spawn: G ? kz.stand : stand(ZONE + 0.25, D - 0.65, 2.6, 1.5),
  };
}
