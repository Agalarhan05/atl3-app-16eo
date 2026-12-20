// «Тренировки»: упражнения по группам мышц с техникой и готовые программы с режимом тренировки.
// Объявлено: screen('train') — раздел; screen('muscle', {id}) — группа; screen('exercise', {id}) — упражнение;
// screen('program', {id}) — программа; screen('workout', {id: 'программа.день'}) — тренировка с отметками подходов и отдыхом.
// route('train'), route('exercise', id), route('program', id). Прогресс лежит на телефоне в ключе atletica3.train.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, plural, typo } from '../core/dom.js';
import { page, icon, countUp } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { toast } from '../core/sheet.js';
import { side, visits } from '../data/model.js';
import { route, go } from './routes.js';
import { MEDIA, CREDIT } from '../data/exmedia.js';
import { GROUPS, EXERCISES, LEVELS, MUSCLE_NAMES, exercise, group, exercisesOf, program, programsFor, figure, trainState, trainSave, totalOf } from '../data/exercises.js';

const T = s => esc(typo(s));
const exWord = n => `${n} ${plural(n, 'упражнение', 'упражнения', 'упражнений')}`;
const setsOf = plan => { const m = /^(\d+)\s*[×x]/.exec(plan); return m ? +m[1] : 1; };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const level = n => `<span class="tr-lvl" aria-label="Уровень: ${LEVELS[n]}"><i class="is-on"></i><i class="${n > 1 ? 'is-on' : ''}"></i><i class="${n > 2 ? 'is-on' : ''}"></i></span>`;
const nextDay = p => (trainState().progs[p.id]?.done || 0) % p.days.length;

const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const mondayOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const ALL = Object.keys(MUSCLE_NAMES);
const groupOfMuscle = m => GROUPS.find(g => !g.cardio && g.muscles.includes(m));
/** Кольцо прогресса: дуга дорисовывается при появлении */
/* ───────── фото упражнений: кадр «старт» и кадр «пик движения» ───────── */
const media = id => MEDIA[id] || null;
const MISS = `onerror="this.closest('[data-ph]').classList.add('is-none')"`;
/** Кадр упражнения: 'a' — старт, 'b' — пик. Фото нет или не загрузилось — спокойная плашка с буквой */
const thumb = (e, which = 'b', cls = '') => { const m = e && media(e.id); return `<span class="tx-th ${cls} ${m ? '' : 'is-none'}" data-ph>${m ? `<img src="${m[which]}" alt="" loading="lazy" decoding="async" draggable="false" ${MISS}>` : ''}<i>${esc((e?.name || '•')[0])}</i></span>`; };
const coverOf = gid => exercisesOf(gid).find(e => media(e.id));
const TEMPO = { chest: 'Вниз 2 секунды, вверх 1. Без рывка в нижней точке', shoulders: 'Вверх 1 секунда, вниз 2. Без раскачки корпусом', legs: 'Вниз 2 секунды, вверх 1. Колени не сводим', glutes: 'Вверх 1 секунда, наверху пауза, вниз 2', back: 'Тянем 1 секунду, возвращаем 2. Корпус неподвижен', arms: 'Усилие 1 секунда, возврат 2. Локти на месте', abs: 'Скручивание на выдохе, возврат 2 секунды', cardio: 'Ровный темп: можно говорить короткими фразами' };
/** Живой показ: два кадра плавно сменяют друг друга; касание — пауза и смена кадра вручную */
function demo(e, cls = '') {
  const m = media(e.id);
  if (!m) return `<div class="tx-demo is-none ${cls}"><b class="tx-demo-fb"><span>${esc(e.gear)}</span><em>Техника по шагам — ниже</em></b></div>`;
  return `<button class="tx-demo ${cls}" data-demo data-ph aria-label="Показ упражнения. Коснитесь, чтобы остановить и листать кадры">
    <img class="tx-demo-a" src="${m.a}" alt="Исходное положение" decoding="async" draggable="false" ${MISS}>
    <img class="tx-demo-b" src="${m.b}" alt="Пик движения" decoding="async" draggable="false" ${MISS}>
    <b class="tx-demo-fb"><span>${esc(e.gear)}</span><em>Техника по шагам — ниже</em></b>
    <span class="tx-demo-bars"><i class="is-a"></i><i class="is-b"></i></span>
    <span class="tx-demo-l is-a">Старт</span><span class="tx-demo-l is-b">Пик движения</span>
    <span class="tx-demo-p">${icon('pause-fill')}кадр за кадром</span></button>`;
}
function stepDemo(d) {
  const st = d.dataset.st || 'play';
  d.dataset.st = RM() ? (st === 'b' ? 'a' : 'b') : st === 'play' ? 'a' : st === 'a' ? 'b' : 'play';
  haptic('light');
}
const demoTap = root => root.addEventListener('click', ev => { const d = ev.target.closest('[data-demo]'); if (d) { ev.stopPropagation(); stepDemo(d); } }, true);
/** Нагрузка по группам мышц за неделю: 0…1 */
const groupLoad = (g, w) => g.muscles.reduce((a, m) => a + (w.p1.includes(m) ? 1 : w.p2.includes(m) ? .5 : 0), 0) / Math.max(1, g.muscles.length);
const loadBars = w => `<div class="tx-load">${GROUPS.filter(g => !g.cardio).map((g, i) => { const v = groupLoad(g, w); return `<button class="tx-load-g ${v ? 'is-on' : ''}" data-act="muscle" data-id="${g.id}" style="--i:${i}"><span>${esc(g.name)}</span><i><b style="--v:${Math.max(.04, v).toFixed(2)}"></b></i></button>`; }).join('')}</div>`;

