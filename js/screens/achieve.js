// «Вызов месяца» и «Достижения»: личная цель на месяц и значки за привычки — только из своих посещений.
// Призов и скидок здесь нет: это спор с самим собой. Рубежи по числу тренировок и часам живут на «Форме», тут их не повторяем.
// Объявляет: screen('achieve'), route('achieve'); achieveEntry() — блок-вход для вкладки «Форма».
import { screen, nav } from '../core/nav.js';
import { route } from './routes.js';
import { $, $$, esc, typo, count, plural, iso, fmt, addDays } from '../core/dom.js';
import { page, icon, countUp } from '../core/ui.js';
import { haptic, share } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { store, visits, rhythm, now, wdOf, mondayOf } from '../data/model.js';

const KEY = 'atletica3.achieve', GOALS = [8, 12, 16];
const GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const NEXT = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const T = s => esc(typo(s));
const tren = n => plural(n, 'тренировка', 'тренировки', 'тренировок');
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let cfg = { goal: 12, feted: {} };
try { cfg = { ...cfg, ...(JSON.parse(localStorage.getItem(KEY) || 'null') || {}) }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { } };
const mkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

/* ───────── факты: всё считается из посещений ───────── */
function facts() {
  const vs = visits(), d = now(), y = d.getFullYear(), m = d.getMonth(), dim = new Date(y, m + 1, 0).getDate(), day = d.getDate(), key = mkey(d);
  const days = [...new Set(vs.map(v => iso(v.t)))].sort(), tISO = iso(d);
  const mine = days.filter(x => x.startsWith(key)), goal = GOALS.includes(cfg.goal) ? cfg.goal : 12, cnt = mine.length;
  const left = dim - day + (mine.includes(tISO) ? 0 : 1), need = Math.max(0, goal - cnt);
  const byMonth = new Map(); for (const x of days) { const k = x.slice(0, 7); byMonth.set(k, (byMonth.get(k) || 0) + 1); }
  const past = Array.from({ length: 6 }, (_, i) => { const x = new Date(y, m - (5 - i), 1), k = mkey(x); return { k, n: byMonth.get(k) || 0, name: SHORT[x.getMonth()], cur: k === key }; });
  return { vs, days, d, y, m, dim, day, key, tISO, mine, goal, cnt, left, need, done: cnt >= goal, doneDate: cnt >= goal ? mine[goal - 1] : null, byMonth, past };
}

function paceLine(F) {
  if (F.done) return `Вызов взят ${fmt.day(F.doneDate)}. Всё, что дальше, — сверх плана.`;
  if (F.need > F.left) return `До конца месяца ${count(F.left, 'день', 'дня', 'дней')}, а нужно ещё ${F.need}. Выберите цель поменьше или возьмите реванш в ${NEXT[(F.m + 1) % 12]}.`;
  const perWeek = Math.min(7, Math.ceil(F.need / Math.max(1, F.left / 7)));
  return F.left >= 7 ? `Осталось ${count(F.left, 'день', 'дня', 'дней')}, нужно ещё ${F.need} — это ${perWeek} в неделю.` : `Осталось ${count(F.left, 'день', 'дня', 'дней')}, нужно ещё ${F.need}.`;
}

