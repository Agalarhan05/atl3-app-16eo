// «Питание»: анкета и личная норма, дневник еды и воды, сохранённые блюда, пробный период и подписка, распознавание по фото.
// Экраны (screens/food*.js) ничего не считают сами: вся арифметика и все правила здесь, числа клуба — в rules.js.
// Данные живут на телефоне: localStorage 'atletica3.food', миниатюры фото — IndexedDB 'atletica3-food'.
// На настоящем сервере это /v1/food/*: дневник переезжает вместе с человеком, распознавание идёт через сервер клуба.
import { iso, addDays, uid } from '../core/dom.js';
import { now, me, side, membership, visits } from './model.js';
import { RULES } from './rules.js';

const KEY = 'atletica3.food';
const fresh = () => ({
  v: 1, profile: null, plan: null, coach: null, cid: '', days: {}, fav: [], recent: [], codes: {},
  opts: { burn: true, fast: false, glass: 250, waterGoal: 2000, remind: { on: false, times: ['08:30', '13:30', '19:30'] } },
  premium: { trialStart: null, sub: null }, seen: {}, demo: false,
});
function load() { try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && r.v === 1 ? { ...fresh(), ...r, opts: { ...fresh().opts, ...(r.opts || {}) }, premium: { ...fresh().premium, ...(r.premium || {}) } } : fresh(); } catch { return fresh(); } }
let S = load();
const subs = new Set();
let saveT = 0;
const flush = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
const changed = () => { clearTimeout(saveT); saveT = setTimeout(flush, 30); for (const f of [...subs]) { try { f(S); } catch (e) { console.error(e); } } };
if (typeof addEventListener !== 'undefined') addEventListener('pagehide', flush);

/** Состояние целиком (только читать) и подписка на изменения: foodSub(fn) → отписка */
export const foodState = () => S;
export const foodSub = fn => { subs.add(fn); return () => subs.delete(fn); };
export const foodSet = fn => { fn(S); changed(); return S; };
export function foodReset() { S = fresh(); changed(); }

const r0 = v => Math.round(v), r1 = v => Math.round(v * 10) / 10, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dayKey = d => (typeof d === 'string' ? d.slice(0, 10) : iso(d || now()));

/* ───────── анкета и норма ───────── */
export const GOALS = [
  { id: 'lose', label: 'Похудеть', sub: 'Убрать лишнее и сохранить мышцы' },
  { id: 'keep', label: 'Держать форму', sub: 'Есть столько, сколько тратите' },
  { id: 'gain', label: 'Набрать массу', sub: 'Мышцы растут при небольшом избытке' },
];
export const WORK = [
  { id: 'sit', label: 'Сидячая', sub: 'Офис, учёба, за рулём', k: 0 },
  { id: 'feet', label: 'На ногах', sub: 'Продавец, врач, много ходите', k: .12 },
  { id: 'hard', label: 'Физическая', sub: 'Стройка, склад, спорт как работа', k: .25 },
];
export const PACE = { lose: { min: .25, max: 1, def: .5, step: .05 }, gain: { min: .1, max: .5, def: .25, step: .05 } };
export const ageOf = born => { if (!born) return 30; const b = new Date(born), n = now(); let a = n.getFullYear() - b.getFullYear(); if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--; return clamp(a, 14, 90); };
/** Сколько раз в неделю человек на самом деле ходит в клуб: среднее за четыре недели (клуб это знает, спрашивать не надо) */
export function clubTrainings() { try { const from = now().getTime() - 28 * 864e5, n = (visits() || []).filter(v => +new Date(v.t) >= from).length; return Math.round(n / 4); } catch { return 0; } }

/** Норма по анкете. Формула Миффлина — Сан Жеора, коэффициент активности из работы и тренировок, темп → дефицит или избыток.
 *  Возвращает и то, почему число такое (bmr, tdee, delta), и прогноз даты, и предупреждение, если темп пришлось смягчить:
 *  warn: 'soft' (дефицит ограничен четвертью расхода) | 'floor' (ниже безопасного минимума не опускаем) | 'minor' (до 18 лет без дефицита). */