const ring = (pct, label, cls = '') => { const r = 30, c = 2 * Math.PI * r; return `<span class="tr-ring ${cls}" style="--c:${c.toFixed(1)};--o:${(c * (1 - Math.max(0, Math.min(1, pct)))).toFixed(1)}"><svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="${r}"/><circle class="tr-ring-v" cx="36" cy="36" r="${r}" transform="rotate(-90 36 36)"/></svg><b>${label}</b></span>`; };
/** Мышцы по списку упражнений: основные и помогающие */
function musclesOf(ids) {
  const p1 = new Set(), p2 = new Set();
  for (const id of ids) { const e = exercise(id); if (!e || e.g === 'cardio') continue; e.primary.forEach(m => p1.add(m)); e.secondary.forEach(m => p2.add(m)); }
  return { p1: [...p1], p2: [...p2].filter(m => !p1.has(m)) };
}
/** Что сделано с понедельника: тренировки, минуты, подходы и нагруженные мышцы */
function weekLoad(s) {
  const from = mondayOf(new Date()).getTime(), w = s.log.filter(l => new Date(l.t).getTime() >= from);
  const ids = w.flatMap(l => (program(l.pid)?.days[l.day]?.items || []).map(([id]) => id));
  return { n: w.length, mins: w.reduce((a, l) => a + (l.mins || 0), 0), sets: w.reduce((a, l) => a + (l.sets || 0), 0), ...musclesOf(ids) };
}
// показ: у профиля с историей посещений первая неделя не пустая (как и остальные данные профиля)
(function seed() {
  try {
    if (localStorage.getItem('atletica3.train') != null || (visits() || []).length < 6 || !program('start')) return;
    const wd = (new Date().getDay() + 6) % 7, at = n => { const x = new Date(); x.setDate(x.getDate() - n); x.setHours(19, 10, 0, 0); return x.toISOString(); };
    const ago = [...new Set([Math.min(wd, 1), Math.min(wd, 3)])].concat([wd + 2, wd + 4, wd + 7]).sort((a, b) => a - b), n = ago.length, days = program('start').days.length;
    const log = ago.map((a, i) => ({ t: at(a), pid: 'start', day: (n - 1 - i) % days, mins: 46 + ((i * 7) % 11), sets: 17 + (i % 3) }));
    trainSave({ progs: { start: { done: n, last: log[0].t } }, log, live: null, demo: true });
  } catch { }
})();

