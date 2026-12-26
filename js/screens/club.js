// «Клуб»: всё про клуб в одном месте — фото зала, тренеры и занятия, клубы на карте, абонемент и счёт, связь, новости.
// Строка = название и значение; пояснений нет, подробности открываются касанием. Пауза, гости и коктейли — в «Абонементе» и на «Сегодня».
// Открывается поверх: с «Сегодня», из шапки «Записи», из профиля. В первой версии, где запись закрыта, это вкладка дока (тогда экран — корень, без «назад»).
// Адрес go('club') — этот экран; go('club:mirkato') — страница клуба на карте (оба объявлены в clubs.js).
import { screen, nav } from '../core/nav.js';
import { esc, fmt, typo, rub, plural, cap } from '../core/dom.js';
import { icon, photo, row, group, page } from '../core/ui.js';
import { actionSheet } from '../core/sheet.js';
import { store, side, myClub, clubs, membership, access, hallStatus, statusLine, loadToday, loadWord, now, untilWord, nextBooking, upcoming, clubHero, trainersFor, hasClasses, classesOn, club, unread, balance } from '../data/model.js';
import { go } from './routes.js';
import { outageLine } from './status.js';
import { accountLine } from './account.js';
import { newsBlock } from './today.js';
import { has } from '../data/features.js';

const T = s => esc(typo(s));

/** Мой клуб — предмет-герой экрана. Касание — страница клуба на карте */
function hero(c, st, ld) {
  const load = st.open && ld.now != null && has('crowd') ? `, сейчас ${loadWord(ld.now)}` : '';
  return `<section class="sec ch-first"><button class="hallb ch-hero tap" data-act="club">${photo(clubHero(c.id), '', '', false)}
    <span><b>${esc(c.short)}</b><em>${T((st.open ? `Открыт ${untilWord(st.closeAt)}` : statusLine(c.id)) + load)}</em></span><i class="ch-go glass on-photo">${icon('right')}</i></button></section>`;
}

/** Ближайшее занятие своей стороны на три дня вперёд */
function nextClass(sd) {
  for (let i = 0; i < 3; i++) { const c1 = classesOn(new Date(now().getTime() + i * 864e5), { sd }).find(x => !x.past && x.left > 0); if (c1) return c1; }
  return null;
}
const memWord = m => (m.state === 'expired' ? 'закончился' : m.state === 'frozen' ? 'на паузе' : m.state === 'planned' ? `с ${fmt.day(m.start)}` : `до ${fmt.day(m.end)}`);

function rows(m, c, sd) {
  const main = [], own = [];
  if (has('booking')) {
    // тренеры и групповые — первыми: это то, чем клуб живёт
    const ts = trainersFor(m ? m.clubId : c.id, sd), ph = ts.filter(x => x.photo).slice(0, 4);
    main.push(`<button class="row ch-tr" data-act="trainers"><span class="row-main"><span class="row-t">${ts.length ? `${ts.length} ${plural(ts.length, 'тренер', 'тренера', 'тренеров')}` : 'Тренеры'}</span></span><span class="ch-faces">${ph.map(x => `<span>${photo(x.photo, '')}</span>`).join('')}</span>${icon('right', 'row-ch')}</button>`);
    if (hasClasses(sd)) { const c1 = nextClass(sd); main.push(row({ title: 'Групповые занятия', value: c1 ? `${fmt.rel(c1.date)} в ${c1.time}` : '', act: 'classes', chev: true })); }
    const nb = nextBooking(); if (nb) main.push(row({ title: 'Мои записи', value: upcoming().length > 1 ? String(upcoming().length) : `${fmt.rel(nb.date)} в ${nb.time}`, act: 'bookings', chev: true }));
  }
  else if (has('timetable') && hasClasses(sd)) { const c1 = nextClass(sd); main.push(row({ title: 'Групповые занятия', value: c1 ? `${fmt.rel(c1.date)} в ${c1.time}` : '', act: 'timetable', chev: true })); }
  main.push(row({ title: 'Клубы на карте', value: String(clubs().length), act: 'clubs', chev: true }));
  if (has('membership') && m) own.push(row({ title: 'Абонемент', value: memWord(m), act: 'mem', chev: true }));
  if (has('account') && (m || balance())) own.push(row({ title: 'Счёт', value: rub(balance()), act: 'account', chev: true }));
  return `<section class="sec">${group(main)}</section>${own.length ? `<section class="sec ch-own">${group(own)}</section>` : ''}`;
}