export function calcPlan(p, burn = S.opts.burn) {
  const age = ageOf(p.born), w = +p.weight, h = +p.height, male = p.sex !== 'f';
  const bmr = 10 * w + 6.25 * h - 5 * age + (male ? 5 : -161);
  // Тренировки учитываются одним из двух способов. burn включён: в норме только обычная жизнь, а калории тренировки прибавляются в тот день,
  // когда человек был в зале (клуб это знает) — в день тренировки можно больше, в день отдыха меньше. burn выключен: тренировки размазаны по неделе.
  const tr = clamp(+p.trainings || 0, 0, 7), k = 1.2 + (WORK.find(x => x.id === p.work)?.k || 0) + (burn ? (tr > 0 ? .1 : 0) : tr <= 0 ? 0 : tr <= 1 ? .08 : tr <= 3 ? .2 : tr <= 5 ? .35 : .5);
  const tdee = bmr * k, floor = male ? 1500 : 1200;
  let delta = 0, pace = 0, warn = '';
  if (p.goal === 'lose') {
    pace = clamp(+p.pace || PACE.lose.def, PACE.lose.min, PACE.lose.max); delta = -pace * 7700 / 7;
    const maxCut = tdee * .25; if (-delta > maxCut) { delta = -maxCut; warn = 'soft'; }
    if (tdee + delta < floor) { delta = floor - tdee; warn = 'floor'; }
    if (delta > 0) delta = 0;
    if (age < 18) { delta = 0; warn = 'minor'; }                           // до 18 лет дефицит не назначаем: норма равна расходу
  } else if (p.goal === 'gain') { pace = clamp(+p.pace || PACE.gain.def, PACE.gain.min, PACE.gain.max); delta = pace * 7700 / 7; }
  const kcal = Math.round((tdee + delta) / 10) * 10;
  const realPace = Math.abs(delta) * 7 / 7700;                              // кг в неделю при этой норме
  const ref = p.goal === 'lose' && p.target ? Math.max(+p.target, w * .8) : w;   // белок считаем от веса, к которому идём, но не слишком низко
  let pr = r0(ref * (p.goal === 'keep' ? 1.6 : 1.8)), ft = r0(Math.max(ref * (p.goal === 'lose' ? .8 : 1), kcal * .22 / 9));
  let cb = r0((kcal - pr * 4 - ft * 9) / 4);
  if (cb < 80) { cb = 80; ft = r0(Math.max(40, (kcal - pr * 4 - cb * 4) / 9)); }
  let weeks = null, eta = null;
  if (p.goal !== 'keep' && p.target && realPace > .02) { const diff = Math.abs(w - p.target); weeks = Math.ceil(diff / realPace); eta = iso(addDays(now(), weeks * 7)); }
  const trainAdd = burn && tr > 0 ? Math.round(5 * w * 1 / 10) * 10 : 0;   // час силовой тренировки, около 5 МЕТ
  return { kcal, p: pr, f: ft, c: cb, bmr: r0(bmr), tdee: r0(tdee), delta: r0(delta), pace: r1(realPace * 100) / 100, weeks, eta, warn, auto: true, burn: !!burn, trainAdd, trainKcal: kcal + trainAdd };
}
/** Анкета пройдена. Норму, которую поставил тренер, анкета не перебивает: меняются только расчётные числа (обмен, расход, прогноз) */
export function setProfile(p) { foodSet(s => { s.profile = { ...p, at: now().toISOString() }; const a = calcPlan(p), was = s.plan; s.plan = was?.by ? { ...a, kcal: was.kcal, p: was.p, f: was.f, c: was.c, trainAdd: was.trainAdd, trainKcal: was.kcal + (was.trainAdd || 0), auto: false, by: was.by } : a; }); return S.plan; }
/* Норма всегда сходится: калории = белки × 4 + жиры × 9 + углеводы × 4. Меняют граммы — пересчитываются калории, меняют калории — добирают углеводы (потом жиры). */
export const kcalOf = n => (+n.p || 0) * 4 + (+n.f || 0) * 9 + (+n.c || 0) * 4;
export const NORM_LIM = { kcal: [1000, 6000], p: [30, 350], f: [20, 250], c: [0, 800], add: [0, 1000] };
export function normSet(n, k, v) {
  const [lo, hi] = NORM_LIM[k], x = { ...n, [k]: clamp(r0(+v || 0), lo, hi) };
  if (k === 'kcal') {
    let c = r0((x.kcal - x.p * 4 - x.f * 9) / 4);
    if (c < 50) { x.f = clamp(r0((x.kcal - x.p * 4 - 200) / 9), NORM_LIM.f[0], x.f); c = Math.max(0, r0((x.kcal - x.p * 4 - x.f * 9) / 4)); }
    if (kcalOf({ ...x, c }) > x.kcal + 12) x.p = clamp(r0((x.kcal - x.f * 9 - c * 4) / 4), NORM_LIM.p[0], x.p);
    x.c = Math.min(c, NORM_LIM.c[1]);
  } else if (k !== 'add') x.kcal = clamp(Math.round(kcalOf(x) / 10) * 10, ...NORM_LIM.kcal);
  return x;
}
export const normOf = pl => ({ kcal: pl?.kcal || 0, p: pl?.p || 0, f: pl?.f || 0, c: pl?.c || 0, add: pl?.trainAdd || 0 });
/** Человек поправил норму сам: дальше анкета её не перезаписывает, пока он не вернёт расчёт */
export function setPlan(n) { foodSet(s => { s.plan = { ...s.plan, kcal: n.kcal, p: n.p, f: n.f, c: n.c, trainAdd: n.add ?? s.plan.trainAdd, auto: false }; delete s.plan.by; s.plan.trainKcal = s.plan.kcal + (s.plan.trainAdd || 0); }); }
export function recalcPlan() { if (S.profile) foodSet(s => { s.plan = calcPlan(s.profile); }); }

/* ───────── тренер: кому человек показывает питание и чью норму принял ───────── */
export const coach = () => S.coach;
export const setCoach = c => foodSet(s => { s.coach = c ? { ...s.coach, ...c } : null; });
export const clientId = () => { if (!S.cid) foodSet(s => { s.cid = uid('k'); }); return S.cid; };
/** Принять норму тренера. n: { kcal, p, f, c, add, by, tid, note, at } */
export function takeNorm(n) {
  foodSet(s => {
    s.plan = { ...(s.plan || {}), kcal: n.kcal, p: n.p, f: n.f, c: n.c, trainAdd: n.add || 0, trainKcal: n.kcal + (n.add || 0), auto: false, by: { name: n.by, tid: n.tid || '', note: n.note || '', at: n.at } };
    s.opts.burn = (n.add || 0) > 0; if (!s.profile) s.profile = { goal: 'keep', byCoach: true, trainings: clubTrainings(), at: now().toISOString() };
    s.coach = { ...(s.coach || {}), name: n.by, tid: n.tid || '' };
  });
}
export const isSetup = () => !!(S.profile && S.plan);

