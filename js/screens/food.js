// «Питание»: день (кольцо калорий, БЖУ, вода, приёмы пищи, панель ввода), итоги, план и настройки, лист «Открыть фото и ввод словами».
// Экран ничего не считает сам: норма, дневник и доступ — в data/food.js, цены и сроки — в rules.js.
// Объявлено: screen('food') — корень вкладки; screen('food-stats'), screen('food-plan'); route('food'), route('food-stats'), route('food-plan');
// export openPaywall(reason) — лист с тремя вариантами (reason: 'photo' | 'text' | 'label' | 'expired' | 'see').
// Камера, разбор блюда и правка записи — food-add.js (openAdd, openEntry); анкета — food-quiz.js (openQuiz).
import { screen, nav } from '../core/nav.js';
import { route, go } from './routes.js';
import { $, $$, esc, num, rub, plural, count, typo, fmt, iso, addDays, toDate, acts } from '../core/dom.js';
import { page, icon, segmented } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast, actionSheet } from '../core/sheet.js';
import { store, now, me, membership, balance } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { has } from '../data/features.js';
import { foodState, foodSub, foodSet, foodReset, isSetup, dayOf, weekOf, stats, streak, forecast, premium, canAI, subscribe, cancelSub, PLANS, yearOffer, copyMeal, removeEntry, addWater, setOpt, setPlan, recalcPlan, fillPhotos, foodDemo, setProfile, GOALS, mealLabel } from '../data/food.js';

const T = s => esc(typo(s));
const NB = ' ';
const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const days = n => plural(n, 'день', 'дня', 'дней');
const todayKey = () => iso(now());
/* значков камеры и штрихкода в наборе нет: свои, в той же манере (Phosphor, 256) */
const IC = {
  flame: '<svg class="ic" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M183.89,153.34a57.6,57.6,0,0,1-46.56,46.55A8.75,8.75,0,0,1,136,200a8,8,0,0,1-1.32-15.89c16.57-2.79,30.63-16.85,33.44-33.45a8,8,0,0,1,15.78,2.68ZM216,144a88,88,0,0,1-176,0c0-27.92,11-56.47,32.66-84.85a8,8,0,0,1,11.93-.89l24.12,23.41,22-60.41a8,8,0,0,1,12.63-3.41C165.21,36,216,84.55,216,144Zm-16,0c0-46.09-35.79-85.92-58.21-106.33L119.52,98.74a8,8,0,0,1-13.09,3L80.06,76.16C64.09,99.21,56,122,56,144a72,72,0,0,0,144,0Z"/></svg>',
  camera: '<svg class="ic" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,56H180.28L166.65,35.56A8,8,0,0,0,160,32H96a8,8,0,0,0-6.65,3.56L75.71,56H48A24,24,0,0,0,24,80V192a24,24,0,0,0,24,24H208a24,24,0,0,0,24-24V80A24,24,0,0,0,208,56Zm8,136a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V80a8,8,0,0,1,8-8H80a8,8,0,0,0,6.66-3.56L100.28,48h55.43l13.63,20.44A8,8,0,0,0,176,72h32a8,8,0,0,1,8,8ZM128,88a44,44,0,1,0,44,44A44.05,44.05,0,0,0,128,88Zm0,72a28,28,0,1,1,28-28A28,28,0,0,1,128,160Z"/></svg>',
  barcode: '<svg class="ic" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232,48V88a8,8,0,0,1-16,0V56H184a8,8,0,0,1,0-16h40A8,8,0,0,1,232,48ZM72,200H40V168a8,8,0,0,0-16,0v40a8,8,0,0,0,8,8H72a8,8,0,0,0,0-16Zm152-40a8,8,0,0,0-8,8v32H184a8,8,0,0,0,0,16h40a8,8,0,0,0,8-8V168A8,8,0,0,0,224,160ZM32,96a8,8,0,0,0,8-8V56H72a8,8,0,0,0,0-16H32a8,8,0,0,0-8,8V88A8,8,0,0,0,32,96ZM80,80a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,80,80Zm104,88V88a8,8,0,0,0-16,0v80a8,8,0,0,0,16,0ZM144,80a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,144,80Zm-32,0a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,112,80Z"/></svg>',
};
const ringSvg = (pct, size, sw, cls = '', over = 0) => {
  const r = (size - sw) / 2, c = size / 2, C = 2 * Math.PI * r, p = clamp(pct, 0, 1), o = clamp(over, 0, 1);
  const arc = (k, v) => `<circle cx="${c}" cy="${c}" r="${r}" class="${k}" stroke-width="${sw}" fill="none" stroke-linecap="round" stroke-dasharray="${C.toFixed(1)}" style="--len:${C.toFixed(1)};--off:${(C * (1 - v)).toFixed(1)}" transform="rotate(-90 ${c} ${c})"/>`;
  return `<svg class="fd-ring ${cls}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${c}" cy="${c}" r="${r}" class="fd-ring-t" stroke-width="${sw}" fill="none"/>${p > .004 ? arc('fd-ring-p', p) : ''}${o > .004 ? arc('fd-ring-o', o) : ''}</svg>`;
};
const call = (file, fn, arg) => import(file).then(m => (m[fn] ? m[fn](arg) : toast('Этот шаг ещё собирается'))).catch(e => { console.warn(e); toast('Этот шаг ещё собирается'); });
const openQuiz = o => call('./food-quiz.js', 'openQuiz', o || {});

