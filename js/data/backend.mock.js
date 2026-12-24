// «Сервер» прототипа. Единственное место, где меняется состояние.
// Настоящий сервер подключается заменой этого файла на backend.http.js с теми же функциями:
// каждая возвращает Promise, экран ждёт его и рисует результат; хранилище остаётся кэшем на телефоне.
// Платежей здесь нет: pay() изображает ответ банка, деньги не списываются.
import { store, DEFAULTS, DEMO_USER, DEMO_USER_W, tariff, basePrice, promo, club, tariffsFor, hallById, today, now, addMonths, rnd, wdOf, monthsWord, isDayTariff, membership, classesOn, balance, refundable, guestOnce, guestState } from './model.js';
import { RULES } from './rules.js';
import { newKey, newId } from './passcode.js';
import { iso, addDays, daysBetween, uid, toDate, fmt, rub } from '../core/dom.js';

const S = () => store.get();
const lag = (a = 280, b = 520) => new Promise(r => setTimeout(r, FAST ? 0 : a + Math.random() * (b - a)));
const FAST = typeof location !== 'undefined' && /[?&]fast=1/.test(location.search);
const code6 = () => String(100000 + Math.floor(Math.random() * 899999));

/** Что получил клуб: запись в ленту для показа владельцу + сообщение странице сравнения (если приложение стоит в её рамке) */
function gain(s, kind, title, amount = 0) {
  const e = { t: now().toISOString(), kind, title, amount };
  s.ledger.unshift(e);
  try { if (window.parent !== window) window.parent.postMessage({ atl3: 'gain', ...e }, '*'); } catch { }
}
function note(s, kind, title, text, go) { s.notes.unshift({ id: uid('n'), t: now().toISOString(), kind, title, text, go: go || null, read: false }); }
function payment(s, { kind, title, sub, amount, method }) {
  const p = { id: uid('p'), t: now().toISOString(), kind, title, sub, amount, method, receipt: code6() };
  s.payments.unshift(p); return p;
}
const methodName = m => (m === 'account' ? 'Со счёта' : m === 'sbp' ? 'СБП' : (() => { const c = S().cards.find(x => x.id === m); return c ? `${c.brand} ·· ${c.last4}` : 'Карта'; })());

/* ───────── вход ───────── */
export async function requestCode(phone) { await lag(); return { ok: true, phone }; }
/** В прототипе подходит любой код из четырёх цифр */
export async function confirmCode({ phone, code, name, side }) {
  await lag(400, 700);
  if (!/^\d{4}$/.test(code)) return { ok: false, error: 'Код из четырёх цифр' };
  store.set(s => { s.device = { name: phoneName(), since: today() }; s.syncAt = Date.now(); s.secret = newKey(); s.passId = newId(); s.user = { name: name || (side === 'women' ? DEMO_USER_W.name : DEMO_USER.name), phone, side: side || 'men' }; });
  return { ok: true };
}
export async function updateUser(patch) { store.set(s => { Object.assign(s.user, patch); }); return { ok: true }; }
export async function signOut() { store.reset(); return { ok: true }; }
/** Удалить аккаунт: всё, что приложение хранит о человеке на этом телефоне, стирается */
export async function deleteAccount() { await lag(); store.reset(); return { ok: true }; }

/* ───────── деньги ───────── */
export async function addCard({ number }) { await lag(); const c = { id: uid('c'), brand: /^2/.test(number) ? 'Мир' : /^4/.test(number) ? 'Visa' : 'Карта', last4: number.replace(/\D/g, '').slice(-4) }; store.set(s => { s.cards.push(c); s.payMethod = c.id; }); return c; }
export async function removeCard(id) { store.set(s => { s.cards = s.cards.filter(c => c.id !== id); if (s.payMethod === id) s.payMethod = 'sbp'; }); return { ok: true }; }
export async function setPayMethod(m) { store.set(s => { s.payMethod = m; }); return { ok: true }; }

/* ───────── счёт ─────────
   Настоящий сервер: POST /v1/topups → ссылка банка → GET /v1/topups/{id}; баланс и движения — лицевой счёт клуба. */
