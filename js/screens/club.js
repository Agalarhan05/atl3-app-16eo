// «Клуб»: всё про клуб в одном месте — мой клуб, тренеры и групповые занятия (ведут во вкладку «Запись»), клубы и карта,
// абонемент и запас по нему, счёт, связь с клубом, новости. Открывается поверх: с «Сегодня», из шапки «Записи», из профиля.
// В первой версии, где запись закрыта, это четвёртая вкладка дока (тогда экран — корень, без «назад»).
// Адрес go('club') — этот экран; go('club:mirkato') — страница клуба на карте (оба объявлены в clubs.js).
import { screen, nav } from '../core/nav.js';
import { $, esc, count, plural, fmt, iso, typo, addDays } from '../core/dom.js';
import { icon, photo } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { toast } from '../core/sheet.js';
import { store, me, side, myClub, clubs, club, membership, access, hallStatus, statusLine, loadToday, loadWord, hallLabel, now, untilWord, nextBooking, upcoming, clubHero, trainersFor, news, hasClasses, classesOn, unread } from '../data/model.js';
import { go } from './routes.js';
import { outageLine } from './status.js';
import { accountLine } from './account.js';
import { has } from '../data/features.js';

const days = n => plural(n, 'день', 'дня', 'дней');
const T = s => esc(typo(s));

/** Мой клуб: фото, открыт ли, загруженность сейчас. Касание — страница клуба на карте */
function hero(c, st, ld) {
  const state = st.open ? `Открыт ${untilWord(st.closeAt)}` : statusLine(c.id);
  const load = st.open && ld.now != null && has('crowd') ? `сейчас ${loadWord(ld.now)}` : '';
  return `<section class="sec ch-first"><button class="ch-hero tap" data-act="club">
    <span class="ch-hero-ph">${photo(clubHero(c.id), '', '', false)}</span>
    <span class="ch-hero-t"><b>${esc(c.short)}</b><span>${T(`${hallLabel(c.id)} · ${state.charAt(0).toLowerCase() + state.slice(1)}`)}</span></span>
    ${load ? `<span class="ch-hero-ld"><i></i>${T(load)}</span>` : ''}
    <span class="ch-hero-go">${icon('right')}</span>
  </button></section>`;
}

/** Ближайшее занятие своей стороны на три дня вперёд */
function nextClass(sd) {
  if (!hasClasses(sd)) return null;
  for (let i = 0; i < 3; i++) { const c1 = classesOn(new Date(now().getTime() + i * 864e5), { sd }).find(x => !x.past && x.left > 0); if (c1) return c1; }
  return null;
}

function tiles(m, c, sd) {
  const t = (act, g, title, sub, cls = '') => `<button class="ch-tile tap ${cls}" data-act="${act}">${g}<span class="ch-tile-t"><b>${esc(title)}</b><em>${T(sub)}</em></span></button>`;
  const ic = n => `<i>${icon(n)}</i>`;
  const out = [];
  if (has('booking')) {
    // тренеры и групповые — первыми и крупно: это то, чем клуб живёт
    const ts = trainersFor(m ? m.clubId : c.id, sd), ph = ts.filter(x => x.photo).slice(0, 3);
    const faces = ph.length ? `<span class="ch-faces">${ph.map(x => `<span>${photo(x.photo, x.name)}</span>`).join('')}${ts.length > ph.length ? `<em>+${ts.length - ph.length}</em>` : ''}</span>` : ic('users');
    out.push(t('trainers', faces, 'Тренеры', ts.length ? `${ts.length} ${plural(ts.length, 'тренер', 'тренера', 'тренеров')} в вашем клубе` : 'Запись на удобное время', 'is-big'));
    if (hasClasses(sd)) { const c1 = nextClass(sd); out.push(t('classes', ic('calendar'), 'Групповые занятия', c1 ? `${fmt.rel(c1.date)} в ${c1.time}: ${c1.title}` : 'Расписание на две недели', 'is-big')); }
  }
  out.push(t('clubs', ic('map'), 'Клубы и карта', `${count(clubs().length, 'клуб', 'клуба', 'клубов')}: часы и маршрут`));
  if (has('membership')) {
    out.push(!m ? t('buy', ic('idcard'), 'Абонемент', 'Выбрать и оформить')
      : t('mem', ic('idcard'), 'Абонемент', m.state === 'expired' ? `закончился ${fmt.day(m.end)}` : m.state === 'frozen' ? `на паузе по ${fmt.day(m.frozenLast)}` : m.state === 'planned' ? `начнётся ${fmt.day(m.start)}` : `${m.left} ${days(m.left)}, до ${fmt.day(m.end)}`, m.state === 'soon' || m.state === 'expired' ? 'is-warn' : ''));
  }
  const nb = has('booking') ? nextBooking() : null, n = nb ? upcoming().length : 0;
  return `<section class="sec"><div class="ch-tiles ${out.length % 2 ? 'is-odd' : ''}">${out.join('')}</div>
    ${nb ? `<button class="nextb tap ch-nextb" data-act="bookings"><span class="nextb-d"><b>${esc(nb.time)}</b><span>${esc(fmt.rel(nb.date))}</span></span><span class="nextb-t"><b>${n > 1 ? `Вы записаны, записей: ${n}` : 'Вы записаны'}</b><span>${esc([nb.title, nb.trainer].filter(Boolean).join(', '))}</span></span>${icon('right', 'row-ch')}</button>` : ''}</section>`;
}