/* ───────── приглашение: счётчик ещё не настроен ───────── */
function intro() {
  const p = premium(), n = RULES.foodTrialDays;
  const free = p.state === 'included' ? 'Входит в ваш абонемент' : `${n}${NB}${days(n)} бесплатно`;
  const why = (ic, t, s) => `<div class="fd-why"><i>${ic}</i><span><b>${T(t)}</b><em>${T(s)}</em></span></div>`;
  return `<div class="scroll fd fd-intro">
    <header class="fd-top"><span class="t-head">Питание</span></header>
    <div class="say fd-say"><h1 class="t-title">${T('Калории по фото')}<span> ${T('Сняли тарелку — увидели, сколько в ней')}</span></h1></div>
    <div class="sec fd-demo" aria-hidden="true">
      <div class="fd-demo-in">
        <div class="fd-plate"><i class="fp-rice"></i><i class="fp-meat"></i><i class="fp-green"></i><i class="fp-veg"></i></div>
        <span class="fd-scan"><b></b><b></b><b></b><b></b><i></i></span>
        <span class="fd-tag fd-tag1">рис</span><span class="fd-tag fd-tag2">мясо</span><span class="fd-tag fd-tag3">овощи</span>
        <div class="fd-res"><span class="fd-res-n">Плов с бараниной</span><b>≈${NB}540 <small>ккал</small></b><span class="fd-res-m"><i class="is-p">Б${NB}32</i><i class="is-f">Ж${NB}18</i><i class="is-c">У${NB}61</i></span></div>
      </div>
    </div>
    <div class="sec fd-whys">
      ${why(IC.camera, 'Фото вместо весов', 'Блюдо разбирается на продукты и граммы, цифры можно поправить')}
      ${why(icon('target'), 'Норма под вашу цель', 'Считаем по росту, весу и вашим тренировкам в клубе')}
      ${why(icon(p.state === 'included' ? 'check-circle' : 'gift'), free, p.state === 'included' ? 'Годовой абонемент: фото, этикетки и описание словами без ограничений' : 'Карта не нужна. Дневник, поиск и штрихкод бесплатны всегда')}
    </div>
    <div class="fd-space"></div>
  </div>
  <div class="fd-fade"></div>
  <div class="fd-cap is-one"><button class="fd-shot tap" data-act="quiz">${T('Начать, 2 минуты')}</button></div>`;
}

