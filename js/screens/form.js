// «Форма»: своя история человека в зале. Сравнение только с собой, без очков и медалек.
// Всё считается из посещений, записей и абонемента (пульса, калорий, веса нет).
// Каждый график отвечает на палец: значение сразу в строке над графиком, лёгкий щелчок при смене.
// Горизонтальное ведение — график, вертикальное — прокрутка экрана (touch-action: pan-y).
// Объявлено: screen('form') — корень вкладки; route('goal') — лист цели недели; route('month', 'YYYY-MM'?) — итог месяца.
import { screen } from '../core/nav.js';
import { route, go } from './routes.js';
import { $, $$, esc, rub, count, plural, typo, fmt, iso, addDays, toDate, daysBetween } from '../core/dom.js';
import { page, icon, logo, countUp, drawIn, smooth, polar, segmented } from '../core/ui.js';
import { haptic, share } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import * as backend from '../data/backend.mock.js';
import { trainState } from '../data/exercises.js';
import { bodyRow } from './body.js';
import { achieveRow } from './achieve.js';
import { visits, store, membership, habits, monthVs, yearDays, costPerVisit, now, today, mondayOf, wdOf, club } from '../data/model.js';

const WD_S = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const WD_N = ['понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота', 'воскресенье'];
const WD_PO = ['по понедельникам', 'по вторникам', 'по средам', 'по четвергам', 'по пятницам', 'по субботам', 'по воскресеньям'];
const MON_S = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MON_G = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MON_P = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const MON_N = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
const NB = ' ';
const tr = n => count(n, 'посещение', 'посещения', 'посещений');      // входы в клуб
const trW = n => plural(n, 'посещение', 'посещения', 'посещений');
const wk = n => count(n, 'неделя', 'недели', 'недель');
const hrs = n => count(n, 'час', 'часа', 'часов');
const hh = h => `${String(h % 24).padStart(2, '0')}:00`;
const dur = m => (m < 60 ? `${m}${NB}мин` : `${Math.floor(m / 60)}${NB}ч${m % 60 ? ` ${m % 60}${NB}мин` : ''}`);
const dayM = d => { const x = toDate(d); return `${x.getDate()}${NB}${MON_G[x.getMonth()]}`; };
const T = s => esc(typo(s));
const f1 = n => n.toFixed(1);

/* ───────── расчёты: всё из посещений ───────── */
function facts() {
  const d = now(), t = today(), m = membership(), goal = store.get().goal || 3;
  const vs = [...visits()].sort((a, b) => a.t.localeCompare(b.t));
  const days = new Map();
  for (const v of vs) { const k = iso(v.t); const x = days.get(k); if (x) { x.min += v.min || 0; } else days.set(k, { date: k, t: v.t, min: v.min || 0 }); }
  const total = days.size, mon = mondayOf(d);
  // недели от первой тренировки до этой; неделя на паузе (заморозка без визитов) серию не рвёт
  const fr = m?.frozen || null;
  const first = vs.length ? mondayOf(new Date(vs[0].t)) : mon;
  const nW = Math.max(26, Math.round(daysBetween(first, mon) / 7) + 1);
  const weeks = [];
  for (let k = nW - 1; k >= 0; k--) {
    const from = addDays(mon, -7 * k), to = addDays(from, 6); let n = 0;
    for (let i = 0; i < 7; i++) if (days.has(iso(addDays(from, i)))) n++;
    const f = iso(from), e = iso(to);
    weeks.push({ from: f, to: e, n, current: k === 0, pre: e < iso(first), paused: !!fr && n === 0 && f < fr.to && e >= fr.from });
  }
  let streak = 0; const F0 = { from: null };
  for (let i = weeks.length - 1; i >= 0; i--) { const w = weeks[i]; if (w.n > 0) { streak++; w.inStreak = true; F0.from = w.from; } else if (w.paused || w.current) continue; else break; }
  let best = 0, run = 0; const weekHit = {};
  for (const w of weeks) { if (w.n > 0) { run++; best = Math.max(best, run); if (!weekHit[run]) weekHit[run] = w.to > t ? t : w.to; } else if (w.paused || w.current) { } else run = 0; }
  best = Math.max(best, streak);
  const week = Array.from({ length: 7 }, (_, i) => { const di = iso(addDays(mon, i)); return { date: di, wd: i + 1, on: days.has(di), visit: days.get(di), today: di === t, future: di > t }; });
  const wcount = week.filter(x => x.on).length;
  const prev8 = weeks.slice(-9, -1).filter(w => !w.pre);
  const usual = prev8.length ? prev8.reduce((a, w) => a + w.n, 0) / prev8.length : 0;
  const h = habits();
  const topWd = h.byWd.map((n, i) => ({ n, i })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 2).sort((a, b) => a.i - b.i);
  return { d, t, m, goal, vs, days, total, weeks, streak, streakFrom: F0.from, best, weekHit, week, wcount, usual, h, topWd, fr };
}
/* ───────── палец на графике ───────── */
// pick(x, y, rect) → ключ или null; show(key) рисует значение; done() возвращает «как было»
function touch(host, { pick, show, done }) {
  let on = false, last;
  const mv = e => { if (!on) return; const r = host.getBoundingClientRect(), k = pick(e.clientX - r.left, e.clientY - r.top, r); if (k == null || k === last) return; last = k; haptic('select'); show(k); };
  host.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; on = true; last = undefined; host.classList.add('is-scrub'); mv(e); });
  host.addEventListener('pointermove', mv);
  const up = () => { if (!on) return; on = false; last = undefined; host.classList.remove('is-scrub'); done(); };
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) host.addEventListener(ev, up);
}
// строка значения: по умолчанию — вывод, под пальцем — точное значение
function readout(el) { const base = el.innerHTML; return { set(s) { if (!el.classList.contains('is-live')) el.style.minHeight = el.offsetHeight + 'px'; el.textContent = s; el.classList.add('is-live'); }, reset() { el.innerHTML = base; el.classList.remove('is-live'); el.style.minHeight = ''; } }; }
const svgEl = (W, H, inner, cls = '') => `<svg class="fm-svg ${cls}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${inner}</svg>`;
function closedSmooth(pts, k = .17) {
  const n = pts.length, P = i => pts[(i + n) % n]; let d = `M${f1(pts[0][0])},${f1(pts[0][1])}`;
  for (let i = 0; i < n; i++) { const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2); d += `C${f1(p1[0] + (p2[0] - p0[0]) * k)},${f1(p1[1] + (p2[1] - p0[1]) * k)} ${f1(p2[0] - (p3[0] - p1[0]) * k)},${f1(p2[1] - (p3[1] - p1[1]) * k)} ${f1(p2[0])},${f1(p2[1])}`; }
  return d + 'Z';
}
const arcP = (c, r, a0, a1) => { const [x0, y0] = polar(c, c, r, a0), [x1, y1] = polar(c, c, r, a1); return `M${f1(x0)},${f1(y0)}A${r},${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${f1(x1)},${f1(y1)}`; };

