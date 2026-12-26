// «Абонемент»: сколько дней осталось и до какого числа, линия времени, запас (пауза, гости, коктейли) строками; список и история — в листах.
// Любая операция сначала показывает, что изменится, датами: лист паузы, возврат с паузы, гость, коктейль.
// Листы открываются отовсюду по имени: go('freeze'), go('unfreeze'), go('guest'), go('cocktail').
import { screen, nav } from '../core/nav.js';
import { route, go } from './routes.js';
import { page, icon, row, group, clubCard, countUp } from '../core/ui.js';
import { $, $$, esc, num, rub, count, plural, typo, fmt, iso, addDays, daysBetween, toDate, cap, acts } from '../core/dom.js';
import { openSheet, actionSheet, toast } from '../core/sheet.js';
import { scrub } from '../core/gesture.js';
import { haptic, share, online } from '../core/platform.js';
import { RULES } from '../data/rules.js';
import { pub, sub as listen } from '../data/relay.js';
import { has } from '../data/features.js';
import { store, me, side, membership, myClub, club, hallLabel, hallOf, includedNames, payments, now, today, DATA, wdOf, singleFor, guestState } from '../data/model.js';
import * as backend from '../data/backend.mock.js';
import { wirePhone, dueLine } from './account.js';
import { fold } from './train-ui.js';

const days = n => plural(n, 'день', 'дня', 'дней');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BON = DATA.INCLUDED?.bonuses || {};
/** Условия клуба его же словами; называются так же, как везде в приложении: «Пауза», «Гостевые визиты» */
const bonusText = k => { const s = (BON[k] || '').replace(/^Заморозка абонемента/, 'Пауза').replace(/^Гостевые посещения: разовые визиты, которые можно/, 'Гостевые визиты: их можно'); if (!s) return ''; const i = s.indexOf(': '); return i < 0 ? s : `${s.slice(0, i)}. ${cap(s.slice(i + 2))}`; };
/** 12 по 25 декабря / 28 декабря по 3 января */
const span = (a, b) => { const x = toDate(a), y = toDate(b); return x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear() ? `${x.getDate()} по ${fmt.day(y)}` : `${fmt.day(x)} по ${fmt.day(y)}`; };
/** дата конца абонемента: год пишем, только если он не текущий и это важно для сравнения */
const endDay = (d, other) => (other && toDate(d).getFullYear() !== toDate(other).getFullYear() ? fmt.dayY(d) : fmt.day(d));

/** Изменения идут через сервер: без сети смотреть можно, менять — нет */
export function needNet() {
  if (online()) return true;
  haptic('warning');
  toast('Нет сети. Изменить получится, когда связь вернётся', { icon: icon('offline'), ms: 3200 });
  return false;
}
/** Кнопка показывает ход, пока ждём ответа; второе нажатие в это время ничего не делает */
export async function busy(btn, fn) {
  if (btn?.classList.contains('is-busy')) return;
  btn?.classList.add('is-busy'); btn?.setAttribute('aria-busy', 'true');
  try { return await fn(); } finally { btn?.classList.remove('is-busy'); btn?.removeAttribute('aria-busy'); }
}

/* ───────── паузы на линии времени ───────── */
/** Отрезки пауз [{from, to, live}]: прошлые — из истории абонемента, текущая или будущая — точными датами */
function freezeSpans(m) {
  const log = m.log || [], out = [], re = /^Заморозка на (\d+)/;
  let last = -1; log.forEach((l, i) => { if (re.test(l.what)) last = i; });
  log.forEach((l, i) => {
    const k = re.exec(l.what); if (!k) return;
    if (i === last && m.frozen) { out.push({ from: m.frozen.from, to: m.frozen.to, live: true }); return; }
    let from = l.t, to = iso(addDays(l.t, +k[1]));
    const un = log.slice(i + 1).find(x => x.what === 'Разморозка');
    if (un && un.t < to) to = un.t;
    if (to > from) out.push({ from, to });
  });
  return out;
}

