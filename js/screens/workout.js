// Режим тренировки, история, своя программа и программа от тренера.
// Экраны: workout {id: 'программа.день'}; trainlog — история; myprog {id?} — своя программа; tp {code} — программа, которую прислал тренер.
// Ссылка тренера: ?go=tp:<код>. Весь план помещается в самой ссылке, сервер не нужен.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, plural, num, uid } from '../core/dom.js';
import { page, icon, qr } from '../core/ui.js';
import { env, haptic, keepAwake, share } from '../core/platform.js';
import { openSheet, actionSheet, toast } from '../core/sheet.js';
import { openFor } from '../data/features.js';
import { route, go } from './routes.js';
import { EXERCISES, GROUPS, exercise, program, trainState, trainSave, totalOf, plan, historyOf, bestOf, stepOf, kgText, nextTarget, packProgram, unpackProgram, minsOf, oneSide, pairOf, volume, liveOn } from '../data/exercises.js';
import { T, mmss, thumb, exRow, player, wirePlayers, setsText, setText, secText, planText, dayText, exWord, RM } from './train-ui.js';
import { search, nextDay } from './train.js';

const mut = fn => { const s = { ...trainState() }; const r = fn(s); trainSave(s); return r; };
const setWord = n => `${n} ${plural(n, 'подход', 'подхода', 'подходов')}`;
const LINK = () => (env.native || !/^https/.test(location.protocol) ? 'https://agalarhan05.github.io/atl3-app-16eo/' : location.href.split(/[?#]/)[0]);

/* ───────── тренировка ─────────
   live: { pid, day, name, t, end, act, i, items: [{ id, pl, note, orig, sets: [[кг, повторы | секунды]] }], work, rest }.
   План копируется в начале, поэтому правка программы не ломает начатую тренировку. pid 'free' — без программы. */
const HOUR = 36e5;
const doseOf = e => (e.dose ? e.dose[Math.min(1, e.dose.length - 1)] : e.kind === 't' ? '3×30 сек' : '3×10');
const fits = (e, pl) => (plan(pl).unit === 'sec') === (e.kind === 't') && !(e.kind === 't' && plan(pl).hi < 60 && e.g === 'cardio');
const planFor = (e, pl) => (fits(e, pl) ? pl : doseOf(e));      // замена другого вида (планка → повторы) берёт свою дозу
const setsOfLive = l => l.items.reduce((a, x) => a + x.sets.length, 0);
/** Записи старого вида приводим к новому; испорченные отбрасываем */
function fixLive(l) {
  if (!l) return null; if (Array.isArray(l.items)) return l.items.length || l.pid === 'free' ? { ...l, i: Math.min(l.i || 0, Math.max(0, l.items.length - 1)) } : null;
  const d = program(l.pid)?.days[l.day]; if (!d) return null;
  return { pid: l.pid, day: l.day, name: d.name, t: l.t, end: +new Date(l.t) || Date.now(), act: 0, i: 0, items: d.items.map(([o, pl, note]) => { const id = l.swap?.[o] || o, v = l.sets?.[id]; return { id, pl, note, sets: Array.isArray(v) ? v : [] }; }) };
}
const volOf = ex => ex.reduce((a, [id, st]) => a + volume(exercise(id), st), 0);
/** Правит список упражнений, а «текущее» и идущий отсчёт оставляет на своих местах */
function relist(l, fn) { const cur = l.items[l.i], w = l.work && l.items[l.work.i]; fn(l); const c = l.items.indexOf(cur); l.i = c < 0 ? Math.max(0, Math.min(l.i, l.items.length - 1)) : c; if (l.work) { const j = l.items.indexOf(w); l.work = j < 0 ? null : { ...l.work, i: j }; } }
const STALE = 4 * HOUR, stale = l => Date.now() - Math.max(l.end || +new Date(l.t), l.work?.end || 0) > (setsOfLive(l) || l.work ? STALE : HOUR / 2);
const sumOf = ex => ({ sets: ex.reduce((a, [, x]) => a + x.length, 0), vol: volOf(ex) });
function closeLive(s, l, at = Date.now()) {
  s.live = null; if (!l) return null;
  if (l.work) { const w = l.work, x = l.items[w.i], sec = Math.round((Math.min(Date.now(), w.end) - w.end + w.total) / 1000); if (x && sec >= 5) l = { ...l, act: (l.act || 0) + sec * 1000, items: l.items.map(y => (y === x ? { ...y, sets: [...y.sets, [0, sec]] } : y)) }; }
  if (!setsOfLive(l)) return null;
  const ex = []; for (const x of l.items) if (x.sets.length) { const h = ex.find(y => y[0] === x.id); h ? h[1].push(...x.sets) : ex.push([x.id, [...x.sets]]); }
  const rec = ex.map(([id, x]) => { const e = exercise(id), was = e && bestOf(historyOf(id)), now = bestOf([{ t: '', sets: x }]); return was && (now.kg > was.kg || (now.kg === was.kg && now.n > was.n)) ? { e, was, now } : null; }).filter(Boolean);
  const entry = { t: new Date(at).toISOString(), pid: l.pid, day: l.day, name: l.name, mins: Math.max(1, Math.round((l.act || 0) / 6e4)), ...sumOf(ex), ex }, p = l.pid !== 'free' && program(l.pid);
  s.log = [entry, ...s.log].slice(0, 600); delete s.demo;
  const need = l.items.reduce((a, x) => a + plan(x.pl).sets, 0), counts = p && setsOfLive(l) >= need * .5;      // одно случайное касание программу не двигает
  if (p) { const was = s.progs[l.pid] || { done: 0 }; s.progs = { ...s.progs, [l.pid]: { ...was, done: was.done + (counts ? 1 : 0), next: counts ? (l.day + 1) % p.days.length : was.next, last: entry.t } }; s.cur = l.pid; }
  return { entry, rec, counts };
}
/** Забытая тренировка: четыре часа без касаний — сохраняем тем временем, когда её бросили; пустую просто убираем */
export function sweepLive() {
  const l = fixLive(trainState().live); if (!l) { if (trainState().live) mut(s => { s.live = null; }); return; }
  if (!Array.isArray(trainState().live.items)) mut(s => { s.live = l; });
  if (!stale(l)) return;
  if (mut(s => closeLive(s, l, Math.max(l.end || 0, l.work?.end || 0)))) toast('Прошлую тренировку сохранили в историю');
}
export function startWorkout(id) {
  const [pid, day] = split(id), l = (sweepLive(), fixLive(trainState().live)), open = () => nav.push('workout', { id });
  if (!l || (l.pid === pid && l.day === day) || (!setsOfLive(l) && !l.work)) return open();
  actionSheet({ title: 'Не закончена другая тренировка', note: `${esc(l.name)}, ${setsOfLive(l) ? `записано ${setWord(setsOfLive(l))}` : 'идёт отсчёт'}`, items: [{ id: 'back', title: 'Вернуться к ней', icon: 'play' }, { id: 'save', title: 'Закончить её и начать новую', icon: 'check' }] }).then(a => {
    if (a === 'back') nav.push('workout', { id: `${l.pid}.${l.day}` }); else if (a) { mut(s => closeLive(s, l)); open(); }
  });
}
const split = id => { const s = String(id), k = s.lastIndexOf('.'); return [s.slice(0, k), +s.slice(k + 1)]; };

let audio = null;
const wake = () => { try { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume?.(); } catch { } };      // Safari даёт звук только после касания
function beep() {      // короткий сигнал: музыку в наушниках не прерывает
  if (trainState().mute) return;
  try { wake(); const t = audio.currentTime; [0, .18].forEach((d, i) => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = i ? 1175 : 880; g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(.18, t + d + .02); g.gain.exponentialRampToValueAtTime(.0001, t + d + .16); o.connect(g).connect(audio.destination); o.start(t + d); o.stop(t + d + .17); }); } catch { }
}
/** Сигнал, когда приложение свёрнуто. В приложении из магазина отсчёт ведёт телефон (LocalNotifications), в браузере — уведомление, если они включены */
const LN = () => window.Capacitor?.Plugins?.LocalNotifications, RID = 7401;
function plan1(at, body) { try { LN()?.cancel({ notifications: [{ id: RID }] })?.catch?.(() => { }); if (at) LN()?.schedule({ notifications: [{ id: RID, title: 'Отдых закончился', body, schedule: { at: new Date(at), allowWhileIdle: true } }] })?.catch?.(() => { }); } catch { } }
function ping(title, body) { if (!document.hidden || LN() || !('Notification' in window) || Notification.permission !== 'granted') return; navigator.serviceWorker?.getRegistration().then(r => r?.showNotification(title, { body, tag: 'rest', renotify: true })).catch(() => { }); }

const numOf = s => { const t = String(s).trim().replace(',', '.'); return /^\d+(\.\d*)?$/.test(t) ? +t : null; };
/** Правка подходов: и сегодняшних, и в истории */
function editSets(e, sets, onSave, focus = -1) {
  let v = sets.map(x => [...x]);
  openSheet({
    detents: ['auto'], className: 'tr-es-s', render(c) {
      const t = e.kind === 't', cell = (k, i, val, l) => `<label><input inputmode="decimal" data-k="${k}" data-i="${i}" value="${k ? val : kgText(val)}" aria-label="${l}, подход ${i + 1}"><span>${l}</span></label>`;
      const read = () => $$('input', c.el).filter(x => { const n = numOf(x.value), k = +x.dataset.k; if (n == null) return true; v[+x.dataset.i][k] = k ? Math.min(t ? 7200 : 500, Math.round(n)) : Math.min(600, n); return false; }).length;
      const draw = () => { c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">${esc(e.name)}</h3></div><div class="sheet-body"><ol class="tr-ed">${v.map((x, i) => `<li><i>${i + 1}</i>${e.kind === 'w' ? cell(0, i, x[0], 'кг') : ''}${cell(1, i, x[1], t ? 'сек' : 'повт.')}<button data-rm="${i}" aria-label="Убрать подход ${i + 1}">${icon('trash')}</button></li>`).join('')}</ol><button class="btn btn-quiet" data-add>${icon('plus')}Добавить подход</button><button class="btn btn-y" data-ok>Сохранить</button></div>`; };
      draw(); if (focus >= 0) setTimeout(() => $(`input[data-i="${focus}"]`, c.el)?.focus(), 350);
      c.el.addEventListener('focusin', ev => { if (ev.target.matches('input')) setTimeout(() => ev.target.select?.(), 30); });
      c.el.addEventListener('click', ev => {
        const rm = ev.target.closest('[data-rm]'), bad = read();
        if (rm) { v.splice(+rm.dataset.rm, 1); draw(); c.refresh?.(); } else if (ev.target.closest('[data-add]')) { v.push(v.length ? [...v[v.length - 1]] : [0, t ? 30 : 10]); draw(); c.refresh?.(); }
        else if (ev.target.closest('[data-ok]')) { if (bad) return toast('Введите число'); haptic('light'); c.close(); onSave(v.filter(x => x[1] > 0)); }
      });
    },
  });
}

screen('workout', ctx => {
  const [pid, day] = split(ctx.params.id), p = program(pid), d = pid === 'free' ? { name: 'Без программы', items: [] } : p?.days[day];
  sweepLive();
  { const l = fixLive(trainState().live); if (!d && !(l && l.pid === pid)) { ctx.el.innerHTML = page({ title: 'Тренировка', cls: 'tr', body: '<section class="sec"><p class="t-call c-2">Этой тренировки уже нет.</p></section>' }); return; }
    mut(s => {
      let live = l; if (live && (live.pid !== pid || live.day !== day)) { closeLive(s, live); live = null; }
      s.live = live || { pid, day, name: d.name, t: new Date().toISOString(), end: Date.now(), act: 0, i: 0, items: d.items.filter(([id]) => exercise(id)).map(([id, pl, note]) => ({ id, pl, note, sets: [] })) };
    }); }
  const L = () => trainState().live, upd = fn => mut(s => { if (!s.live) return; const l = s.live = { ...s.live, items: s.live.items.map(x => ({ ...x })) }; const cap = Math.max(12 * 6e4, (l.work?.total || 0) + 6e4); fn(l); const now = Date.now(); l.act = (l.act || 0) + Math.min(now - (l.end || now), cap); l.end = now; });
  const n = () => L().items.length, at = i => { const x = L().items[i], e = exercise(x.id); return { ...x, i, e, q: plan(x.pl) }; }, full = i => { const x = at(i); return x.sets.length >= x.q.sets; };
  let draft = null, tick = 0, pl = null, shownId = null, over = false, gone = false;

  ctx.el.innerHTML = page({ title: L().name, large: false, right: `<button class="bar-b tr-fine" data-act="finish">Закончить</button>`, cls: 'tr tr-wk', body: `<div class="wk-seg" data-seg></div><div data-top></div><div data-mid></div>`, foot: '<div data-foot></div>' });
  const el = k => $(`[data-${k}]`, ctx.el), sc = () => $('.scroll', ctx.el);
  const restOf = e => trainState().rest?.[e.id] ?? e.rest ?? 60;

  const target = x => { const t = nextTarget(x.e, x.pl), last = x.sets[x.sets.length - 1] || L().items.filter(y => y.id === x.id).flatMap(y => y.sets).pop(); if (last && t.first) t.say = ''; const kg = last ? last[0] : t.kg; return { kg: x.e.kind === 'w' ? kg : 0, n: x.e.kind === 't' ? (t.first ? x.q.lo : t.n) : last ? Math.max(x.q.lo, Math.min(last[1], x.q.hi)) : t.n }; };
  const size = v => (String(v).length > 4 ? 'is-xs' : String(v).length > 3 ? 'is-s' : '');
  const stepper = (k, v, label) => { const s = v == null ? '' : k === 'kg' ? kgText(v) : v; return `<div class="wk-st"><span>${label}</span><div><button data-act="less" data-k="${k}" aria-label="Меньше">${icon('minus')}</button><input class="${size(s)}" inputmode="${k === 'kg' ? 'decimal' : 'numeric'}" data-in="${k}" value="${s}" placeholder="${k === 'kg' ? '–' : ''}" aria-label="${label}"><button data-act="more" data-k="${k}" aria-label="Больше">${icon('plus')}</button></div></div>`; };
  function top() {
    if (!n()) { el('top').innerHTML = ''; shownId = null; return; }
    const x = at(L().i); if (shownId === x.e.id) return; shownId = x.e.id;
    $$('video', el('top')).forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); });
    el('top').innerHTML = x.e.own ? '' : `<section class="sec wk-v">${player(x.e)}</section>`; if (pl) pl.bind();
  }
  function seg() { const cur = L().i; el('seg').innerHTML = L().items.map((_, i) => { const x = at(i), k = Math.min(1, x.sets.length / x.q.sets); return `<button class="${i === cur ? 'is-cur' : ''}" data-act="to" data-i="${i}" aria-label="${esc(x.e.name)}: ${x.sets.length} из ${x.q.sets}"><i style="transform:scaleX(${k})"></i></button>`; }).join(''); }
  const tools = x => `<section class="sec wk-t"><div class="wk-tools">${x ? `<button data-act="busy">${icon('swap')}Занято</button>${x.e.own ? '' : `<button data-act="tech">${icon('info')}Техника</button>`}` : ''}<button data-act="plan">${icon('list')}План</button></div></section>`;
  function mid() {
    if (!n()) { el('mid').innerHTML = `<section class="sec wk-h"><h1>${T('С чего начнёте?')}</h1><p>${T('Добавляйте упражнения по ходу. Веса и подходы запишутся в историю.')}</p></section>`; return; }
    const l = L(), x = at(l.i), { e, q, sets } = x, h = historyOf(e.id)[0], t = nextTarget(e, x.pl), done = sets.length >= q.sets, k = sets.length, note = trainState().notes?.[e.id], was = h?.sets[k];
    if (!draft || draft.i !== l.i || draft.id !== e.id) draft = { i: l.i, id: e.id, ...target(x) };
    const work = l.work?.i === l.i ? l.work : null;
    el('mid').innerHTML = `<section class="sec wk-h"><span class="wk-n">Упражнение ${l.i + 1} из ${n()}</span><h1>${T(e.name)}</h1><p>${esc(planText(x.pl))}${oneSide(e) && e.kind === 't' ? ' на каждую сторону' : ''}${x.note ? `, ${esc(x.note)}` : ''}</p>
        <button class="wk-note ${note ? 'is-on' : ''}" data-act="note">${icon('pencil')}${note ? esc(note) : 'Заметка: сиденье, упор, хват'}</button></section>
      <section class="sec wk-b">${h || t.say ? `<div class="wk-last">${h ? `<span>В прошлый раз, ${esc(dayText(h.t))}</span><b>${esc(setsText(e, h.sets))}</b>` : ''}${t.say ? `<p>${T(t.say)}</p>` : ''}</div>` : ''}
        ${k ? `<ol class="wk-sets">${sets.map((s, j) => `<li><button data-act="fix" data-j="${j}"><i>${icon('check')}</i><span>Подход ${j + 1}</span><b>${esc(setText(e, s))}</b>${icon('pencil')}</button></li>`).join('')}</ol>` : ''}
        ${done ? `<button class="btn btn-quiet wk-extra" data-act="extra">Ещё подход</button>` : ''}
        ${done && !draft.extra ? '' : `<div class="wk-now">${q.sets > 1 || k ? `<span class="wk-now-k">Подход ${k + 1}${done ? '' : ` из ${q.sets}`}${was ? `<em>был ${esc(setText(e, was))}</em>` : ''}</span>` : ''}${e.kind === 't'
      ? `<div class="wk-tm"><b data-work>${work ? mmss(Math.max(0, Math.ceil((work.end - Date.now()) / 1000))) : mmss(draft.n)}</b>${work ? '' : `<div><button data-act="less" data-k="n" aria-label="Меньше">${icon('minus')}</button><button data-act="more" data-k="n" aria-label="Больше">${icon('plus')}</button></div>`}</div>`
      : `<div class="wk-sts">${e.kind === 'w' ? stepper('kg', draft.kg, pairOf(e) || 'Вес, кг') : ''}${stepper('n', draft.n, oneSide(e) ? 'На каждую сторону' : 'Повторы')}</div>`}</div>`}</section>
      ${tools(x)}
      ${l.i < n() - 1 ? `<section class="sec"><button class="wk-next" data-act="to" data-i="${l.i + 1}">${thumb(at(l.i + 1).e, 'is-m')}<span><i>Дальше</i><b>${T(at(l.i + 1).e.name)}</b></span>${icon('right', 'row-ch')}</button></section>` : ''}`;
  }
  const nextOpen = () => { const i = L().i; for (let j = 1; j < n(); j++) if (!full((i + j) % n())) return (i + j) % n(); return -1; };
  function foot() {
    if (!n()) { el('foot').innerHTML = `<button class="btn btn-y" data-act="more1">${icon('plus')}Добавить упражнение</button>`; return; }
    const l = L(), x = at(l.i), done = full(l.i) && !draft?.extra, r = l.rest && l.rest.end > Date.now() ? l.rest : null, work = l.work?.i === l.i ? l.work : null, away = l.work && !work ? l.work : null, no = nextOpen();
    const main = work ? `<button class="btn btn-ink" data-act="stopwork">Закончить раньше</button>`
      : done ? (no >= 0 ? `<button class="btn btn-y" data-act="to" data-i="${no}"><span class="wk-el">Дальше: ${esc(at(no).e.name)}</span></button>` : `${pid === 'free' ? `<button class="btn btn-ink" data-act="more1">${icon('plus')}Добавить упражнение</button>` : ''}<button class="btn btn-y" data-act="finish">${icon('check')}Закончить тренировку</button>`)
        : x.e.kind === 't' ? `<button class="btn btn-y" data-act="work">${icon('play-fill')}Начать ${secText(draft.n)}</button>` : `<button class="btn btn-y" data-act="log">${icon('check')}Записать подход</button>`;
    el('foot').innerHTML = `${away ? `<div class="wk-rest"><span class="wk-el">${esc(at(away.i).e.name)}</span><b data-away>${mmss(Math.ceil((away.end - Date.now()) / 1000))}</b><button data-act="stopwork">Готово</button></div>` : ''}${r && !work ? `<div class="wk-rest"><button class="wk-rt" data-act="restset" aria-label="Отдых, настроить"><span>Отдых</span><b data-rest>${mmss(Math.ceil((r.end - Date.now()) / 1000))}</b></button><i></i><button data-act="rest15">+15</button><button data-act="skip">Хватит</button><i class="tr-bar"><i data-restbar style="transform:scaleX(${((r.end - Date.now()) / r.total).toFixed(3)})"></i></i></div>` : ''}${main}`;
  }
  const draw = () => { if (over || !L()) return; top(); seg(); mid(); foot(); };
  const reveal = () => { const nw = $('.wk-now', ctx.el) || $('.wk-extra', ctx.el); const box = sc(); if (!nw || !box) return; const r = nw.getBoundingClientRect(), b = box.getBoundingClientRect(), low = (el('foot')?.getBoundingClientRect().top || b.bottom) - 12, d = r.bottom - low; if (d > 0) box.scrollBy({ top: d, behavior: RM() ? 'auto' : 'smooth' }); };
  /** Записать подход: в текущее упражнение или в то, где шёл отсчёт */
  function log(val, i = L().i) {
    const x = at(i), r = i === L().i ? restOf(x.e) : 0; haptic('medium');
    upd(l => { l.items[i].sets = [...l.items[i].sets, val]; if (l.work?.i === i) l.work = null; if (r) l.rest = { end: Date.now() + r * 1000, total: r * 1000, id: x.e.id }; });
    if (r) plan1(Date.now() + r * 1000, 'Следующий подход');
    if (i === L().i) draft = null; draw(); reveal();
    if (nextOpen() < 0 && full(L().i)) haptic('success');
  }
  const stopWork = min => { const w = L().work; if (!w) return; const s = Math.round((Math.min(Date.now(), w.end) - w.end + w.total) / 1000); if (s >= min) log([0, s], w.i); else { upd(l => { l.work = null; }); draw(); } };
  const readInputs = () => $$('.wk-now [data-in]', ctx.el).forEach(i => { const v = parseFloat(String(i.value).replace(',', '.')); const k = i.dataset.in; if (Number.isFinite(v) && v >= 0) draft[k] = k === 'n' ? Math.min(500, Math.round(v)) : Math.min(600, v); else if (i.value === '') draft[k] = k === 'kg' ? null : 0; });
  function loop() {
    const l = L(); if (over || !l) return;
    if (l.work) { const s = Math.ceil((l.work.end - Date.now()) / 1000); if (s <= 0) { const w = l.work; beep(); haptic('success'); ping('Время вышло', at(w.i).e.name); log([0, Math.round(w.total / 1000)], w.i); return; } const b = $('[data-work]', ctx.el), a = $('[data-away]', ctx.el); if (b && l.work.i === l.i) b.textContent = mmss(s); if (a) a.textContent = mmss(s); }
    if (l.rest) { const ms = l.rest.end - Date.now(); if (ms <= 0) { const late = ms < -4000; mut(x => { x.live = { ...x.live, rest: null }; }); if (!late) { beep(); haptic('success'); ping('Отдых закончился', n() ? at(l.i).e.name : ''); } foot(); return; } const b = $('[data-rest]', ctx.el), i = $('[data-restbar]', ctx.el); if (b) b.textContent = mmss(Math.ceil(ms / 1000)); if (i) i.style.transform = `scaleX(${Math.min(1, ms / l.rest.total).toFixed(3)})`; }
  }
  function finale({ entry, rec, counts }) {
    over = true; clearInterval(tick); keepAwake(false); pl?.stop(); plan1(0);
    const s = trainState(), prog = pid !== 'free' && program(pid), done = s.progs[pid]?.done || 0, tot = prog ? totalOf(prog) : 0, nx = prog && prog.days[nextDay(prog)];
    haptic('success');
    ctx.el.innerHTML = page({ title: '', large: false, back: false, cls: 'tr', body: `<div class="wk-fin"><span class="wk-ok">${icon('check')}</span><h1>Готово</h1><p>${esc(entry.name)}${prog && counts && done % tot === 0 ? '. Программа пройдена целиком!' : ''}</p>${prog && !counts ? `<p>${T('Сделано меньше половины плана, поэтому программа вперёд не сдвинулась. Веса сохранены.')}</p>` : ''}
        <div class="wk-facts"><div><b>${entry.mins}</b><span>${plural(entry.mins, 'минута', 'минуты', 'минут')}</span></div><div><b>${entry.sets}</b><span>${plural(entry.sets, 'подход', 'подхода', 'подходов')}</span></div>${entry.vol ? `<div><b>${num(Math.round(entry.vol))}</b><span>кг поднято</span></div>` : ''}</div>
        ${rec.length ? `<div class="wk-rec"><h2>${rec.length === 1 ? 'Новый рекорд' : 'Новые рекорды'}</h2>${rec.slice(0, 6).map(r => `<div><span>${esc(r.e.name)}</span><b>${esc(setText(r.e, [r.now.kg, r.now.n]))}</b><em>было ${esc(setText(r.e, [r.was.kg, r.was.n]))}</em></div>`).join('')}</div>` : ''}
        ${nx && !(counts && done % tot === 0) ? `<p class="wk-nx">Следующая тренировка: <b>${esc(nx.name)}</b></p>` : ''}</div>`, foot: `${pid === 'free' ? `<button class="btn btn-ink" data-act="keepprog">Сохранить как программу</button>` : ''}<button class="btn btn-y" data-act="close">Готово</button>` });
    if (rec.length && !RM()) burst($('.wk-ok', ctx.el));
    ctx.last = entry;
  }
  const end = keep => { const res = keep ? mut(s => closeLive(s, s.live)) : (mut(s => { s.live = null; }), null); if (res) finale(res); else { over = true; plan1(0); nav.back(); } };
  const go1 = i => { draft = null; upd(l => { l.i = i; }); draw(); sc().scrollTop = 0; if (L().rest) reveal(); };
  const addEx = () => choose(e => { const cur = n(); upd(l => { l.items.push({ id: e.id, pl: doseOf(e), sets: [] }); }); if (cur === 0 || full(L().i)) go1(cur); else { draw(); toast('Добавлено в конец'); } });

  ctx.acts({
    to: b => { haptic('light'); go1(+b.dataset.i); }, more1: () => addEx(),
    less: b => bump(b.dataset.k, -1), more: b => bump(b.dataset.k, 1),
    log: () => { readInputs(); const x = at(L().i); if ($$('.wk-now [data-in]', ctx.el).some(i => i.value !== '' && numOf(i.value) == null)) return toast('Введите число'); if (!draft.n) return toast('Сколько повторов получилось?'); if (x.e.kind === 'w' && draft.kg == null) { toast('Какой вес? Без веса поставьте 0'); $('[data-in="kg"]', ctx.el)?.focus(); return; } document.activeElement?.blur?.(); log([x.e.kind === 'w' ? draft.kg : 0, draft.n]); },
    work: () => { if (L().work) stopWork(5); haptic('medium'); beep(); upd(l => { l.rest = null; l.work = { i: l.i, end: Date.now() + draft.n * 1000, total: draft.n * 1000 }; }); plan1(0); mid(); foot(); },
    stopwork: () => stopWork(5),
    rest15: () => { haptic('light'); upd(l => { if (l.rest) l.rest = { ...l.rest, end: l.rest.end + 15000, total: l.rest.total + 15000 }; }); plan1(L().rest?.end, 'Следующий подход'); foot(); },
    skip: () => { haptic('light'); upd(l => { l.rest = null; }); plan1(0); foot(); },
    restset: () => { const e = exercise(L().rest?.id) || at(L().i).e; restSheet(e, restOf(e), v => { const r = L()?.rest; if (!r || (r.id && r.id !== e.id)) return; const e2 = r.end - r.total + v * 1000, on = e2 > Date.now(); upd(l => { l.rest = on ? { ...r, end: e2, total: v * 1000 } : null; }); plan1(on ? e2 : 0, 'Следующий подход'); foot(); }); },
    extra: () => { draft = { ...draft, extra: true }; mid(); foot(); reveal(); },
    tech: () => nav.push('exercise', { id: at(L().i).id }), note: () => noteSheet(at(L().i).e, () => mid()),
    busy: () => openSwap(), plan: () => openPlan(), close: () => nav.back(),
    keepprog: () => { const id = uid('my-'); saveMine({ id, name: 'Моя программа', by: '', weeks: 4, perWeek: 3, days: [{ name: 'День 1', focus: '', items: ctx.last.ex.map(([x, st]) => { const e = exercise(x), a = st.map(v => v[1]); return [x, e.kind === 't' ? `${st.length}×${Math.max(...a)} сек` : `${st.length}×${Math.min(...a)}${Math.max(...a) > Math.min(...a) ? `–${Math.max(...a)}` : ''}`]; }) }] }); nav.replace('myprog', { id }); },
    fix: b => { const i = L().i, x = at(i); editSets(x.e, x.sets, v => { upd(l => { l.items[i].sets = [...v, ...l.items[i].sets.slice(x.sets.length)]; }); draft = null; draw(); }, +b.dataset.j); },
    finish: () => {
      const l = L(), left = l.items.reduce((a, _, i) => { const x = at(i); return a + Math.max(0, x.q.sets - x.sets.length); }, 0);
      if (!setsOfLive(l) && !l.work) return actionSheet({ title: 'Ни одного подхода не записано', items: [{ id: 'del', title: 'Выйти без записи', icon: 'x' }], cancel: 'Продолжить тренировку' }).then(a => a && end(false));
      if (!left) return end(true);
      actionSheet({ title: 'Закончить тренировку?', note: `Осталось ${setWord(left)}. Сделанное сохранится.`, items: [{ id: 'ok', title: 'Закончить и сохранить', icon: 'check' }, { id: 'del', title: 'Удалить эту тренировку', icon: 'trash', danger: true }], cancel: 'Продолжить' }).then(a => { if (a) end(a === 'ok'); });
    },
  });
  function bump(k, dir) {
    readInputs(); const x = at(L().i); haptic('select');
    if (k === 'kg') { const st = stepOf(x.e); draft.kg = Math.max(0, draft.kg == null ? (dir > 0 ? st * 2 : 0) : draft.kg + dir * st); }
    else { const st = x.e.kind === 't' ? (draft.n + (dir < 0 ? -1 : 0) >= 120 ? 60 : 5) : 1; draft.n = Math.max(st, draft.n + dir * st); }
    const i = $(`.wk-now [data-in="${k}"]`, ctx.el); if (i) { i.value = k === 'kg' ? kgText(draft.kg) : draft.n; i.className = size(i.value); } else { mid(); foot(); }
  }
  function openSwap() {
    const l = L(), i = l.i, x = at(i), orig = x.orig || x.id, used = new Set(l.items.map(y => y.id));
    const list = [orig !== x.id && exercise(orig), ...(x.e.swap || []).map(exercise), ...(exercise(orig)?.swap || []).map(exercise)].filter((e, j, a) => e && e.id !== x.id && a.indexOf(e) === j && (!used.has(e.id) || e.id === orig));
    const put = e => {
      upd(k => {
        const y = k.items[i], back = e.id === orig ? k.items.findIndex((z, j) => j !== i && z.id === orig) : -1, was = { orig, origPl: y.origPl || y.pl, origNote: y.origNote ?? y.note ?? '' };
        const run = k.work && k.work.i !== i ? k.items[k.work.i] : null, left = String(y.pl).replace(/^\d+(?=\s*[×x])/, m => Math.max(1, m - y.sets.length));
        if (back >= 0 && !y.sets.length) { k.items[back].pl = was.origPl; k.items.splice(i, 1); k.i = back - (back > i ? 1 : 0); }                  // вернулись к исходному, оно уже начато
        else if (y.sets.length) { k.items[i] = { ...y, ...was, pl: planOfDone(y) }; k.items.splice(i + 1, 0, { id: e.id, pl: planFor(e, left), ...was, sets: [] }); k.i = i + 1; }
        else k.items[i] = e.id === orig ? { id: orig, pl: was.origPl, note: was.origNote, sets: [] } : { ...y, ...was, id: e.id, pl: planFor(e, was.origPl), note: '' };
        if (k.work) k.work = run ? { ...k.work, i: k.items.indexOf(run) } : null;
      });
      draft = null; draw(); sc().scrollTop = 0;
    };
    openSheet({
      detents: ['auto'], render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Чем заменить</h3><p class="t-foot c-2">${T('Работают те же мышцы. Записанные подходы останутся.')}</p></div><div class="sheet-body"><div class="group">${list.map(e => exRow(e, '', ' ')).join('')}</div>${i < n() - 1 ? `<button class="btn btn-ink" data-later>Сделать это позже</button>` : ''}<button class="btn btn-quiet" data-any>Выбрать другое</button></div>`;
        c.el.addEventListener('click', ev => {
          const b = ev.target.closest('[data-act="exercise"]');
          if (b) { haptic('select'); c.close(); put(exercise(b.dataset.id)); return; }
          if (ev.target.closest('[data-any]')) { c.close(); choose(put); return; }
          if (ev.target.closest('[data-later]')) { c.close(); upd(k => { relist(k, z => z.items.push(...z.items.splice(i, 1))); k.i = i; }); draft = null; draw(); sc().scrollTop = 0; }
        });
      },
    });
  }
  const planOfDone = y => String(y.pl).replace(/^\d+(?=\s*[×x])/, String(y.sets.length));      // сделанные подходы и есть план заменённого
  function openPlan() {
    openSheet({
      detents: ['auto'], render(c) {
        const paint = () => { c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">${esc(L().name)}</h3></div><div class="sheet-body"><div class="group">${L().items.map((_, i) => { const x = at(i); return `<div class="row tx-row tr-edit">${thumb(x.e)}<button class="row-main" data-i="${i}"><span class="row-t">${T(x.e.name)}</span><span class="row-s">${esc(planText(x.pl))}, сделано ${x.sets.length}</span></button>${i ? `<button class="tr-ib" data-up="${i}" aria-label="Выше">${icon('up')}</button>` : ''}${x.sets.length ? `<span class="tr-ib">${full(i) ? icon('check') : ''}</span>` : `<button class="tr-ib" data-rm="${i}" aria-label="Убрать">${icon('x')}</button>`}</div>`; }).join('')}
          <button class="row has-ic" data-add><span class="row-ic">${icon('plus')}</span><span class="row-main"><span class="row-t">Добавить упражнение</span></span></button></div>
          <button class="btn btn-quiet" data-mute>${trainState().mute ? 'Включить сигнал таймера' : 'Выключить сигнал таймера'}</button></div>`; };
        paint();
        c.el.addEventListener('click', ev => {
          const b = ev.target.closest('[data-i]'), up = ev.target.closest('[data-up]'), rm = ev.target.closest('[data-rm]');
          if (b) { c.close(); go1(+b.dataset.i); return; }
          if (up) { const i = +up.dataset.up; haptic('select'); upd(l => relist(l, z => { [z.items[i - 1], z.items[i]] = [z.items[i], z.items[i - 1]]; })); draft = null; paint(); draw(); return; }
          if (rm) { const i = +rm.dataset.rm; if (at(i).sets.length) { paint(); return; } haptic('select'); upd(l => relist(l, z => z.items.splice(i, 1))); draft = null; paint(); draw(); c.refresh?.(); return; }
          if (ev.target.closest('[data-add]')) { c.close(); addEx(); return; }
          if (ev.target.closest('[data-mute]')) { mut(s => { s.mute = !s.mute; }); paint(); }
        });
      },
    });
  }
  ctx.el.addEventListener('pointerdown', wake, { once: true });
  ctx.el.addEventListener('input', e => { if (e.target.matches('[data-in]')) { e.target.className = size(e.target.value); readInputs(); } });
  ctx.el.addEventListener('focusin', e => { if (e.target.matches('[data-in]')) setTimeout(() => e.target.select?.(), 30); });
  ctx.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-in]')) e.target.blur(); });
  pl = wirePlayers(ctx.el); draw(); tick = setInterval(loop, 250); keepAwake(true);
  const vis = () => { if (document.visibilityState !== 'visible' || over) return; if (L() && stale(L())) { over = gone = true; clearInterval(tick); pl?.stop(); sweepLive(); if ($$('.screen').pop()?.contains(ctx.el) || ctx.el.contains($$('.screen').pop())) nav.back(); return; } keepAwake(true); loop(); };
  document.addEventListener('visibilitychange', vis);
  return {
    show() { if (gone) return nav.back(); if (!over) { keepAwake(true); draw(); $$('.tv', ctx.el).forEach(tv => { if (!tv.dataset.stop) $('.tv-v.is-on', tv)?.play?.().catch(() => { }); }); } },
    hide() { keepAwake(false); $$('video', ctx.el).forEach(v => v.pause()); },
    destroy() { clearInterval(tick); keepAwake(false); document.removeEventListener('visibilitychange', vis); if (!over) { pl?.stop(); if (!liveOn(trainState())) mut(s => { s.live = null; }); } },
  };
});
function restSheet(e, now, onSet) {
  let v = now;
  openSheet({
    detents: ['auto'], render(c) {
      const draw = () => { c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Отдых между подходами</h3><p class="t-foot c-2">${esc(e.name)}. Запомним для этого упражнения</p></div><div class="sheet-body"><div class="tr-dz"><span>Отдых</span><button data-d="-15" aria-label="Меньше">${icon('minus')}</button><b>${v ? mmss(v) : 'нет'}</b><button data-d="15" aria-label="Больше">${icon('plus')}</button></div><button class="btn btn-y" data-ok>Готово</button></div>`; };
      draw(); c.el.addEventListener('click', ev => { const b = ev.target.closest('[data-d]'); if (b) { haptic('select'); v = Math.min(600, Math.max(0, v + +b.dataset.d)); mut(s => { s.rest = { ...s.rest, [e.id]: v }; }); onSet(v); draw(); } else if (ev.target.closest('[data-ok]')) c.close(); });
    },
  });
}
function noteSheet(e, done) {
  openSheet({
    detents: ['auto'], render(c) {
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Заметка</h3><p class="t-foot c-2">${esc(e.name)}. Появится каждый раз, когда дойдёте до него</p></div><div class="sheet-body"><label class="tr-inp"><span>Например: сиденье на 4, узкий хват</span><input data-n maxlength="80" value="${esc(trainState().notes?.[e.id] || '')}"></label><button class="btn btn-y" data-ok>Сохранить</button></div>`;
      const ok = () => { const v = $('[data-n]', c.el).value.trim(); mut(s => { s.notes = { ...s.notes, [e.id]: v }; if (!v) delete s.notes[e.id]; }); c.close(); done(); };
      $('[data-ok]', c.el).addEventListener('click', ok); $('[data-n]', c.el).addEventListener('keydown', ev => { if (ev.key === 'Enter') ok(); });
    },
  });
}
/** Короткий жёлтый салют из галочки: только на рекорд */
function burst(from) {
  for (let i = 0; i < 18; i++) { const s = document.createElement('i'), a = i / 18 * Math.PI * 2, r = 70 + (i % 3) * 26; s.className = 'wk-sp'; from.appendChild(s); s.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * r).toFixed(0)}px),calc(-50% + ${(Math.sin(a) * r).toFixed(0)}px)) scale(.2)`, opacity: 0 }], { duration: 900 + (i % 4) * 120, easing: 'cubic-bezier(.16,.8,.3,1)', fill: 'forwards' }).onfinish = () => s.remove(); }
}

/* ───────── история ───────── */
/** Копию из файла собираем заново по полям: чужое, испорченное и лишнее не проходит */
function tidy(d) {
  const str = (v, n = 40) => (typeof v === 'string' ? v.slice(0, n) : ''), int = (v, max) => Math.min(max, Math.max(0, Math.round(+v) || 0)), obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), key = k => /^[\w-]{1,40}$/.test(k);
  const own = {}; for (const [k, e] of Object.entries(obj(d.own))) if (key(k) && k.startsWith('own-') && str(e?.name)) { const kind = ['w', 'r', 't'].includes(e.kind) ? e.kind : 'w'; own[k] = ownEx(k, str(e.name, 50), kind); }
  const known = id => typeof id === 'string' && (exercise(id) || own[id]), pick = (o, f) => Object.fromEntries(Object.entries(obj(o)).filter(([k]) => key(k)).map(([k, v]) => [k, f(v)]).filter(([, v]) => v != null));
  const log = d.log.map(l => { const t = new Date(l?.t); if (!l || Number.isNaN(+t) || !Array.isArray(l.ex)) return null; const ex = l.ex.filter(x => Array.isArray(x) && known(x[0]) && Array.isArray(x[1])).map(([id, st]) => [id, st.filter(v => Array.isArray(v) && Number.isFinite(v[0]) && v[1] > 0).map(v => [Math.min(600, Math.max(0, v[0])), int(v[1], 7200)])]).filter(x => x[1].length); return ex.length ? { t: t.toISOString(), pid: str(l.pid), day: int(l.day, 30), name: str(l.name) || 'Тренировка', mins: int(l.mins, 600), sets: ex.reduce((a, x) => a + x[1].length, 0), vol: ex.reduce((a, [id, st]) => a + volume(exercise(id) || own[id], st), 0), ex } : null; }).filter(Boolean);
  const mine = (Array.isArray(d.mine) ? d.mine : []).map(p => { const days = (Array.isArray(p?.days) ? p.days : []).slice(0, 7).map((x, i) => ({ name: str(x?.name, 30) || `День ${i + 1}`, focus: str(x?.focus), items: (Array.isArray(x?.items) ? x.items : []).filter(y => Array.isArray(y) && known(y[0]) && typeof y[1] === 'string').map(y => [y[0], y[1].slice(0, 20)]) })).filter(x => x.items.length); return days.length && key(p.id) ? { id: p.id, name: str(p.name) || 'Моя программа', by: str(p.by), weeks: int(p.weeks, 26) || 4, perWeek: int(p.perWeek, 7) || 3, days } : null; }).filter(Boolean);
  return { log, mine, own, notes: pick(d.notes, v => str(v, 80) || null), rest: pick(d.rest, v => (Number.isFinite(v) ? int(v, 600) : null)), shown: pick(d.shown, v => (typeof v === 'string' ? str(v) : v ? 1 : null)), progs: pick(d.progs, v => (v && typeof v === 'object' ? { done: int(v.done, 2000), last: str(v.last), ...(Number.isInteger(v.next) ? { next: int(v.next, 6) } : {}) } : null)), cur: key(String(d.cur)) ? d.cur : null };
}
const ownEx = (id, name, kind) => ({ id, own: 1, g: 'own', name, also: '', gear: 'Своё упражнение', kind, place: 'zh', level: 1, rest: 90, primary: [], secondary: [], swap: [], dose: Array(3).fill(kind === 't' ? '3×30 сек' : '3×10') });
screen('trainlog', ctx => {
  const draw = () => {
    const log = trainState().log, W = 6048e5, mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
    const weeks = Array.from({ length: 8 }, (_, i) => { const a = mon.getTime() - (7 - i) * W; return log.filter(l => { const t = new Date(l.t).getTime(); return t >= a && t < a + W; }); }), mx = Math.max(1, ...weeks.map(w => w.length));
    let m = '';
    ctx.el.innerHTML = page({ title: 'История', sub: log.length ? `${log.length} ${plural(log.length, 'тренировка', 'тренировки', 'тренировок')}` : '', cls: 'tr', body: `${log.length ? `<section class="sec tr-first"><div class="wk-weeks" role="img" aria-label="Тренировок по неделям: ${weeks.map(w => w.length).join(', ')}">${weeks.map((w, i) => `<div><b>${w.length || ''}</b><i style="height:${Math.max(3, w.length / mx * 72)}px" class="${i === 7 ? 'is-now' : ''}"></i></div>`).join('')}</div><p class="t-foot c-3" style="margin-top:8px">Тренировки за восемь недель, справа текущая</p></section>
      ${log.map((l, i) => { const k = new Date(l.t).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }), h = k !== m ? `${m ? '</div></section>' : ''}<section class="sec"><div class="sec-h"><h2 class="t-head wk-mon">${esc(k.replace(' г.', ''))}</h2></div><div class="group">` : ''; m = k; return `${h}<button class="row" data-act="one" data-i="${i}"><span class="row-main"><span class="row-t">${esc(l.name || 'Тренировка')}</span><span class="row-s">${l.pid === 'free' ? '' : `${esc(program(l.pid)?.name || 'Своя программа')}<br>`}${esc(dayText(l.t))}, ${l.mins} мин</span></span>${l.vol ? `<span class="row-v c-2">${num(Math.round(l.vol))} кг</span>` : ''}${icon('right', 'row-ch')}</button>`; }).join('')}</div></section>` : `<section class="sec tr-first"><p class="t-call c-2">${T('Здесь появятся ваши тренировки: веса, подходы и рекорды. Начните любую программу.')}</p></section>`}
      <section class="sec"><div class="group">${log.length ? `<button class="row has-ic" data-act="backup"><span class="row-ic">${icon('download')}</span><span class="row-main"><span class="row-t">Сохранить копию</span><span class="row-s">Файл со всей историей и программами</span></span></button>` : ''}<label class="row has-ic"><span class="row-ic">${icon('refresh')}</span><span class="row-main"><span class="row-t">Вернуть из копии</span><span class="row-s">Например, на новом телефоне</span></span><input type="file" accept=".json,application/json" data-restore hidden></label></div></section>` });
  };
  draw();
  ctx.el.addEventListener('change', async ev => {
    const f = ev.target.matches('[data-restore]') && ev.target.files[0]; if (!f) return;
    try {
      const b = JSON.parse(await f.text()); if (b.app !== 'atletica-train' || !Array.isArray(b.data?.log)) throw 0;
      const d = tidy(b.data); let add = 0, progs = 0;
      mut(s => { const have = new Set(s.log.map(l => l.t)), fresh = d.log.filter(l => !have.has(l.t)); add = fresh.length; s.log = [...s.log, ...fresh].sort((a, b2) => b2.t.localeCompare(a.t)); const mine = new Set((s.mine || []).map(p => p.id)); { const np = d.mine.filter(p => !mine.has(p.id)); progs = np.length; s.mine = [...(s.mine || []), ...np]; } s.own = { ...d.own, ...s.own }; s.notes = { ...d.notes, ...s.notes }; s.rest = { ...d.rest, ...s.rest }; s.shown = { ...d.shown, ...s.shown }; s.progs = { ...s.progs }; for (const [k, v] of Object.entries(d.progs)) if (!(s.progs[k]?.done >= v.done)) s.progs[k] = v; s.cur ||= program(d.cur) ? d.cur : null; });
      draw(); toast(add || progs ? `Вернули ${[add && `${add} ${plural(add, 'тренировку', 'тренировки', 'тренировок')}`, progs && `${progs} ${plural(progs, 'программу', 'программы', 'программ')}`].filter(Boolean).join(' и ')}` : 'Всё уже на месте');
    } catch { toast('Это не файл с тренировками'); }
    ev.target.value = '';
  });
  ctx.acts({
    backup: async () => {
      const { live, demo, ...data } = trainState(), name = `atletica-trenirovki-${new Date().toISOString().slice(0, 10)}.json`, file = new File([JSON.stringify({ app: 'atletica-train', v: 1, data })], name, { type: 'application/json' });
      if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Мои тренировки' }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Копия сохранена в загрузки');
    },
    one: b => {
      const l = trainState().log[+b.dataset.i];
      openSheet({
        detents: ['auto'], render(c) {
          c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">${esc(l.name || 'Тренировка')}</h3><p class="t-foot c-2">${new Date(l.t).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}, ${l.mins} мин. Нажмите на упражнение, чтобы поправить</p></div><div class="sheet-body"><div class="group">${(l.ex || []).map(([id, s]) => { const e = exercise(id); return e ? exRow(e, setsText(e, s), icon('pencil', 'row-ch')) : ''; }).join('')}</div><button class="btn btn-quiet" data-del>Удалить тренировку</button></div>`;
          c.el.addEventListener('click', ev => {
            const x = ev.target.closest('[data-act="exercise"]'); if (x) { const id = x.dataset.id, e = exercise(id); c.close(); editSets(e, l.ex.find(y => y[0] === id)[1], v => { mut(s => { s.log = s.log.map(y => { if (y !== l) return y; const ex = y.ex.map(z => (z[0] === id ? [id, v] : z)).filter(z => z[1].length); return { ...y, ex, ...sumOf(ex) }; }).filter(y => y.ex.length); }); draw(); toast('Исправлено'); }); return; }
            if (ev.target.closest('[data-del]')) { const was = trainState().log; mut(s => { s.log = s.log.filter(y => y !== l); }); c.close(); draw(); toast('Удалено', { action: { label: 'Вернуть', fn: () => { mut(s => { s.log = was; }); draw(); } } }); }
          });
        },
      });
    },
  });
});