/* ───────── 1. неделя и цель ───────── */
const goalText = g => `${g} ${plural(g, 'раз', 'раза', 'раз')}`;
/** Строка «Неделя» для раздела «План»: дни точками и сколько раз. Касание открывает лист недели */
export function weekRow() {
  const F = facts(); if (!F.m && !F.total) return '';
  return `<button class="row fm-wr" data-act="week"><span class="row-main"><span class="row-t">Неделя</span></span>
    <span class="fm-w7" aria-hidden="true">${F.week.map(x => `<i class="${x.on ? 'is-on' : ''} ${x.today ? 'is-today' : ''}"></i>`).join('')}</span>
    <span class="row-v">${F.wcount >= F.goal ? tr(F.wcount) : `${F.wcount} из ${F.goal}`}</span>${icon('right', 'row-ch')}</button>`;
}
/** Лист недели: дни, цель и (extra) нагрузка по мышцам. onAct — действия внутри extra: лист закроется, экран сделает своё */
export function openWeek(extra = '', onAct = null) {
  const F = facts();
  const s = openSheet({ detents: ['auto'], className: 'fm-sheet', render(c) {
    c.el.innerHTML = `<div class="sheet-head"><p class="lead-n"><b>${F.wcount}</b><small>${trW(F.wcount)} за неделю</small></p><p class="t-foot c-2 fm-wk-r" data-read="week">${F.m?.state === 'frozen' ? T(`пауза по ${dayM(F.m.frozenLast)}`) : NB}</p></div>
      <div class="sheet-body"><div class="fm-days" data-chart="days">${F.week.map((x, i) => `<span class="fm-day ${x.on ? 'is-on' : ''} ${x.future ? 'is-future' : ''} ${x.today ? 'is-today' : ''}"><i>${toDate(x.date).getDate()}</i><em>${WD_S[i]}</em></span>`).join('')}</div>
      <div class="group fm-wk-g"><button class="row" data-act="goal"><span class="row-main"><span class="row-t">Цель недели</span></span><span class="row-v">${goalText(F.goal)}</span>${icon('right', 'row-ch')}</button></div>${extra}</div>`;
    wireWeek(c.el, F);
    c.el.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; c.close(); b.dataset.act === 'goal' ? openGoal() : onAct?.(b); });
  } });
  return s;
}
function wireWeek(root, F) {
  const host = $('[data-chart="days"]', root), ro = readout($('[data-read="week"]', root)), els = $$('.fm-day', host);
  touch(host, {
    pick: x => Math.max(0, Math.min(6, Math.floor(x / host.clientWidth * 7))),
    show: i => { const w = F.week[i], dn = `${WD_N[i]}, ${dayM(w.date)}`; els.forEach((e, j) => e.classList.toggle('is-pick', j === i)); ro.set(w.future ? `${dn}: впереди` : w.today && !w.on ? `сегодня, ${dayM(w.date)}: пока без зала` : w.on ? `${dn}: ${new Date(w.visit.t).toTimeString().slice(0, 5)}${w.visit.min ? `, ${dur(w.visit.min)}` : ''}` : `${dn}: без зала`); },
    done: () => { els.forEach(e => e.classList.remove('is-pick')); ro.reset(); },
  });
}

