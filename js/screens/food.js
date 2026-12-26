// «Питание»: день (шар калорий, БЖУ, приёмы пищи строками, вода), итоги, норма и настройки, лист оплаты ввода по фото. Тренер — food-coach.js.
// Экран ничего не считает сам: норма, дневник и доступ — в data/food.js, цены и сроки — в rules.js.
// Объявлено: screen('food') — корень вкладки; screen('food-stats'), screen('food-plan'); route('food'), route('food-stats'), route('food-plan');
// export openPaywall(reason) — лист с тремя вариантами (reason: 'photo' | 'text' | 'label' | 'expired' | 'see').
// Камера, разбор блюда и правка записи — food-add.js (openAdd, openEntry); анкета — food-quiz.js (openQuiz).
import { screen, nav } from '../core/nav.js';
import { route, go } from './routes.js';
import { $, $$, esc, num, rub, plural, typo, fmt, iso, addDays, toDate, acts } from '../core/dom.js';
import { page, icon, segmented, photo, smooth } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast, actionSheet } from '../core/sheet.js';
import { store, now, membership, balance } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { has } from '../data/features.js';
import { foodState, foodSub, foodSet, foodReset, isSetup, dayOf, weekOf, stats, streak, forecast, lastWeight, premium, canAI, subscribe, cancelSub, PLANS, yearOffer, copyMeal, removeEntry, addWater, setOpt, setPlan, recalcPlan, fillPhotos, foodDemo, GOALS, mealNow, normOf, coach, takeNorm } from '../data/food.js';
import { coachFace } from '../data/coach.js';
import { macros, dayBars, normEditor, MACRO } from './food-kit.js';
import { orbHtml, wireOrb } from './orb.js';
import { openShare } from './food-coach.js';

const T = s => esc(typo(s));
const NB = ' ';
const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const days = n => plural(n, 'день', 'дня', 'дней');
const todayKey = () => iso(now());
/* значков камеры и штрихкода в наборе нет: свои, в той же манере (Phosphor, 256) */
const IC = {
  camera: '<svg class="ic" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M208,56H180.28L166.65,35.56A8,8,0,0,0,160,32H96a8,8,0,0,0-6.65,3.56L75.71,56H48A24,24,0,0,0,24,80V192a24,24,0,0,0,24,24H208a24,24,0,0,0,24-24V80A24,24,0,0,0,208,56Zm8,136a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V80a8,8,0,0,1,8-8H80a8,8,0,0,0,6.66-3.56L100.28,48h55.43l13.63,20.44A8,8,0,0,0,176,72h32a8,8,0,0,1,8,8ZM128,88a44,44,0,1,0,44,44A44.05,44.05,0,0,0,128,88Zm0,72a28,28,0,1,1,28-28A28,28,0,0,1,128,160Z"/></svg>',
  barcode: '<svg class="ic" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="M232,48V88a8,8,0,0,1-16,0V56H184a8,8,0,0,1,0-16h40A8,8,0,0,1,232,48ZM72,200H40V168a8,8,0,0,0-16,0v40a8,8,0,0,0,8,8H72a8,8,0,0,0,0-16Zm152-40a8,8,0,0,0-8,8v32H184a8,8,0,0,0,0,16h40a8,8,0,0,0,8-8V168A8,8,0,0,0,224,160ZM32,96a8,8,0,0,0,8-8V56H72a8,8,0,0,0,0-16H32a8,8,0,0,0-8,8V88A8,8,0,0,0,32,96ZM80,80a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,80,80Zm104,88V88a8,8,0,0,0-16,0v80a8,8,0,0,0,16,0ZM144,80a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,144,80Zm-32,0a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,112,80Z"/></svg>',
};
const call = (file, fn, arg) => import(file).then(m => (m[fn] ? m[fn](arg) : toast('Этот шаг ещё собирается'))).catch(e => { console.warn(e); toast('Этот шаг ещё собирается'); });
const openQuiz = o => call('./food-quiz.js', 'openQuiz', o || {});

/* ───────── приглашение: счётчик ещё не настроен ───────── */
function intro() {
  const p = premium(), n = RULES.foodTrialDays;
  return `<div class="scroll fd fd-intro glow">
    <header class="fd-top"><h1 class="t-title">Питание</h1></header>
    <div class="fd-in-orb">${orbHtml({ pct: .58, inner: `<span class="fd-in-ic">${IC.camera}</span>` })}</div>
    <div class="fd-in-t"><h2>${T('Сфотографируйте тарелку')}</h2><p>${T('Калории, белки, жиры и углеводы посчитаются сами')}</p></div>
  </div>
  <div class="fd-start"><button class="btn btn-y" data-act="quiz">Начать</button><p class="t-foot c-3">${T(p.state === 'included' ? 'Входит в ваш абонемент' : `${n} ${days(n)} бесплатно`)}</p></div>`;
}

