// «Питание», ввод еды: один экран на все способы (фото, штрихкод, этикетка, поиск, словами) и разбор блюда.
// openAdd({ mode, date, meal }) открывает ввод, openEntry(date, id) — правку записи в том же виде разбора.
// На экране только главное: кадр и затвор, строки «название … ккал» с «+», фото и калории блюда. Граммы, порции, приём пищи и точность — в листах по касанию.
// Вся арифметика — в data/food.js.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, typo, iso, addDays, num } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { now } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { route } from './routes.js';
import { MACRO } from './food-kit.js';
import * as F from '../data/food.js';

const T = s => esc(typo(s));
const MODES = [{ id: 'photo', label: 'Фото' }, { id: 'barcode', label: 'Штрихкод' }, { id: 'label', label: 'Этикетка' }, { id: 'search', label: 'Поиск' }, { id: 'text', label: 'Словами' }];
const CAM = ['photo', 'barcode', 'label'];
const HIDDEN = [{ label: 'Ложка масла', q: 'масло подсолнечное', grams: 10 }, { label: 'Майонез', q: 'майонез классический', grams: 15 }, { label: 'Сахар', q: 'сахар', grams: 7 }, { label: 'Хлеб', q: 'хлеб', grams: 30 }];
const SAY = ['тарелка плова и чай с сахаром', 'гречка с курицей и салат', 'два яйца и тост с маслом'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const stepOf = g => (g < 60 ? 5 : g < 300 ? 10 : 25);
const porText = v => (v === .5 ? '½' : v % 1 ? `${Math.floor(v)}½` : String(v));
const k100Of = x => { if (x.k100) return x.k100; const g = (+x.grams || 100) / 100; return { kcal: (x.kcal || 0) / g, p: (x.p || 0) / g, f: (x.f || 0) / g, c: (x.c || 0) / g }; };
/** «в обед», «в ужин», «после ифтара» */
const into = id => { const l = F.mealLabel(id).toLowerCase(); return l.startsWith('после') ? l : `в ${l}`; };
const macros = t => `<div class="mx fa-mx">${MACRO.map(([k, name]) => `<div class="is-${k}"><span>${name}</span><b><span data-m="${k}">${num(t[k])}</span><small> г</small></b></div>`).join('')}</div>`;
const setMacros = (root, t) => $$('[data-m]', root).forEach(e => { e.textContent = num(t[e.dataset.m]); });
function leftText(date) {
  try { if (!F.isSetup() || (date && date !== iso(now()))) return 'Добавлено'; const l = F.dayOf(now()).left.kcal; return l >= 0 ? `Добавлено. Осталось ${num(l)} ккал` : `Добавлено. Сверх нормы ${num(-l)} ккал`; } catch { return 'Добавлено'; }
}
/** Умный ввод: проверить доступ; первый раз — начать пробные дни. false — показан экран с вариантами доступа */
function ai() {
  if (!F.canAI()) { haptic('warning'); import('./food.js').then(m => (m.openPaywall ? m.openPaywall('photo') : toast('Фото и ввод словами закрыты. Дневник работает'))).catch(() => toast('Фото и ввод словами закрыты. Дневник работает')); return false; }
  if (F.premium().state === 'none') { F.startTrial(); if (F.premium().state === 'trial') toast(`Пробные ${RULES.foodTrialDays} дней начались`); }
  return true;
}

/* ───────── крупное число с шагами: граммы (можно набрать) и порции ───────── */
function amount(host, { value, unit = 'г', min = 1, max = 3000, step = stepOf, text = String, typed = true, label = 'Граммы', onChange }) {
  let v = value;
  const btn = (d, name) => `<button type="button" class="fa-pm" data-d="${d}" aria-label="${name}">${icon(d < 0 ? 'minus' : 'plus')}</button>`;
  host.innerHTML = `<div class="fa-gram">${btn(-1, 'Меньше')}<label>${typed ? `<input data-g inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" enterkeyhint="done" aria-label="${esc(label)}">` : '<b data-g></b>'}<span>${unit}</span></label>${btn(1, 'Больше')}</div>`;
  const inp = $('[data-g]', host), fit = () => { if (typed) inp.style.width = `${Math.max(1, inp.value.length)}ch`; };
  const show = () => { if (typed) { inp.value = text(v); fit(); } else inp.textContent = text(v); };
  const set = x => { v = clamp(x, min, max); show(); onChange(v); };
  const move = d => { const s = step(d < 0 ? v - .01 : v), was = v; set(d > 0 ? (Math.floor(v / s + 1e-9) + 1) * s : (Math.ceil(v / s - 1e-9) - 1) * s); if (v !== was) haptic('select'); };
  let t = 0, rep = 0; const stop = () => { clearTimeout(t); clearInterval(rep); };
  host.addEventListener('pointerdown', e => { const b = e.target.closest('[data-d]'); if (!b) return; stop(); t = setTimeout(() => { rep = setInterval(() => (b.isConnected ? move(+b.dataset.d) : stop()), 110); }, 420); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) host.addEventListener(ev, stop);
  host.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (b) move(+b.dataset.d); });
  if (typed) {
    inp.addEventListener('focus', () => requestAnimationFrame(() => inp.select()));
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); fit(); if (+inp.value) { v = clamp(+inp.value, min, max); onChange(v); } });
    inp.addEventListener('blur', show); inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  }
  show();
  return { set };
}

