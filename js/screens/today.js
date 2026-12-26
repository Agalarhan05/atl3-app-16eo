// «Сегодня»: одна фраза о главном, клубная карта — предмет-герой, две плитки дня (питание и тренировка), четыре действия,
// лица тренеров или ближайшая запись, мой клуб одним предметом, неделя, жизнь клуба. Подробности — по касанию.
// Фразу вверху говорит клуб: касание по ней открывает разговор с онлайн-помощником.
import { screen, nav } from '../core/nav.js';
import { $, esc, count, plural, fmt, iso, typo, rub } from '../core/dom.js';
import { icon, logo, clubCard, countUp, photo, drawIn } from '../core/ui.js';
import { dayArea, hourText } from '../core/charts.js';
import { haptic } from '../core/platform.js';
import { store, me, side, myClub, membership, hallStatus, statusLine, loadToday, loadWord, rhythm, todayFocus, now, untilWord, nextBooking, unread, clubHero, trainersFor, news, access, singleFor, hasClasses, classesOn, club } from '../data/model.js';
import { go } from './routes.js';
import { craft } from './book.js';
import { outageLine, pushLine, enablePush } from './status.js';
import { reviewLine, openReview } from './review.js';
import { accountLine } from './account.js';
import { has } from '../data/features.js';
import { foodSummary, foodSub } from '../data/food.js';

const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const T = s => esc(typo(s));

/** Фраза дня: одна крупная строка и не больше одной тихой. Срок и остаток говорит карта, поэтому здесь их нет */
function phrase(f, m, c, st) {
  const till = st.open ? `Зал открыт ${untilWord(st.closeAt)}` : statusLine(c.id);
  switch (f.kind) {
    case 'guest': case 'single': return [till, ''];
    case 'expired': return ['Абонемент закончился', 'Продлите, и пропуск заработает снова'];
    case 'frozen': return ['Абонемент на паузе', `По ${fmt.day(m.frozenLast)}, срок стоит на месте`];
    case 'soon': return ['Пора продлить', 'Новый срок начнётся после текущего'];
    case 'freeze-soon': return ['Завтра начнётся пауза', 'Сегодня пропуск работает'];
    case 'inclub': return [f.title, 'Хорошей тренировки'];
    case 'closed': return [f.title, st.shared && !st.mineToday ? f.sub : ''];
    case 'booking': return [f.title, f.sub];
    default: return [f.title, has('crowd') ? f.sub : ''];
  }
}

/* ───────── карта — предмет-герой: слово и рельефный знак, как на напечатанной карте клуба ───────── */
function cardOf(m) {
  const u = me(), single = store.get().single;
  if (!m && single && single.date === iso(now())) return clubCard({ kind: 'yellow', name: u.name, line: 'Разовое посещение', note: 'сегодня', act: 'pass' });
  if (!m) return clubCard({ kind: 'ghost', name: 'Карты пока нет', act: 'buy' });
  const note = m.state === 'planned' ? `с ${fmt.dayY(m.start)}` : `до ${fmt.dayY(m.end)}`, long = String(u.name).split(/\s+/).some(w => w.length > 11);
  return `<div class="ccard ccard-black hc is-${m.state}" data-act="pass" role="button" aria-label="${esc(`Клубная карта, ${note}. Открыть пропуск`)}">
    <i class="hc-sign" aria-hidden="true">${logo('sign')}</i>
    <div class="ccard-top">${logo('word')}<span class="ccard-note">${esc(note)}</span></div>
    <div class="ccard-bot"><div class="ccard-who"><b${long ? ' class="is-long"' : ''}>${esc(u.name)}</b></div>
      ${m.state === 'expired' ? '' : `<div class="ccard-num"><b>${m.left}</b><span>${plural(m.left, 'день', 'дня', 'дней')}</span></div>`}</div>
  </div>`;
}

/** Четыре действия по абонементу: подпись под значком, остаток — маленьким числом на значке; подробности в листах */
function pockets(m) {
  const p = (act, ic, label, n = null) => `<button class="act ${n === 0 ? 'is-off' : ''}" data-act="${act}"><i>${icon(ic)}${n ? `<em>${n}</em>` : ''}</i><span>${label}</span></button>`;
  return `<div class="sec home-acts"><div class="acts">
    ${m.state === 'frozen' ? p('unfreeze', 'play', 'Вернуться') : p('freeze', 'snow', 'Пауза', m.freezeLeft)}
    ${p('guest', 'user-plus', 'Гость', m.guestLeft)}
    ${has('cocktail') ? p('cocktail', 'glass', 'Коктейль', m.cocktailsLeft) : ''}
    ${m.state === 'soon' ? p('payments', 'receipt', 'Платежи') : p('renew', 'refresh', 'Продлить')}
  </div></div>`;
}