const keepMethod = (s, m) => { if (m !== 'account') s.payMethod = m; };   // счёт — не «карта по умолчанию»: его выбирают каждый раз
function spend(s, { title, sub, amount }) { const o = { id: uid('a'), t: now().toISOString(), kind: 'spend', title, sub, amount: -amount, status: 'ok', receipt: code6() }; s.account.unshift(o); return o; }
/** Как банк отвечает в показе: 'ok' | 'fail' | 'net' (связь пропала после оплаты). Задаётся в листе «Показ» или ?bank=fail */
const BANK = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('bank') : null;
export const bankMode = () => S().flags.bank || BANK || 'ok';
/** Пополнить счёт: свой или близкого (to — запись из people) → {ok, op} | {ok:false, op, net?} */
export async function topUp({ amount, method = S().payMethod, to = null, email }) {
  let o; const mode = bankMode();
  store.set(s => {
    if (email && s.user) s.user.email = email; keepMethod(s, method);
    o = { id: uid('a'), t: now().toISOString(), kind: 'top', title: to ? `Пополнение для: ${to.name}` : 'Пополнение', sub: methodName(method), amount, status: 'wait', method, receipt: '', to: to ? to.name : '' };
    s.account.unshift(o);
  });
  await lag(900, 1400);
  if (mode === 'net') return { ok: false, net: true, op: o };
  settleTop(o.id, mode !== 'fail');
  return { ok: mode !== 'fail', op: S().account.find(x => x.id === o.id) };
}
function settleTop(id, ok) {
  store.set(s => {
    const o = s.account.find(x => x.id === id); if (!o || o.status !== 'wait') return;
    o.status = ok ? 'ok' : 'fail'; if (ok) o.receipt = code6();
    if (ok) { gain(s, 'topup', o.to ? 'Пополнен счёт близкого' : 'Пополнен счёт', o.amount); note(s, 'money', o.to ? `Счёт пополнен: ${o.to}` : `Счёт пополнен на ${rub(o.amount)}`, `Чек пришёл на ${s.user?.email || 'почту'}.`, 'account'); }
    else note(s, 'money', 'Счёт не пополнен', 'Банк не подтвердил оплату, деньги не списаны.', 'account');
  });
}
/** Проверить пополнения, по которым ответ банка не дошёл (связь вернулась, приложение открыли снова) → сколько дошло */
export async function checkTops() {
  const w = S().account.filter(o => o.status === 'wait'); if (!w.length) return 0;
  await lag(500, 800); w.forEach(o => settleTop(o.id, true)); return w.length;
}
/** Вернуть остаток пополнения: деньги держим до решения администратора, возврат идёт туда же, откуда пришли */
export async function refund({ id, amount }) {
  await lag(); let ok = false;
  store.set(s => { const src = s.account.find(x => x.id === id), max = refundable(src); if (!src || amount < 1 || amount > max) return; s.account.unshift({ id: uid('a'), t: now().toISOString(), kind: 'refund', title: 'Возврат', sub: `На ${src.sub === 'СБП' ? 'счёт в банке через СБП' : src.sub}`, amount: -amount, status: 'asked', back: id, receipt: '' }); ok = true; });
  return { ok };
}
export async function cancelRefund(id) { await lag(); store.set(s => { s.account = s.account.filter(o => !(o.id === id && o.status === 'asked')); }); return { ok: true }; }
/** «Это не я»: списание или вход, которого человек не делал */
export async function dispute({ id, visit }) {
  await lag();
  store.set(s => { const o = id && s.account.find(x => x.id === id), v = visit && s.visits.find(x => x.t === visit); if (o) o.disputed = true; if (v) v.disputed = true; note(s, 'support', o ? 'Проверяем списание' : 'Проверяем вход', 'Администратор разберётся и ответит здесь.', o ? 'account' : 'entry'); });
  return { ok: true };
}
/** Доплата по рассрочке: целиком или частью */
export async function payDue({ amount, method = S().payMethod }) {
  await lag(700, 1100);
  if (method === 'account' && balance() < amount) return { ok: false, short: amount - balance() };
  if (method !== 'account' && bankMode() !== 'ok') return { ok: false, net: bankMode() === 'net' };
  let p;
  store.set(s => { const d = s.membership?.due; if (!d) return; const n = Math.min(amount, d.left); if (method === 'account') spend(s, { title: 'Доплата за абонемент', sub: club(s.membership.clubId).short, amount: n }); d.left -= n; keepMethod(s, method); p = payment(s, { kind: 'due', title: 'Доплата за абонемент', sub: club(s.membership.clubId).short, amount: n, method: methodName(method) }); s.membership.log.push({ t: today(), what: `Доплата ${rub(n)}` }); });
  return { ok: !!p, payment: p };
}
/** Близкий, которому можно пополнить счёт. Сервер отвечает только «такой клиент есть»: ни остатка, ни фамилии не показывает. */
export async function addPerson({ name, phone }) {
  await lag();
  if (/0000$/.test(phone.replace(/\D/g, ''))) return { ok: false, error: 'По этому номеру в клубе никого нет. Проверьте цифры' };
  const p = { id: uid('w'), name, phone }; store.set(s => { s.people.push(p); }); return { ok: true, person: p };
}
export async function removePerson(id) { store.set(s => { s.people = s.people.filter(p => p.id !== id); }); return { ok: true }; }

