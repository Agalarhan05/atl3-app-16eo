// «Запись»: расписание групповых (женская сторона), запись и лист ожидания в одно касание, тренеры, запись к тренеру, мои записи.
// Расписание и тренеры лежат на телефоне: экран открывается сразу и без сети. Сеть нужна только чтобы записаться.
// Экраны: book (вкладка), trainers {clubId?}, trainer {id}, bookings. Переход: go('trainers:etazhi').
import { screen, nav } from '../core/nav.js';
import { page, icon, row, group, photo, segmented } from '../core/ui.js';
import { $, $$, esc, rub, count, typo, fmt, iso, addDays, daysBetween, cap, acts, el as make } from '../core/dom.js';
import { openSheet, actionSheet } from '../core/sheet.js';
import { motion } from '../core/spring.js';
import { pan } from '../core/gesture.js';
import { haptic, online, share, env } from '../core/platform.js';
import { awayTill, awayText, store, side, myClub, club, clubs, now, today, classesOn, singleFor, membership, hasClasses, classesFree, upcoming, trainersFor, trainer, ptSlots, hallById, DATA } from '../data/model.js';
import * as backend from '../data/backend.mock.js';
import { classInfo, classLook, LEVEL_WORD } from '../data/classes.js';
import { MUSCLE_NAMES } from '../data/exercises.js';
import { route, go } from './routes.js';
import { fold } from './train-ui.js';
import { CLUB_AT } from '../data/outage.js';

/* ───────── состояние вида (не данные): выбранный день, клуб, сегмент. Переживает перезагрузку страницы. ───────── */
const UI = (() => { try { return JSON.parse(sessionStorage.getItem('atl3.book') || '{}'); } catch { return {}; } })();
const saveUI = () => { try { sessionStorage.setItem('atl3.book', JSON.stringify(UI)); } catch { } };

const pend = new Map();      // key → 'book' | 'wait' | 'cancel': ответ «сервера» ещё не пришёл, а экран уже показывает итог
const queued = new Map();    // key → занятие: нажали без сети, запишем, когда сеть появится
const ptDraft = {};          // trainerId → {date, time}: выбор времени не теряется, если закрыть лист или пропала сеть

/* ───────── мелочи ───────── */
const WDS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const WD_IN = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу'];
const whenDay = d => { const n = daysBetween(today(), d); return n === 0 ? 'сегодня' : n === 1 ? 'завтра' : WD_IN[new Date(d + 'T12:00:00').getDay()]; };
const dayWord = d => { const n = daysBetween(today(), d); return n === 0 ? 'Сегодня' : n === 1 ? 'Завтра' : cap(fmt.wd(d)); };
const dayTitle = d => `${dayWord(d)}, ${fmt.day(d)}`;
const minsTo = (date, time) => { const [h, m] = time.split(':').map(Number), x = new Date(date + 'T12:00:00'); x.setHours(h, m, 0, 0); return Math.round((x - now()) / 60000); };
function untilText(date, time) {
  const n = daysBetween(today(), date);
  if (n === 0) { const m = minsTo(date, time); if (m <= 0) return 'уже идёт'; if (m < 60) return `через ${count(m, 'минуту', 'минуты', 'минут')}`; const h = Math.round(m / 60); return h === 1 ? 'через час' : `через ${count(h, 'час', 'часа', 'часов')}`; }
  if (n === 1) return 'завтра';
  if (n === 2) return 'послезавтра';
  return `${WDS[new Date(date + 'T12:00:00').getDay()]}, ${fmt.short(date)}`;
}
const seatsText = c => (c.left <= 0 ? 'мест нет' : c.left <= 5 ? count(c.left, 'место', 'места', 'мест') : '');
const expShort = t => (t.experience || '').replace(/^Стаж\s*/i, 'стаж ');
const hallName = (clubId, hallId) => (hallById(hallId)?.name || '').toLowerCase();
const freeLine = () => (String(DATA.SCHEDULE_NOTE || '').match(/Бесплатно[^.]*\./) || [''])[0];
const waitLong = n => `вы\u00A0${n}\u2060-\u2060й в\u00A0очереди`;
const classesSide = () => side() === 'women' && hasClasses();
const clubsWithClasses = () => clubs().filter(c => DATA.SCHEDULE.some(x => x.clubId === c.id && hallById(x.hallId)?.kind === side()));
const trainerClubs = () => { const mine = myClub().id; return clubs().filter(c => trainersFor(c.id).length).sort((a, b) => (b.id === mine) - (a.id === mine)); };
/** Занятие по ключу «id@дата» — чтобы вернуть отменённую запись */
const classOf = b => ({ key: b.id, id: b.classId, date: b.date, time: b.time, title: b.title, trainer: b.trainer, clubId: b.clubId, hallId: b.hallId, durationMin: b.durationMin || 60, left: b.wait ? 0 : 1 });

/** Состояние строки занятия с учётом того, что человек уже нажал */
function stateOf(c) {
  const p = pend.get(c.key);
  if (p === 'cancel') return { s: c.left > 0 ? 'free' : 'full' };
  if (queued.has(c.key)) return { s: 'queued' };
  if (p === 'book') return { s: 'booked' };
  if (p === 'wait') return { s: 'waiting', n: 0 };
  if (c.booked) return { s: 'booked' };
  if (c.wait) return { s: 'waiting', n: c.wait };
  return { s: c.left > 0 ? 'free' : 'full' };
}
/** Действие в строке: круглая кнопка. Что с занятием, сказано словами рядом с названием */
function ctaOf(c) {
  if (c.past) return '<span class="bk-gone">Прошло</span>';
  const st = stateOf(c);
  const b = (cls, ic, label) => `<button class="bk-cta ${cls}" data-act="cl" data-key="${esc(c.key)}" aria-label="${esc(`${label}: ${c.title}, ${c.time}`)}">${cls.includes('is-text') ? `<span>${ic}</span>` : icon(ic)}</button>`;
  if (st.s === 'booked') return b('is-mine', 'check', 'Вы записаны, изменить');
  if (st.s === 'waiting') return b('is-wait', 'hourglass', 'Вы в очереди, изменить');
  if (st.s === 'queued') return b('is-wait', 'offline', 'Ждёт сети');
  if (st.s === 'full') return b('is-wait is-text', 'В очередь', 'Встать в очередь');
  return b('', 'plus', 'Записаться');
}
const stateText = c => { const st = stateOf(c); return c.past ? '' : st.s === 'booked' ? 'вы записаны' : st.s === 'waiting' ? (st.n ? waitLong(st.n) : 'встаём в очередь') : st.s === 'queued' ? 'ждёт сети' : seatsText(c); };
/** Фигура вида занятия на мягком градиенте. Фон картинки убирает смешивание */
export const classFig = title => { const l = classLook(title); return `<span class="cx-fig is-${l.mood} f-${l.fig}"><img src="img/ex/f/${l.fig}.webp" alt="" width="480" height="480" decoding="async" draggable="false"></span>`; };
/** Лицо тренера вместо фигуры: у тренировки один на один */
const faceFig = t => `<span class="cx-fig is-face">${photo(t?.photo, t?.name || 'A', '', false)}</span>`;
/** Карточка занятия. when: день вместо клуба — на странице тренера, где дни идут подряд */
function classRow(c, { showClub = true, when = '' } = {}) {
  const st = stateText(c);
  return `<article class="bk-cl ${c.past ? 'is-past' : ''}" data-row="${esc(c.key)}">
    <button class="bk-cl-open" data-act="cinfo" data-key="${esc(c.key)}" aria-label="${esc(`${c.title}, ${c.time}. Подробнее`)}">
      ${classFig(c.title)}
      <span class="bk-cl-main"><b class="bk-cl-time">${esc(c.time)}</b><b>${esc(c.title)}</b><span>${esc([when ? cap(when) : c.trainer, showClub && !when ? club(c.clubId).short : ''].filter(Boolean).join(', '))}${st && st !== 'вы записаны' ? `${when || c.trainer || showClub ? ', ' : ''}<em>${esc(st)}</em>` : ''}</span></span>
    </button>
    ${ctaOf(c)}
  </article>`;
}

