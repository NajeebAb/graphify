// The "realistic tour" half of /home3d: wires the photo tour to the page (tags, captions, map dots).
// Loaded only when shown, so visitors who come for their own design never download the photos.
import { $ } from './common.js';
import { TOUR } from './3d/tour-data.js';
import { createPhotoTour } from './phototour.js';
import { encodeProject, resolveDesign } from './designs.js';
import { SHOWROOM } from './3d/homeplan.js';

/** The designer opened on the piece the tag describes, as it stands in the tour. */
const likeIt = { kitchen: SHOWROOM.kitchen, wardrobe: SHOWROOM.wardrobe, tv: { ...SHOWROOM.tv, cabinet: 'cb-h13398' } };
const designUrl = (type) => `/design?p=${encodeProject([resolveDesign(likeIt[type])])}`;

export function createPhotoView({ mood, start, onMove, onReady, onTourEnd, onError, onPoint }) {
  const box = $('#tags'), card = $('#tagCard'), dots = new Map();
  for (const t of TOUR.tags) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'h3d-tag'; b.innerHTML = '<i></i><span></span>'; b.querySelector('span').textContent = t.title; b.setAttribute('aria-label', t.title); b.toggleAttribute('data-off', true); b.tabIndex = -1;
    b.addEventListener('click', () => open(t, b)); box.append(b); dots.set(t.id, b);
  }
  let from = null;
  function open(t, b) {
    from = b; card.querySelector('h2').textContent = t.title; card.querySelector('p').textContent = t.text; card.querySelector('a').href = designUrl(t.type);
    card.hidden = false; requestAnimationFrame(() => card.classList.add('on')); tour.look(t.at); $('#tagClose').focus({ preventScroll: true });
  }
  function close(focus) { if (card.hidden) return; card.classList.remove('on'); setTimeout(() => (card.hidden = true), 260); if (focus) from?.focus({ preventScroll: true }); }
  $('#tagClose').addEventListener('click', () => close(true));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });

  const tour = createPhotoTour($('#photo'), TOUR, {
    mood, start, onMove, onReady, onTourEnd, onError,
    onPoint: (id) => { close(); onPoint?.(id); },
    onLoading: (on) => $('#stage').classList.toggle('busy', on),
    onTags(list) {
      for (const t of list) {
        const b = dots.get(t.id), off = !t.visible; if (!off) b.style.transform = `translate(${t.x.toFixed(1)}px, ${t.y.toFixed(1)}px)`;
        if (b.hasAttribute('data-off') !== off) { b.toggleAttribute('data-off', off); b.tabIndex = off ? -1 : 0; }
      }
    },
  });
  return { tour, close, data: TOUR, nearest: (x, z) => Object.entries(TOUR.points).map(([id, p]) => [Math.hypot(p.x - x, p.z - z), id]).sort((a, b) => a[0] - b[0])[0][1] };
}
