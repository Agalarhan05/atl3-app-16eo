// «Питание», анкета: девять коротких вопросов → личная норма калорий и БЖУ. Один вопрос на экран, выбор листает сам.
// Клуб уже знает сторону (пол) и сколько раз в неделю человек ходит в зал — эти ответы подставлены, их остаётся подтвердить.
// openQuiz({ edit }) — пройти заново с прежними ответами. Расчёт — calcPlan из data/food.js, здесь только вопросы и показ.
// Норму, которую поставил тренер (plan.by), анкета не меняет: человек видит её же, править здесь нечего.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, typo, fmt, plural, num } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { now, side } from '../data/model.js';
import { route, go } from './routes.js';
import { MACRO, normEditor } from './food-kit.js';
import { orbHtml, wireOrb } from './orb.js';
import * as F from '../data/food.js';

const n1 = v => String(Math.round((v || 0) * 10) / 10).replace('.', ',');
const n2 = v => String(Math.round((v || 0) * 100) / 100).replace('.', ',');
const years = n => `${n} ${plural(n, 'год', 'года', 'лет')}`;
const T = s => esc(typo(s));
const lastWeight = () => { try { const w = (JSON.parse(localStorage.getItem('atletica3.body') || 'null') || {}).w || []; const l = [...w].sort((a, b) => String(a.d).localeCompare(String(b.d))).pop(); return l && +l.v > 30 ? +l.v : null; } catch { return null; } };

/* ───────── линейка: число выбирают прокруткой, касание по числу — ввод с клавиатуры ───────── */
const TICK = 10;
/** ruler(host, { min, max, step, value, unit, every (подпись раз в столько шагов), dec, onChange }) → { set(v), get() } */
export function ruler(host, { min, max, step = 1, value, unit = '', every = 10, dec = 0, onChange = () => { } }) {
  const n = Math.round((max - min) / step), show = v => (dec ? n1(v) : String(Math.round(v))), fix = v => Math.max(min, Math.min(max, Math.round((v - min) / step) * step + min));
  const near = v => Math.max(min, Math.min(max, dec ? Math.round(v * 10) / 10 : Math.round(v)));      // набранное и подставленное число не округляется до шага линейки
  let val = near(value), typing = false, lock = 0;
  const labels = []; for (let i = 0; i <= n; i += every) labels.push(`<span style="left:${i * TICK}px">${show(min + i * step)}</span>`);
  host.classList.add('rul');
  host.innerHTML = `<label class="rul-val"><input class="rul-in" inputmode="${dec ? 'decimal' : 'numeric'}" value="${show(val)}" maxlength="5" autocomplete="off" aria-label="Значение">${unit ? `<span>${esc(unit)}</span>` : ''}</label>
    <div class="rul-win"><div class="rul-sc" tabindex="-1"><div class="rul-track" style="width:${n * TICK + 2}px;--big:${every * TICK}px">${labels.join('')}</div></div><i class="rul-mark" aria-hidden="true"></i></div>`;
  const sc = $('.rul-sc', host), inp = $('.rul-in', host);
  const place = (smooth) => { lock = Date.now() + (smooth ? 400 : 60); const x = (val - min) / step * TICK; smooth ? sc.scrollTo({ left: x, behavior: 'smooth' }) : (sc.scrollLeft = x); };
  sc.addEventListener('scroll', () => {
    if (Date.now() < lock) return; const v = fix(min + Math.round(sc.scrollLeft / TICK) * step);
    if (v !== val) { val = v; if (!typing) inp.value = show(val); haptic('select'); onChange(val); }
  }, { passive: true });
  inp.addEventListener('focus', () => { typing = true; inp.select(); });
  const commit = () => { typing = false; const v = parseFloat(String(inp.value).replace(',', '.')); if (!isNaN(v)) { val = near(v); onChange(val); } inp.value = show(val); place(true); };
  inp.addEventListener('input', () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (isNaN(v) || v < min || v > max) return; const x = near(v); if (x !== val) { val = x; place(false); onChange(val); } });
  inp.addEventListener('blur', commit); inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  // мышь на ноутбуке: тянуть линейку, как пальцем
  let drag = null;
  sc.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { drag = { x: e.clientX, l: sc.scrollLeft }; sc.setPointerCapture(e.pointerId); } });
  sc.addEventListener('pointermove', e => { if (drag) sc.scrollLeft = drag.l - (e.clientX - drag.x); });
  sc.addEventListener('pointerup', () => { if (drag) { drag = null; val = fix(val); place(true); } });
  requestAnimationFrame(() => { place(false); requestAnimationFrame(() => place(false)); });
  return { set(v) { val = near(v); inp.value = show(val); place(true); }, get: () => val };
}