/* ───────── приёмы пищи ───────── */
const MEALS_DAY = [{ id: 'breakfast', label: 'Завтрак', from: 4, to: 11 }, { id: 'lunch', label: 'Обед', from: 11, to: 16 }, { id: 'dinner', label: 'Ужин', from: 18, to: 24 }, { id: 'snack', label: 'Перекус', from: 16, to: 18 }];
const MEALS_FAST = [{ id: 'breakfast', label: 'Сухур', from: 2, to: 7 }, { id: 'dinner', label: 'Ифтар', from: 16, to: 21 }, { id: 'snack', label: 'После ифтара', from: 21, to: 26 }];
/** Приёмы пищи: в пост — сухур, ифтар и вечер (переключатель в настройках питания) */
export const meals = () => (S.opts.fast ? MEALS_FAST : MEALS_DAY);
export const mealLabel = id => (meals().find(m => m.id === id) || MEALS_DAY.find(m => m.id === id) || { label: 'Перекус' }).label;
export function mealNow(d = now()) { const h = d.getHours() + (d.getHours() < 2 ? 24 : 0); return (meals().find(m => h >= m.from && h < m.to) || meals()[meals().length - 1]).id; }

/* ───────── дневник ───────── */
const sum = items => items.reduce((a, x) => ({ kcal: a.kcal + (x.kcal || 0), p: a.p + (x.p || 0), f: a.f + (x.f || 0), c: a.c + (x.c || 0) }), { kcal: 0, p: 0, f: 0, c: 0 });
/** КБЖУ блюда из его частей: part = { name, grams, k100: { kcal, p, f, c } } */
export function totalOf(parts, portions = 1) {
  const t = (parts || []).reduce((a, x) => { const g = (+x.grams || 0) / 100, k = x.k100 || {}; return { kcal: a.kcal + (k.kcal || 0) * g, p: a.p + (k.p || 0) * g, f: a.f + (k.f || 0) * g, c: a.c + (k.c || 0) * g, grams: a.grams + (+x.grams || 0) }; }, { kcal: 0, p: 0, f: 0, c: 0, grams: 0 });
  return { kcal: r0(t.kcal * portions), p: r1(t.p * portions), f: r1(t.f * portions), c: r1(t.c * portions), grams: r0(t.grams * portions) };
}
/** Сколько сожжено на тренировке за день: по журналу «Тренировок», а если его не вели — по входу в клуб (силовая ≈ 5 МЕТ), не больше правдоподобного */
export const burnedOn = date => burnedFor(date, +S.profile?.weight || 75);
function burnedFor(date, w) {
  try {
    const k = dayKey(date), log = (JSON.parse(localStorage.getItem('atletica3.train') || 'null') || {}).log || [];
    let mins = log.filter(l => iso(l.t) === k).reduce((a, l) => a + (+l.mins || 0), 0);
    if (!mins) mins = (visits() || []).filter(v => iso(v.t) === k).reduce((a, v) => a + Math.min(60, (+v.min || 60) * .8), 0);   // журнала нет, но человек входил в клуб: считаем обычную тренировку
    return Math.min(900, Math.round(5 * w * mins / 60 / 10) * 10);
  } catch { return 0; }
}
/** День: записи, итог, норма с учётом тренировки, остаток и оценка дня.
 *  status: 'none' (пусто) | 'low' (меньше 75 % нормы) | 'ok' (в пределах ±10 %) | 'near' | 'over' */