/* ───────── день ───────── */
let sel = null;            // выбранный день, 'YYYY-MM-DD'
let first = true;
function weekStrip() {
  const w = weekOf(sel), t = todayKey(), prev = iso(addDays(toDate(w[0].date), -1)), next = iso(addDays(toDate(w[6].date), 1));
  const st = foodState(), hasOlder = Object.keys(st.days).some(k => k <= prev && (st.days[k].items || []).length);
  return `<div class="fd-week">
    <button class="fd-wk-nav ${hasOlder ? '' : 'is-off'}" data-act="week" data-d="${prev}" aria-label="Прошлая неделя">${icon('left')}</button>
    ${w.map(d => `<button class="fd-d ${d.date === sel ? 'is-on' : ''} ${d.today ? 'is-today' : ''} ${d.future ? 'is-future' : ''} is-${d.status}" data-act="day" data-d="${d.date}" ${d.future ? 'disabled' : ''} aria-label="${esc(fmt.day(d.date))}"><span>${WD[d.wd - 1]}</span><i>${ringSvg(d.n ? Math.max(.06, d.pct) : 0, 36, 3.5, d.status === 'over' ? 'is-over' : '')}<b>${toDate(d.date).getDate()}</b></i></button>`).join('')}
    <button class="fd-wk-nav ${next <= t ? '' : 'is-off'}" data-act="week" data-d="${next <= t ? (iso(addDays(toDate(sel), 7)) <= t ? iso(addDays(toDate(sel), 7)) : t) : ''}" aria-label="Следующая неделя">${icon('right')}</button>
  </div>`;
}
function hero(d) {
  const over = d.left.kcal < 0, big = Math.abs(d.left.kcal), none = !d.items.length;
  const word = over ? 'сверх нормы' : 'осталось';
  return `<section class="sec fd-hero-sec"><div class="fd-hero ${over ? 'is-over' : ''}">
      <div class="fd-dial">${ringSvg(d.pct, 216, 18, 'is-big', over ? d.pct - 1 : 0)}
        <div class="fd-dial-c"><span class="fd-dial-k">${over ? 'перебор' : d.today ? 'можно ещё' : 'не добрали'}</span><b class="fd-dial-n tnum">${num(big)}</b><span class="fd-dial-u">ккал ${over ? 'сверх нормы' : d.today ? 'сегодня' : ''}</span></div>
      </div>
      <div class="fd-hero-f"><span><b class="tnum">${num(d.eaten.kcal)}</b><em>съедено</em></span><i></i><span><b class="tnum">${num(d.target.kcal)}</b><em>норма</em></span>${d.burned ? `<i></i><span class="is-burn"><b class="tnum">+${num(d.burned)}</b><em>тренировка</em></span>` : ''}</div>
      ${over && d.today ? `<p class="fd-hero-note">${T('Ничего страшного: неделя важнее одного дня. Завтра просто вернитесь к норме.')}</p>` : none && d.today ? `<p class="fd-hero-note">${T('Сфотографируйте первую тарелку — остальное посчитается само.')}</p>` : ''}
    </div></section>`;
}
function macros(d) {
  const m = (k, name) => { const eat = d.eaten[k], tg = d.target[k] || 1, left = d.left[k], pct = clamp(eat / tg, 0, 1); return `<div class="fd-m is-${k}"><span class="fd-m-n">${name}</span><b class="tnum">${num(Math.abs(left))}<small>${NB}г</small></b><em>${left < 0 ? 'сверх' : 'осталось'}</em><i><u style="transform:scaleX(${pct.toFixed(3)})"></u></i><span class="fd-m-s tnum">${num(eat)} из ${num(tg)}</span></div>`; };
  return `<section class="sec fd-ms-sec"><div class="fd-ms">${m('p', 'Белки')}${m('f', 'Жиры')}${m('c', 'Углеводы')}</div></section>`;
}
function water(d) {
  const o = foodState().opts, g = o.glass || 250, goal = o.waterGoal || 2000, n = clamp(Math.ceil(goal / g), 4, 10), full = Math.floor((d.water + 1) / g);
  const glass = on => `<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M3.5 2.5h17l-2 24.2a1.6 1.6 0 0 1-1.6 1.5H7.1a1.6 1.6 0 0 1-1.6-1.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>${on ? '<path d="M5 10h14l-1.4 16.3a.8.8 0 0 1-.8.7H7.2a.8.8 0 0 1-.8-.7z" class="fd-w-fill"/>' : ''}</svg>`;
  return `<section class="sec fd-w-sec"><div class="fd-w">
      <div class="fd-w-h"><span class="t-head">Вода</span><span class="t-foot c-2 tnum">${T(`${num(d.water)} из ${num(goal)} мл`)}</span><span class="bar-sp"></span><button class="fd-w-b" data-act="water" data-ml="${-g}" aria-label="Убрать стакан" ${d.water <= 0 ? 'disabled' : ''}>${icon('minus')}</button><button class="fd-w-b is-plus" data-act="water" data-ml="${g}" aria-label="Добавить стакан">${icon('plus')}</button></div>
      <div class="fd-w-g">${Array.from({ length: Math.max(n, Math.min(12, full)) }, (_, i) => `<button class="${i < full ? 'is-on' : ''}" data-act="water" data-ml="${i < full ? -g : g}" aria-label="Стакан ${i + 1}">${glass(i < full)}</button>`).join('')}</div>
    </div></section>`;
}
const SRC_IC = { search: 'list', fav: 'star', barcode: null, text: 'pencil', manual: 'pencil', bar: 'glass', label: 'doc', photo: null };
function entry(x) {
  const ph = x.photo ? `<img alt="" ${String(x.photo).startsWith('p:') ? `data-photo="${esc(x.photo)}"` : `src="${esc(x.photo)}"`}>` : (SRC_IC[x.src] ? icon(SRC_IC[x.src]) : x.src === 'barcode' ? IC.barcode : x.src === 'photo' ? IC.camera : icon('list'));
  return `<div class="fd-e-wrap" data-id="${esc(x.id)}"><span class="fd-e-del">${icon('trash')}</span><button class="fd-e" data-act="entry" data-id="${esc(x.id)}">
      <span class="fd-e-ph ${x.photo ? 'has-ph' : ''}">${ph}</span>
      <span class="fd-e-t"><b>${esc(x.name)}</b><span class="tnum">${x.grams ? `${num(x.grams)}${NB}г · ` : ''}Б${NB}${num(x.p)} · Ж${NB}${num(x.f)} · У${NB}${num(x.c)}</span></span>
      <span class="fd-e-k tnum">${num(x.kcal)}<small>ккал</small></span></button></div>`;
}
function mealsBlock(d) {
  const y = dayOf(addDays(toDate(d.date), -1));
  return `<section class="sec fd-meals">${d.byMeal.map(m => {
    const ym = y.byMeal.find(a => a.id === m.id), can = !m.items.length && ym && ym.items.length;
    return `<div class="fd-meal ${m.items.length ? '' : 'is-empty'}">
      <div class="fd-meal-h"><span class="t-head">${esc(m.label)}</span>${m.items.length ? `<span class="fd-meal-k tnum">${num(m.kcal)}${NB}ккал</span>` : ''}<span class="bar-sp"></span><button class="fd-meal-add" data-act="addto" data-meal="${m.id}" aria-label="Добавить: ${esc(m.label)}">${icon('plus')}</button></div>
      ${m.items.length ? `<div class="fd-es">${m.items.map(entry).join('')}</div>` : `<div class="fd-meal-e"><button data-act="addto" data-meal="${m.id}">${icon('plus')}<span>Добавить</span></button>${can ? `<button data-act="repeat" data-meal="${m.id}">${icon('refresh')}<span>${T(`Как вчера, ${num(ym.kcal)} ккал`)}</span></button>` : ''}</div>`}
    </div>`;
  }).join('')}</section>`;
}
function accessLine() {
  const p = premium();
  if (p.state === 'trial') {
    const last = p.daysLeft <= 1;
    return `<section class="sec fd-acc-sec"><button class="fd-acc ${last ? 'is-last' : ''}" data-act="see"><span class="fd-acc-dots">${Array.from({ length: p.total }, (_, i) => `<i class="${i < p.total - p.daysLeft ? 'is-used' : ''}"></i>`).join('')}</span><span class="fd-acc-t">${T(last ? 'Последний пробный день' : `Пробные дни: ещё ${p.daysLeft} из ${p.total}`)}</span>${icon('right', 'row-ch')}</button></section>`;
  }
  if (p.state === 'expired') return `<section class="sec fd-acc-sec"><div class="fd-lock"><span class="fd-lock-ic">${icon('lock')}</span><span class="fd-lock-t"><b>${T('Фото и ввод словами закрыты')}</b><em>${T('Дневник, поиск и штрихкод работают')}</em></span><button class="btn btn-y btn-s" data-act="open">Открыть</button></div></section>`;
  if (p.state === 'none') return `<p class="fd-acc-soft t-foot c-3">${T(`${RULES.foodTrialDays} ${days(RULES.foodTrialDays)} бесплатно начнутся с первого фото`)}</p>`;
  return '';
}
function dayView() {
  const t = todayKey(); if (!sel || sel > t) sel = t;
  const d = dayOf(sel), st = streak();
  const title = d.today ? 'Сегодня' : sel === iso(addDays(now(), -1)) ? 'Вчера' : fmt.day(sel);
  return `<div class="scroll fd ${first ? 'is-first' : ''}">
    <header class="fd-top"><span class="t-head">Питание</span><span class="fd-top-d t-foot">${esc(title)}</span><span class="bar-sp"></span>
      ${st > 0 ? `<button class="fd-streak" data-act="stats" aria-label="Дней подряд: ${st}">${IC.flame}<b class="tnum">${st}</b></button>` : ''}
      <button class="ibtn" data-act="stats" aria-label="Итоги">${icon('trend')}</button>
      <button class="ibtn" data-act="plan" aria-label="План и настройки">${icon('gear')}</button></header>
    ${weekStrip()}
    ${hero(d)}
    ${macros(d)}
    ${accessLine()}
    ${mealsBlock(d)}
    ${water(d)}
    <div class="fd-space"></div>
  </div>
  <div class="fd-fade"></div>
  <div class="fd-cap">
    <button class="fd-shot tap" data-act="photo">${IC.camera}<span>Фото еды</span></button>
    <button class="fd-rb tap" data-act="search" aria-label="Найти в базе">${icon('search')}</button>
    <button class="fd-rb tap" data-act="barcode" aria-label="Штрихкод">${IC.barcode}</button>
    <button class="fd-rb tap" data-act="text" aria-label="Описать словами">${icon('mic')}</button>
  </div>`;
}

