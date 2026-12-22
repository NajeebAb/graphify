// A worker that calculates one share of a room's light (see lightcore.js) and hands back each pass as it is done.
import { createShare } from './lightcore.js';
let share = null, job = 0, part = 0;
self.onmessage = ({ data: m }) => {
  if (m.sc) { job = m.job; part = m.part; share = createShare(m.sc, m.share); }
  if (m.again) job = m.job;
  if (m.job !== job || !share) return;
  if (m.recolour) share.recolour(...m.recolour);
  if (m.light) share.setLight(m.light);
  const r = share.pass(m.bounce);
  self.postMessage({ job, part, range: share.range, ...r }, [r.light.buffer, r.N.buffer, r.L.buffer, r.lone.buffer]);
};