/* ───────── 2. недели подряд: 26 недель одной лентой ───────── */
function weeksBlock(F) {
  const n = F.streak;
  return `<section class="sec fm-lead"><div class="fm-two"><h1><b data-count="${n || F.total}">${n || F.total}</b><span>${n ? `${plural(n, 'неделя', 'недели', 'недель')} подряд` : trW(F.total)}</span></h1>${F.total >= 6 ? `<button class="tap" data-act="block" data-id="year"><b data-count="${inYear(F)}">${inYear(F)}</b><span>${plural(inYear(F), 'день', 'дня', 'дней')} в ${F.d.getFullYear()} году</span></button>` : ''}</div>
    <p class="fm-read t-foot c-2" data-read="weeks">${T(n && n === F.best && n > 3 ? 'Ваш рекорд' : F.best > n ? `Рекорд ${wk(F.best)}` : NB)}</p>
    <div class="fm-chart" data-chart="weeks"></div></section>`;
}
const weekRange = w => { const a = toDate(w.from), b = toDate(w.to); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()}${NB}${MON_G[b.getMonth()]}` : `${dayM(a)} – ${dayM(b)}`; };
function drawWeeks(root, F) {
  const host = $('[data-chart="weeks"]', root); if (!host) return;
  // неделя — столбец бусин: сколько тренировок, столько точек; эта неделя жёлтая; под ними лента серий
  const band = F.weeks.slice(-26), n = band.length, W = host.clientWidth || 350, P = 8, step = (W - 2 * P) / (n - 1), X = i => P + i * step;
  const r = Math.min(4.4, step / 2 - 1.5), dy = 2 * r + 2.6, maxN = Math.max(F.goal, ...band.map(w => w.n), 3), yT = 18, yB = yT + maxN * dy, yR = yB + 14, H = yR + 26;
  const Yd = k => yB - (k - .5) * dy;
  let dots = '';
  band.forEach((w, i) => {
    if (w.pre) return;
    if (!w.n) { dots += `<circle cx="${f1(X(i))}" cy="${f1(Yd(1))}" r="${w.paused ? 3 : 1.6}" class="${w.paused ? 'fm-pause' : 'fm-y0'}"/>`; return; }
    for (let k = 1; k <= w.n; k++) dots += `<circle style="--i:${i}" cx="${f1(X(i))}" cy="${f1(Yd(k))}" r="${f1(r)}" class="${w.current ? 'fm-bead fm-now' : `fm-bead ${w.n >= F.goal ? 'is-goal' : ''}`}"/>`;
  });
  let rib = ''; for (let i = 0; i < n; i++) {
    const w = band[i]; if (w.n === 0) continue;
    let j = i; while (j + 1 < n && (band[j + 1].n > 0 || band[j + 1].paused || band[j + 1].current)) j++;
    while (j > i && band[j].n === 0) j--;
    const cur = band[j].inStreak, x0 = X(i) - r, x1 = X(j) + r;
    rib += `<rect x="${f1(x0)}" y="${yR - 2.5}" width="${f1(x1 - x0)}" height="5" rx="2.5" class="fm-run ${cur ? 'is-cur' : ''}"/>`; i = j;
  }
  let labs = '', lastX = -99;
  band.forEach((w, i) => { const a = toDate(w.from), prev = i ? toDate(band[i - 1].from) : null; if (i && a.getMonth() !== prev.getMonth() && X(i) - lastX > 34 && X(i) < W - 18) { labs += `<text x="${f1(X(i))}" y="${H - 4}" class="fm-ax" text-anchor="middle">${MON_S[a.getMonth()]}</text>`; lastX = X(i); } });
  const yg = yB - F.goal * dy + 1.3;
  host.innerHTML = svgEl(W, H, `<rect class="fm-col" x="0" y="${yT - 8}" width="${f1(step)}" height="${f1(yR - yT + 16)}" rx="${f1(step / 2)}" style="opacity:0"/>
    <line x1="0" x2="${W}" y1="${f1(yg)}" y2="${f1(yg)}" class="fm-goalline"/>
    <text x="0" y="${f1(yg - 5)}" class="fm-ax" text-anchor="start">цель ${F.goal}</text>
    ${dots}${rib}${labs}`);
  const col = $('.fm-col', host), ro = readout($('[data-read="weeks"]', root));
  touch(host, {
    pick: x => Math.max(0, Math.min(n - 1, Math.round((x - P) / step))),
    show: i => { const w = band[i]; col.setAttribute('x', f1(X(i) - step / 2)); col.style.opacity = 1;
      ro.set(`${w.current ? 'Эта неделя, ' : ''}${weekRange(w)}: ${w.paused ? 'пауза' : w.pre ? 'до первого посещения' : tr(w.n)}${w.n >= F.goal && !w.pre ? ', цель взята' : ''}`); },
    done: () => { col.style.opacity = 0; ro.reset(); },
  });
}

/* ───────── 3. ваши часы: сутки по кругу ───────── */
function hoursBlock(F) {
  const h = F.h;
  return `<section class="sec fm-hours">
    <p class="t-title2">${T(h.persona)}</p>
    <p class="fm-read t-call c-2" data-read="hours">${T(h.top ? `Чаще всего ${WD_PO[h.byWd.indexOf(Math.max(...h.byWd))]}, обычно в ${hh(h.top.h)}` : '')}</p>
    <div class="fm-dial" data-chart="dial"><span class="fm-dial-c"><b>${h.top ? hh(h.top.h) : ''}</b><em>чаще всего</em></span></div>
    <div class="fm-wds" data-chart="wds"></div>
  </section>`;
}
function drawHours(root, F) {
  const host = $('[data-chart="dial"]', root); if (!host) return;
  // сутки по кругу (00 сверху, по часовой): чем дальше от центра край, тем чаще вы в это время в зале
  const by = F.h.byHour, S = Math.min(host.clientWidth || 320, 300), C = S / 2, R0 = S * .25, RM = S / 2 - 24;
  const N = 96, dens = Array.from({ length: N }, (_, i) => { const a = i / N * 24; let s = 0; for (let h = 0; h < 24; h++) { if (!by[h]) continue; let d = Math.abs(a - (h + .5)); d = Math.min(d, 24 - d); s += by[h] * Math.exp(-.5 * (d / .5) ** 2); } return s; });
  const MD = Math.max(1e-6, ...dens), rad = i => R0 + 2 + Math.sqrt(dens[(i + N) % N] / MD) * (RM - R0 - 2);
  const blob = closedSmooth(dens.map((_, i) => polar(C, C, rad(i), i / N * 360)), .16);
  let ticks = ''; for (let i = 0; i < 24; i++) { const [x, y] = polar(C, C, RM + 9, i * 15); ticks += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${i % 6 ? .9 : 1.5}" class="fm-tick"/>`; }
  const labs = [[0, '00'], [6, '06'], [12, '12'], [18, '18']].map(([hr, s]) => { const [x, y] = polar(C, C, RM + 20, hr * 15); return `<text x="${f1(x)}" y="${f1(y + 4)}" class="fm-ax" text-anchor="middle">${s}</text>`; }).join('');
  const top = F.h.top, ti = top ? Math.round((top.h + .5) / 24 * N) % N : 0, [tx, ty] = top ? polar(C, C, rad(ti), ti / N * 360) : [0, 0];
  const d = now(), na = (d.getHours() + d.getMinutes() / 60) * 15, [nx, ny] = polar(C, C, R0, na);
  host.style.width = S + 'px'; host.style.height = S + 'px';
  host.insertAdjacentHTML('afterbegin', svgEl(S, S, `<circle cx="${C}" cy="${C}" r="${RM}" class="fm-base" fill="none"/>${ticks}${labs}
    <path d="${blob}" class="fm-blob"/><path d="${blob}" class="fm-blob-l draw"/>
    <path class="fm-wedge" d="" style="opacity:0"/>
    <circle cx="${C}" cy="${C}" r="${R0}" class="fm-hole"/>
    ${top ? `<circle cx="${f1(tx)}" cy="${f1(ty)}" r="4.5" class="fm-peak"/>` : ''}
    <circle cx="${f1(nx)}" cy="${f1(ny)}" r="5" class="fm-now"/>`));
  const c = $('.fm-dial-c', host), wedge = $('.fm-wedge', host), ro = readout($('[data-read="hours"]', root)), cb = $('b', c), ce = $('em', c), b0 = cb.textContent, e0 = ce.textContent;
  touch(host, {
    pick: (x, y) => { const dx = x - C, dy = y - C; if (Math.hypot(dx, dy) < R0 * .6) return null; let a = Math.atan2(dx, -dy) * 180 / Math.PI; if (a < 0) a += 360; return Math.floor(a / 15) % 24; },
    show: hr => { const a0 = hr * 15 + .6, a1 = hr * 15 + 14.4, r1 = RM + 2, [p0x, p0y] = polar(C, C, R0, a0), [p1x, p1y] = polar(C, C, r1, a0), [p2x, p2y] = polar(C, C, r1, a1), [p3x, p3y] = polar(C, C, R0, a1);
      wedge.setAttribute('d', `M${f1(p0x)},${f1(p0y)}L${f1(p1x)},${f1(p1y)}A${f1(r1)},${f1(r1)} 0 0 1 ${f1(p2x)},${f1(p2y)}L${f1(p3x)},${f1(p3y)}A${f1(R0)},${f1(R0)} 0 0 0 ${f1(p0x)},${f1(p0y)}Z`); wedge.style.opacity = 1;
      cb.textContent = `${hh(hr)}`; ce.textContent = by[hr] ? tr(by[hr]) : 'ни разу';
      ro.set(by[hr] ? `С ${hh(hr)} до ${hh(hr + 1)}: ${tr(by[hr])} за всё время` : `С ${hh(hr)} до ${hh(hr + 1)} вы не приходили`); },
    done: () => { wedge.style.opacity = 0; cb.textContent = b0; ce.textContent = e0; ro.reset(); },
  });
  // дни недели: круг тем больше, чем чаще
  const wh = $('[data-chart="wds"]', root), bw = F.h.byWd, MW = Math.max(1, ...bw), topI = bw.indexOf(MW);
  wh.innerHTML = bw.map((n, i) => { const s = n ? 8 + Math.sqrt(n / MW) * 22 : 4; return `<span class="fm-wd ${i === topI ? 'is-top' : ''}"><i><b style="width:${f1(s)}px;height:${f1(s)}px"></b></i><em>${WD_S[i]}</em></span>`; }).join('');
  const wels = $$('.fm-wd', wh), Po = i => `${WD_PO[i][0].toUpperCase()}${WD_PO[i].slice(1)}`;
  touch(wh, {
    pick: x => Math.max(0, Math.min(6, Math.floor(x / wh.clientWidth * 7))),
    show: i => { wels.forEach((e, j) => e.classList.toggle('is-pick', j === i)); cb.textContent = String(bw[i]); ce.textContent = WD_PO[i]; ro.set(bw[i] ? `${Po(i)}: ${tr(bw[i])} за всё время` : `${Po(i)} вы пока не приходили`); },
    done: () => { wels.forEach(e => e.classList.remove('is-pick')); cb.textContent = b0; ce.textContent = e0; ro.reset(); },
  });
}