/* смахивание записи влево: удалить с возвратом */
function wireSwipe(root, onDel) {
  let row = null, x0 = 0, y0 = 0, dx = 0, lock = 0;
  root.addEventListener('touchstart', e => { const w = e.target.closest('.fd-e-wrap'); if (!w || e.touches.length !== 1) return; row = w; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; lock = 0; }, { passive: true });
  root.addEventListener('touchmove', e => {
    if (!row) return; const t = e.touches[0], ax = t.clientX - x0, ay = t.clientY - y0;
    if (!lock) { if (Math.abs(ax) < 8 && Math.abs(ay) < 8) return; lock = Math.abs(ax) > Math.abs(ay) && ax < 0 ? 1 : -1; if (lock === 1) row.classList.add('is-drag'); }
    if (lock !== 1) return; dx = Math.min(0, ax); row.firstElementChild.nextElementSibling.style.transform = `translate3d(${Math.max(-140, dx)}px,0,0)`; row.classList.toggle('is-go', dx < -88);
  }, { passive: true });
  const end = () => {
    if (!row) return; const r = row, b = r.firstElementChild.nextElementSibling; row = null; r.classList.remove('is-drag');
    if (lock === 1 && dx < -88) { r.dataset.swiped = '1'; b.style.transform = 'translate3d(-110%,0,0)'; haptic('medium'); setTimeout(() => onDel(r.dataset.id), 140); }
    else { b.style.transform = ''; r.classList.remove('is-go'); if (lock === 1) { r.dataset.swiped = '1'; setTimeout(() => delete r.dataset.swiped, 250); } }
  };
  root.addEventListener('touchend', end, { passive: true }); root.addEventListener('touchcancel', end, { passive: true });
}

// Показ: ?fooddemo=1 наполняет дневник сразу при открытии приложения, чтобы плитка «Сегодня» и «Питание» говорили одно
try { if (new URLSearchParams(location.search).get('fooddemo') && !foodState().profile) foodDemo(true).catch(() => { }); } catch { }

screen('food', ctx => {
  let wasSetup = null;
  const render = () => {
    const sc = $('.scroll', ctx.el), keep = sc ? sc.scrollTop : 0, setup = isSetup();
    ctx.el.innerHTML = setup ? dayView() : intro();
    const n = $('.scroll', ctx.el); if (n && wasSetup === setup) n.scrollTop = keep;
    wasSetup = setup; fillPhotos(ctx.el);
    if (setup) first = false;
  };
  render();
  const off = foodSub(render), offStore = store.sub(() => { if (ctx.el.isConnected && $('.fd-acc,.fd-lock,.fd-intro', ctx.el)) render(); });
  const add = (mode, extra = {}) => {
    if ((mode === 'photo' || mode === 'text' || mode === 'label') && !canAI()) { haptic('warning'); return openPaywall(mode); }
    haptic('medium'); return call('./food-add.js', 'openAdd', { mode, date: sel, ...extra });
  };
  const del = id => {
    const gone = removeEntry(sel, id), day = sel; if (!gone) return;
    toast('Запись удалена', { action: { label: 'Вернуть', fn: () => foodSet(s => { (s.days[day] ||= { items: [], water: 0 }).items.push(gone); }) } });
  };
  wireSwipe(ctx.el, del);
  ctx.acts({
    quiz: () => { haptic('medium'); openQuiz(); },
    day: b => { if (b.dataset.d === sel) return; haptic('select'); sel = b.dataset.d; render(); },
    week: b => { if (!b.dataset.d || b.classList.contains('is-off')) return; haptic('select'); sel = b.dataset.d; render(); },
    photo: () => add('photo'), search: () => add('search'), barcode: () => add('barcode'), text: () => add('text'),
    addto: b => add('search', { meal: b.dataset.meal }),
    repeat: b => { const n = copyMeal(addDays(toDate(sel), -1), sel, b.dataset.meal); if (n) { haptic('success'); toast(`${mealLabel(b.dataset.meal)}: повторили вчерашнее`, { icon: icon('check') }); } },
    entry: b => { if (b.closest('.fd-e-wrap')?.dataset.swiped) return; haptic('light'); import('./food-add.js').then(m => (m.openEntry ? m.openEntry(sel, b.dataset.id) : toast('Правка записи ещё собирается'))).catch(() => toast('Правка записи ещё собирается')); },
    water: b => { const ml = +b.dataset.ml || 0; if (!ml) return; haptic(ml > 0 ? 'light' : 'select'); addWater(ml, sel); },
    stats: () => nav.push('food-stats'), plan: () => nav.push('food-plan'),
    see: () => openPaywall('see'), open: () => openPaywall('expired'),
  });
  return {
    show() { if (sel && sel !== todayKey() && !dayOf(sel).items.length) sel = todayKey(); render(); },
    again() { if (sel !== todayKey()) { sel = todayKey(); render(); } },
    destroy() { off(); offStore(); },
  };
});
route('food', () => { nav.popToRoot(); return nav.tab('food'); });
route('food-stats', () => isSetup() ? nav.push('food-stats') : nav.tab('food'));
route('food-plan', () => isSetup() ? nav.push('food-plan') : nav.tab('food'));

