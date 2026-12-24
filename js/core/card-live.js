// Живая клубная карта Atletica. Один компонент: рисует карту из тех же контуров, что ушли в типографию,
// наклоняет её под пальцем, ведёт блик по лаку и фольге, переворачивает на оборот и даёт выбрать вид карты.
// Зависимостей нет. Шрифт имени — Onest (в приложении он уже подключён).
//
//   import { mountCard, cardPicker } from './card-live.js';
//   const card = mountCard(el, { design: 'core', name: 'Патимат', surname: 'Гаджимагомедова' });
//   card.set({ design: 'ramadan' });   card.flip();   card.destroy();
//
import { CARDS, PATHS, SPEC } from './cards-data.js';

export const DESIGNS = Object.keys(CARDS).sort((a, b) => CARDS[a].n - CARDS[b].n);
export const info = key => ({ key, title: CARDS[key].title, sub: CARDS[key].sub });

let seq = 0;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const up = s => String(s ?? '').trim().toLocaleUpperCase('ru');
const reduce = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// металл и лак: полосы света идут наискось и сдвигаются вместе с наклоном карты
const METAL = {
  silver: ['#EEF0F2', '#B4B8BE', '#FFFFFF', '#A4A8AF', '#E2E4E7'],
  gold: ['#EDD28A', '#B48A36', '#FBEAB3', '#A98030', '#E4C575'],
  copper: ['#E29A72', '#A9552F', '#F2BE9E', '#9C4A28', '#D4865E'],
};
function defs(id) {
  const g = (k, stops) => `<linearGradient id="${id}${k}" data-g gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${SPEC.w * 1.25}" y2="${SPEC.h * 0.8}" spreadMethod="reflect">${stops}</linearGradient>`;
  const metal = Object.entries(METAL).map(([k, c]) => g(k, c.map((x, i) => `<stop offset="${[0, .3, .5, .72, 1][i]}" stop-color="${x}"/>`).join(''))).join('');
  const uv = g('uv', [[0, .05], [.38, .0], [.5, .13], [.62, .0], [1, .05]].map(([o, a]) => `<stop offset="${o}" stop-color="#fff" stop-opacity="${a}"/>`).join(''));
  return metal + uv;
}

function sideSVG(key, side, o) {
  const card = CARDS[key] || CARDS.core, s = card[side], id = 'ac' + (++seq) + '-';
  const yrs = Math.max(1, Math.min(7, o.years | 0 || 3));
  const paths = s.layers.map(l => {
    if (l.t && /^peak\d/.test(l.t) && +l.t.slice(4) >= yrs) return '';     // «год в клубе»: вершин столько, сколько лет
    if (l.t && /^dot\d/.test(l.t) && +l.t.slice(3) < yrs) return '';
    const fill = l.f[0] === '@' ? `url(#${id}${l.f.slice(1)})` : l.f;
    return `<path d="${PATHS[l.p]}" fill="${fill}"${l.eo ? ' fill-rule="evenodd"' : ''}${l.op ? ` opacity="${l.op}"` : ''}/>`;
  }).join('');
  let txt = '';
  const fs = cap => (cap / SPEC.cap).toFixed(3);
  const dark = s.base !== '#FDDF40';
  if (side === 'front') {
    if (o.name && key !== 'guest') {
      txt += `<text data-fit="name" x="${SPEC.name.x}" y="${SPEC.name.y}" font-weight="800" fill="${dark ? '#fff' : '#141310'}">${esc(up(o.name))}</text>`;
      if (o.surname) txt += `<text data-fit="sur" x="${SPEC.sur.x}" y="${SPEC.sur.y}" font-weight="600" fill="${dark ? '#8E8A82' : '#141310'}">${esc(up(o.surname))}</text>`;
    }
    if (key === 'launch') {
      const n = String(o.number ?? '001').padStart(3, '0'), t = o.total ?? 300;
      txt += `<text x="${SPEC.num.x}" y="${SPEC.num.y}" text-anchor="middle" font-weight="800" fill="#141310" style="font-variant-numeric:tabular-nums"><tspan font-size="${fs(SPEC.num.cap)}" letter-spacing=".35">${esc(n)}</tspan><tspan font-size="${fs(SPEC.num.cap2)}" font-weight="700" dx="1.2" letter-spacing=".2">/${esc(t)}</tspan></text>`;
    }
  }
  return `<svg class="acard-svg" viewBox="0 0 ${s.w} ${s.h}" aria-hidden="true"><defs>${defs(id)}</defs><rect width="${s.w}" height="${s.h}" fill="${s.base}"/>${paths}<g class="acard-txt">${txt}</g></svg>`;
}

