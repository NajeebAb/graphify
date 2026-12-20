// Design catalogue: HighLine's kitchen and wardrobe design sheets, numbered so customers can ask about one on WhatsApp.
import { $, $$, waLink } from './common.js';

const SETS = {
  k: { n: 29, design: '/design', what: 'المطبخ' },
  w: { n: 24, design: '/design?type=wardrobe', what: 'الدولاب' },
};
const code = (c, i) => `${c.toUpperCase()}-${String(i).padStart(2, '0')}`;
const img = (c, i, small) => `/img/catalog/${c}-${String(i).padStart(2, '0')}${small ? '-s' : ''}.webp`;
const params = new URLSearchParams(location.search);
let cat = params.get('c') === 'w' ? 'w' : 'k', at = 1;

const grid = $('#catGrid'), tabs = $$('[data-cat]');
function render() {
  tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.cat === cat)));
  grid.replaceChildren(...Array.from({ length: SETS[cat].n }, (_, k) => {
    const i = k + 1, b = document.createElement('button');
    b.type = 'button'; b.className = 'cat-item'; b.setAttribute('aria-label', `التصميم ${code(cat, i)}`);
    b.innerHTML = `<img src="${img(cat, i, true)}" alt="" loading="lazy"><span class="cat-code">${code(cat, i)}</span>`;
    b.addEventListener('click', () => open(i));
    return b;
  }));
}
tabs.forEach((t) => t.addEventListener('click', () => {
  if (t.dataset.cat === cat) return;
  cat = t.dataset.cat; render();
  history.replaceState(null, '', `/catalog${cat === 'w' ? '?c=w' : ''}`);
}));

// ---------- lightbox ----------
const lb = $('#catLb'), lbImg = $('#lbImg');
function show(i) {
  const n = SETS[cat].n;
  at = ((i - 1 + n) % n) + 1;
  const id = code(cat, at);
  lbImg.src = img(cat, at); lbImg.alt = `التصميم ${id}`;
  $('#lbCode').textContent = id; $('#lbCount').textContent = `${at} / ${n}`;
  $('#lbWa').href = waLink(`السلام عليكم، أعجبني التصميم ${id} من كتالوج هاي لاين، أبغى أعرف التفاصيل وموعد زيارة قياس.`);
  $('#lbDesign').href = SETS[cat].design;
  history.replaceState(null, '', `/catalog${cat === 'w' ? '?c=w' : ''}#${id}`);
}
function open(i) { lb.hidden = false; document.body.classList.add('lb-open'); show(i); $('#lbClose').focus({ preventScroll: true }); }
function close() {
  lb.hidden = true; document.body.classList.remove('lb-open');
  history.replaceState(null, '', `/catalog${cat === 'w' ? '?c=w' : ''}`);
}
$('#lbClose').addEventListener('click', close);
$('#lbNext').addEventListener('click', () => show(at + 1));
$('#lbPrev').addEventListener('click', () => show(at - 1));
lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
addEventListener('keydown', (e) => {
  if (lb.hidden) return;
  if (e.key === 'Escape') close();
  else if (e.key === 'ArrowLeft') show(at + 1); // right-to-left: the next design is on the left
  else if (e.key === 'ArrowRight') show(at - 1);
});
let x0 = null;
lb.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', (e) => {
  if (x0 === null) return;
  const dx = e.changedTouches[0].clientX - x0; x0 = null;
  if (Math.abs(dx) > 50) show(dx < 0 ? at - 1 : at + 1);
});

render();
// a shared link to one design (#K-07) opens it
const m = location.hash.match(/^#([KW])-(\d{2})$/i);
if (m && SETS[m[1].toLowerCase()] && +m[2] >= 1 && +m[2] <= SETS[m[1].toLowerCase()].n) {
  cat = m[1].toLowerCase(); render(); open(+m[2]);
}