/* ───────── «Мой день»: питание и тренировка. Кольцо, одно крупное число или название, одна подпись, круглая кнопка ───────── */
let trainMod = null, onTrainMod = null;
import('../data/exercises.js').then(m => { trainMod = m; onTrainMod && onTrainMod(); }).catch(() => { });
const ring = (pct, inner, cls = '') => { const R = 20.5, C = 2 * Math.PI * R; return `<span class="qring ${cls}"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="${R}" class="qring-t"/>${pct > 0 ? `<circle cx="24" cy="24" r="${R}" class="qring-p" stroke-dasharray="${C.toFixed(1)}" style="--off:${(C * (1 - Math.min(1, pct))).toFixed(1)};--len:${C.toFixed(1)}" transform="rotate(-90 24 24)"/>` : ''}</svg><span>${inner}</span></span>`; };
const tile = ({ act, cls = '', g, btn = '', v, num = false, sub }) => `<div class="dayt tap ${cls}" data-act="${act}" role="button" tabindex="0"><span class="dayt-top">${g}${btn}</span><b class="${num ? 'is-num' : String(v).length > 10 ? 'is-long' : ''}">${T(v)}</b><em>${T(sub)}</em></div>`;
const tileBtn = (act, ic, label, id = '') => `<button class="dayt-go" data-act="${act}" ${id ? `data-id="${esc(id)}"` : ''} aria-label="${esc(label)}">${icon(ic)}</button>`;
function dayFood() {
  let f = null; try { f = foodSummary(); } catch { }
  if (!f) return '';
  const btn = tileBtn('scan', 'camera', 'Сфотографировать еду');
  if (!f.setup) return tile({ act: 'food', g: ring(0, icon('food')), btn, v: 'Питание', sub: 'Калории по фото' });
  const over = f.left < 0;
  return tile({ act: 'food', cls: 'is-food', g: ring(f.target ? f.eaten / f.target : 0, icon('food'), over ? 'is-over' : ''), btn, v: Math.abs(f.left).toLocaleString('ru-RU'), num: true, sub: over ? 'ккал сверх нормы' : 'ккал осталось' });
}
function dayTrain() {
  const none = () => tile({ act: 'train', g: ring(0, icon('barbell')), btn: tileBtn('train', 'right', 'Открыть тренировки'), v: 'Тренировка', sub: 'Выбрать план' });
  if (!trainMod) return none();
  try {
    const s = trainMod.trainState(), lp = s.live && trainMod.program(s.live.pid);
    if (s.live && (lp || s.live.name)) return tile({ act: 'train', cls: 'is-live', g: ring(.5, icon('barbell')), btn: tileBtn('wresume', 'play-fill', 'Продолжить тренировку'), v: s.live.name || 'Тренировка', sub: 'идёт сейчас' });
    const pid = s.cur || Object.keys(s.progs || {}).sort((a, b) => (s.progs[b].last || '').localeCompare(s.progs[a].last || ''))[0], p = pid && trainMod.program(pid);
    if (!p) return none();
    const st = s.progs[pid] || {}, all = trainMod.totalOf(p), done = trainMod.passed ? trainMod.passed(p) : (st.done || 0), i = Math.min(p.days.length - 1, st.next ?? (st.done || 0) % p.days.length) || 0, d = p.days[i];
    return tile({ act: 'train', g: ring(all ? done / all : 0, icon('barbell')), btn: tileBtn('wstart', 'play-fill', 'Начать тренировку', `${p.id}.${i}`), v: d?.name || p.name, sub: done ? `${done} из ${all} пройдено` : 'первая тренировка' });
  } catch { return none(); }
}
function dayBlock() { const f = has('food') ? dayFood() : '', t = has('train') ? dayTrain() : ''; return f || t ? `<section class="sec dayt-sec ${f && t ? '' : 'is-one'}">${f}${t}</section>` : ''; }