/* ───────── анкета ───────── */
screen('food-quiz', ctx => {
  const root = ctx.el, st0 = F.foodState(), old = ctx.params.edit ? st0.profile : null, by = st0.plan?.by || null, f = side() === 'women', t = now();
  const w0 = lastWeight(), club = F.clubTrainings(), fromBody = !old?.weight && !!w0;
  const A = {
    goal: old?.goal || null, sex: old?.sex || (f ? 'f' : 'm'), year: old?.born ? +String(old.born).slice(0, 4) : 1995,
    height: old?.height || (f ? 165 : 178), weight: old?.weight || w0 || (f ? 62 : 80), target: old?.target || null, pace: old?.pace || null,
    work: old?.work || null, trainings: old?.trainings ?? club,
  };
  let i = 0, plan = null, edited = null, gone = false, busy = false, ball = null;
  const born = () => (old?.born && +String(old.born).slice(0, 4) === A.year ? old.born : `${A.year}-07-01`);
  const profile = () => ({ goal: A.goal, sex: A.sex, born: born(), height: A.height, weight: A.weight, target: A.goal === 'keep' ? A.weight : A.target, pace: A.goal === 'keep' ? 0 : A.pace, work: A.work || 'sit', trainings: A.trainings });
  const steps = () => ['goal', 'sex', 'year', 'height', 'weight', 'work', 'trainings', ...(A.goal === 'keep' ? [] : ['target', 'pace'])];
  const PICK = ['goal', 'sex', 'work', 'trainings'];                                     // выбор один: экран листает сам, кнопка не нужна
  const ok = k => ({ goal: !!A.goal, sex: !!A.sex, work: !!A.work, target: A.goal === 'lose' ? A.target < A.weight : A.goal === 'gain' ? A.target > A.weight : true }[k] ?? true);
  const opts = (k, list) => `<div class="fq-opts">${list.map(([id, label]) => `<button class="fq-opt ${A[k] === id ? 'is-on' : ''}" data-act="pick" data-k="${k}" data-v="${id}" aria-pressed="${A[k] === id}"><span>${esc(label)}</span>${icon('check')}</button>`).join('')}</div>`;
  const head = (h, sub) => `<h1 class="t-title">${T(h)}</h1>${sub ? `<p class="fq-sub">${T(sub)}</p>` : ''}`;
  const ruled = (k, o, cap) => { const c = $('[data-cap]', root), show = () => { if (cap) c.textContent = typo(cap()); }; ruler($('[data-rul]', root), { every: 10, ...o, value: A[k], onChange: v => { A[k] = v; show(); } }); show(); };
  const RUL = '<div class="fq-mid"><div data-rul></div><p class="fq-cap" data-cap aria-live="polite"></p></div>';

  root.innerHTML = `<div class="fq glow"><header class="fq-top"><button class="ibtn" data-act="prev" aria-label="Назад">${icon('x')}</button><div class="fq-bar" role="progressbar" aria-valuemin="1"><i></i></div></header>
      <div class="scroll fq-body" data-body></div><footer class="foot" data-keep-kb><button class="btn btn-y" data-act="next">Дальше</button></footer></div>`;
  function chrome(n, all, btn, can = true) {
    const bar = $('.fq-bar', root); $('i', bar).style.transform = `scaleX(${(n / all).toFixed(3)})`; bar.setAttribute('aria-valuenow', n); bar.setAttribute('aria-valuemax', all);
    $('[data-act="prev"]', root).innerHTML = icon(i === 0 ? 'x' : 'left');
    const b = $('[data-act="next"]', root); b.textContent = btn; b.disabled = !can; $('.foot', root).hidden = !btn;
  }
  const targetNote = () => { const d = A.target - A.weight; return A.goal === 'lose' && d >= 0 ? `Для похудения нужно меньше ${n1(A.weight)} кг` : A.goal === 'gain' && d <= 0 ? `Для набора нужно больше ${n1(A.weight)} кг` : `${d > 0 ? 'Плюс' : 'Минус'} ${n1(Math.abs(d))} кг`; };
  function render(dir = 1) {
    const st = steps(), k = st[i], body = $('[data-body]', root); let html = '', after = null;
    if (k === 'goal') html = head('Какая у вас цель?', by ? `Норму поставил тренер ${by.name}, анкета её не изменит` : '') + opts('goal', F.GOALS.map(g => [g.id, g.label]));
    else if (k === 'sex') html = head('Ваш пол') + opts('sex', [['m', 'Мужчина'], ['f', 'Женщина']]);
    else if (k === 'year') { html = head('Год рождения') + RUL; after = () => ruled('year', { min: 1940, max: t.getFullYear() - 14 }, () => years(F.ageOf(born()))); }
    else if (k === 'height') { html = head('Ваш рост') + RUL; after = () => ruled('height', { min: 130, max: 215, unit: 'см' }); }
    else if (k === 'weight') { html = head('Ваш вес сейчас') + RUL; after = () => ruled('weight', { min: 35, max: 200, step: .5, unit: 'кг', dec: 1 }, () => (fromBody && A.weight === w0 ? 'Последний вес из раздела «Тело»' : '')); }
    else if (k === 'work') html = head('Какая у вас работа?', 'Тренировки спросим отдельно') + opts('work', F.WORK.map(w => [w.id, w.label]));
    else if (k === 'trainings') html = head('Сколько тренировок в неделю?', club && A.trainings === club && !old ? `Вы ходите в клуб ${club} ${club % 10 >= 2 && club % 10 <= 4 ? 'раза' : 'раз'} в неделю` : '') + `<div class="fq-days">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<button data-act="days" data-v="${n}" class="${A.trainings === n ? 'is-on' : ''}" aria-pressed="${A.trainings === n}">${n}</button>`).join('')}</div>`;
    else if (k === 'target') {
      if (A.target == null || !ok('target')) A.target = Math.max(35, Math.min(200, Math.round((A.weight + (A.goal === 'lose' ? -Math.max(3, Math.round(A.weight * .07)) : 3)) * 10) / 10));
      html = head('Желаемый вес') + RUL;
      after = () => ruled('target', { min: 35, max: 200, step: .5, unit: 'кг', dec: 1 }, () => { const good = ok('target'); $('[data-cap]', root).classList.toggle('is-bad', !good); $('[data-act="next"]', root).disabled = !good; return targetNote(); });
    } else if (k === 'pace') {
      const P = F.PACE[A.goal]; if (A.pace == null || A.pace < P.min || A.pace > P.max) A.pace = P.def;
      html = head(A.goal === 'lose' ? 'Как быстро худеем?' : 'Как быстро набираем?') + `<div class="fq-mid fq-pace"><div class="fq-pace-v"><b data-pv></b><span data-pu></span></div>
        <div class="fq-range"><input type="range" data-pace min="${P.min}" max="${P.max}" step="${P.step}" value="${A.pace}" aria-label="Темп, кг в неделю"></div>
        <div class="fq-range-l" aria-hidden="true"><span>Спокойно</span><span>Быстро</span></div><p class="fq-cap" data-cap aria-live="polite"></p></div>`;
      after = () => {
        const r = $('[data-pace]', root), paint = () => {
          const p = F.calcPlan(profile()); r.style.setProperty('--p', `${((A.pace - P.min) / (P.max - P.min) * 100).toFixed(1)}%`);
          $('[data-pv]', root).textContent = n2(A.pace); $('[data-pu]', root).textContent = `кг в неделю${!p.warn && Math.abs(A.pace - P.def) < .03 ? ', советуем' : ''}`;
          $('[data-cap]', root).textContent = typo(p.warn === 'minor' ? 'До 18 лет худеть по норме не предлагаем: будет столько, сколько вы тратите' : p.warn ? `Безопаснее медленнее: выйдет около ${n2(p.pace)} кг в неделю${p.eta ? `, к ${fmt.day(p.eta)}` : ''}` : p.eta ? `${n1(A.target)} кг к ${fmt.day(p.eta)}` : '');
        };
        paint(); r.addEventListener('input', () => { A.pace = +r.value; paint(); haptic('select'); });
      };
    }
    body.innerHTML = `<div class="fq-step ${dir > 0 ? 'is-next' : 'is-prev'}">${html}</div>`; body.scrollTop = 0;
    chrome(i + 1, st.length + 1, PICK.includes(k) ? '' : i === st.length - 1 ? 'Рассчитать норму' : 'Дальше', ok(k));
    after && after();
  }
  function build() {
    busy = true; $('[data-body]', root).innerHTML = `<div class="fq-step is-next fq-wait"><h1 class="t-title">Считаем вашу норму</h1></div>`;
    chrome(1, 1, ''); const p = $('[data-act="prev"]', root); p.style.visibility = 'hidden';
    setTimeout(() => { if (gone) return; busy = false; p.style.visibility = ''; plan = F.calcPlan(profile()); edited = null; haptic('success'); planView(); }, 1100);
  }

  /* последний экран: норма крупно, под ней БЖУ и дата; расчёт и правка — в листах */
  const cur = () => (by ? F.normOf(st0.plan) : edited || F.normOf(plan));
  const line = (act, title, val = '') => `<${act ? 'button' : 'div'} class="row" ${act ? `data-act="${act}"` : ''}><span class="row-main"><span class="row-t">${esc(title)}</span></span>${val ? `<span class="row-v tnum">${T(val)}</span>` : ''}${act ? icon('right', 'row-ch') : ''}</${act ? 'button' : 'div'}>`;
  function planView(anim = true) {
    i = steps().length; const p = cur(), own = !by && !edited, warn = own && plan.warn;
    $('[data-body]', root).innerHTML = `<div class="fq-step ${anim ? 'is-next' : ''} fq-planv"><h1 class="t-title">${by ? 'Норма от тренера' : 'Ваша норма'}</h1><div class="fq-hero">${orbHtml({ pct: 1, inner: `<b>${num(p.kcal)}</b><span>ккал в день</span>` })}</div>
      <div class="mx fa-mx">${MACRO.map(([k, name]) => `<div class="is-${k}"><span>${name}</span><b>${num(p[k])}<small> г</small></b></div>`).join('')}</div>
      ${warn ? `<p class="fq-cap">${T(plan.warn === 'minor' ? 'До 18 лет норма равна расходу. Худеть лучше под присмотром врача' : 'Темп смягчили, чтобы норма осталась безопасной')}</p>` : ''}
      <div class="group">${own && plan.eta ? line('', 'Цель', `${n1(A.target)} кг к ${fmt.day(plan.eta)}`) : ''}${p.add ? line('', 'В день тренировки', `${own ? '≈ ' : ''}+${num(p.add)} ккал`) : ''}${line('how', 'Как посчитали')}${by ? '' : line('edit', 'Изменить норму')}</div></div>`;
    chrome(1, 1, ctx.params.edit ? 'Сохранить' : 'Начать'); $('[data-act="prev"]', root).innerHTML = icon('left'); $('[data-body]', root).scrollTop = 0;
    ball?.off(); ball = wireOrb(root, { from: anim ? 'zero' : 'last' });                     // норма наливается один раз; после правки шар стоит спокойно
  }
  function how() {
    const w = A.weight, tr = A.trainings, p = cur(), r = (a, b, c) => `<div class="row"><span class="row-main"><span class="row-t">${a}</span>${c ? `<span class="row-s">${T(c)}</span>` : ''}</span><span class="row-v tnum">${b}</span></div>`;
    openSheet({
      detents: ['auto'], className: 'fa-sheet',
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Как посчитали</h2></div><div class="sheet-body can-scroll"><div class="group fq-how">${r('Обмен в покое', `${num(plan.bmr)} ккал`, 'Формула Миффлина — Сан Жеора')}${r('Расход за день', `${num(plan.tdee)} ккал`, plan.burn ? 'С работой, но без тренировок: их прибавим в тот день, когда вы были в зале' : `С работой и ${tr} ${plural(tr, 'тренировкой', 'тренировками', 'тренировками')} в неделю`)}
          ${plan.delta ? r(plan.delta < 0 ? 'Дефицит' : 'Избыток', `${plan.delta < 0 ? '−' : '+'}${num(Math.abs(plan.delta))} ккал`, `${n2(plan.pace)} кг в неделю`) : ''}${r(by ? 'Вышло бы по анкете' : edited ? 'Норма по анкете' : 'Норма', `${num(plan.kcal)} ккал`)}${r('Белки', `${n1(p.p / w)} г на кг`)}${r('Жиры', `${n1(p.f / w)} г на кг`)}</div></div>`;
      },
    });
  }
  function edit() {
    let n = { ...cur() };
    openSheet({
      detents: ['auto'], className: 'fa-sheet',
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Ваша норма</h2></div><div class="sheet-body can-scroll"><div data-ne-host></div>${edited ? '<button class="fq-undo" data-a="auto">Вернуть расчёт по анкете</button>' : ''}</div><div class="sheet-foot"><button class="btn btn-y" data-a="ok">Готово</button></div>`;
        const ed = normEditor($('[data-ne-host]', c.el), n, { onChange: v => { n = v; } });
        c.el.addEventListener('click', e => {
          const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; document.activeElement?.blur?.(); n = ed.value;
          const same = JSON.stringify(n) === JSON.stringify(F.normOf(plan)); edited = a === 'auto' || same ? null : { ...n }; haptic('success'); c.close(); planView(false);
        });
      },
    });
  }
  function finish() {
    if (busy) return; busy = true; haptic('success'); ball?.set(0);                      // на экране дня шар начнёт с сегодняшнего уровня, а не с полного
    F.setProfile(profile()); if (edited && !by) F.setPlan(edited);
    gone = true; if (nav.top()?.el === root) nav.pop(); else nav.back();
    setTimeout(() => { try { if (nav.current() !== 'food') go('food'); } catch { } if (ctx.params.edit) toast('Сохранено', { icon: icon('check-circle-fill') }); }, 80);
  }
  const next = () => { if (busy) return; const st = steps(); if (i >= st.length) return finish(); document.activeElement?.blur?.(); if (!ok(st[i])) return; haptic('light'); if (i === st.length - 1) return build(); i++; render(1); };
  const prev = () => { if (busy) return true; if (i === 0) return false; haptic('light'); i = Math.min(i, steps().length) - 1; render(-1); return true; };
  /** Выбор отмечается сразу, экран листается через миг: человек видит, что выбрал */
  const choose = (b, k, v) => { if (busy) return; A[k] = v; haptic('select'); $$('[data-v]', root).forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); }); busy = true; setTimeout(() => { busy = false; if (!gone) next(); }, 260); };

  render(1);
  root.addEventListener('mousedown', e => { if (e.target.closest('[data-act="next"]')) e.preventDefault(); });      // поле отпускает фокус в next(), кнопка не уезжает из-под пальца
  ctx.acts({
    prev: () => { if (!prev() && !busy) { gone = true; nav.pop(); } }, next, how: () => { haptic('select'); how(); }, edit: () => { haptic('select'); edit(); },
    pick: b => choose(b, b.dataset.k, b.dataset.v), days: b => choose(b, 'trainings', +b.dataset.v),
  });
  return { destroy() { gone = true; ball?.off(); }, back() { return prev(); } };
});

/** Анкета питания. edit: true — пройти заново с прежними ответами (из настроек питания) */
export function openQuiz({ edit = false } = {}) { return nav.push('food-quiz', { edit: !!edit }); }
route('food-quiz', arg => openQuiz({ edit: arg === 'edit' }));