/* ───────── календарь: .ics файлом, в оболочке приложения — текстом через «поделиться» ───────── */
const pad = n => String(n).padStart(2, '0');
const icsDate = d => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
const icsEsc = s => String(s).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
async function addToCalendar(b) {
  // время в расписании — махачкалинское (UTC+3), в календарь уходит в UTC: телефон в другом поясе покажет верно
  const c = club(b.clubId), [h, m] = b.time.split(':').map(Number), [Y, M, D] = b.date.split('-').map(Number), start = new Date(Date.UTC(Y, M - 1, D, h - 3, m));
  const end = new Date(start.getTime() + (b.durationMin || 60) * 60000);
  const what = b.kind === 'pt' ? `Тренировка с тренером ${b.trainer}` : `${b.title}, тренер ${b.trainer}`;
  const text = `${what}. ${cap(fmt.wd(b.date))}, ${fmt.day(b.date)}, ${b.time}. Atletica ${c.short}, ${c.addressFull || c.address}.`;
  if (env.native) { const r = await share({ title: what, text }); if (r === 'copied') say('Скопировали, вставьте в календарь', { icon: icon('copy') }); return; }
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Atletica//App//RU', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${b.id.replace(/[^\w.-]/g, '-')}@atletica`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(start)}`, `DTEND:${icsDate(end)}`,
    `SUMMARY:${icsEsc((b.kind === 'pt' ? 'Тренировка с тренером' : b.title) + ', Atletica')}`, `LOCATION:${icsEsc(`Atletica ${c.short}, ${c.addressFull || c.address}`)}`, `DESCRIPTION:${icsEsc(what)}`,
    'BEGIN:VALARM', 'TRIGGER:-PT1H', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(what)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const name = `atletica-${b.date}-${b.time.replace(':', '')}.ics`, blob = new Blob([ics], { type: 'text/calendar' });
  try {
    const file = new File([blob], name, { type: 'text/calendar' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: what }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  say('Файл для календаря скачан. Откройте его, и запись встанет в календарь', { icon: icon('calendar-check'), ms: 3400 });
}

/* ───────── сообщения внизу: обычное и с «Вернуть» (4 секунды) ───────── */
let sayEl = null, sayT = 0;
function say(text, { icon: ic = '', ms = 2800 } = {}) {
  if (sayEl) sayEl.remove(); if (undoEl) { undoEl.remove(); undoEl = null; }
  clearTimeout(sayT);
  const t = make(`<div class="toast bk-toast" role="status">${ic}<span>${esc(text)}</span></div>`);
  sayEl = t; document.getElementById('overlays').appendChild(t);
  requestAnimationFrame(() => t.classList.add('is-on'));
  sayT = setTimeout(() => { t.classList.remove('is-on'); setTimeout(() => t.remove(), 300); if (sayEl === t) sayEl = null; }, ms);
}
let undoEl = null, undoT = 0;
function undoToast(text, onUndo, label = 'Вернуть') {
  if (undoEl) undoEl.remove(); if (sayEl) { sayEl.remove(); sayEl = null; }
  clearTimeout(undoT);
  const t = make(`<div class="toast bk-toast bk-undo" role="status">${icon('check')}<span>${esc(text)}</span><button type="button">${label}</button></div>`);
  undoEl = t; document.getElementById('overlays').appendChild(t);
  requestAnimationFrame(() => t.classList.add('is-on'));
  const kill = () => { t.classList.remove('is-on'); setTimeout(() => t.remove(), 300); if (undoEl === t) undoEl = null; };
  t.querySelector('button').addEventListener('click', () => { clearTimeout(undoT); haptic('light'); kill(); onUndo(); });
  undoT = setTimeout(kill, 4000);
}

/* ───────── действия с записью (общие для расписания и «Моих записей») ───────── */
async function cancelBooking(b) {
  if (!online()) { haptic('warning'); say('Без сети отменить запись не получится. Попробуйте, когда сеть появится', { icon: icon('offline'), ms: 3200 }); return; }
  pend.set(b.id, 'cancel'); store.set(() => { });             // экран сразу показывает отмену
  haptic('medium');
  await backend.cancelBooking(b.id); pend.delete(b.id); store.set(() => { });
  const what = b.kind === 'pt' ? 'Заявка тренеру отменена' : b.wait ? 'Вы вышли из очереди' : 'Запись отменена';
  undoToast(what, async () => {
    if (b.kind === 'pt') { const t = trainer(b.trainerId); if (t) await backend.bookPT({ trainer: t, date: b.date, time: b.time }); }
    else await backend.bookClass(classOf(b));
    say(b.kind === 'pt' ? 'Заявку вернули' : 'Запись вернули', { icon: icon('check') });
  });
}
function bookingMenu(b, { route: withRoute = true } = {}) {
  const ri = n => `<span class="row-ic">${icon(n)}</span>`;
  const items = [
    { id: 'cancel', title: b.kind === 'pt' ? 'Отменить заявку' : b.wait ? 'Выйти из очереди' : 'Отменить запись', icon: ri('x-circle'), danger: true },
    { id: 'cal', title: 'Добавить в календарь', icon: ri('calendar-plus') },
    ...(withRoute ? [{ id: 'route', title: 'Как добраться', note: `${club(b.clubId).short}, ${club(b.clubId).address}`, icon: ri('nav') }] : []),
  ];
  const head = `${b.kind === 'pt' ? 'Тренировка с тренером' : b.title}, ${b.time}`;
  const note = `${dayTitle(b.date)}. ${b.trainer ? b.trainer + ', ' : ''}${club(b.clubId).short}${b.wait ? `. ${cap(waitLong(b.wait))}` : b.kind === 'pt' ? '. Ждёт подтверждения тренера' : ''}`;
  return actionSheet({ title: esc(head), note: esc(note), items }).then(id => {
    if (id === 'cancel') cancelBooking(b);
    else if (id === 'cal') addToCalendar(b);
    else if (id === 'route') go('club:' + b.clubId);
  });
}

/** Касание по кнопке в строке занятия: записаться, встать в лист, или меню своей записи */
/** Занятие в клубе, где абонемент не действует: что понадобится для входа */
const foreign = c => { const m = membership(); if (!m || m.state === 'expired' || c.clubId === m.clubId) return ''; const x = singleFor(c.clubId, side(), c.date); return `Ваш абонемент действует ${CLUB_AT[m.clubId]}. ${CLUB_AT[c.clubId][0].toUpperCase() + CLUB_AT[c.clubId].slice(1)} нужно разовое посещение${x ? `, ${rub(x.price)}` : ''}.`; };
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3);
/** Другая запись в это же время */
const clash = c => upcoming().find(b => b.id !== c.key && b.date === c.date && Math.abs(mins(b.time) - mins(c.time)) < Math.max(b.durationMin || 60, c.durationMin || 60));
async function tapClass(c) {
  if (!c || c.past) return;
  const st = stateOf(c), mine = store.get().bookings.find(b => b.id === c.key);
  if (st.s === 'queued') {
    const id = await actionSheet({ title: 'Запишем, когда появится сеть', note: esc(`${c.title}, ${dayTitle(c.date).toLowerCase()}, ${c.time}`), items: [{ id: 'drop', title: 'Не записывать', icon: `<span class="row-ic">${icon('x-circle')}</span>`, danger: true }] });
    if (id === 'drop') { queued.delete(c.key); store.set(() => { }); }
    return;
  }
  if ((st.s === 'booked' || st.s === 'waiting') && mine) return bookingMenu(mine);
  if (st.s === 'booked' || st.s === 'waiting') return;      // ответ ещё в пути
  if (!online()) {
    queued.set(c.key, c); store.set(() => { }); haptic('warning');
    say('Для записи нужна сеть. Занятие запомнили и запишем вас, когда она появится', { icon: icon('offline'), ms: 3600 });
    return;
  }
  const away = foreign(c), other = clash(c);
  if (other) {
    const id = await actionSheet({ title: `На это время уже есть запись`, note: esc(typo(`${other.title}, ${other.time}, ${club(other.clubId).short}.${away ? ' ' + away : ''}`)), items: [{ id: 'swap', title: esc(`Заменить на «${c.title}»`), icon: 'refresh' }], cancel: 'Оставить как есть' });
    if (id !== 'swap') return; await backend.cancelBooking(other.id);
  } else if (away) {
    const id = await actionSheet({ title: esc(`${c.title}, ${c.time}`), note: esc(typo(away)), items: [{ id: 'yes', title: 'Записаться, разовое оплачу в клубе', icon: 'check' }, { id: 'buy', title: 'Купить разовое посещение сейчас', icon: 'ticket' }] });
    if (id === 'buy') return go('single:' + c.clubId); if (id !== 'yes') return;
  }
  await doBook(c);
}
async function doBook(c, tell = true) {
  const full = c.left <= 0;
  pend.set(c.key, full ? 'wait' : 'book'); store.set(() => { });
  haptic(full ? 'medium' : 'success');
  const r = await backend.bookClass(c);
  pend.delete(c.key); store.set(() => { });
  if (r?.wait) haptic('success');
  if (r?.ok && tell) undoToast(`${r.wait ? 'Вы в очереди' : 'Записали вас'}\n${c.title}, ${c.date === today() ? 'сегодня' : WDS[new Date(c.date + 'T12:00:00').getDay()]}\u00A0${c.time}`, () => { const mine = store.get().bookings.find(b => b.id === c.key); if (mine) cancelBooking(mine); }, 'Отменить');
  return r;
}
/* ───────── карточка занятия: что это, для кого, тренер, места, запись ───────── */
const endTime = (time, min) => { const [h, m] = time.split(':').map(Number), t = h * 60 + m + min; return `${pad(Math.floor(t / 60) % 24)}:${pad(t % 60)}`; };
/** Тренер занятия в списке тренеров клуба: по имени, только если имя в клубе одно */
const trainerOfClass = c => { const xs = trainersFor(c.clubId).filter(t => t.name === c.trainer); return xs.length === 1 ? xs[0] : null; };
/** Лист с описанием занятия. onTrainer: id тренера, со страницы которого открыли (тогда переход к нему не нужен) */
export function openClass(c0, { onTrainer = null } = {}) {
  if (!c0) return null;
  const info = classInfo(c0.title), dur = c0.durationMin || 60, look = classLook(c0.title, dur);
  const fresh = () => classesOn(c0.date, { clubId: c0.clubId }).find(x => x.key === c0.key) || c0;
  return openSheet({
    detents: ['auto'], className: 'bk-ci bk-cx',
    render(ctx) {
      const paint = () => {
        const c = fresh(), st = stateOf(c), tr = trainerOfClass(c), cl = club(c.clubId), fl = freeLine(), mineSt = st.s === 'booked' || st.s === 'waiting';
        const seats = c.past ? '' : mineSt || st.s === 'queued' ? cap(stateText(c)) : c.left <= 0 ? 'Мест нет' : `${count(c.left, 'место', 'места', 'мест')} из ${c.cap}`;
        const hint = st.s === 'full' || st.s === 'waiting' ? 'Если кто-то отменит запись, место перейдёт вам.' : st.s === 'queued' ? 'Запишем вас, когда сеть появится.' : '';
        const away = foreign(c), terms = c.past ? '' : away ? esc(typo(away)) : classesFree(c.clubId) ? 'Бесплатно по вашему абонементу' : fl ? `${esc(typo(fl))} <button class="bk-link" data-act="buy">Выбрать абонемент</button>` : '';
        const cta = c.past ? `<button class="btn btn-line" data-act="ok">Понятно</button>`
          : mineSt ? `<button class="btn btn-line" data-act="cancel">${st.s === 'waiting' ? 'Выйти из очереди' : 'Отменить запись'}</button>`
          : st.s === 'queued' ? `<button class="btn btn-line" data-act="book">${icon('offline')}Ждёт сети</button>`
          : `<button class="btn btn-y" data-act="book">${st.s === 'full' ? 'Встать в очередь' : foreign(c) ? 'Записаться, разовое оплачу в клубе' : 'Записаться'}</button>`;
        const keep = $('.sheet-body', ctx.el)?.scrollTop || 0;
        const openD = $$('.tr-d', ctx.el).map(d => d.open), [lead, ...rest] = String(info.about).split(/(?<=[.!?])\s+/), at = $('.cx-vid', ctx.el)?.currentTime || 0;
        const link = tr && tr.id !== onTrainer;
        ctx.el.innerHTML = `<div class="sheet-head cx-head"></div>
          <div class="sheet-body cx-body">
            <div class="cx-hero is-${look.mood} f-${look.fig}">
              <video class="cx-vid" muted loop playsinline webkit-playsinline preload="auto" disablepictureinpicture poster="img/ex/f/${look.fig}.webp" src="img/ex/f/${look.fig}.mp4" aria-hidden="true"></video>
              <div class="cx-hero-t"><h2>${esc(c.title)}</h2><p>${esc(`${dayTitle(c.date)}, ${c.time}–${endTime(c.time, dur)}`)}</p></div>
            </div>
            <div class="group">
              ${c.trainer ? `<${link ? 'button' : 'div'} class="row cx-coach" ${link ? 'data-act="trainer"' : ''}><span class="cx-coach-ph">${tr?.photo ? photo(tr.photo, tr.name, '', false) : esc((c.trainer || 'A')[0])}</span><span class="row-main"><span class="row-t">${esc(c.trainer)}</span></span>${tr?.experience ? `<span class="row-v">${esc(expShort(tr))}</span>` : ''}${link ? icon('right', 'row-ch') : ''}</${link ? 'button' : 'div'}>` : ''}
              ${row({ title: cl.short, value: cap(hallName(c.clubId, c.hallId)), act: 'place', chev: true })}
              ${seats ? `<div class="row"><span class="row-main"><span class="row-t">${hint ? esc(seats) : mineSt ? 'Запись' : 'Свободно'}</span>${hint ? `<span class="row-s">${esc(typo(hint))}</span>` : ''}</span>${hint ? '' : `<span class="row-v">${esc(seats)}</span>`}</div>` : ''}
              <div class="row"><span class="row-main"><span class="row-t">Нагрузка</span></span><span class="cx-lvl" role="img" aria-label="${esc(`${LEVEL_WORD[info.level]}, ${info.level} из 5`)}">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= info.level ? 'is-on' : ''}"></i>`).join('')}</span></div>
            </div>
            <p class="cx-lead">${esc(typo(lead))}</p>
            <section class="cx-sec"><h3 class="t-head">Как проходит</h3>
              <div class="cx-flow">${look.flow.map(f => `<div style="flex:${f.min} 1 0"><i>${f.min}</i></div>`).join('')}</div>
              <div class="cx-flow-t">${look.flow.map(f => `<span>${esc(f.t)}</span>`).join('')}</div></section>
            <section class="cx-sec"><h3 class="t-head">Что взять</h3>
              <ul class="cx-bring">${info.bring.map(x => `<li><i>${icon(x.ic)}</i><span>${esc(typo(x.t))}</span></li>`).join('')}</ul></section>
            <div class="group cx-g">${fold('Подробнее о занятии', '', `${rest.length ? `<p>${esc(typo(rest.join(' ')))}</p>` : ''}<p><b>Кому подойдёт</b>${esc(typo(info.forWho))}</p>${info.tip ? `<p><b>Совет</b>${esc(typo(info.tip))}</p>` : ''}<p>${esc(typo(`${info.kind}: ${info.focus.map(f => f.charAt(0).toLowerCase() + f.slice(1)).join(', ')}. Примерно ${info.kcal[0]}–${info.kcal[1]} ккал за занятие.`))}</p>${look.mus[0].length ? `<p>${esc(typo(`Больше всего работают: ${look.mus[0].filter(m => m !== 'glutes').map(m => (MUSCLE_NAMES[m] || m).toLowerCase()).join(', ')}.`))}</p>` : ''}`)}</div>
            ${terms ? `<p class="cx-terms">${terms}</p>` : ''}
          </div>
          <div class="sheet-foot cx-foot">
            ${cta}
            ${c.past ? '' : `<button class="cx-round glass" data-act="cal" aria-label="В календарь">${icon('calendar-plus')}</button><button class="cx-round glass" data-act="share" aria-label="Позвать с собой">${icon('share')}</button>`}
          </div>`;
        $$('.tr-d', ctx.el).forEach((d, i) => { d.open = !!openD[i]; });
        const v = $('.cx-vid', ctx.el); v.currentTime = at; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) v.play?.().catch(() => { });
        const b = $('.sheet-body', ctx.el); if (b) { b.scrollTop = keep; b.addEventListener('scroll', () => b.closest('.sheet')?.classList.toggle('is-deep', b.scrollTop > 330), { passive: true }); }
      };
      paint();
      const later = fn => { ctx.close(); setTimeout(fn, 180); };
      acts(ctx.el, {
        book: () => tapClass(fresh()),
        cancel: () => { const mine = store.get().bookings.find(b => b.id === c0.key); if (mine) cancelBooking(mine); },
        cal: () => { const c = fresh(); addToCalendar({ ...c, id: c.key, kind: 'class' }); },
        share: async () => {
          const c = fresh(), text = `${c.title} в Atletica ${club(c.clubId).short}: ${dayTitle(c.date).toLowerCase()}, ${c.time}. Пойдём вместе?`;
          const r = await share({ title: c.title, text });
          if (r === 'copied') say('Скопировали. Отправьте сообщение тому, кого зовёте', { icon: icon('copy'), ms: 3200 });
        },
        trainer: () => { const tr = trainerOfClass(c0); if (tr && tr.id !== onTrainer) later(() => go('trainer:' + tr.id)); },
        place: () => later(() => go('club:' + c0.clubId)),
        buy: () => later(() => go('buy')),
        ok: () => ctx.close(),
      });
      const off = store.sub(() => { paint(); ctx.refresh?.(); });
      return () => { off(); $('.cx-vid', ctx.el)?.pause(); };
    },
  });
}

addEventListener('online', async () => {
  if (!queued.size) return;
  const list = [...queued.values()]; queued.clear();
  let last = null; for (const c of list) { last = c; await doBook(c, false); }
  if (last) say(list.length > 1 ? `Сеть появилась. Записали вас на ${count(list.length, 'занятие', 'занятия', 'занятий')}` : `Сеть появилась. Записали: ${last.title.toLowerCase()}, ${last.time}`, { icon: icon('check'), ms: 3200 });
});

/* ───────── лента дней: тянется пальцем, выбранный день едет в центр ───────── */
function dayCells(days, sel, { has = () => true, dot = () => false } = {}) {
  const t = today();
  return days.map(d => { const x = new Date(d + 'T12:00:00'); return `<button class="bk-day ${d === sel ? 'is-on' : ''} ${d === t ? 'is-today' : ''} ${has(d) ? '' : 'is-none'}" data-act="day" data-d="${d}" aria-label="${esc(dayTitle(d))}">
    <span>${d === t ? 'сегодня' : WDS[x.getDay()]}</span><b>${x.getDate()}</b><i class="${dot(d) ? 'is-on' : ''}"></i></button>`; }).join('');
}
function centerDay(strip, instant, mref) {
  const b = $('.bk-day.is-on', strip); if (!b) return;
  const to = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, b.offsetLeft + b.offsetWidth / 2 - strip.clientWidth / 2));
  if (instant || !mref) { strip.scrollLeft = to; return; }
  if (!mref.m) { mref.m = motion(strip.scrollLeft, v => { strip.scrollLeft = v; }); strip.addEventListener('pointerdown', () => mref.m.stop(), { passive: true }); strip.addEventListener('touchstart', () => mref.m.stop(), { passive: true }); }
  mref.m.jump(strip.scrollLeft); mref.m.to(to, 'smooth');
}

/* ───────── тренеры: портрет в скруглённом окне, имя, роль, стаж, звание ───────── */
/** Должность одной строкой: «Тренер по боксу». Полная — на странице тренера */
export const craft = t => {
  if (t.badge) return t.badge;
  const r = cap((t.role || '').split(/[;:,]| — /)[0].trim().replace(/^Персональный тренер/, 'Тренер'));
  if (r !== 'Тренер') return r;
  const ti = String(t.titles || '').split(/[;.]/)[0].trim();
  return ti && ti.length <= 26 ? ti : r;
};
function trainerGrid(list) {
  return `<div class="bk-tg">${list.map(t => `<button class="bk-tc" data-act="trainer" data-id="${esc(t.id)}">
      <span class="bk-tc-ph">${photo(t.photo, t.name, '', false)}${awayTill(t) ? `<i class="glass on-photo">${esc(awayText(t))}</i>` : ''}</span>
      <b>${esc(t.name)}</b><span>${esc(craft(t))}</span>${t.experience ? `<span>${esc(cap(expShort(t)))}</span>` : ''}
    </button>`).join('')}</div>`;
}
/** Выбор клуба: одна строка-кнопка, список клубов — в листе */
const clubSel = (label, act, head) => `<button class="bk-sel tap ${head ? 't-head' : ''}" data-act="${act}">${esc(label)}${icon('down')}</button>`;
async function pickClub(list, sel, title = 'Клуб') {
  const id = await actionSheet({ title, items: list.map(c => ({ id: c.id, title: esc(c.short), icon: c.id === sel ? 'check' : '<span class="row-ic"></span>' })), cancel: 'Закрыть' });
  return id && id !== sel ? id : null;
}
const openTrainer = b => { const ph = $('.bk-tc-ph', b) || b; haptic('light'); nav.push('trainer', { id: b.dataset.id }, { from: ph }); };
/** «Мои записи» вырастают из того, что нажали */
const openBookings = from => (from ? nav.push('bookings', {}, { from }) : go('bookings'));
/** Полоса экрана из стопки узнаёт, прокручен ли экран, только после вставки в документ */
const chrome = ctx => requestAnimationFrame(() => ctx.scroller()?.dispatchEvent(new Event('scroll')));

/* ───────── вкладка «Запись»: тренеры и групповые занятия. go('book:trainers') и go('book:classes') открывают нужный раздел ───────── */
route('book', arg => {
  if (arg === 'trainers' || arg === 'classes') { UI.seg = arg; if (arg === 'classes') UI.day = today(); saveUI(); }
  try { nav.popToRoot(); nav.tab('book'); } catch (e) { console.warn(e); }
});
screen('book', ctx => {
  let shown = true, dirty = false, segCtl = null, lastSide = side(), byKey = new Map();
  const mref = {};
  const women = () => side() === 'women';
  const view = {
    get seg() { return women() && hasClasses() ? (UI.seg || 'classes') : 'trainers'; },
    get day() { const t = today(), d = UI.day; return d && d >= t && daysBetween(t, d) < 14 ? d : t; },
    get club() { return UI.club && clubsWithClasses().some(c => c.id === UI.club) ? UI.club : 'all'; },
    get tclub() { const cs = trainerClubs(); return cs.some(c => c.id === UI.tclub) ? UI.tclub : (cs[0]?.id || myClub().id); },
  };
  const days = () => Array.from({ length: 14 }, (_, i) => iso(addDays(today(), i)));
  const clsOn = d => classesOn(d, { clubId: view.club === 'all' ? null : view.club });
  const nextWithClasses = from => { for (let i = 0; i < 21; i++) { const d = iso(addDays(from, i)); const xs = clsOn(d).filter(c => !c.past); if (xs.length) return { d, c: xs[0] }; } return null; };

  /** Ближайшая запись — одна карточка с фигурой. Записей нет — ничего не говорим */
  function hero() {
    const b = view.seg === 'classes' && upcoming().filter(b => pend.get(b.id) !== 'cancel')[0]; if (!b) return '';
    if (b.kind !== 'pt' && b.date === view.day && (view.club === 'all' || view.club === b.clubId)) return '';      // оно уже видно в списке этого дня
    const day = b.kind === 'pt' ? [trainer(b.trainerId)?.name || b.trainer, 'ждёт подтверждения'].filter(Boolean).join(', ') : [club(b.clubId).short, b.wait ? waitLong(b.wait) : ''].filter(Boolean).join(', ');
    return `<button class="bk-next tap is-${b.kind === 'pt' ? 'face' : classLook(b.title).mood}" data-act="bookings"><span class="bk-next-t"><b>${esc(b.kind === 'pt' ? 'Тренировка с тренером' : b.title)}</b><span class="bk-next-w">${esc(`${dayWord(b.date)}, ${b.time}`)}</span><span>${esc(day)}</span></span>${b.kind === 'pt' ? faceFig(trainer(b.trainerId)) : classFig(b.title)}</button>`;
  }

  /** Карточка появляется и уходит над полосой дней, а полоса остаётся под пальцем: разницу забирает прокрутка */
  function paintHero(keep) {
    const h = $('[data-hero]', ctx.el), sc = $('.scroll', ctx.el);
    if (h) { const was = h.offsetHeight, y = sc.scrollTop; h.innerHTML = hero(); const d = h.offsetHeight - was; if (d && (keep || y > 0) && view.seg === 'classes') sc.scrollTop = Math.max(0, y + d); }
    const n = upcoming().filter(b => pend.get(b.id) !== 'cancel').length, i = $('.bk-n', ctx.el); if (i) { i.textContent = n || ''; i.hidden = !n; } }

  const clubLine = () => clubSel(view.club === 'all' ? 'Все клубы' : club(view.club).short, 'club', true);
  function classesPanel() {
    const mine = new Set(store.get().bookings.filter(b => pend.get(b.id) !== 'cancel').map(b => b.date));
    return `${clubsWithClasses().length > 1 ? `<div class="bk-pickc" data-clubsel>${clubLine()}</div>` : ''}
      <div class="bk-stick" data-stick>
        <div class="bk-days" data-scroll data-days>${dayCells(days(), view.day, { has: d => clsOn(d).length > 0, dot: d => mine.has(d) })}</div>
      </div>
      <div data-list></div>`;
  }
  /** «Показать понедельник, 28 декабря» — ближайший день с занятиями */
  const nextBtn = nx => (nx ? `<button class="btn btn-y" data-act="jump" data-d="${nx.d}">${esc(`Показать ${fmt.day(nx.d)}`)}</button>` : '');
  function listHTML() {
    const d = view.day, xs = clsOn(d), past = xs.filter(c => c.past), rest = xs.filter(c => !c.past), opt = { showClub: view.club === 'all' }; byKey = new Map(xs.map(c => [c.key, c]));
    const show = view.pastOpen ? xs : rest, all = show.length ? `<div class="bk-cls">${show.map(c => classRow(c, opt)).join('')}</div>` : '';
    return `<div class="sec bk-listw">${all}
      ${rest.length ? ''
        : `<div class="bk-empty">${classFig(past.length ? 'стретчинг' : 'баланс')}<b>${past.length && d === today() ? 'Сегодня занятий больше нет' : 'В этот день занятий нет'}</b>${nextBtn(nextWithClasses(addDays(d, 1)))}</div>`}
      <div class="bk-end">
        ${past.length ? `<button class="tap" data-act="past">${view.pastOpen ? 'Скрыть прошедшие' : 'Показать прошедшие'}</button>` : ''}
        ${DATA.SCHEDULE_NOTE ? '<button class="tap" data-act="about">Как устроено расписание</button>' : ''}
      </div></div>`;
  }
  function paintList(anim) { const l = $('[data-list]', ctx.el); if (!l) return; l.innerHTML = listHTML(); if (anim) { l.classList.remove('rise'); void l.offsetWidth; l.firstElementChild?.classList.add('bk-in'); } }
  function paintDots() {
    const mine = new Set(store.get().bookings.filter(b => pend.get(b.id) !== 'cancel').map(b => b.date));
    $$('.bk-day', ctx.el).forEach(b => { $('i', b).classList.toggle('is-on', mine.has(b.dataset.d)); b.classList.toggle('is-none', !clsOn(b.dataset.d).length); });
  }
  function trainersPanel() {
    const tc = view.tclub;
    return `<div class="sec bk-listw"><div class="bk-dh">${trainerClubs().length > 1 ? clubSel(club(tc).short, 'tclub', true) : '<h2 class="t-head">Тренеры</h2>'}</div>
      <div data-tgrid>${trainerGrid(trainersFor(tc))}</div></div>`;
  }
  function paintPanel(anim) {
    const p = $('[data-panel]', ctx.el); if (!p) return;
    painted = { seg: view.seg, day: view.day };
    p.innerHTML = view.seg === 'classes' ? classesPanel() : trainersPanel();
    if (view.seg === 'classes') { paintList(); requestAnimationFrame(() => centerDay($('[data-days]', ctx.el), true)); }
    if (anim) { p.classList.remove('bk-fade'); void p.offsetWidth; p.classList.add('bk-fade'); }
  }
  function paint() {
    lastSide = side();
    const n = upcoming().length, seg = women() && hasClasses();
    ctx.el.innerHTML = `<header class="tr-hd"><div class="tr-hd-r">${ctx.root ? '' : `<button class="ibtn" data-nav="back" aria-label="Назад">${icon('left')}</button>`}<h1 class="t-title">Запись</h1><span class="bar-sp"></span>
        <button class="ibtn" data-act="hub" aria-label="Клубы">${icon('pin')}</button>
        <button class="ibtn" data-act="bookings" aria-label="Мои записи">${icon('calendar-check')}<i class="bk-n" ${n ? '' : 'hidden'}>${n || ''}</i></button></div>
      ${seg ? '<div class="bk-segw"><div data-seg></div></div>' : ''}</header>
    <div class="scroll bk bk-root glow ${seg ? 'has-seg' : ''}">
      <div class="bk-hero" data-hero>${hero()}</div>
      <div data-panel></div>
    </div>`;
    const sh = $('[data-seg]', ctx.el);
    if (sh) segCtl = segmented(sh, [{ id: 'classes', label: 'Занятия' }, { id: 'trainers', label: 'Тренеры' }], view.seg, v => { UI.seg = v; saveUI(); paintPanel(true); paintHero(); });
    paintPanel();
    const sc = $('.scroll', ctx.el);
    sc.addEventListener('scroll', () => { const s = $('[data-stick]', ctx.el); if (s) s.classList.toggle('is-stuck', s.getBoundingClientRect().top <= ($('.tr-hd', ctx.el)?.getBoundingClientRect().bottom || 0) + 8 && sc.scrollTop > 6); }, { passive: true });
  }
  /** Список с начала: первая карточка сразу под полосой дней */
  function toList() {
    const sc = $('.scroll', ctx.el), stick = $('[data-stick]', ctx.el); if (!stick) return;
    const top = $('[data-list]', ctx.el).offsetTop - stick.offsetHeight - $('.tr-hd', ctx.el).offsetHeight + 10;
    if (sc.scrollTop > top) sc.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }
  function selectDay(d, { scrollTo } = {}) {
    UI.day = d; view.pastOpen = false; saveUI(); haptic('select'); painted.day = d;
    $$('.bk-day', ctx.el).forEach(b => b.classList.toggle('is-on', b.dataset.d === d));
    centerDay($('[data-days]', ctx.el), false, mref);
    paintList(true); paintHero(true);
    const sc = $('.scroll', ctx.el); toList();
    if (scrollTo) requestAnimationFrame(() => { const r = $(`[data-row="${CSS.escape(scrollTo)}"]`, ctx.el); if (r) { const y = r.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 200; sc.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); r.classList.add('is-flash'); setTimeout(() => r.classList.remove('is-flash'), 1400); } });
  }

  /** вид поменяли снаружи (из «Моих записей»): сегмент и день */
  let painted = { seg: null, day: null };
  function sync() {
    if (side() !== lastSide) { paint(); return true; }
    if (painted.seg !== view.seg || (view.seg === 'classes' && painted.day !== view.day)) { segCtl?.set(view.seg); paintPanel(); paintHero(); return true; }
    return false;
  }
  paint();
  const update = () => {
    if (side() !== lastSide) return paint();
    paintHero();
    if (view.seg === 'classes') { paintDots(); const sc = $('.scroll', ctx.el), y = sc?.scrollTop; paintList(); if (sc) sc.scrollTop = y; }
  };
  const off = store.sub(() => { if (shown) update(); else dirty = true; });
  const tick = setInterval(() => { if (shown && document.visibilityState === 'visible') paintHero(); }, 60000);
  ctx.acts({
    bookings: b => openBookings(b),
    hub: () => go('club'),
    day: b => { if (b.classList.contains('is-on')) return; selectDay(b.dataset.d); },
    jump: b => { if (UI.seg !== 'classes' && segCtl) { UI.seg = 'classes'; segCtl.set('classes'); paintPanel(); } $$('.bk-day', ctx.el).length && selectDay(b.dataset.d, { scrollTo: b.dataset.key }); },
    club: async () => { const id = await pickClub([{ id: 'all', short: 'Все клубы' }, ...clubsWithClasses()], view.club); if (!id) return; UI.club = id; saveUI(); $('[data-clubsel]', ctx.el).innerHTML = clubLine(); paintDots(); paintList(true); paintHero(true); },
    tclub: async () => { const id = await pickClub(trainerClubs(), view.tclub); if (!id) return; UI.tclub = id; saveUI(); paintPanel(true); },
    about: async () => { const guest = !classesFree(); if (await actionSheet({ title: 'Как устроено расписание', note: esc(typo(DATA.SCHEDULE_NOTE)), items: guest ? [{ id: 'buy', title: 'Выбрать абонемент', icon: 'ticket' }] : [], cancel: 'Понятно' }) === 'buy') go('buy'); },
    cl: b => tapClass(byKey.get(b.dataset.key)),
    cinfo: b => { haptic('select'); openClass(byKey.get(b.dataset.key)); },
    trainer: openTrainer,
    past: () => { view.pastOpen = !view.pastOpen; haptic('select'); paintList(true); toList(); },
  });
  return {
    show() { shown = true; segCtl?.relayout(); if (!sync() && dirty) update(); dirty = false; },
    hide() { shown = false; },
    again() { if (!sync() && view.seg === 'classes' && view.day !== today()) selectDay(today()); },
    destroy() { off(); clearInterval(tick); },
  };
});

/* ───────── все тренеры клуба (из клуба, с главного экрана) ───────── */
screen('trainers', ctx => {
  const cs = trainerClubs();
  let sel = cs.some(c => c.id === ctx.params.clubId) ? ctx.params.clubId : (cs.some(c => c.id === myClub().id) ? myClub().id : cs[0]?.id);
  const body = () => `<div class="sec bk-listw">${cs.length > 1 ? `<div class="bk-dh">${clubSel(club(sel).short, 'tclub', true)}</div>` : ''}<div data-tgrid>${trainerGrid(trainersFor(sel))}</div></div>`;
  ctx.el.innerHTML = page({ title: 'Тренеры', body: `<div data-body>${body()}</div>` });
  chrome(ctx);
  ctx.acts({
    tclub: async () => { const id = await pickClub(cs, sel); if (!id) return; sel = id; const p = $('[data-body]', ctx.el); p.innerHTML = body(); p.classList.remove('bk-fade'); void p.offsetWidth; p.classList.add('bk-fade'); },
    trainer: openTrainer,
  });
  return {};
});
route('trainers', arg => nav.push('trainers', { clubId: arg }));

/* ───────── тренер ───────── */
function firstFree(tid, from = 0, n = 7) { for (let i = from; i < n; i++) { const d = iso(addDays(today(), i)), xs = ptSlots(tid, d).filter(s => s.free); if (xs.length) return { d, xs }; } return null; }
/** Групповые занятия, которые ведёт тренер (по имени в расписании своего клуба, только если имя в клубе одно) */
function classesBy(t) {
  if (t.side !== 'women' || side() !== 'women') return [];
  const same = trainersFor(t.clubId).filter(x => x.name === t.name).length; if (same !== 1) return [];
  const out = []; for (let i = 0; i < 7 && out.length < 3; i++) out.push(...classesOn(addDays(today(), i), { clubId: t.clubId }).filter(c => !c.past && c.trainer === t.name));
  return out.slice(0, 3);
}
screen('trainer', ctx => {
  const t = trainer(ctx.params.id);
  if (!t) { ctx.el.innerHTML = page({ title: 'Тренер', body: `<div class="sec"><p class="t-call c-2">Этого тренера больше нет в списке клуба.</p><button class="btn btn-line" data-act="all" style="margin-top:16px">Все тренеры</button></div>` }); ctx.acts({ all: () => go('trainers') }); return {}; }
  const c = club(t.clubId);
  let byKey = new Map();
  const mineBlock = () => {
    const bs = upcoming().filter(b => b.kind === 'pt' && b.trainerId === t.id && pend.get(b.id) !== 'cancel');
    if (!bs.length) return '';
    return `<div class="sec"><div class="sec-h"><h2 class="t-head">Ваши заявки</h2></div>${group(bs.map(b => row({ ic: 'clock', title: `${dayTitle(b.date)}, ${b.time}`, sub: 'Ждёт подтверждения тренера', act: 'bk', chev: true, data: `data-id="${esc(b.id)}"` })))}</div>`;
  };
  const slotsBlock = () => {
    const f = firstFree(t.id); if (!f) return '';
    return `<div class="sec"><div class="bk-dh"><h2 class="t-head">${esc(`Свободно ${whenDay(f.d)}`)}</h2><button class="bk-sel tap" data-act="pt">Другой день${icon('right')}</button></div>
      <div class="bk-slots">${f.xs.slice(0, 8).map(s => `<button class="bk-slot" data-act="slot" data-d="${f.d}" data-t="${s.time}">${s.time}</button>`).join('')}</div></div>`;
  };
  const groupBlock = () => {
    const xs = classesBy(t); xs.forEach(x => byKey.set(x.key, x));
    if (!xs.length) return '';
    return `<div class="sec"><div class="sec-h"><h2 class="t-head">Групповые занятия</h2></div><div class="bk-cls">${xs.map(x => classRow(x, { when: dayTitle(x.date) })).join('')}</div></div>`;
  };
  const specs = (t.specializations || []).filter(Boolean), short = craft(t), full = (t.role || '').trim();
  const P = s => `<p>${esc(typo(s))}</p>`, lines = s => String(s).split(/;\s*/).filter(Boolean).map(x => P(cap(x.trim()))).join('');
  const body = `
    <div class="tr-ph">${photo(t.photo, t.name, '', false)}</div>
    <div class="large tr-name"><h1 class="t-title">${esc(t.name)}</h1><p class="t-call c-2">${esc([short, t.experience ? expShort(t) : ''].filter(Boolean).join(', '))}</p></div>
    <div data-mine>${mineBlock()}</div>
    <div data-slots>${slotsBlock()}</div>
    <div data-group>${groupBlock()}</div>
    <div class="sec"><div class="group">
      ${row({ title: c.short, value: cap(hallName(t.clubId, t.hallId)), act: 'club', chev: true })}
      ${specs.length ? fold('С чем работает', '', specs.map(P).join('')) : ''}
      ${(() => { const about = [t.badge && !full.toLowerCase().startsWith(t.badge.toLowerCase()) ? t.badge : '', full !== short && full !== 'Тренер' ? full : '', t.titles !== short ? t.titles : '', t.about].filter(Boolean); return about.length ? fold('О тренере', '', about.map(lines).join('')) : ''; })()}
      ${t.education ? fold('Образование', '', lines(t.education)) : ''}
    </div></div>`;
  ctx.el.innerHTML = page({ title: '', body, cls: 'tr-pg', foot: awayTill(t) ? `<p class="t-call c-2 tr-away">${esc(awayText(t))}${awayTill(t) > '9000' ? '' : '. Записаться можно на дни после возвращения'}</p>` : `<button class="btn btn-y" data-act="pt">Записаться на тренировку</button>` });
  ctx.el.classList.add('has-foot');
  ctx.title(t.name); chrome(ctx);
  // портрет ушёл вверх, имя подходит под кнопку «назад»: полоса становится сплошной раньше, чем они встретятся
  ctx.scroller()?.addEventListener('scroll', e => { const ph = $('.tr-ph', ctx.el); ctx.el.classList.toggle('is-past', ph.offsetTop + ph.offsetHeight - e.target.scrollTop < $('.bar', ctx.el).offsetHeight + 24); }, { passive: true });
  const off = store.sub(() => { $('[data-mine]', ctx.el).innerHTML = mineBlock(); $('[data-slots]', ctx.el).innerHTML = slotsBlock(); byKey = new Map(); $('[data-group]', ctx.el).innerHTML = groupBlock(); });
  ctx.acts({
    pt: () => openPT(t),
    slot: b => openPT(t, { date: b.dataset.d, time: b.dataset.t }),
    club: () => go('club:' + t.clubId),
    bk: b => { const x = store.get().bookings.find(y => y.id === b.dataset.id); if (x) bookingMenu(x); },
    cl: b => tapClass(byKey.get(b.dataset.key)),
    cinfo: b => { haptic('select'); openClass(byKey.get(b.dataset.key), { onTrainer: t.id }); },
  });
  return { destroy() { off(); } };
});

/* ───────── лист «Записаться на тренировку»: день, час, заявка, подтверждение ───────── */
export function openPT(t, preset) {
  const days = Array.from({ length: 7 }, (_, i) => iso(addDays(today(), i)));
  const ff = firstFree(t.id);
  const d0 = preset?.date || ptDraft[t.id]?.date;
  const st = { date: d0 && days.includes(d0) ? d0 : (ff?.d || days[0]), time: preset?.time || ptDraft[t.id]?.time || null, busy: false, done: false };
  let offNet = null;
  const s = openSheet({
    detents: ['auto'], className: 'bk-pt',
    render(ctx) {
      const paint = () => {
        if (st.done) return;
        const slots = ptSlots(t.id, st.date), free = slots.filter(x => x.free);
        if (st.time && !free.some(x => x.time === st.time)) st.time = null;
        const parts = [['Утро', x => +x.time.slice(0, 2) < 12], ['День', x => { const h = +x.time.slice(0, 2); return h >= 12 && h < 17; }], ['Вечер', x => +x.time.slice(0, 2) >= 17]];
        const grid = slots.length ? parts.map(([name, f]) => { const xs = slots.filter(f); return xs.length ? `<div class="bk-part"><h3>${name}</h3><div class="bk-slots">${xs.map(x => `<button class="bk-slot ${x.free ? '' : 'is-busy'} ${x.time === st.time ? 'is-on' : ''}" data-act="time" data-t="${x.time}" ${x.free ? '' : 'aria-disabled="true"'}>${x.time}</button>`).join('')}</div></div>` : ''; }).join('')
          : `<p class="t-call c-2 bk-noslot">${esc(typo('В этот день записаться нельзя. Выберите другой день.'))}</p>`;
        const off = !online();
        ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Когда вам удобно</h2><p class="t-foot c-2" style="margin-top:4px">${esc(`${t.name}, ${club(t.clubId).short}, ${hallName(t.clubId, t.hallId)}`)}</p></div>
          <div class="sheet-body">
            <div class="bk-days bk-days-s" data-scroll data-days>${dayCells(days, st.date, { has: d => ptSlots(t.id, d).some(x => x.free) })}</div>
            ${grid}
          </div>
          <div class="sheet-foot">
            <div class="bk-pick"><b>${st.time ? esc(`${dayTitle(st.date)}, ${st.time}`) : 'Выберите время'}</b><span>${esc(typo(off ? 'Нет сети. Выбор сохранили: отправьте заявку, когда сеть появится' : 'Стоимость назовёт тренер, когда подтвердит время'))}</span></div>
            <button class="btn btn-y" data-act="send" ${st.time && !st.busy && !off ? '' : 'disabled'}>${st.busy ? 'Отправляем' : 'Отправить заявку'}</button>
          </div>`;
        requestAnimationFrame(() => centerDay($('[data-days]', ctx.el), true));
      };
      const done = () => {
        ctx.el.innerHTML = `<div class="sheet-body bk-done">
            <span class="bk-done-ic">${icon('check')}</span>
            <h2 class="t-title2">Заявка у тренера</h2>
            <p class="bk-done-when">${esc(`${dayTitle(st.date)}, ${st.time}`)}</p>
            <p class="t-call c-2">${esc(typo(`${t.name} посмотрит заявку, подтвердит время и назовёт стоимость. Ответ придёт в уведомления. Запись уже видна в «Моих записях» и на главном экране.`))}</p>
          </div>
          <div class="sheet-foot"><button class="btn btn-y" data-act="ok">Готово</button><button class="btn btn-quiet" data-act="mine">Мои записи</button></div>`;
      };
      paint();
      acts(ctx.el, {
        day: b => { if (b.classList.contains('is-on')) return; haptic('select'); st.date = b.dataset.d; st.time = null; ptDraft[t.id] = { date: st.date, time: null }; const sl = $('[data-days]', ctx.el)?.scrollLeft; paint(); const ds = $('[data-days]', ctx.el); if (ds) { ds.scrollLeft = sl; requestAnimationFrame(() => centerDay(ds, false, {})); } ctx.refresh(); },
        time: b => { if (b.getAttribute('aria-disabled') === 'true') { haptic('warning'); return; } haptic('select'); st.time = b.dataset.t; ptDraft[t.id] = { date: st.date, time: st.time }; const sl = $('[data-days]', ctx.el)?.scrollLeft, bs = $('.sheet-body', ctx.el)?.scrollTop; paint(); const ds = $('[data-days]', ctx.el); if (ds) requestAnimationFrame(() => { ds.scrollLeft = sl; }); const bb = $('.sheet-body', ctx.el); if (bb) bb.scrollTop = bs; },
        send: async () => {
          if (!st.time || st.busy) return;
          if (!online()) { haptic('warning'); paint(); return; }
          st.busy = true; paint();
          await backend.bookPT({ trainer: t, date: st.date, time: st.time });
          delete ptDraft[t.id];
          st.busy = false; st.done = true; haptic('success'); done(); ctx.refresh();
        },
        ok: () => ctx.close('done'),
        mine: () => { ctx.close('mine'); setTimeout(() => openBookings($('.foot .btn-y', nav.top()?.el || document)), 160); },
      });
      const net = () => { if (!st.done) { const bs = $('.sheet-body', ctx.el)?.scrollTop; paint(); const bb = $('.sheet-body', ctx.el); if (bb) bb.scrollTop = bs; } };
      addEventListener('online', net); addEventListener('offline', net);
      offNet = () => { removeEventListener('online', net); removeEventListener('offline', net); };
      return () => offNet?.();
    },
  });
  return s;
}

