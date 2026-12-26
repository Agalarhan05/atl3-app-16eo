// «Тренировки»: вкладка дока из четырёх разделов — «План» (что делаю сейчас), «Упражнения» и «Программы» (выбираю), «Прогресс» (что было;
// сюда переехала бывшая вкладка «Форма», её блоки рисует form.js). Режим тренировки, журнал и свои программы — workout.js.
// Экраны: train — раздел (корень вкладки или поверх, тогда с «назад»); muscle {id} — группа; exercise {id} — упражнение; program {id} — программа.
// Переходы: route('train'[, 'plan'|'exercises'|'programs'|'progress']), route('form') → «Прогресс», route('exercise', id), route('program', id).
// Журнал лежит на телефоне в ключе atletica3.train.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, plural } from '../core/dom.js';
import { page, icon, segmented, photo } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { side, visits, store, trainersFor, myClub, membership, hasClasses } from '../data/model.js';
import { has } from '../data/features.js';
import { route, go } from './routes.js';
import { craft } from './book.js';
import { GROUPS, GOALS, EXERCISES, LEVELS, MUSCLE_NAMES, exercise, group, exercisesOf, program, programsFor, trainState, trainSave, totalOf, plan, historyOf, bestOf, minsOf, stepOf, volume, liveOn, passed } from '../data/exercises.js';
import { T, exWord, level, norm, thumb, exRow, player, wirePlayers, setsText, setText, planText, dayText, canSave, savedShare, saveAll, exs } from './train-ui.js';
import { showCoach, addTo, copyProgram, startWorkout, sweepLive } from './workout.js';
import { pan } from '../core/gesture.js';
import { weekCard, wireWeekCard, mountProgress, progressActs } from './form.js';

const curProgram = s => { const pid = liveOn(s)?.pid || s.cur || Object.keys(s.progs).sort((a, b) => (s.progs[b].last || '').localeCompare(s.progs[a].last || ''))[0]; return pid && program(pid); };
export const nextDay = p => { const s = trainState().progs[p.id]; return Math.min(p.days.length - 1, s?.next ?? (s?.done || 0) % p.days.length) || 0; };
/** Сколько длится тренировка: одно число везде, по самому длинному дню, с округлением до пяти минут */
const mins5 = p => Math.round(Math.max(...p.days.map(minsOf)) / 5) * 5 || 5;
const times = n => `${n} ${plural(n, 'раз', 'раза', 'раз')} в неделю`;

/* показ: у профиля с историей посещений журнал не пустой, как и остальные данные профиля */
(function seed() {
  try {
    if (localStorage.getItem('atletica3.train') != null || (visits() || []).length < 6) return;
    const p = program(side() === 'women' ? 'two' : 'ppl'), KG = { bench: 60, 'db-ohp': 16, lateral: 8, 'rope-pushdown': 22, 'overhead-ext': 12, 'db-row': 24, 'face-pull': 20, 'barbell-curl': 27.5, hammer: 14, squat: 75, rdl: 60, calf: 60, 'db-bench': 12, 'rear-fly-machine': 20, 'db-press': 20, 'leg-press': 110, 'lat-pull': 50, 'chest-press': 30, 'lateral-machine': 15, 'leg-curl': 25, 'seated-row': 35, pushdown: 20, goblet: 14, 'row-machine': 40, 'pec-deck': 25, curl: 8, 'lat-close': 25, abduct: 35, 'db-rdl': 10, 'leg-curl-seated': 25, 'press-machine': 15, adduct: 35 };
    // дни тренировок берём из посещений клуба: история и входы сходятся
    const picks = []; for (const v of visits()) { const d = +new Date(v.t); if (picks.length < 5 && (!picks.length || picks[picks.length - 1].d - d > 40 * 36e5)) picks.push({ d, end: new Date(d + ((v.min || 60) - 5) * 6e4).toISOString(), min: v.min || 60 }); }
    const n = picks.length;
    const log = picks.map((a, i) => {
      const day = (n - 1 - i) % p.days.length, late = i < 3;
      const ex = p.days[day].items.map(([id, pl]) => { const q = plan(pl), e = exercise(id), kg = KG[id] ? KG[id] * (side() === 'women' ? .45 : 1) : 0, st = stepOf(e), k = kg ? Math.round(kg / st) * st + (late ? st : 0) : 0; return [id, Array.from({ length: q.sets }, (_, j) => [e.kind === 'w' ? k : 0, late || q.unit === 'sec' ? Math.max(q.lo, q.hi - (j === q.sets - 1 && i % 2 ? 1 : 0)) : q.lo])]; });
      return { t: a.end, pid: p.id, day, name: p.days[day].name, mins: Math.max(35, a.min - 12), sets: ex.reduce((x, [, s]) => x + s.length, 0), vol: ex.reduce((x, [id, s]) => x + volume(exercise(id), s), 0), ex };
    });
    trainSave({ progs: { [p.id]: { done: n, last: log[0].t } }, cur: p.id, log, live: null, mine: [], shown: {}, demo: true });
  } catch { }
})();

/* ───────── раздел ───────── */
const F = { q: '', where: 'all', soft: false, place: 'z' };     // фильтры живут, пока открыт раздел
const passes = e => (F.where === 'all' || (F.where === 'free' ? /без оборуд|коврик|^стена|опора/i.test(e.gear) : F.where === 'h' ? e.place.includes('h') && !/скамь|фитбол|мяч|гир|блок|тренаж|штанг|турник|брус|канат|мешок/i.test(e.gear) : e.place.includes(F.where))) && (!F.soft || e.level === 1);
const mondayOf = () => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.getTime(); };

