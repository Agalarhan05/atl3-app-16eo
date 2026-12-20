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

function announce(clubId, kindId, on, info) {
  const m = message(clubId, kindId, on, info);
  store.set(s => { s.notes.unshift({ id: uid('n'), t: now().toISOString(), kind: on ? 'outage' : 'club', title: m.title, text: m.body, go: 'outage', read: false }); });
  haptic(on ? 'warning' : 'success');
  banner(m, on ? kindId : '');
}

/* ───────── уведомление поверх приложения ───────── */
let bn = null, bnT = 0;
function banner(m, kindId) {
  const host = document.getElementById('overlays'); if (!host) return;
  if (bn) bn.remove();
  const n = document.createElement('button'); n.type = 'button'; n.className = 'pushb';
  n.innerHTML = `<span class="pushb-ic">${appIcon(kindId, 40)}</span><span class="pushb-m"><span class="pushb-top"><b>Atletica</b><time>сейчас</time></span><b class="pushb-t">${esc(typo(m.title))}</b><span class="pushb-x">${esc(typo(m.body))}</span></span>`;
  host.appendChild(n); bn = n;
  requestAnimationFrame(() => requestAnimationFrame(() => n.classList.add('is-on')));
  const hide = () => { n.classList.remove('is-on'); setTimeout(() => n.remove(), 420); if (bn === n) bn = null; };
  n.addEventListener('click', () => { clearTimeout(bnT); hide(); go('outage'); });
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
            <span class="og-meta">${[k.since ? `с ${hhmm(new Date(k.since))}` : '', untilText(k.until)].filter(Boolean).map(esc).join(' · ')}</span>${k.note ? `<p class="og-note">${esc(typo(k.note))}</p>` : ''}</div></div>`).join('')}</div>
          <div class="og-others">${others.map(o => `<button class="og-o tap" data-club="${o.c}"><b>${esc(CLUB_NAME[o.c])}</b><span>${esc(o.l.length ? 'временно ' + o.l.map(x => x.what).join(', ') : 'работает как обычно')}</span></button>`).join('')}</div>
          ${pushAsk() ? `<button class="btn btn-line" data-push>Сообщить мне, когда всё заработает</button>` : ''}
          <button class="btn btn-y" data-ok>Понятно</button>
          <button class="btn btn-quiet" data-ask>Спросить клуб</button>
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
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('нет сервис-воркера')), 5000))]);
  let s = await reg.pushManager.getSubscription();
  if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
  const dev = devId();
  await pub('push/' + dev, { dev, sub: s.toJSON(), club: myClub().id, side: side(), t: Date.now() }, { retain: true });
}
export async function enablePush() {
  if (!canPush()) { toast('Добавьте приложение на экран «Домой» — тогда уведомления будут приходить'); return false; }
  let p = 'denied'; try { p = await Notification.requestPermission(); } catch { }
  if (p !== 'granted') { toast('Уведомления выключены в настройках телефона'); repaint(); return false; }
  try { await subscribe(); haptic('success'); toast('Уведомления клуба включены'); } catch (e) { console.warn(e); toast('Не получилось включить уведомления'); }
  repaint(); return true;
}
/** Строка-приглашение на главной: показывается, пока человек не решил */
export const pushLine = () => (pushAsk() ? `<button class="ogl ogl-ask tap" data-act="pushon"><i class="ogl-ic">${icon('bell')}</i><span class="ogl-t"><b>Включить уведомления клуба</b><span>${esc(typo('Нет воды или света, ответ на ваше замечание'))}</span></span><em>Включить</em></button>` : '');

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
store.sub(badge); badge(); syncIcon();
if (canPush() && Notification.permission === 'granted') subscribe().catch(() => { });
try {
  navigator.serviceWorker?.addEventListener('message', e => { const d = e.data || {}; if (d.type === 'GO' && d.go) go(d.go); });
} catch { }