/* ───────── день ───────── */
let sel = null;            // выбранный день, 'YYYY-MM-DD'
let first = true;
let flip = false;          // касание шара: «осталось» ↔ «съедено»
/** Недели листаются пальцем. Точка под числом: жёлтая — день в норме, чёрная — перебор, серая — записи есть */
function weekStrip() {
  const st = foodState(), t = todayKey(), keys = Object.keys(st.days).filter(k => (st.days[k].items || []).length).sort(), mon = d => addDays(toDate(d), -((toDate(d).getDay() + 6) % 7));
  const from = keys[0] && keys[0] < t ? mon(keys[0]) : mon(t), n = Math.min(12, Math.round((+mon(t) - +from) / 6048e5) + 1);
  return `<div class="fd-weeks" data-weeks data-scroll>${Array.from({ length: n }, (_, i) => weekOf(iso(addDays(mon(t), -7 * (n - 1 - i))))).map(w => `<div class="fd-week">${w.map(d => `<button class="fd-d is-${d.status} ${d.date === sel ? 'is-on' : ''} ${d.today ? 'is-today' : ''}" data-act="day" data-d="${d.date}" ${d.future ? 'disabled' : ''} aria-label="${esc(fmt.day(d.date))}"><span>${WD[d.wd - 1]}</span><b>${toDate(d.date).getDate()}</b><i></i></button>`).join('')}</div>`).join('')}</div>`;
}
const dialText = d => { const over = d.left.kcal < 0; return flip ? [num(d.eaten.kcal), `из ${num(d.target.kcal)} ккал`] : [num(Math.abs(d.left.kcal)), over ? 'ккал сверх' : d.today ? 'ккал осталось' : 'ккал не добрали']; };
function hero(d) {
  const [a, b] = dialText(d), by = foodState().plan?.by, face = by && coachFace(by);
  return `<section class="fd-hero" data-hero>
      <button class="fd-orb" data-act="flip" aria-label="${esc(`Съедено ${d.eaten.kcal} из ${d.target.kcal} ккал`)}">${orbHtml({ pct: d.pct, over: d.left.kcal < 0, inner: `<b data-dn>${a}</b><span data-du>${b}</span>` })}</button>
      <div class="fd-side">${macros(d.eaten, d.target)}</div>
    </section>
    ${by || d.burned ? `<div class="fd-chips">${by ? `<button class="pill" data-act="plan">${face ? photo(face, by.name) : icon('user')}Норма тренера</button>` : ''}${d.burned ? `<button class="pill" data-act="plan">${icon('barbell')}<span>+${num(d.burned)} за тренировку</span></button>` : ''}</div>` : ''}`;
}
const thumbs = m => { const ph = m.items.filter(x => x.photo).slice(0, 1); return ph.length ? `<span class="fd-ml-ph"><img alt="" ${String(ph[0].photo).startsWith('p:') ? `data-photo="${esc(ph[0].photo)}"` : `src="${esc(ph[0].photo)}"`}></span>` : ''; };
/** Приём пищи — одна строка: название, что съедено, калории. Блюда, правка и удаление — в листе по касанию */
function mealsBlock(d) {
  const y = d.today ? dayOf(addDays(toDate(d.date), -1)) : null, nowId = d.today ? mealNow() : '';
  return `<section class="sec fd-meals"><div class="group">${d.byMeal.map(m => {
    const full = m.items.length, ym = !full && m.id === nowId && y?.byMeal.find(a => a.id === m.id);
    return `<div class="fd-ml ${full ? '' : 'is-empty'}"><button class="fd-ml-b" data-act="meal" data-meal="${m.id}">${thumbs(m)}<span class="fd-ml-t"><b>${esc(m.label)}</b>${full ? `<em>${esc(m.items.map((x, i) => (i ? x.name.charAt(0).toLowerCase() + x.name.slice(1) : x.name)).join(', '))}</em>` : ''}</span>${full ? `<span class="fd-ml-k tnum">${num(m.kcal)}</span>` : ''}</button>${ym && ym.items.length ? `<button class="fd-ml-r" data-act="repeat" data-meal="${m.id}">Как вчера</button>` : ''}<button class="fd-ml-a" data-act="addto" data-meal="${m.id}" aria-label="Добавить: ${esc(m.label)}">${icon('plus')}</button></div>`;
  }).join('')}</div></section>`;
}
function water(d) {
  const o = foodState().opts, goal = o.waterGoal || 2000, pct = clamp(d.water / goal, 0, 1);
  return `<section class="sec fd-wat-sec"><div class="fd-wat" style="--w:${(pct * 100).toFixed(1)}%"><i class="fd-wat-f" aria-hidden="true"></i><button class="fd-ml-b" data-act="water" aria-label="Вода"><span class="fd-ml-t"><b>Вода</b></span><span class="fd-ml-k tnum">${d.water ? `${(d.water / 1000).toFixed(2).replace(/0$/, '').replace('.', ',')} л` : ''}</span></button><button class="fd-ml-a" data-act="glass" aria-label="Добавить стакан ${o.glass || 250} мл">${icon('plus')}</button></div></section>`;
}
function accessLine() {
  const p = premium();
  if (p.state === 'expired') return `<section class="sec fd-acc-sec"><button class="fd-acc" data-act="open">${icon('lock')}<span>${T('Открыть ввод по фото')}</span>${icon('right', 'row-ch')}</button></section>`;
  if (p.state === 'trial' && p.daysLeft <= 3) return `<section class="sec fd-acc-sec"><button class="fd-acc" data-act="see">${icon('gift')}<span>${T(p.daysLeft <= 1 ? 'Последний бесплатный день' : `Бесплатно ещё ${p.daysLeft} ${days(p.daysLeft)}`)}</span>${icon('right', 'row-ch')}</button></section>`;
  return '';
}
const dayTitle = k => (k === todayKey() ? 'Сегодня' : k === iso(addDays(now(), -1)) ? 'Вчера' : fmt.day(k));
function dayView() {
  const t = todayKey(); if (!sel || sel > t) sel = t;
  const d = dayOf(sel);
  return `<div class="scroll fd glow">
    <header class="fd-top"><h1 class="t-title">${esc(sel === t ? 'Питание' : dayTitle(sel))}</h1><span class="bar-sp"></span>
      <button class="ibtn" data-act="stats" aria-label="Итоги">${icon('trend')}</button>
      <button class="ibtn" data-act="plan" aria-label="Норма и настройки">${icon('gear')}</button></header>
    ${weekStrip()}
    ${hero(d)}
    <div class="fd-cap"><button class="btn btn-y" data-act="photo">${IC.camera}<span>Фото еды</span></button><button class="fd-more glass" data-act="more" aria-label="Другие способы">${icon('plus')}</button></div>
    ${accessLine()}
    ${mealsBlock(d)}
    ${water(d)}
  </div>`;
}