export function dayOf(date) {
  const k = dayKey(date), d = S.days[k] || { items: [], water: 0 }, items = [...(d.items || [])].sort((a, b) => (a.t || '').localeCompare(b.t || ''));
  const eaten = sum(items), plan = S.plan || { kcal: 0, p: 0, f: 0, c: 0 }, burnt = S.opts.burn ? burnedOn(k) : 0, burned = burnt && plan.by ? plan.trainAdd || 0 : burnt;   // тренер ставит прибавку в день тренировки сам, без тренера берём сожжённое
  const target = { kcal: plan.kcal + burned, p: plan.p, f: plan.f, c: plan.c + r0(burned / 4) };
  const ratio = target.kcal ? eaten.kcal / target.kcal : 0, today = k === dayKey(now());
  const status = !items.length ? 'none' : ratio > 1.1 ? 'over' : ratio >= .9 ? 'ok' : ratio >= .75 || today ? 'near' : 'low';
  return {
    date: k, today, items, water: d.water || 0, eaten: { kcal: r0(eaten.kcal), p: r0(eaten.p), f: r0(eaten.f), c: r0(eaten.c) }, target, burned,
    left: { kcal: target.kcal - r0(eaten.kcal), p: target.p - r0(eaten.p), f: target.f - r0(eaten.f), c: target.c - r0(eaten.c) },
    pct: clamp(ratio, 0, 1.5), status,
    byMeal: (() => {
      const ms = meals(), out = ms.map(m => { const it = items.filter(x => x.meal === m.id); return { ...m, items: it, kcal: r0(sum(it).kcal) }; });
      const rest = items.filter(x => !ms.some(m => m.id === x.meal));
      if (rest.length) { const at = out.findIndex(m => m.id === 'dinner'); out.splice(at < 0 ? out.length : at, 0, { id: rest[0].meal || 'lunch', label: S.opts.fast ? 'Днём' : 'Другое', items: rest, kcal: r0(sum(rest).kcal) }); }
      return out;
    })(),
  };
}
/** Неделя с понедельника: семь дней с итогом и статусом (для полосы дней и столбиков) */
export function weekOf(date = now()) {
  const d = new Date(typeof date === 'string' ? date + 'T12:00' : date), mon = addDays(d, -((d.getDay() + 6) % 7)), t = dayKey(now());
  return Array.from({ length: 7 }, (_, i) => { const k = iso(addDays(mon, i)), x = dayOf(k); return { date: k, wd: i + 1, today: k === t, future: k > t, kcal: x.eaten.kcal, target: x.target.kcal, pct: x.pct, status: x.status, n: x.items.length }; });
}
const ensure = (s, k) => (s.days[k] ||= { items: [], water: 0 });
function remember(s, e) {
  const key = e.name.trim().toLowerCase(); s.recent = [{ name: e.name, grams: e.grams, kcal: e.kcal, p: e.p, f: e.f, c: e.c, parts: e.parts, src: e.src, at: e.t }, ...s.recent.filter(x => x.name.trim().toLowerCase() !== key)].slice(0, 30);
}
/** Добавить запись. e: { name, grams, kcal, p, f, c, meal?, t?, src, parts?, photo?, conf?, portions?, note? } → запись с id.
 *  src: 'photo' | 'label' | 'barcode' | 'text' | 'search' | 'fav' | 'manual' | 'bar' (коктейль в баре клуба) */
export function addEntry(e, date) {
  const t = e.t || (date && dayKey(date) !== dayKey(now()) ? dayKey(date) + 'T' + new Date().toTimeString().slice(0, 5) : now().toISOString());
  const rec = { id: uid ? uid() : String(Date.now()) + Math.random().toString(36).slice(2, 6), portions: 1, ...e, t, meal: e.meal || mealNow(new Date(t)), kcal: r0(e.kcal || 0), p: r1(e.p || 0), f: r1(e.f || 0), c: r1(e.c || 0) };
  foodSet(s => { ensure(s, dayKey(date || t)).items.push(rec); remember(s, rec); });
  return rec;
}
export function updateEntry(date, id, patch) { foodSet(s => { const it = s.days[dayKey(date)]?.items.find(x => x.id === id); if (it) Object.assign(it, patch); }); }
export function removeEntry(date, id) { let gone = null; foodSet(s => { const d = s.days[dayKey(date)]; if (d) { gone = d.items.find(x => x.id === id) || null; d.items = d.items.filter(x => x.id !== id); } }); return gone; }
export const entryOf = (date, id) => S.days[dayKey(date)]?.items.find(x => x.id === id) || null;
/** Повторить приём пищи из другого дня (например, вчерашний завтрак) или весь день, если meal не указан */
export function copyMeal(from, to = now(), meal = null) {
  const src = (S.days[dayKey(from)]?.items || []).filter(x => !meal || x.meal === meal); if (!src.length) return 0;
  foodSet(s => { const d = ensure(s, dayKey(to)); for (const x of src) d.items.push({ ...x, id: uid(), t: dayKey(to) + (x.t || '').slice(10) }); });
  return src.length;
}
export function addWater(ml, date = now()) { foodSet(s => { const d = ensure(s, dayKey(date)); d.water = Math.max(0, (d.water || 0) + ml); }); return S.days[dayKey(date)].water; }
export const setOpt = (k, v) => foodSet(s => {
  const was = s.opts[k]; s.opts[k] = v;
  if (k !== 'burn' || !s.profile || !s.plan || !!was === !!v) return;
  if (s.plan.by || s.profile.byCoach) return;                              // норму поставил тренер: переключатель только прячет его прибавку
  if (s.plan.auto) { s.plan = calcPlan(s.profile, !!v); return; }
  const a = calcPlan(s.profile, !!was), b = calcPlan(s.profile, !!v);          // норму правили руками: переносим только разницу способов счёта
  Object.assign(s.plan, { kcal: s.plan.kcal + b.kcal - a.kcal, c: Math.max(0, s.plan.c + b.c - a.c), burn: !!v, trainAdd: b.trainAdd }); s.plan.trainKcal = s.plan.kcal + b.trainAdd;
});
export const seen = k => !!S.seen[k];
export const markSeen = k => foodSet(s => { s.seen[k] = 1; });

/* сохранённые и недавние */
export const favs = () => S.fav;
export const isFav = name => S.fav.some(x => x.name.trim().toLowerCase() === String(name).trim().toLowerCase());
export function toggleFav(e) { const key = e.name.trim().toLowerCase(), had = isFav(e.name); foodSet(s => { s.fav = had ? s.fav.filter(x => x.name.trim().toLowerCase() !== key) : [{ name: e.name, grams: e.grams, kcal: e.kcal, p: e.p, f: e.f, c: e.c, parts: e.parts, photo: e.photo }, ...s.fav].slice(0, 60); }); return !had; }
export const recents = () => S.recent;