/* ───────── своя программа ───────── */
const saveMine = q => mut(s => { const p = structuredClone(q); s.mine = (s.mine || []).some(x => x.id === p.id) ? s.mine.map(x => (x.id === p.id ? p : x)) : [p, ...(s.mine || [])]; });
export function copyProgram(p) { const id = uid('my-'); saveMine({ id, name: `${p.name}, моя`.slice(0, 40), by: '', weeks: p.weeks, perWeek: p.perWeek, days: p.days.map(d => ({ name: d.name, focus: d.focus || '', items: d.items.map(x => [...x]) })) }); return id; }
export function addTo(e) {
  const mine = trainState().mine || [];
  const make = () => { const id = uid('my-'); saveMine({ id, name: 'Моя программа', by: '', weeks: 4, perWeek: 1, days: [{ name: 'День 1', focus: '', items: [[e.id, doseOf(e)]] }] }); nav.push('myprog', { id }); };
  if (!mine.length) return make();
  const opts = mine.flatMap(p => p.days.map((d, i) => ({ id: `${p.id}|${i}`, title: `${esc(p.name)}: ${esc(d.name)}`, label: `${esc(p.name)}: ${esc(d.name)}`, icon: 'plus' }))).slice(0, 10);
  actionSheet({ title: 'Куда добавить', items: [...opts, { id: 'new', title: 'Новая программа', label: 'Новая программа', icon: 'list' }] }).then(a => {
    if (!a) return; if (a === 'new') return make();
    const [pid, i] = a.split('|'), p = structuredClone(mine.find(x => x.id === pid)), d = p.days[+i];
    if (d.items.some(([id]) => id === e.id)) return toast('Это упражнение там уже есть');
    d.items.push([e.id, doseOf(e)]); saveMine(p); toast(`Добавлено: ${esc(d.name)}`, { action: { label: 'Открыть', fn: () => nav.push('myprog', { id: pid }) } });
  });
}
function choose(onPick) {
  let g = 'chest', q = ''; const own = () => Object.values(trainState().own || {});
  openSheet({
    detents: [1], className: 'tr-pick', render(c) {
      const list = () => { const l = q.length > 1 ? search(q).slice(0, 30) : g === 'own' ? own() : EXERCISES.filter(e => e.g === g); return `${l.length ? `<div class="group">${l.map(e => exRow(e, '', icon('plus', 'row-ch'))).join('')}</div>` : q ? '<p class="t-call c-2 tr-none">Такого в каталоге нет</p>' : ''}${q.length > 2 || g === 'own' ? `<button class="btn btn-quiet" data-own>${icon('plus')}Добавить своё${q ? `: ${esc(q)}` : ''}</button>` : ''}`; };
      const chips = () => [...GROUPS, { id: 'own', name: 'Своё' }].map(x => `<button class="chip ${x.id === g ? 'is-on' : ''}" data-g="${x.id}">${esc(x.name)}</button>`).join('');
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Добавить упражнение</h3></div><div class="sheet-body"><label class="tr-search">${icon('search')}<input type="search" autocomplete="off" placeholder="Упражнение, тренажёр, мышца" aria-label="Поиск"></label><div class="chips tr-chips" data-scroll data-chips>${chips()}</div><div data-l>${list()}</div></div>`;
      c.el.addEventListener('input', e => { q = e.target.value.trim(); $('[data-l]', c.el).innerHTML = list(); });
      c.el.addEventListener('click', e => { const x = e.target.closest('[data-g]'); if (x) { haptic('select'); g = x.dataset.g; q = ''; $('input', c.el).value = ''; $$('[data-g]', c.el).forEach(y => y.classList.toggle('is-on', y === x)); $('[data-l]', c.el).innerHTML = list(); return; } if (e.target.closest('[data-own]')) { const nm = q; c.close(); ownSheet(nm, onPick); return; } const b = e.target.closest('[data-act="exercise"]'); if (b) { onPick(exercise(b.dataset.id)); haptic('light'); c.close(); } });
    },
  });
}
/** Своё упражнение: тренажёр или движение, которых нет в каталоге */
function ownSheet(name, onPick) {
  let kind = 'w';
  openSheet({
    detents: ['auto'], render(c) {
      const chips = () => [['w', 'Вес и повторы'], ['r', 'Только повторы'], ['t', 'Время']].map(([k, l]) => `<button class="chip ${k === kind ? 'is-on' : ''}" data-kind="${k}">${l}</button>`).join('');
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Своё упражнение</h3></div><div class="sheet-body"><label class="tr-inp"><span>Название</span><input data-n maxlength="50" value="${esc(name)}"></label><div class="tr-q"><span>Что записывать</span><div data-c>${chips()}</div></div><button class="btn btn-y" data-ok>Добавить</button></div>`;
      c.el.addEventListener('click', ev => {
        const k = ev.target.closest('[data-kind]'); if (k) { haptic('select'); kind = k.dataset.kind; $('[data-c]', c.el).innerHTML = chips(); return; }
        if (!ev.target.closest('[data-ok]')) return; const n = $('[data-n]', c.el).value.trim(); if (!n) return toast('Как назовём?');
        const id = uid('own-'), e = ownEx(id, n[0].toUpperCase() + n.slice(1), kind);
        mut(s => { s.own = { ...s.own, [id]: e }; }); c.close(); onPick(e);
      });
    },
  });
}
function editDose(item, done) {
  const e = exercise(item[0]), q = plan(item[1]), sec = q.unit === 'sec', st = sec ? (q.lo >= 120 ? 60 : 5) : 1; let { sets, lo, hi } = q;
  const text = () => { const u = sec ? (lo >= 120 && lo % 60 === 0 && hi % 60 === 0 ? ' мин' : ' сек') : '', k = u === ' мин' ? 60 : 1; return `${sets > 1 || !sec ? `${sets}×` : ''}${lo / k}${hi > lo ? `–${hi / k}` : ''}${u}`; };
  openSheet({
    detents: ['auto'], onClose: () => done(text()), render(c) {
      const line = (k, l, v) => `<div class="tr-dz"><span>${l}</span><button data-k="${k}" data-d="-1" aria-label="Меньше">${icon('minus')}</button><b>${v}</b><button data-k="${k}" data-d="1" aria-label="Больше">${icon('plus')}</button></div>`;
      const draw = () => { c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">${esc(e.name)}</h3></div><div class="sheet-body">${line('sets', 'Подходы', sets)}${line('lo', sec ? 'Время' : 'Повторы от', sec ? secText(lo) : lo)}${sec ? '' : line('hi', 'Повторы до', hi)}<button class="btn btn-y" data-ok>Готово</button></div>`; };
      draw();
      c.el.addEventListener('click', ev => { if (ev.target.closest('[data-ok]')) return c.close(); const b = ev.target.closest('[data-k]'); if (!b) return; haptic('select'); const dv = +b.dataset.d; if (b.dataset.k === 'sets') sets = Math.min(10, Math.max(1, sets + dv)); else if (b.dataset.k === 'lo') { lo = Math.min(sec ? 3600 : 50, Math.max(st, lo + dv * st)); hi = sec ? lo : Math.max(lo, hi); } else hi = Math.min(60, Math.max(lo, hi + dv)); draw(); });
    },
  });
}
screen('myprog', ctx => {
  let p = structuredClone((trainState().mine || []).find(x => x.id === ctx.params.id) || { id: uid('my-'), name: 'Моя программа', by: '', weeks: 4, perWeek: 3, days: [{ name: 'День 1', focus: '', items: [] }] });
  let dropped = false; const saved = () => (trainState().mine || []).some(x => x.id === p.id), keep = () => { if (saved() || p.days.some(d => d.items.length)) saveMine(p); };
  const num1 = (k, l, v) => `<div class="tr-dz"><span>${l}</span><button data-act="num" data-k="${k}" data-d="-1" aria-label="Меньше">${icon('minus')}</button><b>${v}</b><button data-act="num" data-k="${k}" data-d="1" aria-label="Больше">${icon('plus')}</button></div>`;
  const draw = () => {
    const body = `<section class="sec tr-first"><label class="tr-inp"><span>Название</span><input data-name maxlength="40" value="${esc(p.name)}"></label>${num1('weeks', 'Недель', p.weeks)}${num1('perWeek', 'Тренировок в неделю', p.perWeek)}</section>
      ${p.days.map((d, i) => `<section class="sec"><div class="sec-h"><input class="tr-dn-i t-head" data-day="${i}" maxlength="30" value="${esc(d.name)}" aria-label="Название дня">${p.days.length > 1 ? `<button class="more" data-act="delday" data-i="${i}">Убрать день</button>` : ''}</div>
        <div class="group">${d.items.map(([id, pl], j) => { const e = exercise(id); return e ? `<div class="row tx-row tr-edit">${thumb(e)}<button class="row-main" data-act="dose" data-i="${i}" data-j="${j}"><span class="row-t">${esc(e.name)}</span><span class="row-s">${esc(planText(pl))}</span></button><button class="tr-ib" data-act="up" data-i="${i}" data-j="${j}" aria-label="Выше" ${j ? '' : 'disabled'}>${icon('up')}</button><button class="tr-ib" data-act="del" data-i="${i}" data-j="${j}" aria-label="Убрать">${icon('x')}</button></div>` : ''; }).join('')}
        <button class="row has-ic" data-act="add" data-i="${i}"><span class="row-ic">${icon('plus')}</span><span class="row-main"><span class="row-t">Добавить упражнение</span></span></button></div></section>`).join('')}
      <section class="sec">${p.days.length < 7 ? `<button class="btn btn-line" data-act="addday">Добавить день</button>` : ''}<button class="btn btn-quiet" data-act="send">${icon('share')}Передать программу</button>${ctx.params.id ? `<button class="btn btn-quiet tr-red" data-act="drop">Удалить программу</button>` : ''}</section>`;
    const dyn = $('.tr-dyn', ctx.el); if (dyn) dyn.innerHTML = body; else ctx.el.innerHTML = page({ title: 'Своя программа', cls: 'tr', body: `<div class="tr-dyn">${body}</div>`, foot: `<button class="btn btn-y" data-act="ok">Готово</button>` });
  };
  draw();
  ctx.el.addEventListener('input', e => { if (e.target.matches('[data-name]')) p.name = e.target.value.trim() || 'Моя программа'; else if (e.target.matches('[data-day]')) p.days[+e.target.dataset.day].name = e.target.value.trim() || `День ${+e.target.dataset.day + 1}`; else return; keep(); });
  const ch = fn => b => { haptic('select'); fn(+b.dataset.i, +b.dataset.j, b); keep(); draw(); };
  ctx.acts({
    num: ch((_, __, b) => { const k = b.dataset.k; p[k] = Math.min(k === 'weeks' ? 26 : 7, Math.max(1, p[k] + +b.dataset.d)); }),
    up: ch((i, j) => { const a = p.days[i].items; if (j) [a[j - 1], a[j]] = [a[j], a[j - 1]]; }), del: ch((i, j) => { p.days[i].items.splice(j, 1); }),
    addday: ch(() => { p.days.push({ name: `День ${p.days.length + 1}`, focus: '', items: [] }); }), delday: ch(i => { p.days.splice(i, 1); }),
    add: b => choose(e => { const it = p.days[+b.dataset.i].items; if (it.some(([id]) => id === e.id)) return toast('Это упражнение в этом дне уже есть'); it.push([e.id, doseOf(e)]); keep(); draw(); }),
    dose: b => { const it = p.days[+b.dataset.i].items[+b.dataset.j]; editDose(it, t => { it[1] = t; keep(); draw(); }); },
    send: () => (p.days.some(d => d.items.some(([id]) => !exercise(id)?.own)) ? sendSheet(p, by => { p.by = by; keep(); }) : toast('Сначала добавьте упражнения')),
    drop: () => actionSheet({ title: 'Удалить программу?', note: 'История тренировок останется.', items: [{ id: 'y', title: 'Удалить', label: 'Удалить', icon: 'trash', danger: true }] }).then(a => { if (a) { mut(s => { const l = fixLive(s.live); if (l?.pid === p.id) closeLive(s, l); s.mine = (s.mine || []).filter(x => x.id !== p.id); if (s.cur === p.id) s.cur = null; }); dropped = true; nav.back(); } }),
    ok: () => {
      const empty = p.days.filter(d => !d.items.length).length; if (empty === p.days.length) return toast('Добавьте хотя бы одно упражнение');
      if (empty) p.days = p.days.filter(d => d.items.length); keep(); mut(s => { s.cur = p.id; s.progs = { ...s.progs, [p.id]: s.progs[p.id] || { done: 0, last: new Date().toISOString() } }; }); haptic('success'); nav.back();
    },
  });
  return { destroy() { if (dropped || !saved()) return; const days = p.days.filter(d => d.items.length); if (days.length === p.days.length) return; mut(s => { s.mine = days.length ? s.mine.map(x => (x.id === p.id ? { ...x, days } : x)) : s.mine.filter(x => x.id !== p.id); if (!days.length && s.cur === p.id) s.cur = null; }); } };
});
function sendSheet(p, setBy) {
  const clean = { ...p, days: p.days.filter(d => d.items.length) };
  openSheet({
    detents: ['auto'], render(c) {
      const link = () => `${LINK()}?go=tp:${packProgram({ ...clean, by: p.by })}`;
      const code = () => { try { return qr(link()); } catch { return ''; } };
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Передать программу</h3><p class="t-foot c-2">${T('Человек откроет ссылку, и программа появится у него в приложении. Дальше он ведёт её сам.')}${p.days.some(d => d.items.some(([id]) => exercise(id)?.own)) ? ' Свои упражнения в ссылку не войдут.' : ''}</p></div><div class="sheet-body"><label class="tr-inp"><span>Кто составил</span><input data-by maxlength="40" placeholder="Имя тренера" value="${esc(p.by || '')}"></label><div class="tr-qr" data-qr>${code()}</div><button class="btn btn-y" data-send>${icon('share')}Отправить ссылку</button></div>`;
      let t = 0;
      c.el.addEventListener('input', e => { if (!e.target.matches('[data-by]')) return; p.by = e.target.value.trim(); setBy(p.by); clearTimeout(t); t = setTimeout(() => { $('[data-qr]', c.el).innerHTML = code(); }, 400); });
      c.el.addEventListener('click', async e => { if (!e.target.closest('[data-send]')) return; const r = await share({ title: p.name, text: `Программа «${p.name}»${p.by ? `, составил ${p.by}` : ''}`, url: link() }); if (r === 'copied') toast('Ссылка скопирована'); });
    },
  });
}

/* ───────── программа от тренера ───────── */
const same = (a, b) => a.name === b.name && JSON.stringify(a.days) === JSON.stringify(b.days);
screen('tp', ctx => {
  const p = unpackProgram(ctx.params.code);
  if (!p) { ctx.el.innerHTML = page({ title: 'Программа', cls: 'tr', body: `<section class="sec tr-first"><p class="t-call">${T('Ссылка повреждена или неполная. Попросите тренера отправить её ещё раз.')}</p></section>` }); return; }
  ctx.el.innerHTML = page({ title: p.name, sub: p.by ? `Составил тренер: ${p.by}` : 'Программа по ссылке', cls: 'tr', body: `<section class="sec tr-first"><p class="tr-pm">${p.weeks} ${plural(p.weeks, 'неделя', 'недели', 'недель')} · ${p.perWeek} ${plural(p.perWeek, 'раз', 'раза', 'раз')} в неделю · около ${minsOf(p.days[0])} мин</p></section>${p.days.map(d => `<section class="sec"><div class="sec-h"><h2 class="t-head">${esc(d.name)}</h2></div><div class="group">${d.items.map(([id, pl]) => exRow(exercise(id), planText(pl), ' ')).join('')}</div></section>`).join('')}`, foot: `<button class="btn btn-y" data-act="take">Добавить себе</button>` });
  ctx.acts({
    exercise: b => nav.push('exercise', { id: b.dataset.id }),
    take: () => { const have = (trainState().mine || []).find(x => same(x, p)); const id = have?.id || uid('my-'); if (!have) saveMine({ id, ...p }); mut(s => { s.progs = { ...s.progs, [id]: s.progs[id] || { done: 0, last: new Date().toISOString() } }; s.cur = id; }); haptic('success'); toast('Программа у вас'); nav.replace('program', { id }); },
  });
});
function askCode() {
  openSheet({
    detents: ['auto'], render(c) {
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Программа от тренера</h3><p class="t-foot c-2">${T('Тренер собирает программу в своём приложении и отправляет ссылку. Откройте её или вставьте сюда.')}</p></div><div class="sheet-body"><label class="tr-inp"><span>Ссылка</span><input data-code autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Вставьте ссылку"></label><button class="btn btn-y" data-open>Открыть</button><button class="btn btn-quiet" data-tr>Выбрать тренера</button></div>`;
      c.el.addEventListener('click', e => { if (e.target.closest('[data-tr]')) { c.close(); go('trainers'); return; } if (!e.target.closest('[data-open]')) return; const code = $('[data-code]', c.el).value; if (!unpackProgram(code)) return toast('Не получилось прочитать. Скопируйте ссылку целиком'); c.close(); nav.push('tp', { code }); });
    },
  });
}

/* ───────── показать тренеру ───────── */
export function showCoach(e, done) {
  openSheet({
    detents: ['auto'], render(c) {
      const draw = pts => { const was = trainState().shown?.[e.id]; c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Покажите тренеру</h3><p class="t-foot c-2">${T('Подойдите к тренеру в зале и сделайте один лёгкий подход при нём.')}</p></div><div class="sheet-body"><div class="tr-card">${thumb(e, 'is-l')}<b>${esc(e.name)}</b></div>${pts.length ? `<p class="tr-chk-h">Пусть посмотрит</p><ul class="tr-chk">${pts.map(x => `<li>${icon('check')}<span>${T(x)}</span></li>`).join('')}</ul>` : ''}<button class="btn btn-y" data-shown>${was ? 'Показал ещё раз' : 'Тренер посмотрел'}</button><button class="btn btn-quiet" data-tr>Нужен свой тренер</button>${was ? `<p class="t-foot c-3 tr-was">Смотрел ${esc(dayText(was))}</p>` : ''}</div>`; };
      draw([]); import('../data/extext.js').then(({ TEXT }) => { draw((TEXT[e.id]?.e || []).slice(0, 3).map(x => x[1])); c.refresh?.(); }).catch(() => { });
      c.el.addEventListener('click', ev => {
        if (ev.target.closest('[data-shown]')) { mut(s => { s.shown = { ...s.shown, [e.id]: new Date().toISOString() }; }); haptic('success'); c.close(); toast('Отметили. Теперь можно прибавлять', { icon: icon('check') }); done?.(); }
        else if (ev.target.closest('[data-tr]')) { c.close(); go('trainers'); }
      });
    },
  });
}

route('trainlog', () => nav.push('trainlog'));
route('tp', code => { if (!openFor('train')) return; code ? nav.push('tp', { code }) : askCode(); });