/* ───────── мои записи ───────── */
screen('bookings', ctx => {
  const body = () => {
    const bs = upcoming().filter(b => pend.get(b.id) !== 'cancel');
    if (!bs.length) {
      const cls = classesSide();
      return `<div class="sec bk-none"><p class="t-call c-2">Записей пока нет</p>
        ${cls ? `<button class="btn btn-y" data-act="sched">Открыть расписание</button><button class="btn btn-quiet" data-act="trainers">Выбрать тренера</button>` : `<button class="btn btn-y" data-act="trainers">Выбрать тренера</button>`}</div>`;
    }
    const byDay = new Map(); bs.forEach(b => { if (!byDay.has(b.date)) byDay.set(b.date, []); byDay.get(b.date).push(b); });
    return [...byDay].map(([d, xs]) => `<div class="sec bk-bd"><div class="sec-h"><h2 class="t-head">${esc(dayTitle(d))}</h2></div>
      <div class="bk-bl">${xs.map(b => {
        const sg = store.get().single, need = b.kind !== 'pt' && foreign(b) && !(sg && sg.clubId === b.clubId && sg.date === b.date);
        const stTxt = [b.kind === 'pt' ? 'Ждёт подтверждения' : b.wait ? cap(waitLong(b.wait)) : '', need ? 'Нужно разовое посещение' : ''].filter(Boolean).join('. ');
        return `<div class="bk-sw" data-id="${esc(b.id)}"><button class="bk-sw-x" data-act="cancel" data-id="${esc(b.id)}" tabindex="-1">${icon('x-circle')}<span>Отменить</span></button>
          <div class="bk-b" data-act="menu" data-id="${esc(b.id)}">
            ${b.kind === 'pt' ? faceFig(trainer(b.trainerId)) : classFig(b.title)}
            <span class="bk-cl-main"><b class="bk-cl-time">${esc(b.time)}</b><b>${esc(b.kind === 'pt' ? 'Тренировка' : b.title)}</b><span>${esc([b.trainer, club(b.clubId).short].filter(Boolean).join(', '))}</span>${stTxt ? `<span><em>${esc(stTxt)}</em></span>` : ''}</span>
            ${icon('dots')}
          </div></div>`;
      }).join('')}</div></div>`).join('');
  };
  ctx.el.innerHTML = page({ title: 'Мои записи', body: `<div data-body>${body()}</div>` });
  chrome(ctx);
  let opened = null;
  const closeOpen = () => { if (opened) { opened.m.to(0, 'snap'); opened.el.classList.remove('is-open'); opened = null; } };
  function wire() {
    $$('.bk-sw', ctx.el).forEach(w => {
      const card = $('.bk-b', w), m = motion(0, v => { card.style.transform = `translate3d(${v}px,0,0)`; w.style.setProperty('--sw', Math.min(1, -v / 96).toFixed(3)); });
      const rec = { el: w, m }; let x0 = 0;
      pan(card, {
        axis: 'x',
        lock: (dx, dy) => Math.abs(dx) > Math.abs(dy) * 1.2,
        start() { if (opened && opened !== rec) closeOpen(); x0 = m.value; m.stop(); w.classList.add('is-drag'); },
        move(i) { let v = x0 + i.dx; if (v > 0) v = v * .2; if (v < -96) v = -96 + (v + 96) * .35; m.set(v); },
        end(i) {
          w.classList.remove('is-drag');
          const to = m.value + i.vx * .12;
          if (to < -150) { haptic('medium'); m.to(-w.offsetWidth, 'flick', { velocity: i.vx }); const b = store.get().bookings.find(x => x.id === w.dataset.id); if (b) cancelBooking(b); opened = null; return; }
          if (to < -48) { m.to(-96, 'follow', { velocity: i.vx }); w.classList.add('is-open'); opened = rec; haptic('select'); } else { m.to(0, 'follow', { velocity: i.vx }); w.classList.remove('is-open'); if (opened === rec) opened = null; }
        },
      });
    });
  }
  const repaint = () => { opened = null; const sc = ctx.scroller(), y = sc.scrollTop; $('[data-body]', ctx.el).innerHTML = body(); sc.scrollTop = y; wire(); };
  wire();
  const off = store.sub(repaint);
  ctx.acts({
    menu: b => { if (opened) return closeOpen(); const x = store.get().bookings.find(y => y.id === b.dataset.id); if (x) bookingMenu(x); },
    cancel: b => { const x = store.get().bookings.find(y => y.id === b.dataset.id); opened = null; if (x) cancelBooking(x); },
    sched: () => { UI.seg = 'classes'; UI.day = today(); saveUI(); go('book'); },
    trainers: () => { if (side() === 'women' && hasClasses()) { UI.seg = 'trainers'; saveUI(); go('book'); } else go('trainers'); },
  });
  return { destroy() { off(); } };
});
