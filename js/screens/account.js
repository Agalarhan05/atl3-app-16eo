// Счёт: остаток, пополнение (себе и близким), история, чек, возврат, доплата по рассрочке.
// Это тот же лицевой счёт, что видит администратор в кабинете: здесь второй копилки нет, приложение только показывает и пополняет.
// Ответ банка может не дойти: тогда пополнение остаётся в истории с отметкой «ждём банк» и проверяется само.
import { screen, nav } from '../core/nav.js';
import { route, go } from './routes.js';
import { page, icon, row, group, countUp } from '../core/ui.js';
import { $, $$, esc, num, rub, count, typo, fmt, iso, acts, cap } from '../core/dom.js';
import { openSheet, actionSheet, toast } from '../core/sheet.js';
import { haptic, share, online, openExternal } from '../core/platform.js';
import { store, me, myClub, membership, account, balance, refundable, due, payments, now, today } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { has } from '../data/features.js';
import * as backend from '../data/backend.mock.js';
import { needNet, busy } from './membership.js';

const S = () => store.get();
const T = s => esc(typo(s));
const cardOf = id => S().cards.find(c => c.id === id);
const methodOk = () => { const m = S().payMethod; return m === 'sbp' || cardOf(m) ? m : 'sbp'; };
const methodName = id => { const c = cardOf(id); return c ? `${c.brand} ·· ${c.last4}` : 'СБП'; };
const signed = n => (n > 0 ? '+' : '−') + rub(Math.abs(n));
const STATE = { wait: 'ждём банк', fail: 'не прошло', asked: 'ждёт администратора' };
const OP_IC = { top: 'plus', spend: 'store', refund: 'refresh' };
const dayWord = t => { const d = iso(t); return d === today() ? 'Сегодня' : fmt.day(d) === fmt.day(new Date(now().getTime() - 864e5)) ? 'Вчера' : cap(fmt.day(d)); };