/** Срок как линия времени: начало, сегодня (жёлтая точка), конец; пауза — отрезок другого вида. Палец показывает дату. */
function timelineHtml(m) {
  const s = m.start, e = m.end, total = Math.max(1, daysBetween(s, e)), t = today();
  const pos = d => clamp(daysBetween(s, d) / total, 0, 1) * 100;
  const fz = freezeSpans(m);
  return `<div class="tl" data-tl>
    <div class="tl-tip" data-tip><b>Сегодня</b><span>${esc(fmt.day(t))}</span></div>
    <div class="tl-track">
      <i class="tl-past" style="width:${pos(t).toFixed(2)}%"></i>
      ${fz.map(f => `<i class="tl-frz ${f.live ? 'is-live' : ''}" style="left:${pos(f.from).toFixed(2)}%;width:${Math.max(.8, pos(f.to) - pos(f.from)).toFixed(2)}%"></i>`).join('')}
      <i class="tl-now" data-now style="left:${pos(t).toFixed(2)}%"></i>
      <i class="tl-cur" data-cur></i>
    </div>
    <div class="tl-x"><span>${esc(fmt.short(s))} ${toDate(s).getFullYear()}</span>${fz.length ? '<span class="tl-leg-f"><i></i>пауза</span>' : ''}<span>${esc(fmt.short(e))} ${toDate(e).getFullYear()}</span></div>
  </div>`;
}
function wireTimeline(root, m, ctx) {
  const tl = $('[data-tl]', root); if (!tl) return () => {};
  const tip = $('[data-tip]', tl), track = $('.tl-track', tl), cur = $('[data-cur]', tl);
  const s = m.start, total = Math.max(1, daysBetween(s, m.end)), t = today(), fz = freezeSpans(m);
  const place = frac => {
    const W = track.clientWidth, w = tip.offsetWidth, x = frac * W;
    tip.style.transform = `translate3d(${clamp(x - w / 2, 0, Math.max(0, W - w)).toFixed(1)}px,0,0)`;
  };
  const say = d => {
    const k = daysBetween(s, d), f = fz.find(x => d >= x.from && d < x.to);
    if (d === t) return ['Сегодня', f ? 'на паузе' : fmt.day(d)];
    if (f) return [fmt.day(d), 'пауза'];
    if (d < s) return [fmt.day(d), 'ещё не начался'];
    if (d >= m.end) return [fmt.day(d), 'срок вышел'];
    if (d < t) return [fmt.day(d), `${k + 1}-й день`];
    const n = daysBetween(d, m.end); return [fmt.day(d), `осталось ${count(n, 'день', 'дня', 'дней')}`];
  };
  const show = (d, frac) => { const [a, b] = say(d); tip.innerHTML = `<b>${esc(a)}</b><span>${esc(b)}</span>`; place(frac); };
  const nowFrac = clamp(daysBetween(s, t) / total, 0, 1);
  requestAnimationFrame(() => show(t, nowFrac));
  let lastD = null;
  const off = scrub(tl, {
    start() { tl.classList.add('is-scrub'); },
    move(frac) {
      const d = iso(addDays(s, Math.round(frac * total)));
      cur.style.left = (clamp(daysBetween(s, d) / total, 0, 1) * 100).toFixed(2) + '%';
      if (d !== lastD) { if (lastD && toDate(d).getDate() === 1) haptic('select'); if (d === t) haptic('select'); lastD = d; show(d, frac); }
    },
    end() { tl.classList.remove('is-scrub'); lastD = null; show(t, nowFrac); },
  });
  const onR = () => place(nowFrac); addEventListener('resize', onR);
  return () => { off(); removeEventListener('resize', onR); };
}

/* ───────── запас: пауза, гости, коктейли — строки «название, остаток»; условия и действие внутри листа ───────── */
const left = (n, total, word = '') => (total ? `${num(n)} из ${num(total)}${word ? ' ' + word : ''}` : 'не входит');
function pocketRows(m) {
  const fz = m.frozenNow ? row({ ic: 'play', title: 'Вернуться с паузы', act: 'unfreeze', chev: true })
    : m.freezePlanned ? row({ ic: 'snow', title: 'Пауза', value: `с ${fmt.day(m.frozen.from)}`, act: 'unfreeze', chev: true })
    : row({ ic: 'snow', title: 'Пауза', value: left(m.freezeLeft, m.freezeTotal, days(m.freezeTotal)), act: 'freeze', chev: true });
  return [fz, row({ ic: 'user-plus', title: 'Гостевые визиты', value: left(m.guestLeft, m.guestTotal), act: 'guest', chev: true }),
    has('cocktail') ? row({ ic: 'glass', title: 'Коктейли', value: left(m.cocktailsLeft, m.cocktailsTotal), act: 'cocktail', chev: true }) : ''].filter(Boolean);
}
/** Следующий срок уже оплачен: с какого дня и что придёт с ним */
function openNext(m) {
  const n = m.next; if (!n) return;
  const xs = [n.freeze ? `${count(n.freeze, 'день', 'дня', 'дней')} паузы` : '', n.guest ? count(n.guest, 'гостевой визит', 'гостевых визита', 'гостевых визитов') : '', n.cocktails && has('cocktail') ? count(n.cocktails, 'коктейль', 'коктейля', 'коктейлей') : ''].filter(Boolean);
  return infoSheet({ ic: 'refresh', title: `Новый срок с ${fmt.day(n.from)}`, text: xs.length ? `С ним добавятся ${xs.join(', ')}.` : 'Он начнётся сразу после текущего.' });
}

/* ───────── история: события абонемента и платежи одной лентой ───────── */
function historyRows(m) {
  const ps = payments().filter(p => p.kind === 'buy' || p.kind === 'renew');
  const used = new Set();
  const rows = (m.log || []).map(l => {
    const k = /^Заморозка на (\d+)/.exec(l.what);
    if (l.what === 'Куплен' || l.what === 'Продлён') {
      const kind = l.what === 'Куплен' ? 'buy' : 'renew', p = ps.find(x => !used.has(x.id) && x.kind === kind && iso(x.t) === l.t) || ps.find(x => !used.has(x.id) && x.kind === kind);
      if (p) used.add(p.id);
      return { t: l.t, ic: kind === 'buy' ? 'receipt' : 'refresh', title: kind === 'buy' ? 'Абонемент куплен' : 'Абонемент продлён', sub: [fmt.dayY(l.t), p?.title?.replace(/^Абонемент /, '').replace(/^Продление /, '')].filter(Boolean).join(', '), value: p ? rub(p.amount) : '' };
    }
    if (k) return { t: l.t, ic: 'snow', title: `Пауза на ${count(+k[1], 'день', 'дня', 'дней')}`, sub: fmt.dayY(l.t), value: '' };
    if (/^Друг купил/.test(l.what)) return { t: l.t, ic: 'gift', title: 'Гость купил абонемент', sub: fmt.dayY(l.t), value: l.what.split(': ')[1] || '' };
    if (l.what === 'Разморозка') return { t: l.t, ic: 'play', title: 'Вернулись с паузы', sub: fmt.dayY(l.t), value: '' };
    return { t: l.t, ic: 'info', title: l.what, sub: fmt.dayY(l.t), value: '' };
  });
  return rows.map((r, i) => ({ ...r, i })).sort((a, b) => b.t.localeCompare(a.t) || b.i - a.i);
}

