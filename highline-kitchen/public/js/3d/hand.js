// Moving around a room by hand, the same on every page: one finger (or the mouse) turns the view, two fingers or the wheel
// walk, and a tap walks to what was tapped. Also what the hand has to know about the room: where one can stand.
import * as THREE from '/vendor/three.module.min.js';
import { makeGrid, blockRect, inflate, isFree, nearestFree } from './nav.js';

const BODY = 0.27; // walking keeps this far from walls and furniture

/** Where one can stand in a W × D room, from what is actually there: every mesh between the floor and head height blocks. raw: without the space for the body. */
export function floorGrid(group, { W, D }, seen = () => true) {
  const raw = makeGrid({ x0: -0.4, z0: -0.4, x1: W + 0.4, z1: D + 0.4, cell: 0.08 }), b = new THREE.Box3();
  group.traverse((o) => {
    if (!o.isMesh || !o.geometry || !seen(o)) return; b.setFromObject(o);
    if (b.max.y < 0.05 || b.min.y > 1.7) return; // flat on the floor (rugs) or overhead (pendants, wall units)
    if (b.max.x - b.min.x > W + 0.01 || b.max.z - b.min.z > D + 0.01) return; // the base under a whole model
    blockRect(raw, b.min.x, b.min.z, b.max.x, b.max.z);
  });
  const grid = inflate(raw, BODY); for (const [a, b, c, d] of [[-9, -9, 0, D + 9], [W, -9, W + 9, D + 9], [-9, -9, W + 9, 0], [-9, D, W + 9, D + 9]]) blockRect(grid, a, b, c, d); // behind the walls is nowhere to stand
  return { raw, grid };
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const glassy = (h) => h.object.material?.transparent && h.object.material.opacity < 0.3 && h.point.y > 0.02;
/** What a tap at (clientX, clientY) means: { x, z } a free place on the floor, or the place in front of what was tapped with `at`, the tapped point to look at. null: nowhere to go. */
export function tapTarget(canvas, camera, group, grid, clientX, clientY) {
  const r = canvas.getBoundingClientRect(); ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObject(group, true).find((q) => shown(q.object) && !glassy(q)); if (!h) return null;
  const { x, y, z } = h.point, floor = y < 0.03; if (floor && isFree(grid, x, z)) return { x, z };
  if (floor) { const p = nearestFree(grid, x, z, 0.6); return p && { x: p[0], z: p[1] }; }
  // something on a wall or a table: a step back from it, so that it is in full view; from there, another tap goes right up to it
  const dx = camera.position.x - x, dz = camera.position.z - z, d = Math.hypot(dx, dz) || 1, back = d > 1.9 ? 1.5 / d : 0, p = (back && nearestFree(grid, x + dx * back, z + dz * back, 0.7)) || nearestFree(grid, x, z, 1.6);
  return p && { x: p[0], z: p[1], at: [x, y, z] };
}
/** Walk to a tapTarget(); arriving, look at what was tapped. */
export function goTo(walk, t) {
  if (!t) return false; if (!t.at) return walk.glideTo(t.x, t.z); const dx = t.at[0] - t.x, dz = t.at[2] - t.z, d = Math.hypot(dx, dz);
  return walk.glideTo(t.x, t.z, { endYaw: Math.atan2(-dx, -dz), endPitch: Math.max(-0.75, Math.min(0.6, Math.atan2(t.at[1] - 1.62, Math.max(0.5, d)))) });
}

/**
 * Listens to fingers and mouse on the canvas while active() says so.
 * onStart(): any touch, before anything else. onLook(dx, dy): one finger, in px (with a little swing after letting go).
 * onWalk(forward, right): two fingers or the wheel, in metres. onTap(x, y). onHover(x, y | null): the mouse without a button.
 */
export function bindHand(canvas, { active, onStart, onLook, onWalk, onTap, onHover }) {
  const down = new Map(); let tap = null, swing = [];
  const off = [], on = (type, fn, opts) => { canvas.addEventListener(type, fn, opts); off.push(() => canvas.removeEventListener(type, fn, opts)); };
  const spread = () => { const [a, b] = [...down.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  on('pointerdown', (e) => {
    onStart?.(); if (!active() || (e.pointerType === 'mouse' && e.button)) return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { canvas.setPointerCapture(e.pointerId); } catch { /* the finger is already up */ }
    tap = down.size === 1 ? { t: e.timeStamp, moved: 0 } : null; swing = []; // the event's own time: on a busy phone it is handled late
  });
  on('pointermove', (e) => {
    if (!active()) return; const p = down.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') onHover?.(e.clientX, e.clientY); return; }
    const two = down.size === 2 ? spread() : null, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; // movementX is missing on some phones
    if (two) { const q = spread(); onWalk((q.d - two.d) * 0.009 + (q.y - two.y) * 0.006, (two.x - q.x) * 0.006); return; } if (down.size > 1) return;
    if (tap && (tap.moved += Math.abs(dx) + Math.abs(dy)) > 6) tap = null; if (tap) return;
    onHover?.(null); const now = e.timeStamp; swing = [...swing.filter((s) => now - s.t < 90), { t: now, dx, dy }]; onLook(dx, dy);
  });
  const up = (e, done) => {
    if (!down.delete(e.pointerId)) return;
    if (done && tap && e.timeStamp - tap.t < 600 && active()) onTap(e.clientX, e.clientY);
    else if (done && !down.size && active()) { const now = e.timeStamp, s = swing.filter((q) => now - q.t < 90); if (s.length > 2) onLook(...['dx', 'dy'].map((k) => s.reduce((a, q) => a + q[k], 0) * 0.9)); }
    tap = null; swing = [];
  };
  on('pointerup', (e) => up(e, true)); on('pointercancel', (e) => up(e, false)); on('pointerleave', (e) => { if (e.pointerType === 'mouse' && !down.size) onHover?.(null); });
  on('wheel', (e) => { onStart?.(); if (!active()) return; e.preventDefault(); onWalk(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0035, 0); }, { passive: false });
  return () => off.forEach((f) => f());
}