/* ───────── телефон и вход ───────── */
const phoneName = () => { const u = typeof navigator !== 'undefined' ? navigator.userAgent : ''; return /iPhone/.test(u) ? 'iPhone' : /Android/.test(u) ? (/;\s*([^;)]+?)(?:\s+Build|\))/.exec(u.replace(/^.*Android [\d.]+/, ';'))?.[1] || 'Телефон Android').slice(0, 24) : 'Этот телефон'; };
export function synced() { if (Date.now() - (S().syncAt || 0) > 60000) store.set(s => { s.syncAt = Date.now(); }); }
/** Можно ли войти с этим номером на новом телефоне: null — можно, иначе день, с которого можно. Сервер отвечает это после верного кода из SMS. */
export const deviceLocked = phone => (/0000$/.test(phone) ? iso(addDays(now(), RULES.deviceDays - 12)) : null);
/** Потерян телефон: пропуск на нём перестаёт работать, на новом вход не открывается (его открывает менеджер или срок) */
export async function closePass() { await lag(); return { ok: true }; }

function newMembership(t, start, prev) {
  return { id: uid('m'), tariffId: t.id, clubId: t.clubId, hallId: t.hallId, title: t.title, months: t.months, price: promo() && start < promo().from ? basePrice(t) : t.price, day: isDayTariff(t), start, end: iso(addMonths(start, t.months)), freezeLeft: t.freezeDays || 0, freezeTotal: t.freezeDays || 0, guestLeft: t.guestVisits || 0, guestTotal: t.guestVisits || 0, cocktailsLeft: t.cocktails || 0, cocktailsTotal: t.cocktails || 0, frozen: null, log: [...(prev?.log || []), { t: today(), what: 'Куплен' }] };
}
/** Купить абонемент → {ok, payment} */
export async function buy({ tariffId, start = today(), method = S().payMethod }) {
  await lag(700, 1100);
  const t = tariff(tariffId); let p;
  if (method === 'account' && balance() < t.price) return { ok: false, short: t.price - balance() };
  store.set(s => {
    if (method === 'account') spend(s, { title: `Абонемент на ${monthsWord(t.months)}`, sub: club(t.clubId).short, amount: t.price });
    s.membership = newMembership(t, start);
    s.clubId = t.clubId; keepMethod(s, method); s.single = null;
    p = payment(s, { kind: 'buy', title: `Абонемент на ${monthsWord(t.months)}`, sub: `${club(t.clubId).short}, ${hallById(t.hallId).name.toLowerCase()}`, amount: t.price, method: methodName(method) });
    gain(s, 'sale', `Продан абонемент на ${monthsWord(t.months)}`, t.price);
    note(s, 'money', 'Абонемент оформлен', `${club(t.clubId).short}, ${monthsWord(t.months)}. Пропуск уже работает.`, 'pass');
  });
  return { ok: true, payment: p };
}
/** Продлить: новый срок прибавляется к концу текущего; остатки старого срока действуют до его конца, бонусы нового начнутся вместе с ним → {ok, payment} */
export async function renew({ tariffId, method = S().payMethod }) {
  await lag(700, 1100);
  const t = tariff(tariffId); let p;
  if (method === 'account' && balance() < t.price) return { ok: false, short: t.price - balance() };
  store.set(s => {
    if (method === 'account') spend(s, { title: `Продление на ${monthsWord(t.months)}`, sub: club(t.clubId).short, amount: t.price });
    const m = s.membership, live = !!m && daysBetween(today(), m.end) > 0, base = live ? m.end : today();
    const months = (live ? m.months || 0 : 0) + t.months, carry = live ? { freeze: m.freezeLeft || 0, guest: m.guestLeft || 0, cocktails: m.cocktailsLeft || 0 } : { freeze: 0, guest: 0, cocktails: 0 };
    s.membership = { ...(m || {}), id: m?.id || uid('m'), tariffId: t.id, clubId: t.clubId, hallId: t.hallId, title: live ? monthsWord(months) : t.title, months, price: t.price, day: isDayTariff(t), start: live ? m.start : today(), end: iso(addMonths(base, t.months)),
      freezeLeft: live ? carry.freeze : t.freezeDays || 0, freezeTotal: live ? m.freezeTotal : t.freezeDays || 0, guestLeft: live ? carry.guest : t.guestVisits || 0, guestTotal: live ? m.guestTotal : t.guestVisits || 0, cocktailsLeft: live ? carry.cocktails : t.cocktails || 0, cocktailsTotal: live ? m.cocktailsTotal : t.cocktails || 0,
      next: live ? { from: m.end, freeze: t.freezeDays || 0, guest: t.guestVisits || 0, cocktails: t.cocktails || 0 } : null, frozen: live ? m.frozen || null : null, log: [...(m?.log || []), { t: today(), what: 'Продлён' }] };
    keepMethod(s, method);
    p = payment(s, { kind: 'renew', title: `Продление на ${monthsWord(t.months)}`, sub: `${club(t.clubId).short}, ${hallById(t.hallId).name.toLowerCase()}`, amount: t.price, method: methodName(method) });
    gain(s, 'renewal', `Продление на ${monthsWord(t.months)}`, t.price);
    note(s, 'money', 'Абонемент продлён', `Новый срок добавлен к текущему.`, 'membership');
  });
  return { ok: true, payment: p };
}
/** Разовое посещение на сегодня → {ok, payment} */
export async function buySingle({ tariffId, method = S().payMethod }) {
  await lag(700, 1100);
  const t = tariff(tariffId); let p;
  if (method === 'account' && balance() < t.price) return { ok: false, short: t.price - balance() };
  store.set(s => {
    if (method === 'account') spend(s, { title: 'Разовое посещение', sub: club(t.clubId).short, amount: t.price });
    keepMethod(s, method); s.single = { clubId: t.clubId, hallId: t.hallId, date: today(), code: code6() }; if (!s.membership) s.clubId = t.clubId;
    p = payment(s, { kind: 'single', title: 'Разовое посещение', sub: `${club(t.clubId).short}, ${hallById(t.hallId).name.toLowerCase()}`, amount: t.price, method: methodName(method) });
    gain(s, 'single', 'Разовое посещение', t.price);
  });
  return { ok: true, payment: p };
}