/* ───────── лист приёма пищи: блюда, правка по касанию, удаление смахиванием ───────── */
const SRC_IC = { bar: 'glass' };
function entry(x) {
  const ph = x.photo ? `<img alt="" ${String(x.photo).startsWith('p:') ? `data-photo="${esc(x.photo)}"` : `src="${esc(x.photo)}"`}>` : '';
  return `<div class="fd-e-wrap" data-id="${esc(x.id)}"><span class="fd-e-del">${icon('trash')}</span><button class="fd-e" data-act="entry" data-id="${esc(x.id)}">
      ${ph ? `<span class="fd-ml-ph">${ph}</span>` : SRC_IC[x.src] ? `<span class="fd-ml-ph is-ic">${icon(SRC_IC[x.src])}</span>` : ''}<span class="fd-e-t"><b>${esc(x.name)}</b>${x.grams ? `<em class="tnum">${num(x.grams)}${NB}г</em>` : ''}</span><span class="fd-ml-k tnum">${num(x.kcal)}</span></button></div>`;
}
function openMeal(date, mealId, { add, del }) {
  openSheet({
    detents: ['auto'], className: 'sh-meal',
    render(c) {
      let offSwipe = null;
      const paint = () => {
        const m = dayOf(date).byMeal.find(x => x.id === mealId); if (!m || !m.items.length) { c.close(); return; }
        const s = m.items.reduce((a, x) => ({ p: a.p + (x.p || 0), f: a.f + (x.f || 0), c: a.c + (x.c || 0) }), { p: 0, f: 0, c: 0 });
        c.el.innerHTML = `<div class="sheet-head fd-sh-h"><h3 class="t-title2">${esc(m.label)}</h3><div class="lead-n">${num(m.kcal)}<small>ккал</small></div><p class="fd-sh-m tnum">${MACRO.map(([k, n]) => `<span class="is-${k}">${n} <b>${num(s[k])}</b></span>`).join('')}</p></div>
          <div class="sheet-body"><div class="group fd-es">${m.items.map(entry).join('')}</div></div>
          <div class="sheet-foot"><button class="btn btn-y" data-act="more">${icon('plus')}Добавить</button></div>`;
        fillPhotos(c.el); offSwipe?.(); offSwipe = wireSwipe(c.el, id => del(id, date));
      };
      paint(); const off = foodSub(() => { if (!c.el.isConnected) return; paint(); c.refresh?.(); });
      acts(c.el, {
        entry: b => { if (b.closest('.fd-e-wrap')?.dataset.swiped) return; haptic('light'); c.close(); import('./food-add.js').then(m => m.openEntry(date, b.dataset.id)).catch(() => toast('Не открылось. Попробуйте ещё раз')); },
        more: () => { c.close(); add('search', { meal: mealId }); },
      });
      return () => { off(); offSwipe?.(); };
    },
  });
}
function openWater(date) {
  openSheet({
    detents: ['auto'], className: 'sh-water',
    render(c) {
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-title2">Вода</h3></div><div class="sheet-body"><div class="fd-wt"><button class="ne-b" data-act="less" aria-label="Меньше">${icon('minus')}</button><div class="lead-n"><span class="tnum" data-ml></span><small>мл</small></div><button class="ne-b" data-act="plus" aria-label="Больше">${icon('plus')}</button></div><p class="fd-wt-l">Стакан</p><div data-seg></div></div>`;
      const paint = () => { $('[data-ml]', c.el).textContent = num(dayOf(date).water); };
      paint(); const off = foodSub(paint), g = () => foodState().opts.glass || 250;
      segmented($('[data-seg]', c.el), [200, 250, 330, 500].map(v => ({ id: String(v), label: `${v} мл` })), String(g()), v => setOpt('glass', +v));
      acts(c.el, { less: () => { haptic('select'); addWater(-g(), date); }, plus: () => { haptic('light'); addWater(g(), date); } });
      return off;
    },
  });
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
  return () => { };
}