function liveCard(s) {
  const l = liveOn(s); if (!l) return '';
  const total = l.items.reduce((a, x) => a + plan(x.pl).sets, 0), done = l.items.reduce((a, x) => a + x.sets.length, 0);
  return `<section class="sec tr-first"><button class="tr-live tap" data-act="resume"><span class="tr-live-t"><span>Тренировка не закончена</span><b>${esc(l.name)}</b><em>${done} из ${total} подходов</em></span><i>${icon('play-fill')}</i></button></section>`;
}
function todayCard(s) {
  if (liveOn(s)) return liveCard(s);
  const p = curProgram(s);
  if (!p) return `<section class="sec tr-first"><div class="tr-day"><span class="tr-day-k">С чего начать</span><b class="tr-day-n">Подберём программу</b><p>${T('Приложение само ведёт по подходам и помнит веса.')}</p><button class="btn btn-y" data-act="quiz">Подобрать за четыре вопроса</button><button class="btn btn-quiet" data-act="free">Начать без программы</button></div></section>`;
  const total = totalOf(p), done = passed(p), i = nextDay(p), d = p.days[i], es = exs(d.items);
  return `<section class="sec tr-first"><div class="tr-day"><span class="tr-day-k">${done >= total ? 'Программа пройдена, можно ещё круг' : `Следующая тренировка, ${done + 1} из ${total}`}</span><b class="tr-day-n">${esc(d.name)}${d.focus ? `<i>${esc(d.focus)}</i>` : ''}</b>
    <span class="tr-day-x">${es.slice(0, 6).map(e => thumb(e, 'is-m')).join('')}</span>
    <span class="tr-day-m">${esc(p.name)} · ${exWord(es.length)} · около&nbsp;${mins5(p)}&nbsp;мин</span>
    <button class="btn btn-y" data-act="start" data-id="${p.id}.${i}">${icon('play-fill')}Начать</button>
    <span class="tr-day-l"><button data-act="program" data-id="${p.id}">Вся программа</button><button data-act="free">Без программы</button></span></div></section>`;
}
/** Подходы по группам мышц с понедельника: строка в «Плане» раскрывает этот блок */
function weekLoad(s) {
  const from = mondayOf(), w = s.log.filter(l => new Date(l.t).getTime() >= from), sets = w.reduce((a, l) => a + (l.sets || 0), 0);
  const load = GROUPS.filter(g => !g.cardio && !g.soft).map(g => ({ g, n: w.reduce((a, l) => a + (l.ex || []).reduce((b, [id, st]) => { const e = exercise(id); return b + (e && (e.g === g.id || e.primary.some(m => g.muscles.includes(m))) ? st.length : 0); }, 0), 0) }));
  return { n: w.length, sets, html: `<div class="tr-load">${load.map(({ g, n }) => `<button class="${n ? 'is-on' : ''}" data-act="muscle" data-id="${g.id}"><span>${esc(g.name)}</span><i><b style="transform:scaleX(${Math.min(1, n / 12).toFixed(2)})"></b></i><em>${n || '–'}</em></button>`).join('')}</div>
    <p class="t-foot c-3">${T('Один подход может нагружать две группы. Для роста мышце обычно хватает 10–12 в неделю.')}</p>` };
}
let foldOpen = false;
/** Было: последняя тренировка и нагрузка недели — две строки, вторая раскрывается */
function recentBlock(s) {
  if (!s.log.length) return '';
  const l = s.log[0], wl = weekLoad(s);
  return `<section class="sec"><div class="group tr-recent">
      <button class="row has-ic" data-act="history"><span class="row-ic">${icon('clock')}</span><span class="row-main"><span class="row-t">${esc(`Последняя: ${l.name || 'тренировка'}`)}</span><span class="row-s">${esc(`${dayText(l.t)}, ${l.mins} мин${l.sets ? `, ${l.sets} ${plural(l.sets, 'подход', 'подхода', 'подходов')}` : ''}`)}</span></span>${icon('right', 'row-ch')}</button>
      <button class="row has-ic tr-fold ${foldOpen ? 'is-open' : ''}" data-act="fold" aria-expanded="${foldOpen}"><span class="row-ic">${icon('form')}</span><span class="row-main"><span class="row-t">Нагрузка по мышцам</span><span class="row-s">${wl.n ? esc(`${wl.sets} ${plural(wl.sets, 'подход', 'подхода', 'подходов')} с понедельника`) : 'На этой неделе пока пусто'}</span></span>${icon('right', 'row-ch')}</button>
      <div class="tr-fold-b" ${foldOpen ? '' : 'hidden'}>${wl.html}</div></div></section>`;
}
/** Рекорды: упражнения с весом, которые человек делает чаще всего, и лучший подход в каждом */
function recordsBlock(s) {
  const cnt = new Map(); for (const l of s.log) for (const [id] of l.ex || []) cnt.set(id, (cnt.get(id) || 0) + 1);
  const top = [...cnt].map(([id, n]) => ({ e: exercise(id) || s.own?.[id], n })).filter(x => x.e && x.e.kind === 'w').sort((a, b) => b.n - a.n).slice(0, 5)
    .map(x => ({ ...x, b: bestOf(historyOf(x.e.id)) })).filter(x => x.b && x.b.kg > 0);
  if (!top.length) return '';
  return `<section class="sec"><div class="sec-h"><h2 class="t-head fm-h">Рекорды</h2></div><div class="group">${top.map(({ e, b }) => exRow(e, `${dayText(b.t)}`, `<span class="row-v tr-rec">${esc(setText(e, [b.kg, b.n]))}</span>`)).join('')}</div></section>`;
}
/* Поиск: сначала имя, потом группа, потом мышцы и вторые названия; прощает опечатку и разговорные слова */
const SAY = { бицуха: 'бицепс', банки: 'бицепс', трицуха: 'трицепс', попа: 'ягодиц', жопа: 'ягодиц', кубики: 'пресс', бабочка: 'бабочк', bench: 'жим штанги лежа', squat: 'приседания', deadlift: 'становая', curl: 'бицепс', plank: 'планка', pullup: 'подтягивания', lunge: 'выпады', row: 'тяга', бег: 'дорожка', дельты: 'плечи', крылья: 'широчайшие', икры: 'икр' };
const words = t => norm(t).split(' ').filter(Boolean);
const idx = e => ({ name: words(e.name), group: words(group(e.g)?.name || ''), rest: words(`${e.also || ''} ${e.gear} ${e.primary.map(m => MUSCLE_NAMES[m]).join(' ')}`) });
const IDX = new Map(EXERCISES.map(e => [e.id, idx(e)]));
function near(a, b, max) {        // расстояние правки не больше max, с выходом по строке
  if (Math.abs(a.length - b.length) > max) return false; let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (Math.min(...c) > max) return false; p = c; }
  return p[b.length] <= max;
}
const stem = w => (w.length > 6 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);
const hit = (list, w, soft) => list.some(x => x.startsWith(stem(w)) || (soft && w.length > 3 && near(w, x.slice(0, Math.max(w.length, 4)), w.length > 7 ? 2 : 1)));
export function search(q, ok = () => true) {
  const said = norm(q); if (said.length < 2) return [];
  const ws = words(said.split(' ').map(w => SAY[w] || w).join(' ')), own = Object.values(trainState().own || {}), all = [...own, ...EXERCISES].filter(ok);
  const run = soft => all.map((e, n) => {
    const x = IDX.get(e.id) || idx(e); let k = 0;
    for (const w of ws) { const a = hit(x.name.slice(0, 1), w, soft) ? 9 : hit(x.name, w, soft) ? 7 : hit(x.group, w, soft) ? 6 : hit(x.rest, w, soft) ? 2 : 0; if (!a) return null; k += a; }
    return { e, k: k - n / 1000 };
  }).filter(Boolean).sort((a, b) => b.k - a.k).map(x => x.e);
  const exact = run(false); return exact.length ? exact : run(true);
}
function found() {
  if (norm(F.q).length < 2) return '';
  const all = search(F.q, passes), list = all.slice(0, F.all ? 99 : 12);
  return list.length ? `<div class="group">${list.map(e => exRow(e)).join('')}</div>${all.length > list.length ? `<button class="btn btn-quiet" data-act="allfound">Показать все ${all.length}</button>` : ''}` : `<p class="t-call c-2 tr-none">${T('Ничего не нашлось. Попробуйте название тренажёра или мышцы: «жим», «гантели», «спина».')}</p>`;
}
const chip = (act, id, on, label) => `<button class="chip ${on ? 'is-on' : ''}" data-act="${act}" data-id="${id}" aria-pressed="${on}">${label}</button>`;
const filters = () => `<div class="chips tr-chips" data-scroll>${[['all', 'Все'], ['z', 'В зале'], ['h', 'Дома'], ['free', 'Без инвентаря']].map(([id, l]) => chip('where', id, F.where === id, l)).join('')}${chip('soft', '', F.soft, 'Новичку')}</div>`;
function tiles() {
  const gs = side() === 'women' ? [...GROUPS].sort((a, b) => ['glutes', 'legs'].includes(b.id) - ['glutes', 'legs'].includes(a.id)) : GROUPS;
  return `<div class="tr-grid">${gs.map(g => { const l = exercisesOf(g.id).filter(passes); if (!l.length) return ''; const c = l.find(e => e.id === g.cover) || l[0]; return `<button class="tx-tile tap" data-act="muscle" data-id="${g.id}">${thumb(c, 'is-tile')}<span class="tx-tile-t"><b>${esc(g.name)}</b><span>${exWord(l.length)}</span></span></button>`; }).join('')}</div>`;
}
const coverEx = p => { const l = exs(p.days.flatMap(d => d.items)).filter(e => e.g !== 'cardio' && (p.goal === 'flex' || e.g !== 'stretch')); return l[1] || l[0] || exs(p.days.flatMap(d => d.items))[0] || EXERCISES[0]; };
function progRow(p, s) {
  const st = s.progs[p.id], tot = totalOf(p), done = passed(p);
  return `<button class="tx-pr tap" data-act="program" data-id="${p.id}">${thumb(coverEx(p), 'is-pr')}<span class="tx-pr-t"><b>${esc(p.name)}</b><span>${T(p.sub || (p.by ? `От тренера: ${p.by}` : `${p.days.length} ${plural(p.days.length, 'день', 'дня', 'дней')}`))}</span><em>${times(p.perWeek)}, ${mins5(p)} мин</em>${st ? `<i class="tr-bar"><i style="transform:scaleX(${Math.max(.03, done / tot).toFixed(3)})"></i></i>` : ''}</span></button>`;
}
/* Разделы. Первый отвечает на «что я делаю сейчас»; выбранный помнится, пока приложение открыто. */
const TABS = [['plan', 'План'], ['exercises', 'Упражнения'], ['programs', 'Программы'], ['progress', 'Прогресс']];
let TAB = 'plan', inst = null;
const SAVE_MB = 12;
/** «С тренером»: лица тренеров своего клуба — вход к ним прямо из плана (цен тренеров нет: требование клуба).
 *  На женской стороне, где есть групповые, ниже тихая строка к расписанию. */