/* ───────── экран ───────── */
screen('account', ctx => {
  let first = true;
  const paint = () => {
    const list = account(), b = balance(), d = due(), sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
    const days = []; for (const o of list) { const k = iso(o.t).slice(0, 7); let g = days.find(x => x.k === k); if (!g) days.push(g = { k, t: o.t, list: [] }); g.list.push(o); }
    const waiting = list.filter(o => o.status === 'wait'), held = -list.filter(o => o.status === 'asked').reduce((a, o) => a + o.amount, 0);
    ctx.el.innerHTML = page({
      title: 'Счёт', large: false, right: `<button class="ibtn" data-act="how" aria-label="Как платить со счёта">${icon('info')}</button>`,
      body: `<div class="ac ${first ? 'rise' : ''}">
        <div class="sec ac-top"><b class="ac-sum" data-sum>${rub(b)}</b>${held ? `<p class="t-call c-2">${T(`${rub(held)} ждут возврата`)}</p>` : ''}</div>
        <div class="sec ac-acts"><button class="btn btn-y" data-act="top">Пополнить</button><button class="btn" data-act="kin">Близкому</button></div>
        ${waiting.length ? `<section class="sec"><button class="ac-due tap" data-act="check"><i class="ac-spin"></i><span><b>${T(`Ждём банк: ${rub(waiting.reduce((a, o) => a + o.amount, 0))}`)}</b><span>${T('Второй раз платить не нужно')}</span></span><em>Проверить</em></button></section>` : ''}
        ${d ? `<section class="sec">${dueLine(d)}</section>` : ''}
        <section class="sec">${group([row({ title: 'Способы оплаты', value: methodName(methodOk()), act: 'cards', chev: true }), row({ title: 'Все платежи', value: payments().length ? String(payments().length) : '', act: 'payments', chev: true })])}</section>
        ${days.length ? days.map(g => `<section class="sec"><div class="sec-h"><h2 class="t-head">${esc(cap(fmt.month(g.t)))}</h2></div>${group(g.list.map(opRow))}</section>`).join('')
          : `<section class="sec ac-none"><p class="t-call c-2">${T('Здесь появятся пополнения и покупки')}</p></section>`}
      </div>`,
    });
    ctx.el.querySelector('.scroll').scrollTop = keep;
  };
  paint(); { const n = $('[data-sum]', ctx.el); if (n && balance()) countUp(n, balance(), { ms: 700, fmt: rub }); } first = false;
  let last = balance();
  const off = store.sub(() => { paint(); const b = balance(); if (b !== last) { const n = $('[data-sum]', ctx.el); if (n) countUp(n, b, { from: last, ms: 600, fmt: rub }); last = b; } });
  const net = () => { if (online()) backend.checkTops(); };
  addEventListener('online', net);
  ctx.acts({
    how: () => openHow(), cards: () => nav.push('cards'), payments: () => go('payments'), top: () => openTopUp(), kin: () => openKin(), due: () => openDue(), op: b => openOp(b.dataset.id),
    check: async () => { if (!needNet()) return; const n = await backend.checkTops(); if (n) { haptic('success'); toast('Деньги пришли', { icon: icon('check') }); } },
  });
  return { destroy() { off(); removeEventListener('online', net); } };
});
/** Как платить со счёта: коротко, по касанию значка в шапке */
function openHow() {
  return openSheet({ detents: ['auto'], className: 'sh-info', render(ctx) {
    ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Платите в клубе без карты и наличных</h2><p class="t-body c-2 sh-sub">${T('Назовите имя или покажите пропуск. Каждая покупка появится здесь.')}</p></div><div class="sheet-foot"><button class="btn btn-quiet" data-act="x">Понятно</button></div>`;
    acts(ctx.el, { x: () => ctx.close() });
  } });
}
function opRow(o) {
  const st = o.disputed ? 'проверяем' : STATE[o.status] || '', dim = o.status === 'wait' || o.status === 'fail';
  return `<button class="row has-ic ac-op ${dim ? 'is-dim' : ''}" type="button" data-act="op" data-id="${o.id}"><span class="row-ic">${icon(o.to ? 'heart' : OP_IC[o.kind])}</span>
    <span class="row-main"><span class="row-t">${esc(o.title)}</span><span class="row-s">${esc(st ? cap(st) : dayWord(o.t))}</span></span>
    <span class="row-v tnum ${o.amount > 0 && !dim && !o.to ? 'is-in' : ''}">${o.to ? rub(o.amount) : signed(o.amount)}</span></button>`;
}

/* ───────── пополнение ─────────
   need — сколько не хватает для покупки: подставится ровно эта сумма; then — что сделать, когда деньги пришли */
export function openTopUp({ to = null, need = 0, then = null, auto = false } = {}) {
  if (!me()?.phone) return go('profile');      // без номера зачислять некому
  const quick = RULES.topQuick;
  let sum = need ? Math.max(need, RULES.topMin) : quick[1], who = to, phase = 'form', methods = false, email = me()?.email || '', asks = !email, res = null, own = '';
  const inHtml = () => `<div class="sheet-head"><h2 class="t-title2">${esc(who ? `Пополнить: ${who.name}` : 'Пополнить счёт')}</h2>${need ? `<p class="t-call c-2 sh-sub">${T(`Для оплаты не хватает ${rub(need)}`)}</p>` : who ? `<p class="t-call c-2 sh-sub">${T('Деньги сразу будут на счёте близкого')}</p>` : ''}</div>
    <div class="sheet-body">
      <label class="tu-sum"><input data-sum type="text" inputmode="numeric" enterkeyhint="done" maxlength="7" value="${num(sum)}" aria-label="Сумма"><i class="tu-m" aria-hidden="true"></i><span>₽</span></label>
      <p class="hint" data-hint></p>
      <div class="tu-q">${[...new Set([need > RULES.topMin ? need : 0, ...quick].filter(Boolean))].slice(0, 4).map(q => `<button class="chip ${q === sum ? 'is-on' : ''}" data-q="${q}">${rub(q)}</button>`).join('')}</div>
      <div class="group pay-kv tu-kv">
        <button class="kv" data-act="who"><span>Кому</span><b>${esc(who ? who.name : 'Себе')}</b>${icon('right', 'row-ch')}</button>
        <button class="kv" data-act="methods"><span>Оплата</span><b>${esc(methodName(methodOk()))}</b>${icon(methods ? 'up' : 'down', 'row-ch')}</button>
        ${methods ? `<div class="pay-methods">${[{ id: 'sbp', t: 'СБП', ic: 'bank' }, ...S().cards.map(c => ({ id: c.id, t: `${c.brand} ·· ${c.last4}`, ic: 'card' }))].map(x => `<button class="row has-ic" data-act="pm" data-id="${x.id}"><span class="row-ic">${icon(x.ic)}</span><span class="row-main"><span class="row-t">${esc(x.t)}</span></span><span class="radio ${methodOk() === x.id ? 'is-on' : ''}"></span></button>`).join('')}</div>` : ''}
        ${asks ? '' : `<button class="kv" data-act="mail"><span>Чек</span><b class="tu-mail">${esc(email)}</b>${icon('pencil', 'row-ch')}</button>`}
      </div>
      ${asks ? `<label class="field tu-f"><input data-mail type="email" inputmode="email" autocomplete="email" autocapitalize="off" enterkeyhint="done" placeholder="Почта для чека" value="${esc(email)}"></label><p class="hint" data-mhint>Сюда будут приходить чеки</p>` : ''}
    </div>
    <div class="sheet-foot"><button class="btn btn-y" data-act="go" data-keep-kb></button><p class="tu-show t-cap c-3">Это показ приложения: деньги не списываются</p></div>`;
  const doneHtml = () => `<div class="sheet-body tu-res"><span class="tu-ic is-ok">${icon('check')}</span><h2 class="t-title2">${esc(who ? `${who.name}: +${rub(sum)}` : `На счёте ${rub(balance())}`)}</h2>
      <p class="t-call c-2">${T(`${who ? 'Деньги уже на счёте.' : `Пополнили на ${rub(sum)}.`} Чек отправили на ${email}`)}</p></div>
    <div class="sheet-foot"><button class="btn btn-y" data-act="done">${then ? 'Продолжить оплату' : 'Готово'}</button></div>`;
  const failHtml = () => `<div class="sheet-body tu-res"><span class="tu-ic is-bad">${icon('warn')}</span><h2 class="t-title2">Банк не подтвердил оплату</h2><p class="t-call c-2">${T('Деньги не списаны. Попробуйте ещё раз или выберите другой способ')}</p></div>
    <div class="sheet-foot"><button class="btn btn-y" data-act="again">Попробовать ещё раз</button><button class="btn btn-quiet" data-act="x">Закрыть</button></div>`;
  const netHtml = () => `<div class="sheet-body tu-res"><span class="tu-ic">${icon('offline')}</span><h2 class="t-title2">Связь пропала, ждём ответ банка</h2><p class="t-call c-2">${T('Если деньги списались, они придут на счёт сами: приложение проверит, как только появится сеть. Не платите второй раз')}</p></div>
    <div class="sheet-foot"><button class="btn btn-y" data-act="check">Проверить сейчас</button><button class="btn btn-quiet" data-act="x">Закрыть</button></div>`;
  return openSheet({
    detents: ['auto'], className: 'sh-top', onBack: c => (phase === 'bank' ? null : c.close()),
    onClose: () => { if (res === 'ok' && then) setTimeout(then, 160); },
    render(ctx) {
      const el = ctx.el, val = () => +($('[data-sum]', el)?.value || '').replace(/\D/g, '') || 0;
      const upd = () => {
        const b = $('[data-act="go"]', el), h = $('[data-hint]', el), bad = sum < RULES.topMin ? `Не меньше ${rub(RULES.topMin)}` : sum > RULES.topMax ? `За один раз — не больше ${rub(RULES.topMax)}` : '';
        h.textContent = sum ? bad : 'Введите сумму'; h.classList.toggle('is-bad', !!(sum && bad)); b.disabled = !!bad; b.textContent = bad ? 'Пополнить' : `Пополнить на ${rub(sum)}`;
        $$('.tu-q .chip', el).forEach(c => c.classList.toggle('is-on', +c.dataset.q === sum));
      };
      const fit = () => { const i = $('[data-sum]', el); if (!i) return; const m = i.nextElementSibling; m.textContent = i.value || '0'; i.style.width = Math.ceil(m.getBoundingClientRect().width) + 8 + 'px'; };
      const paint = () => {
        el.innerHTML = { form: inHtml, ok: doneHtml, fail: failHtml, net: netHtml }[phase]();
        if (phase === 'form') {
          const i = $('[data-sum]', el), m = $('[data-mail]', el);
          i.addEventListener('focus', () => setTimeout(() => i.select(), 0));
          i.addEventListener('input', () => { sum = Math.min(val(), 9999999); i.value = sum ? num(sum) : ''; fit(); upd(); });
          i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); });
          m?.addEventListener('input', () => { email = m.value.trim(); m.closest('.field').classList.remove('is-bad'); });
          fit(); upd();
        }
      };
      paint();
      const again = () => { paint(); ctx.refresh(); };
      el.addEventListener('click', e => { const q = e.target.closest('[data-q]'); if (!q) return; sum = +q.dataset.q; haptic('select'); $('[data-sum]', el).value = num(sum); fit(); upd(); });
      acts(el, {
        x: () => ctx.close(), done: () => ctx.close('ok'),
        again: () => { phase = 'form'; again(); },
        methods: () => { methods = !methods; haptic('select'); again(); },
        pm: async b => { haptic('select'); await backend.setPayMethod(b.dataset.id); methods = false; again(); },
        mail: () => { asks = true; again(); $('[data-mail]', el).focus(); },
        who: async () => { const p = await pickPerson(who); if (p === undefined) return; who = p; again(); },
        check: b => { if (!needNet()) return; busy(b, async () => { await backend.checkTops(); res = 'ok'; phase = 'ok'; haptic('success'); again(); }); },
        go: b => {
          if (!needNet()) return;
          if (asks && !/^\S+@\S+\.\S{2,}$/.test(email)) { haptic('warning'); const f = $('.tu-f', el), h = $('[data-mhint]', el); f.classList.add('is-bad'); h.textContent = 'Проверьте почту: на неё придёт чек'; h.classList.add('is-bad'); f.querySelector('input').focus(); return; }
          busy(b, async () => {
            document.activeElement?.blur?.(); phase = 'bank';
            const r = await backend.topUp({ amount: sum, method: methodOk(), to: who, email });
            asks = false; phase = r.ok ? 'ok' : r.net ? 'net' : 'fail'; if (r.ok) res = 'ok';
            haptic(r.ok ? 'success' : 'warning'); if (r.ok && auto) return ctx.close('ok'); again();
          });
        },
      });
    },
  });
}

/* ───────── близкие ───────── */
/** Кому пополнить: null — себе, {name} — близкому, undefined — передумал */
async function pickPerson(cur) {
  const ck = on => (on ? icon('check', 'as-ck') : '<i class="as-sp"></i>');
  const id = await actionSheet({ title: 'Кому пополнить', items: [{ id: 'me', title: 'Себе', icon: ck(!cur) }, ...S().people.map(p => ({ id: p.id, title: esc(p.name), icon: ck(cur?.id === p.id) })), { id: 'new', title: 'Другому человеку', icon: icon('plus', 'as-ck') }] });
  if (!id) return undefined;
  if (id === 'me') return null;
  if (id === 'new') return (await openPerson().result) || undefined;
  return S().people.find(p => p.id === id);
}
function openPerson() {
  return openSheet({
    detents: ['auto'], className: 'sh-name',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Кому пополнить</h2><p class="t-call c-2 sh-sub">${T('Ребёнку, жене, другу: у человека должна быть карточка в клубе')}</p></div>
        <div class="sheet-body"><label class="field"><input data-n type="text" autocapitalize="words" autocomplete="off" enterkeyhint="next" maxlength="60" placeholder="Имя, как вам удобно"></label>
          <label class="field tu-f"><input data-p type="tel" inputmode="tel" autocomplete="off" enterkeyhint="done" maxlength="18" placeholder="Номер телефона в клубе"></label><p class="hint" data-h>${T('Чужой остаток приложение не показывает')}</p></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="go" data-keep-kb>Продолжить</button></div>`;
      const n = $('[data-n]', ctx.el), p = $('[data-p]', ctx.el), h = $('[data-h]', ctx.el);
      wirePhone(p);
      const bad = (f, t) => { haptic('warning'); f.closest('.field').classList.add('is-bad'); h.textContent = t; h.classList.add('is-bad'); f.focus(); };
      [n, p].forEach(f => f.addEventListener('input', () => f.closest('.field').classList.remove('is-bad')));
      setTimeout(() => n.focus({ preventScroll: true }), 320);
      acts(ctx.el, { go: b => {
        const nm = n.value.trim(); if (nm.length < 2) return bad(n, 'Напишите имя');
        if (p.value.replace(/\D/g, '').length !== 11) return bad(p, 'В номере десять цифр после +7');
        if (!needNet()) return;
        busy(b, async () => { const r = await backend.addPerson({ name: cap(nm), phone: p.value }); if (!r.ok) return bad(p, r.error); haptic('success'); ctx.close(r.person); });
      } });
    },
  });
}
/** Поле номера: «+7 928 555-01-42», вставка номера с 8 тоже понимается */
export function wirePhone(inp) {
  inp.addEventListener('input', () => { let d = inp.value.replace(/\D/g, ''); if (/^[78]/.test(d)) d = d.slice(1); d = d.slice(0, 10); inp.value = d ? '+7 ' + d.slice(0, 3) + (d.length > 3 ? ' ' + d.slice(3, 6) : '') + (d.length > 6 ? '-' + d.slice(6, 8) : '') + (d.length > 8 ? '-' + d.slice(8) : '') : ''; });
}
async function openKin() {
  const ps = S().people;
  if (!ps.length) { const p = await openPerson().result; if (p) openTopUp({ to: p }); return; }
  const id = await actionSheet({ title: 'Кому пополнить счёт', items: [...ps.map(p => ({ id: p.id, title: esc(p.name), icon: icon('heart', 'as-ck') })), { id: 'new', title: 'Другому человеку', icon: icon('plus', 'as-ck') }] });
  if (!id) return;
  const p = id === 'new' ? await openPerson().result : ps.find(x => x.id === id);
  if (p) openTopUp({ to: p });
}