/* ───────── 4. месяц против прошлого ───────── */
function monthBlock(F) {
  const mv = monthVs(F.d), pm = (F.d.getMonth() + 11) % 12, diff = mv.diff;
  const trA = n => count(n, 'посещение', 'посещения', 'посещений');
  const say = diff > 0 ? `На ${trA(diff)} больше, чем к этому дню в ${MON_P[pm]}` : diff < 0 ? `На ${trA(-diff)} меньше, чем к этому дню в ${MON_P[pm]}` : `Столько же, сколько к этому дню в ${MON_P[pm]}`;
  const left = mv.dim - mv.day;
  const sub = diff < 0 && left > 0 ? `До конца месяца ещё ${count(left, 'день', 'дня', 'дней')}` : `${tr(mv.cur)} с 1${NB}${MON_G[F.d.getMonth()]}, за весь ${MON_N[pm]} ${mv.prevTotal}`;
  return `<section class="sec fm-month">
    <p class="t-title2">${T(say)}</p>
    <p class="fm-read t-call c-2" data-read="month">${T(sub)}</p>
    <div class="fm-chart" data-chart="month"></div>
    <div class="fm-legend"><span><i class="is-cur"></i>${MON_N[F.d.getMonth()]}</span><span><i></i>${MON_N[pm]}</span></div>
  </section>`;
}
function drawMonth(root, F) {
  const host = $('[data-chart="month"]', root); if (!host) return;
  const mv = monthVs(F.d), rows = mv.rows, L = rows.length, W = host.clientWidth || 350, H = 150, P = 10, yT = 14, yB = H - 22, pm = (F.d.getMonth() + 11) % 12, mo = F.d.getMonth();
  const max = Math.max(mv.prevTotal, mv.cur, 4), X = d => P + (d - 1) / (L - 1) * (W - 2 * P - 18), Y = v => yB - v / max * (yB - yT);
  const prevPts = rows.filter(r => r.prev != null).map(r => [X(r.d), Y(r.prev)]), curPts = rows.filter(r => r.cur != null).map(r => [X(r.d), Y(r.cur)]);
  const sp = pts => pts.reduce((a, p, i) => a + (i ? `L${f1(p[0])},${f1(p[1])}` : `M${f1(p[0])},${f1(p[1])}`), ''); // ступени накопления честнее сглаживать мягко
  const prevD = smooth(prevPts, .12), curD = curPts.length > 1 ? smooth(curPts, .12) : sp(curPts);
  const lastC = curPts[curPts.length - 1], lastP = prevPts[prevPts.length - 1];
  const curArea = curPts.length > 1 ? `${curD}L${f1(lastC[0])},${yB}L${f1(curPts[0][0])},${yB}Z` : '';
  const ticks = [1, 10, 20, L];
  host.innerHTML = svgEl(W, H, `<line x1="${P}" x2="${W - P}" y1="${yB}" y2="${yB}" class="fm-base"/>
    ${curArea ? `<path d="${curArea}" class="fm-area"/>` : ''}
    <path d="${prevD}" class="fm-prev draw"/>
    <text x="${f1(lastP[0] + 6)}" y="${f1(lastP[1] + 4)}" class="fm-ax" text-anchor="start">${mv.prevTotal}</text>
    ${curPts.length > 1 ? `<path d="${curD}" class="fm-line is-strong draw"/>` : ''}
    ${ticks.map(t => `<text x="${f1(X(t))}" y="${H - 4}" class="fm-ax" text-anchor="${t === 1 ? 'start' : 'middle'}">${t}</text>`).join('')}
    <line class="fm-cur" x1="0" x2="0" y1="${yT - 6}" y2="${yB}" style="opacity:0"/>
    <circle class="fm-pdot" r="4.5" style="opacity:0"/><circle class="fm-cdot" r="5" style="opacity:0"/>
    <circle class="fm-now" r="5.5" cx="${f1(lastC[0])}" cy="${f1(lastC[1])}"/>`);
  const cur = $('.fm-cur', host), cd = $('.fm-cdot', host), pd = $('.fm-pdot', host), ro = readout($('[data-read="month"]', root));
  touch(host, {
    pick: x => Math.max(1, Math.min(L, Math.round((x - P) / (W - 2 * P - 18) * (L - 1)) + 1)),
    show: d => { const r = rows[d - 1], x = X(d); cur.setAttribute('x1', x); cur.setAttribute('x2', x); cur.style.opacity = 1;
      if (r.cur != null) { cd.setAttribute('cx', x); cd.setAttribute('cy', Y(r.cur)); cd.style.opacity = 1; } else cd.style.opacity = 0;
      if (r.prev != null) { pd.setAttribute('cx', x); pd.setAttribute('cy', Y(r.prev)); pd.style.opacity = 1; } else pd.style.opacity = 0;
      const a = r.cur != null ? `к ${d}${NB}${MON_G[mo]} ${tr(r.cur)}` : '', b = r.prev != null ? `к ${d}${NB}${MON_G[pm]} ${r.cur != null ? 'было ' + r.prev : tr(r.prev)}` : '';
      ro.set(a && b ? `${a[0].toUpperCase()}${a.slice(1)}, ${b}` : (a || `${b[0].toUpperCase()}${b.slice(1)}`) || `${d}${NB}${MON_G[mo]}`); },
    done: () => { cur.style.opacity = 0; cd.style.opacity = 0; pd.style.opacity = 0; ro.reset(); },
  });
}

