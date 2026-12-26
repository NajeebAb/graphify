// Visit counting: how many people came, from where, and how many opened the designer or contacted us.
// Only totals reach the server. No visitor number, name or phone: the browser itself remembers what it already counted today.
const KEY = 'hl-visit';
const riyadh = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' });
const ROBOT = /bot|crawl|spider|slurp|preview|externalhit|lighthouse|headless/i;
const APPS = [['instagram', /instagram/i], ['tiktok', /bytedance|musical_ly|tiktok/i], ['snapchat', /snapchat/i], ['facebook', /\bFB(AN|AV)\b/]];
const SITES = [['instagram', /(^|\.)instagram\.com$/], ['tiktok', /(^|\.)tiktok\.com$/], ['snapchat', /(^|\.)snapchat\.com$/], ['facebook', /(^|\.)(facebook\.com|fb\.com)$/], ['x', /^(t\.co|(.+\.)?x\.com|(.+\.)?twitter\.com)$/], ['google', /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/]];

const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };

/** The ad click, else the link's own mark, else the app the page is open in, else the page before. */
export function sourceOf({ search, referrer, ua, host }) {
  const q = new URLSearchParams(search), mark = (q.get('utm_source') || '').toLowerCase(), before = hostOf(referrer);
  if (['gclid', 'gbraid', 'wbraid'].some((k) => q.has(k))) return 'google-ads';
  if (SITES.some(([name]) => name === mark)) return mark;
  const app = APPS.find(([, re]) => re.test(ua)); if (app) return app[0];
  if (!before || before === host) return 'direct';
  return SITES.find(([, re]) => re.test(before))?.[0] || 'other';
}

/** Counts this visit; hit(kind) counts 'whatsapp', 'call' or 'order'. Each kind counts once a day per browser. */
export function createVisits(api, win, now = () => new Date()) {
  const { location, navigator, document } = win;
  // only the company domain: the Netlify copy is where the staff open the dashboard
  if (!/^(www\.)?highline-kitchen\.com$/.test(location.hostname) || navigator.webdriver || ROBOT.test(navigator.userAgent)) return { hit() {} };
  const today = riyadh.format(now());
  let kept = null, blocked = false;
  try { kept = JSON.parse(win.localStorage.getItem(KEY)); } catch (e) { blocked = !(e instanceof SyntaxError); }
  if (kept?.d !== today || !Array.isArray(kept.done)) kept = { d: today, s: sourceOf({ search: location.search, referrer: document.referrer, ua: navigator.userAgent, host: location.hostname }), done: [] };

  const hit = (kind) => {
    if (kept.done.includes(kind)) return;
    kept.done.push(kind);
    try { win.localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* private browsing */ }
    win.fetch(api + '/api/visits', { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({ e: kind, s: kept.s }) }).catch(() => {});
  };
  // a browser that keeps nothing would look new on every page, so only the page they arrived on counts
  if (!(blocked && hostOf(document.referrer) === location.hostname)) hit('visit');
  if (/^\/design(\.html)?\/?$/.test(location.pathname)) hit('design');
  return { hit };
}
