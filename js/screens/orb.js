// Стеклянный шар с золотой жидкостью: сколько съедено от нормы дня. Жидкость поднимается, когда добавили еду,
// качается при наклоне телефона и от касания. Число поверх — забота экрана. Всё на transform, без canvas.
import { $ } from '../core/dom.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wave = (a, w = 400, h = 26) => { let d = `M0 ${h}`; for (let i = 0; i <= 96; i++) { const x = w / 96 * i; d += `L${x.toFixed(1)} ${(h / 2 + Math.sin(i / 96 * Math.PI * 8 + a) * 5.4).toFixed(2)}`; } return d + `L${w} ${h + 2}L0 ${h + 2}Z`; };
let last = null;          // прошлый уровень: при перерисовке жидкость идёт от него, а не с пустого шара

/** Разметка шара. pct 0…1 — уровень, over — перебор, inner — что лежит поверх */
export const orbHtml = ({ pct = 0, over = false, inner = '', cls = '' } = {}) => `<div class="orb ${over ? 'is-over' : ''} ${cls}" data-pct="${Math.max(0, Math.min(1, pct)).toFixed(4)}">
  <div class="orb-in"><div class="orb-tilt"><div class="orb-liq">
    <svg class="orb-w is-b" viewBox="0 0 400 28" preserveAspectRatio="none" aria-hidden="true"><path d="${wave(1.7)}"/></svg>
    <svg class="orb-w" viewBox="0 0 400 28" preserveAspectRatio="none" aria-hidden="true"><path d="${wave(0)}"/></svg>
    <i class="orb-body"></i><i class="orb-bub"></i><i class="orb-bub"></i><i class="orb-bub"></i></div></div></div>
  <i class="orb-gl"></i><i class="orb-hi"></i><i class="orb-lo"></i>
  <div class="orb-c">${inner}</div></div>`;

/** Оживить шар внутри root: уровень, качание. from: 'zero' — налить с пустого, 'last' — от прошлого уровня. → { set(pct), slosh(), off() } */
export function wireOrb(root, { from = 'last' } = {}) {
  const o = root.classList?.contains('orb') ? root : $('.orb', root); if (!o) return { set() { }, slosh() { }, off() { } };
  const liq = $('.orb-liq', o), tilt = $('.orb-tilt', o);
  const y = p => `translate3d(0,${(p <= 0 ? 106 : 100 - p * 100 + (p >= .995 ? -9 : 0)).toFixed(2)}%,0)`;
  let base = 0, raf = 0;
  const sway = a => { if (calm()) return; tilt.getAnimations().forEach(x => x.cancel()); tilt.animate([{ transform: `rotate(${base}deg)` }, { transform: `rotate(${base + a}deg)` }, { transform: `rotate(${base - a * .6}deg)` }, { transform: `rotate(${base + a * .3}deg)` }, { transform: `rotate(${base}deg)` }], { duration: 1900, easing: 'cubic-bezier(.4,.1,.4,1)' }); };
  const set = (p, fromP) => {
    const t = y(p), was = fromP == null ? last ?? p : fromP; last = p; liq.style.transform = t;
    if (!calm() && Math.abs(was - p) > .002) { liq.animate([{ transform: y(was) }, { transform: t }], { duration: 700 + Math.abs(was - p) * 1100, easing: 'cubic-bezier(.2,.75,.2,1)' }); sway(was < p ? 5 : -4); }
  };
  set(+o.dataset.pct, from === 'zero' ? 0 : undefined);
  const onTilt = e => { if (e.gamma == null || raf) return; raf = requestAnimationFrame(() => { raf = 0; base = Math.max(-16, Math.min(16, -e.gamma * .55)); tilt.style.transform = `rotate(${base.toFixed(1)}deg)`; }); };
  const can = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function' && !calm();
  if (can) addEventListener('deviceorientation', onTilt, { passive: true });
  const down = e => { const r = o.getBoundingClientRect(); sway(e.clientX < r.left + r.width / 2 ? -7 : 7); };
  o.addEventListener('pointerdown', down);
  return { set, slosh: () => sway(6), off() { if (can) removeEventListener('deviceorientation', onTilt); cancelAnimationFrame(raf); } };
}
/** Коротко: нарисовать шар в host */
export function orb(host, opts = {}) { host.innerHTML = orbHtml(opts); return wireOrb(host, { from: opts.from || 'zero' }); }