/* ───────── заморозка ───────── */
/** Заморозить на days дней с даты from: конец абонемента сдвигается на эти дни */
export async function freeze({ from = today(), days }) {
  await lag();
  let ok = false;
  store.set(s => { const m = s.membership; if (m?.frozen && today() >= m.frozen.to) m.frozen = null; if (!m || m.frozen || days < RULES.freezeMin || days > m.freezeLeft) return; m.frozen = { from, days, to: iso(addDays(from, days)) }; m.end = iso(addDays(m.end, days)); m.freezeLeft -= days; s.bookings = s.bookings.filter(b => b.date < iso(from) || b.date >= m.frozen.to); m.log.push({ t: today(), what: `Заморозка на ${days} дн.` }); note(s, 'pass', from > today() ? `Пауза начнётся ${fmt.day(from)}` : `Абонемент на паузе по ${fmt.day(addDays(from, days - 1))}`, `Срок сдвинулся: абонемент до ${fmt.dayY(m.end)}.`, 'membership'); gain(s, 'keep', `Пауза вместо пропавших дней: ${days} дн.`); ok = true; });
  return { ok };
}
/** Разморозить сейчас: неиспользованные дни возвращаются в запас, конец абонемента — назад → {ok, back} */
export async function unfreeze() {
  await lag();
  let back = 0, ok = false;
  store.set(s => { const m = s.membership; if (!m?.frozen) return; const used = Math.max(0, Math.min(m.frozen.days, daysBetween(m.frozen.from, today()))); back = m.frozen.days - used; m.end = iso(addDays(m.end, -back)); m.freezeLeft += back; m.frozen = null; m.log.push({ t: today(), what: 'Разморозка' }); gain(s, 'back', 'Человек вернулся с паузы раньше срока'); ok = true; });
  return { ok, back };
}