/* ───────── приём пищи и время ───────── */
function mealSheet({ meal, time = null, onPick, onTime }) {
  return openSheet({
    detents: ['auto'], className: 'fa-sheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Приём пищи</h2></div><div class="sheet-body"><div class="group">${F.meals().map(m => `<button class="row" data-id="${m.id}" aria-pressed="${m.id === meal}"><span class="row-main"><span class="row-t">${esc(m.label)}</span></span>${m.id === meal ? icon('check') : ''}</button>`).join('')}</div>
        ${time != null ? `<div class="group"><label class="row"><span class="row-main"><span class="row-t">Время</span></span><input class="fa-time tnum" type="time" value="${esc(time)}"></label></div>` : ''}</div>`;
      ctx.el.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; haptic('select'); onPick(b.dataset.id); ctx.close(); });
      ctx.el.addEventListener('change', e => { if (e.target.matches('.fa-time') && e.target.value) onTime(e.target.value); });
    },
  });
}

/* ───────── порция: продукт из базы, штрихкода, сохранённых ───────── */
function portionSheet(item, { src = 'search', date, meal, onDone } = {}) {
  const k = k100Of(item), base = Math.max(1, Math.round(+item.portion || +item.grams || 100)), plain = base === 100;
  const unit = !item.unit || /порци|100|прошл/.test(item.unit) ? 'порция' : item.unit;
  const quick = plain ? [[50, '50 г'], [100, '100 г'], [200, '200 г']] : [[Math.round(base / 2), '½'], [base, `1 ${unit}`], [base * 2, '×2'], ...([base, base * 2, Math.round(base / 2)].includes(100) ? [] : [[100, '100 г']])];
  let grams = base, m = meal || F.mealNow();
  return openSheet({
    detents: ['auto'], className: 'fa-sheet',
    render(ctx) {
      const tot = () => F.totalOf([{ name: item.name, grams, k100: k }]);
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${esc(item.name)}</h2></div>
        <div class="sheet-body"><div data-amt></div><p class="fa-live tnum" data-k></p>
          <div class="fa-seg" role="group" aria-label="Размер порции">${quick.map(([g, l]) => `<button data-q="${g}">${esc(l)}</button>`).join('')}</div>
          ${macros({ p: 0, f: 0, c: 0 })}
          <div class="group"><button class="row" data-a="meal"><span class="row-main"><span class="row-t">Приём пищи</span></span><span class="row-v" data-meal></span>${icon('right', 'row-ch')}</button></div></div>
        <div class="sheet-foot" data-keep-kb><button class="btn btn-y" data-a="save"></button></div>`;
      const paint = () => { const t = tot(); $('[data-k]', ctx.el).textContent = `${num(t.kcal)} ккал`; setMacros(ctx.el, t); $$('[data-q]', ctx.el).forEach(b => b.classList.toggle('is-on', +b.dataset.q === grams)); };
      const where = () => { $('[data-meal]', ctx.el).textContent = F.mealLabel(m); $('[data-a="save"]', ctx.el).textContent = `Добавить ${into(m)}`; };
      const am = amount($('[data-amt]', ctx.el), { value: grams, onChange: v => { grams = v; paint(); } });
      paint(); where();
      ctx.el.addEventListener('click', e => {
        const q = e.target.closest('[data-q]'); if (q) { haptic('select'); am.set(+q.dataset.q); return; }
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'meal') mealSheet({ meal: m, onPick: id => { m = id; where(); } });
        else if (a === 'save') { haptic('success'); F.addEntry({ name: item.name, ...tot(), parts: [{ name: item.name, grams, k100: k }], meal: m, src, photo: item.photo }, date); ctx.close('saved'); onDone && onDone(); }
      });
    },
  });
}
/* своё блюдо: название и калории руками; вес и БЖУ — если известны */
function customSheet({ date, meal, name = '', onDone } = {}) {
  const fld = (k, label) => `<label class="row"><span class="row-main"><span class="row-t">${label}</span></span><input class="fa-in tnum" data-f="${k}" inputmode="decimal" placeholder="0" maxlength="5" autocomplete="off"></label>`;
  return openSheet({
    detents: ['auto'], className: 'fa-sheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Своё блюдо</h2></div>
        <div class="sheet-body can-scroll"><div class="group"><label class="row"><input class="fa-in is-name" data-f="name" placeholder="Название" value="${esc(name)}" maxlength="60" autocomplete="off" enterkeyhint="next"></label>${fld('kcal', 'Калории в порции')}</div>
          <button class="fa-link" data-a="more">Указать вес и БЖУ</button><div class="group" data-more hidden>${fld('grams', 'Вес, г')}${fld('p', 'Белки, г')}${fld('f', 'Жиры, г')}${fld('c', 'Углеводы, г')}</div></div>
        <div class="sheet-foot" data-keep-kb><button class="btn btn-y" data-a="save" disabled>Добавить ${into(meal || F.mealNow())}</button></div>`;
      const v = k => $(`[data-f="${k}"]`, ctx.el).value.trim(), val = k => Math.max(0, parseFloat(v(k).replace(',', '.')) || 0), ok = () => v('name').length > 1 && val('kcal') > 0;
      ctx.el.addEventListener('input', () => { $('[data-a="save"]', ctx.el).disabled = !ok(); });
      ctx.el.addEventListener('click', e => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (a === 'more') { haptic('select'); e.target.closest('[data-a]').remove(); $('[data-more]', ctx.el).hidden = false; ctx.refresh(); return; }
        if (a !== 'save' || !ok()) return; haptic('success');
        const rec = { name: v('name'), grams: Math.round(val('grams')), kcal: val('kcal'), p: val('p'), f: val('f'), c: val('c') };
        F.addEntry({ ...rec, meal: meal || F.mealNow(), src: 'manual' }, date); if (!F.isFav(rec.name)) F.toggleFav(rec);
        ctx.close('saved'); onDone && onDone();
      });
    },
  });
}
/* добавить продукт в состав: сначала то, что камера не видит (масло, соус, сахар, хлеб), дальше поиск по базе */
let hidden = null;
async function loadHidden() { if (hidden) return hidden; const out = []; for (const h of HIDDEN) { const x = (await F.searchFood(h.q, 1).catch(() => []))[0]; if (x && x.k100) out.push({ label: h.label, name: x.name, grams: h.grams, k100: x.k100, hidden: true }); } return (hidden = out); }
function pickSheet(onPick) {
  return openSheet({
    detents: [.86], className: 'fa-sheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><label class="field">${icon('search')}<input type="search" data-q placeholder="Продукт" autocomplete="off" enterkeyhint="search" aria-label="Поиск продукта"></label></div><div class="sheet-body can-scroll"><div data-list></div></div>`;
      let found = [], n = 0; const list = $('[data-list]', ctx.el);
      const rows = (a, val) => `<div class="group">${a.map((x, i) => `<button class="row" data-i="${i}"><span class="row-main"><span class="row-t">${esc(x.label || x.name)}</span></span><span class="row-v tnum">${val(x)}</span></button>`).join('')}</div>`;
      const start = async () => { const my = ++n, h = await loadHidden(); if (my !== n) return; found = h; list.innerHTML = `<h3 class="fa-h">Легко забыть</h3>${rows(h, x => `${x.grams} г`)}`; };
      start();
      ctx.el.addEventListener('input', async e => {
        if (!e.target.matches('[data-q]')) return; if (e.target.value.trim().length < 2) return start();
        const my = ++n, got = (await F.searchFood(e.target.value, 20).catch(() => [])).filter(x => x.k100); if (my !== n) return; found = got;
        list.innerHTML = got.length ? rows(got, x => `${num(x.portion || 100)} г`) : `<p class="fa-none">${T('Не нашли. Попробуйте короче: «рис», «сыр»')}</p>`;
      });
      ctx.el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; haptic('select'); const x = found[+b.dataset.i]; onPick({ name: x.name, grams: x.grams && x.hidden ? x.grams : x.portion || 100, k100: x.k100, hidden: x.hidden }); ctx.close(); });
    },
  });
}
/* короткий текст: подпись к снимку, «исправить словами» */
function noteSheet({ title, ph, value = '', max = 200, btn, onOk, empty = false }) {
  return openSheet({
    detents: ['auto'], className: 'fa-sheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${esc(title)}</h2></div><div class="sheet-body"><textarea class="fa-area" rows="2" maxlength="${max}" placeholder="${esc(ph)}" aria-label="${esc(title)}">${esc(value)}</textarea></div><div class="sheet-foot" data-keep-kb><button class="btn btn-y" ${empty || value.trim() ? '' : 'disabled'}>${esc(btn)}</button></div>`;
      const ta = $('textarea', ctx.el), b = $('.btn', ctx.el);
      ta.addEventListener('input', () => { b.disabled = !empty && ta.value.trim().length < 2; });
      b.addEventListener('click', () => { ta.blur(); const v = ta.value.trim(); ctx.close(); onOk(v); });
      setTimeout(() => ta.isConnected && ta.focus(), 350);
    },
  });
}