// имя: самый крупный кегль из ряда, при котором строка входит в ширину; буквы по ширине не сжимаются
function fit(root) {
  root.querySelectorAll('[data-fit]').forEach(t => {
    const sp = SPEC[t.dataset.fit];
    for (const cap of sp.caps) {
      t.setAttribute('font-size', (cap / SPEC.cap).toFixed(3));
      t.setAttribute('letter-spacing', cap >= 2.6 ? '.28' : '.2');
      let w = 0; try { w = t.getComputedTextLength(); } catch (e) { }
      if (!w || w <= sp.w) break;
    }
  });
}

/** Карта. opts: design, name, surname, number, total, years, tilt (по умолчанию да), flip (по умолчанию да), sway (сама покачивается). */
export function mountCard(host, opts = {}) {
  let o = { design: 'core', tilt: true, flip: true, sway: false, ...opts };
  let flipped = false, raf = 0, alive = true, hover = false;
  const cur = { x: 0, y: 0, gx: 50, gy: 30 }, to = { x: 0, y: 0, gx: 50, gy: 30 };
  host.classList.add('acard');
  host.innerHTML = `<div class="acard-3d"><div class="acard-face acard-front"></div><div class="acard-face acard-back"></div></div>`;
  const body = host.firstChild, front = body.children[0], back = body.children[1];
  if (o.flip) { host.tabIndex = 0; host.setAttribute('role', 'button'); }
  let grads = [];

  function paint() {
    const c = CARDS[o.design] ? o.design : 'core';
    front.innerHTML = sideSVG(c, 'front', o) + '<i class="acard-glare"></i>';
    back.innerHTML = sideSVG(c, 'back', o) + '<i class="acard-glare"></i>';
    host.dataset.design = c;
    host.setAttribute('aria-label', `Клубная карта Atletica, ${CARDS[c].title.toLowerCase()}${o.name ? ', ' + o.name : ''}${o.flip ? '. Нажмите, чтобы перевернуть' : ''}`);
    grads = [...host.querySelectorAll('[data-g]')];
    fit(front);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => alive && fit(front));
    apply();
  }
  function apply() {
    body.style.transform = `rotateX(${cur.x.toFixed(2)}deg) rotateY(${(cur.y + (flipped ? 180 : 0)).toFixed(2)}deg)`;
    host.style.setProperty('--gx', cur.gx.toFixed(1) + '%'); host.style.setProperty('--gy', cur.gy.toFixed(1) + '%');
    host.style.setProperty('--ex', (-cur.y * 0.09).toFixed(2) + 'px'); host.style.setProperty('--ey', (cur.x * 0.09).toFixed(2) + 'px');
    const tr = `translate(${(cur.y * 2.6).toFixed(2)} ${(-cur.x * 2.2).toFixed(2)})`;
    for (const g of grads) g.setAttribute('gradientTransform', tr);
  }
  function loop(t) {
    raf = 0; if (!alive) return;
    if (o.sway && !hover && !reduce()) {            // спокойное покачивание, пока карту не трогают
      const k = t / 1000; to.y = Math.sin(k * 0.7) * 7; to.x = Math.cos(k * 0.53) * 4; to.gx = 50 + Math.sin(k * 0.7) * 34; to.gy = 32 + Math.cos(k * 0.53) * 16;
    }
    let moving = false;
    for (const k of ['x', 'y', 'gx', 'gy']) { const d = to[k] - cur[k]; if (Math.abs(d) > 0.02) { cur[k] += d * 0.14; moving = true; } else cur[k] = to[k]; }
    apply();
    if (moving || (o.sway && !hover && !reduce())) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf && alive) raf = requestAnimationFrame(loop); };
  function move(e) {
    if (!o.tilt || reduce()) return;
    const r = host.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    hover = true; to.y = (px - 0.5) * 18; to.x = (0.5 - py) * 14; to.gx = px * 100; to.gy = py * 100; kick();
  }
  function leave() { hover = false; to.x = to.y = 0; to.gx = 50; to.gy = 30; kick(); }
  let ft = 0;
  function flip() {
    if (!o.flip) return;
    flipped = !flipped; host.classList.toggle('is-back', flipped);
    if (!reduce()) { host.classList.add('is-flipping'); clearTimeout(ft); ft = setTimeout(() => host.classList.remove('is-flipping'), 720); }
    apply();
  }
  const key = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } };
  let down = null;
  const pdown = e => { down = [e.clientX, e.clientY]; };
  const pup = e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) flip(); down = null; };
  host.addEventListener('pointermove', move); host.addEventListener('pointerleave', leave); host.addEventListener('pointercancel', leave);
  host.addEventListener('pointerdown', pdown); host.addEventListener('pointerup', pup); host.addEventListener('keydown', key);
  paint(); kick();
  return {
    el: host,
    set(next) { o = { ...o, ...next }; paint(); kick(); },
    flip,
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); host.removeEventListener('pointercancel', leave);
      host.removeEventListener('pointerdown', pdown); host.removeEventListener('pointerup', pup); host.removeEventListener('keydown', key);
      host.innerHTML = ''; host.classList.remove('acard', 'is-back');
    },
  };
}

