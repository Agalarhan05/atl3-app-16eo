// «Сегодня» — день человека: одна фраза о главном, клубная карта, «Мой день» (питание и тренировка), запас по абонементу, зал, ближайшее дело, неделя, жизнь клуба.
// Фразу вверху говорит клуб: касание по ней открывает разговор с онлайн-помощником.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, count, plural, fmt, iso, typo, rub } from '../core/dom.js';
import { icon, clubCard, countUp, photo, drawIn } from '../core/ui.js';
import { dayArea, hourText } from '../core/charts.js';
import { haptic } from '../core/platform.js';
import { toast } from '../core/sheet.js';
import { store, me, side, myClub, membership, hallStatus, statusLine, loadToday, loadWord, rhythm, todayFocus, hallLabel, now, untilWord, nextBooking, unread, clubHero, trainersFor, news, access, singleFor, priceFrom, hasClasses, classesOn, club, hhmm } from '../data/model.js';
import { go } from './routes.js';
import { craft } from './book.js';
import { outageLine, pushLine, enablePush } from './status.js';
import { reviewCard, openReview } from './review.js';
import { accountLine } from './account.js';
import { has } from '../data/features.js';
import { foodSummary, foodSub } from '../data/food.js';
import { RULES } from '../data/rules.js';

const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const days = n => plural(n, 'день', 'дня', 'дней');

function cardOf(m, st) {
  const u = me(), c = myClub(), line = `${c.short}, ${hallLabel(c.id).toLowerCase()}`, single = store.get().single;
  if (!m && single && single.date === iso(now())) return clubCard({ kind: 'yellow', name: u.name, line: `${club(single.clubId).short}, разовое посещение`, note: 'сегодня', act: 'pass' });
  if (!m) return clubCard({ kind: 'ghost', name: 'Карты пока нет', line: 'Она появится здесь сразу после оплаты', act: 'buy' });
  const note = m.state === 'frozen' ? `на паузе по ${fmt.day(m.frozenLast)}` : m.state === 'expired' ? `закончился ${fmt.day(m.end)}` : m.state === 'planned' ? `с ${fmt.day(m.start)}` : `до ${fmt.dayY(m.end)}`;
  return clubCard({ kind: 'black', name: u.name, line, big: m.state === 'expired' ? '' : String(m.left), unit: m.state === 'expired' ? '' : days(m.left), note, act: 'pass', state: m.state });
}

/** Запас по абонементу: четыре круглых действия, под каждым — сколько осталось */
function pockets(m) {
  const p = (act, ic, label, sub, off) => `<button class="act ${off ? 'is-off' : ''}" data-act="${act}"><i>${icon(ic)}</i><span>${label}</span><em>${sub}</em></button>`;
  return `<div class="acts pockets">
    ${m.state === 'frozen' ? p('unfreeze', 'play', 'Снять паузу', `ещё ${m.frozenLeft} дн.`) : p('freeze', 'snow', 'Пауза', m.freezeLeft ? `${m.freezeLeft} дн.` : 'нет дней', !m.freezeLeft)}
    ${p('guest', 'user-plus', 'Гость', m.guestLeft ? `${m.guestLeft} ${plural(m.guestLeft, 'визит', 'визита', 'визитов')}` : 'нет визитов', !m.guestLeft)}
    ${!has('cocktail') ? '' : p('cocktail', 'glass', 'Коктейль', m.cocktailsLeft ? `осталось ${m.cocktailsLeft}` : 'закончились', !m.cocktailsLeft)}
    ${m.state === 'soon' ? p('payments', 'receipt', 'Платежи', 'история') : p('renew', 'refresh', 'Продлить', `до ${fmt.short(m.end)}`)}
  </div>`;
}

