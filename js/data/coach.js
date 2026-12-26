// Питание и тренер. Человек отправляет тренеру ссылку со своим дневником, тренер ставит норму и отправляет ссылку обратно.
// Всё помещается в самой ссылке, после знака #: на сервер адреса эта часть не уходит, поэтому дневник видит только получатель.
// На настоящем сервере ссылки заменяют /v1/coach/clients и /v1/coach/norm, экраны остаются.
// У тренера список клиентов лежит на телефоне: localStorage 'atletica3.coach'.
import { iso, addDays, toDate, uid, daysBetween, plural, fmt } from '../core/dom.js';
import { now, me, trainersFor, membership, myClub, side, trainer } from './model.js';
import { foodState, foodSet, dayOf, normOf, normSet, clientId, lastWeight, isSetup, NORM_LIM } from './food.js';
import { RULES } from './rules.js';
import { env } from '../core/platform.js';

const KEY = 'atletica3.coach', DAYS = 14;
const r0 = v => Math.round(+v || 0), lim = (v, a, b) => Math.max(a, Math.min(b, r0(v))), txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);

/* ───────── упаковка в ссылку ───────── */
const b64 = u => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const pipe = async (u, st) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(st)).arrayBuffer());
export async function pack(o) {
  const u = new TextEncoder().encode(JSON.stringify(o));
  try { if (typeof CompressionStream !== 'undefined') return 'z' + b64(await pipe(u, new CompressionStream('deflate-raw'))); } catch { }
  return 'j' + b64(u);
}
export async function unpack(code) {
  try {
    const raw = String(code || '').trim(), s = (/#(?:fc|fn):([\w-]+)/.exec(raw) || [])[1] || raw; if (s.length < 10 || s.length > 20000) return null;
    let u = un64(s.slice(1)); if (s[0] === 'z') u = await pipe(u, new DecompressionStream('deflate-raw'));
    if (u.length > 200000) return null;
    const o = JSON.parse(new TextDecoder().decode(u)); return o && o.v === 1 ? o : null;
  } catch { return null; }
}
export const appUrl = () => (env.native ? RULES.webUrl : location.origin + location.pathname);   // в установленном приложении адрес страницы — localhost, наружу он не годится
export const linkOf = async (kind, o) => `${appUrl()}#${kind}:${await pack(o)}`;

/* ───────── сторона клиента ───────── */
/** Дневник за две недели одной посылкой: итоги дней и названия блюд, без фото; вес — только если человек разрешил */
export function diary({ weight = true } = {}) {
  const s = foodState(), p = s.profile || {}, w = weight ? lastWeight() : null, n = normOf(s.plan);
  const days = Array.from({ length: DAYS }, (_, i) => dayOf(addDays(now(), i - DAYS + 1))).filter(d => d.items.length);
  return { v: 1, t: 'd', id: clientId(), n: me()?.name || 'Клиент', g: p.goal || '', s: p.sex === 'f' ? 'f' : 'm', w: w ? w.v : 0, tw: weight && p.goal !== 'keep' ? +p.target || 0 : 0, at: now().toISOString(), nm: [n.kcal, n.p, n.f, n.c, n.add], by: s.plan?.by?.name || '',
    d: days.map(d => [d.date, d.eaten.kcal, d.eaten.p, d.eaten.f, d.eaten.c, d.target.kcal, d.burned ? 1 : 0, d.byMeal.filter(m => m.items.length).map(m => [m.label, m.kcal, m.items.map(x => x.name).join(', ').slice(0, 90)])]) };
}
export const diaryLink = o => linkOf('fc', diary(o));
/** Норма из ссылки тренера: числа в разумных пределах, строки без разметки. → { kcal, p, f, c, add, by, tid, note, at, id } | null */
export async function readNorm(code) {
  const o = await unpack(code); if (!o || o.t !== 'n' || !Array.isArray(o.nm)) return null;
  const [kcal, p, f, c, add] = o.nm, L = NORM_LIM;
  return { kcal: lim(kcal, ...L.kcal), p: lim(p, ...L.p), f: lim(f, ...L.f), c: lim(c, ...L.c), add: lim(add, ...L.add), by: txt(o.by, 40) || 'Тренер', tid: txt(o.tid, 12), note: txt(o.note, 200), at: txt(o.at, 30), id: txt(o.id, 20) };
}
/** Тренеры, которым можно показать питание: из клуба человека */
export const coaches = () => { try { const m = membership(); return trainersFor(m ? m.clubId : myClub().id, side()).filter(t => t.photo); } catch { return []; } };
export const coachFace = c => (c?.tid && trainer(c.tid)?.photo) || '';

/* ───────── сторона тренера ───────── */
const load = () => { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && Array.isArray(r.list) ? r : { list: [], me: '' }; } catch { return { list: [], me: '' }; } };
let C = load(); const subs = new Set();
const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch { } subs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); };
export const coachSub = fn => { subs.add(fn); return () => subs.delete(fn); };
/** Кто тренер на этом телефоне: id из списка тренеров клуба. Пока человек себя не выбрал — null (в показе первый из клуба), чтобы норма не ушла от чужого имени */
export const coachMe = () => { const t = C.me && trainer(C.me); return t || (DEMO && coaches()[0]) || null; };
export const isCoach = () => !!(C.on || C.list.length);
export const coachOn = () => { if (!C.on) { C.on = 1; changed(); } };
export const setCoachMe = id => { C.me = id; changed(); };