// Показ: ?fooddemo=1 наполняет дневник сразу при открытии приложения, чтобы плитка «Сегодня» и «Питание» говорили одно
try { if (new URLSearchParams(location.search).get('fooddemo') && !foodState().profile) foodDemo(true).catch(() => { }); } catch { }

screen('food', ctx => {
  let wasSetup = null, ball = null;
  const render = () => {
    const sc = $('.scroll', ctx.el), keep = sc ? sc.scrollTop : 0, setup = isSetup();
    ball?.off(); ctx.el.innerHTML = setup ? dayView() : intro();
    const n = $('.scroll', ctx.el); if (n && wasSetup === setup) n.scrollTop = keep;
    ball = wireOrb(ctx.el, { from: first || !setup ? 'zero' : 'last' });
    const wk = $('[data-weeks]', ctx.el), on = wk && $('.fd-d.is-on', wk); if (on) wk.scrollLeft = on.closest('.fd-week').offsetLeft;
    wasSetup = setup; fillPhotos(ctx.el);
    if (setup) first = false;
  };
  render();
  const off = foodSub(render), offStore = store.sub(() => { if (ctx.el.isConnected && $('.fd-acc,.fd-intro', ctx.el)) render(); });
  const add = (mode, extra = {}) => {
    if ((mode === 'photo' || mode === 'text' || mode === 'label') && !canAI()) { haptic('warning'); return openPaywall(mode); }
    haptic('medium'); return call('./food-add.js', 'openAdd', { mode, date: sel, ...extra });
  };
  const del = (id, day = sel) => {
    const gone = removeEntry(day, id); if (!gone) return;
    toast('Запись удалена', { action: { label: 'Вернуть', fn: () => foodSet(s => { (s.days[day] ||= { items: [], water: 0 }).items.push(gone); }) } });
  };
  const pick = k => { if (!k || k === sel || k > todayKey()) return; haptic('select'); sel = k; render(); };
  // смахнуть шар и БЖУ вбок — соседний день
  let x0 = null, y0 = 0;
  ctx.el.addEventListener('touchstart', e => { x0 = e.target.closest('[data-hero]') && e.touches.length === 1 ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; }, { passive: true });
  ctx.el.addEventListener('touchend', e => { if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0; x0 = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(t.clientY - y0) * 1.6) pick(iso(addDays(toDate(sel), dx > 0 ? -1 : 1))); }, { passive: true });
  ctx.acts({
    quiz: () => { haptic('medium'); openQuiz(); },
    day: b => pick(b.dataset.d),
    flip: () => { flip = !flip; haptic('light'); const [a, b] = dialText(dayOf(sel)); $('[data-dn]', ctx.el).textContent = a; $('[data-du]', ctx.el).textContent = b; },
    photo: () => add('photo'),
    more: async () => {
      haptic('light'); const y = dayOf(addDays(toDate(sel), -1)), empty = !dayOf(sel).items.length && y.items.length;
      const r = await actionSheet({ items: [{ id: 'search', title: 'Найти в базе', icon: 'search' }, { id: 'barcode', title: 'Штрихкод', icon: `<span class="row-ic">${IC.barcode}</span>` }, { id: 'text', title: 'Сказать словами', icon: 'mic' }, { id: 'label', title: 'Снять этикетку', icon: 'doc' }, ...(empty ? [{ id: 'yday', title: 'Повторить вчерашний день', icon: 'refresh' }] : [])] });
      if (r === 'yday') { copyMeal(addDays(toDate(sel), -1), sel); haptic('success'); } else if (r) add(r);
    },
    meal: b => { const id = b.dataset.meal, m = dayOf(sel).byMeal.find(x => x.id === id); if (!m?.items.length) return add('search', { meal: id }); haptic('light'); openMeal(sel, id, { add, del }); },
    addto: b => add('search', { meal: b.dataset.meal }),
    repeat: b => { if (copyMeal(addDays(toDate(sel), -1), sel, b.dataset.meal)) haptic('success'); },
    water: () => { haptic('light'); openWater(sel); }, glass: () => { haptic('light'); addWater(foodState().opts.glass || 250, sel); },
    stats: () => nav.push('food-stats'), plan: () => nav.push('food-plan'),
    see: () => openPaywall('see'), open: () => openPaywall('expired'),
  });
  return {
    show() { if (sel && sel !== todayKey() && !dayOf(sel).items.length) sel = todayKey(); render(); },
    again() { if (sel !== todayKey()) { sel = todayKey(); render(); } else $('.scroll', ctx.el)?.scrollTo({ top: 0, behavior: 'smooth' }); },
    destroy() { off(); offStore(); ball?.off(); },
  };
});
route('food', () => { nav.popToRoot(); return nav.tab('food'); });
route('food-stats', () => isSetup() ? nav.push('food-stats') : nav.tab('food'));
route('food-plan', () => isSetup() ? nav.push('food-plan') : nav.tab('food'));