/** Запас по абонементу — те же действия, что на «Сегодня» */
function pockets(m) {
  if (!m || m.state === 'expired') return '';
  const p = (act, ic, label, sub, off) => `<button class="act ${off ? 'is-off' : ''}" data-act="${act}"><i>${icon(ic)}</i><span>${label}</span><em>${sub}</em></button>`;
  const list = [
    has('freeze') ? (m.state === 'frozen' ? p('unfreeze', 'play', 'Снять паузу', `ещё ${m.frozenLeft} дн.`) : p('freeze', 'snow', 'Пауза', m.freezeLeft ? `${m.freezeLeft} дн.` : 'нет дней', !m.freezeLeft)) : '',
    has('guest') ? p('guest', 'user-plus', 'Гость', m.guestLeft ? `${m.guestLeft} ${plural(m.guestLeft, 'визит', 'визита', 'визитов')}` : 'нет визитов', !m.guestLeft) : '',
    has('cocktail') ? p('cocktail', 'glass', 'Коктейль', m.cocktailsLeft ? `осталось ${m.cocktailsLeft}` : 'закончились', !m.cocktailsLeft) : '',
    m.state === 'soon' ? p('payments', 'receipt', 'Платежи', 'история') : p('renew', 'refresh', 'Продлить', `до ${fmt.short(m.end)}`),
  ].filter(Boolean);
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">По абонементу</h2></div><div class="acts pockets">${list.join('')}</div></section>`;
}

/** Связь с клубом: замечание (со шкалой своего обращения), вопрос, поддержка */
function talk() {
  const rows = [];
  if (has('feedback')) {
    let items = []; try { items = JSON.parse(localStorage.getItem('atletica3.feedback') || '[]') || []; } catch { }
    const open = Array.isArray(items) ? items.filter(x => x && x.status !== 'done') : [], it = open[0];
    const step = it ? ({ wait: 0, sent: 1, seen: 2, work: 3 }[it.status] ?? 1) : -1, word = ['ждёт сети', 'отправлено', 'принято клубом', 'уже в работе'][step];
    rows.push(`<button class="row has-ic" data-act="${it ? 'feedbacks' : 'feedback'}"><span class="row-ic">${icon('flag')}</span><span class="row-main"><span class="row-t">${it ? (open.length > 1 ? `Обращения: ${open.length}` : 'Ваше замечание') : 'Замечание или предложение'}</span><span class="row-s">${T(it ? word : 'Управляющий клуба увидит сразу')}</span></span>${it ? `<span class="qsteps ch-steps" aria-hidden="true">${[1, 2, 3, 4].map(i => `<i class="${i <= step ? 'is-on' : ''} ${i === step ? 'is-now' : ''}"></i>`).join('')}</span>` : icon('right', 'row-ch')}</button>`);
  }
  if (has('ask')) rows.push(`<button class="row has-ic" data-act="ask"><span class="row-ic">${icon('chat')}</span><span class="row-main"><span class="row-t">Спросить клуб</span><span class="row-s">${T('Онлайн-помощник ответит сразу')}</span></span>${icon('right', 'row-ch')}</button>`);
  rows.push(`<button class="row has-ic" data-act="support"><span class="row-ic">${icon('headset')}</span><span class="row-main"><span class="row-t">Администратор</span><span class="row-s">${T('Позвонить или написать в клуб')}</span></span>${icon('right', 'row-ch')}</button>`);
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">Связь с клубом</h2></div><div class="group">${rows.join('')}</div></section>`;
}