/** Клиент открыл доступ: разобрать посылку и положить в список (повторная обновляет). → id | null */
export async function takeDiary(code) {
  const o = await unpack(code); if (!o || o.t !== 'd' || !Array.isArray(o.d)) return null;
  const id = txt(o.id, 20) || uid('k'), was = C.list.find(x => x.id === id), nm = Array.isArray(o.nm) ? o.nm : [];
  const rec = { id, name: txt(o.n, 40) || 'Клиент', goal: ['lose', 'keep', 'gain'].includes(o.g) ? o.g : '', sex: o.s === 'f' ? 'f' : o.s === 'm' ? 'm' : '', weight: lim((+o.w || 0) * 10, 0, 3500) / 10, target: lim((+o.tw || 0) * 10, 0, 3500) / 10, at: txt(o.at, 30),
    norm: { kcal: lim(nm[0], 0, 6000), p: lim(nm[1], 0, 350), f: lim(nm[2], 0, 250), c: lim(nm[3], 0, 800), add: lim(nm[4], 0, 1000) }, sent: was?.sent || null, note: was?.note || '',
    days: o.d.slice(-31).filter(d => Array.isArray(d) && /^\d{4}-\d\d-\d\d$/.test(d[0])).map(d => ({ date: d[0], kcal: lim(d[1], 0, 20000), p: lim(d[2], 0, 2000), f: lim(d[3], 0, 2000), c: lim(d[4], 0, 3000), target: lim(d[5], 0, 9000), train: !!d[6], meals: (Array.isArray(d[7]) ? d[7] : []).slice(0, 8).map(m => ({ label: txt(m[0], 20), kcal: lim(m[1], 0, 9000), text: txt(m[2], 90) })) })) };
  C.list = [rec, ...C.list.filter(x => x.id !== id)].slice(0, 100); C.on = 1; changed(); return id;
}
export const dropClient = id => { const x = all().find(c => c.id === id); if (!x) return null; if (x.self || x.demo) C.hid = [...(C.hid || []), id]; else C.list = C.list.filter(c => c.id !== id); changed(); return x; };
export const putClient = x => { if (x.self || x.demo) C.hid = (C.hid || []).filter(id => id !== x.id); else C.list = [x, ...C.list.filter(c => c.id !== x.id)]; changed(); };

