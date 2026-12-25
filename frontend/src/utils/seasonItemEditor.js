import { THEME_PLACE } from '../../../shared/seasonalThemes';
// Drag, resize, turn, nudge and drop for the admin's private storefront preview.
// Elements move directly during a gesture; the finished position is sent to the
// editor page, which owns the theme and sends the result back.
const round = value => Math.round(value * 10) / 10;
const clamp = (key, value) => Math.max(THEME_PLACE[key][0], Math.min(THEME_PLACE[key][1], round(value)));
const send = message => window.parent.postMessage({ type: 'vinexus-theme-edit', phone: window.matchMedia('(max-width: 767px)').matches, ...message }, window.location.origin);
const centre = box => [box.left + box.width / 2, box.top + box.height / 2];

// Finds which section a point on the screen belongs to.
export function placeAt(area, x, y) {
  const root = document.documentElement;
  if (area === 'screen') return { spot: 'header', x: clamp('x', x / root.clientWidth * 100), y: Math.max(0, Math.min(100, round(y / root.clientHeight * 100))) };
  const page = document.querySelector('.storefront-theme').getBoundingClientRect();
  const spots = [...document.querySelectorAll('[data-season-spot]')].map(element => ({ spot: element.dataset.seasonSpot, box: element.getBoundingClientRect() })).filter(({ box }) => box.height > 0);
  const away = ({ box }) => y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
  const header = spots.find(({ spot }) => spot === 'header');
  const { spot, box } = header && away(header) === 0 ? header : spots.filter(entry => entry !== header).sort((a, b) => away(a) - away(b))[0] || header;
  return { spot, x: clamp('x', (x - page.left) / page.width * 100), y: clamp('y', (y - box.top) / box.height * 100) };
}
const read = element => ({ size: parseFloat(element.style.width), rotate: parseFloat(element.style.getPropertyValue('--turn')) || 0 });
const commit = (element, x, y, nudge = false) => send({ action: 'place', nudge, id: element.dataset.seasonItem, place: { ...placeAt(element.dataset.area, x, y), size: clamp('size', read(element).size), rotate: clamp('rotate', read(element).rotate) } });

export function attachItemEditor(getEditor) {
  const events = new AbortController(), on = (target, name, handler, options = {}) => target.addEventListener(name, handler, { signal: events.signal, ...options });
  let gesture = null, frame = 0;
  const update = () => {
    const { element, mode, startX, startY, pointer: [x, y], origin, start } = gesture;
    if (mode === 'move') {
      const scrolled = element.dataset.area === 'page' && !element.closest('.is-header') ? window.scrollY - gesture.scroll : 0;
      element.style.translate = `${x - startX}px ${y - startY + scrolled}px`;
    } else if (mode === 'size') {
      const size = clamp('size', start.size * Math.hypot(x - origin[0], y - origin[1]) / Math.max(8, Math.hypot(startX - origin[0], startY - origin[1])));
      element.style.width = `${size}px`; element.style.fontSize = `${size * .82}px`;
    } else {
      let turn = start.rotate + (Math.atan2(y - origin[1], x - origin[0]) - Math.atan2(startY - origin[1], startX - origin[0])) * 180 / Math.PI;
      turn = ((turn + 180) % 360 + 360) % 360 - 180;
      const straight = Math.round(turn / 45) * 45;
      element.style.setProperty('--turn', `${Math.round(Math.abs(turn - straight) < 5 ? straight : turn)}deg`);
    }
  };
  // Holding an item near the top or bottom edge scrolls the page under it.
  const edges = () => {
    if (!gesture) return;
    if (gesture.mode === 'move' && gesture.moved && gesture.element.dataset.area === 'page') {
      const y = gesture.pointer[1], zone = Math.min(90, innerHeight / 6), speed = y < zone ? (y - zone) / 5 : y > innerHeight - zone ? (y - innerHeight + zone) / 5 : 0;
      if (speed) { window.scrollBy({ top: speed, behavior: 'instant' }); update(); }
    }
    frame = requestAnimationFrame(edges);
  };
  const finish = keep => {
    if (!gesture) return;
    const { element, mode, origin, startX, startY, pointer, moved, start } = gesture;
    cancelAnimationFrame(frame); gesture = null; document.documentElement.classList.remove('season-dragging');
    if (keep && moved) { if (mode === 'move') commit(element, origin[0] + pointer[0] - startX, origin[1] + pointer[1] - startY); else commit(element, ...centre(element.getBoundingClientRect())); }
    else if (moved) { element.style.translate = ''; element.style.width = `${start.size}px`; element.style.fontSize = `${start.size * .82}px`; element.style.setProperty('--turn', `${start.rotate}deg`); }
  };
  on(document, 'pointerdown', event => {
    if (!getEditor() || event.button > 0) return;
    const element = event.target.closest?.('[data-season-item]');
    if (!element) { if (getEditor().selected) send({ action: 'select', id: null }); return; }
    event.preventDefault(); element.focus({ preventScroll: true });
    send({ action: 'select', id: element.dataset.seasonItem });
    // Measured without the item's own swing or float, so nothing jumps.
    gesture = { element, mode: event.target.dataset.handle || 'move', id: event.pointerId, startX: event.clientX, startY: event.clientY, pointer: [event.clientX, event.clientY], origin: centre(element.getBoundingClientRect()), scroll: window.scrollY, start: read(element), moved: false };
    document.documentElement.classList.add('season-dragging'); frame = requestAnimationFrame(edges);
  });
  on(window, 'pointermove', event => {
    if (!gesture || event.pointerId !== gesture.id) return;
    gesture.pointer = [event.clientX, event.clientY];
    if (!gesture.moved && Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY) < 4) return;
    gesture.moved = true; update();
  });
  on(window, 'pointerup', event => { if (event.pointerId === gesture?.id) finish(true); });
  on(window, 'pointercancel', event => { if (event.pointerId === gesture?.id) finish(false); });
  on(document, 'keydown', event => {
    if (!getEditor()) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); send({ action: 'undo' }); return; }
    if (event.key === 'Escape') { if (gesture) finish(false); else send({ action: 'select', id: null }); return; }
    const element = document.activeElement?.closest?.('[data-season-item]');
    if (!element) return;
    if (['Delete', 'Backspace'].includes(event.key)) { event.preventDefault(); send({ action: 'remove', id: element.dataset.seasonItem }); return; }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    const [x, y] = centre(element.getBoundingClientRect()), distance = event.shiftKey ? 40 : 8;
    commit(element, x + step[0] * distance, y + step[1] * distance, true);
  });
  on(document, 'focusin', event => { const element = event.target.closest?.('[data-season-item]'); if (element && getEditor() && !gesture && getEditor().selected !== element.dataset.seasonItem) send({ action: 'select', id: element.dataset.seasonItem }); });
  on(document, 'dragstart', event => event.preventDefault());
  on(document, 'dragover', event => { if (getEditor() && event.dataTransfer?.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; } });
  on(document, 'drop', event => {
    const files = [...(event.dataTransfer?.files || [])]; event.preventDefault();
    if (getEditor() && files.length) send({ action: 'files', files: files.slice(0, 6), place: placeAt('page', event.clientX, event.clientY) });
  });
  // The panel drops a new decoration at a point, or in the middle of the view.
  on(window, 'message', event => {
    if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'vinexus-theme-drop') return;
    const { x = document.documentElement.clientWidth / 2, y = window.innerHeight / 2, item } = event.data;
    send({ action: 'add', item, place: placeAt('page', x, y) });
  });
  return () => { events.abort(); cancelAnimationFrame(frame); };
}