/* ───────── ближайшее дело или тренеры лицами ───────── */
const deed = (h, more, act, time, date, title, sub) => `<section class="sec"><div class="sec-h"><h2 class="t-head">${h}</h2><button class="more" data-act="${act}">${more}</button></div>
  <button class="nextb tap" data-act="${act}"><span class="nextb-d"><b>${esc(time)}</b><span>${esc(date)}</span></span><span class="nextb-t"><b>${T(title)}</b>${sub ? `<span>${T(sub)}</span>` : ''}</span></button></section>`;
function nextBlock(m, f) {
  const nb = has('booking') ? nextBooking() : null, sd = side(), c = myClub();
  if (nb && f.kind !== 'booking') return deed('Вы записаны', 'Все', 'bookings', nb.time, fmt.rel(nb.date), nb.title, nb.wait ? `Вы ${nb.wait}-й в очереди` : [nb.trainer, nb.clubId !== c.id ? club(nb.clubId).short : ''].filter(Boolean).join(', '));
  if (sd === 'women' && f.kind !== 'booking' && hasClasses('women') && has('timetable')) {
    let c1 = null; for (let i = 0; i < 3 && !c1; i++) c1 = classesOn(new Date(now().getTime() + i * 864e5), { sd }).find(x => !x.past && x.left > 0);
    if (c1) return deed('Ближайшее занятие', 'Расписание', has('booking') ? 'book' : 'timetable', c1.time, fmt.rel(c1.date), c1.title, c1.clubId !== c.id ? club(c1.clubId).short : c1.trainer);
  }
  const ts = has('booking') ? trainersFor(m ? m.clubId : c.id, sd).filter(t => t.photo).slice(0, 5) : [];
  if (!ts.length) return '';
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">Тренеры</h2><button class="more" data-act="trainers">Все</button></div>
    <div class="faces2" data-scroll>${ts.map(t => `<button class="tap" data-act="trainer" data-id="${t.id}"><span class="f-ph">${photo(t.photo, t.name)}</span><b>${esc(t.name)}</b><span>${T(craft(t))}</span></button>`).join('')}</div></section>`;
}

/* ───────── мой клуб: фото, название, до скольки открыт; загрузка — тихой линией. Гостю клуб показываем крупно: карты у него ещё нет ───────── */
function hallBlock(c, st, ld, said, big) {
  const sub = said.includes(st.open ? untilWord(st.closeAt) : statusLine(c.id)) ? c.address : st.open ? `открыт ${untilWord(st.closeAt)}` : statusLine(c.id).toLowerCase();
  if (big) return `<div class="sec home-hall"><button class="hallb tap" data-act="hub">${photo(clubHero(c.id), '', '', false)}<span><b>${esc(c.short)}</b><em>${T(sub)}</em></span></button></div>`;
  return `<section class="sec"><div class="hallc"><button class="hallc-m tap" data-act="hub"><span class="hallc-ph">${photo(clubHero(c.id), '', '', false)}</span><span class="hallc-t"><b>${esc(c.short)}</b><span data-tip>${T(sub)}</span></span>${icon('right', 'row-ch')}</button>
    ${ld.curve.length && has('crowd') ? '<div class="hallc-area" data-area aria-label="Загрузка зала по часам"></div>' : ''}</div></section>`;
}

function weekBlock(r) {
  if (!has('form')) return '';
  const say = r.count >= r.goal ? 'Цель недели взята' : r.count ? `${r.count} из ${r.goal} на этой неделе` : 'Неделя впереди';
  return `<section class="sec"><button class="weekb tap" data-act="form"><span class="sec-h"><b class="t-head">${T(say)}</b>${r.streak > 1 ? `<span class="weekb-s">${T(`${count(r.streak, 'неделя', 'недели', 'недель')} подряд`)}</span>` : ''}</span>
    <span class="wk">${r.week.map((d, i) => `<i class="${d.on ? 'is-on' : ''} ${d.today ? 'is-today' : ''}">${WD[i]}</i>`).join('')}</span></button></section>`;
}

/** Лента новостей: фото и заголовок; новость без фото — сам заголовок на белом. Дата — внутри новости. Та же лента в «Клубе» */
export function newsBlock() {
  const ns = has('news') ? news().slice(0, 5) : []; if (!ns.length) return '';
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">В клубе</h2></div>
    <div class="newsr" data-scroll>${ns.map(n => `<button class="newsc tap ${n.image ? '' : 'is-text'}" data-act="news" data-id="${esc(n.id)}">${n.image ? `<span class="newsc-ph">${photo(n.image, '')}</span>` : ''}<b>${T(n.title)}</b></button>`).join('')}</div></section>`;
}