/* ───────── 5. год: двенадцать строк-месяцев, день — точка, размер — длительность ───────── */
function yearBlock(F) {
  const y = F.d.getFullYear(), ys = String(y), map = yearDays();
  let n = 0, mins = 0; for (const [k, v] of map) if (k.startsWith(ys)) { n++; mins += v; }
  return `<section class="sec fm-year">
    <p class="fm-big"><b data-count="${n}">${n}</b><span>${plural(n, 'день', 'дня', 'дней')} в зале</span></p>
    <p class="fm-read t-call c-2" data-read="year">${T(`${hrs(Math.round(mins / 60))}. Чем крупнее точка, тем дольше вы были в зале`)}</p>
    <div class="fm-chart" data-chart="year"></div>
  </section>`;
}
function drawYear(root, F) {
  const host = $('[data-chart="year"]', root); if (!host) return;
  const y = F.d.getFullYear(), map = yearDays(), t = F.t, W = host.clientWidth || 350, LX = 32, RX = 22, rowH = 17, H = 12 * rowH + 2, step = (W - LX - RX) / 30;
  const X = d => LX + (d - 1) * step, Yr = m => m * rowH + rowH / 2;
  let g = '';
  for (let m = 0; m < 12; m++) {
    const dim = new Date(y, m + 1, 0).getDate(); let cnt = 0, any = false;
    g += `<text x="0" y="${f1(Yr(m) + 4)}" class="fm-ax" text-anchor="start">${MON_S[m]}</text>`;
    for (let d = 1; d <= dim; d++) {
      const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      if (k > t) break; any = true;
      const v = map.get(k);
      if (k === t) g += `<circle cx="${f1(X(d))}" cy="${f1(Yr(m))}" r="4.6" class="fm-now"/>`;
      else if (v) { cnt++; g += `<circle style="--i:${m}" cx="${f1(X(d))}" cy="${f1(Yr(m))}" r="${f1(Math.max(2.3, Math.min(4.6, 1.2 + v / 26)))}" class="fm-yd"/>`; }
      else g += `<circle cx="${f1(X(d))}" cy="${f1(Yr(m))}" r="1" class="fm-y0"/>`;
    }
    if (map.get(t) && t.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)) cnt++;
    if (any && cnt) g += `<text x="${W}" y="${f1(Yr(m) + 4)}" class="fm-ax" text-anchor="end">${cnt}</text>`;
  }
  host.innerHTML = svgEl(W, H, `${g}<circle class="fm-ring-pick" r="7" style="opacity:0"/>`);
  const pickC = $('.fm-ring-pick', host), ro = readout($('[data-read="year"]', root));
  touch(host, {
    pick: (x, yy) => { const m = Math.max(0, Math.min(11, Math.floor(yy / rowH))), d = Math.round((x - LX) / step) + 1, dim = new Date(y, m + 1, 0).getDate(); if (d < 1 || d > dim) return null; return `${m}:${d}`; },
    show: key => { const [m, d] = key.split(':').map(Number), k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, v = map.get(k);
      pickC.setAttribute('cx', X(d)); pickC.setAttribute('cy', Yr(m)); pickC.style.opacity = 1;
      ro.set(k > t ? `${d}${NB}${MON_G[m]}: впереди` : v ? `${d}${NB}${MON_G[m]}: ${k === t ? 'сегодня, ' : ''}${dur(v)}` : `${d}${NB}${MON_G[m]}: ${k === t ? 'сегодня, пока ' : ''}без зала`); },
    done: () => { pickC.style.opacity = 0; ro.reset(); },
  });
}

/* ───────── 6. обычная тренировка: каждая точкой по длительности ───────── */
function durBlock(F) {
  const h = F.h, lg = h.longest;
  return `<section class="sec fm-dur">
    <p class="t-title2">${T(`Обычно вы занимаетесь ${dur(h.median)}`)}</p>
    <p class="fm-read t-call c-2" data-read="dur">${T(lg ? `Самая длинная ${dur(lg.min)}, ${dayM(lg.t)}` : '')}</p>
    <div class="fm-chart" data-chart="dur"></div>
  </section>`;
}
function drawDur(root, F) {
  const host = $('[data-chart="dur"]', root); if (!host) return;
  const vs = F.vs.filter(v => v.min > 0).map(v => ({ t: v.t, min: v.min })).sort((a, b) => a.min - b.min); if (!vs.length) return;
  const W = host.clientWidth || 350, P = 8, r = 3.1, D = 2 * r + 1.1;
  const lo = Math.floor((vs[0].min - 4) / 15) * 15, hi = Math.ceil((vs[vs.length - 1].min + 4) / 15) * 15, X = m => P + (m - lo) / (hi - lo) * (W - 2 * P);
  const placed = [];
  for (const v of vs) { const x = X(v.min); let y = 0; for (let k = 0; k < 30; k++) { const off = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * D * .87; if (!placed.some(q => Math.hypot(q.x - x, q.y - off) < D)) { y = off; break; } y = off; } placed.push({ ...v, x, y }); }
  const ext = Math.max(10, ...placed.map(p => Math.abs(p.y))) + r, yc = 22 + ext, H = yc + ext + 26;
  const med = F.h.median, lg = F.h.longest, wk0 = iso(mondayOf(F.d)), lastV = [...vs].sort((a, b) => b.t.localeCompare(a.t))[0];
  const ticks = []; for (let m = lo; m <= hi; m += 15) ticks.push(m);
  host.innerHTML = svgEl(W, H, `<line x1="${P}" x2="${W - P}" y1="${f1(yc + ext + 6)}" y2="${f1(yc + ext + 6)}" class="fm-base"/>
    ${ticks.map((m, i) => `<text x="${f1(X(m))}" y="${f1(H - 4)}" class="fm-ax" text-anchor="${i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}">${i === ticks.length - 1 ? `${m}${NB}мин` : m}</text>`).join('')}
    <line x1="${f1(X(med))}" x2="${f1(X(med))}" y1="14" y2="${f1(yc + ext + 6)}" class="fm-med"/>
    <text x="${f1(X(med))}" y="9" class="fm-ax is-strong" text-anchor="middle">обычно</text>
    ${placed.map(p => `<circle cx="${f1(p.x)}" cy="${f1(yc + p.y)}" r="${r}" class="fm-dd ${p === placed.find(q => q.t === lg?.t) ? 'is-long' : ''} ${lastV && p.t === lastV.t && iso(p.t) >= wk0 ? 'fm-now' : ''}"/>`).join('')}
    <circle class="fm-ring-pick" r="7" style="opacity:0"/>`);
  const pickC = $('.fm-ring-pick', host), ro = readout($('[data-read="dur"]', root));
  touch(host, {
    pick: x => { let bi = 0, bd = 1e9; placed.forEach((p, i) => { const d = Math.abs(p.x - x); if (d < bd) { bd = d; bi = i; } }); return bi; },
    show: i => { const p = placed[i]; pickC.setAttribute('cx', p.x); pickC.setAttribute('cy', yc + p.y); pickC.style.opacity = 1; ro.set(`${dayM(p.t)}: ${dur(p.min)}`); },
    done: () => { pickC.style.opacity = 0; ro.reset(); },
  });
}