/* ───────── одна строка о состоянии: только если есть что сделать или знать ───────── */
function sayOf(m) {
  if (m.state === 'expired') return 'Продлите, и пропуск заработает сразу';
  if (m.state === 'frozen') return `На паузе по ${fmt.day(addDays(m.frozen.to, -1))}`;
  if (m.freezePlanned) return `Пауза с ${span(m.frozen.from, addDays(m.frozen.to, -1))}`;
  if (m.left <= 30 && m.state !== 'planned' && !m.next) return 'Новый срок начнётся сразу после текущего';
  return '';
}

/** Что входит: весь список клуба и условия паузы, гостей и коктейлей его же словами */
function openIncluded(clubId) {
  const xs = includedNames(clubId), notes = [bonusText('freeze'), bonusText('guestVisits'), has('cocktail') ? bonusText('cocktails') : ''].filter(Boolean);
  return openSheet({
    detents: ['auto'], className: 'sh-inc',
    render(ctx) {
      ctx.el.innerHTML = `${head('Что входит')}<div class="sheet-body"><ul class="inc">${xs.map(n => `<li>${icon('check', 'inc-ic')}<span>${esc(typo(n))}</span></li>`).join('')}</ul>${notes.length ? `<div class="inc-notes">${notes.map(n => `<p>${esc(typo(n.replace(/\.?$/, '.')))}</p>`).join('')}</div>` : ''}</div>
        <div class="sheet-foot"><button class="btn btn-quiet" data-act="x">Закрыть</button></div>`;
      acts(ctx.el, { x: () => ctx.close() });
    },
  });
}
function openHistory() {
  const m = membership(); if (!m) return;
  return openSheet({
    detents: ['auto'], className: 'sh-hist',
    render(ctx) {
      ctx.el.innerHTML = `${head('История')}<div class="sheet-body">${group(historyRows(m).map(h => row({ ic: h.ic, title: h.title, sub: h.sub, value: h.value })))}</div>
        <div class="sheet-foot"><button class="btn btn-quiet" data-act="pay">Все платежи</button></div>`;
      acts(ctx.el, { pay: () => { ctx.close(); go('payments'); } });
    },
  });
}

function render(ctx, st) {
  const m = membership(), sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
  st.offTl?.(); st.offTl = null;
  if (!m) {
    const c = myClub(), sg = singleFor(c.id);
    ctx.el.innerHTML = page({
      title: 'Абонемент', large: false,
      body: `<div class="mb ${st.first ? 'rise' : ''}">
        <div class="sec mb-card">${clubCard({ kind: 'ghost', name: 'Абонемента пока нет', act: 'buy' })}</div>
        <section class="sec">${group([row({ title: 'Что входит', act: 'inc', chev: true }), row({ title: 'Клуб', value: c.short, act: 'club', chev: true })])}</section>
      </div>`,
      foot: `<button class="btn btn-y" data-act="buy">${has('buy') ? 'Выбрать абонемент' : 'Оформить абонемент'}</button>${sg && has('buy') ? `<button class="btn btn-quiet" data-act="single">Разовое посещение, ${rub(sg.price)}</button>` : ''}`,
    });
    ctx.el.classList.add('has-foot');
    return;
  }
  const say = sayOf(m), urgent = m.state === 'expired' || m.left <= 30, debt = m.due?.left ? dueLine(m.due) : '';
  ctx.el.innerHTML = page({
    title: 'Абонемент', large: false,
    body: `<div class="mb ${st.first ? 'rise' : ''}">
      <button class="sec mb-acc ${m.state === 'frozen' ? 'is-frozen' : ''}" data-act="pass" aria-label="Открыть пропуск">
        ${m.state === 'expired' ? `<b class="mb-acc-n is-word">Закончился</b>` : `<b class="mb-acc-n"><span data-days>${num(m.left)}</span><i>${days(m.left)}</i></b>`}
        <span class="mb-acc-l">${esc(typo(m.state === 'expired' ? fmt.dayY(m.end) : m.state === 'planned' ? `начнётся ${fmt.dayY(m.start)}` : `до ${fmt.dayY(m.end)}`))}</span>
        <i class="mb-acc-qr">${icon('qr')}</i>
      </button>
      ${say ? `<p class="sec mb-note t-call c-2">${esc(typo(say))}</p>` : ''}
      ${debt ? `<section class="sec">${debt}</section>` : ''}
      <section class="sec">${timelineHtml(m)}</section>
      ${m.state !== 'expired' ? `<section class="sec">${group(pocketRows(m))}</section>` : ''}
      <section class="sec">${group([
        m.next ? row({ ic: 'refresh', title: 'Новый срок', value: `с ${fmt.day(m.next.from)}`, act: 'next', chev: true }) : '',
        !urgent ? row({ ic: 'refresh', title: 'Продлить заранее', act: 'renew', chev: true }) : '',
        m.state !== 'expired' ? row({ ic: 'card', title: 'Моя карта', act: 'card', chev: true }) : '',
        row({ ic: 'club', title: 'Клуб', value: m.club.short, act: 'club', chev: true }),
      ].filter(Boolean))}</section>
      <section class="sec">${group([
        row({ ic: 'list', title: 'Что входит', act: 'inc', chev: true }),
        row({ ic: 'clock', title: 'История', act: 'hist', chev: true }),
        row({ ic: 'swap', title: 'Передать другому человеку', act: 'transfer', chev: true }),
      ])}</section>
    </div>`,
    foot: urgent ? `<button class="btn btn-y" data-act="renew">Продлить</button>` : '',
  });
  ctx.el.classList.toggle('has-foot', urgent);
  ctx.el.querySelector('.scroll').scrollTop = keep;
  st.offTl = wireTimeline(ctx.el, m, ctx);
}