function newsBlock() {
  if (!has('news')) return '';
  const ns = news().slice(0, 5); if (!ns.length) return '';
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">В клубе</h2></div>
    <div class="newsr" data-scroll>${ns.map(n => `<button class="newsc tap ${n.image ? '' : 'is-text'}" data-act="news" data-id="${esc(n.id)}"><span class="newsc-ph">${n.image ? photo(n.image, '') : `<em>${T(n.lede || n.title)}</em>`}</span><b>${esc(n.title)}</b><span>${esc(fmt.day(n.date))}</span></button>`).join('')}</div></section>`;
}

function render(ctx) {
  const m = membership(), c = myClub(), sd = side(), st = hallStatus(c.id), ld = loadToday(c.id), a = access(), og = has('status') ? outageLine() : '', acc = accountLine();
  const sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
  ctx.el.innerHTML = `<div class="scroll ch">
    <header class="ch-top ${ctx.root ? '' : 'is-over'}">${ctx.root ? '' : `<button class="ibtn" data-nav="back" aria-label="Назад">${icon('left')}</button>`}<h1 class="t-title">Клуб</h1><span class="bar-sp"></span>
      ${has('ask') ? `<button class="ibtn" data-act="ask" aria-label="Спросить клуб">${icon('chat')}</button>` : ''}
      <button class="ibtn bellb ${unread() ? 'has-dot' : ''}" data-bell data-act="notes" aria-label="Уведомления">${icon('bell')}</button></header>
    ${hero(c, st, ld)}
    ${og ? `<div class="sec ogl-sec">${og}</div>` : ''}
    ${tiles(m, c, sd)}
    ${!m && !a.ok ? `<div class="sec" style="margin-top:14px"><button class="btn btn-y" data-act="buy">${has('buy') ? 'Выбрать абонемент' : 'Оформить абонемент'}</button></div>` : ''}
    ${talk()}
    ${pockets(m)}
    ${acc ? `<section class="sec" style="margin-top:20px">${acc}</section>` : ''}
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
    club: () => go('club:' + myClub().id), clubs: () => go('clubs'), classes: () => go('book:classes'), bookings: () => go('bookings'), trainers: () => go('book:trainers'),
    mem: () => nav.push('membership'), buy: () => go('buy'), renew: () => go('renew'), payments: () => go('payments'),
    freeze: b => (b.classList.contains('is-off') ? toast('Дни паузы закончились') : go('freeze')), unfreeze: () => go('unfreeze'),
    guest: b => (b.classList.contains('is-off') ? toast('Гостевые визиты закончились') : go('guest')), cocktail: b => (b.classList.contains('is-off') ? toast('Коктейли по абонементу закончились') : go('cocktail')),
    account: () => go('account'), topup: () => go('topup'), due: () => go('due'),
    feedback: () => go('feedback'), feedbacks: () => go('feedbacks'), ask: () => go('ask'), support: () => go('support'), notes: () => go('notes'),
    news: b => go('news:' + b.dataset.id), outage: () => go('outage'),
  });
  return {
    show() { shown = true; if (dirty) dirty = false; paint(); },      // обращения лежат вне общего хранилища: при возврате перечитываем
    hide() { shown = false; },
    destroy() { off(); clearInterval(tick); },
  };
});