/* ───────── раздел ───────── */
function weekCard(s) {
  const w = weekLoad(s), pid = s.live?.pid || Object.keys(s.progs).sort((a, b) => (s.progs[b].last || '').localeCompare(s.progs[a].last || ''))[0], p = pid && program(pid);
  if (!w.n && !p) { const c = coverOf('chest') || EXERCISES.find(e => media(e.id));
    return `<section class="sec" style="margin-top:6px"><div class="tx-week is-empty">${c ? thumb(c, 'b', 'is-xl') : ''}
      <div class="tx-week-e"><b>Неделя ещё не началась</b><span>${T('Отметьте первую тренировку — здесь появится, какие мышцы уже получили нагрузку.')}</span><button class="btn btn-s btn-y" data-act="program" data-id="start">Начать с первой программы</button></div></div></section>`; }
  const tot = p ? totalOf(p) : 0, done = p ? Math.min(tot, s.progs[p.id]?.done || 0) : 0;
  const say = !w.n ? 'На этой неделе зал ещё ждёт' : `${w.n} ${plural(w.n, 'тренировка', 'тренировки', 'тренировок')} на этой неделе`;
  return `<section class="sec" style="margin-top:6px"><div class="tx-week">
      <div class="tx-week-h"><b class="tx-week-say">${esc(say)}</b>
        <div class="tx-week-n"><div><b data-n="${w.mins}">${w.mins}</b><span>мин</span></div><div><b data-n="${w.sets}">${w.sets}</b><span>${plural(w.sets, 'подход', 'подхода', 'подходов')}</span></div></div></div>
      <span class="tx-week-k">Что уже нагрузили</span>
      ${loadBars(w)}
      ${p ? `<button class="tr-week-p tap" data-act="program" data-id="${p.id}">${ring(tot ? done / tot : 0, `${Math.round(tot ? done / tot * 100 : 0)}%`)}<span><b>${esc(p.name)}</b><span>${done >= tot ? 'Программа пройдена' : `${done} из ${tot} тренировок, дальше ${esc(p.days[done % p.days.length].name)}`}</span></span>${icon('right', 'row-ch')}</button>` : ''}
    </div></section>`;
}
const norm = t => String(t).toLowerCase().replace(/ё/g, 'е').trim();
function found(q) {
  const k = norm(q); if (k.length < 2) return '';
  const list = EXERCISES.filter(e => norm(`${e.name} ${e.gear} ${group(e.g)?.name} ${e.primary.map(m => MUSCLE_NAMES[m]).join(' ')}`).includes(k)).slice(0, 8);
  return list.length ? `<div class="group">${list.map(e => exRow(e)).join('')}</div>` : `<p class="t-call c-2 tr-none">${T('Такого упражнения пока нет. Попробуйте название тренажёра или мышцы: «жим», «гантели», «спина».')}</p>`;
}
let query = '';
function liveCard(s) {
  const p = s.live && program(s.live.pid); if (!p) return '';
  const d = p.days[s.live.day], total = d.items.reduce((a, [, plan]) => a + setsOf(plan), 0), done = Object.values(s.live.sets || {}).reduce((a, b) => a + b, 0);
  return `<section class="sec"><button class="tr-live tap" data-act="resume"><span class="tr-live-t"><span>Тренировка не закончена</span><b>${esc(p.name)}, ${esc(d.name)}</b><em>${done} из ${total} подходов</em></span><i>${icon('play-fill')}</i></button></section>`;
}
function programCard(p, s) {
  const st = s.progs[p.id], total = totalOf(p), done = Math.min(total, st?.done || 0);
  const first = p.days.flatMap(d => d.items.map(([id]) => exercise(id))).find(e => e && media(e.id));
  return `<button class="tx-prog tap" data-act="program" data-id="${p.id}">
    <span class="tx-prog-ph ${first ? '' : 'is-none'}" data-ph>${first ? `<img src="${media(first.id).b}" alt="" loading="lazy" decoding="async" draggable="false" ${MISS}>` : ''}<span class="tx-prog-n"><b>${esc(p.name)}</b>${level(p.level)}</span></span>
    <span class="tx-prog-b"><span class="tr-prog-s">${T(p.sub)}</span>
    <span class="tr-prog-m"><span>${icon('calendar')}${p.weeks} ${plural(p.weeks, 'неделя', 'недели', 'недель')}</span><span>${icon('refresh')}${p.perWeek} раза в неделю</span><span>${icon('clock')}${p.mins} мин</span></span>
    ${st ? `<span class="tr-bar"><i style="transform:scaleX(${Math.max(.03, done / total).toFixed(3)})"></i></span><span class="tr-prog-p">${done >= total ? 'Программа пройдена' : `Пройдено ${done} из ${total}`}</span>` : ''}</span>
  </button>`;
}
function renderTrain(ctx) {
  const s = trainState(), sd = side(), gs = sd === 'women' ? [...GROUPS].sort((a, b) => (b.id === 'glutes') - (a.id === 'glutes') || (b.id === 'legs') - (a.id === 'legs')) : GROUPS;
  const body = `${liveCard(s)}${weekCard(s)}
      <section class="sec tr-find"><label class="tr-search">${icon('search')}<input type="search" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Найти упражнение или тренажёр" value="${esc(query)}" data-q aria-label="Поиск упражнения"></label><div class="tr-found" data-found>${found(query)}</div></section>
      <section class="sec"><div class="sec-h"><h2 class="t-head">Что тренируем</h2></div>
        <div class="tr-grid">${gs.map((g, i) => (c => `<button class="tx-tile tap ${c ? '' : 'is-none'}" style="--i:${i}" data-act="muscle" data-id="${g.id}" data-ph>${c ? `<img src="${media(c.id).b}" alt="" loading="lazy" decoding="async" draggable="false" ${MISS}>` : ''}${c ? '' : `<span class="tx-tile-ic">${icon(g.cardio ? 'pulse' : 'form')}</span>`}<span class="tx-tile-t"><b>${esc(g.name)}</b><span>${exWord(exercisesOf(g.id).length)}</span></span></button>`)(coverOf(g.id))).join('')}</div>
      </section>
      <section class="sec"><div class="sec-h"><h2 class="t-head">Программы</h2></div>
        <div class="tr-progs">${programsFor(sd).map(p => programCard(p, s)).join('')}</div>
      </section>
      <section class="sec"><button class="tr-help tap" data-act="trainers"><span class="row-ic">${icon('headset')}</span><span><b>Нужен свой план?</b><span>${T('Тренер клуба составит программу под вашу цель и покажет технику в зале')}</span></span>${icon('right', 'row-ch')}</button>
        <p class="t-foot c-3 tr-note">${T('Техника описана в общем виде. Если есть травмы, боль или сомнения — начните с тренера.')}</p><p class="tx-credit">${esc(CREDIT)}</p></section>`;
  const dyn = $('.tr-dyn', ctx.el);
  if (dyn) dyn.innerHTML = body;
  else ctx.el.innerHTML = page({ title: 'Тренировки', sub: 'Упражнения с техникой и готовые программы', cls: 'tr', body: `<div class="tr-dyn is-first">${body}</div>` });
  $$('.tr-week-n b[data-n]', ctx.el).forEach(b => countUp(b, +b.dataset.n, { from: 0, ms: 900, fmt: v => String(Math.round(v)) }));
}
screen('train', ctx => {
  query = '';
  renderTrain(ctx);
  setTimeout(() => $('.tr-dyn', ctx.el)?.classList.remove('is-first'), 1200);
  ctx.el.addEventListener('input', e => {
    if (!e.target.matches('[data-q]')) return;
    query = e.target.value; const host = $('[data-found]', ctx.el); if (host) host.innerHTML = found(query);
    $('.tr-dyn', ctx.el)?.classList.toggle('is-search', norm(query).length >= 2);
  });
  ctx.acts({
    muscle: b => nav.push('muscle', { id: b.dataset.id }), program: b => nav.push('program', { id: b.dataset.id }), trainers: () => go('trainers'),
    exercise: b => nav.push('exercise', { id: b.dataset.id }),
    resume: () => { const l = trainState().live; if (l) nav.push('workout', { id: `${l.pid}.${l.day}` }); },
  });
  return { show() { renderTrain(ctx); $('.tr-dyn', ctx.el)?.classList.toggle('is-search', norm(query).length >= 2); } };
});