screen('membership', ctx => {
  const st = { first: true, offTl: null, shown: true, dirty: false };
  const paint = () => {
    render(ctx, st);
    if (st.first) { st.first = false; const n = $('[data-days]', ctx.el); if (n) countUp(n, membership()?.left || 0, { ms: 700 }); }
  };
  paint();
  const off = store.sub(() => { if (!st.shown) { st.dirty = true; return; } if ($('.is-scrub', ctx.el)) { st.dirty = true; return; } paint(); });
  ctx.acts({
    pass: () => go('pass'), buy: () => go('buy'), single: () => go('single'), renew: () => go('renew'),
    card: () => go('card'), club: () => go('club:' + (membership()?.clubId || myClub().id)), inc: () => openIncluded(membership()?.clubId || myClub().id), hist: () => openHistory(), next: () => openNext(membership()),
    due: () => go('due'), freeze: () => openFreeze(), unfreeze: () => openUnfreeze(), guest: () => openGuest(), cocktail: () => openCocktail(), transfer: () => openTransfer(),
  });
  return { show() { st.shown = true; if (st.dirty) { st.dirty = false; paint(); } }, hide() { st.shown = false; }, destroy() { off(); st.offTl?.(); } };
});

/* ───────── общие детали листов ───────── */
const head = (title, sub = '') => `<div class="sheet-head"><h2 class="t-title2">${esc(title)}</h2>${sub ? `<p class="t-call c-2 sh-sub">${esc(typo(sub))}</p>` : ''}</div>`;
/** Лист-объяснение: что случилось и что можно сделать вместо */
function infoSheet({ ic = 'info', title, text, btn, then, quiet = 'Понятно' }) {
  return openSheet({
    detents: ['auto'], className: 'sh-info',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><span class="sh-ic">${icon(ic)}</span><h2 class="t-title2">${esc(title)}</h2><p class="t-body c-2 sh-sub">${esc(typo(text))}</p></div>
        <div class="sheet-foot">${btn ? `<button class="btn btn-y" data-act="go">${esc(btn)}</button>` : ''}<button class="btn btn-quiet" data-act="x">${esc(quiet)}</button></div>`;
      acts(ctx.el, { go: () => { ctx.close('go'); then?.(); }, x: () => ctx.close() });
    },
  });
}
/** Лента дней: n дней с from; dis(d) → причина, почему день нельзя выбрать (или пусто) */
function stripHtml(from, n, sel, dis = () => '') {
  const t = today();
  return `<div class="ds" data-scroll>${Array.from({ length: n }, (_, i) => {
    const d = iso(addDays(from, i)), x = toDate(d), off = dis(d), mon = i === 0 || x.getDate() === 1;
    return `<button type="button" class="ds-d ${d === sel ? 'is-on' : ''} ${off ? 'is-off' : ''}" data-d="${d}" ${off ? `aria-disabled="true" title="${esc(off)}"` : ''}>
      <span>${d === t ? 'сегодня' : fmt.wdS(d)}</span><b>${x.getDate()}</b><em>${mon ? fmt.short(d).split(/\s| /)[1] : ''}</em></button>`;
  }).join('')}</div>`;
}
function wireStrip(root, onPick) {
  const host = $('.ds', root); if (!host) return;
  host.addEventListener('click', e => {
    const b = e.target.closest('.ds-d'); if (!b) return;
    if (b.classList.contains('is-off')) { haptic('warning'); toast(b.title || 'Этот день выбрать нельзя'); return; }
    $$('.ds-d', host).forEach(x => x.classList.toggle('is-on', x === b)); haptic('select'); onPick(b.dataset.d);
  });
  const on = $('.ds-d.is-on', host); if (on) requestAnimationFrame(() => { host.scrollLeft = Math.max(0, on.offsetLeft - host.firstElementChild.offsetLeft); });
}

/* ───────── пауза ───────── */
export function openFreeze() {
  const m = membership();
  if (!m) return infoSheet({ ic: 'snow', title: 'Абонемента пока нет', text: 'Пауза появится вместе с абонементом: дни на неё входят в срок.', btn: 'Выбрать абонемент', then: () => go('buy') });
  if (m.state === 'expired') return infoSheet({ ic: 'snow', title: 'Абонемент закончился', text: `Срок вышел ${fmt.day(m.end)}, ставить на паузу уже нечего. Продлите, и пропуск заработает сразу.`, btn: 'Продлить', then: () => go('renew') });
  if (m.frozenNow || m.freezePlanned) return openUnfreeze();
  if (!m.freezeTotal) return infoSheet({ ic: 'snow', title: 'В этом абонементе паузы нет', text: bonusText('freeze'), btn: 'Продлить', then: () => go('renew'), quiet: 'Закрыть' });
  if (!m.freezeLeft) return infoSheet({ ic: 'snow', title: 'Дни паузы закончились', text: `Все ${count(m.freezeTotal, 'день', 'дня', 'дней')} паузы уже использованы. Новые добавятся, когда продлите абонемент.`, btn: 'Продлить', then: () => go('renew'), quiet: 'Закрыть' });

  const L = m.freezeLeft, MIN = RULES.freezeMin;
  if (L < MIN) return infoSheet({ ic: 'snow', title: `В запасе ${count(L, 'день', 'дня', 'дней')}`, text: `Пауза ставится самое меньшее на ${MIN === 7 ? 'неделю' : count(MIN, 'день', 'дня', 'дней')}. Новые дни добавятся, когда продлите абонемент.`, btn: 'Продлить', then: () => go('renew'), quiet: 'Закрыть' });
  const first = m.state === 'planned' ? m.start : today();
  let n = MIN, from = first;
  const quick = [[7, 'неделя'], [14, '2 недели'], [30, 'месяц'], [L, `все ${L}`]].filter(([d], i, a) => d <= L && a.findIndex(x => x[0] === d) === i);
  return openSheet({
    detents: ['auto'], className: 'sh-freeze',
    render(ctx) {
      ctx.el.innerHTML = `${head('Пауза', `В запасе ${count(L, 'день', 'дня', 'дней')}`)}
        <div class="sheet-body">
          <h3 class="fz-h t-foot c-2">С какого дня</h3>
          ${stripHtml(first, 14, from, d => (d >= m.end ? 'Абонемент к этому дню уже закончится' : ''))}
          <h3 class="fz-h t-foot c-2">На сколько</h3>
          <div class="fz-n" data-nodrag>
            <button class="fz-pm" data-act="minus" aria-label="Меньше">${icon('minus')}</button>
            <div class="fz-big"><b class="t-display" data-n>${n}</b><span data-u>${days(n)}</span></div>
            <button class="fz-pm" data-act="plus" aria-label="Больше">${icon('plus')}</button>
          </div>
          <div class="fz-q">${quick.map(([d, l]) => `<button class="chip ${d === n ? 'is-on' : ''}" data-q="${d}">${esc(l)}</button>`).join('')}</div>
          <div class="fz-res" aria-live="polite"><span>Закончится</span><b data-end></b><em data-was></em></div>
          <p class="fz-sum" data-sum></p>
        </div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="go"></button></div>`;
      const big = $('[data-n]', ctx.el), unit = $('[data-u]', ctx.el), sum = $('[data-sum]', ctx.el), endEl = $('[data-end]', ctx.el), wasEl = $('[data-was]', ctx.el), goBtn = $('[data-act="go"]', ctx.el);
      const upd = () => {
        big.textContent = n; unit.textContent = days(n);
        $$('.fz-q .chip', ctx.el).forEach(c => c.classList.toggle('is-on', +c.dataset.q === n));
        $('[data-act="minus"]', ctx.el).disabled = n <= MIN; $('[data-act="plus"]', ctx.el).disabled = n >= L;
        const last = addDays(from, n - 1), end2 = addDays(m.end, n);
        endEl.textContent = endDay(end2, m.end); wasEl.textContent = typo(`вместо ${endDay(m.end, end2)}`);
        const k = store.get().bookings.filter(b => b.date >= iso(from) && b.date <= iso(last)).length;
        sum.textContent = typo(`Пропуск не работает ${n === 1 ? fmt.day(from) : `с ${span(from, last)}`}${k ? `. ${count(k, 'запись', 'записи', 'записей')} на эти дни ${k === 1 ? 'отменится' : 'отменятся'}` : ''}`);
        if (!goBtn.disabled) goBtn.textContent = `Поставить на ${count(n, 'день', 'дня', 'дней')}`;
      };
      const set = (v, tick = true) => { v = clamp(Math.round(v), MIN, L); if (v === n) return; n = v; if (tick) haptic('select'); upd(); };
      acts(ctx.el, {
        minus: () => set(n - 1), plus: () => set(n + 1),
        go: b => { if (!needNet()) return; busy(b, async () => {
          const r = await backend.freeze({ from, days: n });
          if (!r.ok) { haptic('error'); toast('Не получилось поставить паузу. Напишите в поддержку, разберёмся', { ms: 3200 }); return; }
          haptic('success'); ctx.close('ok'); toast(`Поставили на паузу по ${fmt.day(addDays(from, n - 1))}`, { icon: icon('snow') });
        }); },
      });
      ctx.el.addEventListener('click', e => { const q = e.target.closest('[data-q]'); if (q) set(+q.dataset.q); });
      wireStrip(ctx.el, d => { from = d; upd(); });
      upd();
    },
  });
}

/* ───────── вернуться раньше ───────── */
export function openUnfreeze() {
  const m = membership();
  if (!m || !(m.frozenNow || m.freezePlanned)) {
    if (m && m.state !== 'expired' && m.freezeLeft) return infoSheet({ ic: 'play', title: 'Абонемент не на паузе', text: `Пропуск работает. Если уедете, поставьте абонемент на паузу: в запасе ${count(m.freezeLeft, 'день', 'дня', 'дней')}.`, btn: 'Поставить на паузу', then: () => openFreeze(), quiet: 'Закрыть' });
    return infoSheet({ ic: 'play', title: 'Абонемент не на паузе', text: m ? 'Ставить на паузу и возвращаться с неё не нужно.' : 'Пауза появится вместе с абонементом.', btn: m ? '' : 'Выбрать абонемент', then: () => go('buy'), quiet: 'Закрыть' });
  }
  const f = m.frozen, t = today(), last = addDays(f.to, -1);
  const planned = m.freezePlanned, dayNo = planned ? 0 : daysBetween(f.from, t) + 1;
  const back = planned ? f.days : f.days - (dayNo - 1), end2 = addDays(m.end, -back);
  const bars = Array.from({ length: f.days }, (_, i) => `<i class="${!planned && i < dayNo - 1 ? 'is-used' : ''} ${!planned && i === dayNo - 1 ? 'is-today' : ''}"></i>`).join('');
  return openSheet({
    detents: ['auto'], className: 'sh-unfreeze',
    render(ctx) {
      ctx.el.innerHTML = `${head(planned ? `Пауза с ${span(f.from, last)}` : `${dayNo}-й день паузы из ${f.days}`)}
        <div class="sheet-body">
          <div class="uf-days ${f.days > 30 ? 'is-dense' : ''}" aria-hidden="true">${bars}</div>
          <div class="uf-x"><span>${esc(fmt.short(f.from))}</span><span>${esc(fmt.short(last))}</span></div>
          <div class="group uf-kv"><div class="kv"><span>Вернётся в запас</span><b>${count(back, 'день', 'дня', 'дней')}</b></div><div class="kv"><span>Абонемент до</span><b>${esc(endDay(end2, m.end))}</b></div></div>
        </div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="go">${planned ? 'Отменить паузу' : 'Вернуться сегодня'}</button><button class="btn btn-quiet" data-act="x">${esc(planned ? 'Оставить как есть' : `Оставить паузу по ${fmt.day(last)}`)}</button></div>`;
      acts(ctx.el, {
        x: () => ctx.close(),
        go: b => { if (!needNet()) return; busy(b, async () => {
          const r = await backend.unfreeze();
          if (!r.ok) { haptic('error'); toast('Не получилось. Попробуйте ещё раз'); return; }
          haptic('success'); ctx.close('ok'); toast(planned ? 'Отменили паузу, дни вернулись в запас' : 'С возвращением. Пропуск снова работает', { icon: icon('check') });
        }); },
      });
    },
  });
}

/* ───────── гость ───────── */
const guestWord = { sent: 'ждём ответа', ok: 'придёт', used: 'визит состоялся', bought: 'теперь с нами', cancelled: 'отменено', expired: 'визит не состоялся' };
/** Страница гостя открывается в браузере, приложение ему не нужно. На сервере клуба это короткий адрес /g/<код>. */
function guestLink(g) {
  const d = JSON.stringify({ i: g.id, n: g.name, h: me()?.name || '', d: g.date, c: g.clubId, k: g.code, s: side() });
  const b = btoa(String.fromCharCode(...new TextEncoder().encode(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return new URL('g/', location.href.split(/[?#]/)[0]).href + '#' + b;
}
function guestText(g) {
  const c = club(g.clubId), u = me() || {};
  return `${u.name || 'Ваш друг'} приглашает вас в Atletica: ${fmt.wd(g.date)}, ${fmt.day(g.date)}, ${c.short}, ${hallLabel(g.clubId).toLowerCase()}.\nКод для входа и дорога: ${guestLink(g)}`;
}
/** Почему пригласить нельзя. Клиент ли человек и был ли он раньше, хозяину не сообщаем: это чужие данные. */
const GUEST_NO = {
  own: 'Это ваш номер. Нужен номер гостя',
  member: 'По этому номеру гостевой визит не оформить: он только для тех, кто у нас ещё не был',
  already: 'По этому номеру гостевой визит не оформить: он только для тех, кто у нас ещё не был',
  twice: 'Этого гостя вы уже пригласили, он в списке ниже',
  none: 'Гостевые визиты закончились',
};
// гость нажал «Приду» или «Не смогу» на своей странице
listen('gst/+', a => { if (a?.id && ['ok', 'no'].includes(a.s)) backend.guestEvent(a.id, a.s); });
/** Один гость: код, что с приглашением, отправить ещё раз, отменить */
function openGuestCard(id) {
  return openSheet({
    detents: ['auto'], className: 'sh-guest',
    render(ctx) {
      const paint = () => {
        const g = store.get().guests.find(x => x.id === id); if (!g) return ctx.close();
        const st = guestState(g), live = st === 'sent' || st === 'ok', step = { sent: 1, ok: 2, used: 3, bought: 3 }[st] || 0;
        ctx.el.innerHTML = `${head(g.name, `${cap(fmt.wd(g.date))}, ${fmt.day(g.date)}, ${club(g.clubId).short}`)}
          <div class="sheet-body">${step ? `<div class="gd-steps">${['Приглашён', 'Придёт', 'Визит состоялся'].map((x, i) => `<span class="${i < step ? 'is-on' : ''}">${x}</span>`).join('')}</div>` : ''}
            ${live ? `<div class="gu-card" style="margin-top:18px">${clubCard({ kind: 'yellow', name: g.name, line: 'Код гостя', note: 'гость', big: g.code, unit: '' })}</div>` : ''}
            ${st === 'bought' ? `<p class="gu-gift">${icon('gift')}<span>${esc(typo(`${g.name}: абонемент куплен, вам добавили 2 недели`))}</span></p>` : st === 'used' && RULES.friendDays ? `<p class="gu-sum">${esc(typo(`Купит абонемент от ${RULES.friendFromMonths} месяцев — вам добавится 2 недели.`))}</p>` : ''}
            ${st === 'expired' ? '<p class="gu-sum">Визит не состоялся и вернулся в запас.</p>' : st === 'cancelled' ? `<p class="gu-sum">${g.declined ? 'Гость не сможет прийти' : 'Вы отменили приглашение'}, визит вернулся в запас.</p>` : ''}</div>
          <div class="sheet-foot">${live ? `<button class="btn btn-y" data-act="send">${icon('share')}Отправить ещё раз</button><button class="btn btn-quiet" data-act="cancel">Отменить приглашение</button>` : '<button class="btn btn-quiet" data-act="x">Закрыть</button>'}</div>`;
        requestAnimationFrame(() => $('.gu-card .ccard', ctx.el)?.classList.add('is-in'));
      };
      paint(); const off = store.sub(() => { paint(); ctx.refresh(); });
      acts(ctx.el, {
        x: () => ctx.close(), send: () => sendGuest(store.get().guests.find(x => x.id === id)),
        cancel: async () => {
          const g = store.get().guests.find(x => x.id === id), y = await actionSheet({ title: 'Отменить приглашение?', note: esc(`${g.name} не сможет прийти по нему, а гостевой визит вернётся в запас.`), items: [{ id: 'yes', title: 'Отменить приглашение', danger: true }], cancel: 'Оставить' });
          if (y !== 'yes' || !needNet()) return; await backend.cancelGuest(id); pub('gst/' + id, { id, s: 'off', t: Date.now() }, { retain: true }); haptic('success'); ctx.close(); toast('Приглашение отменили, визит вернулся');
        },
      });
      return off;
    },
  });
}
async function sendGuest(g) {
  const r = await share({ title: 'Приглашение в Atletica', text: guestText(g) });
  if (r === 'copied') toast('Скопировали приглашение, вставьте его в сообщение', { icon: icon('copy') });
  else if (r === 'none') toast(`Код гостя ${g.code}. Продиктуйте его гостю`, { ms: 4200 });
}
export function openGuest() {
  const m = membership();
  if (!m) return infoSheet({ ic: 'user-plus', title: 'Абонемента пока нет', text: bonusText('guestVisits') + '.', btn: 'Выбрать абонемент', then: () => go('buy') });
  const c = m.club, sd = side(), hall = hallOf(m.clubId, sd);
  const dis = d => (d >= m.end ? 'Абонемент к этому дню уже закончится' : !hall.hours[wdOf(d)] ? `В этот день ${c.short} не работает для ${sd === 'women' ? 'женщин' : 'мужчин'}` : '');
  let date = null; for (let i = 0; i < 14 && !date; i++) { const d = iso(addDays(now(), i)); if (!dis(d)) date = d; }
  let name = '', phone = '', mode = 'form', made = null;
  return openSheet({
    detents: ['auto'], className: 'sh-guest',
    render(ctx) {
      const paint = () => {
        const mm = membership() || m, gs = store.get().guests;
        const list = gs.length ? `<h3 class="gu-h t-head">Ваши гости</h3>${group(gs.map(g => row({ ic: guestState(g) === 'bought' ? 'gift' : 'user', title: g.name, sub: fmt.day(g.date), act: 'one', data: `data-id="${g.id}"`, chev: true, right: `<span class="gu-st is-${guestState(g)}">${guestWord[guestState(g)] || ''}</span>` })))}` : '';
        if (mode === 'card' && made) {
          ctx.el.innerHTML = `${head('Гость приглашён', 'По ссылке гость подтвердит визит и получит код. Приложение ему не нужно.')}
            <div class="sheet-body">
              <div class="gu-card">${clubCard({ kind: 'yellow', name: made.name, line: `${fmt.wd(made.date)}, ${fmt.day(made.date)}, ${c.short}`, note: 'гость', big: made.code, unit: '' })}</div>
              <p class="gu-left t-foot c-2">${esc(mm.guestLeft ? `Осталось ${count(mm.guestLeft, 'гостевой визит', 'гостевых визита', 'гостевых визитов')}.` : 'Гостевые визиты на этот абонемент закончились.')}</p>
              ${list}
            </div>
            <div class="sheet-foot"><button class="btn btn-y" data-act="send">${icon('share')}Отправить</button><button class="btn btn-quiet" data-act="x">Готово</button></div>`;
          requestAnimationFrame(() => $('.gu-card .ccard', ctx.el)?.classList.add('is-in'));
          return;
        }
        const can = mm.guestLeft > 0 && mm.state !== 'expired';
        ctx.el.innerHTML = `${head('Пригласить гостя', can ? `${c.short}, ${plural(mm.guestLeft, 'остался', 'осталось', 'осталось')} ${count(mm.guestLeft, 'визит', 'визита', 'визитов')}` : '')}
          <div class="sheet-body">
            ${can ? `<label class="field gu-f"><input type="text" data-name placeholder="Имя гостя" autocomplete="off" autocapitalize="words" enterkeyhint="done" maxlength="40" value="${esc(name)}"></label>
            <label class="field gu-f"><input type="tel" inputmode="tel" data-phone placeholder="Номер телефона гостя" autocomplete="off" enterkeyhint="done" maxlength="18" value="${esc(phone)}"></label>
            <p class="hint" data-hint></p>
            <h3 class="fz-h t-foot c-2">Когда придёт</h3>
            ${stripHtml(now(), 14, date, dis)}
            <p class="gu-sum">${esc(typo(`Если гость не придёт, визит вернётся.${RULES.friendDays ? ` Если купит абонемент от ${RULES.friendFromMonths} месяцев, добавим вам 2 недели.` : ''}`))}</p>`
            : `<p class="gu-none">${esc(typo(mm.state === 'expired' ? 'Абонемент закончился, приглашать гостей по нему уже нельзя.' : mm.guestTotal ? 'Гостевые визиты на этот абонемент закончились.' : 'В этом абонементе гостевых визитов нет.'))}</p>`}
            ${list}
          </div>
          ${can ? `<div class="sheet-foot"><button class="btn btn-y" data-act="invite">Пригласить</button></div>` : `<div class="sheet-foot"><button class="btn btn-quiet" data-act="x">Закрыть</button></div>`}`;
        const inp = $('[data-name]', ctx.el);
        const ph = $('[data-phone]', ctx.el), ok = f => { f.closest('.field').classList.remove('is-bad'); const h = $('[data-hint]', ctx.el); h.textContent = ''; h.classList.remove('is-bad'); };
        if (inp) { inp.addEventListener('input', () => { name = inp.value; ok(inp); }); wirePhone(ph); ph.addEventListener('input', () => { phone = ph.value; ok(ph); }); }
        wireStrip(ctx.el, d => { date = d; });
      };
      paint();
      // гость ответил, пока лист открыт: список и остаток обновляются сами
      let last = store.get().guests.map(guestState); const off = store.sub(() => { const n = store.get().guests.map(guestState), same = n.length !== last.length || n.join() === last.join(); last = n; if (!same) { paint(); ctx.refresh(); } });
      acts(ctx.el, {
        x: () => ctx.close(),
        send: () => made && sendGuest(made),
        invite: b => {
          const nm = (name || '').trim().replace(/\s+/g, ' ');
          const bad = (sel, t) => { haptic('warning'); const i = $(sel, ctx.el), h = $('[data-hint]', ctx.el); i.closest('.field').classList.add('is-bad'); h.textContent = t; h.classList.add('is-bad'); i.focus(); };
          if (nm.length < 2) return bad('[data-name]', 'Напишите, как зовут гостя: имя будет в приглашении');
          if (phone.replace(/\D/g, '').length !== 11) return bad('[data-phone]', 'Нужен номер гостя: десять цифр после +7');
          if (!date) { toast('Выберите день визита'); return; }
          if (!needNet()) return;
          busy(b, async () => {
            document.activeElement?.blur?.();
            const r = await backend.inviteGuest({ name: cap(nm), phone, date, clubId: m.clubId });
            if (!r.ok) return bad('[data-phone]', GUEST_NO[r.error] || 'Не получилось пригласить. Попробуйте ещё раз');
            haptic('success'); made = r.guest; mode = 'card'; name = ''; phone = ''; paint(); ctx.refresh();
          });
        },
        one: b => { const id = b.dataset.id; ctx.close(); setTimeout(() => openGuestCard(id), 200); },
      });
      return off;
    },
  });
}

/* ───────── коктейль: экран для бармена ───────── */
export function openCocktail() {
  const m = membership();
  if (!m) return infoSheet({ ic: 'glass', title: 'Абонемента пока нет', text: bonusText('cocktails') + '.', btn: 'Выбрать абонемент', then: () => go('buy') });
  if (!m.cocktailsLeft || m.state === 'expired') return infoSheet({ ic: 'glass', title: m.cocktailsTotal ? 'Коктейли закончились' : 'В этом абонементе коктейлей нет', text: bonusText('cocktails') + '.', quiet: 'Закрыть' });
  let timer = 0;
  return openSheet({
    detents: ['auto'], className: 'sh-cocktail',
    render(ctx) {
      const u = me() || {};
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Покажите бармену</h2></div>
        <div class="sheet-body">
          <div class="ck">
            <div class="ck-n"><b class="t-display tnum">${m.cocktailsLeft}</b><span>${esc(plural(m.cocktailsLeft, 'коктейль остался', 'коктейля осталось', 'коктейлей осталось'))}<br>из ${num(m.cocktailsTotal)} по абонементу</span></div>
            <div class="ck-who"><b>${esc(u.name || '')}</b><span>${esc(`${m.club.short}, ${hallLabel(m.clubId).toLowerCase()}`)}</span></div>
            <div class="ck-live"><i class="dot is-on is-live"></i><span data-clock></span></div>
          </div>
          <p class="t-foot c-2 ck-s">${esc('Коктейль отметит бармен')}</p>
        </div>
        <div class="sheet-foot"><button class="btn btn-quiet" data-act="x">Закрыть</button></div>`;
      const clk = $('[data-clock]', ctx.el), tick = () => { const d = now(); clk.textContent = `${fmt.day(d)}, ${fmt.time(d)}:${String(d.getSeconds()).padStart(2, '0')}`; };
      tick(); timer = setInterval(tick, 1000);
      acts(ctx.el, { x: () => ctx.close() });
      return () => clearInterval(timer);
    },
  });
}