/* ───────── вход в клуб ───────── */
/** Отметка входа. На настоящем сервере её ставит турникет; в прототипе — касание кода на экране пропуска. */
export async function checkIn(clubId = S().membership?.clubId || S().single?.clubId || S().clubId) {
  let first = false;
  store.set(s => { const t = today(); first = !s.visits.some(v => iso(v.t) === t); if (first) { s.visits.unshift({ t: now().toISOString(), clubId, min: 0 }); gain(s, 'visit', 'Вход по пропуску из приложения'); } });
  return { ok: true, first };
}

/* ───────── записи ───────── */
/** Записаться на занятие (c — строка из model.classesOn). Мест нет — встаёт в лист ожидания с номером. */
export async function bookClass(c) {
  await lag(180, 320);
  let res;
  store.set(s => {
    if (s.bookings.some(b => b.id === c.key)) { res = { ok: true, already: true }; return; }
    const wait = c.left > 0 ? 0 : 1 + Math.floor(rnd('w' + c.key) * 3);
    s.bookings.push({ id: c.key, kind: 'class', date: c.date, time: c.time, title: c.title, trainer: c.trainer, clubId: c.clubId, hallId: c.hallId, classId: c.id, durationMin: c.durationMin || 60, wait });
    s.bookings.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    gain(s, 'booking', wait ? `Лист ожидания: ${c.title}` : `Запись на занятие: ${c.title}`);
    res = { ok: true, wait };
  });
  return res;
}
/** Записаться к тренеру на час. Стоимость персональной тренировки называет тренер: в базовом прайсе её нет. */
export async function bookPT({ trainer, date, time }) {
  await lag(180, 320);
  const id = `pt-${trainer.id}@${date}T${time}`;
  store.set(s => {
    if (s.bookings.some(b => b.id === id)) return;
    s.bookings.push({ id, kind: 'pt', date, time, title: 'Тренировка с тренером', trainer: trainer.name, trainerId: trainer.id, clubId: trainer.clubId, hallId: trainer.hallId, durationMin: 60, wait: 0 });
    s.bookings.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    gain(s, 'pt', `Заявка на персональную тренировку: ${trainer.name}`);
    note(s, 'booking', 'Тренер получил вашу заявку', `${trainer.name} подтвердит время и напишет вам.`, 'bookings');
  });
  return { ok: true, id };
}
export async function cancelBooking(id) { await lag(120, 220); store.set(s => { s.bookings = s.bookings.filter(b => b.id !== id); }); return { ok: true }; }

/* ───────── гости ───────── */
/** Пригласить → {ok, guest} | {ok:false, error:'own'|'member'|'already'|'twice'|'none'}
 *  Был ли человек гостем, знает только клуб: по телефону, у всех хозяев сразу. В показе: номер на 1111 — клиент клуба, на 0000 — уже был гостем. */