/* ───────── экран ввода ───────── */
screen('food-add', ctx => {
  const P = ctx.params, date = P.date ? String(P.date).slice(0, 10) : iso(now()), EDIT = P.edit || null;
  let mode = MODES.some(m => m.id === P.mode) ? P.mode : P.mode === 'fav' ? 'search' : 'photo', view = '', R = null, stream = null, det = null, detT = 0, busy = false, hint = '', q = '', said = '', gone = false, from = '';
  let meal = P.meal || F.mealNow(), added = [], skip = '', ex = 0;
  const root = ctx.el; root.classList.add('fa-screen');
  root.innerHTML = `<div class="fa-view" data-view></div><nav class="fa-modes" aria-label="Способ ввода" hidden><i></i>${MODES.map(m => `<button data-act="mode" data-id="${m.id}">${m.label}</button>`).join('')}</nav>`;
  const host = $('[data-view]', root), strip = $('.fa-modes', root);
  const close = () => { if (!gone) { gone = true; stopCam(); if (nav.top()?.el === root) nav.pop(); else nav.back(); } };
  const done = () => { toast(leftText(date), { icon: icon('check-circle-fill') }); close(); };
  /** Сменить вид: полоса способов живёт отдельно от содержимого, поэтому ползунок едет, а не прыгает */
  function set(name, html) {
    view = name; host.innerHTML = html; const on = ['cam', 'search', 'text'].includes(name); strip.hidden = !on; root.classList.remove('is-typing');
    root.classList.toggle('is-dark', name === 'cam'); strip.className = `fa-modes glass ${name === 'cam' ? 'on-photo' : ''}`;
    if (!on) return;
    $$('button', strip).forEach(b => { const x = b.dataset.id === mode; b.classList.toggle('is-on', x); b.setAttribute('aria-pressed', x); });
    thumb(); requestAnimationFrame(thumb);
  }
  const thumb = () => { const b = $('.is-on', strip), i = $('i', strip); if (b && b.offsetWidth) { i.style.width = `${b.offsetWidth}px`; i.style.transform = `translateX(${b.offsetLeft}px)`; requestAnimationFrame(() => requestAnimationFrame(() => i.classList.add('is-live'))); } };
  addEventListener('resize', thumb);

  /* камера */
  const canScan = 'BarcodeDetector' in window;
  async function startCam() {
    if (stream || gone || !CAM.includes(mode) || view !== 'cam') return;
    const box = $('.fa-cam', root); if (!box) return;
    if (mode === 'barcode' && !canScan) { box.classList.add('no-cam'); return; }      // этот телефон не умеет читать код с камеры: сразу предлагаем цифры
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (gone || view !== 'cam' || stream) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; const v = $('video', root); v.srcObject = s; await v.play().catch(() => { });
      const b2 = $('.fa-cam', root); b2?.classList.add('has-cam'); b2?.classList.remove('no-cam'); if (mode === 'barcode') watchCode();
    } catch { const b2 = $('.fa-cam', root); b2?.classList.add('no-cam'); b2?.classList.remove('has-cam'); }
  }
  function stopCam() { clearInterval(detT); detT = 0; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } const v = $('video', root); if (v) v.srcObject = null; }
  function watchCode() {
    clearInterval(detT); if (!canScan) return;
    try { det = det || new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] }); } catch { return; }
    detT = setInterval(async () => { if (busy || !stream) return; try { const r = await det.detect($('video', root)), c = r && r[0]?.rawValue; if (c && c !== skip) lookup(c); } catch { } }, 350);
  }
  const onVis = () => { if (document.hidden) stopCam(); else if (view === 'cam') startCam(); };
  document.addEventListener('visibilitychange', onVis);

  /* вид: камера (фото, штрихкод, этикетка). На кадре только затвор, галерея, подпись и способы ввода */
  const TIP = { photo: 'Вся тарелка в кадре', barcode: 'Наведите на штрихкод', label: 'Таблица «Пищевая ценность» в кадре' };
  function camView() {
    busy = false; const code = mode === 'barcode';
    set('cam', `<div class="fa fa-cam" data-mode="${mode}">
      <video class="fa-video" playsinline muted autoplay></video>
      <div class="fa-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <p class="fa-tip">${T(TIP[mode])}</p>
      <p class="fa-nocam">${T(code ? (canScan ? 'Камера закрыта. Введите цифры под штрихкодом' : 'Введите цифры под штрихкодом') : 'Нажмите на затвор, откроется камера')}</p>
      <div class="fa-top"><button class="ibtn glass on-photo" data-act="close" aria-label="Закрыть">${icon('x')}</button><span class="bar-sp"></span>${!F.canAI() && !code ? `<button class="fa-lock glass on-photo" data-act="pay">${icon('lock')}Открыть фото</button>` : ''}</div>
      <div class="fa-low">${code ? `<button class="fa-digits glass on-photo" data-act="digits">Ввести цифры</button>`
      : `<button class="fa-said glass on-photo" data-act="hint" ${hint ? '' : 'hidden'}>${esc(hint)}</button><div class="fa-ctl"><label class="fa-rb glass on-photo" data-act="gate" aria-label="Выбрать из галереи">${icon('image')}<input type="file" accept="image/*" data-file hidden></label>
          <button class="fa-shut" data-act="shot" aria-label="Снять"><i></i></button>
          <button class="fa-rb glass on-photo" data-act="hint" aria-label="Подписать снимок">${icon('pencil')}</button></div><input type="file" accept="image/*" capture="environment" data-file data-cam hidden>`}</div></div>`);
    startCam();
  }

  /* вид: поиск, сохранённое и недавнее. «+» добавляет обычную порцию сразу, строка открывает порцию */
  let listed = [], allFav = false;
  const seen = () => {      // недавнее: из памяти ввода, а если её нет — из дневника за две недели
    const out = [], names = new Set(F.favs().map(x => x.name.trim().toLowerCase())), put = x => { const k = x.name.trim().toLowerCase(); if (!names.has(k) && out.length < 12) { names.add(k); out.push({ ...x, kind: 'recent' }); } };
    F.recents().forEach(put);
    for (let i = 0; i < 14 && out.length < 12; i++) [...(F.foodState().days[iso(addDays(now(), -i))]?.items || [])].reverse().forEach(put);
    return out;
  };
  const yItems = () => { const y = iso(addDays(new Date(date + 'T12:00'), -1)); return { y, it: (F.foodState().days[y]?.items || []).filter(x => x.meal === meal) }; };
  const kcalOf = x => (x.k100 ? F.totalOf([{ grams: x.portion, k100: x.k100 }]).kcal : x.kcal);
  const itemRow = (x, i) => `<div class="fa-it"><button class="fa-it-b" data-act="item" data-i="${i}"><b>${esc(x.name)}</b><span class="tnum">${num(kcalOf(x))} ккал</span></button><button class="fa-it-p" data-keep-kb data-act="plus" data-i="${i}" aria-label="Добавить: ${esc(x.name)}">${icon('plus')}</button></div>`;
  const simple = (act, title) => `<button class="row" data-act="${act}"><span class="row-main"><span class="row-t">${esc(title)}</span></span>${icon('right', 'row-ch')}</button>`;
  async function paintList() {
    const box = $('[data-list]', root); if (!box) return; const my = q;
    if (q.trim().length < 2) {
      const all = F.favs().map(x => ({ ...x, kind: 'fav' })), fv = allFav ? all : all.slice(0, 5), rc = seen(), { it } = yItems(); listed = [...fv, ...rc];
      box.innerHTML = `<div class="group">${it.length ? `<div class="fa-it"><button class="fa-it-b" data-act="again"><b>Вчерашний ${esc(F.mealLabel(meal).toLowerCase())}</b><span class="tnum">${num(it.reduce((a, x) => a + x.kcal, 0))} ккал</span></button><button class="fa-it-p" data-act="again" aria-label="Повторить вчерашний приём">${icon('plus')}</button></div>` : ''}${simple('custom', 'Своё блюдо')}</div>
        ${fv.length ? `<h3 class="fa-h">Сохранённое</h3><div class="group">${fv.map((x, i) => itemRow(x, i)).join('')}${all.length > fv.length ? simple('allfav', `Ещё ${all.length - fv.length}`) : ''}</div>` : ''}
        ${rc.length ? `<h3 class="fa-h">Недавнее</h3><div class="group">${rc.map((x, i) => itemRow(x, fv.length + i)).join('')}</div>` : ''}`;
      return;
    }
    const got = await F.searchFood(q, 30).catch(() => []); if (my !== q || view !== 'search') return; listed = got;
    box.innerHTML = got.length ? `<div class="group">${got.map(itemRow).join('')}</div><div class="group">${simple('custom', 'Своё блюдо')}</div>`
      : `<p class="fa-none">Такого в базе нет</p><div class="group">${simple('tosay', 'Описать словами')}${simple('custom', 'Своё блюдо')}</div>`;
  }
  const paintAdded = () => { const b = $('[data-act="finish"]', root); if (b) b.hidden = !added.length; };
  function searchView() {
    stopCam();
    set('search', `<div class="fa fa-lite"><header class="bar"><button class="ibtn" data-act="close" aria-label="Закрыть">${icon('x')}</button><button class="fa-meal" data-act="where" aria-label="Приём пищи"><span>${esc(F.mealLabel(meal))}</span>${icon('down')}</button><span class="bar-sp"></span><button class="fa-fin" data-act="finish" hidden>Готово</button></header>
      <div class="fa-sbox"><label class="field">${icon('search')}<input type="search" data-q placeholder="Гречка, плов, творог" value="${esc(q)}" autocomplete="off" enterkeyhint="search" aria-label="Поиск продукта"></label></div>
      <div class="scroll fa-list"><div data-list></div></div></div>`);
    paintList(); paintAdded();
    if (!P.nofocus && !F.favs().length && !seen().length) setTimeout(() => { if (view === 'search') $('[data-q]', root)?.focus(); }, 420);
  }

  /* вид: словами */
  function textView() {
    stopCam(); const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    set('text', `<div class="fa fa-lite"><header class="bar"><button class="ibtn" data-act="close" aria-label="Закрыть">${icon('x')}</button></header>
      <div class="scroll fa-say"><h1 class="t-title">Что вы съели?</h1>
        <div class="fa-ta"><textarea data-say rows="3" maxlength="400" placeholder="${SAY[0][0].toUpperCase()}${SAY[0].slice(1)}" aria-label="Что вы съели">${esc(said)}</textarea><div class="fa-ta-b" data-keep-kb><button data-act="ex" ${said ? 'hidden' : ''}>Пример</button>${SR ? `<button class="fa-mic" data-act="mic" aria-label="Сказать голосом">${icon('mic')}</button>` : ''}</div></div></div>
      <footer class="foot" data-keep-kb><button class="btn btn-y" data-act="count" ${said.trim().length < 3 ? 'disabled' : ''}>Посчитать</button></footer></div>`);
    if (!P.nofocus) setTimeout(() => { if (view === 'text') $('[data-say]', root)?.focus(); }, 420);
  }
  const sayChanged = () => { $('[data-act="count"]', root).disabled = said.trim().length < 3; $('[data-act="ex"]', root).hidden = !!said.trim() && !SAY.includes(said); };
  function mic(btn) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
    try { const r = new SR(); r.lang = 'ru-RU'; r.interimResults = false; btn.classList.add('is-on'); r.onresult = e => { said = `${said} ${e.results[0][0].transcript}`.trim(); const ta = $('[data-say]', root); if (ta) { ta.value = said; sayChanged(); } }; r.onend = r.onerror = () => btn.classList.remove('is-on'); r.start(); haptic('medium'); } catch { btn.classList.remove('is-on'); }
  }

  /* вид: разбор идёт. Когда продукты найдены, они один раз всплывают стеклянными метками поверх снимка */
  async function analyze({ full = '', thumb: small = '', kind = mode, text = '' }) {
    if (busy) return; if (!ai()) return; busy = true; from = view; stopCam(); haptic('medium');
    set('scan', `<div class="fa fa-scan ${full ? '' : 'is-text'}">${full ? `<img src="${full}" alt=""><i class="fa-line"></i>` : `<p class="fa-scan-q">${esc(text)}</p>`}<div class="fa-scan-t" data-st role="status"><b>${full ? 'Смотрю, что на тарелке' : 'Считаю'}</b></div><div class="fa-top"><button class="ibtn ${full ? 'glass on-photo' : ''}" data-act="cancel" aria-label="Отменить">${icon('x')}</button></div></div>`);
    if (kind === 'label') $('[data-st] b', root).textContent = 'Читаю этикетку';
    const t0 = Date.now(), mine = $('.fa-scan', root), pause = ms => new Promise(r => setTimeout(r, ms)), off = () => gone || view !== 'scan' || $('.fa-scan', root) !== mine;
    try {
      const res = await F.recognize({ image: full, hint, mode: kind === 'text' ? 'text' : kind === 'label' ? 'label' : 'photo', text });
      const wait = 900 - (Date.now() - t0); if (wait > 0) await pause(wait);
      if (off()) return;
      if (full && !res.notFood && !res.demo) { haptic('light'); mine.classList.add('is-found'); $('[data-st]', root).innerHTML = res.parts.slice(0, 4).map((x, i) => `<span class="fa-tag glass on-photo" style="animation-delay:${i * 90}ms">${esc(x.name)}</span>`).join(''); await pause(1000); if (off()) return; }
      R = { ...res, portions: 1, meal, time: hhmm(new Date()), src: kind === 'text' ? 'text' : kind === 'label' ? 'label' : 'photo', thumb: small, full, text };
      busy = false; haptic(R.notFood ? 'warning' : 'success'); resView();
    } catch (e) {
      busy = false; if (off()) return;
      toast(typo(e && e.code === 'limit' ? 'Сегодня распознаваний слишком много. Запишите через поиск' : 'Не получилось распознать. Попробуйте ещё раз')); back1();
    }
  }
  const back1 = () => { R = null; busy = false; if (from === 'text') textView(); else if (from === 'search') searchView(); else camView(); };

  /* вид: результат и правка записи. Снимок и кнопка стоят на месте, перерисовываются только числа */
  const total = () => F.totalOf(R.parts, R.portions);
  const noWeight = i => R.noW && i === 0 && R.parts.length === 1;                       // запись без веса: калории известны, граммов человек не вводил
  const gramsText = (x, i) => (noWeight(i) ? 'не указан' : `${num(x.grams * R.portions)} г`);
  const noteText = () => (EDIT ? '' : R.demo ? R.note || 'Порции взяли обычные, проверьте граммы' : R.note || (R.src !== 'text' && R.conf < .55 ? 'Не уверены в порции, проверьте граммы' : ''));
  const tile = (act, title, val, data = '') => `<button class="row" data-act="${act}" ${data}><span class="row-main"><span class="row-t">${esc(title)}</span></span>${val ? `<span class="row-v tnum">${esc(val)}</span>` : ''}${icon('right', 'row-ch')}</button>`;
  function paintCard() {
    const t = total(), one = R.parts.length === 1 && R.parts[0].name.trim().toLowerCase() === (R.name || '').trim().toLowerCase(), note = noteText();
    $('[data-card]', root).innerHTML = `<button class="fa-kcal" data-act="why" aria-label="Примерно ${Math.round(t.kcal)} килокалорий. Насколько это точно"><span class="lead-n"><i>≈</i>${num(t.kcal)}<small>ккал</small></span>${icon('info')}</button>
      ${macros(t)}
      ${R.question && !EDIT ? `<div class="fa-ask"><p>${T(R.question)}</p><div><button data-act="answer" data-a="да">Да</button><button data-act="answer" data-a="нет">Нет</button><button data-act="fix">Иначе</button></div></div>` : ''}
      ${note ? `<p class="fa-note">${T(note)}</p>` : ''}
      <div class="group">${R.parts.map((x, i) => tile('part', one ? 'Вес' : x.name, gramsText(x, i), `data-i="${i}"`)).join('')}<button class="row" data-act="padd"><span class="row-main"><span class="row-t c-2">Добавить масло, соус, продукт</span></span>${icon('plus', 'row-ch fa-plus')}</button></div>
      <div class="group">${tile('por', 'Порций', porText(R.portions))}${tile('where', 'Приём пищи', EDIT ? `${F.mealLabel(R.meal)}, ${R.time}` : F.mealLabel(R.meal))}${tile('fix', 'Исправить словами')}</div>
      ${EDIT ? `<div class="fa-end"><button data-act="repeat">Повторить сегодня</button><button class="is-danger" data-act="remove">Удалить</button></div>` : ''}`;
    const b = $('[data-act="save"]', root); if (b) { b.textContent = EDIT ? 'Сохранить' : `Добавить ${into(R.meal)}`; b.disabled = !R.parts.length || t.kcal <= 0; }
  }
  function resView() {
    stopCam(); const img = R.full || R.thumbUrl || '', ph = !!(img || R.photoKey), glass = ph ? 'glass on-photo' : '';
    if (R.notFood && !R.parts.length) {
      const text = R.src === 'text';
      set('res', `<div class="fa fa-res ${img ? 'has-ph' : ''}">${img ? `<div class="fa-ph"><img src="${img}" alt=""></div>` : ''}<div class="fa-top"><button class="ibtn ${img ? glass : ''}" data-act="retake" aria-label="Назад">${icon('left')}</button></div>
        <div class="scroll fa-res-sc"><div class="fa-card is-in"><h1 class="t-title">${R.offline ? 'Нет связи' : text ? 'Не поняли, что это' : 'Еду не нашли'}</h1><div class="group">${R.offline ? tile('again', 'Попробовать ещё раз') : ''}${tile('retake', text ? 'Написать иначе' : 'Переснять')}${tile('mode', 'Найти в базе', '', 'data-id="search"')}${text ? '' : tile('mode', 'Описать словами', '', 'data-id="text"')}</div></div></div></div>`);
      return;
    }
    const fav = F.isFav(R.name);
    set('res', `<div class="fa fa-res ${ph ? 'has-ph' : ''}">${ph ? `<div class="fa-ph ${R.full ? 'is-in' : ''}"><img ${img ? `src="${img}"` : ''} alt=""></div>` : ''}
      <div class="scroll fa-res-sc"><div class="fa-card ${EDIT ? '' : 'is-in'}"><textarea class="fa-name" data-name rows="1" maxlength="60" aria-label="Название блюда" autocomplete="off" enterkeyhint="done">${esc(R.name)}</textarea><div data-card></div></div></div>
      <div class="fa-top"><button class="ibtn ${glass}" data-act="${EDIT ? 'close' : 'retake'}" aria-label="Назад">${icon(EDIT ? 'x' : 'left')}</button><b class="fa-top-t"></b><button class="ibtn ${glass} fa-fav" data-act="fav" aria-pressed="${fav}" aria-label="Сохранить блюдо">${icon(fav ? 'star-fill' : 'star')}</button></div>
      <footer class="foot"><button class="btn btn-y" data-act="save"></button></footer></div>`);
    paintCard();
    const nm = $('[data-name]', root), fit = () => { nm.style.height = 'auto'; nm.style.height = `${nm.scrollHeight}px`; };
    nm.addEventListener('input', () => { if (/\n/.test(nm.value)) { nm.value = nm.value.replace(/\s*\n\s*/g, ' ').trim(); nm.blur(); } fit(); }); fit(); requestAnimationFrame(fit);
    const sc = $('.fa-res-sc', root), top = $('.fa-top', root);                          // название ушло под шапку: она становится полосой с названием
    sc.addEventListener('scroll', () => { const on = nm.getBoundingClientRect().bottom < top.getBoundingClientRect().bottom; if (on !== top.classList.contains('is-solid')) { top.classList.toggle('is-solid', on); $('.fa-top-t', top).textContent = R.name; } }, { passive: true });
    if (R.photoKey && !R.thumbUrl) F.photoGet(R.photoKey).then(v => { if (view !== 'res' || !R) return; if (v) { R.thumbUrl = v; const im = $('.fa-ph img', root); if (im) im.src = v; } else { R.photoKey = ''; resView(); } });
  }
  /* лист граммов одной части состава; у записи без веса указанный вес не меняет калории */
  function partSheet(i) {
    const x = R.parts[i]; if (!x) return; const nw = noWeight(i), k0 = x.k100, w0 = R.noW; let g = Math.max(1, Math.round(x.grams * R.portions));
    const same = R.parts.length === 1, k = () => (nw ? Object.fromEntries(Object.entries(k0).map(([a, v]) => [a, v * w0 * R.portions / g])) : k0);
    openSheet({
      detents: ['auto'], className: 'fa-sheet',
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${esc(x.name)}</h2></div><div class="sheet-body"><div data-amt></div><p class="fa-live tnum" data-k></p></div>
          <div class="sheet-foot" data-keep-kb><button class="btn btn-y" data-a="ok">Готово</button>${same ? '' : '<button class="btn btn-quiet" data-a="del">Убрать из блюда</button>'}</div>`;
        const live = () => { $('[data-k]', c.el).textContent = `${num(F.totalOf([{ grams: g, k100: k() }]).kcal)} ккал`; };
        amount($('[data-amt]', c.el), { value: g, onChange: v => { g = v; live(); } }); live();
        c.el.addEventListener('click', e => {
          const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; haptic(a === 'del' ? 'light' : 'success'); document.activeElement?.blur?.();
          if (a === 'del') R.parts.splice(i, 1); else { if (nw) { x.k100 = k(); R.noW = 0; } x.grams = g / R.portions; }
          c.close(); paintCard();
        });
      },
    });
  }
  function porSheet() {
    let v = R.portions;
    openSheet({
      detents: ['auto'], className: 'fa-sheet',
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Сколько порций</h2></div><div class="sheet-body"><div data-amt></div><p class="fa-live tnum" data-k></p></div><div class="sheet-foot" data-keep-kb><button class="btn btn-y" data-a="ok">Готово</button></div>`;
        const live = () => { $('[data-k]', c.el).textContent = `${num(F.totalOf(R.parts, v).kcal)} ккал`; };
        amount($('[data-amt]', c.el), { value: v, unit: '', min: .5, max: 6, step: () => .5, text: porText, typed: false, onChange: x => { v = x; live(); } }); live();
        $('[data-a="ok"]', c.el).addEventListener('click', () => { haptic('success'); R.portions = v; c.close(); paintCard(); });
      },
    });
  }
  /* насколько точно: что стоит за знаком ≈ и сколько калорий в каждой части */
  function whySheet() {
    const why = { photo: 'По снимку видно продукты и примерный объём, вес оценён на глаз. Масло, соус и сахар камера не видит: добавьте их, если были', text: 'Вес взят обычный для такого описания. Если знаете точный, поправьте граммы', label: 'Цифры с этикетки. Проверьте, сколько граммов вы съели', barcode: 'Цифры из открытой базы товаров. Сверьте с упаковкой, если они кажутся странными', manual: 'Цифры, которые вы ввели сами' }[R.src] || 'Цифры из справочника продуктов. В вашем блюде они могут немного отличаться';
    const t = total();
    openSheet({ detents: ['auto'], className: 'fa-sheet', render(c) { c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Насколько это точно</h2></div><div class="sheet-body can-scroll"><p class="t-body c-2">${T(why)}</p><div class="group fa-why">${R.parts.map(x => `<div class="row"><span class="row-main"><span class="row-t">${esc(x.name)}</span></span><span class="row-v tnum">${num(F.totalOf([x], R.portions).kcal)} ккал</span></div>`).join('')}${R.noW ? '' : `<div class="row"><span class="row-main"><span class="row-t">Вес всего</span></span><span class="row-v tnum">${num(t.grams)} г</span></div>`}</div></div>`; } });
  }
  async function refix(say) {
    if (busy || !say.trim()) return; if (!ai()) return; busy = true; const card = $('.fa-card', root), btn = $('[data-act="save"]', root); card?.classList.add('is-busy'); if (btn) { btn.disabled = true; btn.textContent = 'Пересчитываем'; }
    let msg = '';
    try {
      const res = await F.recognize({ image: R.full || R.thumbUrl || '', mode: R.src === 'text' ? 'text' : R.src === 'label' ? 'label' : 'photo', text: R.text || '', hint, fix: { prev: { name: R.name, parts: R.parts.map(x => ({ name: x.name, grams: x.grams, k100: x.k100 })) }, say } });
      if (view !== 'res' || !R) { busy = false; return; }
      if (res && res.parts?.length && !res.demo) { R = { ...R, name: res.name, parts: res.parts, conf: res.conf, question: res.question, note: res.note, demo: false, notFood: false, noW: 0, fixSay: '' }; haptic('success'); const nm = $('[data-name]', root); if (nm) { nm.value = R.name; nm.dispatchEvent(new Event('input', { bubbles: true })); } } else { R.fixSay = say; msg = 'Пересчитать не получилось. Поправьте граммы'; }
    } catch (e) { if (R) R.fixSay = say; msg = e && e.code === 'limit' ? 'Сегодня распознаваний слишком много. Поправьте граммы' : 'Пересчитать не получилось. Поправьте граммы'; }
    busy = false; if (msg) toast(typo(msg)); card?.classList.remove('is-busy'); if (view === 'res' && R) paintCard();
  }
  async function save() {
    if (busy || !R.parts.length) return; busy = true; haptic('success');
    const t = total(), name = (R.name || '').trim() || 'Блюдо', rec = { name, grams: noWeight(0) ? 0 : t.grams, kcal: t.kcal, p: t.p, f: t.f, c: t.c, parts: R.parts.map(x => ({ name: x.name, grams: x.grams, k100: x.k100, hidden: x.hidden })), portions: R.portions, meal: R.meal, t: `${EDIT ? EDIT.date : date}T${R.time || hhmm(new Date())}`, conf: R.conf };
    if (EDIT) { F.updateEntry(EDIT.date, EDIT.id, rec); toast('Сохранено'); close(); return; }
    let photo = ''; if (R.thumb) { try { photo = await F.photoPut(R.thumb); } catch { } }
    F.addEntry({ ...rec, src: R.src, photo, note: hint || undefined }, date); done();
  }

  /* штрихкод: код с камеры или цифрами */
  function digits() {
    openSheet({
      detents: ['auto'], className: 'fa-sheet',
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Цифры под штрихкодом</h2></div><form class="sheet-body"><input class="fa-code tnum" inputmode="numeric" pattern="[0-9]*" maxlength="14" placeholder="4600000000000" aria-label="Цифры штрихкода" autocomplete="off" enterkeyhint="search"><button class="btn btn-y" type="submit" data-keep-kb disabled>Найти</button></form>`;
        const i = $('input', c.el), b = $('.btn', c.el);
        i.addEventListener('input', () => { i.value = i.value.replace(/\D/g, ''); b.disabled = i.value.length < 8; });
        $('form', c.el).addEventListener('submit', e => { e.preventDefault(); if (i.value.length < 8) return; i.blur(); c.close(); lookup(i.value); });
        setTimeout(() => i.isConnected && i.focus(), 350);
      },
    });
  }
  async function lookup(code) {
    if (busy) return; busy = true; haptic('medium'); const box = $('.fa-cam', root); box?.classList.add('is-find');
    const b = $('[data-act="digits"]', root); if (b) b.textContent = 'Ищем товар';
    let it = null, fail = false; try { it = await F.barcode(code); } catch { fail = true; }
    if (b) b.textContent = 'Ввести цифры'; box?.classList.remove('is-find');
    if (gone || view !== 'cam') { busy = false; return; }
    if (it) { skip = ''; portionSheet(it, { src: 'barcode', date, meal, onDone: done }).result.then(() => { busy = false; }); return; }
    haptic('warning'); skip = fail ? '' : code;
    openSheet({
      detents: ['auto'], className: 'fa-sheet', onClose: () => { busy = false; },
      render(c) {
        c.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${fail ? 'Нет связи с базой товаров' : 'Этого товара в базе нет'}</h2></div><div class="sheet-body"><div class="group">${fail ? '<button class="row" data-a="again"><span class="row-main"><span class="row-t">Попробовать ещё раз</span></span></button>' : ''}<button class="row" data-a="label"><span class="row-main"><span class="row-t">Снять этикетку</span></span>${icon('right', 'row-ch')}</button><button class="row" data-a="custom"><span class="row-main"><span class="row-t">Своё блюдо</span></span>${icon('right', 'row-ch')}</button></div></div>`;
        c.el.addEventListener('click', e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; haptic('select'); busy = false; c.close(); if (a === 'label') { mode = 'label'; stopCam(); camView(); } else if (a === 'custom') customSheet({ date, meal, onDone: done }); else c.result.then(() => lookup(code)); });
      },
    });
  }

  /* события */
  // data-keep-kb (core/platform.js) и отмена mousedown: поле не теряет фокус раньше нажатия, иначе полоса способов возвращается и кнопка уезжает из-под пальца
  root.addEventListener('mousedown', e => { if (e.target.closest('.fa-lite [data-keep-kb]')) e.preventDefault(); });
  root.addEventListener('change', async e => {
    const f = e.target.matches('[data-file]') && e.target.files && e.target.files[0]; if (!f) return;
    try { const ph = await F.prepPhoto(f); analyze({ ...ph, kind: mode === 'label' ? 'label' : 'photo' }); } catch { toast('Не получилось открыть снимок'); } e.target.value = '';
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('[data-q]')) { q = t.value; paintList(); }
    else if (t.matches('[data-say]')) { said = t.value; sayChanged(); }
    else if (t.matches('[data-name]')) R.name = t.value;
  });
  // человек сам встал в поле или печатает — клавиатура открыта, полоса способов уступает место; фокус, поставленный нами, её не прячет (iPhone клавиатуру не покажет)
  const typing = e => { if (e.target.matches('[data-q], [data-say]')) root.classList.add('is-typing'); };
  root.addEventListener('pointerup', typing); root.addEventListener('input', typing); root.addEventListener('focusout', () => root.classList.remove('is-typing'));
  /* повтор прошлой записи: состав приводится к съеденному весу, если тогда было не одна порция */
  const plain = x => { const w = (x.parts || []).reduce((a, y) => a + (+y.grams || 0), 0), k = x.grams && w ? x.grams / w : 1; return { name: x.name, grams: x.grams || 0, kcal: x.kcal, p: x.p, f: x.f, c: x.c, parts: x.parts && x.parts.map(y => ({ ...y, grams: y.grams * k })), photo: x.photo }; };
  ctx.acts({
    close, finish: done, cancel: () => { busy = false; back1(); }, pay: () => ai(), digits,
    gate: (b, e) => { if (!F.canAI()) { e.preventDefault(); ai(); } },
    hint: () => { haptic('select'); noteSheet({ title: mode === 'label' ? 'Сколько вы съели' : 'Что на тарелке', ph: mode === 'label' ? 'Половина пачки' : 'Плов с бараниной, без масла', value: hint, max: 120, btn: 'Готово', empty: true, onOk: v => { hint = v; const p = $('.fa-said', root); if (p) { p.textContent = v; p.hidden = !v; } } }); },
    mode: b => { const id = b.dataset.id; if (id === mode && view !== 'res') return; haptic('select'); mode = id; R = null; busy = false; if (CAM.includes(id)) { stopCam(); camView(); } else if (id === 'search') searchView(); else textView(); },
    shot: async () => {
      if (busy) return; if (!F.canAI()) { ai(); return; }
      const v = $('video', root); if (!stream || !v.videoWidth) { $('[data-cam]', root)?.click(); return; }
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); haptic('heavy');
      try { const ph = await F.prepPhoto(c.toDataURL('image/jpeg', .9)); analyze({ ...ph, kind: mode === 'label' ? 'label' : 'photo' }); } catch { toast('Снимок не получился. Попробуйте ещё раз'); }
    },
    /* «+»: обычная порция сразу в дневник, экран остаётся открытым */
    plus: b => {
      const x = listed[+b.dataset.i]; if (!x || b.classList.contains('is-ok')) return; haptic('success');
      const e = x.k100 ? F.fromBase(x) : plain(x), rec = F.addEntry({ ...e, meal, src: x.kind === 'fav' ? 'fav' : 'search' }, date);
      added.push(rec.id); paintAdded(); b.classList.add('is-ok'); b.innerHTML = icon('check'); const back = () => { b.classList.remove('is-ok'); b.innerHTML = icon('plus'); }; setTimeout(back, 1600);
      toast(`Добавлено ${into(meal)}${rec.grams ? `, ${num(rec.grams)} г` : ''}`, { action: { label: 'Вернуть', fn: () => { F.removeEntry(date, rec.id); added = added.filter(id => id !== rec.id); paintAdded(); back(); } } });
    },
    item: b => { const x = listed[+b.dataset.i]; if (!x) return; haptic('select'); $('[data-q]', root)?.blur(); if (!x.k100 && !x.grams) { F.addEntry({ ...plain(x), meal, src: x.kind === 'fav' ? 'fav' : 'search' }, date); return done(); } portionSheet(x.k100 ? x : { ...x, portion: x.grams }, { src: x.kind === 'fav' ? 'fav' : 'search', date, meal, onDone: done }); },
    custom: () => { haptic('select'); $('[data-q]', root)?.blur(); customSheet({ date, meal, name: view === 'search' && q.trim().length > 1 ? q.trim() : '', onDone: done }); },
    allfav: () => { haptic('select'); allFav = true; paintList(); },
    again: () => { const n = F.copyMeal(yItems().y, date, meal); if (n) { haptic('success'); done(); } },
    tosay: () => { haptic('select'); said = q; mode = 'text'; textView(); },
    ex: () => { said = SAY[ex++ % SAY.length]; const ta = $('[data-say]', root); ta.value = said; sayChanged(); haptic('select'); },
    mic: b => mic(b), count: () => { const v = said.trim(); if (v.length >= 3) { $('[data-say]', root)?.blur(); analyze({ kind: 'text', text: v }); } },
    again: () => analyze({ full: R.full, thumb: R.thumb, kind: R.src, text: R.text }),
    retake: () => { haptic('light'); back1(); },
    fav: b => { const on = F.toggleFav({ name: (R.name || 'Блюдо').trim(), ...total(), ...(noWeight(0) ? { grams: 0 } : {}), parts: R.parts, photo: R.photoKey }); haptic(on ? 'success' : 'select'); b.setAttribute('aria-pressed', on); b.innerHTML = icon(on ? 'star-fill' : 'star'); toast(on ? 'Блюдо в сохранённых' : 'Убрано из сохранённых'); },
    why: () => { haptic('select'); whySheet(); }, part: b => { haptic('select'); partSheet(+b.dataset.i); }, por: () => { haptic('select'); porSheet(); },
    padd: () => { haptic('select'); pickSheet(x => { const had = x.hidden && R.parts.find(y => y.name === x.name), g = x.grams / R.portions; if (had) had.grams += g; else R.parts.push({ ...x, grams: g }); paintCard(); }); },
    where: () => { haptic('select'); if (view === 'res') mealSheet({ meal: R.meal, time: R.time, onPick: id => { R.meal = id; paintCard(); }, onTime: v => { R.time = v; paintCard(); } }); else mealSheet({ meal, onPick: id => { meal = id; const l = $('.fa-meal span', root); if (l) l.textContent = F.mealLabel(id); paintList(); } }); },
    fix: () => { haptic('select'); if (!F.canAI()) { ai(); return; } noteSheet({ title: 'Что исправить', ph: 'Это булгур, порция меньше', value: R.fixSay || '', btn: 'Пересчитать', onOk: refix }); },
    answer: b => refix(`${R.question} — ${b.dataset.a}`),
    save, remove: () => { haptic('warning'); const g = F.removeEntry(EDIT.date, EDIT.id); toast('Запись удалена', g ? { action: { label: 'Вернуть', fn: () => F.addEntry(g, EDIT.date) } } : {}); close(); },
    repeat: () => { haptic('success'); const t = total(); F.addEntry({ name: R.name, ...t, grams: noWeight(0) ? 0 : t.grams, parts: R.parts.map(x => ({ ...x })), portions: R.portions, src: 'fav', photo: R.photoKey }, iso(now())); toast(leftText(), { icon: icon('check-circle-fill') }); close(); },
  });

  /* старт */
  if (EDIT) {
    const e = F.entryOf(EDIT.date, EDIT.id);
    if (!e) set('gone', `<div class="fa fa-lite"><header class="bar"><button class="ibtn" data-act="close" aria-label="Закрыть">${icon('x')}</button></header><p class="fa-none">Этой записи уже нет</p></div>`);
    else {
      const por = +e.portions || 1, okPor = por >= .5 && por <= 6 && por * 2 % 1 === 0, parts = e.parts && e.parts.length ? e.parts.map(x => ({ ...x, k100: x.k100 || k100Of(x) })) : [{ name: e.name, grams: (e.grams || 100) / por, k100: k100Of({ ...e, grams: e.grams || 100 }) }];
      const d = new Date(e.t); R = { name: e.name, parts, portions: okPor ? por : 1, meal: e.meal, time: /T\d\d:\d\d$/.test(e.t || '') ? e.t.slice(11, 16) : isNaN(d) ? hhmm(new Date()) : hhmm(d), src: e.src, photoKey: e.photo || '', conf: e.conf ?? 1, question: '', note: '', demo: false, notFood: false, noW: e.grams ? 0 : parts[0]?.grams || 0 };
      if (!okPor) R.parts.forEach(x => { x.grams = x.grams * por; });
      resView();
    }
  } else if (mode === 'search') searchView(); else if (mode === 'text') textView(); else camView();

  return {
    show() { thumb(); if (view === 'cam') startCam(); }, hide() { stopCam(); },
    destroy() { gone = true; stopCam(); document.removeEventListener('visibilitychange', onVis); removeEventListener('resize', thumb); },
    back() { if (view === 'scan') { busy = false; back1(); return true; } if (view === 'res' && !EDIT && R) { back1(); return true; } return false; },
  };
});

/** Открыть ввод еды. mode: 'photo' | 'barcode' | 'label' | 'search' | 'text' | 'fav'; date — день дневника; meal — приём пищи */
export function openAdd({ mode = 'photo', date, meal } = {}) { return nav.push('food-add', { mode, date, meal }); }
/** Правка записи дневника: граммы, порции, приём пищи, удалить, повторить сегодня */
export function openEntry(date, id) { return nav.push('food-add', { edit: { date: String(date).slice(0, 10), id } }); }
route('scan', arg => openAdd({ mode: arg || 'photo' }));
route('food-add', arg => openAdd({ mode: arg || 'photo' }));