/* ───────── итоги ───────── */
/** Дней подряд с записями (сегодня без записей серию не рвёт) */
export function streak() { let n = 0, d = now(); if (!(S.days[dayKey(d)]?.items || []).length) d = addDays(d, -1); while ((S.days[dayKey(d)]?.items || []).length) { n++; d = addDays(d, -1); } return n; }
/** Итоги за n дней: ряд по дням, среднее по дням с записями, сколько дней в норме */
export function stats(n = 7) {
  const days = Array.from({ length: n }, (_, i) => dayOf(addDays(now(), i - n + 1))), logged = days.filter(d => d.items.length), full = logged.filter(d => !d.today), base = full.length ? full : logged, m = base.length || 1;      // сегодняшний день ещё не кончился и среднее не занижает; тренер видит то же число
  const avg = k => r0(base.reduce((a, d) => a + d.eaten[k], 0) / m);
  return { days, logged: logged.length, avg: { kcal: avg('kcal'), p: avg('p'), f: avg('f'), c: avg('c') }, ok: logged.filter(d => d.status === 'ok').length, over: logged.filter(d => d.status === 'over').length, target: S.plan || null };
}
/** Последний вес: из «Тела» (там человек взвешивается), иначе из анкеты */
/** Цель по весу одна: если она поставлена в «Теле», питание берёт её оттуда */
const bodyGoal = () => { try { return +(JSON.parse(localStorage.getItem('atletica3.body') || 'null') || {}).goal?.target || null; } catch { return null; } };
export function lastWeight() { try { const w = (JSON.parse(localStorage.getItem('atletica3.body') || 'null') || {}).w || []; const x = [...w].sort((a, b) => a.d.localeCompare(b.d)).pop(); if (x && +x.v) return { v: +x.v, d: x.d, body: true }; } catch { } return S.profile ? { v: +S.profile.weight, d: (S.profile.at || '').slice(0, 10), body: false } : null; }
/** Прогноз по цели от последнего взвешивания: { weight, target, left, weeks, eta, reached } или null (цель «держать», цели нет) */
export function forecast() {
  const p = S.profile, pl = S.plan, w = lastWeight(); if (!p || !pl || !w || p.goal === 'keep' || !p.target) return null;
  const dir = p.goal === 'lose' ? 1 : -1, left = Math.max(0, (w.v - p.target) * dir), pace = pl.pace || 0;
  if (left < .05) return { weight: w.v, target: +p.target, left: 0, weeks: 0, eta: null, reached: true };
  const weeks = pace > .02 ? Math.ceil(left / pace) : null;
  return { weight: w.v, target: +p.target, left: r1(left), weeks, eta: weeks ? iso(addDays(now(), weeks * 7)) : null, reached: false, pace };
}
/** Короткая сводка для «Сегодня» и для вкладки: настроено ли, сколько осталось, белок, доступ */
export function foodSummary() {
  if (!isSetup()) return { setup: false, premium: premium() };
  const d = dayOf(now());
  return { setup: true, target: d.target.kcal, eaten: d.eaten.kcal, left: d.left.kcal, pct: d.pct, status: d.status, n: d.items.length, p: { eaten: d.eaten.p, target: d.target.p }, f: { eaten: d.eaten.f, target: d.target.f }, c: { eaten: d.eaten.c, target: d.target.c }, burned: d.burned, streak: streak(), premium: premium() };
}

/* ───────── доступ: пробные дни, годовой абонемент, подписка ─────────
   Правило клуба (rules.js): первые foodTrialDays дней всё открыто без карты; дальше умный ввод (фото, этикетка, описание словами)
   открыт владельцам годового абонемента и подписчикам. Дневник, поиск по базе, штрихкод и ручной ввод остаются бесплатными всегда:
   человек продолжает открывать приложение каждый день, а умный ввод остаётся причиной перейти на год. */
