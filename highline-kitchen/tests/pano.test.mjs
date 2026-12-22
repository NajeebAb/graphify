import test from 'node:test';
import assert from 'node:assert/strict';
import { dirOf, anglesOf, uvOf, dirAt, turn, depthMap, roomMesh, bestLink, route, openness } from '../public/js/3d/pano.js';

const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('directions, angles and image positions agree with each other', () => {
  assert.deepEqual(uvOf([0, 0, -1]), [0.5, 0.5]); // the image centre looks at the back wall
  close(uvOf([1, 0, 0])[0], 0.75); close(uvOf([-1, 0, 0])[0], 0.25); // right is right
  close(uvOf([0, 1, 0])[1], 0); close(uvOf([0, -1, 0])[1], 1);
  for (const [yaw, pitch] of [[0.4, 0.2], [-2.9, -0.7], [3.0, 1.0]]) {
    const d = dirOf(yaw, pitch), a = anglesOf(d); close(a.yaw, yaw); close(a.pitch, pitch);
    const back = dirAt(...uvOf(d)); d.forEach((v, i) => close(v, back[i]));
  }
  close(turn(3.1, -3.1), 2 * Math.PI - 6.2, 1e-9);
});

/** A 4 x 4 x 3 m empty room seen from its middle, with a box in front of the back wall. */
function room(w = 256) {
  const h = w / 2, data = new Uint16Array(w * h), eye = [0, 1.5, 0];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const d = dirAt((i + 0.5) / w, (j + 0.5) / h), t = [d[0] > 0 ? 2 / d[0] : -2 / d[0], d[1] > 0 ? 1.5 / d[1] : -1.5 / d[1], d[2] > 0 ? 2 / d[2] : -2 / d[2]].map((v) => (Number.isFinite(v) ? v : 1e9));
    let best = Math.min(...t); const tz = -1 / d[2]; if (tz > 0 && Math.abs(d[0] * tz) < 0.5 && Math.abs(d[1] * tz) < 0.5) best = Math.min(best, tz);
    data[j * w + i] = Math.round(best * 1000);
  }
  return { map: depthMap(data), eye };
}

test('the distance map tells what can be seen', () => {
  const { map, eye } = room();
  assert.equal(map.w, 256); assert.equal(map.h, 128);
  assert.ok(map.sees(eye, [0, 1.5, -1])); // the box itself
  assert.ok(!map.sees(eye, [0, 1.5, -1.9])); // the wall behind the box
  assert.ok(map.sees(eye, [1.6, 1.5, -1.9])); // the wall beside it
  assert.ok(!map.sees(eye, [3, 1.5, 0])); // beyond the wall
  const p = map.hit(eye, [0, -1, -0.5]); close(p[1], 0, 0.03);
  assert.throws(() => depthMap(new Uint16Array(100)));
});

test('the room mesh follows the walls and marks where it tears', () => {
  const { map, eye } = room(), m = roomMesh(map, eye, 128, 64);
  assert.equal(m.position.length, 129 * 65 * 3); assert.equal(m.index.length, 128 * 64 * 6);
  let out = 0, torn = 0; for (let k = 0; k < m.weight.length; k++) { const [x, y, z] = m.position.subarray(k * 3, k * 3 + 3); if (Math.abs(x) > 2.1 || Math.abs(z) > 2.1 || y < -0.1 || y > 3.1) out++; if (m.weight[k] < 0.5) torn++; }
  assert.equal(out, 0); assert.ok(torn > 20 && torn < m.weight.length * 0.1, `torn ${torn}`);
  for (let j = 0; j <= 64; j++) for (let c = 0; c < 3; c++) close(m.position[(j * 129) * 3 + c], m.position[(j * 129 + 128) * 3 + c], 1e-4); // closed at the seam
});

