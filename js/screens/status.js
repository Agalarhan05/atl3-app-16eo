// Состояние клуба вживую: управляющий в кабинете отмечает «нет воды» / «нет света» — у посетителей этого клуба
// появляется спокойная строка на главной, запись в ленте уведомлений, уведомление на телефон и метка на значке.
import { esc, typo, uid } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { store, me, myClub, side, unread, now, hhmm } from '../data/model.js';
import { sub, pub } from '../data/relay.js';
import { issuesOf, message, glyph, appIcon, untilText, CLUB_IDS, CLUB_AT, CLUB_NAME } from '../data/outage.js';
import { route, go } from './routes.js';
import { byKey, decide } from '../data/notify.js';
import { usualAt } from '../data/model.js';
import { has, openFor } from '../data/features.js';

const KEY = 'atletica3.status', DEV_KEY = 'atletica3.dev';
const VAPID = 'BDLPhUNRKtTo1SQvoc6ssQHN0bTd-KFyELhSKZLWhUJpOsszwoolM9lgL8jRcj2KCgHoFA6wnnuug1KldfEYmew';
let state = { t: 0, clubs: {} };
try { state = JSON.parse(localStorage.getItem(KEY)) || state; } catch { }

export const issues = (clubId = myClub().id) => issuesOf(state, clubId);
export const devId = () => { let d = ''; try { d = localStorage.getItem(DEV_KEY) || ''; if (!d) { d = uid('d') + uid(''); localStorage.setItem(DEV_KEY, d); } } catch { } return d || 'anon'; };
const repaint = () => store.set(() => { });

/* ───────── состояние приходит из кабинета ───────── */
function onState(next) {
  if (!next || !(next.t > (state.t || 0))) return;
  const prev = state; state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { }
  if (me()) {
    const id = myClub().id, was = issuesOf(prev, id), cur = issuesOf(state, id);
    for (const k of cur) if (!was.some(x => x.id === k.id)) announce(id, k.id, true, k);
    for (const k of was) if (!cur.some(x => x.id === k.id)) announce(id, k.id, false);
  }
  repaint(); syncIcon();
}

const SENT = 'atletica3.sent', HOLD = 'atletica3.told';
const sentList = () => { try { return JSON.parse(localStorage.getItem(SENT) || '[]').filter(t => Date.now() - t < 8 * 864e5); } catch { return []; } };
const markSent = () => { try { localStorage.setItem(SENT, JSON.stringify([...sentList(), Date.now()])); } catch { } };
const toldAbout = () => { try { return JSON.parse(localStorage.getItem(HOLD) || '[]'); } catch { return []; } };
const setTold = l => { try { localStorage.setItem(HOLD, JSON.stringify(l.slice(-20))); } catch { } };
/** Перебой: телефон беспокоим, только если человек обычно ходит в это время. Остальные увидят строку, когда сами откроют приложение.
 *  «Вода снова есть» пишем тем, кому писали, что её нет. */
function announce(clubId, kindId, on, info) {
  const m = message(clubId, kindId, on, info), key = clubId + ':' + kindId, told = toldAbout();
  const how = on ? decide({ kind: 'out' }, { set: store.get().settings, usual: !!state.clubs?.[clubId]?.all || usualAt() }) : told.includes(key) && store.get().settings.push !== false ? 'push' : 'off';
  setTold(told.filter(x => x !== key).concat(on && how === 'push' ? [key] : []));
  if (how !== 'push') return;
  store.set(s => { s.notes.unshift({ id: uid('n'), t: now().toISOString(), kind: on ? 'outage' : 'club', title: m.title, text: m.body, go: 'outage', read: false }); });
  haptic(on ? 'warning' : 'success');
  banner(m, on ? kindId : '');
}

/* ───────── уведомление поверх приложения ───────── */
let bn = null, bnT = 0;
function banner(m, kindId, to = 'outage') {
  const host = document.getElementById('overlays'); if (!host) return;
  if (bn) bn.remove();
  const n = document.createElement('button'); n.type = 'button'; n.className = 'pushb';
  n.innerHTML = `<span class="pushb-ic">${appIcon(kindId, 40)}</span><span class="pushb-m"><span class="pushb-top"><b>Atletica</b><time>сейчас</time></span><b class="pushb-t">${esc(typo(m.title))}</b><span class="pushb-x">${esc(typo(m.body))}</span></span>`;
  host.appendChild(n); bn = n;
  requestAnimationFrame(() => requestAnimationFrame(() => n.classList.add('is-on')));
  const hide = () => { n.classList.remove('is-on'); setTimeout(() => n.remove(), 420); if (bn === n) bn = null; };
  n.addEventListener('click', () => { clearTimeout(bnT); hide(); go(to); });
  clearTimeout(bnT); bnT = setTimeout(hide, 8000);
}