/* ───────── значки ───────── */
function badges(F) {
  const vs = [...F.vs].sort((a, b) => a.t.localeCompare(b.t)), goalW = store.get().goal || 3, r = rhythm();
  const nth = (pred, k) => { const seen = new Set(); for (const v of vs) { if (!pred(v)) continue; seen.add(iso(v.t)); if (seen.size === k) return { n: k, date: iso(v.t) }; } return { n: seen.size, date: null }; };
  const hour = v => new Date(v.t).getHours();
  const early = nth(v => hour(v) < 9, 5), late = nth(v => hour(v) >= 20, 10), wkend = nth(v => wdOf(new Date(v.t)) >= 6, 8);
  // недели: понедельник → дни посещений
  const weeks = new Map(); for (const x of F.days) { const k = iso(mondayOf(x)); (weeks.get(k) || weeks.set(k, []).get(k)).push(x); }
  const wk = [...weeks.keys()].sort(); let firstGoal = null, run = 0, bestRun = 0, run4 = null, prev = null;
  for (const k of wk) {
    const ok = weeks.get(k).length >= goalW;
    if (ok && !firstGoal) firstGoal = weeks.get(k)[goalW - 1];
    run = ok ? (prev && iso(addDays(prev, 7)) === k && run ? run + 1 : 1) : 0; prev = k;
    if (run > bestRun) bestRun = run;
    if (run === 4 && !run4) run4 = weeks.get(k)[goalW - 1];
  }
  const longest = vs.reduce((a, v) => (!a || (v.min || 0) > (a.min || 0) ? v : a), null), long = vs.find(v => (v.min || 0) >= 90);
  const clubs = []; let clubs3 = null; for (const v of vs) { if (v.clubId && !clubs.includes(v.clubId)) { clubs.push(v.clubId); if (clubs.length === 3) clubs3 = iso(v.t); } }
  let m12 = null, bestMonth = 0; for (const [k, n] of [...F.byMonth].sort()) { if (n > bestMonth) bestMonth = n; if (n >= 12 && !m12) m12 = F.days.filter(x => x.startsWith(k))[11]; }
  const first = F.days[0] || null, monthsIn = first ? Math.floor((F.d - new Date(first + 'T12:00:00')) / (30.44 * 864e5)) : 0;
  const taken = Object.keys(cfg.feted || {}).length + (F.done && !cfg.feted?.[F.key + ':' + F.goal] ? 1 : 0);
  const runDate = k => { let last = null, n = 0; for (const v of vs) { const w = Math.floor((Date.parse(iso(v.t)) / 864e5 + 3) / 7); if (w === last) continue; n = w === last + 1 ? n + 1 : 1; last = w; if (n === k) return iso(v.t); } return null; };
  const B = (id, ic, title, how, have, need, date, unit) => ({ id, ic, title, how, have: Math.min(have, need), need, done: have >= need, date: have >= need ? date : null, unit });
  return [
    B('first', 'flag', 'Первый шаг', 'Первая тренировка в Atletica. С неё всё началось.', F.days.length ? 1 : 0, 1, first),
    B('goalweek', 'target', 'Неделя по плану', `Взять свою цель недели: ${goalW} ${tren(goalW)} с понедельника по воскресенье.`, firstGoal ? 1 : 0, 1, firstGoal),
    B('goal4', 'trend', 'Месяц по плану', 'Четыре недели подряд с выполненной целью недели.', bestRun, 4, run4, ['неделя', 'недели', 'недель']),
    B('streak8', 'shield', 'Восемь недель', 'Восемь недель подряд без единой пропущенной: хотя бы одна тренировка в каждую.', r.best, 8, runDate(8), ['неделя', 'недели', 'недель']),
    B('early', 'sunrise', 'Ранняя пташка', 'Пять тренировок, начатых до 9 утра. Зал в это время почти ваш.', early.n, 5, early.date),
    B('late', 'moon', 'Вечерняя смена', 'Десять тренировок, начатых после 20:00.', late.n, 10, late.date),
    B('weekend', 'calendar-check', 'Выходные в зале', 'Восемь тренировок в субботу или воскресенье.', wkend.n, 8, wkend.date),
    B('long', 'timer', 'Полтора часа', 'Одна тренировка на 90 минут и дольше.', long ? 90 : (longest?.min || 0), 90, long ? iso(long.t) : null, ['минута', 'минуты', 'минут']),
    B('month12', 'medal', 'Дюжина за месяц', 'Двенадцать тренировок за один календарный месяц.', bestMonth, 12, m12),
    B('challenge', 'bolt', 'Вызов принят', 'Взять вызов месяца: дойти до своей цели до последнего числа.', taken, 1, F.doneDate),
    B('clubs3', 'map', 'Три клуба', 'Потренироваться во всех трёх клубах сети.', clubs.length, 3, clubs3, ['клуб', 'клуба', 'клубов']),
    B('year', 'star', 'Год с Atletica', 'Двенадцать месяцев с первой тренировки.', monthsIn, 12, first ? iso(addDays(first, 365)) : null, ['месяц', 'месяца', 'месяцев']),
  ];
}
const HEX = '50,5 92,29 92,81 50,105 8,81 8,29';
function badgeEl(b, size = '') {
  const pct = Math.round(b.have / b.need * 100);
  return `<span class="ach-b ${b.done ? 'is-on' : ''} ${size}"><svg class="ach-hex" viewBox="0 0 100 110" aria-hidden="true">
      <polygon class="ach-hex-f" points="${HEX}"/><polygon class="ach-hex-in" points="50,17 81.5,35 81.5,75 50,93 18.5,75 18.5,35"/>
      ${!b.done && pct > 0 ? `<polygon class="ach-hex-p" points="${HEX}" pathLength="100" stroke-dasharray="${pct} 100"/>` : ''}</svg>${icon(b.ic)}</span>`;
}
const progText = b => (b.done ? (b.date ? fmt.dayY(b.date) : 'получен') : `${b.have} из ${b.need}`);

