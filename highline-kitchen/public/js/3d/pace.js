// Decides how fine the picture may be while the view is moving, from how quickly pictures follow each other.
// Slow device: coarser until it runs smoothly. Fast device: finer again. No drawing here, so it can be tested on its own.
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const SLOW = 26, FAST = 18.5, WINDOW = 8;

/** steps: pixel ratios from coarse to fine; start: where to begin. tick(ms since the last picture) returns true when the ratio changed. */
export function createPace({ steps, start = steps.length - 1 }) {
  let at = Math.max(0, Math.min(steps.length - 1, start)), top = steps.length - 1, win = [], calm = 0, probe = null, rest = 0, weak = false;
  return {
    get ratio() { return steps[at]; },
    /** Even the coarsest picture is slow here: leave out what can be left out. */
    get weak() { return weak; },
    tick(ms) {
      if (!(ms > 0) || ms > 2500) { win = []; return false; } // a pause, not a slow picture
      win.push(ms); if (win.length < WINDOW) return false; const m = median(win), was = at; win = [];
      if (rest > 0) { rest--; return false; }
      if (m > SLOW) {
        calm = 0;
        if (probe && probe.tries >= 2 && m > probe.m * 0.9) { at = probe.at; top = Math.max(top, at); probe = null; rest = 60; weak = false; return at !== was; } // coarser does not help: the screen itself shows no more pictures than this
        probe ||= { at, m, tries: 0 }; probe.tries++;
        if (at === 0) { weak = true; return false; }
        at = Math.max(0, at - (m > 45 ? 2 : 1)); top = Math.max(at, was - 1); return true;
      }
      probe = null; if (m > FAST) { calm = 0; return false; }
      calm++; if (calm % 60 === 0 && top < steps.length - 1) top++; // it was slow once (a busy moment perhaps): try again after a long smooth stretch
      if (calm >= 10 && at < top) { at++; calm = 0; return true; }
      return false;
    },
  };
}
