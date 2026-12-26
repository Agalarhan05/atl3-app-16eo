// «Вход и телефон»: почему код нельзя переслать, на каком телефоне открыт аккаунт, когда его можно сменить,
// кто и когда входил по вашему пропуску («это не я») и что делать, если телефон потерян.
import { screen, nav } from '../core/nav.js';
import { route } from './routes.js';
import { page, icon, row, group } from '../core/ui.js';
import { esc, typo, fmt, acts, plural, count } from '../core/dom.js';
import { openSheet, actionSheet, toast } from '../core/sheet.js';
import { haptic, openExternal } from '../core/platform.js';
import { store, myClub, club, visits, device, offlinePass, membership } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { fold } from './train-ui.js';
import * as backend from '../data/backend.mock.js';
import { needNet } from './membership.js';

const T = s => esc(typo(s));
const secs = `${RULES.passSec} ${plural(RULES.passSec, 'секунду', 'секунды', 'секунд')}`;
const manager = () => openExternal(myClub().whatsapp);

screen('entry', ctx => {
  const paint = () => {
    const d = device(), vs = visits().slice(0, 5), off = offlinePass();
    ctx.el.innerHTML = page({
      title: 'Вход и телефон', sub: '',
      body: `<div class="en">
        <section class="sec en-first">${group([
          row({ title: 'Пропуск на этом телефоне', value: off.ok ? 'работает' : 'нужна сеть' }),
          row({ title: d.canChange ? 'Сменить телефон' : typo(`Сменить телефон можно с ${fmt.day(d.next)}`), act: 'swap', chev: true }),
          row({ title: 'Телефон потерян или украден', act: 'lost', chev: true }),
        ])}</section>
        ${membership() && vs.length ? `<section class="sec"><div class="sec-h"><h2 class="t-head">Последние входы</h2></div>${group(vs.map(v => row({ title: `${fmt.day(v.t)}, ${fmt.time(v.t)}`, value: v.disputed ? 'проверяем' : club(v.clubId).short, act: v.disputed ? '' : 'notme', chev: !v.disputed, data: `data-t="${esc(v.t)}"` })))}</section>` : ''}
        <section class="sec">${group([
          fold('Почему код меняется', '', `<p>${T(`Код меняется каждые ${secs}. Снимок экрана дверь не откроет, поэтому пересылать его нет смысла.`)}</p>`),
          fold('Почему один телефон', '', `<p>${T('Аккаунт открыт на одном телефоне, чтобы по вашему абонементу никто другой не прошёл, даже если узнает номер.')}</p>`),
          fold('Если нет интернета', '', `<p>${T(`Код работает без сети ${count(Math.round(RULES.offlineHours / 24), 'день', 'дня', 'дней')} подряд, потом телефону нужна минута интернета.`)}</p>`),
        ])}</section>
      </div>`,
    });
  };
  paint();
  const off = store.sub(paint);
  ctx.acts({
    swap: () => openSwap(), lost: () => openLost(),
    notme: async b => {
      const y = await actionSheet({ title: esc(`${fmt.day(b.dataset.t)}, ${fmt.time(b.dataset.t)}`), note: esc(typo('Если входили не вы, администратор проверит и ответит в уведомлениях.')), items: [{ id: 'y', title: 'Это был не я', danger: true }], cancel: 'Закрыть' });
      if (y !== 'y' || !needNet()) return; await backend.dispute({ visit: b.dataset.t }); haptic('success'); toast('Передали администратору', { icon: icon('check') });
    },
  });
  return { destroy: off };
});

function info({ ic, title, text, btn, then, quiet = 'Понятно', alt, thenAlt }) {
  return openSheet({ detents: ['auto'], className: 'sh-info', render(ctx) {
    ctx.el.innerHTML = `<div class="sheet-head"><span class="sh-ic">${icon(ic)}</span><h2 class="t-title2">${esc(title)}</h2><p class="t-body c-2 sh-sub">${T(text)}</p></div>
      <div class="sheet-foot"><button class="btn btn-y" data-act="go">${esc(btn)}</button>${alt ? `<button class="btn btn-line" data-act="alt">${esc(alt)}</button>` : ''}<button class="btn btn-quiet" data-act="x">${esc(quiet)}</button></div>`;
    acts(ctx.el, { go: () => { ctx.close(); then(); }, alt: b => thenAlt(ctx, b), x: () => ctx.close() });
  } });
}
function openSwap() {
  const d = device();
  if (d.canChange) return info({ ic: 'swap', title: 'Телефон можно сменить', text: 'Откройте приложение на новом телефоне и войдите по своему номеру. На этом телефоне пропуск закроется сам.', btn: 'Понятно', then() { }, quiet: 'Закрыть' });
  return info({ ic: 'swap', title: `Сменить телефон можно с ${fmt.day(d.next)}`, text: `Аккаунт переносится раз в ${count(RULES.deviceDays, 'день', 'дня', 'дней')}: так один абонемент не ходит по рукам. Если новый телефон появился раньше, напишите менеджеру, он перенесёт.`, btn: 'Написать менеджеру', then: manager, quiet: 'Закрыть' });
}
function openLost() {
  return info({ ic: 'lock', title: 'Телефон потерян или украден', text: 'Войдите по своему номеру на любом телефоне и нажмите «Закрыть вход на старом телефоне». Пропуск на нём перестанет работать сразу. Новый телефон подключит менеджер.', btn: 'Написать менеджеру', then: manager, quiet: 'Закрыть' });
}
/** Вход на новом телефоне раньше срока: что случилось, когда можно и как быстрее */
export function openDeviceLock(next) {
  return info({
    ic: 'lock', title: 'Аккаунт открыт на другом телефоне', text: `Перенести его сюда самому можно с ${fmt.day(next)}. Если нужно раньше, менеджер перенесёт по вашей просьбе. Если телефон потерян, закройте на нём вход прямо сейчас.`,
    btn: 'Написать менеджеру', then: manager, quiet: 'Закрыть', alt: 'Закрыть вход на старом телефоне',
    thenAlt: async (ctx, b) => { b.classList.add('is-busy'); await backend.closePass(); haptic('success'); b.classList.remove('is-busy'); b.disabled = true; b.textContent = 'Вход на старом телефоне закрыт'; },
  });
}
route('entry', () => nav.push('entry'));