/* ───────── группа мышц ───────── */
const exRow = (e, plan = '') => `<button class="row tr-ex tx-row" data-act="exercise" data-id="${e.id}">${thumb(e, 'b')}<span class="row-main"><span class="row-t">${esc(e.name)}</span><span class="row-s">${esc(plan ? `${plan} · ${e.gear}` : e.gear)}</span></span>${plan ? '' : level(e.level)}${icon('right', 'row-ch')}</button>`;
screen('muscle', ctx => {
  const g = group(ctx.params.id) || GROUPS[0], list = exercisesOf(g.id), names = g.muscles.map(m => MUSCLE_NAMES[m]).join(', ');
  ctx.el.innerHTML = page({
    title: g.name, cls: 'tr',
    body: `<section class="sec" style="margin-top:4px">${(c => `<div class="tx-hero ${c ? '' : 'is-none'}" data-ph>${c ? `<img src="${media(c.id).a}" alt="" decoding="async" draggable="false" ${MISS}>` : ''}<div class="tx-hero-t"><span>${g.cardio ? 'Выносливость и сердце' : 'Работают'}</span><b>${T(g.cardio ? 'ноги и всё тело' : names)}</b><em>${exWord(list.length)}</em></div></div>`)(coverOf(g.id))}</section>
      <section class="sec"><div class="group">${list.map(e => exRow(e)).join('')}</div>
      <p class="t-foot c-3 tr-note">${icon('info')}<span>Точки справа — уровень: одна — подойдёт новичку, три — нужен опыт.</span></p></section>`,
  });
  ctx.acts({ exercise: b => nav.push('exercise', { id: b.dataset.id }) });
});

/* ───────── упражнение ───────── */
const COACH = {
  chest: 'Лопатки сведены всё упражнение: так работает грудь, а не плечи. Вес добавляйте, когда последние повторы идут чисто.',
  back: 'Тяните локтями, а не кистями: ладони — просто крюки. Корпус не раскачивайте, иначе работу забирает инерция.',
  legs: 'Колени смотрят туда же, куда носки. Сначала полная амплитуда, потом вес.',
  glutes: 'В верхней точке задержитесь на секунду и сожмите ягодицы. Поясница остаётся нейтральной.',
  shoulders: 'Плечам хватает небольшого веса. Если включаются шея и трапеции — вес велик.',
  arms: 'Локти прижаты и неподвижны. Опускайте вес медленнее, чем поднимаете: мышца растёт на контроле.',
  abs: 'Скручивайтесь на выдохе и не тяните голову руками. Чистый повтор важнее количества.',
  cardio: 'Рабочий темп — когда можете говорить короткими фразами. Последние три минуты сбавьте, чтобы пульс успокоился.',
};
/** Чем заменить, если снаряд занят: та же главная мышца, другой снаряд, близкий уровень */
const swapsOf = e => exercisesOf(e.g).filter(x => x.id !== e.id)
  .map(x => ({ x, k: (x.gear !== e.gear ? 4 : 0) + x.primary.filter(m => e.primary.includes(m)).length * 2 - Math.abs(x.level - e.level) }))
  .sort((a, b) => b.k - a.k).slice(0, 3).map(o => o.x);