/* ───────── переоформление: условия из прайса клуба, оформляет администратор ───────── */
export function openTransfer() {
  const svc = (DATA.SERVICES || []).find(s => s.id === 'svc-5'), m = membership();
  // «2 000 ₽ в «Этажах» и Миркато, 3 000 ₽ на Бейбулатова …»: сразу говорим цену своего клуба, остальное — под «Подробнее»
  const part = String(svc?.price || '').split(/, (?=\d)/).find(p => p.includes({ beybulatova: 'Бейбулатова', etazhi: 'Этажах', mirkato: 'Миркато' }[m?.clubId] || '—')), price = /^[\d\s]+₽/.exec(part || '')?.[0];
  const started = !m || m.state !== 'planned';
  return openSheet({
    detents: ['auto'], className: 'sh-transfer',
    render(ctx) {
      ctx.el.innerHTML = `${head('Передать другому человеку', !started ? 'Бесплатно, пока вы не начали ходить' : price ? `Стоит ${price}, можно один раз` : 'Можно один раз')}
        <div class="sheet-body">
          ${group([fold('Подробнее', '', [svc?.price, svc?.note, 'Оформляет администратор клуба'].filter(Boolean).map(s => `<p>${esc(typo(cap(s).replace(/ — /g, ', ').replace(/\.?$/, '.')))}</p>`).join(''))])}
        </div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="go">Оставить заявку</button></div>`;
      ctx.el.addEventListener('toggle', () => ctx.refresh(), true);
      acts(ctx.el, {
        go: b => { if (!needNet()) return; busy(b, async () => {
          await backend.lead({ kind: 'transfer', text: 'Заявка на переоформление абонемента на другого человека' });
          haptic('success'); ctx.close('ok'); toast('Отправили заявку администратору', { icon: icon('check') });
        }); },
      });
    },
  });
}

route('freeze', () => openFreeze());
route('unfreeze', () => openUnfreeze());
route('guest', () => openGuest());
route('cocktail', () => openCocktail());
route('transfer', () => openTransfer());