/* для показа (?demo=…): выдуманные клиенты и дневник этого же телефона, чтобы пройти весь круг на одном устройстве */
const DEMO = (() => { try { return !!new URLSearchParams(location.search).get('demo'); } catch { return false; } })();
const MEAL = [['Завтрак', 'Овсянка с ягодами, яйцо', .24], ['Обед', 'Гречка, куриная грудка, салат', .36], ['Перекус', 'Творог, яблоко', .12], ['Ужин', 'Рыба, овощи на гриле', .28]], MEAL2 = [['Завтрак', 'Омлет, хлеб с сыром', .26], ['Обед', 'Хинкал с бараниной', .4], ['Ужин', 'Плов, овощной салат', .34]];
function made(id, name, goal, weight, target, nm, k, gap = 0) {
  const norm = { kcal: nm[0], p: nm[1], f: nm[2], c: nm[3], add: nm[4] }, days = [];
  for (let i = DAYS - 1; i >= gap; i--) {
    const w = 1 + Math.sin(i * 2.3 + weight) * .07, tr = (i + r0(weight)) % 3 === 0, t = norm.kcal + (tr ? norm.add : 0), kcal = r0(t * k[0] * w / 10) * 10, p = r0(norm.p * k[1] * w), f = r0(norm.f * k[2] * (2 - w));
    days.push({ date: iso(addDays(now(), -i)), kcal, p, f, c: Math.max(20, r0((kcal - p * 4 - f * 9) / 4)), target: t, train: tr, meals: (i % 2 ? MEAL : MEAL2).map(([label, text, q]) => ({ label, text, kcal: r0(kcal * q) })) });
  }
  return { id, name, goal, weight, target, at: now().toISOString(), norm, sent: null, note: '', days, demo: true };
}
const demoList = () => (side() === 'women'
  ? [made('d1', 'Патимат', 'lose', 71.5, 64, [1650, 115, 52, 180, 250], [1.02, .66, 1.2]), made('d2', 'Аминат', 'keep', 58, 0, [1900, 95, 62, 240, 200], [.99, 1, 1]), made('d3', 'Зайнаб', 'gain', 52, 56, [2150, 105, 70, 275, 200], [.8, .82, .9]), made('d4', 'Марьям', 'lose', 80, 70, [1700, 126, 55, 175, 250], [1, .95, 1], 4)]
  : [made('d1', 'Расул', 'lose', 96, 85, [2200, 170, 70, 220, 350], [1.02, .64, 1.22]), made('d2', 'Ибрагим', 'gain', 74, 80, [3000, 150, 90, 400, 300], [.99, 1.02, 1]), made('d3', 'Магомед', 'gain', 68, 75, [2900, 140, 85, 395, 300], [.79, .84, .9]), made('d4', 'Гаджи', 'lose', 104, 92, [2300, 180, 72, 233, 350], [1, .95, 1], 4)]);
function selfClient() { if (!DEMO || !isSetup()) return null; const o = diary(), was = C.self || {}; return { id: 'self', name: o.n, goal: o.g, weight: o.w, target: o.tw, at: o.at, norm: normOf(foodState().plan), sent: was.sent || null, note: was.note || '', self: true, days: o.d.map(d => ({ date: d[0], kcal: d[1], p: d[2], f: d[3], c: d[4], target: d[5], train: !!d[6], meals: d[7].map(m => ({ label: m[0], kcal: m[1], text: m[2] })) })) }; }
let demoC = null;
const all = () => { const own = C.list; if (!DEMO) return own; demoC ||= demoList(); const o = C.demo || {}, sf = selfClient(); return [...(sf ? [sf] : []), ...own, ...demoC.map(x => (o[x.id] ? { ...x, ...o[x.id] } : x))].filter(x => !(C.hid || []).includes(x.id)); };