export async function inviteGuest({ name, phone = '', date, clubId }) {
  await lag();
  const d10 = x => String(x || '').replace(/\D/g, '').slice(-10), ph = d10(phone), once = guestOnce();
  if (ph && ph === d10(S().user?.phone)) return { ok: false, error: 'own' };
  if (/1111$/.test(ph)) return { ok: false, error: 'member' };
  if (S().guests.some(g => d10(g.phone) === ph && ['sent', 'ok'].includes(guestState(g)))) return { ok: false, error: 'twice' };
  if (once && (/0000$/.test(ph) || S().guests.some(g => d10(g.phone) === ph && ['used', 'bought'].includes(g.status)))) return { ok: false, error: 'already' };
  let g = null;
  store.set(s => { const m = s.membership; if (!m || m.guestLeft <= 0) return; m.guestLeft--; g = { id: uid('g'), name, phone, date, clubId, code: code6(), status: 'sent' }; s.guests.unshift(g); gain(s, 'guest', `Гостевой визит: в клуб придёт новый человек`); });
  return g ? { ok: true, guest: g } : { ok: false, error: 'none' };
}
/** Что стало с гостем: 'ok' — подтвердил, 'no' — отказался, 'used' — пришёл, 'bought' — купил абонемент от полугода */
export function guestEvent(id, what) {
  store.set(s => {
    const g = s.guests.find(x => x.id === id), m = s.membership; if (!g) return; const st = guestState(g);
    if (what === 'ok' && st === 'sent') { g.status = 'ok'; note(s, 'pass', `${g.name}: гость подтвердил визит`, `${fmt.day(g.date)}. Код уже у гостя.`, 'guest'); }
    if (what === 'no' && (st === 'sent' || st === 'ok')) { g.status = 'cancelled'; g.declined = true; if (m) m.guestLeft++; note(s, 'pass', `${g.name}: гость не сможет прийти`, 'Гостевой визит вернулся в запас.', 'guest'); }
    if (what === 'used' && (st === 'sent' || st === 'ok')) { g.status = 'used'; note(s, 'pass', `${g.name}: гость в клубе`, 'Гостевой визит списан.', 'guest'); }
    if (what === 'bought' && g.status !== 'bought') { g.status = 'bought'; if (m && RULES.friendDays) { m.end = iso(addDays(m.end, RULES.friendDays)); m.log.push({ t: today(), what: `Друг купил абонемент: +${RULES.friendDays} дн.` }); note(s, 'pass', `${g.name} теперь с нами: +2 недели вам`, `Абонемент действует до ${fmt.dayY(m.end)}. Спасибо, что порекомендовали клуб.`, 'membership'); gain(s, 'friend', 'Друг купил абонемент'); } }
  });
}
/** День приглашения прошёл, гость не пришёл: визит возвращается в запас сам */
export function sweepGuests() { if (S().guests.some(g => guestState(g) === 'expired' && !g.returned)) store.set(s => { for (const g of s.guests) if (guestState(g) === 'expired' && !g.returned) { g.returned = true; if (s.membership) s.membership.guestLeft++; } }); }
export async function cancelGuest(id) { store.set(s => { const g = s.guests.find(x => x.id === id); if (!g || !['sent', 'ok'].includes(guestState(g))) return; g.status = 'cancelled'; if (s.membership) s.membership.guestLeft++; }); return { ok: true }; }

/* ───────── настройки, уведомления, мелочи ───────── */
export async function setSetting(k, v) { store.set(s => { s.settings[k] = v; }); return { ok: true }; }
export async function setGoal(n) { store.set(s => { s.goal = Math.max(1, Math.min(6, n)); }); return { ok: true }; }
export async function setClub(id) { store.set(s => { s.clubId = id; }); return { ok: true }; }
export async function setRouteApp(id) { store.set(s => { s.routeApp = id; }); return { ok: true }; }
export async function readNotes() { store.set(s => { s.notes.forEach(n => { n.read = true; }); }); return { ok: true }; }
export function flag(k, v = true) { store.set(s => { s.flags[k] = v; }); }
/** Заявка в отдел продаж или вопрос администратору (то, что в приложении не оформляется) */
export async function lead({ kind, text }) { await lag(); store.set(s => { gain(s, 'lead', text || 'Заявка в отдел продаж'); note(s, 'support', 'Заявка у администратора', 'Ответим в рабочее время клуба.', null); }); return { ok: true }; }
/** Сообщить о проблеме в зале: kind — 'broken' | 'clean' | 'other', photos — сколько фото приложено (сами фото в показе никуда не уходят) */
export async function report({ kind, text, clubId, photos = 0 }) { await lag(); store.set(s => { gain(s, 'report', `Сообщение о проблеме в зале${photos ? `, фото: ${photos}` : ''}`); note(s, 'support', 'Сообщение у администратора клуба', 'Напишем сюда, когда разберёмся.', null); }); return { ok: true }; }
export async function rateVisit({ stars, text }) { await lag(150, 260); store.set(s => { s.flags.rated = today(); gain(s, 'review', `Оценка визита: ${stars} из 5${text ? ', с комментарием' : ''}`); }); return { ok: true }; }
export function chatPush(msg) { store.set(s => { s.chat.push({ ...msg, t: now().toISOString() }); if (s.chat.length > 60) s.chat.splice(0, s.chat.length - 60); }); }
export function chatClear() { store.set(s => { s.chat = []; }); }