/* ───────── лист «Открыть фото и ввод словами»: годовой абонемент, подписка на год, на месяц ───────── */
const WHY = { photo: 'Фото еды сейчас закрыто', text: 'Ввод словами сейчас закрыт', label: 'Разбор этикетки сейчас закрыт', expired: 'Пробные дни закончились', see: 'Что будет после пробных дней' };
const bankOk = () => { try { return (store.get().flags.bank || new URLSearchParams(location.search).get('bank') || 'ok') === 'ok'; } catch { return true; } };
const methodWord = () => { const s = store.get(), c = (s.cards || []).find(x => x.id === s.payMethod); return c ? `картой ${c.brand} ·· ${c.last4}` : 'через СБП'; };
/** Провести оплату подписки: со счёта клуба, если хватает, иначе привычным способом. В макете — запись в истории счёта или платежей. */
async function payFood(plan) {
  await new Promise(r => setTimeout(r, 900));
  const title = `Питание: подписка на ${plan.id === 'year' ? 'год' : 'месяц'}`, t = now().toISOString(), rc = String(100000 + Math.floor(Math.random() * 9e5));
  if (balance() >= plan.price) { store.set(s => { s.account.unshift({ id: 'a' + Math.random().toString(36).slice(2, 9), t, kind: 'spend', title, sub: 'Счётчик калорий', amount: -plan.price, status: 'ok', receipt: rc }); }); return { ok: true, how: 'account' }; }
  if (!bankOk()) return { ok: false };
  store.set(s => { s.payments.unshift({ id: 'p' + Math.random().toString(36).slice(2, 9), t, kind: 'food', title, sub: 'Счётчик калорий', amount: plan.price, method: methodWord().replace(/^картой |^через /, ''), receipt: rc }); });
  return { ok: true, how: 'bank' };
}
export function openPaywall(reason = 'see') {
  const p0 = premium();
  let offer = null, pick = 'club';
  return openSheet({
    detents: ['auto'], className: 'sh-fpay',
    render(ctx) {
      const paint = () => {
        const p = premium(), st = stats(7), n = st.days.reduce((a, d) => a + d.items.length, 0), plans = PLANS(), y = plans.find(x => x.id === 'year'), mo = plans.find(x => x.id === 'month');
        const m = membership(), yearly = p.state === 'included';
        if (!offer && pick === 'club') pick = 'year';
        const recap = n ? `За ${st.logged}${NB}${days(st.logged)} вы записали ${n}${NB}${plural(n, 'приём пищи', 'приёма пищи', 'приёмов пищи')}${st.ok ? `, в норме были ${st.ok}${NB}${days(st.ok)}` : ''}.` : 'Фото, этикетка и описание словами: блюдо само раскладывается на продукты и граммы.';
        const head = yearly ? 'Фото и ввод словами входят в ваш абонемент' : p.state === 'sub' ? 'Подписка работает' : WHY[reason] || WHY.see;
        const card = (id, top, price, per, note, tag) => `<button class="fp-o ${pick === id ? 'is-on' : ''} ${id === 'club' ? 'is-club' : ''}" data-act="pick" data-id="${id}" aria-pressed="${pick === id}"><span class="fp-o-r"><i></i></span><span class="fp-o-t"><b>${T(top)}</b><em>${T(note)}</em></span><span class="fp-o-p"><b class="tnum">${price}</b><em class="tnum">${per}</em></span>${tag ? `<span class="fp-o-tag">${esc(tag)}</span>` : ''}</button>`;
        const clubNote = offer ? (offer.saveYear ? `Счётчик включён на весь срок. Экономия ${rub(offer.saveYear)} за год против вашей оплаты сейчас` : 'Зал на год, и счётчик калорий включён на весь срок') : '';
        const cta = pick === 'club' ? (has('buy') ? 'Выбрать годовой абонемент' : 'Оформить годовой в клубе') : pick === 'year' ? `Оплатить ${rub(y.price)}${balance() >= y.price ? ' со счёта' : ''}` : `Оплатить ${rub(mo.price)}${balance() >= mo.price ? ' со счёта' : ''}`;
        ctx.el.innerHTML = `<div class="sheet-head fp-h"><p class="t-call c-2">${T(yearly || p.state === 'sub' ? 'Питание' : p.state === 'trial' ? `Пробные дни: осталось ${p.daysLeft} из ${p.total}` : 'Питание')}</p><h3 class="t-title2">${T(head)}</h3><p class="t-call c-2 fp-recap">${T(recap)}</p></div>
          <div class="sheet-body fp-b">${yearly ? `<div class="fp-inc">${icon('check-circle-fill')}<span>${T(`Абонемент до ${fmt.dayY(m.end)}: фото, этикетки и описание словами без ограничений.`)}</span></div>` : p.state === 'sub' ? `<div class="fp-inc">${icon('check-circle-fill')}<span>${T(`Подписка на ${p.plan === 'year' ? 'год' : 'месяц'} до ${fmt.dayY(p.until)}.${p.auto ? ' Продлится сама, напомним за 3 дня.' : ' Продление отключено.'}`)}</span></div>` : `
            <div class="fp-os">
              ${offer ? card('club', 'Годовой абонемент', rub(offer.price), `${rub(offer.perMonth)} в месяц`, clubNote, 'зал и питание') : ''}
              ${card('year', 'Подписка на год', rub(y.price), `${rub(y.per)} в месяц`, 'Только счётчик калорий', y.save > 0 ? `−${y.save}${NB}%` : '')}
              ${card('month', 'На месяц', rub(mo.price), 'в месяц', 'Только счётчик калорий', '')}
            </div>
            <p class="t-foot c-3 fp-small">${T(pick === 'club' ? 'Абонемент оформляется как обычно. Счётчик включится сам в день покупки.' : `Оплата ${balance() >= (pick === 'year' ? y.price : mo.price) ? 'со счёта клуба' : methodWord()}. Напомним за 3 дня до продления, отменить можно в один шаг в настройках питания.`)}</p>`}</div>
          <div class="sheet-foot">${yearly || p.state === 'sub' ? `<button class="btn btn-y" data-act="stay">Понятно</button>` : `<button class="btn btn-y" data-act="go">${T(cta)}</button><button class="btn btn-quiet" data-act="stay">${T('Остаться на бесплатном: дневник, поиск и штрихкод')}</button>`}</div>`;
      };
      paint();
      if (p0.state !== 'included' && p0.state !== 'sub') yearOffer().then(o => { if (o && ctx.el.isConnected) { offer = o; pick = 'club'; paint(); ctx.refresh?.(); } }).catch(() => { });
      acts(ctx.el, {
        pick: b => { if (pick === b.dataset.id) return; haptic('select'); pick = b.dataset.id; paint(); ctx.refresh?.({ animate: false }); },
        stay: () => { haptic('light'); ctx.close(); },
        go: async b => {
          if (pick === 'club') { haptic('medium'); ctx.close(); setTimeout(() => go('buy'), 240); return; }
          const plan = PLANS().find(x => x.id === pick); b.setAttribute('aria-disabled', 'true'); b.textContent = 'Оплата…';
          const r = await payFood(plan);
          if (!r.ok) { haptic('warning'); toast('Банк не подтвердил оплату. Деньги не списаны'); paint(); return; }
          subscribe(plan.id); haptic('success'); ctx.close(true);
          toast(typo(`Фото и ввод словами открыты до ${fmt.day(premium().until)}`), { icon: icon('check'), ms: 3200 });
        },
      });
    },
  }).result;
}
route('paywall', r => openPaywall(r || 'see'));