const doseBoard = (label, plan) => { const m = /^(\d+)\s*[×x]\s*([\d–\-]+|макс\.?)\s*(сек|мин)?[\s,]*(.*)$/.exec(plan || ''); const unit = m && (m[3] === 'сек' ? 'секунды' : m[3] === 'мин' ? 'минуты' : 'повторы'); return `<div class="tx-board"><span>${label}</span>${m ? `<b class="${m[2].length > 4 ? 'is-long' : ''}">${m[1]}<i>×</i>${esc(m[2])}</b><em>${m[4] ? esc((m[3] ? unit + ', ' : '') + m[4]) : `${plural(+m[1], 'подход', 'подхода', 'подходов')} × ${unit}`}</em>` : `<b class="is-text">${esc(plan || '')}</b>`}</div>`; };
screen('exercise', ctx => {
  const e = exercise(ctx.params.id) || EXERCISES[0], last = e.steps.length - 1, sw = swapsOf(e);
  const bar = (k, main) => `<div class="tx-mus ${main ? 'is-1' : 'is-2'}"><span>${esc(MUSCLE_NAMES[k])}</span><i><b></b></i><em>${main ? 'основная' : 'помогает'}</em></div>`;
  ctx.el.innerHTML = page({
    title: e.name, sub: `${e.gear} · ${LEVELS[e.level]}`, cls: 'tr',
    body: `<section class="sec" style="margin-top:4px">${demo(e)}<p class="tx-tempo">${icon('timer')}<span>${T((/сек/.test(e.easy || '') ? 'Держим положение, дышим ровно. Счёт идёт, пока техника чистая' : TEMPO[e.g]) || TEMPO.chest)}</span></p>${media(e.id) ? `<p class="tx-credit">${esc(CREDIT)}</p>` : ''}</section>
      <section class="sec" style="margin-top:14px"><div class="tx-dose">${doseBoard('Новичку', e.easy)}${doseBoard('Опытным', e.hard)}</div>${e.rest ? `<p class="tx-rest">${icon('clock')}<span>Отдых между подходами — <b>${e.rest >= 120 ? `${e.rest / 60} мин` : `${e.rest} сек`}</b></span></p>` : ''}</section>
      <section class="sec"><div class="sec-h"><h2 class="t-head">Техника</h2></div><ol class="tx-steps">${e.steps.map((s, i) => `<li><i>${i + 1}</i><p>${T(s)}</p>${media(e.id) && (i === 0 || i === last) ? `<span class="tx-step-ph">${thumb(e, i === 0 ? 'a' : 'b', 'is-s')}<em>${i === 0 ? 'старт' : 'пик'}</em></span>` : ''}</li>`).join('')}</ol></section>
      <section class="sec"><div class="sec-h"><h2 class="t-head">Частые ошибки</h2></div><ul class="tx-errs">${e.errors.map(s => `<li><i>${icon('x')}</i><span>${T(s)}</span></li>`).join('')}</ul></section>
      ${e.g === 'cardio' ? '' : `<section class="sec"><div class="sec-h"><h2 class="t-head">Какие мышцы работают</h2></div><div class="tx-muscles">${e.primary.map(k => bar(k, true)).join('')}${e.secondary.map(k => bar(k, false)).join('')}</div></section>`}
      <section class="sec"><div class="tr-coach"><span class="tr-coach-k">${icon('headset')}Совет тренера</span><p>${T(e.tip || COACH[e.g] || COACH.chest)}</p></div></section>
      ${sw.length ? `<section class="sec"><div class="sec-h"><h2 class="t-head">Если занято — замените</h2></div><div class="tx-swaps" data-scroll>${sw.map(x => `<button class="tx-swap tap" data-act="exercise" data-id="${x.id}">${thumb(x, 'b', 'is-l')}<b>${esc(x.name)}</b><span>${esc(x.gear)}</span></button>`).join('')}</div></section>` : ''}
      <section class="sec"><button class="btn btn-quiet tr-broken" data-act="broken">${icon('warn')}Тренажёр сломан? Сообщить клубу</button></section>`,
    foot: `<button class="btn btn-y" data-act="trainers">${icon('headset')}Попросить тренера показать</button>`,
  });
  demoTap(ctx.el);
  ctx.acts({ trainers: () => go('trainers'), broken: () => go('feedback'), exercise: b => nav.push('exercise', { id: b.dataset.id }) });
});