/* ───────── одно движение: чек, «это не я», возврат ───────── */
function openOp(id) {
  const o0 = account().find(x => x.id === id); if (!o0) return;
  return openSheet({
    detents: ['auto'], className: 'sh-op',
    render(ctx) {
      const paint = () => {
        const o = account().find(x => x.id === id); if (!o) return ctx.close();
        const can = refundable(o), rows = [['Когда', `${fmt.dayY(o.t)}, ${fmt.time(o.t)}`], [o.kind === 'spend' ? 'Где' : o.kind === 'refund' ? 'Куда' : 'Оплата', o.sub], o.receipt && ['Чек', `№ ${o.receipt}`]].filter(Boolean);
        const say = { wait: 'Ждём ответ банка. Если деньги списались, они придут на счёт сами', fail: 'Банк не подтвердил оплату. Деньги не списаны', asked: 'Администратор проверит и вернёт деньги. Сумма пока отложена и на счёте не видна' }[o.status] || (o.disputed ? 'Администратор проверяет эту покупку и ответит в уведомлениях' : '');
        ctx.el.innerHTML = `<div class="sheet-head"><p class="t-call c-2">${esc(o.title)}</p><b class="pay-amt ${o.status === 'fail' ? 'c-3' : ''}">${o.to ? rub(o.amount) : signed(o.amount)}</b></div>
          <div class="sheet-body"><div class="group pay-kv">${rows.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>${say ? `<p class="op-say t-call c-2">${T(say)}</p>` : ''}</div>
          <div class="sheet-foot">${o.receipt ? `<button class="btn btn-ink" data-act="share">${icon('share')}Поделиться чеком</button>` : ''}
            ${o.kind === 'spend' && o.status === 'ok' && !o.disputed ? '<button class="btn btn-quiet" data-act="notme">Это не я</button>' : ''}
            ${can ? '<button class="btn btn-quiet" data-act="back">Вернуть деньги</button>' : ''}
            ${o.status === 'wait' ? '<button class="btn btn-y" data-act="check">Проверить</button>' : ''}
            ${o.status === 'fail' ? '<button class="btn btn-y" data-act="retry">Попробовать ещё раз</button>' : ''}
            ${o.status === 'asked' ? '<button class="btn btn-quiet" data-act="undo">Отменить возврат</button>' : ''}</div>`;
      };
      paint();
      const again = () => { paint(); ctx.refresh(); };
      acts(ctx.el, {
        share: async () => { const o = account().find(x => x.id === id), r = await share({ title: 'Чек Atletica', text: `Atletica\n${o.title}, ${o.sub}\n${rub(Math.abs(o.amount))}\n${fmt.dayY(o.t)}, ${fmt.time(o.t)}\nЧек № ${o.receipt}` }); if (r === 'copied') toast('Скопировали данные чека', { icon: icon('copy') }); },
        notme: async () => {
          const o = account().find(x => x.id === id), y = await actionSheet({ title: 'Вы этого не покупали?', note: esc(typo('Администратор проверит, кто и когда провёл покупку, и ответит в уведомлениях.')), items: [{ id: 'y', title: 'Да, проверьте', danger: true }], cancel: 'Нет, всё верно' });
          if (y !== 'y' || !needNet()) return; await backend.dispute({ id: o.id }); haptic('success'); toast('Передали администратору', { icon: icon('check') }); again();
        },
        back: () => { ctx.close(); setTimeout(() => openRefund(id), 200); },
        check: b => { if (!needNet()) return; busy(b, async () => { await backend.checkTops(); haptic('success'); again(); }); },
        retry: () => { const o = o0; ctx.close(); setTimeout(() => openTopUp({ need: 0, to: S().people.find(p => p.name === o.to) || null }), 200); },
        undo: b => busy(b, async () => { await backend.cancelRefund(id); haptic('success'); ctx.close(); toast('Возврат отменили, деньги снова на счёте'); }),
      });
    },
  });
}
function openRefund(id) {
  const o = account().find(x => x.id === id), max = refundable(o); if (!max) return;
  return openSheet({
    detents: ['auto'], className: 'sh-refund',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Вернуть ${rub(max)}</h2><p class="t-call c-2 sh-sub">${T(max < o.amount ? 'Это то, что осталось от пополнения. Потраченное в клубе вернуть нельзя' : 'Вся сумма пополнения')}</p></div>
        <div class="sheet-body"><ul class="en-why"><li>${icon('bank')}<span>${T('Деньги придут туда же, откуда пришли')}</span></li><li>${icon('user')}<span>${T('Возврат подтверждает администратор клуба')}</span></li><li>${icon('clock')}<span>${T('Срок зависит от вашего банка')}</span></li></ul></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="go">Попросить возврат</button><button class="btn btn-quiet" data-act="x">Оставить на счёте</button></div>`;
      acts(ctx.el, { x: () => ctx.close(), go: b => { if (!needNet()) return; busy(b, async () => { const r = await backend.refund({ id, amount: max }); if (!r.ok) return toast('Не получилось. Попробуйте ещё раз'); haptic('success'); ctx.close(); toast('Передали администратору', { icon: icon('check') }); }); } });
    },
  });
}

/* ───────── доплата по рассрочке ───────── */
export function openDue() {
  const d = due(); if (!d) return go('account');
  return openSheet({
    detents: ['auto'], className: 'sh-due',
    render(ctx) {
      const paint = () => {
        const b = balance(), lack = Math.max(0, d.left - b);
        ctx.el.innerHTML = `<div class="sheet-head"><p class="t-call c-2">Доплата за абонемент</p><b class="pay-amt">${rub(d.left)}</b></div>
          <div class="sheet-body"><div class="group pay-kv"><div class="kv"><span>Внести до</span><b>${esc(fmt.day(d.by))}</b></div><div class="kv"><span>Весь абонемент</span><b>${rub(d.total)}</b></div><div class="kv"><span>На счёте</span><b>${rub(b)}</b></div></div></div>
          <div class="sheet-foot"><button class="btn btn-y" data-act="acc">${lack ? `Пополнить на ${rub(lack)} и внести` : 'Внести со счёта'}</button><button class="btn btn-quiet" data-act="pay">${esc(`Оплатить всю сумму ${methodOk() === 'sbp' ? 'через СБП' : 'картой ' + methodName(methodOk())}`)}</button></div>`;
      };
      paint();
      const done = r => { if (r.ok) { haptic('success'); ctx.close(); toast('Доплата внесена, абонемент оплачен полностью', { icon: icon('check'), ms: 3200 }); } else { haptic('warning'); toast(r.net ? 'Связь пропала. Проверьте платежи, прежде чем платить снова' : 'Банк не подтвердил оплату. Деньги не списаны', { ms: 3600 }); } };
      acts(ctx.el, {
        acc: b => { const lack = d.left - balance(); if (lack > 0) { ctx.close(); setTimeout(() => openTopUp({ need: lack, auto: true, then: async () => { const r = await backend.payDue({ amount: due()?.left || 0, method: 'account' }); if (r.ok) { haptic('success'); toast('Доплата внесена, абонемент оплачен полностью', { icon: icon('check'), ms: 3200 }); } else openDue(); } }), 200); return; } if (!needNet()) return; busy(b, async () => done(await backend.payDue({ amount: d.left, method: 'account' }))); },
        pay: b => { if (!needNet()) return; busy(b, async () => done(await backend.payDue({ amount: d.left, method: methodOk() }))); },
      });
    },
  });
}

/* ───────── первая версия: продлить и купить пока можно через клуб ───────── */
export function openClubBuy(what = 'buy') {
  const c = myClub(), renew = what === 'renew';
  return openSheet({
    detents: ['auto'], className: 'sh-info',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${renew ? 'Продлить абонемент' : 'Оформить абонемент'}</h2><p class="t-body c-2 sh-sub">${T(renew ? 'Напишите в клуб: администратор посчитает срок и продлит. Новый срок начнётся после текущего' : 'Напишите в клуб: администратор подскажет цены и оформит. Пропуск появится здесь сам')}</p></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="wa">${icon('whatsapp')}Написать в WhatsApp</button><button class="btn btn-quiet" data-act="call">${esc(`Позвонить, ${c.phone}`)}</button></div>`;
      acts(ctx.el, { wa: () => { ctx.close(); openExternal(c.whatsapp); }, call: () => { ctx.close(); openExternal('tel:' + c.phoneE164); } });
    },
  });
}

/** Доплата по рассрочке: одна и та же строка на всех экранах */
export const dueLine = d => `<button class="ac-due tap" data-act="due"><span><b>${T(`Доплата ${rub(d.left)}`)}</b><span>${T(`до ${fmt.day(d.by)}`)}</span></span><em>Внести</em></button>`;
/** Строка о деньгах для главной, «Клуба» и «Абонемента»: только когда есть повод — доплата или платёж ждёт банка */
export function accountLine() {
  if (!has('account')) return '';
  const d = due(), w = account().filter(o => o.status === 'wait');
  if (d) return dueLine(d);
  return w.length ? `<button class="ac-due tap" data-act="account"><i class="ac-spin"></i><span><b>${T(`Ждём банк: ${rub(w.reduce((a, o) => a + o.amount, 0))}`)}</b></span>${icon('right', 'row-ch')}</button>` : '';
}
route('account', () => nav.push('account'));
route('topup', () => openTopUp());
route('due', () => openDue());