/** Неподвижная карта строкой (для списков и миниатюр). */
export function cardHTML(design, opts = {}) {
  return `<span class="acard is-static" data-design="${esc(design)}"><span class="acard-3d"><span class="acard-face acard-front">${sideSVG(CARDS[design] ? design : 'core', opts.side || 'front', opts)}</span></span></span>`;
}

/** Выбор вида карты: лента карт, которую листают. items: [{ key, owned, how }] — how показывается у карты, которой ещё нет.
 *  onChange(key) зовётся только для карт, которые у человека есть. */
export function cardPicker(host, { items, value, name, surname, years, number, onChange } = {}) {
  items = items || DESIGNS.filter(k => k !== 'guest').map(k => ({ key: k, owned: k === 'core' }));
  let val = value || (items.find(i => i.owned) || items[0]).key;
  host.classList.add('acard-pick');
  host.innerHTML = `<div class="acard-rail" role="listbox" aria-label="Вид карты" tabindex="0">${items.map(i => {
    const c = CARDS[i.key];
    return `<button type="button" class="acard-opt${i.owned ? '' : ' is-locked'}" role="option" data-key="${i.key}" aria-selected="${i.key === val}">
      ${cardHTML(i.key, { name: i.owned ? name : '', surname: i.owned ? surname : '', years, number })}
      <b>${esc(c.title)}</b><span>${esc(i.owned ? c.sub : (i.how || 'Пока не получена'))}</span></button>`;
  }).join('')}</div>
  <div class="acard-nav"><button type="button" data-d="-1" aria-label="Предыдущая карта">←</button><button type="button" data-d="1" aria-label="Следующая карта">→</button></div>`;
  const rail = host.firstChild, opts = [...rail.children];
  host.querySelectorAll('.acard-opt .acard').forEach(fitStatic);
  const go = d => { const i = Math.max(0, Math.min(opts.length - 1, nearest() + d)); opts[i].scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' }); opts[i].focus({ preventScroll: true }); };
  const nearest = () => { const m = rail.scrollLeft + rail.clientWidth / 2; let b = 0, bd = 1e9; opts.forEach((el, i) => { const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - m); if (d < bd) { bd = d; b = i; } }); return b; };
  const pick = el => {
    const it = items.find(i => i.key === el.dataset.key); if (!it) return;
    if (!it.owned) { el.classList.remove('is-nudge'); void el.offsetWidth; el.classList.add('is-nudge'); return; }
    val = it.key; opts.forEach(x => x.setAttribute('aria-selected', x === el)); onChange && onChange(val);
  };
  rail.addEventListener('click', e => { const b = e.target.closest('.acard-opt'); if (b) pick(b); });
  rail.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } });
  host.querySelector('.acard-nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(+b.dataset.d); });
  const sel = opts.find(x => x.dataset.key === val); if (sel) requestAnimationFrame(() => { rail.scrollLeft = sel.offsetLeft - (rail.clientWidth - sel.offsetWidth) / 2; });
  return { get value() { return val; }, el: host };
}
function fitStatic(el) { fit(el); if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fit(el)); }
export { fitStatic as refit };