/** Клиент для экрана: неделя, средние, что бросается в глаза. flag: { level: 'ok' | 'warn' | 'quiet', text }
 *  Неделя кончается днём, когда клиент прислал дневник: что было после, тренер не знает, и пустыми эти дни не показываем. stale — посылке два дня и больше */
export function view(x) {
  const today = iso(now()), sentAt = new Date(x.at), ref = !isNaN(sentAt) && iso(sentAt) < today ? sentAt : now(), end = iso(ref), old = daysBetween(end, today);
  const week = Array.from({ length: 7 }, (_, i) => { const k = iso(addDays(ref, i - 6)), d = x.days.find(a => a.date === k); return d ? { ...d, today: k === today, pct: d.target ? d.kcal / d.target : 0, status: d.kcal > d.target * 1.1 ? 'over' : d.kcal >= d.target * .9 ? 'ok' : k === end ? 'near' : 'low' } : { date: k, today: k === today, kcal: 0, p: 0, f: 0, c: 0, target: x.norm.kcal, pct: 0, status: 'none', meals: [], train: false }; });
  const has = week.filter(d => d.status !== 'none'), full = has.filter(d => d.date !== end), base = full.length ? full : has, avg = k => (base.length ? r0(base.reduce((a, d) => a + d[k], 0) / base.length) : 0);
  const a = { kcal: avg('kcal'), p: avg('p'), f: avg('f'), c: avg('c'), target: avg('target') }, last = x.days.length ? x.days[x.days.length - 1].date : '', gap = last ? daysBetween(last, end) : 99, stale = old >= 2 ? end : '';
  const dk = a.target ? a.kcal / a.target - 1 : 0, dp = x.norm.p ? a.p / x.norm.p - 1 : 0;
  const flag = stale ? { level: 'quiet', text: `Дневник от ${fmt.day(stale)}` } : gap >= 2 ? { level: 'quiet', text: last ? `${gap} ${plural(gap, 'день', 'дня', 'дней')} без записей` : 'Записей пока нет' } : !full.length ? { level: 'quiet', text: 'Первый день записей' }
    : dk > .08 ? { level: 'warn', text: `Калорий больше на ${r0(dk * 100)} %` } : dk < -.12 ? { level: 'warn', text: `Недоедает ${r0(-dk * 100)} %` } : dp < -.18 ? { level: 'warn', text: `Мало белка: ${a.p} из ${x.norm.p} г` } : { level: 'ok', text: 'Держит норму' };
  return { ...x, week, avg: a, last, gap, stale, flag, okDays: base.filter(d => d.status === 'ok').length, logged: base.length };
}
export const clients = () => { const k = { warn: 0, quiet: 1, ok: 2 }; return all().map(view).sort((a, b) => k[a.flag.level] - k[b.flag.level]); };
export const client = id => { const x = all().find(c => c.id === id); return x ? view(x) : null; };
/** Ссылка с нормой для клиента. Ничего не запоминает: тренер ещё может передумать в окне «Поделиться» */
export const normLink = (id, n, note = '', at = now().toISOString()) => { const t = coachMe(); return linkOf('fn', { v: 1, t: 'n', id, nm: [n.kcal, n.p, n.f, n.c, n.add || 0], by: t?.name || 'Тренер', tid: t?.id || '', note: txt(note, 200), at }); };
/** Тренер отправил норму: запомнить у себя (sent) и вернуть ссылку для клиента. norm остаётся той, по которой клиент ел: новая станет ею, когда он её примет и пришлёт свежий дневник */
export async function sendNorm(id, n, note = '') {
  const x = all().find(c => c.id === id); if (!x) return '';
  const at = now().toISOString(), patch = { sent: { ...n, at }, note: txt(note, 200) };
  if (x.self) C.self = { sent: patch.sent, note: patch.note }; else if (x.demo) C.demo = { ...C.demo, [id]: patch }; else C.list = C.list.map(c => (c.id === id ? { ...c, ...patch } : c));
  changed();
  return normLink(id, n, patch.note, at);
}
export { normSet };