export const PLANS = () => [
  { id: 'year', label: 'Год', price: RULES.foodYear, per: Math.round(RULES.foodYear / 12), months: 12, save: Math.round((1 - RULES.foodYear / (RULES.foodMonth * 12)) * 100) },
  { id: 'month', label: 'Месяц', price: RULES.foodMonth, per: RULES.foodMonth, months: 1, save: 0 },
];
const FORCE = (() => { try { return new URLSearchParams(location.search).get('food') || ''; } catch { return ''; } })();   // для показа и снимков: ?food=none|trial|last|expired|sub|included
export function premium() {
  const real = S.premium.sub && +new Date(S.premium.sub.until) > now().getTime();
  if (real && FORCE) return { state: 'sub', ai: true, plan: S.premium.sub.plan, until: S.premium.sub.until, auto: S.premium.sub.auto !== false, daysLeft: Math.ceil((+new Date(S.premium.sub.until) - now().getTime()) / 864e5) };
  if (FORCE === 'none') return { state: 'none', ai: true, daysLeft: RULES.foodTrialDays, total: RULES.foodTrialDays };
  if (FORCE === 'trial' || FORCE === 'last') { const left = FORCE === 'last' ? 1 : RULES.foodTrialDays - 2; return { state: 'trial', ai: true, daysLeft: left, total: RULES.foodTrialDays, until: addDays(now(), left).toISOString() }; }
  if (FORCE === 'expired') return { state: 'expired', ai: false, daysLeft: 0, hadSub: false };
  if (FORCE === 'sub' && !S.premium.sub) return { state: 'sub', ai: true, plan: 'year', until: addDays(now(), 200).toISOString(), auto: true, daysLeft: 200 };
  const m = (() => { try { return membership(); } catch { return null; } })(), t = now().getTime(), P = S.premium;
  const included = !!m && m.state !== 'expired' && (m.months || 0) >= RULES.foodIncludedFrom;
  if (included) return { state: 'included', ai: true, until: m.end, daysLeft: m.left };
  if (P.sub && +new Date(P.sub.until) > t) return { state: 'sub', ai: true, plan: P.sub.plan, until: P.sub.until, auto: P.sub.auto !== false, daysLeft: Math.ceil((+new Date(P.sub.until) - t) / 864e5) };
  if (P.trialStart) {
    const end = +new Date(P.trialStart) + RULES.foodTrialDays * 864e5, left = Math.ceil((end - t) / 864e5);
    if (left > 0) return { state: 'trial', ai: true, until: new Date(end).toISOString(), daysLeft: left, total: RULES.foodTrialDays };
    return { state: 'expired', ai: false, daysLeft: 0, hadSub: !!P.sub };
  }
  return { state: 'none', ai: true, daysLeft: RULES.foodTrialDays, total: RULES.foodTrialDays };   // пробные дни начнутся с первого умного ввода
}
/** Пробные дни начинаются не с установки, а с первого распознавания: человек получает полные дни пользы */
export function startTrial() { if (!S.premium.trialStart && premium().state === 'none') foodSet(s => { s.premium.trialStart = now().toISOString(); }); return premium(); }
/** Можно ли сейчас умный ввод; если нет — экран зовёт paywall */
export const canAI = () => premium().ai;
/** Оформить подписку (в макете — запись на телефоне; деньги списывает экран оплаты со счёта клуба или карты) */
export function subscribe(planId) { const p = PLANS().find(x => x.id === planId) || PLANS()[0], from = now(); const until = new Date(from); until.setMonth(until.getMonth() + p.months); foodSet(s => { s.premium.sub = { plan: p.id, since: from.toISOString(), until: until.toISOString(), price: p.price, auto: true }; }); return premium(); }
export function cancelSub() { foodSet(s => { if (s.premium.sub) s.premium.sub.auto = false; }); return premium(); }
/** Сколько стоит перейти на годовой абонемент и что это даёт против подписки: для карточки «Годовой абонемент» на paywall */
export async function yearOffer() {
  try {
    const M = await import('./model.js'), c = M.myClub(), list = M.tariffsFor(c.id).filter(t => !M.isDayTariff(t)), y = list.find(t => t.months === 12); if (!y) return null;
    const m = M.membership(), cur = m && list.find(t => t.id === m.tariffId || t.months === m.months);
    return { tariff: y, price: y.price, perMonth: M.perMonth(y), curPerMonth: cur ? M.perMonth(cur) : null, saveYear: cur && cur.months < 12 ? Math.max(0, M.perMonth(cur) * 12 - y.price) : null, foodWorth: RULES.foodYear };
  } catch { return null; }
}