/* ───────── программа ───────── */
function renderProgram(ctx, p) {
  const s = trainState(), st = s.progs[p.id], total = totalOf(p), done = Math.min(total, st?.done || 0), nd = nextDay(p);
  const live = s.live && s.live.pid === p.id ? s.live : null;
  const body = `<section class="sec" style="margin-top:4px"><div class="tr-facts"><div><b>${p.weeks}</b><span>${plural(p.weeks, 'неделя', 'недели', 'недель')}</span></div><div><b>${p.perWeek}</b><span>раза в неделю</span></div><div><b>${p.mins}</b><span>минут</span></div><div>${level(p.level)}<span>${LEVELS[p.level]}</span></div></div>
        <p class="t-call c-2" style="margin-top:14px">${T(p.about)}</p>
        ${st ? `<div class="tr-pp"><span class="tr-bar"><i style="transform:scaleX(${Math.max(.03, done / total).toFixed(3)})"></i></span><span class="t-foot c-2">${done >= total ? 'Программа пройдена. Можно идти на второй круг с большими весами' : `Пройдено ${done} из ${total} тренировок`}</span></div>` : ''}</section>
      ${p.days.map((d, i) => `<section class="sec"><div class="sec-h"><h2 class="t-head">${esc(d.name)}<span class="c-3"> · ${esc(d.focus)}</span></h2>${i === (live ? live.day : nd) ? `<span class="tr-next">${live ? 'идёт' : 'следующая'}</span>` : `<button class="more" data-act="start" data-day="${i}">Начать</button>`}</div>
        <div class="group">${d.items.map(([id, plan]) => exRow(exercise(id), plan)).join('')}</div></section>`).join('')}`;
  const foot = `<button class="btn btn-y" data-act="start" data-day="${live ? live.day : nd}">${icon('play-fill')}${live ? 'Продолжить' : 'Начать'}: ${esc(p.days[live ? live.day : nd].name)}</button>`;
  const dyn = $('.tr-dyn', ctx.el);
  if (dyn) { dyn.innerHTML = body; $('.foot', ctx.el).innerHTML = foot; }
  else ctx.el.innerHTML = page({ title: p.name, sub: p.sub, cls: 'tr', body: `<div class="tr-dyn">${body}</div>`, foot });
}
screen('program', ctx => {
  const p = program(ctx.params.id) || program('start');
  renderProgram(ctx, p);
  ctx.acts({ exercise: b => nav.push('exercise', { id: b.dataset.id }), start: b => { haptic('medium'); nav.push('workout', { id: `${p.id}.${b.dataset.day}` }); } });
  return { show() { renderProgram(ctx, p); } };
});