const P = { a: { x: 0, z: 0 }, b: { x: 2, z: 0 }, c: { x: 4, z: 0 }, d: { x: 0, z: 3 } }, L = { a: ['b', 'd'], b: ['a', 'c'], c: ['b'], d: ['a'] };
test('a click on the floor picks the photo in that direction', () => {
  assert.equal(bestLink(P, 'a', L.a, [1.8, 0.2]), 'b');
  assert.equal(bestLink(P, 'a', L.a, [0.2, 2.2]), 'd');
  assert.equal(bestLink(P, 'a', L.a, [-3, -1]), null); // nothing that way
  assert.equal(bestLink(P, 'a', L.a, [0.3, 0]), null); // at your own feet
});
test('rooms further away are reached through the photos between', () => {
  assert.deepEqual(route(P, L, 'd', 'c'), ['d', 'a', 'b', 'c']);
  assert.deepEqual(route(P, L, 'a', 'a'), ['a']);
  assert.equal(route({ ...P, e: { x: 9, z: 9 } }, { ...L, e: [] }, 'a', 'e'), null);
});

// ---------- the published tour ----------
import { existsSync, readFileSync } from 'node:fs';
import { TOUR } from '../public/js/3d/tour-data.js';
const dir = new URL('../public/tour/', import.meta.url), ids = Object.keys(TOUR.points);
const depthOf = (id) => { const b = readFileSync(new URL(`depth/${id}.bin`, dir)); return depthMap(new Uint16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); };
const eyeOf = (id) => [TOUR.points[id].x, TOUR.eye, TOUR.points[id].z];

test('tour map: links go both ways, every photo is reachable, names are unique', () => {
  const links = Object.fromEntries(ids.map((id) => [id, TOUR.points[id].links]));
  for (const id of ids) { assert.ok(links[id].length >= 2, id); for (const to of links[id]) assert.ok(links[to]?.includes(id), `${id} -> ${to} has no way back`); for (const to of ids) assert.ok(route(TOUR.points, links, id, to), `${id} … ${to}`); }
  assert.deepEqual([...TOUR.tour].sort(), [...ids].sort());
  for (let i = 1; i < TOUR.tour.length; i++) assert.ok(route(TOUR.points, links, TOUR.tour[i - 1], TOUR.tour[i]).length <= 3);
  assert.equal(new Set(TOUR.tags.map((t) => t.id)).size, TOUR.tags.length);
  for (const [room, id] of Object.entries(TOUR.rooms)) assert.equal(TOUR.points[id].room, room);
});
test('tour map: each link has a clear line of sight, and each detail tag can be seen from some photo', () => {
  const maps = Object.fromEntries(ids.map((id) => [id, depthOf(id)]));
  for (const id of ids) for (const to of TOUR.points[id].links) assert.ok(maps[id].sees(eyeOf(id), eyeOf(to)), `${id} -> ${to} is blocked`);
  for (const t of TOUR.tags) { const from = ids.filter((id) => maps[id].sees(eyeOf(id), t.at, 0.25) && Math.hypot(t.at[0] - eyeOf(id)[0], t.at[1] - 1.52, t.at[2] - eyeOf(id)[2]) < (t.reach || 5.2)); assert.ok(from.length >= 2, `${t.id}: seen from ${from}`); }
});
test('walks: a bare wall ahead is noticed, an open view is left alone', () => {
  const maps = Object.fromEntries(ids.map((id) => [id, depthOf(id)])), P = TOUR.points, end = (a, b) => openness(maps[b], eyeOf(b), Math.atan2(-(P[b].x - P[a].x), -(P[b].z - P[a].z)));
  assert.ok(end('cook', 'dining') < 2, `cook -> dining ${end('cook', 'dining')}`); // the side wall behind the dining table
  assert.ok(end('hall', 'kitchen') > 2); assert.ok(end('closet', 'living') > 3);
});
test('tour files: every photo exists for day and evening in every size', () => {
  for (const id of ids) for (const mood of ['day', 'evening']) for (const s of ['s', ...TOUR.sizes.map((x) => x.id)]) assert.ok(existsSync(new URL(`${s}/${mood}_${id}.webp`, dir)), `${s}/${mood}_${id}`);
});