function guestBlock(c) {
  const sg = has('buy') ? singleFor(c.id) : null;
  return `<div class="sec home-cta"><button class="btn btn-y" data-act="buy">${has('buy') ? 'Выбрать абонемент' : 'Оформить абонемент'}</button>
    ${sg ? `<button class="btn btn-quiet" data-act="single">Разовое посещение, ${rub(sg.price)}</button>` : ''}</div>`;
}

/* ───────── одна тонкая строка-просьба: сначала оценка тренировки, потом уведомления. Крестик прячет её на неделю ───────── */
const NK = 'atletica3.nudge';
const hidden = () => { try { return JSON.parse(localStorage.getItem(NK) || '{}') || {}; } catch { return {}; } };
const hide = k => { try { localStorage.setItem(NK, JSON.stringify({ ...hidden(), [k]: Date.now() })); } catch { } };
function nudge() {
  const h = hidden(), ok = k => !(Date.now() - (h[k] || 0) < 7 * 864e5);
  const [k, line] = [['review', has('review') && ok('review') ? reviewLine() : ''], ['push', ok('push') ? pushLine() : '']].find(x => x[1]) || [];
  return k ? `<div class="sec nudge" data-k="${k}">${line}<button class="nudge-x" data-act="nohint" data-k="${k}" aria-label="Скрыть">${icon('x')}</button></div>` : '';
}

/* Свет на карте идёт за наклоном телефона (там, где это доступно без запроса), за прокруткой и за пальцем */
const setLight = (x, y) => { const hc = document.querySelector('.home-card'); if (hc) { hc.style.setProperty('--gx', x.toFixed(1) + '%'); hc.style.setProperty('--gy', y.toFixed(1) + '%'); } };
let tiltOn = false, tiltRaf = 0;
try {
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission !== 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    addEventListener('deviceorientation', e => {
      if (e.gamma == null || e.beta == null || tiltRaf) return; tiltOn = true;
      tiltRaf = requestAnimationFrame(() => { tiltRaf = 0; setLight(Math.max(0, Math.min(100, 50 + e.gamma * 1.3)), Math.max(-20, Math.min(90, 20 + (e.beta - 45)))); });
    }, { passive: true });
  }
} catch { }
let lastOg = null;