/* ───────── строка на главной и на странице клуба ───────── */
const BRIEF = { water: 'Душевые не работают, зал открыт', hot: 'В душе только холодная вода, зал работает', power: 'Часть оборудования может не работать', closed: 'Сообщим сразу, как откроемся' };
export function outageLine(clubId = myClub().id, act = 'outage') {
  const list = issuesOf(state, clubId); if (!list.length) return '';
  const k = list[0], m = message(clubId, k.id, true), u = untilText(k.until);
  return `<button class="ogl tap" data-act="${act}" data-id="${esc(clubId)}"><i class="ogl-ic">${glyph(k.id)}</i><span class="ogl-t"><b>${esc(typo(m.title))}</b><span>${esc(typo([BRIEF[k.id], list.length > 1 ? `и ещё: ${list.slice(1).map(x => x.what).join(', ')}` : u].filter(Boolean).join(' · ')))}</span></span>${icon('right', 'row-ch')}</button>`;
}

/* ───────── подробности ───────── */
const ago = t => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 1 ? 'только что' : m < 60 ? `идёт ${m} мин` : `идёт ${Math.floor(m / 60)} ч${m % 60 ? ' ' + (m % 60) + ' мин' : ''}`; };
/** Шкала перебоя: когда началось → сколько идёт → когда ждём */
const timeline = k => `<div class="og-tl"><span class="og-tl-a"><b>${k.since ? esc(hhmm(new Date(k.since))) : '—'}</b><em>началось</em></span><span class="og-tl-l"><i></i><u>${k.since ? esc(ago(k.since)) : ''}</u></span><span class="og-tl-b"><b>${esc(!k.until ? 'уточняем' : /^\d{1,2}:\d{2}$/.test(k.until) ? 'до ' + k.until : k.until)}</b><em>${k.until ? 'ждём' : 'срок'}</em></span></div>`;
export function openOutage(clubId) {
  const id = CLUB_IDS.includes(clubId) ? clubId : myClub().id, list = issuesOf(state, id), at = CLUB_AT[id];
  const others = CLUB_IDS.filter(c => c !== id).map(c => ({ c, l: issuesOf(state, c) }));
  openSheet({
    detents: ['auto'], className: 'sheet-outage',
    render(ctx) {
      ctx.el.innerHTML = list.length ? `
        <div class="sheet-head og-head">${appIcon(list[0].id, 60)}<div><h3 class="t-title2">Временные перебои ${esc(at)}</h3><p class="t-foot c-2">${esc(typo('Мы пришлём уведомление, как только всё заработает.'))}</p></div></div>
        <div class="sheet-body">
          <div class="og-list">${list.map(k => `<div class="og-item"><i class="ogl-ic">${glyph(k.id)}</i><div><b>${esc(k.label)}</b><p>${esc(typo(k.text))}</p>
            ${timeline(k)}${k.note ? `<p class="og-note">${esc(typo(k.note))}</p>` : ''}</div></div>`).join('')}</div>
          <div class="og-others">${others.map(o => `<button class="og-o tap" data-club="${o.c}"><b>${esc(CLUB_NAME[o.c])}</b><span>${esc(o.l.length ? 'временно ' + o.l.map(x => x.what).join(', ') : 'работает как обычно')}</span></button>`).join('')}</div>
          ${pushAsk() ? `<button class="btn btn-line" data-push>Сообщить мне, когда всё заработает</button>` : ''}
          <button class="btn btn-y" data-ok>Понятно</button>
          ${has('ask') ? '<button class="btn btn-quiet" data-ask>Спросить клуб</button>' : ''}
        </div>` : `
        <div class="sheet-head og-head">${appIcon('', 60)}<div><h3 class="t-title2">Клуб работает как обычно</h3><p class="t-foot c-2">${esc(typo(`Вода и свет ${at} есть. Если что-то изменится, вы узнаете первыми.`))}</p></div></div>
        <div class="sheet-body"><button class="btn btn-y" data-ok>Хорошо</button></div>`;
      ctx.el.addEventListener('click', async e => {
        const t = e.target;
        if (t.closest('[data-ok]')) ctx.close();
        else if (t.closest('[data-ask]')) { ctx.close(); go('ask'); }
        else if (t.closest('[data-club]')) { const c = t.closest('[data-club]').dataset.club; ctx.close(); go('club:' + c); }
        else if (t.closest('[data-push]')) { const b = t.closest('[data-push]'); if (await enablePush()) b.remove(); }
      });
    },
  });
}
route('outage', arg => openOutage(arg));