/* ───────── 7. рубежи: цифра, дата, тонкое кольцо до следующего ───────── */
function marks(F) {
  const n = F.total, hours = F.h.hours, out = [];
  const nth = k => [...F.days.keys()][k - 1] || null;
  let cum = 0; const hourDate = {}; for (const v of F.vs) { const before = cum; cum += v.min || 0; for (const k of [50, 100, 250]) if (before < k * 60 && cum >= k * 60) hourDate[k] = iso(v.t); }
  for (const k of [10, 25, 50, 100, 150, 200, 300]) out.push({ kind: 'v', k, title: `${k}-е посещение`, done: n >= k, date: n >= k ? nth(k) : null, have: n, left: k - n, unit: x => `ещё ${tr(x)}` });
  for (const k of [4, 12, 26, 52]) out.push({ kind: 'w', k, title: `${wk(k)} подряд`, done: F.best >= k, date: F.weekHit[k] || null, have: F.streak, left: k - F.streak, unit: x => `ещё ${wk(x)}` });
  for (const k of [50, 100, 250]) out.push({ kind: 'h', k, title: `${hrs(k)} в зале`, done: hours >= k, date: hourDate[k] || null, have: hours, left: k - hours, unit: x => `ещё ${hrs(x)}` });
  const next = ['v', 'w', 'h'].map(kd => out.find(x => x.kind === kd && !x.done)).filter(Boolean).sort((a, b) => a.left / a.k - b.left / b.k);
  const done = out.filter(x => x.done).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return { next, done };
}
function marksBlock(F) {
  const { next, done } = marks(F);
  const ringS = (pct, k) => { const S = 46, sw = 3, r = (S - sw) / 2, C = S / 2; return `<span class="fm-mk-r">${svgEl(S, S, `<circle cx="${C}" cy="${C}" r="${r}" class="fm-mk-bg"/>${pct >= .999 ? `<circle cx="${C}" cy="${C}" r="${r}" class="fm-mk-fg"/>` : pct > 0 ? `<path d="${arcP(C, r, 0, Math.max(4, pct * 360))}" class="fm-mk-fg draw"/>` : ''}`)}<b>${k}</b></span>`; };
  const rowN = x => `<div class="fm-mk is-next">${ringS(Math.max(0, x.have) / x.k, x.k)}<span class="fm-mk-t"><b>${T(x.title)}</b><span>${T(x.unit(x.left))}</span></span></div>`;
  const rowD = x => `<div class="fm-mk">${ringS(1, x.k)}<span class="fm-mk-t"><b>${T(x.title)}</b><span>${x.date ? T(fmt.dayY(x.date)) : 'взят'}</span></span></div>`;
  return `<section class="sec fm-marks">
    <div class="fm-mk-list">${next.slice(0, 2).map(rowN).join('')}${done.map(rowD).join('')}</div>
  </section>`;
}
/* ───────── 8. цена тренировки ───────── */
function costBlock(F) {
  const c = costPerVisit(); if (!c || !F.m) return '';
  return `<section class="sec fm-cost">
    <p class="t-title2">${T(`${rub(c.each)} за посещение`)}</p>
    <p class="fm-read t-call c-2" data-read="cost">${T(`Абонемент за ${rub(F.m.price)}, поделённый на ${tr(c.n)} с ${dayM(F.m.start)}`)}</p>
    ${c.n >= 3 ? `<div class="fm-chart" data-chart="cost"></div>` : ''}
  </section>`;
}
function drawCost(root, F) {
  const host = $('[data-chart="cost"]', root); if (!host) return;
  const c = costPerVisit(), price = F.m.price, N = c.n, W = host.clientWidth || 350, H = 76, P = 8, n0 = 2;
  const X = n => P + (n - n0) / Math.max(1, N - n0) * (W - 2 * P - 6), top = price / n0, Y = v => 8 + (1 - v / top) * (H - 24);
  const pts = []; for (let n = n0; n <= N; n++) pts.push([X(n), Y(price / n)]);
  host.innerHTML = svgEl(W, H, `<line x1="${P}" x2="${W - P}" y1="${H - 16}" y2="${H - 16}" class="fm-base"/>
    <path d="${smooth(pts, .12)}" class="fm-line draw"/>
    <text x="${f1(X(n0) + 8)}" y="${f1(Y(top) + 4)}" class="fm-ax" text-anchor="start">${rub(Math.round(top))} на ${n0}-й</text>
    <text x="${f1(X(N) - 10)}" y="${f1(Y(price / N) - 10)}" class="fm-ax is-strong" text-anchor="end">${rub(c.each)} сейчас</text>
    <text x="${P}" y="${H - 2}" class="fm-ax" text-anchor="start">${n0}-я</text><text x="${W - P}" y="${H - 2}" class="fm-ax" text-anchor="end">${N}-е посещение</text>
    <circle class="fm-cdot" r="4.5" style="opacity:0"/>
    <circle class="fm-now" r="5.5" cx="${f1(X(N))}" cy="${f1(Y(price / N))}"/>`);
  const cd = $('.fm-cdot', host), ro = readout($('[data-read="cost"]', root));
  touch(host, {
    pick: x => Math.max(n0, Math.min(N, Math.round((x - P) / (W - 2 * P - 6) * (N - n0)) + n0)),
    show: n => { cd.setAttribute('cx', X(n)); cd.setAttribute('cy', Y(price / n)); cd.style.opacity = 1; ro.set(`На ${n}-м посещении: ${rub(Math.round(price / n))} за каждую`); },
    done: () => { cd.style.opacity = 0; ro.reset(); },
  });
}