function render(ctx, first) {
  const og = outageLine(), ogNew = lastOg !== null && og !== lastOg && !!og; lastOg = og;
  const m = membership(), c = myClub(), st = hallStatus(c.id), ld = loadToday(c.id), f = todayFocus(), d = now(), nowH = d.getHours() + d.getMinutes() / 60, a = access();
  const [t1, t2] = phrase(f, m, c, st), guest = !m && !a.ok, say = f.kind === 'booking' ? 'bookings' : has('ask') ? 'ask' : '', debt = accountLine();
  const sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
  ctx.el.innerHTML = `<div class="scroll home glow ${first ? 'is-first' : ''}">
    <header class="home-top">
      <button class="ava glass" data-act="profile" aria-label="Профиль">${esc((me()?.name || 'A')[0])}</button>
      <button class="pill home-club" data-act="hub" aria-label="${esc(`Клуб: ${c.short}`)}"><b>${esc(c.short)}</b></button>
      <span class="bar-sp"></span>
      <button class="ibtn bellb ${unread() ? 'has-dot' : ''}" data-bell data-act="notes" aria-label="Уведомления">${icon('bell')}</button>
    </header>
    <${say ? `button class="say" data-act="${say}"` : 'div class="say"'}><h1 class="t-title">${T(t1)}</h1>${t2 ? `<p>${T(t2)}</p>` : ''}</${say ? 'button' : 'div'}>
    ${og ? `<div class="sec ogl-sec ${ogNew ? 'is-in' : ''}">${og}</div>` : ''}
    ${guest ? hallBlock(c, st, ld, t1, true) : `<div class="sec home-card">${cardOf(m)}</div>`}
    ${guest ? guestBlock(c) : ''}
    ${m && f.cta && (m.state === 'soon' || m.state === 'expired') ? `<div class="sec home-cta"><button class="btn btn-y" data-act="${f.cta.go}">${esc(f.cta.label)}</button></div>` : ''}
    ${!m && a.ok ? '<div class="sec home-cta"><button class="btn btn-line" data-act="buy">Выбрать абонемент</button></div>' : ''}
    ${debt ? `<div class="sec home-debt">${debt}</div>` : ''}
    ${guest ? nextBlock(m, f) : ''}
    ${dayBlock()}
    ${m && m.state !== 'expired' ? pockets(m) : ''}
    ${nudge()}
    ${guest ? '' : nextBlock(m, f)}
    ${guest ? '' : hallBlock(c, st, ld, t1, false)}
    ${m ? weekBlock(rhythm()) : ''}
    ${newsBlock()}
  </div>`;
  const scv = ctx.el.querySelector('.scroll'), hc = $('.home-card', ctx.el);
  scv.scrollTop = keep;
  if (hc) {
    const byScroll = () => { if (tiltOn) return; const k = Math.min(1, scv.scrollTop / 240); setLight(26 + k * 56, -12 + k * 70); };
    scv.addEventListener('scroll', byScroll, { passive: true }); byScroll();
    hc.addEventListener('pointermove', e => { const r = hc.getBoundingClientRect(); setLight((e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100); }, { passive: true });
  }
  const tip = $('[data-tip]', ctx.el), base = tip?.textContent || '', host = $('[data-area]', ctx.el);
  if (host) dayArea(host, { curve: ld.curve, nowH: st.open ? nowH : null, height: 76, onScrub(h, v) { tip.textContent = h == null ? base : `в ${hourText(h)} ${loadWord(v)}`; } });
}

screen('today', ctx => {
  let dirty = false, shown = true, first = true;
  const paint = () => { render(ctx, first); if (first) { first = false; drawIn(ctx.el); const n = $('.ccard-num b', ctx.el); if (n) countUp(n, +n.textContent, { ms: 700 }); } };
  paint();
  const off = store.sub(() => { if (shown) paint(); else dirty = true; });
  const tick = setInterval(() => { if (shown && document.visibilityState === 'visible' && !$('.is-scrub', ctx.el)) paint(); }, 60000);
  ctx.acts({
    profile: () => go('profile'), notes: () => go('notes'), payments: () => go('payments'), ask: () => go('ask'), pass: () => go('pass'), buy: () => go('buy'), single: () => go('single'),
    renew: () => go('renew'), freeze: () => go('freeze'), unfreeze: () => go('unfreeze'),
    guest: () => go('guest'), cocktail: () => go('cocktail'),
    hub: () => go('club'), bookings: () => go('bookings'), book: () => go('book:classes'), timetable: () => go('timetable'), trainers: () => go('book:trainers'), trainer: b => go('trainer:' + b.dataset.id),
    account: () => go('account'), due: () => go('due'),
    form: () => go('form'), news: b => go('news:' + b.dataset.id),
    outage: () => go('outage'), review: b => openReview(b.dataset.id, b.dataset.s), pushon: () => enablePush(),
    nohint: b => { haptic('light'); hide(b.dataset.k); const n = b.closest('.nudge'); n.classList.add('is-out'); setTimeout(() => { n.isConnected && paint(); }, 260); },
    train: () => go('train'), food: () => go('food'),
    scan: () => { haptic('medium'); go('scan'); },
    wstart: b => { haptic('medium'); import('./workout.js').then(w => w.startWorkout(b.dataset.id)).catch(() => go('train')); },
    wresume: () => { haptic('medium'); const l = trainMod?.trainState().live; if (l) import('./workout.js').then(() => nav.push('workout', { id: `${l.pid}.${l.day}` })).catch(() => go('train')); else go('train'); },
  });
  // плитки меняются внутри своего места: блок не пересоздаётся, поэтому нет ни дыры, ни скачка
  const quick = () => {
    const q = $('.dayt-sec', ctx.el), h = q && dayBlock(); if (!q) return; if (!h) return q.remove();
    const t = document.createElement('template'); t.innerHTML = h; const n = t.content.firstElementChild;
    [...n.children].forEach((x, i) => { const o = q.children[i]; if (!o) q.append(x); else if (o.outerHTML !== x.outerHTML) { x.classList.add('is-set'); o.replaceWith(x); } });
  };
  onTrainMod = quick;
  const offFood = foodSub(() => { if (shown) quick(); else dirty = true; });
  return { again() { const s = ctx.el.querySelector('.scroll'); if (s) s.scrollTo({ top: 0, behavior: 'instant' }); }, show() { shown = true; if (dirty) { dirty = false; paint(); } else quick(); }, hide() { shown = false; }, destroy() { off(); offFood(); clearInterval(tick); } };
});