/* ───────── тренировка: отметки подходов, отдых, итог ───────── */
/** Жёлтое конфетти на финише: один залп, две с половиной секунды */
function confetti(host) {
  if (RM()) return;
  const c = document.createElement('canvas'); c.className = 'tr-conf'; host.appendChild(c);
  const dpr = Math.min(2, devicePixelRatio || 1), W = host.clientWidth, H = host.clientHeight, g = c.getContext('2d');
  c.width = W * dpr; c.height = H * dpr; g.scale(dpr, dpr);
  const cols = ['#FDDF40', '#141310', '#F2C200', '#FDDF40', '#B4B4AD'];
  const ps = Array.from({ length: 110 }, (_, i) => ({ x: W / 2 + (Math.random() - .5) * 80, y: H * .3, vx: (Math.random() - .5) * 13, vy: -Math.random() * 14 - 4, w: 5 + Math.random() * 6, h: 9 + Math.random() * 8, r: Math.random() * 6.28, vr: (Math.random() - .5) * .4, c: cols[i % cols.length] }));
  const t0 = performance.now();
  (function step(t) {
    const k = (t - t0) / 2600; g.clearRect(0, 0, W, H);
    if (k >= 1 || !c.isConnected) { c.remove(); return; }
    for (const q of ps) {
      q.vy += .34; q.vx *= .99; q.x += q.vx; q.y += q.vy; q.r += q.vr;
      const flip = Math.abs(Math.cos(q.r * 1.3));
      g.save(); g.translate(q.x, q.y); g.rotate(q.r); g.globalAlpha = k > .7 ? (1 - k) / .3 : 1; g.fillStyle = q.c; g.fillRect(-q.w / 2, -q.h * flip / 2, q.w, q.h * flip); g.restore();
    }
    requestAnimationFrame(step);
  })(t0);
}
screen('workout', ctx => {
  const [pid, di] = String(ctx.params.id || 'start.0').split('.'), p = program(pid) || program('start'), day = Math.min(p.days.length - 1, Math.max(0, +di || 0)), d = p.days[day];
  let s = trainState();
  if (!s.live || s.live.pid !== p.id || s.live.day !== day) { s.live = { pid: p.id, day, t0: Date.now(), sets: {} }; trainSave(s); }
  const L = s.live, items = d.items.map(([id, plan]) => ({ e: exercise(id), plan, n: setsOf(plan) })), total = items.reduce((a, x) => a + x.n, 0);
  const doneSets = () => items.reduce((a, x, i) => a + Math.min(x.n, L.sets[i] || 0), 0);
  let rest = null, tick = 0, finished = false;   // rest: { until, total }

  const foot = () => {
    const f = $('.foot', ctx.el); if (!f) return;
    if (rest) {
      const ms = Math.max(0, rest.until - Date.now()), left = Math.ceil(ms / 1000), C = 2 * Math.PI * 24;
      let box = $('.tr-rest', f);
      if (!box) {
        const open = i => i >= 0 && (L.sets[i] || 0) < items[i].n, ni = open(rest.i) ? rest.i : items.findIndex((x, i) => i > rest.i && open(i)), nj = ni >= 0 ? ni : items.findIndex((x, i) => open(i)), nx = items[nj];
        f.innerHTML = `<div class="tr-rest"><span class="tr-rest-ring"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="24"/><circle class="tr-rest-v" cx="28" cy="28" r="24" transform="rotate(-90 28 28)" style="stroke-dasharray:${C.toFixed(1)}"/></svg><b></b></span>
          <span class="tr-rest-t"><b>Отдых</b><span>${nx ? esc(nj === rest.i ? `дальше подход ${(L.sets[nj] || 0) + 1} из ${nx.n}` : `дальше: ${nx.e.name}`) : ''}</span></span><button class="btn btn-s btn-ink" data-act="more">+15</button><button class="btn btn-s btn-y" data-act="skip">Дальше</button></div>`;
        box = $('.tr-rest', f);
      }
      $('.tr-rest-ring b', box).textContent = mmss(left);
      $('.tr-rest-v', box).style.strokeDashoffset = (C * (1 - Math.max(0, Math.min(1, ms / (rest.total * 1000))))).toFixed(1);
    } else {
      const all = doneSets() >= total;
      f.innerHTML = `<button class="btn ${all ? 'btn-y' : 'btn-ink'}" data-act="finish">${all ? icon('check') : ''}${all ? 'Завершить тренировку' : 'Закончить раньше'}</button>`;
    }
  };
  const head = () => { const n = doneSets(), h = $('.tr-wk-h', ctx.el); if (h) { $('b', h).textContent = `${n} из ${total}`; $('.tr-bar i', h).style.transform = `scaleX(${Math.max(.02, n / total).toFixed(3)})`; } };
  const card = (x, i) => {
    const k = Math.min(x.n, L.sets[i] || 0), full = k >= x.n;
    return `<div class="tr-wx ${full ? 'is-done' : ''}" data-i="${i}"><button class="tr-wx-h" data-act="exercise" data-id="${x.e.id}">${thumb(x.e, 'b', 'is-m')}<span><b>${esc(x.e.name)}</b><span>${esc(`${x.plan} · ${x.e.gear}`)}</span></span>${icon('info')}</button>
      <div class="tr-sets">${Array.from({ length: x.n }, (_, j) => `<button class="tr-set ${j < k ? 'is-on' : ''}" data-act="set" data-i="${i}" data-j="${j}" aria-label="Подход ${j + 1}">${j < k ? icon('check') : x.n === 1 ? 'Готово' : j + 1}</button>`).join('')}</div></div>`;
  };
  const curIdx = () => items.findIndex((x, i) => (L.sets[i] || 0) < x.n);
  let shown = -2;
  const nowBox = () => { const i = curIdx(), host = $('[data-now]', ctx.el); if (!host || i === shown) return; shown = i; const x = items[i];
    host.innerHTML = x ? `${demo(x.e, 'is-compact')}<div class="tx-now-t"><span>Сейчас</span><b>${esc(x.e.name)}</b><em>${esc(x.plan)}</em></div>` : ''; host.classList.toggle('is-off', !x); };
  const paint = () => {
    shown = -2;
    ctx.el.innerHTML = page({
      title: d.name, large: false, cls: 'tr tr-wk',
      body: `<div class="tr-wk-h sec" style="margin-top:8px"><span class="t-foot c-2">${esc(p.name)} · ${esc(d.focus)}</span><div><span class="t-title">Подходы</span><b class="t-title">${doneSets()} из ${total}</b></div><span class="tr-bar"><i style="transform:scaleX(${Math.max(.02, doneSets() / total).toFixed(3)})"></i></span></div>
        <div class="sec tx-now" data-now style="margin-top:14px"></div>
        <div class="sec tr-wxs" style="margin-top:14px">${items.map(card).join('')}</div>
        <p class="sec t-foot c-3 tr-note" style="margin-top:14px">${T('Отмечайте подход касанием — запустится отдых. Название упражнения открывает технику.')}</p>`,
      foot: ' ',
    });
    nowBox(); foot();
  };
  const stopRest = () => { rest = null; clearInterval(tick); foot(); };
  const startRest = (sec, i = -1) => {
    rest = { until: Date.now() + sec * 1000, total: sec, i }; clearInterval(tick); $('.foot', ctx.el)?.replaceChildren();
    tick = setInterval(() => { if (!rest) return; if (Date.now() >= rest.until) { stopRest(); haptic('success'); toast('Отдых закончен. Следующий подход', { icon: icon('timer') }); } else foot(); }, 250);
    foot();
  };
  const finish = () => {
    clearInterval(tick); rest = null; finished = true;
    const n = doneSets(), mins = Math.max(1, Math.round((Date.now() - L.t0) / 60000)), exDone = items.filter((x, i) => (L.sets[i] || 0) > 0).length;
    s = trainState(); s.live = null;
    if (n > 0) { const st = s.progs[p.id] || { done: 0 }; st.done += 1; st.last = new Date().toISOString(); s.progs[p.id] = st; s.log.unshift({ t: st.last, pid: p.id, day, mins, sets: n }); s.log = s.log.slice(0, 60); }
    trainSave(s);
    if (!n) return nav.back();
    const st = s.progs[p.id], tot = totalOf(p), nd = p.days[st.done % p.days.length];
    const mu = musclesOf(items.filter((x, i) => (L.sets[i] || 0) > 0).map(x => x.e.id));
    haptic('success');
    ctx.el.innerHTML = `<div class="scroll tr tr-fin"><div class="tr-fin-c">
        <i class="tr-fin-ok">${icon('check')}</i>
        <h1 class="t-title">Тренировка завершена</h1><p class="t-call c-2">${esc(p.name)} · ${esc(d.name)}</p>
        <div class="tr-facts"><div><b data-n="${mins}">0</b><span>${plural(mins, 'минута', 'минуты', 'минут')}</span></div><div><b data-n="${exDone}">0</b><span>${plural(exDone, 'упражнение', 'упражнения', 'упражнений')}</span></div><div><b data-n="${n}">0</b><span>${plural(n, 'подход', 'подхода', 'подходов')}</span></div></div>
        ${mu.p1.length ? `<div class="tx-fin-m"><span>Сегодня поработали</span><div>${mu.p1.map(m => `<i>${esc(MUSCLE_NAMES[m])}</i>`).join('')}</div><em>${T('Дайте им день отдыха — рост идёт во время восстановления.')}</em></div>` : ''}
        <div class="tr-fin-p">${ring(Math.min(1, st.done / tot), `${Math.round(Math.min(1, st.done / tot) * 100)}%`)}<span>${st.done >= tot ? T('Программа пройдена целиком. Сильно!') : T(`Пройдено ${st.done} из ${tot} тренировок программы. Следующая — ${nd.name}, через день отдыха.`)}</span></div>
      </div></div><footer class="foot"><button class="btn btn-y" data-nav="back">Готово</button></footer>`;
    $$('.tr-facts b[data-n]', ctx.el).forEach((b, i) => setTimeout(() => countUp(b, +b.dataset.n, { from: 0, ms: 800, fmt: v => String(Math.round(v)) }), 250 + i * 140));
    confetti(ctx.el);
  };
  paint(); demoTap(ctx.el);
  ctx.acts({
    exercise: b => nav.push('exercise', { id: b.dataset.id }),
    set: b => {
      const i = +b.dataset.i, j = +b.dataset.j, x = items[i], was = L.sets[i] || 0;
      L.sets[i] = j < was ? j : j + 1;                    // касание по отмеченному снимает его и следующие
      s.live = L; trainSave(s);
      const host = $(`.tr-wx[data-i="${i}"]`, ctx.el); host.outerHTML = card(x, i); head(); nowBox();
      if (L.sets[i] > was) { $(`.tr-set[data-i="${i}"][data-j="${j}"]`, ctx.el)?.classList.add('is-new'); if (L.sets[i] >= x.n) $(`.tr-wx[data-i="${i}"]`, ctx.el)?.classList.add('is-flash'); }
      if (L.sets[i] > was) { haptic('medium'); const last = doneSets() >= total; if (!last && x.e.rest) startRest(x.e.rest, i); else { stopRest(); if (last) haptic('success'); } }
      else { haptic('light'); foot(); }
    },
    more: () => { if (rest) { rest.until += 15000; rest.total += 15; haptic('light'); foot(); } },
    skip: () => { haptic('light'); stopRest(); },
    finish: () => finish(),
  });
  return { show() { if (!finished) foot(); }, destroy() { clearInterval(tick); } };
});

/* ───────── переходы ───────── */
route('train', () => nav.push('train'));
route('exercise', id => nav.push('exercise', { id }));
route('program', id => nav.push('program', { id }));