/* ───────── связь с клубом: одна строка, выбор внутри ───────── */
const myOpen = () => { let xs = []; try { xs = JSON.parse(localStorage.getItem('atletica3.feedback') || '[]') || []; } catch { } return Array.isArray(xs) ? xs : []; };
export async function openTalk() {
  const items = [
    has('ask') && { id: 'ask', title: 'Спросить клуб', icon: 'chat' },
    has('feedback') && { id: 'feedback', title: 'Оставить отзыв', icon: 'flag' },
    has('feedback') && myOpen().length && { id: 'feedbacks', title: 'Мои обращения', icon: 'list' },
    { id: 'support', title: 'Администратор клуба', icon: 'headset' },
  ].filter(Boolean);
  if (items.length === 1) return go(items[0].id);
  const id = await actionSheet({ title: 'Связаться с клубом', items });
  if (id) go(id);
}
function talk() {
  const open = has('feedback') ? myOpen().filter(x => x && x.status !== 'done') : [], it = open[0], step = it ? ({ wait: 0, sent: 1, seen: 2, work: 3 }[it.status] ?? 1) : 0;
  return `<section class="sec ch-own">${group([
    it ? row({ title: open.length > 1 ? 'Мои обращения' : 'Мой отзыв клубу', act: 'feedbacks', chev: true, right: `<span class="qsteps" aria-label="${esc(['ждёт сети', 'отправлено', 'принято клубом', 'в работе'][step])}">${[1, 2, 3, 4].map(i => `<i class="${i <= step ? 'is-on' : ''} ${i === step ? 'is-now' : ''}"></i>`).join('')}</span>` }) : '',
    row({ title: 'Связаться', act: 'talk', chev: true }),
  ].filter(Boolean))}</section>`;
}

function render(ctx) {
  const m = membership(), c = myClub(), a = access(), og = has('status') ? outageLine() : '', debt = accountLine();
  const sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
  ctx.el.innerHTML = `<div class="scroll ch ${ctx.root ? 'glow' : ''}">
    <header class="ch-top ${ctx.root ? '' : 'is-over'}">${ctx.root ? '' : `<button class="ibtn" data-nav="back" aria-label="Назад">${icon('left')}</button>`}<h1 class="t-title">Клуб</h1><span class="bar-sp"></span>
      ${ctx.root ? `<button class="ibtn bellb ${unread() ? 'has-dot' : ''}" data-bell data-act="notes" aria-label="Уведомления">${icon('bell')}</button>` : ''}</header>
    ${hero(c, hallStatus(c.id), loadToday(c.id))}
    ${og ? `<div class="sec ogl-sec">${og}</div>` : ''}
    ${debt ? `<div class="sec ogl-sec">${debt}</div>` : ''}
    ${!m && !a.ok ? `<div class="sec ch-buy"><button class="btn btn-y" data-act="buy">${has('buy') ? 'Выбрать абонемент' : 'Оформить абонемент'}</button></div>` : ''}
    ${rows(m, c, side())}
    ${talk()}
    ${newsBlock()}
  </div>`;
  ctx.el.querySelector('.scroll').scrollTop = keep;
}

screen('club', ctx => {
  let shown = true, dirty = false;
  const paint = () => render(ctx);
  paint();
  const off = store.sub(() => { if (shown) paint(); else dirty = true; });
  const tick = setInterval(() => { if (shown && document.visibilityState === 'visible') paint(); }, 60000);
  ctx.acts({
    club: () => go('club:' + myClub().id), clubs: () => go('clubs'), classes: () => go('book:classes'), timetable: () => go('timetable'), bookings: () => go('bookings'), trainers: () => go('book:trainers'),
    mem: () => nav.push('membership'), buy: () => go('buy'), account: () => go('account'), due: () => go('due'), talk: () => openTalk(),
    feedbacks: () => go('feedbacks'), notes: () => go('notes'), news: b => go('news:' + b.dataset.id), outage: () => go('outage'),
  });
  return {
    show() { shown = true; if (dirty) dirty = false; paint(); },      // обращения лежат вне общего хранилища: при возврате перечитываем
    hide() { shown = false; },
    destroy() { off(); clearInterval(tick); },
  };
});

/* ───────── расписание занятий без записи: только смотреть. Нужно там, где запись закрыта (первая версия) ───────── */
screen('timetable', ctx => {
  const sd = side(), days = Array.from({ length: 7 }, (_, i) => new Date(now().getTime() + i * 864e5)).map(d => ({ d, xs: classesOn(d, { sd }).filter(x => !x.past) })).filter(x => x.xs.length);
  ctx.el.innerHTML = page({ title: 'Расписание', body: days.length ? days.map(({ d, xs }) => `<section class="sec"><div class="sec-h"><h2 class="t-head">${T(cap(fmt.rel(d)))}</h2></div>${group(xs.map(x => row({ title: x.title, sub: [x.trainer, club(x.clubId).short].filter(Boolean).join(', '), value: x.time })))}</section>`).join('') : `<p class="sec t-body c-2">${T('На этой неделе занятий нет')}</p>` });
});