/* ───────── уведомления на телефон (и при закрытом приложении) ───────── */
const canPush = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
export const pushAsk = () => canPush() && Notification.permission === 'default';
const b64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function subscribe() {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('нет сервис-воркера')), 45000))]);
  let s = await reg.pushManager.getSubscription();
  if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
  const dev = devId();
  // вместе с адресом телефона — часы, когда человек обычно ходит, и его выбор тем: рассылка решает так же, как приложение
  const usual = []; for (let i = 1; i <= 7; i++) for (let h = 6; h < 24; h++) { const d = new Date(now()); d.setDate(d.getDate() + i); d.setHours(h, 0, 0, 0); if (usualAt(d)) usual.push(d.getDay() * 24 + h); }
  const { push, remind, pass, work, review, motive, news, quiet, weekMax } = store.get().settings;
  await pub('push/' + dev, { dev, sub: s.toJSON(), club: myClub().id, side: side(), usual, set: { push, remind, pass, work, review, motive, news, quiet, weekMax }, t: Date.now() }, { retain: true });
}
export async function enablePush() {
  if (!canPush()) { toast('Добавьте приложение на экран «Домой» — тогда уведомления будут приходить'); return false; }
  let p = 'denied'; try { p = await Notification.requestPermission(); } catch { }
  if (p !== 'granted') { toast('Уведомления выключены в настройках телефона'); repaint(); return false; }
  try { await subscribe(); haptic('success'); toast('Уведомления клуба включены'); } catch (e) { console.warn(e); toast('Не получилось включить уведомления'); }
  repaint(); return true;
}
/** Строка-приглашение на главной: показывается, пока человек не решил */
export const pushLine = () => (pushAsk() ? `<button class="ogl ogl-ask tap" data-act="pushon"><i class="ogl-ic">${icon('bell')}</i><span class="ogl-t"><b>Включить уведомления клуба</b><span>${esc(typo('Конец абонемента, счёт, нет воды в ваше время'))}</span></span><em>Включить</em></button>` : '');

/* ───────── значок: число непрочитанного на иконке, метка во вкладке браузера ───────── */
function badge() { const n = me() ? unread() : 0; try { if (n) navigator.setAppBadge?.(n); else navigator.clearAppBadge?.(); } catch { } }
function syncIcon() {
  const list = me() ? issuesOf(state, myClub().id) : [];
  for (const l of document.querySelectorAll('link[rel="icon"]')) {
    if (!l.dataset.base) l.dataset.base = l.getAttribute('href');
    l.setAttribute('href', list.length ? 'data:image/svg+xml,' + encodeURIComponent(appIcon(list[0].id, 64)) : l.dataset.base);
  }
  document.title = list.length ? `Atletica · ${list[0].what}` : 'Atletica';
}

sub('state', onState);
// объявление управляющего посетителям клуба («сегодня работаем до 18:00»): запись в ленте и уведомление, один раз
sub('ann/+', a => {
  if (!a?.id || !a.title || !me()) return;
  let seen = []; try { seen = JSON.parse(localStorage.getItem('atletica3.ann') || '[]'); } catch { }
  if (seen.includes(a.id)) return;
  try { localStorage.setItem('atletica3.ann', JSON.stringify([a.id, ...seen].slice(0, 60))); } catch { }
  if ((a.club && a.club !== myClub().id) || Date.now() - new Date(a.t).getTime() > 48 * 3600e3) return;
  const how = decide({ kind: a.aim ? 'short' : 'news', aim: a.aim }, { set: store.get().settings, sent: sentList(), usual: !a.aim || usualAt(a.at ? new Date(a.at) : now(), 3) });
  if (how === 'off') return;
  store.set(s => { s.notes.unshift({ id: uid('n'), t: now().toISOString(), kind: 'news', title: a.title, text: a.text || '', go: null, read: false }); });
  if (how === 'push') { markSent(); haptic('light'); banner({ title: a.title, body: a.text || '' }, '', 'notes'); }
});
// личные уведомления по сценариям (отзыв о тренере, напоминание, абонемент…): запись в ленте, всплывающая плашка, переход по нажатию
const NOTE_OF = { account: 'money', due: 'money', guest: 'guest', book: 'booking', renew: 'pass', membership: 'pass', pass: 'pass', entry: 'pass', freeze: 'pass', outage: 'outage', feedbacks: 'support', review: 'support', achieve: 'club', train: 'club' };
sub('nt/+', a => {
  if (!a?.id || !a.title || !me()) return;
  let seen = []; try { seen = JSON.parse(localStorage.getItem('atletica3.nt') || '[]'); } catch { }
  if (seen.includes(a.id)) return;
  try { localStorage.setItem('atletica3.nt', JSON.stringify([a.id, ...seen].slice(0, 80))); } catch { }
  if ((a.club && a.club !== myClub().id) || Date.now() - new Date(a.t).getTime() > 6 * 3600e3) return;
  const x = byKey(a.kind), dest = String(a.go || '').split(':')[0];
  if (x?.cat !== 'staff' && dest && !openFor(dest) && dest !== 'renew') return;         // раздела нет в первой версии: и писать не о чем
  const how = decide(a, { set: store.get().settings, sent: sentList(), usual: usualAt() });
  if (how === 'off') return;
  store.set(s => { s.notes.unshift({ id: uid('n'), t: now().toISOString(), kind: NOTE_OF[dest] || 'news', title: a.title, text: a.text || '', go: a.go || null, read: false }); });
  if (how !== 'push') return;
  if (!a.show && !['must', 'staff'].includes(a.cat || x?.cat)) markSent();
  haptic('light'); banner({ title: a.title, body: a.text || '' }, '', a.go || 'notes');
});
store.sub(badge); badge(); syncIcon();
if (canPush() && Notification.permission === 'granted') subscribe().catch(() => { });
try {
  navigator.serviceWorker?.addEventListener('message', e => { const d = e.data || {}; if (d.type === 'GO' && d.go) go(d.go); });
} catch { }