/* ───────── итоги ───────── */
function bodyData() { try { const r = JSON.parse(localStorage.getItem('atletica3.body') || 'null'); return r && Array.isArray(r.w) ? r : null; } catch { return null; } }
const kg1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
// прогноз — от последнего взвешивания и нынешнего темпа, а не от дня анкеты
function fcLine(target) {
  const fc = forecast();
  if (fc) return `<p class="fs-w-eta ${fc.reached ? 'is-done' : ''}">${fc.reached ? `<b>${T('Цель по весу взята')}</b>` : `<b class="tnum">${kg1(fc.weight)} → ${kg1(fc.target)} кг</b><span>${T(fc.eta ? `примерно к ${fmt.dayY(fc.eta)}, если держаться нормы` : `осталось ${kg1(fc.left)} кг`)}</span>`}</p>`;
  return target != null ? `<p class="t-foot c-2 fs-w-eta">${T(`Цель ${kg1(target)} кг`)}</p>` : '';
}
function weightChart() {
  const b = bodyData(), st = foodState(), plan = st.plan, pr = st.profile;
  const w = b ? [...b.w].filter(x => x && x.d && +x.v).sort((a, c) => a.d.localeCompare(c.d)).slice(-40) : [];
  const target = pr?.target || b?.goal?.target || null;
  if (w.length < 2) return `<div class="fs-card"><div class="fs-card-h"><span class="t-head">Вес</span></div><p class="t-call c-2">${T(w.length ? `Сейчас ${String(w[0].v).replace('.', ',')} кг. Запишите вес ещё раз через неделю — появится график.` : 'Запишите вес — увидите, как норма работает на цель.')}</p>${fcLine(null)}<button class="btn btn-ink fs-wbtn" data-act="weight">Записать вес</button></div>`;
  const vs = w.map(x => +x.v), lo = Math.min(...vs, target ?? Infinity) - .6, hi = Math.max(...vs, target ?? -Infinity) + .6, W = 320, H = 120;
  const t0 = +toDate(w[0].d), t1 = Math.max(+toDate(w[w.length - 1].d), t0 + 864e5), X = d => 6 + (W - 12) * (+toDate(d) - t0) / (t1 - t0), Y = v => 8 + (H - 16) * (1 - (v - lo) / (hi - lo));
  const path = w.map((x, i) => `${i ? 'L' : 'M'}${X(x.d).toFixed(1)} ${Y(+x.v).toFixed(1)}`).join(' '), last = w[w.length - 1], diff = +last.v - +w[0].v;
  const one = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace(/,0$/, '');
  return `<div class="fs-card"><div class="fs-card-h"><span class="t-head">Вес</span><span class="t-foot c-2 tnum">${T(`${one(+last.v)} кг, ${diff > 0 ? '+' : diff < 0 ? '−' : ''}${one(Math.abs(diff))} кг за ${fmt.short(w[0].d)} – ${fmt.short(last.d)}`)}</span></div>
    <svg class="fs-wsvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${target != null ? `<line x1="0" x2="${W}" y1="${Y(target).toFixed(1)}" y2="${Y(target).toFixed(1)}" class="fs-w-goal"/>` : ''}<path d="${path}" class="fs-w-line"/><circle cx="${X(last.d).toFixed(1)}" cy="${Y(+last.v).toFixed(1)}" r="4.5" class="fs-w-dot"/></svg>
    ${fcLine(target)}
    <button class="btn btn-ink fs-wbtn" data-act="weight">Записать вес</button></div>`;
}
function statsBody(n) {
  const s = stats(n), plan = foodState().plan || { kcal: 0, p: 0, f: 0, c: 0 }, st = streak();
  // высота столбика — доля нормы именно этого дня (в день тренировки норма выше), черта — 100 %
  const top = Math.max(1.25, ...s.days.map(d => d.pct || 0)), lineAt = (100 / top).toFixed(1);
  const bars = `<div class="fs-bars ${n > 7 ? 'is-month' : ''}"><i class="fs-line" style="bottom:${lineAt}%"><em>норма дня</em></i>${s.days.map(d => `<button class="fs-bar is-${d.status} ${d.today ? 'is-today' : ''}" data-act="bar" data-d="${d.date}" aria-label="${esc(fmt.day(d.date))}: ${d.eaten.kcal} из ${d.target.kcal} ккал"><u style="height:${Math.max(d.items.length ? 3 : 0, (d.pct || 0) / top * 100).toFixed(1)}%"></u>${n <= 7 ? `<span>${WD[(toDate(d.date).getDay() + 6) % 7]}</span>` : (toDate(d.date).getDate() % 5 === 0 || d.today ? `<span>${toDate(d.date).getDate()}</span>` : '<span></span>')}</button>`).join('')}</div>`;
  // сегодняшний день ещё идёт: в счёт попадает, только если норма уже взята или превышена
  const fin = s.days.filter(d => d.items.length && (!d.today || d.status === 'ok' || d.status === 'over')), okN = fin.filter(d => d.status === 'ok').length, overN = fin.filter(d => d.status === 'over').length, lowN = fin.length - okN - overN;
  const avgRow = (k, name, unit) => { const v = s.avg[k], tg = plan[k] || 1, pct = clamp(v / tg, 0, 1.3); return `<div class="fs-avg is-${k}"><span>${name}</span><i><u style="transform:scaleX(${Math.min(1, pct).toFixed(3)})"></u></i><b class="tnum">${num(v)}<small> из ${num(tg)}${unit}</small></b></div>`; };
  const pl = foodState().plan, pr = foodState().profile;
  const how = pl && pl.bmr ? `<div class="group fs-how"><div class="row"><span class="row-main"><span class="row-t">Обмен в покое</span><span class="row-s">${T('По росту, весу, возрасту и полу')}</span></span><span class="row-v tnum">${num(pl.bmr)}</span></div>
      <div class="row"><span class="row-main"><span class="row-t">Расход за день</span><span class="row-s">${T('С работой и тренировками в клубе')}</span></span><span class="row-v tnum">${num(pl.tdee)}</span></div>
      ${pl.delta ? `<div class="row"><span class="row-main"><span class="row-t">${pl.delta < 0 ? 'Дефицит' : 'Избыток'}</span><span class="row-s">${T(`Темп около ${String(pl.pace).replace('.', ',')} кг в неделю`)}</span></span><span class="row-v tnum">${pl.delta < 0 ? '−' : '+'}${num(Math.abs(pl.delta))}</span></div>` : ''}
      <div class="row"><span class="row-main"><span class="row-t">Норма</span><span class="row-s">${T(pl.auto === false ? 'Вы поправили цифры сами' : pl.warn === 'floor' ? 'Ниже этого числа не опускаем' : pl.warn === 'soft' ? 'Темп смягчён: дефицит не больше четверти расхода' : 'Ккал в день')}</span></span><span class="row-v tnum">${num(pl.kcal)}</span></div></div>` : '';
  return `<section class="sec fs-first"><div class="fs-card"><div class="fs-card-h"><span class="t-head">Калории</span><span class="t-foot c-2 tnum" data-barv>${T(s.logged ? `в среднем ${num(s.avg.kcal)} ккал в день` : 'записей пока нет')}</span></div>${bars}</div></section>
    <section class="sec fs-tiles"><div class="fs-tile is-main"><b class="tnum">${okN}<small> из ${fin.length}</small></b><span>${T(`${plural(okN, 'день', 'дня', 'дней')} в норме`)}</span></div><div class="fs-tile"><b class="tnum">${overN}</b><span>перебор</span></div><div class="fs-tile"><b class="tnum">${lowN}</b><span>недобор</span></div></section>
    ${st > 1 ? `<p class="t-foot c-2 fs-streak">${T(`Записываете ${st} ${plural(st, 'день', 'дня', 'дней')} подряд`)}</p>` : ''}
    <section class="sec"><div class="fs-card"><div class="fs-card-h"><span class="t-head">В среднем за день</span><span class="t-foot c-2">${T('по дням с записями')}</span></div>${avgRow('p', 'Белки', ' г')}${avgRow('f', 'Жиры', ' г')}${avgRow('c', 'Углеводы', ' г')}</div></section>
    <section class="sec">${weightChart()}</section>
    ${how ? `<section class="sec"><div class="sec-h"><h2 class="t-head">Как считается норма</h2></div>${how}<p class="t-foot c-3 fs-note">${T('Формула Миффлина — Сан Жеора. Это ориентир для здорового взрослого: при болезни, беременности и для подростков норму подбирает врач.')}</p></section>` : ''}`;
}
screen('food-stats', ctx => {
  let n = 7;
  ctx.el.innerHTML = page({ title: 'Итоги', cls: 'fs', body: `<div class="sec fs-seg"><div data-seg></div></div><div data-body>${statsBody(n)}</div>` });
  const body = $('[data-body]', ctx.el), paint = () => { body.innerHTML = statsBody(n); };
  segmented($('[data-seg]', ctx.el), [{ id: '7', label: 'Неделя' }, { id: '30', label: 'Месяц' }], '7', v => { n = +v; paint(); });
  const off = foodSub(paint);
  ctx.acts({
    weight: () => go('body'),
    bar: b => { haptic('select'); const d = dayOf(b.dataset.d), el = $('[data-barv]', ctx.el); $$('.fs-bar', ctx.el).forEach(x => x.classList.toggle('is-pick', x === b)); if (el) el.textContent = typo(`${fmt.day(d.date)}: ${d.items.length ? `${num(d.eaten.kcal)} из ${num(d.target.kcal)} ккал` : 'без записей'}`); },
  });
  return { show: paint, destroy: off };
});