/* ───────── 9. итог месяца ───────── */
function monthFacts(F, y, mo) {
  const key = `${y}-${String(mo + 1).padStart(2, '0')}`, vs = F.vs.filter(v => iso(v.t).startsWith(key));
  const days = new Set(vs.map(v => iso(v.t))), mins = vs.reduce((a, v) => a + (v.min || 0), 0);
  // недели подряд к концу месяца (или к сегодняшнему дню)
  const end = [`${key}-${String(new Date(y, mo + 1, 0).getDate()).padStart(2, '0')}`, F.t].sort()[0];
  let streak = 0, i = F.weeks.findIndex(w => w.from <= end && w.to >= end);
  for (; i >= 0; i--) { const w = F.weeks[i]; if (w.n > 0) streak++; else if (w.paused || w.to >= end) continue; else break; }
  const grid = {}, byH = new Array(24).fill(0); let top = null, ev = 0, mo2 = 0;
  for (const v of vs) { const d = new Date(v.t), k = `${wdOf(d)}:${d.getHours()}`; grid[k] = (grid[k] || 0) + 1; byH[d.getHours()]++; if (!top || grid[k] > top.n) top = { wd: wdOf(d), h: d.getHours(), n: grid[k] }; if (d.getHours() >= 17) ev++; if (d.getHours() < 12) mo2++; }
  const persona = !vs.length ? '' : ev / vs.length > .55 ? 'Вечерний человек' : mo2 / vs.length > .5 ? 'Утренний человек' : 'Ходите в разное время';
  return { y, mo, key, n: days.size, hours: Math.round(mins / 60), streak, phrase: persona && top ? `${persona}. Чаще всего ${WD_N[top.wd - 1]}, ${hh(top.h)}` : persona, dim: new Date(y, mo + 1, 0).getDate(), days };
}
function monthChoices(F) {
  const d = F.d, cur = { y: d.getFullYear(), mo: d.getMonth() }, pv = d.getMonth() ? { y: d.getFullYear(), mo: d.getMonth() - 1 } : { y: d.getFullYear() - 1, mo: 11 };
  return [pv, cur].map(x => monthFacts(F, x.y, x.mo)).filter(x => x.n > 0);
}
const ctoken = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
/** Карточка 9:16 в canvas: три цифры месяца, фраза-портрет, точки дней, логотип внизу */
async function drawCard(cv, M, showClub) {
  const Wc = 1080, Hc = 1920; cv.width = Wc; cv.height = Hc;
  try { await Promise.all(['600 200px Onest', '500 50px Onest'].map(f => document.fonts.load(f, 'Тренировок 0123456789 Atletica'))); } catch { }
  const x = cv.getContext('2d'), Y = ctoken('--y'), bg = Y, t1 = '#141310', t2 = 'rgba(20,19,16,.68)', t3 = 'rgba(20,19,16,.3)', women = true;   // итог месяца — жёлтая карточка, как клубная карта
  x.fillStyle = bg; x.fillRect(0, 0, Wc, Hc);
  const L = 96;
  x.textBaseline = 'alphabetic'; x.fillStyle = t2; x.font = '540 50px Onest'; x.letterSpacing = '0px';
  x.fillText(`${MON_N[M.mo][0].toUpperCase()}${MON_N[M.mo].slice(1)} ${M.y}`, L, 300);
  const rows = [[M.n, plural(M.n, 'посещение', 'посещения', 'посещений')], [M.hours, plural(M.hours, 'час в зале', 'часа в зале', 'часов в зале')], [M.streak, `${plural(M.streak, 'неделя', 'недели', 'недель')} подряд`]];
  rows.forEach(([v, lab], i) => {
    const yb = 570 + i * 295;
    x.fillStyle = t1; x.font = '600 250px Onest'; x.letterSpacing = '-12px'; x.fillText(String(v), L - 10, yb);
    const w = x.measureText(String(v)).width; x.letterSpacing = '0px';
    x.fillStyle = t2; x.font = '540 56px Onest'; x.fillText(lab, L + w + 30, yb);
  });
  // дни месяца точками: пройденные — крупные
  const dy = 1270, gap = (Wc - 2 * L) / (M.dim - 1);
  for (let d = 1; d <= M.dim; d++) { const k = `${M.key}-${String(d).padStart(2, '0')}`, on = M.days.has(k); x.beginPath(); x.arc(L + (d - 1) * gap, dy, on ? 11 : 4, 0, Math.PI * 2); x.fillStyle = on ? t1 : t3; x.fill(); }
  x.fillStyle = t1; x.font = '560 56px Onest'; x.letterSpacing = '-1px';
  const words = (M.phrase || '').split(' '); let line = '', ly = 1395;
  for (const w of words) { const test = line ? line + ' ' + w : w; if (x.measureText(test).width > Wc - 2 * L && line) { x.fillText(line, L, ly); line = w; ly += 70; } else line = test; }
  if (line) x.fillText(line, L, ly);
  // логотип из брендбука: только масштаб, без поворота
  const svg = logo('full'), vb = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number), lw = 200, sc = lw / vb[2], lh = vb[3] * sc, lx = L, ly2 = Hc - 230 - lh;
  x.save(); x.translate(lx, ly2); x.scale(sc, sc); x.fillStyle = t1; for (const m of svg.matchAll(/ d="([^"]+)"/g)) x.fill(new Path2D(m[1])); x.restore();
  if (showClub) { const c = club(membership()?.clubId || 'beybulatova'); x.fillStyle = t2; x.font = '520 44px Onest'; x.letterSpacing = '0px'; x.textAlign = 'right'; x.fillText(c.short, Wc - L, Hc - 230); x.textAlign = 'left'; }
  // жёлтая точка — «этот месяц»: только у итога текущего месяца
  const d0 = now(); if (M.y === d0.getFullYear() && M.mo === d0.getMonth()) { x.beginPath(); x.arc(Wc - L - 16, 282, 16, 0, Math.PI * 2); x.fillStyle = Y; x.fill(); if (women) { x.lineWidth = 3; x.strokeStyle = '#141310'; x.stroke(); } }
}
async function cardBlob(M, showClub) { const cv = document.createElement('canvas'); await drawCard(cv, M, showClub); return new Promise(r => cv.toBlob(b => r(b), 'image/png')); }
/** Для проверки: PNG итога месяца как data URL (используется снимками) */
export async function monthCardPNG(key, showClub = false) { const F = facts(), list = monthChoices(F), M = list.find(x => x.key === key) || list[0]; if (!M) return null; const cv = document.createElement('canvas'); await drawCard(cv, M, showClub); return cv.toDataURL('image/png'); }

function openMonth(arg) {
  const F = facts(), list = monthChoices(F);
  if (!list.length) { toast('Итог месяца появится после первого посещения'); return; }
  let M = list.find(x => x.key === arg) || (F.d.getDate() >= 25 ? list[list.length - 1] : list[0]);
  let showClub = !!store.get().flags.formShowClub;
  openSheet({
    detents: ['auto'], className: 'fm-msheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2" data-mt></h2>${list.length > 1 ? '<div class="fm-mseg" data-seg></div>' : ''}</div>
        <div class="sheet-body"><div class="fm-card-wrap"><canvas class="fm-card" aria-label="Итог месяца"></canvas></div>
          <div class="group fm-mopt"><div class="row"><span class="row-main"><span class="row-t">Показать клуб</span></span><button class="sw" role="switch" aria-checked="${showClub}" data-act="club" aria-label="Показать клуб"></button></div></div></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="share">${icon('share')}Поделиться</button></div>`;
      const cv = $('.fm-card', ctx.el), title = $('[data-mt]', ctx.el);
      const paint = async () => { title.textContent = `Итог: ${MON_N[M.mo]}${M.y !== F.d.getFullYear() ? ' ' + M.y : ''}`; await drawCard(cv, M, showClub); };
      paint();
      const seg = $('[data-seg]', ctx.el); if (seg) segmented(seg, list.map(x => ({ id: x.key, label: `${MON_N[x.mo]}${x.key === `${F.d.getFullYear()}-${String(F.d.getMonth() + 1).padStart(2, '0')}` ? ', пока' : ''}` })), M.key, k => { M = list.find(x => x.key === k); paint(); });
      ctx.el.addEventListener('click', async e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'club') { showClub = !showClub; b.setAttribute('aria-checked', showClub); haptic('select'); backend.flag('formShowClub', showClub); paint(); }
        if (b.dataset.act === 'share') {
          b.classList.add('is-busy');
          const blob = await new Promise(r => cv.toBlob(r, 'image/png')), name = `atletica-${M.key}.png`, file = new File([blob], name, { type: 'image/png' });
          b.classList.remove('is-busy');
          if (navigator.canShare?.({ files: [file] })) { const ok = await share({ files: [file], title: `Итог: ${MON_N[M.mo]}` }); if (ok === true) haptic('success'); return; }
          const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
          haptic('success'); toast('Картинка сохранена', { icon: icon('check') });
        }
      });
    },
  });
}

/* ───────── лист цели недели ───────── */
function openGoal() {
  const F = facts(); let g = F.goal;
  const last8 = F.weeks.slice(-9, -1).filter(w => !w.pre);
  const why = n => {
    const hit = last8.filter(w => w.n >= n).length;
    const b = last8.length >= 4 ? (hit === 0 ? `За последние ${count(last8.length, 'неделю', 'недели', 'недель')} такой недели у вас не было` : `Так часто вы приходили в ${hit} из ${count(last8.length, 'последней недели', 'последних недель', 'последних недель')}`) : 'Цель можно поменять в любой момент';
    return b;
  };
  openSheet({
    detents: ['auto'],
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Цель недели</h2></div>
        <div class="sheet-body"><div class="fm-gpick" role="radiogroup">${[1, 2, 3, 4, 5, 6].map(n => `<button class="fm-gn ${n === g ? 'is-on' : ''}" role="radio" aria-checked="${n === g}" data-n="${n}">${n}</button>`).join('')}</div>
          <p class="t-call c-2 fm-gwhy" data-b></p></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="save">Сохранить</button></div>`;
      const B = $('[data-b]', ctx.el), btns = $$('.fm-gn', ctx.el);
      const upd = () => { B.textContent = typo(why(g)); btns.forEach(x => { const on = +x.dataset.n === g; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); }); };
      upd();
      ctx.el.addEventListener('click', async e => {
        const n = e.target.closest('[data-n]'); if (n) { if (+n.dataset.n !== g) { g = +n.dataset.n; haptic('select'); upd(); } return; }
        if (e.target.closest('[data-act="save"]')) { await backend.setGoal(g); haptic('success'); ctx.close(g); toast(`Сохранили: ${tr(g)} в неделю`, { icon: icon('check') }); }
      });
    },
  });
}
route('goal', () => openGoal());
route('month', arg => openMonth(arg));