function coachBlock() {
  if (!has('booking')) return '';
  let ts = []; try { const m = membership(); ts = trainersFor(m ? m.clubId : myClub().id, side()).filter(t => t.photo).slice(0, 4); } catch { }
  const cls = (() => { try { return side() === 'women' && hasClasses('women'); } catch { return false; } })();
  if (!ts.length && !cls) return '';
  return `<section class="sec tr-coach">${ts.length ? `<div class="sec-h"><h2 class="t-head">С тренером</h2><button class="more" data-act="trainers">Все тренеры</button></div>
    <p class="t-call c-2 tr-coach-s">${T('Поставит технику и соберёт программу под вас')}</p>
    <div class="faces" data-scroll>${ts.map(t => `<button class="face tap" data-act="trainer" data-id="${t.id}"><span class="face-ph">${photo(t.photo, t.name)}</span><b>${esc(t.name)}</b><span>${T(craft(t))}</span><span class="face-x">${esc((t.experience || '').replace(/^Стаж\s*/i, 'стаж '))}</span></button>`).join('')}</div>` : ''}
    ${cls ? `<div class="group tr-coach-g"><button class="row has-ic" data-act="book"><span class="row-ic">${icon('calendar')}</span><span class="row-main"><span class="row-t">Групповые занятия</span><span class="row-s">Расписание и запись</span></span>${icon('right', 'row-ch')}</button></div>` : ''}</section>`;
}
const planPane = s => `${todayCard(s)}${coachBlock()}${weekCard()}${recentBlock(s)}`;
const exPane = () => `<section class="sec tr-first tr-find"><label class="tr-search">${icon('search')}<input type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Упражнение, тренажёр, мышца" value="${esc(F.q)}" data-q aria-label="Поиск упражнения"></label>
        <div data-chips>${filters()}</div><div class="tr-found" data-found>${found()}</div><div class="tr-tiles" data-tiles>${tiles()}</div></section>
      <section class="sec">${canSave() ? `<div class="group" data-save><button class="row has-ic" data-act="save"><span class="row-ic">${icon('download')}</span><span class="row-main"><span class="row-t">Показ без интернета</span><span class="row-s" data-save-s>${T(`Скачать все ролики, около ${SAVE_MB} МБ`)}</span></span></button></div>` : ''}
        <p class="t-foot c-3 tr-note">${T('Техника описана для здорового человека. При травме, боли или беременности сначала спросите врача, потом тренера.')}</p></section>`;