/* ───────── лист «Открыть фото и ввод словами»: годовой абонемент, подписка на год, на месяц ───────── */
const WHY = { photo: 'Фото еды сейчас закрыто', text: 'Ввод словами сейчас закрыт', label: 'Разбор этикетки сейчас закрыт', expired: 'Бесплатные дни закончились', see: 'Когда закончатся бесплатные дни' };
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
  let offer = null, pick = 'year';
  return openSheet({
    detents: ['auto'], className: 'sh-fpay',
    render(ctx) {
      const paint = () => {
        const p = premium(), plans = PLANS(), y = plans.find(x => x.id === 'year'), mo = plans.find(x => x.id === 'month');
        const m = membership(), yearly = p.state === 'included';
        const head = yearly ? 'Входит в ваш абонемент' : p.state === 'sub' ? 'Подписка работает' : WHY[reason] || WHY.see;
        const card = (id, top, price, note, tag) => `<button class="fp-o ${pick === id ? 'is-on' : ''}" data-act="pick" data-id="${id}" aria-pressed="${pick === id}"><span class="fp-o-t"><b>${T(top)}${tag ? `<i>${esc(tag)}</i>` : ''}</b>${note ? `<em>${T(note)}</em>` : ''}</span><span class="fp-o-p tnum">${price}</span></button>`;
        const cta = pick === 'club' ? (has('buy') ? 'Выбрать абонемент' : 'Оформить в клубе') : `Оплатить ${rub(pick === 'year' ? y.price : mo.price)}`;
        const okay = t => `<div class="fp-inc">${icon('check-circle-fill')}<span>${T(t)}</span></div>`;
        ctx.el.innerHTML = `<div class="sheet-head fp-h"><h3 class="t-title2">${T(head)}</h3></div>
          <div class="sheet-body fp-b">${yearly ? okay(`Фото и ввод словами без ограничений до ${fmt.dayY(m.end)}`) : p.state === 'sub' ? okay(`Подписка до ${fmt.dayY(p.until)}${p.auto ? ', продлится сама' : ', продление отключено'}`) : `
            <div class="fp-os">
              ${offer ? card('club', 'Годовой абонемент в зал', rub(offer.price), 'Питание уже внутри', '') : ''}
              ${card('year', 'Год', rub(y.price), `${rub(y.per)} в месяц`, y.save > 0 ? `−${y.save}${NB}%` : '')}
              ${card('month', 'Месяц', rub(mo.price), '', '')}
            </div>
            ${pick === 'club' ? '' : `<p class="t-foot c-3 fp-small">${T(`Оплата ${balance() >= (pick === 'year' ? y.price : mo.price) ? 'со счёта клуба' : methodWord()}. Продление отключается в настройках, напомним за 3 дня.`)}</p>`}`}</div>
          <div class="sheet-foot">${yearly || p.state === 'sub' ? `<button class="btn btn-y" data-act="stay">Понятно</button>` : `<button class="btn btn-y" data-act="go">${T(cta)}</button><button class="btn btn-quiet" data-act="stay">${T('Остаться бесплатно')}</button>`}</div>`;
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
/** Вес: крупно последнее, тихо — изменение и цель, линия, запись в одно касание */
function weightBlock() {
  const b = bodyData(), st = foodState(), pr = st.profile, w = b ? [...b.w].filter(x => x && x.d && +x.v).sort((a, c) => a.d.localeCompare(c.d)).slice(-40) : [], fc = forecast(), target = pr?.target || b?.goal?.target || null;
  const lw = lastWeight(), head = `<div class="fs-h"><div class="lead-n">${lw?.v ? kg1(lw.v) : '—'}<small>кг</small></div><button class="pill" data-act="weight">${icon('plus')}Записать</button></div>`;
  const say = fc?.reached ? 'Цель взята' : fc?.eta ? `${kg1(fc.target)} кг примерно к ${fmt.day(fc.eta)}` : target ? `Цель ${kg1(target)} кг` : '';
  if (w.length < 2) return `<section class="sec"><h2 class="t-head">Вес</h2><div class="fs-card">${head}${say ? `<p class="fs-say">${T(say)}</p>` : ''}</div></section>`;
  const vs = w.map(x => +x.v), lo = Math.min(...vs, target ?? Infinity) - .6, hi = Math.max(...vs, target ?? -Infinity) + .6, W = 320, H = 110, t0 = +toDate(w[0].d), t1 = Math.max(+toDate(w[w.length - 1].d), t0 + 864e5);
  const X = d => 4 + (W - 10) * (+toDate(d) - t0) / (t1 - t0), Y = v => 6 + (H - 12) * (1 - (v - lo) / (hi - lo)), pts = w.map(x => [X(x.d), Y(+x.v)]), last = pts[pts.length - 1], line = smooth(pts, .16);
  return `<section class="sec"><h2 class="t-head">Вес</h2><div class="fs-card">${head}${say ? `<p class="fs-say">${T(say)}</p>` : ''}
    <div class="fs-wg"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${line}L${last[0].toFixed(1)},${H}L${pts[0][0].toFixed(1)},${H}Z" class="fs-w-area"/>${target != null ? `<line x1="0" x2="${W}" y1="${Y(target).toFixed(1)}" y2="${Y(target).toFixed(1)}" class="fs-w-goal"/>` : ''}<path d="${line}" class="fs-w-line"/></svg><i style="left:${(last[0] / W * 100).toFixed(2)}%;top:${(last[1] / H * 100).toFixed(2)}%"></i></div></div></section>`;
}
let pickBar = '';
function statsBody(n) {
  const s = stats(n), pl = foodState().plan || { kcal: 0, p: 0, f: 0, c: 0 }, st = streak();
  const keys = Object.keys(foodState().days).filter(k => (foodState().days[k].items || []).length).sort(), days0 = n > 7 && keys[0] ? s.days.filter(d => d.date >= keys[0]) : s.days, ds = days0.length < 7 ? s.days.slice(-7) : days0;   // месяц без пустого хвоста до первой записи
  const every = ds.length > 20 ? 7 : ds.length > 12 ? 3 : 1;
  const bars = dayBars(ds.map((d, i) => ({ ...d, label: ds.length <= 7 ? WD[(toDate(d.date).getDay() + 6) % 7] : (ds.length - 1 - i) % every === 0 ? String(toDate(d.date).getDate()) : '', aria: `${fmt.day(d.date)}: ${d.eaten.kcal} из ${d.target.kcal} ккал` })), { sel: pickBar, dense: ds.length > 10 });
  const fin = s.days.filter(d => d.items.length && (!d.today || d.status === 'ok' || d.status === 'over')), okN = fin.filter(d => d.status === 'ok').length, one = pickBar && s.days.find(d => d.date === pickBar);
  const lead = one ? [one.eaten.kcal, dayTitle(one.date).toLowerCase()] : [s.avg.kcal, 'в среднем'], eat = one ? one.eaten : s.avg, tg = one ? one.target : pl;
  return `<section class="sec fs-first"><div class="fs-card">
      <div class="fs-h"><div class="lead-n">${num(lead[0])}<small>ккал</small></div><span class="fs-lab">${esc(lead[1])}</span></div>${bars}<div class="fs-mx">${macros(eat, tg)}</div></div></section>
    <section class="sec"><div class="fs-two"><div><b class="tnum">${okN}<small> из ${fin.length}</small></b><span>${plural(fin.length, 'день', 'дня', 'дней') === 'день' && fin.length === 1 ? 'день в норме' : 'дней в норме'}</span></div><div><b class="tnum">${st}</b><span>${plural(st, 'день', 'дня', 'дней')} подряд</span></div></div></section>
    ${weightBlock()}
    <section class="sec"><div class="group"><button class="row has-ic" data-act="coach"><span class="row-ic">${icon('share')}</span><span class="row-main"><span class="row-t">Показать тренеру</span></span>${icon('right', 'row-ch')}</button></div></section>`;
}
screen('food-stats', ctx => {
  let n = 7; pickBar = '';
  ctx.el.innerHTML = page({ title: 'Итоги', cls: 'fs', body: `<div class="sec fs-seg"><div data-seg></div></div><div data-body>${statsBody(n)}</div>` });
  const body = $('[data-body]', ctx.el), paint = () => { body.innerHTML = statsBody(n); };
  segmented($('[data-seg]', ctx.el), [{ id: '7', label: 'Неделя' }, { id: '30', label: 'Месяц' }], '7', v => { n = +v; pickBar = ''; paint(); });
  const off = foodSub(paint);
  ctx.acts({
    weight: () => go('body'), coach: () => openShare(),
    bar: b => { haptic('select'); pickBar = pickBar === b.dataset.d || b.classList.contains('is-none') ? '' : b.dataset.d; paint(); },
  });
  return { show: paint, destroy: off };
});

/* ───────── норма и настройки ───────── */
function howSheet() {
  const pl = foodState().plan || {}, by = pl.by, r = (t, v) => `<div class="row"><span class="row-main"><span class="row-t">${T(t)}</span></span><span class="row-v tnum">${v}</span></div>`;
  openSheet({ detents: ['auto'], render(c) {
    c.el.innerHTML = `<div class="sheet-head"><h3 class="t-title2">${T('Как посчитали')}</h3></div><div class="sheet-body">${pl.bmr ? `<div class="group">${r('Тело в покое', num(pl.bmr))}${r('Работа и движение', `+${num(pl.tdee - pl.bmr)}`)}${pl.delta ? r(pl.delta < 0 ? 'Чтобы худеть' : 'Чтобы набирать', `${pl.delta < 0 ? '−' : '+'}${num(Math.abs(pl.delta))}`) : ''}${r(by ? 'По расчёту' : pl.auto === false ? 'По расчёту' : 'Норма', `${num(Math.round((pl.tdee + pl.delta) / 10) * 10)} ккал`)}${by || pl.auto === false ? r(by ? 'Поставил тренер' : 'Ваша норма', `${num(pl.kcal)} ккал`) : ''}</div>` : ''}
      <p class="t-foot c-3 fs-note">${T(`${pl.warn === 'floor' ? 'Ниже безопасного минимума норму не опускаем. ' : pl.warn === 'soft' ? 'Темп смягчён: слишком большой дефицит вредит. ' : ''}Формула Миффлина — Сан Жеора, для здорового взрослого. При болезни, беременности и до 18 лет норму подбирает врач. Калории по фото — оценка.`)}</p></div><div class="sheet-foot"><button class="btn btn-line" data-act="ok">Понятно</button></div>`;
    return acts(c.el, { ok: () => c.close() });
  } });
}
function accessWord(p) { return p.state === 'included' ? 'В абонементе' : p.state === 'sub' ? `До ${fmt.day(p.until)}` : p.state === 'trial' ? `Ещё ${p.daysLeft} ${days(p.daysLeft)}` : p.state === 'expired' ? 'Открыть' : `${RULES.foodTrialDays} ${days(RULES.foodTrialDays)} бесплатно`; }
function planRows() {
  const st = foodState(), pl = st.plan || {}, pr = st.profile || {}, o = st.opts, p = premium(), g = GOALS.find(x => x.id === pr.goal), c = coach(), by = pl.by, face = coachFace(by || c);
  const nav1 = (act, t, v = '', lead = '') => `<button class="row" data-act="${act}">${lead}<span class="row-main"><span class="row-t">${T(t)}</span></span>${v ? `<span class="row-v tnum">${T(v)}</span>` : ''}${icon('right', 'row-ch')}</button>`;
  const sw = (k, t, on) => `<div class="row"><span class="row-main"><span class="row-t">${T(t)}</span></span><button class="sw" role="switch" aria-checked="${!!on}" data-act="opt" data-k="${k}" aria-label="${esc(t)}"></button></div>`;
  return `<section class="sec"><div class="group">
      ${by ? `<div class="row fpl-by">${face ? photo(face, by.name, 'fpl-face') : `<span class="fpl-face is-ic">${icon('user')}</span>`}<span class="row-main"><span class="row-t">${esc(by.name)}</span><span class="row-s">${T(by.note || `Норма от ${fmt.day(by.at)}`)}</span></span></div>` : ''}
      ${nav1('share', 'Показать тренеру')}
      ${by || pl.auto === false ? nav1('recalc', 'Вернуть расчёт приложения') : ''}</div></section>
    <section class="sec"><div class="group">
      ${pr.byCoach ? nav1('quiz', 'Пройти анкету') : nav1('quiz', g ? g.label : 'Анкета', pr.weight && pr.target && pr.goal !== 'keep' ? `${kg1(pr.weight)} → ${kg1(pr.target)} кг` : '')}
      ${pl.bmr ? nav1('how', 'Как посчитали') : ''}
      ${sw('burn', 'Больше в день тренировки', o.burn)}</div></section>
    <section class="sec"><div class="group">
      ${sw('fast', 'Пост: сухур и ифтар', o.fast)}
      ${sw('remind', 'Напоминать записать еду', o.remind?.on)}
      ${o.remind?.on ? `<div class="row fpl-times">${(o.remind.times || []).map((t, i) => `<input type="time" value="${esc(t)}" data-time="${i}" aria-label="${['Утро', 'День', 'Вечер'][i] || ''}">`).join('')}</div>` : ''}
      ${nav1('see', 'Ввод по фото', accessWord(p))}
      ${p.state === 'sub' && p.auto ? nav1('cancel', 'Отключить продление') : ''}</div></section>
    <section class="sec fpl-last"><button class="btn btn-quiet" data-act="reset">Начать заново</button></section>`;
}
screen('food-plan', ctx => {
  ctx.el.innerHTML = page({ title: 'Норма', cls: 'fpl', body: `<section class="sec fpl-first"><div data-ne></div></section><div data-rows></div>` });
  const rows = $('[data-rows]', ctx.el); let mute = false, ask = false;
  const ed = normEditor($('[data-ne]', ctx.el), normOf(foodState().plan), { add: false, onChange: n => {
    mute = true; if (foodState().plan?.by && !ask) { ask = true; toast('Норма тренера изменена', { action: { label: 'Вернуть', fn: () => { takeNorm(was); ask = false; } } }); }
    setPlan({ ...n, add: undefined }); mute = false; paintRows(); } });
  const by0 = foodState().plan?.by, was = by0 && { ...normOf(foodState().plan), by: by0.name, tid: by0.tid, note: by0.note, at: by0.at };
  const paintRows = () => { rows.innerHTML = planRows(); }, paint = () => { ed.set(normOf(foodState().plan)); paintRows(); };
  paintRows();
  const off = foodSub(() => { if (!mute) paint(); });
  ctx.el.addEventListener('change', e => { const i = e.target.closest('[data-time]'); if (!i) return; mute = true; foodSet(s => { s.opts.remind.times[+i.dataset.time] = i.value; }); mute = false; });
  ctx.acts({
    recalc: () => { haptic('light'); if (foodState().profile?.byCoach) return openQuiz({ edit: true }); recalcPlan(); },
    share: () => openShare(), how: howSheet, quiz: () => openQuiz({ edit: true }), see: () => openPaywall('see'),
    opt: b => { haptic('select'); const k = b.dataset.k; if (k === 'remind') foodSet(s => { s.opts.remind = { ...s.opts.remind, on: !s.opts.remind?.on }; }); else setOpt(k, !foodState().opts[k]); },
    cancel: async () => { const r = await actionSheet({ title: 'Отключить продление?', note: typo(`Ввод по фото останется до ${fmt.day(premium().until)}`), items: [{ id: 'yes', title: 'Отключить', danger: true }], cancel: 'Оставить' }); if (r === 'yes') cancelSub(); },
    reset: async () => { const r = await actionSheet({ title: 'Стереть питание?', note: typo('Анкета, норма и дневник на этом телефоне удалятся'), items: [{ id: 'yes', title: 'Стереть', danger: true }] }); if (r === 'yes') { const keep = { ...foodState().premium }; foodReset(); foodSet(s => { s.premium = keep; s.demo = 'off'; }); nav.back(); } },
  });
  return { show: paint, destroy: off };
});