/* ───────── план и настройки ───────── */
function planBody() {
  const st = foodState(), pl = st.plan || { kcal: 0, p: 0, f: 0, c: 0 }, pr = st.profile || {}, o = st.opts, p = premium(), g = GOALS.find(x => x.id === pr.goal);
  const sumK = pl.p * 4 + pl.f * 9 + pl.c * 4, off = Math.abs(sumK - pl.kcal) > 60;
  const step = (k, name, unit, d) => `<div class="fpn is-${k}"><span class="fpn-n">${name}</span><button data-act="step" data-k="${k}" data-d="${-d}" aria-label="Меньше">${icon('minus')}</button><b class="tnum">${num(pl[k])}<small>${unit}</small></b><button data-act="step" data-k="${k}" data-d="${d}" aria-label="Больше">${icon('plus')}</button></div>`;
  const sw = (k, t, s) => `<div class="row"><span class="row-main"><span class="row-t">${T(t)}</span><span class="row-s">${T(s)}</span></span><button class="sw" role="switch" aria-checked="${!!o[k]}" data-act="opt" data-k="${k}" aria-label="${esc(t)}"></button></div>`;
  const acc = p.state === 'included' ? ['Входит в ваш годовой абонемент', `До ${fmt.dayY(p.until)}`] : p.state === 'sub' ? [`Подписка на ${p.plan === 'year' ? 'год' : 'месяц'}`, `${p.auto ? 'Продлится' : 'Работает до'} ${fmt.dayY(p.until)}`] : p.state === 'trial' ? [`Пробные дни: осталось ${p.daysLeft} из ${p.total}`, 'Потом — годовой абонемент или подписка'] : p.state === 'expired' ? ['Умный ввод закрыт', 'Дневник, поиск и штрихкод работают'] : [`${RULES.foodTrialDays} ${days(RULES.foodTrialDays)} бесплатно`, 'Начнутся с первого фото'];
  return `<section class="sec fpl-first"><div class="sec-h"><h2 class="t-head">Норма на день</h2>${pl.auto === false ? `<button class="more" data-act="recalc">Вернуть расчёт</button>` : ''}</div>
      <div class="fpn-card">${step('kcal', 'Калории', ' ккал', 50)}${step('p', 'Белки', ' г', 5)}${step('f', 'Жиры', ' г', 5)}${step('c', 'Углеводы', ' г', 10)}</div>
      ${off ? `<p class="t-foot c-2 fpn-hint">${T(`Белки, жиры и углеводы дают ${num(sumK)} ккал, а норма ${num(pl.kcal)}. Можно оставить так, можно подровнять.`)}</p>` : ''}
      <div class="group fpl-gap"><button class="row" data-act="quiz"><span class="row-main"><span class="row-t">${T(g ? `Цель: ${g.label.toLowerCase()}` : 'Анкета')}</span><span class="row-s">${T(pr.weight ? `${kg1(pr.weight)} кг${pr.target && pr.goal !== 'keep' ? ` → ${kg1(pr.target)} кг` : ''}, ${pr.trainings || 0} ${plural(pr.trainings || 0, 'тренировка', 'тренировки', 'тренировок')} в неделю` : 'Пройти заново')}</span></span><span class="row-v c-2">Изменить</span>${icon('right', 'row-ch')}</button></div></section>
    <section class="sec"><div class="sec-h"><h2 class="t-head">Как считать</h2></div><div class="group">
      ${sw('burn', 'Учитывать тренировки', o.burn ? (pl.trainAdd ? `В день, когда вы были в зале, норма выше: около ${num(pl.kcal + pl.trainAdd)} ккал` : 'В день, когда вы были в зале, норма выше на сожжённое') : 'Норма одинаковая каждый день: тренировки учтены в среднем за неделю')}
      ${sw('fast', 'Пост: сухур и ифтар', 'Приёмы пищи называются по времени поста')}
      <div class="row"><span class="row-main"><span class="row-t">Стакан воды</span></span><span class="fpl-glass" data-glass></span></div></div></section>
    <section class="sec"><div class="sec-h"><h2 class="t-head">Напоминания</h2></div><div class="group">
      <div class="row"><span class="row-main"><span class="row-t">${T('Напомнить записать еду')}</span><span class="row-s">${T('Напоминания приходят в приложении, установленном из магазина')}</span></span><button class="sw" role="switch" aria-checked="${!!o.remind?.on}" data-act="remind" aria-label="Напоминания"></button></div>
      ${o.remind?.on ? `<div class="row fpl-times">${(o.remind.times || []).map((t, i) => `<label><span>${['Утро', 'День', 'Вечер'][i] || ''}</span><input type="time" value="${esc(t)}" data-time="${i}"></label>`).join('')}</div>` : ''}</div></section>
    <section class="sec"><div class="sec-h"><h2 class="t-head">Доступ</h2></div><div class="group">
      <button class="row" data-act="see"><span class="row-main"><span class="row-t">${T(acc[0])}</span><span class="row-s">${T(acc[1])}</span></span>${icon('right', 'row-ch')}</button>
      ${p.state === 'sub' && p.auto ? `<button class="row" data-act="cancel"><span class="row-main"><span class="row-t">Отменить продление</span><span class="row-s">${T(`Подписка доработает до ${fmt.day(p.until)}`)}</span></span></button>` : ''}</div></section>
    <section class="sec"><div class="group"><button class="row is-danger" data-act="reset"><span class="row-main"><span class="row-t">Начать заново</span><span class="row-s">${T('Стереть анкету и дневник питания на этом телефоне')}</span></span></button></div>
      <p class="t-foot c-3 fs-note">${T('Калории по фото — оценка: масло, соус и размер порции камера видит не всегда. Цифры блюда можно поправить.')}</p></section>`;
}
screen('food-plan', ctx => {
  ctx.el.innerHTML = page({ title: 'План питания', cls: 'fpl', body: `<div data-body></div>` });
  const body = $('[data-body]', ctx.el);
  const paint = () => {
    const sc = ctx.scroller(), keep = sc ? sc.scrollTop : 0;
    body.innerHTML = planBody(); if (sc) sc.scrollTop = keep;
    const gl = $('[data-glass]', ctx.el); if (gl) segmented(gl, [{ id: '200', label: '200' }, { id: '250', label: '250' }, { id: '330', label: '330' }], String(foodState().opts.glass || 250), v => setOpt('glass', +v));
  };
  paint();
  let mute = false; const off = foodSub(() => { if (!mute) paint(); });
  ctx.el.addEventListener('change', e => { const i = e.target.closest('[data-time]'); if (!i) return; mute = true; foodSet(s => { s.opts.remind.times[+i.dataset.time] = i.value; }); mute = false; });
  ctx.acts({
    step: b => { const k = b.dataset.k, d = +b.dataset.d, pl = foodState().plan, v = Math.max(k === 'kcal' ? 1000 : 10, (pl[k] || 0) + d); haptic('select'); setPlan({ [k]: v }); },
    recalc: () => { haptic('light'); recalcPlan(); toast('Норма снова по анкете'); },
    quiz: () => openQuiz({ edit: true }),
    opt: b => { haptic('select'); setOpt(b.dataset.k, !foodState().opts[b.dataset.k]); },
    remind: () => { haptic('select'); foodSet(s => { s.opts.remind = { ...s.opts.remind, on: !s.opts.remind?.on }; }); },
    see: () => openPaywall('see'),
    cancel: async () => { const r = await actionSheet({ title: 'Отменить продление?', note: typo(`Фото и ввод словами останутся до ${fmt.day(premium().until)}, дальше деньги не спишутся.`), items: [{ id: 'yes', title: 'Отменить продление', danger: true }], cancel: 'Оставить' }); if (r === 'yes') { cancelSub(); toast('Продление отключено'); } },
    reset: async () => { const r = await actionSheet({ title: 'Стереть питание?', note: typo('Анкета, норма и дневник на этом телефоне удалятся. Подписка и пробные дни не возвращаются.'), items: [{ id: 'yes', title: 'Стереть и начать заново', danger: true }] }); if (r === 'yes') { const keep = { ...foodState().premium }; foodReset(); foodSet(s => { s.premium = keep; s.demo = 'off'; }); nav.back(); toast('Питание очищено'); } },
  });
  return { show: paint, destroy: off };
});