/* ───────── кольцо вызова ───────── */
function ring(F, S = 208, sw = 13) {
  const r = (S - sw) / 2, C = S / 2, len = 2 * Math.PI * r, pct = Math.min(1, F.cnt / F.goal);
  const ticks = Array.from({ length: F.goal }, (_, i) => { const a = (i / F.goal) * 2 * Math.PI - Math.PI / 2, r1 = r - sw / 2 - 5, r2 = r1 - (i % 4 === 0 ? 7 : 4); return `<line x1="${(C + r1 * Math.cos(a)).toFixed(1)}" y1="${(C + r1 * Math.sin(a)).toFixed(1)}" x2="${(C + r2 * Math.cos(a)).toFixed(1)}" y2="${(C + r2 * Math.sin(a)).toFixed(1)}"/>`; }).join('');
  return `<div class="ach-ring" style="width:${S}px;height:${S}px"><svg viewBox="0 0 ${S} ${S}" aria-hidden="true">
      <circle class="ach-ring-bg" cx="${C}" cy="${C}" r="${r}" stroke-width="${sw}"/><g class="ach-ticks">${ticks}</g>
      <circle class="ach-ring-fg" cx="${C}" cy="${C}" r="${r}" stroke-width="${sw}" stroke-dasharray="${len.toFixed(1)}" stroke-dashoffset="${len.toFixed(1)}" data-to="${(len * (1 - pct)).toFixed(1)}" transform="rotate(-90 ${C} ${C})"/></svg>
    <div class="ach-ring-c"><b data-n="${F.cnt}">${F.cnt}</b><span>из ${F.goal}</span></div></div>`;
}
function calendar(F) {
  const lead = wdOf(new Date(F.y, F.m, 1)) - 1, cells = [];
  for (let i = 0; i < lead; i++) cells.push('<i></i>');
  for (let n = 1; n <= F.dim; n++) { const k = `${F.key}-${String(n).padStart(2, '0')}`, on = F.mine.includes(k); cells.push(`<i class="${on ? 'is-on' : ''} ${k === F.tISO ? 'is-today' : ''} ${n > F.day ? 'is-next' : ''}" style="--i:${on ? F.mine.indexOf(k) : 0}">${n}</i>`); }
  return `<div class="ach-cal"><div class="ach-cal-h">${WD.map(w => `<span>${w}</span>`).join('')}</div><div class="ach-cal-g">${cells.join('')}</div></div>`;
}
function pastBars(F) {
  const max = Math.max(F.goal, ...F.past.map(p => p.n), 1), H = 84;
  return `<section class="sec ach-past"><div class="sec-h"><h2 class="t-head">Полгода</h2><span class="t-foot c-2">черта — ваша цель, ${F.goal}</span></div>
    <div class="ach-bars" style="--goal:${(F.goal / max * H).toFixed(1)}px">${F.past.map((p, i) => `<div class="ach-bar ${p.cur ? 'is-cur' : ''} ${p.n >= F.goal ? 'is-hit' : ''}"><b>${p.n || ''}</b><i style="height:${Math.max(3, p.n / max * H).toFixed(1)}px;--i:${i}"></i><span>${p.name}</span></div>`).join('')}</div></section>`;
}