/* ───────── мало данных: честный экран ───────── */
const emptyBlock = F => `<section class="sec fm-lead"><h1 class="t-title">${F.total ? T(tr(F.total)) : 'Ваша история в зале'}<span> ${T(F.total ? 'Графики появятся после шестого' : 'начнётся с первого посещения')}</span></h1></section>`;
const emptyAct = F => `<div class="sec fm-act">${F.m ? `<button class="btn btn-y" data-act="pass">${icon('qr')}Открыть пропуск</button>` : `<button class="btn btn-y" data-act="buy">Выбрать абонемент</button>`}</div>`;

/* ───────── экран ─────────
   Раздел «Прогресс»: одно крупное число и один график (недели подряд), всё остальное — строки «название, значение».
   Касание по строке открывает лист с её графиком; графики внутри листов прежние и отвечают на палец.
   «Форма» давно не вкладка: экран form остался для старых ссылок и показывает то же самое. */
let played = false;
const BLOCKS = {
  month: { t: 'Месяц к месяцу', html: monthBlock, draw: drawMonth }, year: { t: 'Год', html: yearBlock, draw: drawYear }, dur: { t: 'Обычное посещение', html: durBlock, draw: drawDur },
  hours: { t: 'Ваши часы', html: hoursBlock, draw: drawHours }, marks: { t: 'Рубежи', html: marksBlock }, cost: { t: 'Цена посещения', html: costBlock, draw: drawCost },
};
function openBlock(id) {
  const b = BLOCKS[id]; if (!b) return; const F = facts();
  openSheet({ detents: ['auto'], className: 'fm-sheet', render(c) {
    c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">${b.t}</h3></div><div class="sheet-body fm">${b.html(F)}</div>`;
    b.draw?.(c.el, F); drawIn(c.el, { ms: 800, stagger: 60 });
  } });
}
const line = (act, title, value, id = '') => `<button class="row" data-act="${act}" ${id ? `data-id="${id}"` : ''}><span class="row-main"><span class="row-t">${title}</span></span><span class="row-v">${T(value)}</span>${icon('right', 'row-ch')}</button>`;
function progressParts(F, extra) {
  const parts = [];
  if (F.total && F.weeks.filter(w => !w.pre).length >= 3) parts.push(weeksBlock(F)); else parts.push(emptyBlock(F));
  if (!F.total) parts.push(emptyAct(F));
  const visitsRow = F.total ? `<button class="row" data-act="visits"><span class="row-main"><span class="row-t">Мои посещения</span></span>${icon('right', 'row-ch')}</button>` : line('goal', 'Цель недели', goalText(F.goal));
  parts.push(`<section class="sec"><div class="group">${line('history', 'История тренировок', String((trainState().log || []).length || ''))}${extra}${bodyRow()}${achieveRow()}${visitsRow}</div></section>`);
  return parts;
}
const inYear = F => { const y = String(F.d.getFullYear()); let n = 0; for (const k of yearDays().keys()) if (k.startsWith(y)) n++; return n; };
/** Лист «Мои посещения»: месяц, год, часы, рубежи, цена посещения, цель недели и картинка с итогом месяца */
function openVisits() {
  const F = facts(), rich = F.total >= 6, c = F.m ? costPerVisit() : null, list = monthChoices(F), M = list.length ? (F.d.getDate() >= 25 ? list[list.length - 1] : list[0]) : null, mon = MON_N[F.d.getMonth()];
  const rows = [
    rich && line('block', mon[0].toUpperCase() + mon.slice(1), tr(monthVs(F.d).cur), 'month'), rich && line('block', String(F.d.getFullYear()), count(inYear(F), 'день', 'дня', 'дней'), 'year'),
    rich && line('block', 'Обычное посещение', dur(F.h.median), 'dur'), rich && F.h.top && line('block', 'Ваши часы', hh(F.h.top.h), 'hours'),
    line('block', 'Рубежи', String(marks(F).done.length || ''), 'marks'), c && line('block', 'Цена посещения', rub(c.each), 'cost'),
    line('goal', 'Цель недели', goalText(F.goal)),
  ].filter(Boolean);
  openSheet({ detents: ['auto'], className: 'fm-sheet', render(s) {
    s.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Мои посещения</h3></div><div class="sheet-body"><div class="group">${rows.join('')}</div>${M ? `<button class="btn btn-line fm-shr" data-act="month" data-key="${M.key}">${icon('share')}Итог: ${MON_N[M.mo]}</button>` : ''}</div>`;
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) progressActs[b.dataset.act]?.(b); });      // график открывается поверх, «назад» возвращает сюда
  } });
}

/** Раздел «Прогресс» внутри «Тренировок». extra — строки раздела тренировок (рекорды) */
export function mountProgress(host, { extra = '' } = {}) {
  const F = facts(), anim = !played;
  host.innerHTML = `<div class="fm">${progressParts(F, extra).join('')}</div>`;
  played = true;
  const go_ = () => {
    if (!host.isConnected) return;
    drawWeeks(host, F);
    if (anim) { host.classList.add('fm-anim'); setTimeout(() => host.classList.remove('fm-anim'), 1800); $$('[data-count]', host).forEach(n => { const v = +n.dataset.count; if (v > 1) countUp(n, v, { from: 0, ms: 900 }); }); }
  };
  if (host.isConnected && host.clientWidth) go_(); else requestAnimationFrame(go_);
}
/** Действия «Прогресса» для экрана, который его показывает */
export const progressActs = { achieve: () => go('achieve'), body: () => go('body'), goal: () => go('goal'), month: b => go(b.dataset.key ? 'month:' + b.dataset.key : 'month'), pass: () => go('pass'), buy: () => go('buy'), block: b => openBlock(b.dataset.id), visits: () => openVisits(), history: () => go('trainlog') };

function render(ctx) {
  const sc = $('.scroll', ctx.el), keep = sc ? sc.scrollTop : 0;
  ctx.el.innerHTML = page({ title: 'Прогресс', body: '<div data-progress></div>' });
  mountProgress($('[data-progress]', ctx.el)); $('.scroll', ctx.el).scrollTop = keep;
}

screen('form', ctx => {
  let shown = true, dirty = false, rt = 0;
  const paint = () => render(ctx);
  paint();
  const off = store.sub(() => { if (shown && !$('.is-scrub', ctx.el)) paint(); else dirty = true; });
  const onR = () => { clearTimeout(rt); rt = setTimeout(() => { if (shown) paint(); else dirty = true; }, 120); };
  addEventListener('resize', onR);
  ctx.acts({ ...progressActs });
  return { show() { shown = true; if (dirty) { dirty = false; paint(); } }, hide() { shown = false; }, destroy() { off(); removeEventListener('resize', onR); } };
});