function progPane(s) {
  const mine = s.mine || [];
  return `<section class="sec tr-first"><button class="tr-pick tap" data-act="quiz"><span class="tr-pick-t"><b>Подобрать программу</b><span>Четыре вопроса: где, зачем, опыт и сколько дней</span></span><i>${icon('right')}</i></button></section>
      <section class="sec tr-sec2"><div data-seg></div><div class="tr-progs" data-progs>${programsFor(side()).filter(p => p.place === F.place).map(p => progRow(p, s)).join('')}</div></section>
      <section class="sec"><div class="sec-h"><h2 class="t-head">Свои программы</h2></div>${mine.length ? `<div class="tr-progs">${mine.map(p => progRow(p, s)).join('')}</div>` : ''}
        <div class="group ${mine.length ? 'tr-gap' : ''}"><button class="row has-ic" data-act="newprog"><span class="row-ic">${icon('plus')}</span><span class="row-main"><span class="row-t">Собрать свою</span><span class="row-s">Любые упражнения, дни и подходы</span></span>${icon('right', 'row-ch')}</button>
        <button class="row has-ic" data-act="import"><span class="row-ic">${icon('headset')}</span><span class="row-main"><span class="row-t">Программа от тренера</span><span class="row-s">По ссылке или коду, который прислал тренер</span></span>${icon('right', 'row-ch')}</button>
        ${has('booking') ? `<button class="row has-ic" data-act="trainers"><span class="row-ic">${icon('user-plus')}</span><span class="row-main"><span class="row-t">Выбрать тренера</span><span class="row-s">Соберёт программу под вас и пришлёт сюда</span></span>${icon('right', 'row-ch')}</button>` : ''}</div></section>`;
}
function renderTrain(ctx, dir = 0) {
  sweepLive();
  const s = trainState();
  if (!$('.tr-dyn', ctx.el)) {
    ctx.el.innerHTML = `<header class="tr-hd"><div class="tr-hd-r">${ctx.root ? '' : `<button class="ibtn" data-nav="back" aria-label="Назад">${icon('left')}</button>`}<h1 class="tr-hd-t">Тренировки</h1><span class="bar-sp"></span><button class="ibtn" data-act="history" aria-label="История тренировок">${icon('clock')}</button></div>
      <nav class="tr-tabs" role="tablist" data-scroll><i class="tr-tabs-th"></i>${TABS.map(([id, l]) => `<button role="tab" data-act="tab" data-id="${id}">${l}</button>`).join('')}</nav></header>
      <div class="scroll tr"><div class="tr-dyn"></div></div>`;
  }
  const dyn = $('.tr-dyn', ctx.el);
  dyn.dataset.pane = TAB;
  if (TAB === 'progress') { dyn.innerHTML = '<div data-progress></div>'; mountProgress($('[data-progress]', dyn), { extra: recordsBlock(s) }); }
  else dyn.innerHTML = TAB === 'exercises' ? exPane() : TAB === 'programs' ? progPane(s) : planPane(s);
  if (dir) { dyn.classList.remove('tr-in-l', 'tr-in-r'); void dyn.offsetWidth; dyn.classList.add(dir > 0 ? 'tr-in-r' : 'tr-in-l'); }
  if (TAB === 'plan') wireWeekCard(dyn);
  const seg = $('[data-seg]', ctx.el);
  if (seg) segmented(seg, [{ id: 'z', label: 'В зале' }, { id: 'h', label: 'Дома' }], F.place, v => { F.place = v; $('[data-progs]', ctx.el).innerHTML = programsFor(side()).filter(p => p.place === v).map(p => progRow(p, trainState())).join(''); });
  if (TAB === 'exercises' && canSave()) savedShare().then(k => { const el = $('[data-save-s]', ctx.el); if (el && k > 0) el.textContent = k >= 1 ? 'Скачано, работает без сети' : `Скачано ${Math.round(k * 100)} %. Нажмите, чтобы докачать`; });
  markTabs(ctx);
}
function markTabs(ctx) {
  const nav_ = $('.tr-tabs', ctx.el), th = $('.tr-tabs-th', ctx.el); if (!nav_) return;
  $$('[data-act="tab"]', nav_).forEach(b => { const on = b.dataset.id === TAB; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); if (on) { const put = () => { th.style.width = b.offsetWidth + 'px'; th.style.transform = `translate3d(${b.offsetLeft}px,0,0)`; if (nav_.scrollWidth > nav_.clientWidth) nav_.scrollTo({ left: Math.max(0, b.offsetLeft - 40), behavior: 'smooth' }); }; if (b.offsetWidth) put(); else requestAnimationFrame(put); } });
}
const common = {
  exercise: b => nav.push('exercise', { id: b.dataset.id }), program: b => nav.push('program', { id: b.dataset.id }), muscle: b => nav.push('muscle', { id: b.dataset.id }),
  start: b => { haptic('medium'); startWorkout(b.dataset.id); }, free: () => { haptic('medium'); startWorkout('free.0'); }, history: () => nav.push('trainlog'), quiz: () => openQuiz(),
};
screen('train', ctx => {
  Object.assign(F, { q: '', where: 'all', soft: false });
  if (ctx.params?.id && TABS.some(t => t[0] === ctx.params.id)) TAB = ctx.params.id;
  const top = {};                                   // прокрутка каждого раздела своя
  const sc = () => $('.scroll', ctx.el);
  renderTrain(ctx);
  const mark = () => $('.tr-find', ctx.el)?.classList.toggle('is-search', norm(F.q).length >= 2);
  const lists = () => { $('[data-chips]', ctx.el).innerHTML = filters(); $('[data-found]', ctx.el).innerHTML = found(); $('[data-tiles]', ctx.el).innerHTML = tiles(); mark(); };
  const setTab = (id, quiet) => {
    if (!TABS.some(t => t[0] === id) || id === TAB) { if (id === TAB && !quiet) sc()?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    const was = TABS.findIndex(t => t[0] === TAB), to = TABS.findIndex(t => t[0] === id);
    top[TAB] = sc()?.scrollTop || 0; TAB = id; if (!quiet) haptic('select');
    renderTrain(ctx, to - was); mark(); sc().scrollTop = top[id] || 0;
  };
  const me_ = { setTab, el: ctx.el }; inst = me_;
  ctx.el.addEventListener('input', e => { if (!e.target.matches('[data-q]')) return; F.q = e.target.value; F.all = false; $('[data-found]', ctx.el).innerHTML = found(); mark(); });
  // жест влево-вправо по содержимому листает разделы; ленты, графики, показ упражнения и поля ввода жест не перехватывают
  pan(sc(), {
    axis: 'x', slop: 14, native: true,
    can: e => !e.target.closest('[data-scroll],[data-chart],.seg,.tv,input,textarea,.fm-svg,.is-scrub'),
    lock: (dx, dy) => Math.abs(dx) > Math.abs(dy) * 1.6,
    start() { }, move() { },
    end(i) { if (Math.abs(i.dx) < 56 && Math.abs(i.vx) < .5) return; const k = TABS.findIndex(t => t[0] === TAB) + (i.dx < 0 ? 1 : -1); if (TABS[k]) setTab(TABS[k][0]); },
  });
  ctx.acts({
    ...progressActs, ...common, tab: b => setTab(b.dataset.id),
    trainer: b => go('trainer:' + b.dataset.id), trainers: () => go('trainers'), book: () => go('book'),
    where: b => { haptic('select'); F.where = b.dataset.id; lists(); }, soft: () => { haptic('select'); F.soft = !F.soft; lists(); },
    allfound: () => { F.all = true; $('[data-found]', ctx.el).innerHTML = found(); },
    fold: b => { haptic('select'); foldOpen = !foldOpen; b.classList.toggle('is-open', foldOpen); b.setAttribute('aria-expanded', foldOpen); const x = $('.tr-fold-b', ctx.el); if (x) x.hidden = !foldOpen; },
    resume: () => { const l = trainState().live; if (l) nav.push('workout', { id: `${l.pid}.${l.day}` }); },
    newprog: () => nav.push('myprog', {}), import: () => go('tp'),
    save: b => { if (b.dataset.busy) return; b.dataset.busy = 1; const t = $('[data-save-s]', ctx.el); t.textContent = 'Скачиваю…'; saveAll(k => { t.textContent = k >= 1 ? 'Скачано, работает без сети' : `Скачано ${Math.round(k * 100)} %`; }).finally(() => delete b.dataset.busy); },
  });
  const onR = () => markTabs(ctx); addEventListener('resize', onR);
  // цель недели, посещения и абонемент меняются вне экрана (лист цели, вход в клуб): «План» и «Прогресс» перерисовываются сами
  let shown = true, st = 0;
  const offS = store.sub(() => { if (!shown || $('.is-scrub', ctx.el) || (TAB !== 'plan' && TAB !== 'progress')) return; clearTimeout(st); st = setTimeout(() => { if (!shown || !ctx.el.isConnected) return; const y = sc().scrollTop; renderTrain(ctx); sc().scrollTop = y; }, 80); });
  return {
    hide() { shown = false; },
    show() { shown = true; inst = me_; if ($('.is-scrub', ctx.el)) return; const y = sc()?.scrollTop; renderTrain(ctx); mark(); if (y) sc().scrollTop = y; },
    again() { const s = sc(); if (!s) return; if (s.scrollTop < 4) { if (TAB !== 'plan') setTab('plan'); } else s.scrollTo({ top: 0, behavior: 'instant' }); },
    destroy() { removeEventListener('resize', onR); offS(); clearTimeout(st); if (inst === me_) inst = null; },
  };
});

/* ───────── подбор программы ───────── */
const Q = { place: 'z', goal: 'start', level: 1, days: 3 };
/** Чем ближе программа к ответам, тем выше: место обязательно, дальше цель, уровень, число дней */
function pick(q) {
  const near = { start: ['mass', 'lean'], mass: ['strength', 'start'], strength: ['mass'], lean: ['cardio', 'start', 'mass'], glutes: ['lean', 'mass'], back: ['flex', 'start'], cardio: ['lean'], flex: ['back'] };
  return programsFor(side()).map(p => ({ p, k: (p.place === q.place || p.goal === 'flex' ? 0 : -40) + (p.goal === q.goal ? 20 : near[q.goal]?.includes(p.goal) ? 8 : 0) - (p.level > q.level ? 14 * (p.level - q.level) : 3 * (q.level - p.level)) - 3 * Math.abs(p.perWeek - q.days) - (p.mins < 20 && q.goal !== 'flex' ? 16 : 0) })).sort((a, b) => b.k - a.k).slice(0, 2).map(x => x.p);
}
/** Честная подпись: чем программа отличается от ответов */
function fit(p) {
  const d = []; if (p.place !== Q.place && p.goal !== 'flex') d.push(p.place === 'z' ? 'она для зала' : 'она для дома'); if (p.goal !== Q.goal) d.push(`цель другая: ${(GOALS.find(g => g.id === p.goal)?.name || '').toLowerCase()}`); if (p.perWeek !== Q.days) d.push(`${times(p.perWeek)}, а не ${Q.days}`); if (p.level > Q.level) d.push('нужен опыт');
  return d.length ? `Ближе всего, но ${d.join('; ')}` : 'Подходит по всем ответам';
}
function openQuiz() {
  const goals = GOALS.filter(g => programsFor(side()).some(p => p.goal === g.id));
  if (!goals.some(g => g.id === Q.goal)) Q.goal = 'start';
  const sh = openSheet({
    detents: ['auto'], className: 'tr-quiz',
    render(c) {
      const row = (k, title, opts) => `<div class="tr-q"><span>${title}</span><div>${opts.map(([v, l]) => `<button class="chip ${String(Q[k]) === String(v) ? 'is-on' : ''}" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
      const draw = () => {
        const [a, b] = pick(Q), s = trainState();
        c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Подобрать программу</h3></div><div class="sheet-body">
          ${row('place', 'Где', [['z', 'В зале'], ['h', 'Дома']])}${row('goal', 'Зачем', goals.map(g => [g.id, g.name]))}${row('level', 'Опыт', [[1, 'Начинаю'], [2, 'Больше полугода'], [3, 'Больше двух лет']])}${row('days', 'Дней в неделю', [[2, '2'], [3, '3'], [4, '4']])}
          <div class="tr-q-r"><span class="t-foot c-2">${fit(a)}</span>${progRow(a, s)}${b ? `<span class="t-foot c-3">Или так</span>${progRow(b, s)}` : ''}</div></div>`;
      };
      draw();
      c.el.addEventListener('click', e => {
        const x = e.target.closest('[data-k]'); if (x) { haptic('select'); Q[x.dataset.k] = /^\d$/.test(x.dataset.v) ? +x.dataset.v : x.dataset.v; const y = $('.sheet-body', c.el)?.scrollTop; draw(); if (y) $('.sheet-body', c.el).scrollTop = y; c.refresh?.(); return; }
        const p = e.target.closest('[data-act="program"]'); if (p) { c.close(); nav.push('program', { id: p.dataset.id }); }
      });
    },
  });
  return sh;
}

/* ───────── группа мышц ───────── */
screen('muscle', ctx => {
  const g = group(ctx.params.id) || GROUPS[0];
  const draw = () => {
    const all = exercisesOf(g.id), list = all.filter(passes), body = `<section class="sec tr-first">${filters()}</section>
      <section class="sec" style="margin-top:14px">${list.length ? [1, 2, 3].map(l => { const x = list.filter(e => e.level === l); return x.length ? `<h2 class="tr-lh">${level(l)}${['', 'Новичку', 'Средний уровень', 'Опытным'][l]}</h2><div class="group">${x.map(e => exRow(e, '', ' ')).join('')}</div>` : ''; }).join('') : `<p class="t-call c-2 tr-none">${T('С такими условиями здесь пусто. Снимите один из фильтров.')}</p>`}</section>`;
    const dyn = $('.tr-dyn', ctx.el); if (dyn) dyn.innerHTML = body;
    else ctx.el.innerHTML = page({ title: g.name, sub: g.soft ? 'До тренировки — разминка, после — растяжка' : g.cardio ? 'Выносливость и расход' : g.muscles.map(m => MUSCLE_NAMES[m]).join(', '), cls: 'tr', body: `<div class="tr-dyn">${body}</div>` });
  };
  draw();
  ctx.acts({ ...common, where: b => { haptic('select'); F.where = b.dataset.id; draw(); }, soft: () => { haptic('select'); F.soft = !F.soft; draw(); } });
});

/* ───────── упражнение ───────── */
const restText = r => (r >= 60 ? `${String(r / 60).replace('.', ',')} мин` : `${r} сек`);
function histBlock(e) {
  const h = historyOf(e.id); if (!h.length) return '';
  const b = bestOf(h), top = h.slice(0, 8).reverse().map(x => Math.max(...x.sets.map(s => (e.kind === 'w' && b.kg > 0 ? s[0] : s[1])))), mx = Math.max(...top, 1);
  return `<section class="sec"><div class="sec-h"><h2 class="t-head">Ваши результаты</h2></div><div class="tr-his"><div class="tr-his-b"><span>Лучший подход</span><b>${esc(setText(e, [b.kg, b.n]))}${e.kind === 'r' && !b.kg ? ` ${plural(b.n, 'повтор', 'повтора', 'повторов')}` : ''}</b></div>
    ${top.length > 1 ? `<div class="tr-his-g" aria-hidden="true">${top.map(v => `<i style="height:${Math.max(8, v / mx * 100).toFixed(0)}%"></i>`).join('')}</div>` : ''}
    <ul>${h.slice(0, 4).map(x => `<li><span>${esc(dayText(x.t))}</span><b>${esc(setsText(e, x.sets))}</b></li>`).join('')}</ul></div></section>`;
}
screen('exercise', ctx => {
  { const o = trainState().own?.[ctx.params.id]; if (o) {
    ctx.el.innerHTML = page({ title: o.name, sub: 'Своё упражнение', cls: 'tr', body: `${histBlock(o) || `<section class="sec tr-first"><p class="t-call c-2">${T('Здесь появятся ваши веса и подходы.')}</p></section>`}`, foot: `<button class="btn btn-ink" data-act="add">${icon('plus')}В программу</button>` });
    ctx.acts({ add: () => addTo(o) }); return;
  } }
  const e = exercise(ctx.params.id) || EXERCISES[0], sw = e.swap.map(exercise).filter(Boolean), easy = exercise(e.easy), hard = exercise(e.hard), same = e.dose[0] === e.dose[1] && e.dose[1] === e.dose[2];
  const step = (x, dir) => x ? `<button class="tr-es tap" data-act="exercise" data-id="${x.id}">${thumb(x, 'is-m')}<span><i>${dir}</i><b>${esc(x.name)}</b></span></button>` : '';
  ctx.el.innerHTML = page({
    title: e.name, sub: `${e.gear} · ${['', 'для новичка', 'средний уровень', 'для опытных'][e.level]}`, cls: 'tr',
    body: `<section class="sec tr-first">${player(e)}</section>
      ${e.level === 3 && !trainState().shown?.[e.id] ? `<section class="sec" style="margin-top:12px"><button class="tr-warn tap" data-act="coach">${icon('headset')}<span><b>Сложное упражнение</b>${T('Первый раз сделайте при тренере')}</span>${icon('right', 'row-ch')}</button></section>` : ''}
      <section class="sec" style="margin-top:12px"><div class="tr-ds">${same ? `<div><span>Сколько</span><b>${esc(planText(e.dose[0]))}</b></div>` : ['Новичку', 'Среднему', 'Опытному'].map((l, i) => `<div><span>${l}</span><b>${esc(planText(e.dose[i]))}</b></div>`).join('')}</div>${e.rest ? `<p class="tr-dn">Отдых между подходами ${restText(e.rest)}</p>` : ''}</section>
      <div data-text><section class="sec"><p class="t-call c-3">Открываю описание…</p></section></div>
      ${e.primary.length && !['cardio', 'stretch'].includes(e.g) ? `<section class="sec"><div class="sec-h"><h2 class="t-head">Что работает</h2></div><div class="tr-ms">${e.primary.map(k => `<span class="is-1">${esc(MUSCLE_NAMES[k])}</span>`).join('')}${e.secondary.map(k => `<span>${esc(MUSCLE_NAMES[k])}</span>`).join('')}</div></section>` : ''}
      ${histBlock(e)}
      ${sw.length ? `<section class="sec"><div class="sec-h"><h2 class="t-head">Если занято</h2></div><div class="tx-swaps" data-scroll>${sw.map(x => `<button class="tx-swap tap" data-act="exercise" data-id="${x.id}">${thumb(x, 'is-l')}<b>${esc(x.name)}</b><span>${esc(x.gear)}</span></button>`).join('')}</div></section>` : ''}
      ${easy || hard ? `<section class="sec"><div class="tr-ess">${step(easy, 'Проще')}${step(hard, 'Сложнее')}</div></section>` : ''}
      <section class="sec"><button class="btn btn-quiet tr-broken" data-act="broken">${icon('warn')}Тренажёр сломан? Сообщить клубу</button></section>`,
    foot: `<div class="tr-f2"><button class="btn btn-ink" data-act="add">${icon('plus')}В программу</button><button class="btn btn-y" data-act="coach">Показать тренеру</button></div>`,
  });
  const pl = wirePlayers(ctx.el);
  import('../data/extext.js').then(({ TEXT }) => {
    const t = TEXT[e.id], host = $('[data-text]', ctx.el); if (!t || !host) return;
    host.innerHTML = `<section class="sec"><div class="sec-h"><h2 class="t-head">Как делать</h2></div><div class="tr-how"><p class="tr-set0">${T(t.s.join(' '))}</p><ol>${t.m.map((x, i) => `<li><i>${i + 1}</i><p>${T(x)}</p></li>`).join('')}</ol><p class="tr-br">${icon('pulse')}<span>${T(t.b)}</span></p></div></section>
      <section class="sec"><div class="sec-h"><h2 class="t-head">Частые ошибки</h2></div><ul class="tr-er">${t.e.map(([a, b]) => `<li><b>${T(a)}</b><span>${T(b)}</span></li>`).join('')}</ul></section>
      <section class="sec"><div class="tr-tip"><b>Совет</b><p>${T(t.t)}</p></div>${t.c ? `<div class="tr-care"><b>Осторожно</b><p>${T(t.c)}</p></div>` : ''}</section>`;
  }).catch(() => { const h = $('[data-text]', ctx.el); if (h) h.innerHTML = `<section class="sec"><p class="t-call c-2">${T('Описание не открылось. Проверьте связь и зайдите ещё раз.')}</p></section>`; });
  ctx.acts({ ...common, coach: () => showCoach(e, () => $('.tr-warn', ctx.el)?.closest('.sec').remove()), add: () => addTo(e), broken: () => go('feedback') });
  return { hide() { $$('video', ctx.el).forEach(v => v.pause()); }, show() { pl.bind(); $$('.tv', ctx.el).forEach(tv => { if (!tv.dataset.stop) $('.tv-v.is-on', tv)?.play?.().catch(() => { }); }); }, destroy() { pl.stop(); } };
});

/* ───────── программа ───────── */
function renderProgram(ctx, p) {
  const s = trainState(), st = s.progs[p.id], total = totalOf(p), done = passed(p), nd = nextDay(p), on = liveOn(s), live = on && on.pid === p.id && p.days[on.day] ? on : null, cur = live ? live.day : nd;
  const own = (s.mine || []).includes(p) || String(p.id).startsWith('my-');
  const body = `<section class="sec tr-first"><p class="tr-pm">${[`${p.weeks} ${plural(p.weeks, 'неделя', 'недели', 'недель')}`, times(p.perWeek), `${mins5(p)} мин`, p.level && LEVELS[p.level]].filter(Boolean).join(' · ')}</p>
        ${p.about ? `<p class="t-call" style="margin-top:8px">${T(p.about)}</p>` : ''}
        ${st ? `<div class="tr-pp"><span class="tr-bar"><i style="transform:scaleX(${Math.max(.03, done / total).toFixed(3)})"></i></span><span class="t-foot c-2">${done >= total ? 'Программа пройдена. Можно идти ещё на круг' : `Пройдено ${done} из ${total}`}</span></div>` : ''}
        ${p.grow ? `<div class="tr-tip" style="margin-top:14px"><b>Как прибавлять</b><p>${T(p.grow)}</p></div>` : ''}</section>
      ${p.days.map((d, i) => `<section class="sec"><div class="sec-h"><h2 class="t-head">${esc(d.name)}${d.focus ? `<span class="c-3"> · ${esc(d.focus)}</span>` : ''}</h2>${i === cur ? `<span class="tr-next">${live ? 'идёт' : 'следующая'}</span>` : `<button class="more" data-act="start" data-id="${p.id}.${i}">Начать</button>`}</div>
        <div class="group">${d.items.map(([id, pl, note]) => { const e = exercise(id); return e ? exRow(e, `${planText(pl)}${note ? `, ${note}` : ''}`, ' ') : ''; }).join('')}</div></section>`).join('')}
      <section class="sec"><div class="group">${own ? `<button class="row has-ic" data-act="edit"><span class="row-ic">${icon('pencil')}</span><span class="row-main"><span class="row-t">Изменить программу</span></span>${icon('right', 'row-ch')}</button>` : `<button class="row has-ic" data-act="copy"><span class="row-ic">${icon('pencil')}</span><span class="row-main"><span class="row-t">Изменить под себя</span><span class="row-s">Появится копия, эта останется как есть</span></span>${icon('right', 'row-ch')}</button>`}</div></section>`;
  const foot = `<button class="btn btn-y" data-act="start" data-id="${p.id}.${cur}">${icon('play-fill')}${live ? 'Продолжить' : 'Начать'}: ${esc(p.days[cur].name)}</button>`;
  const dyn = $('.tr-dyn', ctx.el);
  if (dyn) { dyn.innerHTML = body; $('.foot', ctx.el).innerHTML = foot; const h = $('.large h1', ctx.el); if (h) h.textContent = p.name; }
  else ctx.el.innerHTML = page({ title: p.name, sub: p.sub || (p.by ? `Составил тренер: ${p.by}` : ''), cls: 'tr', body: `<div class="tr-dyn">${body}</div>`, foot });
}
screen('program', ctx => {
  const get = () => program(ctx.params.id);
  if (!get()) { ctx.el.innerHTML = page({ title: 'Программа', cls: 'tr', body: '<section class="sec"><p class="t-call c-2">Этой программы уже нет.</p></section>' }); return; }
  renderProgram(ctx, get());
  ctx.acts({ ...common, edit: () => nav.push('myprog', { id: ctx.params.id }), copy: () => { const id = copyProgram(get()); toast('Копия готова, меняйте смело'); nav.push('myprog', { id }); } });
  return { show() { const p = get(); if (p) renderProgram(ctx, p); else nav.back(); } };
});

/* ───────── переходы ───────── */
/** Открыть вкладку «Тренировки» на нужном разделе: go('train'), go('train:programs'), go('form') → «Прогресс» */
function openTrain(tab) {
  const want = tab && TABS.some(t => t[0] === tab) ? tab : null;
  nav.popToRoot();
  if (nav.current() === 'train' && inst) { if (want) inst.setTab(want, true); return; }   // уже на вкладке: только сменить раздел
  if (want) TAB = want;                                                                    // экран построится или покажется уже с ним
  nav.tab('train');
}
route('train', tab => openTrain(tab));
route('form', () => openTrain('progress'));
route('exercise', id => nav.push('exercise', { id }));
route('program', id => nav.push('program', { id }));
