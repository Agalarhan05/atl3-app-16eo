// Пропуск: карта с кодом. Открывается жёлтой кнопкой дока (нажать или вытянуть вверх), ссылкой ?go=pass и ярлыком на значке.
// Код считается на телефоне и меняется каждые несколько секунд: сеть не нужна. Поверх кода никогда ничего не всплывает.
// Без интернета пропуск работает RULES.offlineHours часов после последней сверки с клубом, потом просит минуту сети.
import { route, go } from './routes.js';
import { openSheet, actionSheet, toast } from '../core/sheet.js';
import { $, esc, acts, fmt, plural, iso } from '../core/dom.js';
import { icon, qr } from '../core/ui.js';
import { ring } from '../core/charts.js';
import { haptic, keepAwake, online, openExternal } from '../core/platform.js';
import { store, me, membership, access, club, myClub, hallLabel, hallStatus, statusLine, untilWord, passCode, passPayload, passLeft, offlinePass, now } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { has } from '../data/features.js';
import { miniCard } from './card.js';
import * as backend from '../data/backend.mock.js';

let open = null;
const STALE = new URLSearchParams(location.search).get('stale') === '1';      // показ: телефон давно без интернета
const spaced = c => `${c.slice(0, 3)}<i></i>${c.slice(3)}`;

function body() {
  const a = access(), m = membership(), u = me(), s = store.get().single;
  if (!a.ok) {
    const why = {
      none: !has('buy') ? ['Пропуск появится вместе с абонементом', 'Абонемент оформит клуб: напишите или позвоните, и код для входа будет на этом экране.', 'Связаться с клубом', 'buy'] : ['Пропуск появится вместе с абонементом', 'Оформите абонемент или разовое посещение здесь, и код для входа будет на этом экране.', 'Выбрать абонемент', 'buy'],
      expired: ['Абонемент закончился', `Он действовал до ${m ? fmt.day(m.end) : ''}. Продлите, и пропуск заработает сразу.`, 'Продлить', 'renew'],
      frozen: ['Абонемент на паузе', `Пауза по ${m?.frozenLast ? fmt.day(m.frozenLast) : ''}. Можно вернуться раньше: неиспользованные дни вернутся в запас.`, 'Вернуться раньше', 'unfreeze'],
      planned: !has('buy') ? ['Абонемент ещё не начался', `Он начнёт действовать ${m ? fmt.day(m.start) : ''}, и пропуск появится здесь сам.`, 'Понятно', 'today'] : ['Абонемент ещё не начался', `Он начнёт действовать ${m ? fmt.day(m.start) : ''}. До этого дня можно прийти по разовому посещению.`, 'Разовое посещение', 'single'],
    }[a.why] || ['Пропуск недоступен', '', 'На главную', 'today'];
    return `<div class="sheet-head"><h2 class="t-title2">${esc(why[0])}</h2></div>
      <div class="sheet-body"><p class="t-body c-2">${esc(why[1])}</p></div>
      <div class="sheet-foot"><button class="btn btn-y" data-act="do" data-go="${why[3]}">${esc(why[2])}</button></div>`;
  }
  const c = club(a.clubId), single = a.kind === 'single', st = hallStatus(c.id), off = offlinePass();
  if (STALE || (!online() && !off.ok)) return `<div class="sheet-head"><span class="sh-ic">${icon('offline')}</span><h2 class="t-title2">Нужна минута интернета</h2></div>
      <div class="sheet-body"><p class="t-body c-2">${esc(`Телефон ${Math.round(RULES.offlineHours / 24)} дня не был в сети, и клуб не может проверить абонемент. Включите интернет, и код появится сам. Или назовите администратору фамилию: он найдёт вас и пропустит.`)}</p></div>
      <div class="sheet-foot"><button class="btn btn-y" data-act="close">Понятно</button></div>`;
  const line = single ? `${c.short}, разовое посещение` : `${c.short}, ${hallLabel(c.id).toLowerCase()}`;
  return `<div class="sheet-head pass-head"><div><h2 class="t-title2">Пропуск</h2><p class="t-call c-2">${esc(st.open ? `Зал открыт ${untilWord(st.closeAt)}` : statusLine(c.id))}</p></div>
      <button class="sheet-x" data-act="close" aria-label="Закрыть">${icon('x')}</button></div>
    <div class="sheet-body">
      <div class="pass-obj ${single ? 'is-yellow' : ''}">
        <div class="pass-top"><button class="pass-card" data-act="card" aria-label="Моя карта">${miniCard()}</button><div class="pass-who"><b>${esc(u.name)}</b><span>${esc(line)}</span></div>
          ${single ? '<em>сегодня</em>' : `<em><b>${m.left}</b> ${plural(m.left, 'день', 'дня', 'дней')}</em>`}</div>
        <button class="pass-qr" data-act="scan" aria-label="Код для турникета"><span data-qr></span>
          <span class="pass-ok">${icon('check')}<b>Вход отмечен</b><span>Хорошей тренировки</span></span><i class="pass-live" aria-hidden="true"><i data-live></i></i></button>
      </div>
      <div class="pass-code"><span class="pass-ring" data-ring></span><div><b class="t-num" data-code></b><span class="t-foot c-2">Код для администратора, если турникет не читает</span></div></div>
      <button class="pass-why t-foot c-2" data-act="why">${icon(online() ? 'shield' : 'offline')}<span>${online() ? 'Код живой: снимок экрана дверь не откроет' : 'Сети нет. Код работает как обычно'}</span>${icon('right', 'row-ch')}</button>
    </div>
    <div class="sheet-foot"><button class="btn btn-quiet" data-act="help">Не открывается дверь</button></div>`;
}

