// «Тело»: вес и замеры. Жёлтая карточка с текущим весом и кольцом «до цели», график веса, замеры, лента записей.
// Данные живут на телефоне (localStorage 'atletica3.body'); у нового человека экран пустой и честный: приглашение
// записать первый вес. «Показать пример» кладёт демонстрационный ряд за 8 недель — его можно стереть одним касанием.
// Объявляет: screen('body'), route('body'); bodyEntry() — блок-вход для вкладки «Форма».
import { screen, nav } from '../core/nav.js';
import { $, esc, typo, iso, addDays, fmt, toDate } from '../core/dom.js';
import { page, icon, countUp, smooth, segmented } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast, actionSheet } from '../core/sheet.js';
import { now, side, visits } from '../data/model.js';
import { route } from './routes.js';

const KEY = 'atletica3.body';
const fresh = () => ({ goal: { mode: 'lose', target: null }, w: [], m: {}, demo: false });
function load() { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && Array.isArray(r.w) ? { ...fresh(), ...r } : fresh(); } catch { return fresh(); } }
let S = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };

const MEAS = [{ id: 'waist', name: 'Талия', min: 40, max: 160, def: 80 }, { id: 'chest', name: 'Грудь', min: 50, max: 170, def: 95 }, { id: 'hips', name: 'Бёдра', min: 50, max: 170, def: 95 }, { id: 'biceps', name: 'Бицепс', min: 15, max: 70, def: 32 }];
const MODES = [{ id: 'lose', label: 'Сбросить' }, { id: 'gain', label: 'Набрать' }, { id: 'keep', label: 'Держать' }];
const one = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
const trim = v => one(v).replace(/,0$/, '');
const signed = (v, f = one) => (Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + f(Math.abs(v)));
const dayWord = d => { const t = iso(now()); return d === t ? 'сегодня' : d === iso(addDays(now(), -1)) ? 'вчера' : fmt.day(d); };
const ARROW = { up: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10V2.5M2.6 5.6 6 2.2l3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>', down: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v7.5M2.6 6.4 6 9.8l3.4-3.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>', flat: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6h7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>' };
const arrow = v => (Math.abs(v) < .05 ? ARROW.flat : v > 0 ? ARROW.up : ARROW.down);
const CHEV = '<svg class="ic row-ch" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M181.66,133.66l-80,80a8,8,0,0,1-11.32-11.32L164.69,128,90.34,53.66a8,8,0,0,1,11.32-11.32l80,80A8,8,0,0,1,181.66,133.66Z"/></svg>';

/* ───────── расчёты ───────── */
function facts() {
  const w = [...S.w].sort((a, b) => a.d.localeCompare(b.d)); if (!w.length) return null;
  const last = w[w.length - 1], first = w[0], cut = iso(addDays(now(), -30));
  const ref = [...w].reverse().find(x => x.d <= cut) || first, g = S.goal, target = g.target;
  let pct = null, left = null, reached = false;
  if (target != null) {
    left = Math.abs(last.v - target);
    if (g.mode === 'keep') { pct = Math.max(0, 1 - left / 3); reached = left <= 1; }
    else {
      const dir = g.mode === 'lose' ? 1 : -1, total = Math.max(.1, (first.v - target) * dir), done = (first.v - last.v) * dir;
      reached = (last.v - target) * dir <= 0; pct = reached ? 1 : Math.max(0, Math.min(1, done / total));
    }
  }
  return { w, last, first, ref, month: last.v - ref.v, all: last.v - first.v, target, pct, left, reached, mode: g.mode };
}

/* ───────── график веса ───────── */
function chart(f) {
  const W = 320, H = 176, pl = 8, pr = 40, pt = 18, pb = 28;
  const ts = f.w.map(x => +toDate(x.d)), t0 = ts[0], t1 = ts[ts.length - 1];
  const vals = f.w.map(x => x.v).concat(f.target != null ? [f.target] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = Math.max(.5, (hi - lo) * .16); lo -= pad; hi += pad;
  const X = t => pl + (t1 === t0 ? .5 : (t - t0) / (t1 - t0)) * (W - pl - pr), Y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
  const pts = f.w.map((p, i) => [X(ts[i]), Y(p.v)]), end = pts[pts.length - 1], base = H - pb;
  const line = pts.length > 1 ? smooth(pts, .15) : '';
  const grid = [0, .5, 1].map(k => { const v = lo + pad + (hi - lo - 2 * pad) * k, y = Y(v); return `<line x1="${pl}" x2="${W - pr + 6}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="bd-g"/><text x="${W - 2}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="bd-gt">${trim(v)}</text>`; }).join('');
  const goal = f.target != null ? `<g class="bd-goal"><line x1="${pl}" x2="${W - pr + 6}" y1="${Y(f.target).toFixed(1)}" y2="${Y(f.target).toFixed(1)}"/><rect x="${pl}" y="${(Y(f.target) - 9).toFixed(1)}" width="38" height="18" rx="9"/><text x="${pl + 19}" y="${(Y(f.target) + 3.6).toFixed(1)}" text-anchor="middle">цель</text></g>` : '';
  return `<svg class="bd-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="График веса">
    <defs><linearGradient id="bdFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDDF40" stop-opacity=".62"/><stop offset="1" stop-color="#FDDF40" stop-opacity="0"/></linearGradient></defs>
    ${grid}${goal}
    ${line ? `<path class="bd-area" d="${line}L${end[0].toFixed(1)},${base}L${pts[0][0].toFixed(1)},${base}Z" fill="url(#bdFill)"/><path class="bd-line" d="${line}" pathLength="1"/>` : ''}
    ${pts.slice(0, -1).map((p, i) => `<circle class="bd-dot" style="--i:${i}" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6"/>`).join('')}
    <g class="bd-last"><circle cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="11" class="bd-halo"/><circle cx="${end[0].toFixed(1)}" cy="${end[1].toFixed(1)}" r="5.2" class="bd-pt"/></g>
    <text x="${pl}" y="${H - 8}" class="bd-gt">${esc(fmt.day(f.w[0].d))}</text><text x="${(W - pr + 6)}" y="${H - 8}" text-anchor="end" class="bd-gt">${esc(dayWord(f.last.d))}</text>
  </svg>`;
}
function ring(pct) {
  const r = 31, c = 2 * Math.PI * r, p = pct == null ? 0 : pct;
  return `<svg class="bd-ring-g" viewBox="0 0 76 76" aria-hidden="true"><circle cx="38" cy="38" r="${r}" class="bd-ring-t"/><circle cx="38" cy="38" r="${r}" class="bd-ring-v" stroke-dasharray="${c.toFixed(1)}" style="--off:${(c * (1 - p)).toFixed(1)};--full:${c.toFixed(1)}" transform="rotate(-90 38 38)"/></svg>`;
}
function spark(f) {
  const w = f.w.slice(-12), lo = Math.min(...w.map(x => x.v)), hi = Math.max(...w.map(x => x.v)), n = w.length;
  const pts = w.map((p, i) => [5 + (n === 1 ? 21 : i * 42 / (n - 1)), 8 + (1 - (hi === lo ? .5 : (p.v - lo) / (hi - lo))) * 28]), e = pts[n - 1];
  return `<svg viewBox="0 0 52 44" aria-hidden="true">${n > 1 ? `<path d="${smooth(pts, .15)}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` : ''}<circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="4.2" fill="#FDDF40" stroke="currentColor" stroke-width="2"/></svg>`;
}

/* ───────── экран ───────── */
function render(ctx, anim) {
  const f = facts(), sc = $('.scroll', ctx.el), host = $('[data-body]', ctx.el);
  $('.foot', ctx.el).hidden = !f; sc.classList.toggle('is-in', !!anim && !!f);
  if (!f) {
    host.innerHTML = `
      <section class="sec bd-first"><div class="bd-empty">
        <p class="t-call c-2 bd-lede">${esc(typo('Вес и замеры: видно, как меняется тело.'))}</p>
        <svg class="bd-empty-g" viewBox="0 0 200 120" aria-hidden="true"><path class="bd-e-grid" d="M10 30H190M10 62H190M10 94H190"/><path class="bd-e-line" pathLength="1" d="M14 34C40 36 52 52 78 56S118 70 140 80 172 92 186 94"/><circle class="bd-e-dot" cx="186" cy="94" r="7"/></svg>
        <h2 class="t-title2">Запишите первый вес</h2>
        <p class="t-call c-2">${esc(typo('Одна запись в неделю — и через месяц здесь будет график, по которому видно, что тренировки работают.'))}</p>
        <button class="btn btn-y" data-act="add">Записать вес</button>
        <button class="btn btn-quiet" data-act="demo">Показать пример</button>
      </div></section>`;
    return;
  }
  const m = f.month, goalLine = f.target == null ? 'Поставить цель' : f.reached ? (f.mode === 'keep' ? `в цели, ${trim(f.target)} кг` : 'цель взята') : `до цели ${trim(f.left)} кг`;
  const stat = (v, label) => `<div class="bd-st"><b>${f.w.length < 2 ? '–' : `${Math.abs(v) < .05 ? '' : arrow(v)}${signed(v)} кг`}</b><span>${esc(label)}</span></div>`;
  const tile = x => {
    const xs = [...(S.m[x.id] || [])].sort((a, b) => a.d.localeCompare(b.d)), l = xs[xs.length - 1], d = xs.length > 1 ? l.v - xs[0].v : null;
    return `<button class="bd-ms tap" data-act="meas" data-id="${x.id}"><span>${x.name}</span>${l ? `<b>${trim(l.v)}<small> см</small></b><em>${d == null ? esc(dayWord(l.d)) : `${arrow(d)}${signed(d, trim)} см`}</em>` : `<b class="is-none">${icon('plus')}</b><em>добавить</em>`}</button>`;
  };
  const recs = [...f.w].reverse().slice(0, 6).map((r, i, a) => { const prev = f.w[f.w.length - 2 - i], d = prev ? r.v - prev.v : null; return `<button class="row bd-rec" data-act="rec" data-d="${r.d}"><span class="row-main"><span class="row-t">${esc(dayWord(r.d))}</span></span><span class="bd-rec-d">${d == null ? '' : `${arrow(d)}${signed(d)}`}</span><b class="bd-rec-v">${one(r.v)} кг</b></button>`; }).join('');
  host.innerHTML = `
    ${S.demo ? `<div class="sec bd-demo-sec"><div class="bd-demo"><span>${esc(typo('Это пример за 8 недель, не ваши данные.'))}</span><button data-act="wipe">Стереть</button></div></div>` : ''}
    <section class="sec bd-first"><div class="bd-hero">
      <div class="bd-hero-top">
        <div class="bd-now"><span class="bd-cap">Вес сейчас</span><div class="bd-num"><b data-w>${one(f.last.v)}</b><span>кг</span></div><span class="bd-when">записан ${esc(dayWord(f.last.d))}</span></div>
        <button class="bd-ring tap" data-act="goal" aria-label="Цель">${ring(f.pct)}<span class="bd-ring-c">${f.pct == null ? icon('target') : `<b data-p>${Math.round(f.pct * 100)}</b><i>%</i>`}</span></button>
      </div>
      <div class="bd-hero-bot">${stat(m, f.ref === f.first && f.w.length > 1 ? `с ${fmt.day(f.first.d)}` : 'за месяц')}${stat(f.all, 'с начала')}<button class="bd-st bd-st-goal" data-act="goal"><b>${esc(f.target == null ? 'Цель' : MODES.find(x => x.id === f.mode).label)}</b><span>${esc(f.target == null ? 'поставить' : goalLine)}</span></button></div>
    </div></section>
    <section class="sec"><div class="sec-h"><h2 class="t-head">Как меняется вес</h2><span class="t-foot c-2">${f.w.length} ${f.w.length % 10 === 1 && f.w.length !== 11 ? 'запись' : f.w.length % 10 >= 2 && f.w.length % 10 <= 4 && (f.w.length < 12 || f.w.length > 14) ? 'записи' : 'записей'}</span></div>
      <div class="bd-card">${f.w.length > 1 ? chart(f) : `<p class="t-call c-2 bd-one">${esc(typo('Первая точка есть. После второй записи здесь появится линия.'))}</p>`}</div></section>
    <section class="sec"><div class="sec-h"><h2 class="t-head">Замеры</h2><span class="t-foot c-2">раз в две недели достаточно</span></div><div class="bd-mss">${MEAS.map(tile).join('')}</div></section>
    <section class="sec"><div class="sec-h"><h2 class="t-head">Записи</h2></div><div class="group">${recs}</div></section>
    <div class="bd-pad"></div>`;
  if (anim) { countUp($('[data-w]', ctx.el), f.last.v, { from: f.last.v - 3, ms: 900, fmt: one }); const p = $('[data-p]', ctx.el); if (p) countUp(p, Math.round(f.pct * 100), { from: 0, ms: 1100, fmt: v => String(Math.round(v)) }); }
}

/* ───────── ввод: крупная цифра, ± и линейка-колесо ───────── */
function openValue({ title, note = '', unit, value, min, max, step = .1, modes = null, mode = null, save: label = 'Сохранить', clear = '' }) {
  const PX = 9, q = v => Math.round(Math.min(max, Math.max(min, v)) / step) * step, f = step < .5 ? one : trim;
  let v = q(value), md = mode, seg = null;
  const s = openSheet({
    detents: ['auto'], className: 'sheet-bd',
    render(ctx) {
      const marks = []; const every = step < .5 ? 1 : 5; for (let k = Math.ceil(min / every) * every; k <= max; k += every) marks.push(`<i style="left:${((k - min) / step * PX).toFixed(0)}px">${k}</i>`);
      ctx.el.innerHTML = `<div class="sheet-head"><h3 class="t-title2">${esc(title)}</h3>${note ? `<p class="t-foot c-2">${esc(typo(note))}</p>` : ''}</div>
        <div class="sheet-body">${modes ? `<div class="bd-seg" data-seg></div>` : ''}
          <div class="bd-step"><button type="button" data-d="-1" aria-label="Меньше">${icon('minus')}</button><div class="bd-step-v"><b data-v>${f(v)}</b><span>${unit}</span></div><button type="button" data-d="1" aria-label="Больше">${icon('plus')}</button></div>
          <div class="bd-ruler"><div class="bd-ruler-s" data-scroll data-ruler><span class="bd-ruler-sp"></span><div class="bd-ruler-in" style="width:${((max - min) / step * PX).toFixed(0)}px;--px:${PX}px;--big:${(PX * (1 / step)).toFixed(0)}px">${marks.join('')}</div><span class="bd-ruler-sp"></span></div><i class="bd-ruler-n"></i></div>
          <button class="btn btn-y" data-save>${esc(label)}</button>${clear ? `<button class="btn btn-quiet" data-clear>${esc(clear)}</button>` : ''}</div>`;
      const out = $('[data-v]', ctx.el), ruler = $('[data-ruler]', ctx.el);
      let quiet = 0;
      const show = () => { out.textContent = f(v); };
      const place = smoothly => { quiet = Date.now() + 500; ruler.scrollTo({ left: (v - min) / step * PX, behavior: smoothly ? 'smooth' : 'auto' }); };
      if (modes) seg = segmented($('[data-seg]', ctx.el), modes, md, id => { md = id; });
      requestAnimationFrame(() => requestAnimationFrame(() => place(false)));
      ruler.addEventListener('scroll', () => { if (Date.now() < quiet) return; const nv = q(min + ruler.scrollLeft / PX * step); if (Math.abs(nv - v) > step / 2) { v = nv; show(); haptic('select'); } }, { passive: true });
      let hold = 0, rep = 0;
      const bump = d => { v = q(v + d * step); show(); place(true); haptic('light'); out.classList.remove('is-pop'); void out.offsetWidth; out.classList.add('is-pop'); };
      const stop = () => { clearTimeout(hold); clearInterval(rep); };
      ctx.el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-d]'); if (!b) return; const d = +b.dataset.d; bump(d); stop(); hold = setTimeout(() => { rep = setInterval(() => bump(d), 70); }, 380); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) ctx.el.addEventListener(ev, stop);
      ctx.el.addEventListener('click', e => { if (e.target.closest('[data-save]')) { haptic('success'); ctx.close({ value: q(v), mode: md }); } else if (e.target.closest('[data-clear]')) ctx.close({ clear: true }); });
      return stop;
    },
  });
  return s.result;
}

function setWeight(v, d = iso(now())) { S.w = S.w.filter(x => x.d !== d); S.w.push({ d, v }); S.w.sort((a, b) => a.d.localeCompare(b.d)); save(); }
function demo(mark = true) {
  const t = now(), w = [], fem = side() === 'women', plan = fem ? [64.0, 64.2, 63.8, 63.5, 63.6, 63.1, 62.8, 62.9, 62.4, 62.1, 61.8, 61.9, 61.3, 60.9, 60.5] : [82.6, 82.9, 82.1, 81.8, 81.9, 81.2, 80.7, 80.9, 80.3, 80.0, 79.6, 79.8, 79.1, 78.9, 78.4], days = [56, 52, 49, 45, 42, 38, 35, 31, 28, 24, 21, 16, 12, 6, 0];
  plan.forEach((v, i) => w.push({ d: iso(addDays(t, -days[i])), v }));
  const two = (a, b, c) => [{ d: iso(addDays(t, -56)), v: a }, { d: iso(addDays(t, -28)), v: b }, { d: iso(addDays(t, -2)), v: c }];
  S = { goal: { mode: 'lose', target: fem ? 58 : 76 }, w, m: fem ? { waist: two(74, 72, 70), chest: two(92, 91.5, 91), hips: two(100, 98, 96), biceps: two(27, 27, 27.5) } : { waist: two(92, 90, 88), chest: two(104, 103.5, 103), hips: two(101, 100, 99), biceps: two(36, 36.5, 37) }, demo: mark }; save();
}
// показ: у клиента с историей посещений вес и замеры уже есть
try { if (localStorage.getItem(KEY) == null && (visits() || []).length >= 20) demo(false); } catch { }

screen('body', ctx => {
  // каркас один на всю жизнь экрана (полоса и прокрутка привязаны к нему), меняется только содержимое
  ctx.el.innerHTML = page({ title: 'Тело', cls: 'bd', body: '<div data-body></div>', foot: `<button class="btn btn-y" data-act="add">${icon('plus')}Записать вес</button>` });
  const paint = (anim = false) => { S = load(); render(ctx, anim); };
  paint(true);
  setTimeout(() => $('.scroll', ctx.el)?.dispatchEvent(new Event('scroll')), 420);
  ctx.acts({
    add: async () => {
      const f = facts(), r = await openValue({ title: 'Вес сегодня', note: 'Лучше утром и натощак: так цифры честно сравнивать между собой.', unit: 'кг', value: f ? f.last.v : 70, min: 35, max: 200, step: .1 });
      if (!r || r.clear) return;
      const was = facts()?.reached; setWeight(r.value); paint(true);
      const now_ = facts(); toast(now_.reached && !was && now_.target != null ? 'Цель взята. Так держать' : 'Вес записан', { icon: icon('check') });
    },
    goal: async () => {
      const f = facts(), r = await openValue({ title: 'Цель', note: 'К какому весу идём. Кольцо на карточке покажет, сколько уже пройдено.', unit: 'кг', value: S.goal.target ?? (f ? Math.round(f.last.v - 3) : 70), min: 35, max: 200, step: .5, modes: MODES, mode: S.goal.mode, save: 'Поставить цель', clear: S.goal.target != null ? 'Убрать цель' : '' });
      if (!r) return;
      S.goal = r.clear ? { mode: S.goal.mode, target: null } : { mode: r.mode, target: r.value }; save(); paint(true);
    },
    meas: async b => {
      const x = MEAS.find(k => k.id === b.dataset.id), xs = S.m[x.id] || [], l = xs[xs.length - 1];
      const r = await openValue({ title: x.name, note: 'Мерьте в одном и том же месте и в одно время дня.', unit: 'см', value: l ? l.v : x.def, min: x.min, max: x.max, step: .5, clear: xs.length ? 'Стереть замеры' : '' });
      if (!r) return;
      if (r.clear) delete S.m[x.id]; else { const d = iso(now()); S.m[x.id] = xs.filter(k => k.d !== d).concat({ d, v: r.value }); }
      save(); paint(); if (!r.clear) toast(`${x.name}: ${trim(r.value)} см`, { icon: icon('check') });
    },
    rec: async b => {
      const d = b.dataset.d, id = await actionSheet({ title: `Запись ${dayWord(d)}`, items: [{ id: 'del', title: 'Удалить запись', danger: true, icon: 'trash' }] });
      if (id === 'del') { S.w = S.w.filter(x => x.d !== d); save(); paint(); }
    },
    demo: () => { haptic('medium'); demo(); paint(true); },
    wipe: () => { S = fresh(); save(); paint(); $('.scroll', ctx.el).scrollTop = 0; toast('Пример стёрт'); },
  });
  return { show() { paint(); } };
});
route('body', () => nav.push('body'));

/** Блок-вход для вкладки «Форма»: спарклайн и последняя цифра, если записи есть */
export function bodyEntry() {
  S = load(); const f = facts();
  const sub = f ? `${one(f.last.v)} кг${f.w.length > 1 ? `, ${Math.abs(f.month) < .05 ? 'без изменений за месяц' : `${signed(f.month)} кг за месяц`}` : ', первая запись есть'}` : 'Вес и замеры: видно, как меняется тело';
  return `<section class="sec"><button class="bd-entry tap" data-act="body"><span class="bd-entry-g">${f ? spark(f) : '<svg viewBox="0 0 52 44" aria-hidden="true"><path d="M6 12C16 13 20 22 28 24S40 32 46 34" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 5"/><circle cx="46" cy="34" r="4.2" fill="#FDDF40" stroke="currentColor" stroke-width="2"/></svg>'}</span><span class="bd-entry-t"><b>Тело</b><span>${esc(sub)}</span></span>${CHEV}</button></section>`;
}
