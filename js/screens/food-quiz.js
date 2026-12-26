// «Питание», анкета: девять коротких вопросов → личная норма калорий и БЖУ. Один вопрос на экран, выбор листает сам.
// Клуб уже знает сторону (пол) и сколько раз в неделю человек ходит в зал — эти ответы подставлены, их остаётся подтвердить.
// openQuiz({ edit }) — пройти заново с прежними ответами. Расчёт — calcPlan из data/food.js, здесь только вопросы и показ.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, typo, fmt, plural } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { now, side } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { route, go } from './routes.js';
import * as F from '../data/food.js';

const n0 = v => String(Math.round(v || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const n1 = v => String(Math.round((v || 0) * 10) / 10).replace('.', ',');
const n2 = v => String(Math.round((v || 0) * 100) / 100).replace('.', ',');
const years = n => `${n} ${plural(n, 'год', 'года', 'лет')}`;
const lastWeight = () => { try { const w = (JSON.parse(localStorage.getItem('atletica3.body') || 'null') || {}).w || []; const l = [...w].sort((a, b) => String(a.d).localeCompare(String(b.d))).pop(); return l && +l.v > 30 ? +l.v : null; } catch { return null; } };

/* ───────── линейка: число выбирают прокруткой, касание по числу — ввод с клавиатуры ───────── */
const TICK = 10;
/** ruler(host, { min, max, step, value, unit, every (подпись раз в столько шагов), dec, onChange }) → { set(v), get() } */
export function ruler(host, { min, max, step = 1, value, unit = '', every = 10, dec = 0, onChange = () => { } }) {
  const n = Math.round((max - min) / step), show = v => (dec ? n1(v) : String(Math.round(v))), fix = v => Math.max(min, Math.min(max, Math.round((v - min) / step) * step + min));
  let val = fix(value), typing = false, lock = 0;
  const labels = []; for (let i = 0; i <= n; i += every) labels.push(`<span style="left:${i * TICK}px">${show(min + i * step)}</span>`);
  host.classList.add('rul');
  host.innerHTML = `<label class="rul-val"><input class="rul-in" inputmode="${dec ? 'decimal' : 'numeric'}" value="${show(val)}" aria-label="Значение"><span>${esc(unit)}</span></label>
    <div class="rul-win"><div class="rul-sc" tabindex="-1"><div class="rul-track" style="width:${n * TICK + 2}px;--big:${every * TICK}px;--mid:${Math.max(1, every / 2) * TICK}px">${labels.join('')}</div></div><i class="rul-mark" aria-hidden="true"></i></div>`;
  const sc = $('.rul-sc', host), inp = $('.rul-in', host);
  const place = (smooth) => { lock = Date.now() + (smooth ? 400 : 60); const x = Math.round((val - min) / step) * TICK; smooth ? sc.scrollTo({ left: x, behavior: 'smooth' }) : (sc.scrollLeft = x); };
  sc.addEventListener('scroll', () => {
    if (Date.now() < lock) return; const v = fix(min + Math.round(sc.scrollLeft / TICK) * step);
    if (v !== val) { val = v; if (!typing) inp.value = show(val); haptic('select'); onChange(val); }
  }, { passive: true });
  inp.addEventListener('focus', () => { typing = true; inp.select(); });
  const commit = () => { typing = false; const v = parseFloat(String(inp.value).replace(',', '.')); if (!isNaN(v)) { val = fix(v); onChange(val); } inp.value = show(val); place(true); };
  inp.addEventListener('input', () => { const v = parseFloat(String(inp.value).replace(',', '.')); if (isNaN(v) || v < min || v > max) return; const x = fix(v); if (x !== val) { val = x; place(false); onChange(val); } });
  inp.addEventListener('blur', commit); inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  // мышь на ноутбуке: тянуть линейку, как пальцем
  let drag = null;
  sc.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') { drag = { x: e.clientX, l: sc.scrollLeft }; sc.setPointerCapture(e.pointerId); } });
  sc.addEventListener('pointermove', e => { if (drag) sc.scrollLeft = drag.l - (e.clientX - drag.x); });
  sc.addEventListener('pointerup', () => { if (drag) { drag = null; place(true); } });
  requestAnimationFrame(() => { place(false); requestAnimationFrame(() => place(false)); });
  return { set(v) { val = fix(v); inp.value = show(val); place(true); }, get: () => val };
}

/* ───────── анкета ───────── */
screen('food-quiz', ctx => {
  const root = ctx.el, old = ctx.params.edit ? F.foodState().profile : null, f = side() === 'women', t = now();
  const w0 = lastWeight();
  const A = {
    goal: old?.goal || null, sex: old?.sex || (f ? 'f' : 'm'), year: old?.born ? +String(old.born).slice(0, 4) : 1995,
    height: old?.height || (f ? 165 : 178), weight: old?.weight || w0 || (f ? 62 : 80), target: old?.target || null, pace: old?.pace || null,
    work: old?.work || null, trainings: old?.trainings ?? F.clubTrainings(),
  };
  const club = F.clubTrainings(), fromBody = !old && !!w0;
  let i = 0, plan = null, edited = null, gone = false, rul = null, busy = false;
  const profile = () => ({ goal: A.goal, sex: A.sex, born: `${A.year}-07-01`, height: A.height, weight: A.weight, target: A.goal === 'keep' ? A.weight : A.target, pace: A.goal === 'keep' ? 0 : A.pace, work: A.work || 'sit', trainings: A.trainings });
  const steps = () => ['goal', 'sex', 'year', 'height', 'weight', 'work', 'trainings', ...(A.goal === 'keep' ? [] : ['target', 'pace'])];
  const ok = k => ({ goal: !!A.goal, sex: !!A.sex, work: !!A.work, target: A.goal === 'lose' ? A.target < A.weight : A.goal === 'gain' ? A.target > A.weight : true }[k] ?? true);
  const opt = (k, id, label, sub) => `<button class="fq-opt ${A[k] === id ? 'is-on' : ''}" data-act="pick" data-k="${k}" data-v="${id}" aria-pressed="${A[k] === id}"><span class="fq-opt-t"><b>${esc(label)}</b>${sub ? `<em>${esc(typo(sub))}</em>` : ''}</span><i>${icon('check')}</i></button>`;
  const head = (h, sub) => `<h1 class="t-title">${esc(h)}${sub ? `<span> ${esc(typo(sub))}</span>` : ''}</h1>`;

  function shell() {
    root.innerHTML = `<div class="fq"><header class="fq-top"><button class="ibtn" data-act="prev" aria-label="Назад">${icon('x')}</button><div class="fq-bar" role="progressbar"><i></i></div><span class="fq-n"></span></header>
      <div class="scroll fq-body" data-body></div><footer class="foot"><button class="btn btn-y" data-act="next">Дальше</button></footer></div>`;
  }
  function chrome(pct, label, btn, can = true) {
    $('.fq-bar i', root).style.transform = `scaleX(${pct.toFixed(3)})`; $('.fq-n', root).textContent = label;
    $('[data-act="prev"]', root).innerHTML = icon(i === 0 ? 'x' : 'left');
    const b = $('[data-act="next"]', root); b.textContent = btn; b.disabled = !can; $('.foot', root).hidden = !btn;
  }
  const targetNote = () => { const d = A.target - A.weight; return A.goal === 'lose' && d >= 0 ? 'Для похудения цель должна быть меньше текущего веса' : A.goal === 'gain' && d <= 0 ? 'Для набора цель должна быть больше текущего веса' : `${d > 0 ? '+' : '−'}${n1(Math.abs(d))} кг к нынешним ${n1(A.weight)}`; };
  function paceNote() {
    const p = F.calcPlan(profile()), rec = F.PACE[A.goal].def, word = Math.abs(A.pace - rec) < .03 ? 'советуем' : A.pace < rec ? 'мягко' : 'быстро';
    $('[data-pv]', root).textContent = n2(A.pace); $('[data-pw]', root).textContent = word;
    $('[data-pe]', root).innerHTML = p.eta ? `${A.goal === 'lose' ? 'Минус' : 'Плюс'} ${n1(Math.abs(A.weight - A.target))} кг <b>к&nbsp;${fmt.day(p.eta)}</b>, норма ${n0(p.kcal)} ккал в день` : `Норма ${n0(p.kcal)} ккал в день`;
    const wn = $('[data-pn]', root); wn.hidden = !p.warn; if (p.warn) wn.textContent = typo(p.warn === 'minor' ? 'До 18 лет дефицит не назначаем: норма будет равна расходу' : `Быстрее не стоит: норма не опускается ниже безопасной. На деле выйдет около ${n2(p.pace)} кг в неделю`);
  }
  function render(dir = 1) {
    const st = steps(), k = st[i], body = $('[data-body]', root); rul = null;
    let html = '', after = null;
    if (k === 'goal') html = head('Какая у вас цель?', 'От неё зависит норма калорий') + `<div class="fq-opts">${F.GOALS.map(g => opt('goal', g.id, g.label, g.sub)).join('')}</div>`;
    else if (k === 'sex') html = head('Ваш пол', 'У мужчин и женщин обмен считается по-разному') + `<div class="fq-opts">${opt('sex', 'm', 'Мужчина')}${opt('sex', 'f', 'Женщина')}</div>`;
    else if (k === 'year') { html = head('Год рождения', 'С возрастом расход энергии меняется') + `<div data-rul></div><p class="fq-cap" data-cap></p>`; after = () => { const cap = () => { $('[data-cap]', root).textContent = years(F.ageOf(`${A.year}-07-01`)); }; rul = ruler($('[data-rul]', root), { min: 1940, max: t.getFullYear() - 14, step: 1, value: A.year, unit: 'год', every: 10, onChange: v => { A.year = v; cap(); } }); cap(); }; }
    else if (k === 'height') { html = head('Ваш рост') + `<div data-rul></div>`; after = () => { rul = ruler($('[data-rul]', root), { min: 130, max: 215, step: 1, value: A.height, unit: 'см', every: 10, onChange: v => { A.height = v; } }); }; }
    else if (k === 'weight') { html = head('Сколько вы весите сейчас?', fromBody ? 'Подставили последний вес из раздела «Тело»' : 'Можно примерно, потом уточните') + `<div data-rul></div>`; after = () => { rul = ruler($('[data-rul]', root), { min: 35, max: 200, step: .5, value: A.weight, unit: 'кг', every: 10, dec: 1, onChange: v => { A.weight = v; } }); }; }
    else if (k === 'target') {
      if (A.target == null || !ok('target')) A.target = Math.max(35, Math.min(200, A.weight + (A.goal === 'lose' ? -Math.max(3, Math.round(A.weight * .07)) : 3)));
      html = head('К какому весу идём?', 'Цель можно будет изменить') + `<div data-rul></div><p class="fq-cap" data-cap></p>`;
      after = () => { const cap = () => { const el = $('[data-cap]', root); el.textContent = typo(targetNote()); el.classList.toggle('is-bad', !ok('target')); $('[data-act="next"]', root).disabled = !ok('target'); }; rul = ruler($('[data-rul]', root), { min: 35, max: 200, step: .5, value: A.target, unit: 'кг', every: 10, dec: 1, onChange: v => { A.target = v; cap(); } }); cap(); };
    } else if (k === 'pace') {
      const P = F.PACE[A.goal]; if (A.pace == null || A.pace < P.min || A.pace > P.max) A.pace = P.def;
      html = head(A.goal === 'lose' ? 'Как быстро худеем?' : 'Как быстро набираем?', 'Спокойный темп легче удержать') + `<div class="fq-pace"><div class="fq-pace-v"><b data-pv></b><span>кг в неделю</span><em data-pw></em></div>
        <div class="fq-range"><input type="range" data-pace min="${P.min}" max="${P.max}" step="${P.step}" value="${A.pace}" aria-label="Темп, кг в неделю"><i class="fq-rec" style="left:${((P.def - P.min) / (P.max - P.min) * 100).toFixed(1)}%"></i></div>
        <div class="fq-range-l"><span>мягко</span><span>быстро</span></div><p class="fq-eta" data-pe></p><p class="fq-warn" data-pn hidden></p></div>`;
      after = () => { const r = $('[data-pace]', root), fill = () => r.style.setProperty('--p', `${((A.pace - P.min) / (P.max - P.min) * 100).toFixed(1)}%`); fill(); paceNote(); r.addEventListener('input', () => { A.pace = +r.value; fill(); paceNote(); haptic('select'); }); };
    } else if (k === 'work') html = head('Какая у вас работа?', 'Сколько вы двигаетесь вне зала') + `<div class="fq-opts">${F.WORK.map(w => opt('work', w.id, w.label, w.sub)).join('')}</div>`;
    else if (k === 'trainings') html = head('Сколько тренировок в неделю?', club && A.trainings === club ? `По вашим входам в клуб: ${club}. Поправьте, если будет иначе` : 'Вместе с залом, домом и бегом') + `<div class="fq-days">${[0, 1, 2, 3, 4, 5, 6, 7].map(n => `<button data-act="days" data-v="${n}" class="${A.trainings === n ? 'is-on' : ''}" aria-pressed="${A.trainings === n}">${n}</button>`).join('')}</div>`;
    body.innerHTML = `<div class="fq-step ${dir > 0 ? 'is-next' : 'is-prev'}">${html}</div>`; body.scrollTop = 0;
    chrome((i + 1) / (st.length + 1), `${i + 1} из ${st.length}`, i === st.length - 1 ? 'Собрать план' : 'Дальше', ok(k));
    after && after();
  }
  function build() {
    busy = true; const L = ['Обмен в покое', 'Расход с работой и тренировками', A.goal === 'keep' ? 'Баланс без дефицита' : 'Темп и срок', 'Белки, жиры, углеводы'];
    $('[data-body]', root).innerHTML = `<div class="fq-step fq-build">${head('Собираем план', 'По вашим ответам')}<ul class="fq-check">${L.map(x => `<li><i>${icon('check')}</i><span>${esc(x)}</span></li>`).join('')}</ul></div>`;
    chrome(1, '', ''); $('[data-act="prev"]', root).style.visibility = 'hidden';
    $$('.fq-check li', root).forEach((li, n) => setTimeout(() => { if (!gone) { li.classList.add('is-on'); haptic('light'); } }, 250 + n * 380));
    setTimeout(() => { if (gone) return; busy = false; plan = F.calcPlan(profile()); edited = null; haptic('success'); planView(); }, 250 + L.length * 380 + 300);
  }
  const cur = () => ({ ...plan, ...(edited || {}) });
  function planView() {
    i = steps().length; const p = cur(), pr = profile(), st = F.premium(), tr = pr.trainings;
    const how = [['Обмен в покое', `${n0(plan.bmr)} ккал`, 'Формула Миффлина — Сан Жеора: вес, рост, возраст, пол'], ['Расход за день', `${n0(plan.tdee)} ккал`, plan.burn ? 'Работа и обычная жизнь; тренировка прибавляется в тот день, когда вы были в зале' : `Работа и ${tr} ${plural(tr, 'тренировка', 'тренировки', 'тренировок')} в неделю`],
      ...(plan.delta ? [[plan.delta < 0 ? 'Дефицит' : 'Избыток', `${plan.delta < 0 ? '−' : '+'}${n0(Math.abs(plan.delta))} ккал`, `${n2(plan.pace)} кг в неделю: килограмм — около 7 700 ккал`]] : []), ['Норма', `${n0(p.kcal)} ккал`, `${edited ? 'Вы поправили цифры сами. ' : ''}Белки ${n1(p.p / pr.weight)} г на кг веса, жиры ${n1(p.f / pr.weight)} г, остальное — углеводы`]];
    $('[data-body]', root).innerHTML = `<div class="fq-step is-next fq-planv">${head('Ваш план готов', 'Цифры можно поправить касанием')}
      <button class="fq-kcal tap" data-act="edit" data-k="kcal"><span><b>${n0(p.kcal)}</b><em>ккал в день</em></span><i>${icon('pencil')}</i></button>
      <div class="fq-mac">${[['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы']].map(([k, l]) => `<button class="tap is-${k}" data-act="edit" data-k="${k}"><b>${n0(p[k])}<small> г</small></b><em>${l}</em></button>`).join('')}</div>
      ${plan.eta && !edited ? `<div class="fq-eta2">${icon('target')}<span><b>${n1(pr.target)} кг к ${fmt.day(plan.eta)}</b><em>${typo(`По ${n2(plan.pace)} кг в неделю, если держаться нормы`)}</em></span></div>` : ''}
      ${plan.trainAdd && !edited ? `<div class="fq-eta2">${icon('play-fill')}<span><b>В день тренировки — около ${n0(plan.trainKcal)} ккал</b><em>${typo('Клуб видит, что вы были в зале, и прибавляет сожжённое сам')}</em></span></div>` : ''}
      ${plan.warn && !edited ? `<p class="fq-warn">${typo(plan.warn === 'minor' ? 'До 18 лет дефицит не назначаем: норма равна расходу. Худеть лучше под присмотром врача и тренера' : 'Темп смягчили: норма не опускается ниже безопасной, поэтому срок чуть длиннее')}</p>` : ''}
      ${edited ? `<button class="fq-undo" data-act="auto">Вернуть расчёт по анкете</button>` : ''}
      <details class="fq-how"><summary>Как посчитали${icon('down')}</summary><div>${how.map(([a, b, c]) => `<p><span><b>${a}</b><em>${esc(typo(c))}</em></span><i>${b}</i></p>`).join('')}</div></details>
      <p class="fq-free">${icon(st.state === 'included' ? 'check-circle-fill' : 'gift')}<span>${typo(st.state === 'included' ? 'Счётчик калорий входит в ваш годовой абонемент' : st.state === 'sub' ? 'Подписка на питание действует' : st.state === 'trial' ? `Пробные дни идут: осталось ${st.daysLeft}` : st.state === 'none' ? `Первые ${RULES.foodTrialDays} дней фото, этикетки и описание словами открыты всем, карта не нужна` : 'Дневник, поиск по базе и штрихкод бесплатны всегда')}</span></p></div>`;
    chrome(1, '', 'Начать'); $('[data-act="prev"]', root).style.visibility = ''; $('[data-act="prev"]', root).innerHTML = icon('left');
  }
  function editNum(k) {
    const p = cur(), stp = k === 'kcal' ? 50 : 5, lim = k === 'kcal' ? [1000, 6000] : [10, 700], name = { kcal: 'Калории в день', p: 'Белки, г', f: 'Жиры, г', c: 'Углеводы, г' }[k]; let v = p[k];
    openSheet({
      detents: ['auto'], className: 'fa-sheet',
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${name}</h2><p class="t-foot c-2">${typo(k === 'kcal' ? 'Белки и жиры останутся, изменятся углеводы' : 'Калории пересчитаются сами')}</p></div>
          <div class="sheet-body"><div class="fa-gram"><button class="fa-pm" data-a="-" aria-label="Меньше">${icon('minus')}</button><label><input data-g type="number" inputmode="numeric" value="${v}"><span>${k === 'kcal' ? 'ккал' : 'г'}</span></label><button class="fa-pm" data-a="+" aria-label="Больше">${icon('plus')}</button></div></div>
          <div class="sheet-foot"><button class="btn btn-y" data-a="ok">Готово</button></div>`;
        const inp = $('[data-g]', c.el), set = x => { v = Math.max(lim[0], Math.min(lim[1], Math.round(x))); inp.value = v; };
        inp.addEventListener('input', () => { v = Math.max(lim[0], Math.min(lim[1], Math.round(+inp.value || lim[0]))); });
        c.el.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; if (a === 'ok') { const n = { ...cur(), [k]: v }; if (k === 'kcal') n.c = Math.max(0, Math.round((v - n.p * 4 - n.f * 9) / 4)); else n.kcal = Math.round((n.p * 4 + n.f * 9 + n.c * 4) / 10) * 10; edited = { kcal: n.kcal, p: n.p, f: n.f, c: n.c }; haptic('success'); c.close(); planView(); } else { haptic('select'); set(v + (a === '+' ? stp : -stp)); } });
      },
    });
  }
  function finish() {
    if (busy) return; busy = true; haptic('success'); const first = !F.isSetup();
    F.setProfile(profile()); if (edited) F.setPlan(edited);
    gone = true; if (nav.top()?.el === root) nav.pop(); else nav.back();
    setTimeout(() => { try { if (nav.current() !== 'food') go('food'); } catch { } toast(typo(first ? 'План готов. Сфотографируйте первую тарелку' : 'Норма обновлена'), { icon: icon('check-circle-fill') }); }, 80);
  }
  const next = () => { if (busy) return; const st = steps(); if (i >= st.length) return finish(); if (!ok(st[i])) return; document.activeElement?.blur?.(); haptic('light'); if (i === st.length - 1) return build(); i++; render(1); };
  const prev = () => { if (busy) return true; if (i === 0) return false; haptic('light'); i = Math.min(i, steps().length) - 1; render(-1); return true; };

  shell(); render(1);
  ctx.acts({
    prev: () => { if (!prev() && !busy) { gone = true; nav.pop(); } }, next,
    pick: b => { const k = b.dataset.k; A[k] = b.dataset.v; haptic('select'); $$(`[data-k="${k}"]`, root).forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on); }); $('[data-act="next"]', root).disabled = false; busy = true; setTimeout(() => { busy = false; if (!gone) next(); }, 220); },
    days: b => { A.trainings = +b.dataset.v; haptic('select'); $$('[data-act="days"]', root).forEach(x => x.classList.toggle('is-on', x === b)); },
    edit: b => { haptic('select'); editNum(b.dataset.k); }, auto: () => { edited = null; haptic('select'); planView(); },
  });
  return { destroy() { gone = true; }, back() { return prev(); } };
});

/** Анкета питания. edit: true — пройти заново с прежними ответами (из настроек питания) */
export function openQuiz({ edit = false } = {}) { return nav.push('food-quiz', { edit: !!edit }); }
route('food-quiz', arg => openQuiz({ edit: arg === 'edit' }));