function render(ctx, first) {
  const F = facts(), bs = badges(F), got = bs.filter(b => b.done).length, sc = $('.scroll', ctx.el), keep = sc ? sc.scrollTop : 0;
  ctx.el.innerHTML = page({
    title: 'Вызов и достижения', cls: `ach ${first ? 'is-first' : ''}`,
    body: `
      <section class="sec"><div class="ach-hero ${F.done ? 'is-done' : ''}">
        <canvas class="ach-confetti" aria-hidden="true"></canvas>
        <div class="ach-hero-h"><h2 class="t-head">Вызов ${GEN[F.m]}</h2>
          <div class="ach-goal" role="group" aria-label="Цель на месяц">${GOALS.map(g => `<button class="${g === F.goal ? 'is-on' : ''}" data-act="goalset" data-g="${g}" aria-pressed="${g === F.goal}">${g}</button>`).join('')}</div></div>
        ${ring(F)}
        <p class="ach-pace">${T(F.vs.length || F.cnt ? paceLine(F) : `Цель — ${F.goal} ${tren(F.goal)} за месяц. Первая отметится здесь сама, когда вы войдёте в клуб по пропуску.`)}</p>
        ${calendar(F)}
      </div></section>
      ${pastBars(F)}
      <section class="sec ach-list"><div class="sec-h"><h2 class="t-head">Достижения</h2><span class="t-foot c-2">${got} из ${bs.length}</span></div>
        <div class="ach-grid">${bs.map((b, i) => `<button class="ach-cell tap ${b.done ? 'is-on' : ''}" data-act="badge" data-id="${b.id}" style="--i:${i}">${badgeEl(b)}<b>${T(b.title)}</b><span>${T(progText(b))}</span></button>`).join('')}</div>
        <p class="t-foot c-2 ach-note">${T('Значки считаются только из ваших посещений. Рубежи по числу тренировок и часам — на вкладке «Форма».')}</p>
      </section>`,
  });
  $('.scroll', ctx.el).scrollTop = keep;
  const fg = $('.ach-ring-fg', ctx.el), n = $('.ach-ring-c b', ctx.el);
  const play = () => {
    if (!fg) return;
    if (first && !reduced()) { requestAnimationFrame(() => requestAnimationFrame(() => { fg.style.strokeDashoffset = fg.dataset.to; })); if (F.cnt > 1) countUp(n, F.cnt, { from: 0, ms: 1100 }); }
    else { fg.style.transition = 'none'; fg.style.strokeDashoffset = fg.dataset.to; }
    const fk = F.key + ':' + F.goal;
    if (F.done && !cfg.feted[fk]) { cfg.feted[fk] = F.doneDate; save(); setTimeout(() => { haptic('success'); confetti($('.ach-confetti', ctx.el)); }, first ? 900 : 150); }
  };
  if (ctx.el.isConnected) play(); else requestAnimationFrame(play);
  return { F, bs };
}

/* ───────── праздник: жёлтые и чёрные бумажки, один залп ───────── */
function confetti(cv) {
  if (!cv || reduced()) return;
  const box = cv.parentNode.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), W = box.width, H = box.height;
  cv.width = W * dpr; cv.height = H * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const cols = ['#141310', '#FFFFFF', '#141310', '#FFF3A6'];
  const ps = Array.from({ length: 70 }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - .5) * 1.9, v = 5 + Math.random() * 8; return { x: W / 2, y: 150, vx: Math.cos(a) * v, vy: Math.sin(a) * v, w: 5 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length] }; });
  const t0 = performance.now();
  (function step(t) {
    const k = (t - t0) / 2200; g.clearRect(0, 0, W, H);
    if (k >= 1 || !cv.isConnected) return;
    for (const p of ps) { p.vy += .22; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.globalAlpha = Math.max(0, 1 - k * k); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); }
    requestAnimationFrame(step);
  })(t0);
}