/* ───────── перемотка для показа ───────── */
function demoVisits(daysBack, clubId, perWeek = 3) {
  const out = [], t = now();
  for (let i = 1; i <= daysBack; i++) {
    const d = addDays(t, -i), wd = wdOf(d), r = rnd('v' + iso(d));
    const season = 1 - .35 * Math.max(0, Math.sin((i - 150) / 28)) * (i > 130 && i < 200 ? 1 : 0);   // летом ходил реже — в графиках это видно
    const p = [0, .62, .3, .58, .22, .5, .34, .12][wd] * (perWeek / 3) * season;
    if (r < p) { const x = new Date(d); x.setHours(wd >= 6 ? 11 + Math.floor(r * 30) % 3 : 18 + Math.floor(r * 40) % 3, Math.floor(r * 977) % 60, 0, 0); out.push({ t: x.toISOString(), clubId, min: 55 + Math.floor(r * 613) % 50 }); }
  }
  return out;
}
/** Перемотка состояния: 'guest' | 'fresh' | 'regular' | 'ending' | 'frozen' | 'due' (рассрочка) | 'new' (до входа) */
export function demo(preset, sd) {
  const side0 = sd || S().user?.side || 'men';
  if (preset === 'new') return store.reset({ flags: {} });
  const user = S().user && S().user.side === side0 ? S().user : (side0 === 'women' ? DEMO_USER_W : DEMO_USER), clubId = 'beybulatova';
  const t12 = tariffsFor(clubId, side0).find(t => t.months === 12 && !isDayTariff(t)) || tariffsFor(clubId, side0)[0];
  const base = { ...structuredClone(DEFAULTS), user, secret: S().secret, passId: S().passId, clubCards: { have: ['core', 'ramadan'], on: 'core' }, cardNo: S().cardNo, device: { name: phoneName(), since: iso(addDays(now(), -12)) }, syncAt: Date.now(), settings: S().settings, goal: 3, cards: preset === 'guest' ? [] : [{ id: 'c1', brand: 'Мир', last4: '4421' }], flags: { onboarded: true } };
  const mk = (start, extra = {}) => ({ ...newMembership(t12, iso(start)), log: [{ t: iso(start), what: 'Куплен' }], ...extra });
  const payOf = start => [{ id: uid('p'), t: new Date(toDate(iso(start))).toISOString(), kind: 'buy', title: `Абонемент на ${monthsWord(12)}`, sub: `${club(clubId).short}, ${hallById(t12.hallId).name.toLowerCase()}`, amount: basePrice(t12), method: 'СБП', receipt: '482115' }];
  const t = now(), ago = (d, h = 10) => { const x = addDays(t, -d); x.setHours(h, 12, 0, 0); return x.toISOString(); };
  // движения по счёту: названия и цены — из прайса клуба (детская комната 100 ₽ за первый час и 50 ₽ далее, солярий 100 ₽ за минуту)
  const op = (d, h, kind, title, amount, sub) => ({ id: uid('a'), t: ago(d, h), kind, title, sub, amount, status: 'ok', receipt: code6(), to: '' });
  const acc = [op(1, 20, 'spend', 'Детская комната, 2 часа', -150, club(clubId).short), op(6, 19, 'spend', 'Бар', -460, club(clubId).short), op(9, 18, 'top', 'Пополнение', 2000, 'СБП'), op(20, 12, 'spend', 'Солярий, 5 минут', -500, club(clubId).short), op(34, 18, 'top', 'Пополнение', 500, 'Мир ·· 4421')];
  const kin = [{ id: 'w1', name: side0 === 'women' ? 'Сын Али' : 'Дочь Сафия', phone: '+7 928 555-02-10' }];
  const notesBase = [
    { id: uid('n'), t: ago(0, Math.max(8, t.getHours() - 2)), kind: 'club', title: 'В субботу зал открыт с 08:00', text: 'По выходным клуб работает с 08:00 до 23:00.', go: 'clubs', read: false },
    { id: uid('n'), t: '2026-10-21T19:12:00', kind: 'news', title: '«Миркато» открыт', text: 'Третий клуб Atletica принимает гостей. Посмотрите, как туда добраться.', go: 'news:mirkato-otkryt', read: true },
  ];
  if (preset === 'guest') return store.reset({ ...base, notes: notesBase.slice(1) });
  if (preset === 'fresh') return store.reset({ ...base, membership: mk(t), payments: payOf(t), notes: [{ id: uid('n'), t: ago(0, t.getHours()), kind: 'money', title: 'Абонемент оформлен', text: 'Пропуск уже работает.', go: 'pass', read: false }, ...notesBase] });
  if (preset === 'regular' || preset === 'frozen') {
    const start = addDays(t, -243), m = mk(start, { guestLeft: Math.max(0, (t12.guestVisits || 0) - 1), cocktailsLeft: Math.max(0, (t12.cocktails || 0) - 8), freezeLeft: Math.max(0, (t12.freezeDays || 0) - 14), log: [{ t: iso(start), what: 'Куплен' }, { t: iso(addDays(t, -120)), what: 'Заморозка на 14 дн.' }] });
    m.end = iso(addDays(m.end, 14));
    if (preset === 'frozen') { m.frozen = { from: iso(addDays(t, -3)), days: 10, to: iso(addDays(t, 7)) }; m.end = iso(addDays(m.end, 10)); m.freezeLeft -= 10; }
    const visits = demoVisits(243, clubId).filter(v => { const n = daysBetween(v.t, t); return (preset !== 'frozen' || n > 3) && !(n > 105 && n <= 120); });   // на паузе в зал не ходят
    if (preset === 'regular') { const a = addDays(t, -1); a.setHours(19, 12, 0, 0); if (!visits.some(v => iso(v.t) === iso(a))) visits.unshift({ t: a.toISOString(), clubId, min: 74 }); }
    // траты в баре и солярии — в те дни и часы, когда человек был в клубе
    for (const o of acc) if (o.kind === 'spend') { const v = visits.reduce((b, x) => (!b || Math.abs(new Date(x.t) - new Date(o.t)) < Math.abs(new Date(b.t) - new Date(o.t)) ? x : b), null); if (v) o.t = new Date(+new Date(v.t) + Math.max(10, (v.min || 60) - 8) * 6e4).toISOString(); }
    const bookings = [];
    if (preset === 'regular' && side0 === 'women') { for (let i = 0; i < 4 && !bookings.length; i++) { const c = classesOn(addDays(t, i), { clubId, sd: 'women' }).find(x => !x.past && x.left > 0); if (c) bookings.push({ id: c.key, kind: 'class', date: c.date, time: c.time, title: c.title, trainer: c.trainer, clubId: c.clubId, hallId: c.hallId, classId: c.id, durationMin: 60, wait: 0 }); } }
    return store.reset({ ...base, membership: m, visits, bookings, payments: payOf(start), account: acc, people: kin, guests: [{ id: uid('g'), name: side0 === 'women' ? 'Мадина' : 'Руслан', phone: '+7 928 555-03-14', date: iso(addDays(t, -40)), clubId, code: '553201', status: 'used' }], notes: notesBase });
  }
  if (preset === 'due') { const start = addDays(t, -27), m = mk(start); m.due = { total: basePrice(t12), left: Math.round(basePrice(t12) / 200) * 100, by: iso(addDays(t, 3)) }; const p = payOf(start); p[0].amount = basePrice(t12) - m.due.left; p[0].title = 'Абонемент, первый взнос'; return store.reset({ ...base, membership: m, visits: demoVisits(27, clubId), payments: p, account: acc.slice(0, 3), people: kin, notes: notesBase }); }
  if (preset === 'ending') { const start = addDays(addMonths(t, -12), 9); return store.reset({ ...base, membership: mk(start, { guestLeft: Math.min(2, t12.guestVisits || 0), cocktailsLeft: 1 }), visits: demoVisits(350, clubId), payments: payOf(start), notes: [{ id: uid('n'), t: ago(0, 9), kind: 'money', title: 'Абонемент заканчивается через 9 дней', text: 'Продлите заранее: новый срок начнётся после текущего.', go: 'renew', read: false }, ...notesBase] }); }
}
export const membershipNow = membership;