export function openPass() {
  if (open) return open;
  let timer = 0, slot = -1, dslot = -1, done = false;
  const sheet = openSheet({
    detents: ['auto'], className: 'pass',
    render(ctx) {
      const paint = () => { ctx.el.innerHTML = body(); slot = dslot = -1; tick(); };
      const tick = () => {
        const q = $('[data-qr]', ctx.el); if (!q) return;
        const t = Date.now(), P = RULES.passSec * 1000, D = RULES.digitsSec * 1000, sl = Math.floor(t / P), ds = Math.floor(t / D), left = passLeft(t);
        // квадрат меняется без затухания: считыватель не должен попасть на полупрозрачный код
        if (sl !== slot) { slot = sl; q.innerHTML = qr(passPayload(t)); const lv = $('[data-live]', ctx.el); lv?.animate?.([{ transform: `scaleX(${1 - (t % P) / P})` }, { transform: 'scaleX(0)' }], { duration: P - (t % P), fill: 'forwards' }); }
        if (ds !== dslot) { const fresh = dslot !== -1; dslot = ds; const cd = $('[data-code]', ctx.el); cd.innerHTML = spaced(passCode(t)); if (fresh) { cd.classList.remove('is-new'); void cd.offsetWidth; cd.classList.add('is-new'); } }
        const rg = $('[data-ring]', ctx.el); rg.innerHTML = ring({ pct: left / RULES.digitsSec, size: 44, stroke: 4 }) + `<i>${left}</i>`; rg.classList.toggle('is-last', left <= 5);
      };
      paint();
      timer = setInterval(tick, 250);
      const off = store.sub(() => { if (!done) paint(); ctx.refresh?.(); });
      const offActs = acts(ctx.el, {
        close: () => ctx.close(),
        card: () => { ctx.close(); setTimeout(() => go('card'), 180); },
        why: () => { ctx.close(); setTimeout(() => go('entry'), 180); },
        do: b => { ctx.close(); setTimeout(() => go(b.dataset.go), 180); },
        async scan(b) {              // в зале это делает турникет; касание по коду отмечает вход вручную
          if (b.classList.contains('is-ok')) return;
          done = true; b.classList.add('is-ok'); haptic('success');
          await backend.checkIn(access().clubId);
          setTimeout(() => { b.classList.remove('is-ok'); done = false; }, 2200);
        },
        async help() {
          const c = club(access().clubId || myClub().id);
          const r = await actionSheet({ title: 'Не открывается дверь', note: 'Поднесите телефон ближе к окошку турникета и подождите секунду. Не помогло — назовите администратору фамилию и шесть цифр под кодом.', items: [{ id: 'call', label: `Позвонить в клуб, ${c.phone}`, icon: 'phone' }, { id: 'wa', label: 'Написать в WhatsApp клуба', icon: 'whatsapp' }, has('ask') && { id: 'ask', label: 'Спросить онлайн-помощника', icon: 'chat' }].filter(Boolean), cancel: 'Закрыть' });
          if (r === 'call') openExternal('tel:' + c.phoneE164);
          if (r === 'wa') openExternal(c.whatsapp);
          if (r === 'ask') { ctx.close(); setTimeout(() => go('ask:Не открывается дверь по пропуску'), 180); }
        },
      });
      const net = () => paint(); addEventListener('online', net); addEventListener('offline', net);
      return () => { clearInterval(timer); off(); offActs(); removeEventListener('online', net); removeEventListener('offline', net); };
    },
    onClose() { open = null; keepAwake(false); },
  });
  keepAwake(true);
  open = sheet;
  return sheet;
}
route('pass', () => openPass());