function openBadge(b) {
  const pct = Math.round(b.have / b.need * 100), unit = b.unit ? ' ' + plural(b.need, ...b.unit) : '';
  openSheet({
    detents: ['auto'], className: 'sheet-ach',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-body ach-sh">
          ${badgeEl(b, 'is-big')}
          <h3 class="t-title2">${T(b.title)}</h3>
          <p class="t-call c-2">${T(b.how)}</p>
          ${b.done ? `<p class="ach-sh-d">${icon('check-circle-fill')}${T(b.date ? `Получен ${fmt.dayY(b.date)}` : 'Получен')}</p>`
          : `<div class="ach-sh-p"><div class="ach-sh-bar"><i style="width:${pct}%"></i></div><span>${b.have} из ${b.need}${esc(unit)}</span></div>`}
          ${b.done ? `<button class="btn btn-y" data-share>${icon('share')}Поделиться</button>` : ''}
          <button class="btn ${b.done ? 'btn-quiet' : 'btn-y'}" data-ok>${b.done ? 'Закрыть' : 'Понятно'}</button>
        </div>`;
      ctx.el.addEventListener('click', async e => {
        if (e.target.closest('[data-ok]')) ctx.close();
        else if (e.target.closest('[data-share]')) {
          haptic('select');
          const text = `Мой значок в Atletica: «${b.title}». ${b.how}`;
          const r = await share({ title: 'Atletica', text }); if (r === 'copied') toast('Текст скопирован'); else if (r === 'none') toast('Не получилось поделиться');
        }
      });
    },
  });
}

screen('achieve', ctx => {
  let cur = render(ctx, true), shown = true, dirty = false;
  setTimeout(() => $('.ach', ctx.el)?.classList.remove('is-first'), 1800);
  const off = store.sub(() => { if (shown) cur = render(ctx, false); else dirty = true; });
  ctx.acts({
    goalset: b => { const g = +b.dataset.g; if (g === cfg.goal) return; haptic('select'); cfg.goal = g; save(); cur = render(ctx, false); const fg = $('.ach-ring-fg', ctx.el); if (fg && !reduced()) { fg.style.transition = ''; } },
    badge: b => { const x = cur.bs.find(q => q.id === b.dataset.id); if (x) { haptic('light'); openBadge(x); } },
  });
  return { show() { shown = true; if (dirty) { dirty = false; cur = render(ctx, false); } }, hide() { shown = false; }, destroy() { off(); } };
});
route('achieve', (arg, opts) => nav.push('achieve', {}, opts));

/** Блок-вход для вкладки «Форма»: кольцо вызова и три последних значка */
export function achieveEntry() {
  const F = facts(), bs = badges(F), last = bs.filter(b => b.done).sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 3);
  const S = 54, sw = 5, r = (S - sw) / 2, C = S / 2, len = 2 * Math.PI * r, pct = Math.min(1, F.cnt / F.goal);
  const sub = F.done ? `${F.cnt} из ${F.goal}, вызов взят` : F.need > F.left ? `${F.cnt} из ${F.goal}, цель можно сменить` : `${F.cnt} из ${F.goal}, ещё ${F.need} за ${count(F.left, 'день', 'дня', 'дней')}`;
  return `<section class="sec"><button class="ach-entry tap ${F.done ? 'is-done' : ''}" data-act="achieve">
      <span class="ach-e-ring"><svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}" aria-hidden="true"><circle class="ach-ring-bg" cx="${C}" cy="${C}" r="${r}" stroke-width="${sw}"/><circle class="ach-e-fg" cx="${C}" cy="${C}" r="${r}" stroke-width="${sw}" stroke-dasharray="${len.toFixed(1)}" stroke-dashoffset="${(len * (1 - pct)).toFixed(1)}" transform="rotate(-90 ${C} ${C})"/></svg><b>${F.cnt}</b></span>
      <span class="ach-e-t"><b>${T(`Вызов ${GEN[F.m]}`)}</b><span>${T(sub)}</span></span>
      <span class="ach-e-b">${last.map(b => badgeEl(b, 'is-mini')).join('')}</span>${icon('right', 'row-ch')}
    </button></section>`;
}