function hallBlock(c, st, ld) {
  const d = now();
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">Мой клуб</h2><button class="more hall-more" data-act="hub">Клубы, карта, сервис${icon('right')}</button></div><button class="hall tap" data-act="hub">
      <span class="hall-ph">${photo(clubHero(c.id), '', '', false)}</span>
      <span class="hall-t"><b>${esc(c.short)}</b><span>${esc(st.open ? `открыт ${untilWord(st.closeAt)}` : statusLine(c.id).toLowerCase())}</span></span>
      <span class="hall-now" data-tip>${st.open && ld.now != null && has('crowd') ? esc(`сейчас ${loadWord(ld.now)}`) : ''}</span>
    </button>
    ${ld.curve.length && !has('crowd') ? '' : ld.curve.length ? `<div class="hall-chart" data-area></div>` : `<p class="t-call c-2 hall-none">${esc(typo(st.shared && !st.mineToday ? 'Сегодня зал занят: в общих залах мужские и женские дни чередуются.' : 'Сегодня зал закрыт.'))}</p>`}
  </section>`;
}

function nextBlock(m) {
  if (!has('booking')) return '';
  const nb = nextBooking(), sd = side(), c = myClub();
  if (nb) {
    return `<section class="sec"><div class="sec-h"><h2 class="t-head">Вы записаны</h2><button class="more" data-act="bookings">Все записи</button></div>
      <button class="nextb tap" data-act="bookings"><span class="nextb-d"><b>${esc(nb.time)}</b><span>${esc(fmt.rel(nb.date))}</span></span><span class="nextb-t"><b>${esc(nb.title)}</b><span>${esc([nb.trainer, club(nb.clubId).short].filter(Boolean).join(', '))}${nb.wait ? `, вы ${nb.wait}-й в листе ожидания` : ''}</span></span>${icon('right', 'row-ch')}</button></section>`;
  }
  if (sd === 'women' && hasClasses('women')) {
    let c1 = null; for (let i = 0; i < 3 && !c1; i++) c1 = classesOn(new Date(now().getTime() + i * 864e5), { sd }).find(x => !x.past && x.left > 0);
    if (c1) return `<section class="sec"><div class="sec-h"><h2 class="t-head">Ближайшее занятие</h2><button class="more" data-act="book">Расписание</button></div>
      <button class="nextb tap" data-act="book"><span class="nextb-d"><b>${esc(c1.time)}</b><span>${esc(fmt.rel(c1.date))}</span></span><span class="nextb-t"><b>${esc(c1.title)}</b><span>${esc(`${c1.trainer}, ${club(c1.clubId).short}, свободно ${c1.left} ${plural(c1.left, 'место', 'места', 'мест')}`)}</span></span>${icon('right', 'row-ch')}</button></section>`;
  }
  const ts = trainersFor(m ? m.clubId : c.id, sd).filter(t => t.photo).slice(0, 4);
  if (!ts.length) return '';
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">Тренировка с тренером</h2><button class="more" data-act="trainers">Все тренеры</button></div>
    <div class="faces" data-scroll>${ts.map(t => `<button class="face tap" data-act="trainer" data-id="${t.id}"><span class="face-ph">${photo(t.photo, t.name)}</span><b>${esc(t.name)}</b><span>${esc(typo(craft(t)))}</span><span class="face-x">${esc((t.experience || '').replace(/^Стаж\s*/i, 'стаж '))}</span></button>`).join('')}</div></section>`;
}

function weekBlock(r) {
  if (!has('form')) return '';
  const left = Math.max(0, r.goal - r.count);
  const say = r.count >= r.goal ? 'Цель недели взята' : r.count === 0 ? `На этой неделе пока без зала` : `${r.count} из ${r.goal} на этой неделе`;
  return `<section class="sec"><button class="weekb tap" data-act="form"><span class="weekb-t"><b class="t-head">${esc(say)}</b><span class="t-foot c-2">${r.streak > 1 ? esc(`${count(r.streak, 'неделя', 'недели', 'недель')} подряд`) : esc(left ? `до цели ещё ${count(left, 'посещение', 'посещения', 'посещений')}` : 'так держать')}</span></span>
    <span class="wk">${r.week.map((d, i) => `<i class="${d.on ? 'is-on' : ''} ${d.today ? 'is-today' : ''}">${WD[i]}</i>`).join('')}</span></button></section>`;
}