/* ───────── фото ───────── */
/** Подготовить снимок: уменьшить до 1024 px для распознавания и до 360 px для дневника. file — File, Blob или dataURL. → { full, thumb } (dataURL JPEG) */
export async function prepPhoto(file) {
  const url = typeof file === 'string' ? file : URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    const draw = (max, q) => { const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q); };
    return { full: draw(1024, .8), thumb: draw(360, .72) };
  } finally { if (typeof file !== 'string') URL.revokeObjectURL(url); }
}
/* миниатюры лежат в IndexedDB, чтобы не упереться в предел localStorage; в записи хранится ключ photo: 'p:…' */
let dbP = null;
const db = () => (dbP ||= new Promise((ok, no) => { const r = indexedDB.open('atletica3-food', 1); r.onupgradeneeded = () => r.result.createObjectStore('photo'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const mem = new Map();
export async function photoPut(dataUrl) { const k = 'p:' + uid(); mem.set(k, dataUrl); try { const d = await db(); await new Promise((ok, no) => { const t = d.transaction('photo', 'readwrite'); t.objectStore('photo').put(dataUrl, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); } catch { } return k; }
export async function photoGet(k) { if (!k) return ''; if (!String(k).startsWith('p:')) return k; if (mem.has(k)) return mem.get(k); try { const d = await db(); const v = await new Promise((ok, no) => { const r = d.transaction('photo').objectStore('photo').get(k); r.onsuccess = () => ok(r.result || ''); r.onerror = () => no(r.error); }); mem.set(k, v); return v; } catch { return ''; } }
/** Подставить миниатюры во все <img data-photo="p:…"> внутри узла (вызывать после отрисовки списка) */
export function fillPhotos(root) { root.querySelectorAll('img[data-photo]').forEach(async im => { const v = await photoGet(im.dataset.photo); if (v) { im.src = v; im.removeAttribute('data-photo'); } }); }

/* ───────── база продуктов ───────── */
let FOODS = null;
/** База загружается при первом обращении: [{ id, name, cat, k100: {kcal,p,f,c}, portion, unit, also }] */
export async function foodsDb() { if (!FOODS) { const m = await import('./foods.js'); FOODS = m.FOODS.map(([id, name, cat, kcal, p, f, c, portion, unit, also]) => ({ id, name, cat, k100: { kcal, p, f, c }, portion: portion || 100, unit: unit || 'порция', also: also || '', _n: norm(name), _a: norm(`${name} ${also || ''} ${cat}`) })); } return FOODS; }
const norm = s => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9% ]+/g, ' ').replace(/\s+/g, ' ').trim();
const stem = w => (w.length > 6 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);
/** Поиск по базе, сохранённым и недавним. → [{ name, k100?, kcal?, portion, unit, kind: 'base'|'fav'|'recent', … }] */
export async function searchFood(q, limit = 30) {
  const ws = norm(q).split(' ').filter(Boolean).map(stem); if (!ws.length) return [];
  const base = await foodsDb(), hit = (text, name) => { let k = 0; for (const w of ws) { const i = text.indexOf(w); if (i < 0) return 0; k += name.startsWith(w) ? 9 : name.includes(' ' + w) || name.includes(w) ? 6 : 2; } return k; };
  const own = [...S.fav.map(x => ({ ...x, kind: 'fav' })), ...S.recent.filter(x => !isFav(x.name)).map(x => ({ ...x, kind: 'recent' }))].map(x => ({ x, k: hit(norm(x.name), norm(x.name)) + 3 })).filter(a => a.k > 3);
  const got = base.map((x, n) => ({ x: { ...x, kind: 'base' }, k: hit(x._a, x._n) - n / 1e4 - x.name.length / 400 })).filter(a => a.k > 0);
  return [...own, ...got].sort((a, b) => b.k - a.k).slice(0, limit).map(a => a.x);
}
/** Запись из строки базы: grams по умолчанию — обычная порция */
export const fromBase = (x, grams = x.portion) => ({ name: x.name, grams, ...totalOf([{ name: x.name, grams, k100: x.k100 }]), parts: [{ name: x.name, grams, k100: x.k100 }] });

/* ───────── штрихкод: Open Food Facts (открытая база, ODbL), ответы кэшируются на телефоне ───────── */
export async function barcode(code) {
  code = String(code).replace(/\D/g, ''); if (code.length < 8) return null;
  if (S.codes[code]) return S.codes[code];
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_ru,brands,nutriments,serving_quantity,quantity`, { cache: 'force-cache' });
  if (!r.ok) return null; const j = await r.json(), p = j.product; if (!p || !p.nutriments) return null;
  const n = p.nutriments, kcal = n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : null); if (kcal == null) return null;
  const out = { code, name: [p.product_name_ru || p.product_name || 'Продукт', p.brands ? p.brands.split(',')[0].trim() : ''].filter(Boolean).join(', '), k100: { kcal: r0(kcal), p: r1(n.proteins_100g || 0), f: r1(n.fat_100g || 0), c: r1(n.carbohydrates_100g || 0) }, portion: +p.serving_quantity || 100, unit: p.serving_quantity ? 'порция' : '100 г' };
  foodSet(s => { s.codes[code] = out; const ks = Object.keys(s.codes); if (ks.length > 200) delete s.codes[ks[0]]; });
  return out;
}

/* ───────── распознавание ─────────
   recognize({ image, hint, mode, text, fix }) → { name, parts: [{ name, grams, k100, hidden? }], kcal, p, f, c, grams, conf, question, note, notFood, demo }
   mode: 'photo' (блюдо), 'label' (этикетка с таблицей пищевой ценности), 'text' (описание словами: «тарелка плова и чай с сахаром»).
   fix: { prev, say } — человек написал, что не так («это не рис, а булгур, и порция меньше»), сервер пересчитывает.
   Если сервер клуба недоступен, работает запасной разбор на телефоне (demo: true): слова ищутся в базе, для фото честный ответ «нет связи» (offline: true). */
const DEV = (() => { try { let d = localStorage.getItem('atletica3.dev'); if (!d) { d = uid() + uid(); localStorage.setItem('atletica3.dev', d); } return d; } catch { return 'x'; } })();
const shape = (dish, demo = false) => {
  const parts = (dish.parts || []).filter(x => x && x.name && +x.grams > 0).map(x => ({ name: String(x.name), grams: r0(+x.grams), k100: x.k100 || { kcal: +x.kcal100 || 0, p: +x.p100 || 0, f: +x.f100 || 0, c: +x.c100 || 0 }, hidden: !!x.hidden }));
  return { name: dish.name || 'Блюдо', parts, ...totalOf(parts), conf: dish.conf == null ? .6 : clamp(+dish.conf, 0, 1), question: dish.question || '', note: dish.note || '', notFood: !!dish.not_food || !parts.length, demo };
};
export async function recognize({ image = '', hint = '', mode = 'photo', text = '', fix = null } = {}) {
  const api = RULES.foodApi;
  if (api && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 45000);
      const r = await fetch(api + '/recognize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal, body: JSON.stringify({ image, hint, mode, text, fix, side: side(), device: DEV, fast: !!S.opts.fast }) });
      clearTimeout(tm);
      if (r.status === 429) { const e = new Error('limit'); e.code = 'limit'; throw e; }
      if (r.ok) { const j = await r.json(); if (j && j.ok && j.dish) return shape(j.dish); }
    } catch (e) { if (e.code === 'limit') throw e; }
  }
  return localGuess({ mode, text: fix ? `${fix.say}` : text || hint, prev: fix?.prev });
}
/** Запасной разбор без сервера: описание словами раскладывается по базе; фото без подписи без сервера не разобрать */
async function localGuess({ mode, text, prev }) {
  const parts = [], missed = [];
  const clean = t => t.replace(/\d+\s*(грамм[а-я]*|гр|г|мл|шт[а-я]*)(?![а-я])/g, ' ').replace(/(^| )(тарелк[а-я]*|порци[а-я]*|кусо[а-я]*|кусоч[а-я]*|стакан[а-я]*|чашк[а-я]*|кружк[а-я]*|миск[а-я]*|пиал[а-я]*|немного|больш[а-я]*|маленьк[а-я]*|полови[а-я]*|пол|одн[а-я]|один|дв[ае]|три|мо[йяю]|на|в|из|еще|съел[а-я]*|выпил[а-я]*)(?= |$)/g, ' ').replace(/\s+/g, ' ').trim();
  const pick = async chunk => { const q = clean(chunk); if (!q) return null; const g = /(\d{2,4})\s*(г|гр|грам|мл)/.exec(chunk), found = (await searchFood(q, 4)).find(x => x.k100); return found ? { name: found.name, grams: g ? +g[1] : found.portion, k100: found.k100 } : null; };
  for (const phrase of String(text || '').toLowerCase().replace(/ё/g, 'е').split(/,|;|\+|\n| и (?=[а-я])/).map(s => s.trim()).filter(Boolean)) {
    const whole = await pick(norm(phrase));
    if (whole) { parts.push(whole); continue; }
    for (const bit of norm(phrase).split(/ с | со /)) { const x = await pick(bit); if (x) parts.push(x); else if (clean(bit)) missed.push(clean(bit)); }
  }
  if (parts.length) return shape({ name: parts.length === 1 ? parts[0].name : parts.map(x => x.name.split(' ')[0]).slice(0, 3).join(', '), parts, conf: .5, note: missed.length ? `Не нашли в базе: ${missed.join(', ')}. Добавьте продукт вручную` : '' }, true);
  if (prev) return { ...prev, demo: true };
  return { ...shape({ name: '', parts: [] }, true), offline: true };        // придуманное блюдо в дневник не попадает
}

/* ───────── показ: у профиля с историей дневник не пустой ───────── */
/** Заполнить дневник на 9 дней назад (для показа и снимков): ?demo=… вызывает это через foodDemo() из экрана */
export async function foodDemo(force = false) {
  if (!force && (S.profile || S.demo === 'off')) return;
  const base = await foodsDb(), by = id => base.find(x => x.id === id), u = me() || {}, f = side() === 'women';
  const lw = lastWeight(), w0 = lw && lw.body ? Math.round(lw.v * 10) / 10 : (f ? 64 : 84);                 // вес — тот же, что в «Теле»: одна цифра на всех экранах
  const profile = { goal: 'lose', sex: f ? 'f' : 'm', born: f ? '1996-04-12' : '1993-09-03', height: f ? 165 : 180, weight: w0, target: bodyGoal() || Math.round(w0 - (f ? 5 : 6)), pace: .5, work: 'sit', trainings: clubTrainings() || 3 };
  const s = fresh(); s.profile = { ...profile, at: now().toISOString() }; s.plan = calcPlan(profile); s.demo = true; s.cid = 'demo'; s.premium.trialStart = addDays(now(), -2).toISOString();
  const m = await import('./foods.js'), menu = m.DEMO_DAYS || [];
  for (let back = 8; back >= 0; back--) {
    const k = iso(addDays(now(), -back)), day = menu[(8 - back) % Math.max(1, menu.length)] || [], hNow = now().getHours() + now().getMinutes() / 60;
    for (const [time, meal, id, grams] of day) {
      const x = by(id); if (!x) continue; if (back === 0 && +time.slice(0, 2) + +time.slice(3) / 60 > hNow) continue;
      (s.days[k] ||= { items: [], water: 0 }).items.push({ id: uid(), t: `${k}T${time}`, meal, src: 'search', portions: 1, ...fromBase(x, grams) });
    }
    if (s.days[k]) {
      s.days[k].water = back === 0 ? 750 : 1500 + ((back * 250) % 750);
      {                                                                     // дни подгоняем к норме: шесть в норме, один с перебором, один недобор; сегодня к вечеру остаётся запас
        const want = (s.plan.kcal + (s.opts.burn ? burnedFor(k, profile.weight) : 0)) * [1, 1.01, .97, 1.15, 1.02, .96, .8, 1.03, .99][back] * (back ? 1 : .93), got = back ? s.days[k].items.reduce((a, x) => a + x.kcal, 0) : day.reduce((a, [, , id, g]) => a + (by(id) ? fromBase(by(id), g).kcal : 0), 0), f = got ? want / got : 1;
        s.days[k].items = s.days[k].items.map(x => { const grams = Math.max(5, Math.round(x.grams * f / 5) * 5), part = { ...x.parts[0], grams }; return { ...x, grams, ...totalOf([part]), parts: [part] }; });
      }
    }
  }
  S = s; changed();
}
