// A visitor inside a room: the view turns freely with the finger, and walking never goes through walls or furniture.
// Pure data (no Three.js) so it can be unit-tested in Node. Shared by the designer (closed rooms) and the whole home.
// x, y, z, yaw, pitch is what is drawn; gyaw, gpitch is where the visitor wants to look: the view eases towards it every
// frame, and moves start and stop gently, like a camera on a gimbal. yaw 0 looks toward -z, positive turns left.
import { nearestFree, findPath, lineFree, moveWithCollision } from './nav.js';
import { chaikin, polyPath, glideProfile, damp, dampAngle, smoothstep } from './camrig.js';

/** Keyboard keys that walk and turn. */
export const KEYS = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'w', a: 'a', s: 's', d: 'd', shift: 'shift' };
const LOW = -1.25, HIGH = 1.1; // how far down and up one can look
const near = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // the short way round

export function createWalker(eye = 1.62) {
  const w = {
    grid: null, x: 0, y: eye, z: 0, yaw: 0, pitch: 0, gyaw: 0, gpitch: 0,
    glide: null, vel: [0, 0], pending: [0, 0], high: eye, keys: new Set(), gyro: null,

    /** Stand here, looking there, at once. */
    place({ x, z, y = eye, yaw, pitch }) { Object.assign(w, { x, y, z, yaw, pitch, gyaw: yaw, gpitch: pitch, high: y, glide: null, vel: [0, 0], pending: [0, 0] }); },
    /** Turn the view (radians). */
    look(turn, tilt) {
      w.gyaw += turn; w.gpitch = Math.max(LOW, Math.min(HIGH, w.gpitch + tilt)); if (w.gyro) w.gyro.yawOffset += turn;
      if (w.glide) w.glide.turn = false; // the visitor is looking around: the glide stops steering the view
    },
    /** Step forward and to the right (metres), as far as there is room. */
    push(forward, right = 0) {
      const s = Math.sin(w.gyaw), c = Math.cos(w.gyaw); w.glide = null; w.high = eye;
      w.pending[0] += -s * forward + c * right; w.pending[1] += -c * forward - s * right;
      const n = Math.hypot(...w.pending); if (n > 2.5) w.pending = w.pending.map((v) => v * 2.5 / n);
    },
    /** Glide to a floor point along the shortest free path, rounded at the turns, at a calm pace. endYaw / endPitch: where to look on arrival. */
    glideTo(x, z, { endYaw = null, endPitch = null, vmax = 0.85, now = performance.now() } = {}) {
      if (!w.grid) return false;
      const raw = findPath(w.grid, [w.x, w.z], [x, z]); if (!raw || raw.length < 2) return false;
      let pts = chaikin(raw, 3);
      for (let i = 0; i < pts.length - 1; i++) if (!lineFree(w.grid, pts[i], pts[i + 1])) { pts = raw; break; } // rounding may not cut into furniture
      const path = polyPath(pts); if (path.length < 0.05 && endYaw == null) return false;
      const prof = glideProfile(path.length, endYaw != null ? Math.min(1.6, Math.max(0.9, path.length / 5)) : vmax);
      w.glide = { path, prof, start: now, yaw0: w.gyaw, pitch0: w.gpitch, endYaw, endPitch, turn: true }; w.high = eye; w.pending = [0, 0]; return true;
    },
    /** One frame: dt seconds later. Returns whether anything moved. */
    step(dt, now) {
      let moved = false; const g = w.glide, k = w.keys;
      if (g) {
        const t = (now - g.start) / 1000, s = g.prof.s(t), L = g.path.length, u = L > 0 ? s / L : Math.min(1, t / g.prof.T);
        [w.x, w.z] = g.path.at(s);
        if (g.turn) { // face the way you walk, then settle on the view at the end
          const head = L > 0.3 ? g.path.heading(Math.min(L, s + 0.9)) : g.yaw0, first = smoothstep(0.02, 0.4, u);
          let yaw = g.yaw0 + near(head - g.yaw0) * first, pitch = g.pitch0 + (-0.06 - g.pitch0) * first;
          if (g.endYaw != null) { const last = smoothstep(0.55, 1, u); yaw += near(g.endYaw - yaw) * last; pitch += ((g.endPitch ?? -0.06) - pitch) * last; }
          w.gyaw = yaw; w.gpitch = pitch;
        }
        if (t >= g.prof.T) w.glide = null;
        moved = true;
      }
      // keys: speed eases in and out instead of starting and stopping dead
      const run = k.has('shift') ? 1.9 : 1.1, f = (k.has('w') || k.has('up') ? 1 : 0) - (k.has('s') || k.has('down') ? 1 : 0), sd = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), turn = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0);
      if (f || sd) { w.glide = null; w.high = eye; } if (turn) { w.gyaw += turn * dt * 1.3; moved = true; }
      const s = Math.sin(w.yaw), c = Math.cos(w.yaw); let tx = -s * f + c * sd, tz = -c * f - s * sd; const n = Math.hypot(tx, tz); if (n) { tx *= run / n; tz *= run / n; }
      w.vel = [damp(w.vel[0], tx, 5, dt), damp(w.vel[1], tz, 5, dt)];
      const part = 1 - Math.exp(-9 * dt), step = [w.vel[0] * dt + w.pending[0] * part, w.vel[1] * dt + w.pending[1] * part]; w.pending = w.pending.map((v) => v * (1 - part));
      if (Math.hypot(...step) > 1e-4) {
        if (w.grid) { // in short steps, so that a big one cannot jump over anything
          const m = Math.ceil(Math.hypot(...step) / (w.grid.cell * 0.5)); let p = nearestFree(w.grid, w.x, w.z, 1) || [w.x, w.z];
          for (let i = 0; i < m; i++) p = moveWithCollision(w.grid, p, [step[0] / m, step[1] / m]); [w.x, w.z] = p;
        }
        moved = true;
      }
      if (Math.abs(w.high - w.y) > 1e-3) { w.y = damp(w.y, w.high, 4, dt); moved = true; } else w.y = w.high;
      // the view eases toward where the visitor is looking
      const quick = w.gyro ? 14 : 8, ny = dampAngle(w.yaw, w.gyaw, quick, dt), np = damp(w.pitch, w.gpitch, quick, dt);
      if (Math.abs(ny - w.yaw) > 1e-5 || Math.abs(np - w.pitch) > 1e-5) { w.yaw = ny; w.pitch = np; moved = true; }
      return moved;
    },
  };
  return w;
}