function newsBlock() {
  const ns = news().slice(0, 5); if (!ns.length) return '';
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">В клубе</h2></div>
    <div class="newsr" data-scroll>${ns.map(n => `<button class="newsc tap ${n.image ? '' : 'is-text'}" data-act="news" data-id="${esc(n.id)}"><span class="newsc-ph">${n.image ? photo(n.image, '') : `<em>${esc(typo(n.lede || n.title))}</em>`}</span><b>${esc(n.title)}</b><span>${esc(fmt.day(n.date))}</span></button>`).join('')}</div></section>`;
}

function guestBlock(c) {
  if (!has('buy')) return `<div class="sec" style="margin-top:16px"><button class="btn btn-y" data-act="buy">Оформить абонемент</button></div>`;
  const pf = priceFrom(c.id), sg = singleFor(c.id);
  return `<div class="sec" style="margin-top:16px"><button class="btn btn-y" data-act="buy">Выбрать абонемент</button>
    ${sg ? `<button class="btn btn-quiet" data-act="single">Разовое посещение, ${rub(sg.price)}</button>` : ''}</div>`;
}

/** «Мой день»: две равные плитки — питание и тренировка. У каждой живое кольцо, главное число и круглая кнопка действия. */
let trainMod = null, onTrainMod = null;
import('../data/exercises.js').then(m => { trainMod = m; onTrainMod && onTrainMod(); }).catch(() => { });
const ring = (pct, inner, cls = '') => { const R = 19, C = 2 * Math.PI * R; return `<span class="qring ${cls}"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="${R}" class="qring-t"/><circle cx="24" cy="24" r="${R}" class="qring-p" stroke-dasharray="${C.toFixed(1)}" style="--off:${(C * (1 - Math.max(0, Math.min(1, pct)))).toFixed(1)};--len:${C.toFixed(1)}" transform="rotate(-90 24 24)"/></svg><span>${inner}</span></span>`; };
const tile = ({ act, cls = '', g, btn = '', k, v, unit = '', sub }) => `<div class="quick-b day-b tap ${cls}" data-act="${act}" role="button" tabindex="0"><span class="day-top">${g}${btn}</span><span class="quick-t day-t"><i>${esc(k)}</i><b>${esc(v)}${unit ? `<small>${esc(unit)}</small>` : ''}</b><em>${esc(typo(sub))}</em></span></div>`;
const tileBtn = (act, ic, label, id = '') => `<button class="day-go" data-act="${act}" ${id ? `data-id="${esc(id)}"` : ''} aria-label="${esc(label)}">${icon(ic)}</button>`;
function dayFood() {
  let f = null; try { f = foodSummary(); } catch { }
  if (!f) return '';
  const cam = tileBtn('scan', 'camera', 'Сфотографировать еду');
  if (!f.setup) {
    const pr = f.premium || {}, sub = pr.state === 'included' ? 'Входит в ваш абонемент' : pr.state === 'sub' ? 'Подписка действует' : pr.state === 'expired' ? 'Дневник и поиск бесплатны' : `${count(RULES.foodTrialDays, 'день', 'дня', 'дней')} бесплатно`;
    return tile({ act: 'food', cls: 'is-new', g: ring(0, icon('food')), btn: cam, k: 'Питание', v: 'Калории по фото', sub });
  }
  const over = f.left < 0, pct = f.target ? f.eaten / f.target : 0;
  const sub = f.n ? `Белок ${f.p.eaten} из ${f.p.target}\u00A0г` : 'Сфотографируйте первую тарелку';
  return tile({ act: 'food', cls: over ? 'is-over' : '', g: ring(pct, icon('food'), over ? 'is-over' : ''), btn: cam, k: over ? 'Питание: перебор' : 'Питание: осталось', v: Math.abs(f.left).toLocaleString('ru-RU'), unit: 'ккал', sub });
}
function dayTrain() {
  const none = () => tile({ act: 'train', g: ring(0, icon('barbell')), btn: tileBtn('train', 'right', 'Открыть тренировки'), k: 'Тренировка', v: 'Упражнения', sub: 'Техника, программы и журнал' });
  if (!trainMod) return none();
  try {
    const s = trainMod.trainState(), lp = s.live && trainMod.program(s.live.pid);
    if (s.live && (lp || s.live.name)) return tile({ act: 'train', cls: 'is-live', g: ring(.5, icon('play')), btn: tileBtn('wresume', 'play-fill', 'Продолжить тренировку'), k: 'Тренировка идёт', v: s.live.name || 'Продолжить', sub: 'Вернуться к подходам' });
    const pid = s.cur || Object.keys(s.progs || {}).sort((a, b) => (s.progs[b].last || '').localeCompare(s.progs[a].last || ''))[0], p = pid && trainMod.program(pid);
    if (!p) return tile({ act: 'train', g: ring(0, icon('barbell')), btn: tileBtn('train', 'right', 'Открыть тренировки'), k: 'Тренировка', v: 'Подобрать программу', sub: `${trainMod.EXERCISES.length} ${plural(trainMod.EXERCISES.length, 'упражнение', 'упражнения', 'упражнений')} с показом техники` });
    const st = s.progs[pid] || {}, all = trainMod.totalOf(p), done = trainMod.passed ? trainMod.passed(p) : (st.done || 0), i = Math.min(p.days.length - 1, st.next ?? (st.done || 0) % p.days.length) || 0, d = p.days[i];
    return tile({ act: 'train', g: done ? ring(all ? done / all : 0, `<b>${done}</b>`) : ring(0, icon('barbell')), btn: tileBtn('wstart', 'play-fill', 'Начать тренировку', `${p.id}.${i}`), k: 'Тренировка', v: d?.name || p.name, sub: done ? `пройдено ${done} из ${all}` : p.name });
  } catch { return none(); }
}
function dayBlock() { const f = has('food') ? dayFood() : '', t = has('train') ? dayTrain() : ''; return f || t ? `<section class="sec quick-sec day-sec"><div class="quick ${f && t ? '' : 'is-one'}">${f}${t}</div></section>` : ''; }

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
  const m = membership(), c = myClub(), st = hallStatus(c.id), ld = loadToday(c.id), r = rhythm(), f = todayFocus(), d = now(), nowH = d.getHours() + d.getMinutes() / 60, a = access();
  const cta = m && f.cta && (m.state === 'soon' || m.state === 'expired') ? `<div class="sec" style="margin-top:12px"><button class="btn ${m.state === 'frozen' ? 'btn-ink' : 'btn-y'}" data-act="${f.cta.go}">${esc(f.cta.label)}</button></div>` : '';
  const sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
  ctx.el.innerHTML = `<div class="scroll home ${first ? 'is-first' : ''}">
    <header class="home-top">
      <button class="ava" data-act="profile" aria-label="Профиль">${esc((me()?.name || 'A')[0])}</button>
      <button class="club-pill tap" data-act="hub" aria-label="${esc(`Клуб: ${c.short}`)}">${icon('pin')}<b>${esc(c.short)}</b>${icon('right')}</button>
      <span class="bar-sp"></span>
      ${has('ask') ? `<button class="ibtn" data-act="ask" aria-label="Спросить клуб">${icon('chat')}</button>` : ''}
      <button class="ibtn bellb ${unread() ? 'has-dot' : ''}" data-bell data-act="notes" aria-label="Уведомления">${icon('bell')}</button>
    </header>
    <${has('ask') ? 'button class="say" data-act="ask"' : 'div class="say"'}><h1 class="t-title">${esc(typo(f.title))}<span> ${esc(typo(f.sub))}</span></h1></${has('ask') ? 'button' : 'div'}>
    <div class="sec ogl-sec ${ogNew ? 'is-in' : ''}">${og}</div>
    <div class="sec home-card" style="--gl:-${((performance.now() / 1000) % 9).toFixed(2)}s">${cardOf(m, st)}</div>
    ${cta}
    ${m || a.ok ? dayBlock() : ''}
    ${has('review') ? reviewCard() : ''}
    ${m && m.state !== 'expired' ? `<div class="sec" style="margin-top:20px">${pockets(m)}</div>` : ''}
    ${m || a.ok ? nextBlock(m) : ''}
    ${accountLine() ? `<div class="sec" style="margin-top:20px">${accountLine()}</div>` : ''}
    ${!m && !a.ok ? guestBlock(c) : ''}
    ${!m && a.ok ? `<div class="sec" style="margin-top:16px"><button class="btn btn-line" data-act="buy">Выбрать абонемент</button></div>` : ''}
    <div class="sec ogl-sec">${pushLine()}</div>
    ${hallBlock(c, st, ld)}
    ${!m && !a.ok ? nextBlock(m) : ''}
    ${!m && !a.ok ? dayBlock() : ''}
    ${m ? weekBlock(r) : ''}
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
  if (host) dayArea(host, { curve: ld.curve, nowH: st.open ? nowH : null, onScrub(h, v) { tip.textContent = h == null ? base : `в ${hourText(h)} ${loadWord(v)}`; tip.classList.toggle('is-live', h != null); } });
}

screen('today', ctx => {
  let dirty = false, shown = true, first = true;
  const paint = () => { render(ctx, first); if (first) { first = false; drawIn(ctx.el); const n = $('.ccard-num b', ctx.el); if (n) countUp(n, +n.textContent, { ms: 700 }); } };
  paint();
  const off = store.sub(() => { if (shown) paint(); else dirty = true; });
  const tick = setInterval(() => { if (shown && document.visibilityState === 'visible' && !$('.is-scrub', ctx.el)) paint(); }, 60000);
  ctx.acts({
    profile: () => go('profile'), notes: () => go('notes'), payments: () => go('payments'), ask: () => go('ask'), pass: () => go('pass'), buy: () => go('buy'), single: () => go('single'),
    renew: () => go('renew'), freeze: b => (b.classList.contains('is-off') ? toast('Дни паузы закончились') : go('freeze')), unfreeze: () => go('unfreeze'),
    guest: b => (b.classList.contains('is-off') ? toast('Гостевые визиты закончились') : go('guest')), cocktail: b => (b.classList.contains('is-off') ? toast('Коктейли по абонементу закончились') : go('cocktail')),
    club: () => go('club:' + myClub().id), hub: () => go('club'), bookings: () => go('bookings'), book: () => go('book:classes'), trainers: () => go('book:trainers'), trainer: b => go('trainer:' + b.dataset.id),
    account: () => go('account'), topup: () => go('topup'), due: () => go('due'),
    form: () => go('form'), news: b => go('news:' + b.dataset.id),
    outage: () => go('outage'), review: b => openReview(b.dataset.id, b.dataset.s), pushon: () => enablePush(), train: () => go('train'), food: () => go('food'),
    scan: () => { haptic('medium'); go('scan'); },
    wstart: b => { haptic('medium'); import('./workout.js').then(w => w.startWorkout(b.dataset.id)).catch(() => go('train')); },
    wresume: () => { haptic('medium'); const l = trainMod?.trainState().live; if (l) import('./workout.js').then(() => nav.push('workout', { id: `${l.pid}.${l.day}` })).catch(() => go('train')); else go('train'); },
  });
  const quick = () => { const q = $('.quick-sec', ctx.el); if (q) { const h = dayBlock(); if (h) q.outerHTML = h; else q.remove(); } };
  onTrainMod = quick;
  const offFood = foodSub(() => { if (shown) quick(); else dirty = true; });
  return { again() { const s = ctx.el.querySelector('.scroll'); if (s) s.scrollTo({ top: 0, behavior: 'instant' }); }, show() { shown = true; if (dirty) { dirty = false; paint(); } else quick(); }, hide() { shown = false; }, destroy() { off(); offFood(); clearInterval(tick); } };
});
