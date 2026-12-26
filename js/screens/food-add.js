// «Питание», ввод еды: один экран на все способы — фото, штрихкод, этикетка, поиск по базе, описание словами — и разбор блюда.
// openAdd({ mode, date, meal }) открывает ввод, openEntry(date, id) — правку записи в том же виде разбора.
// От касания «Сфотографировать еду» до записи — три касания: затвор → «Записать». Вся арифметика — в data/food.js.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, typo, iso, addDays } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { now } from '../data/model.js';
import { RULES } from '../data/rules.js';
import { route } from './routes.js';
import * as F from '../data/food.js';

const svg = p => `<svg class="ic" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d="${p}"/></svg>`;
const IC = {
  camera: svg('M208,56H180.28L166.65,35.56A8,8,0,0,0,160,32H96a8,8,0,0,0-6.65,3.56L75.71,56H48A24,24,0,0,0,24,80V192a24,24,0,0,0,24,24H208a24,24,0,0,0,24-24V80A24,24,0,0,0,208,56Zm8,136a8,8,0,0,1-8,8H48a8,8,0,0,1-8-8V80a8,8,0,0,1,8-8H80a8,8,0,0,0,6.66-3.56L100.28,48h55.43l13.63,20.44A8,8,0,0,0,176,72h32a8,8,0,0,1,8,8ZM128,88a44,44,0,1,0,44,44A44.05,44.05,0,0,0,128,88Zm0,72a28,28,0,1,1,28-28A28,28,0,0,1,128,160Z'),
  barcode: svg('M232,48V88a8,8,0,0,1-16,0V56H184a8,8,0,0,1,0-16h40A8,8,0,0,1,232,48ZM72,200H40V168a8,8,0,0,0-16,0v40a8,8,0,0,0,8,8H72a8,8,0,0,0,0-16Zm152-40a8,8,0,0,0-8,8v32H184a8,8,0,0,0,0,16h40a8,8,0,0,0,8-8V168A8,8,0,0,0,224,160ZM32,96a8,8,0,0,0,8-8V56H72a8,8,0,0,0,0-16H32a8,8,0,0,0-8,8V88A8,8,0,0,0,32,96ZM80,80a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,80,80Zm104,88V88a8,8,0,0,0-16,0v80a8,8,0,0,0,16,0ZM144,80a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,144,80Zm-32,0a8,8,0,0,0-8,8v80a8,8,0,0,0,16,0V88A8,8,0,0,0,112,80Z'),
};
const MODES = [{ id: 'photo', label: 'Фото' }, { id: 'barcode', label: 'Штрихкод' }, { id: 'label', label: 'Этикетка' }, { id: 'search', label: 'Поиск' }, { id: 'text', label: 'Словами' }];
const CAM = ['photo', 'barcode', 'label'];
const HIDDEN = [{ label: 'ложка масла', q: 'масло подсолнечное', grams: 10 }, { label: 'соус', q: 'соус', grams: 20 }, { label: 'сахар', q: 'сахар', grams: 7 }, { label: 'хлеб', q: 'хлеб', grams: 30 }];
const SAY = ['гречка с курицей и салат', 'два яйца и тост с маслом', 'тарелка плова и чай с сахаром'];
const PORT = [[.5, '½'], [1, '1'], [1.5, '1½'], [2, '2']];
const n0 = v => String(Math.round(v || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const n1 = v => String(Math.round((v || 0) * 10) / 10).replace('.', ',');
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const stepOf = g => (g < 60 ? 5 : g < 300 ? 10 : 25);
const k100Of = x => (x.k100 ? x.k100 : (() => { const g = (+x.grams || 100) / 100; return { kcal: Math.round((x.kcal || 0) / g), p: Math.round((x.p || 0) / g * 10) / 10, f: Math.round((x.f || 0) / g * 10) / 10, c: Math.round((x.c || 0) / g * 10) / 10 }; })());
const mealChips = cur => `<div class="chips fa-meals" data-scroll>${F.meals().map(m => `<button class="chip ${m.id === cur ? 'is-on' : ''}" data-act="meal" data-id="${m.id}" aria-pressed="${m.id === cur}">${esc(m.label)}</button>`).join('')}</div>`;
const macros = t => `<div class="fa-mac"><span class="is-p"><b data-mp>${n0(t.p)}</b><em>белки, г</em></span><span class="is-f"><b data-mf>${n0(t.f)}</b><em>жиры, г</em></span><span class="is-c"><b data-mc>${n0(t.c)}</b><em>углеводы, г</em></span></div>`;
function leftToast() {
  try { if (!F.isSetup()) return 'Записано'; const l = F.dayOf(now()).left.kcal; return l >= 0 ? `Записано. Осталось ${n0(l)} ккал` : `Записано. Сверх нормы ${n0(-l)} ккал`; } catch { return 'Записано'; }
}
/** Умный ввод: проверить доступ; первый раз — начать пробные дни. false — показан экран с вариантами доступа */
function ai() {
  if (!F.canAI()) { haptic('warning'); import('./food.js').then(m => (m.openPaywall ? m.openPaywall('photo') : toast('Фото и ввод словами закрыты. Дневник работает'))).catch(() => toast('Фото и ввод словами закрыты. Дневник работает')); return false; }
  if (F.premium().state === 'none') { F.startTrial(); if (F.premium().state === 'trial') toast(`Пробные ${RULES.foodTrialDays} дней начались`); }
  return true;
}

/* ───────── лист порции: продукт из базы, штрихкода, сохранённых ───────── */
function portionSheet(item, { src = 'search', date, meal, onDone } = {}) {
  const k = k100Of(item), base = Math.round(+item.portion || +item.grams || 100);
  let grams = base, m = meal || F.mealNow();
  const tot = () => F.totalOf([{ name: item.name, grams, k100: k }]);
  return openSheet({
    detents: ['auto'], className: 'fa-sheet',
    render(ctx) {
      const paint = () => { const t = tot(); $('[data-g]', ctx.el).value = grams; $('[data-k]', ctx.el).textContent = n0(t.kcal); $('[data-mp]', ctx.el).textContent = n0(t.p); $('[data-mf]', ctx.el).textContent = n0(t.f); $('[data-mc]', ctx.el).textContent = n0(t.c); $('[data-save] span', ctx.el).textContent = `Записать · ${n0(t.kcal)} ккал`; $$('[data-q]', ctx.el).forEach(b => b.classList.toggle('is-on', +b.dataset.q === grams)); };
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">${esc(item.name)}</h2><p class="t-foot c-2">${n0(k.kcal)} ккал на 100 г</p></div>
        <div class="sheet-body">
          <div class="fa-gram"><button class="fa-pm" data-act="minus" aria-label="Меньше">${icon('minus')}</button><label><input data-g type="number" inputmode="numeric" value="${grams}" aria-label="Граммы"><span>г</span></label><button class="fa-pm" data-act="plus" aria-label="Больше">${icon('plus')}</button></div>
          <div class="chips fa-quick" data-scroll>${[[base, base === 100 ? '100 г' : `${item.unit || 'порция'} · ${base} г`], ...(base === 100 ? [] : [[100, '100 г']]), [base * 2, `×2 · ${base * 2} г`], ...(base >= 100 ? [[Math.round(base / 2), `половина · ${Math.round(base / 2)} г`]] : [])].map(([g, l]) => `<button class="chip" data-act="quick" data-q="${g}">${esc(l)}</button>`).join('')}</div>
          <div class="fa-sum"><span class="fa-kc"><b data-k></b><em>ккал</em></span>${macros({ p: 0, f: 0, c: 0 })}</div>
          ${mealChips(m)}
        </div>
        <div class="sheet-foot"><button class="btn btn-y" data-save data-act="save"><span></span></button></div>`;
      paint();
      const set = g => { grams = Math.max(1, Math.min(3000, Math.round(g) || 1)); paint(); };
      ctx.el.addEventListener('input', e => { if (e.target.matches('[data-g]')) { grams = Math.max(1, Math.min(3000, +e.target.value || 1)); const v = e.target.value; paint(); e.target.value = v; } });
      ctx.el.addEventListener('click', e => {
        const b = e.target.closest('[data-act]'); if (!b) return; const a = b.dataset.act;
        if (a === 'minus') { haptic('select'); set(grams - stepOf(grams)); } else if (a === 'plus') { haptic('select'); set(grams + stepOf(grams)); }
        else if (a === 'quick') { haptic('select'); set(+b.dataset.q); }
        else if (a === 'meal') { haptic('select'); m = b.dataset.id; $$('[data-act="meal"]', ctx.el).forEach(x => x.classList.toggle('is-on', x.dataset.id === m)); }
        else if (a === 'save') { haptic('success'); const t = tot(); F.addEntry({ name: item.name, ...t, parts: [{ name: item.name, grams, k100: k }], meal: m, src, photo: item.photo }, date); ctx.close('saved'); onDone && onDone(); }
      });
    },
  });
}
/* своё блюдо: название и цифры руками */
function customSheet({ date, meal, name = '', onDone } = {}) {
  const fld = (k, label, ph, mode = 'decimal') => `<label class="field fa-fld"><span>${label}</span><input data-f="${k}" inputmode="${mode}" placeholder="${ph}" autocomplete="off"></label>`;
  return openSheet({
    detents: ['auto'], className: 'fa-sheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Своё блюдо</h2><p class="t-foot c-2">${typo('Цифры на порцию, которую съели. Вес можно не указывать. Блюдо сохранится в «Сохранённых»')}</p></div>
        <div class="sheet-body can-scroll"><label class="field"><input data-f="name" placeholder="Название" value="${esc(name)}" autocomplete="off" enterkeyhint="next"></label>
          <div class="fa-grid2">${fld('kcal', 'Ккал', '0', 'numeric')}${fld('grams', 'Вес, г', '—', 'numeric')}${fld('p', 'Белки', '0')}${fld('f', 'Жиры', '0')}${fld('c', 'Углеводы', '0')}</div></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="save" disabled>Записать</button></div>`;
      const v = k => $(`[data-f="${k}"]`, ctx.el).value.trim(), num = k => Math.max(0, parseFloat(v(k).replace(',', '.')) || 0), ok = () => v('name').length > 1 && num('kcal') > 0;
      ctx.el.addEventListener('input', () => { $('[data-act="save"]', ctx.el).disabled = !ok(); });
      ctx.el.addEventListener('click', e => {
        if (!e.target.closest('[data-act="save"]') || !ok()) return; haptic('success');
        const rec = { name: v('name'), grams: Math.round(num('grams')), kcal: num('kcal'), p: num('p'), f: num('f'), c: num('c') };
        F.addEntry({ ...rec, meal: meal || F.mealNow(), src: 'manual' }, date); if (!F.isFav(rec.name)) F.toggleFav(rec);
        ctx.close('saved'); onDone && onDone();
      });
    },
  });
}
/* добавить продукт в состав блюда: поиск по базе в листе */
function pickSheet(onPick) {
  return openSheet({
    detents: [.86], className: 'fa-sheet',
    render(ctx) {
      ctx.el.innerHTML = `<div class="sheet-head"><label class="field">${icon('search')}<input type="search" data-q placeholder="Что добавить: масло, хлеб, соус" autocomplete="off" enterkeyhint="search"></label></div><div class="sheet-body can-scroll"><div data-list><p class="t-call c-2 fa-none">${typo('Начните писать название продукта')}</p></div></div>`;
      let found = [], n = 0;
      ctx.el.addEventListener('input', async e => { if (!e.target.matches('[data-q]')) return; const my = ++n; found = (await F.searchFood(e.target.value, 20).catch(() => [])).filter(x => x.k100); if (my !== n) return; $('[data-list]', ctx.el).innerHTML = found.length ? `<div class="group">${found.map((x, i) => `<button class="row" data-i="${i}"><span class="row-main"><span class="row-t">${esc(x.name)}</span><span class="row-s">${n0(x.k100.kcal)} ккал на 100 г</span></span>${icon('plus', 'row-ch')}</button>`).join('')}</div>` : `<p class="t-call c-2 fa-none">${typo('Не нашли. Попробуйте короче: «рис», «сыр», «масло»')}</p>`; });
      ctx.el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; haptic('select'); const x = found[+b.dataset.i]; onPick({ name: x.name, grams: x.portion || 100, k100: x.k100 }); ctx.close(); });
      setTimeout(() => $('[data-q]', ctx.el)?.focus(), 350);
    },
  });
}

/* ───────── экран ввода ───────── */
screen('food-add', ctx => {
  const P = ctx.params, date = P.date ? String(P.date).slice(0, 10) : iso(now()), EDIT = P.edit || null;
  let mode = MODES.some(m => m.id === P.mode) ? P.mode : P.mode === 'fav' ? 'search' : 'photo', view = '', R = null, stream = null, det = null, detT = 0, busy = false, hint = '', q = '', said = '', gone = false, hidden = null, from = '';
  const root = ctx.el; root.classList.add('fa-screen');
  const close = () => { if (!gone) { gone = true; stopCam(); if (nav.top()?.el === root) nav.pop(); else nav.back(); } };
  const done = () => { toast(leftToast(), { icon: icon('check-circle-fill') }); close(); };
  const strip = () => `<nav class="fa-modes" aria-label="Способ ввода">${MODES.map(m => `<button data-act="mode" data-id="${m.id}" class="${m.id === mode ? 'is-on' : ''}" aria-pressed="${m.id === mode}">${m.label}</button>`).join('')}</nav>`;

  /* камера */
  async function startCam() {
    if (stream || gone || !CAM.includes(mode) || view !== 'cam') return;
    const box = $('.fa-cam', root); if (!box) return;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
      if (gone || view !== 'cam') { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; const v = $('video', root); v.srcObject = s; await v.play().catch(() => { });
      box.classList.add('has-cam'); box.classList.remove('no-cam'); if (mode === 'barcode') watchCode();
    } catch { box.classList.add('no-cam'); box.classList.remove('has-cam'); }
  }
  function stopCam() { clearInterval(detT); detT = 0; if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } const v = $('video', root); if (v) v.srcObject = null; }
  function watchCode() {
    clearInterval(detT); if (!('BarcodeDetector' in window)) return;
    try { det = det || new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] }); } catch { return; }
    detT = setInterval(async () => { if (busy || !stream) return; try { const r = await det.detect($('video', root)); if (r && r[0]?.rawValue) lookup(r[0].rawValue); } catch { } }, 350);
  }
  const onVis = () => { if (document.hidden) stopCam(); else if (view === 'cam') startCam(); };
  document.addEventListener('visibilitychange', onVis);

  /* вид: камера (фото, штрихкод, этикетка) */
  const TIP = { photo: 'Вся тарелка в кадре, сверху или чуть сбоку', barcode: 'Наведите на штрихкод на упаковке', label: 'Снимите таблицу «Пищевая ценность» на упаковке' };
  function camView() {
    view = 'cam'; busy = false; const p = F.premium();
    root.innerHTML = `<div class="fa fa-cam" data-mode="${mode}">
      <video class="fa-video" playsinline muted autoplay></video>
      <div class="fa-nocam"><span class="fa-nocam-i">${mode === 'barcode' ? IC.barcode : IC.camera}</span><b>${mode === 'barcode' ? 'Камера недоступна' : mode === 'label' ? 'Снимите этикетку' : 'Снимите тарелку'}</b><p>${typo(mode === 'barcode' ? 'Введите цифры под штрихкодом — найдём товар так же' : 'Откроется камера телефона. Можно выбрать готовый снимок')}</p>${mode === 'barcode' ? '' : `<label class="btn fa-pick">${IC.camera}<span>Выбрать или снять фото</span><input type="file" accept="image/*" capture="environment" data-file hidden></label>`}</div>
      <div class="fa-top"><button class="ibtn on-photo" data-act="close" aria-label="Закрыть">${icon('x')}</button><span class="bar-sp"></span>${p.state === 'trial' ? `<span class="fa-pill">Пробные дни: ${p.daysLeft}</span>` : p.state === 'none' ? `<span class="fa-pill">${RULES.foodTrialDays} дней бесплатно</span>` : !p.ai && mode !== 'barcode' ? `<button class="fa-pill is-warn" data-act="pay">Умный ввод закрыт</button>` : ''}</div>
      <div class="fa-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <p class="fa-tip">${typo(TIP[mode])}</p>
      <div class="fa-low">
        ${mode === 'barcode' ? `<form class="fa-code" data-code><input inputmode="numeric" pattern="[0-9]*" maxlength="14" placeholder="Или цифры под штрихкодом" aria-label="Цифры штрихкода" autocomplete="off"><button type="submit" aria-label="Найти">${icon('search')}</button></form><div class="fa-miss" data-miss hidden></div>`
      : `<label class="fa-hint"><input data-hint maxlength="120" placeholder="${mode === 'label' ? 'Сколько съели? Необязательно' : 'Что на тарелке? Необязательно'}" value="${esc(hint)}" autocomplete="off" enterkeyhint="done"></label>
        <div class="fa-ctl"><label class="fa-gal" aria-label="Выбрать из галереи">${icon('image')}<input type="file" accept="image/*" data-file hidden></label><button class="fa-shut" data-act="shot" aria-label="Снять"><i></i></button><span class="fa-gal is-ghost"></span></div>`}
        ${strip()}
      </div></div>`;
    startCam();
  }

  /* вид: поиск */
  function yesterdayLine() { const y = iso(addDays(new Date(date + 'T12:00'), -1)), m = P.meal || F.mealNow(), it = (F.foodState().days[y]?.items || []).filter(x => x.meal === m); return it.length ? `<button class="row has-ic" data-act="again"><span class="row-ic">${icon('refresh')}</span><span class="row-main"><span class="row-t">Повторить вчерашний ${esc(F.mealLabel(m).toLowerCase())}</span><span class="row-s">${esc(typo(it.map(x => x.name).slice(0, 3).join(', ')))} · ${n0(it.reduce((a, x) => a + x.kcal, 0))} ккал</span></span></button>` : ''; }
  let listed = [];
  const itemRow = (x, i) => { const k = x.k100 ? F.totalOf([{ grams: x.portion, k100: x.k100 }]).kcal : x.kcal; return `<button class="row" data-act="item" data-i="${i}"><span class="row-main"><span class="row-t">${esc(x.name)}</span><span class="row-s">${n0(k)} ккал · ${x.k100 ? `${esc(x.unit || 'порция')} ${n0(x.portion)} г` : x.grams ? `${n0(x.grams)} г` : 'порция'}${x.kind === 'fav' ? ' · сохранённое' : x.kind === 'recent' ? ' · недавнее' : ''}</span></span>${icon('plus', 'row-ch')}</button>`; };
  async function paintList() {
    const host = $('[data-list]', root); if (!host) return; const my = q;
    if (q.trim().length < 2) {
      const fv = F.favs().map(x => ({ ...x, kind: 'fav' })), rc = F.recents().filter(x => !F.isFav(x.name)).slice(0, 12).map(x => ({ ...x, kind: 'recent' })); listed = [...fv, ...rc];
      host.innerHTML = `<div class="group">${yesterdayLine()}<button class="row has-ic" data-act="custom"><span class="row-ic">${icon('pencil')}</span><span class="row-main"><span class="row-t">Своё блюдо</span><span class="row-s">Название и калории руками</span></span></button></div>
        ${fv.length ? `<h3 class="fa-h">Сохранённые</h3><div class="group">${fv.map((x, i) => itemRow(x, i)).join('')}</div>` : ''}
        ${rc.length ? `<h3 class="fa-h">Недавние</h3><div class="group">${rc.map((x, i) => itemRow(x, fv.length + i)).join('')}</div>` : ''}
        ${!fv.length && !rc.length ? `<p class="t-call c-2 fa-none">${typo('Здесь появятся блюда, которые вы уже записывали: второй раз — одно касание')}</p>` : ''}`;
      return;
    }
    const got = await F.searchFood(q, 30).catch(() => []); if (my !== q || view !== 'search') return; listed = got;
    host.innerHTML = got.length ? `<div class="group">${got.map(itemRow).join('')}</div><div class="group fa-more"><button class="row has-ic" data-act="custom"><span class="row-ic">${icon('pencil')}</span><span class="row-main"><span class="row-t">Нет нужного? Своё блюдо</span></span></button></div>`
      : `<p class="t-call c-2 fa-none">${typo('В базе такого нет. Опишите блюдо словами или запишите его руками')}</p><div class="group"><button class="row has-ic" data-act="tosay"><span class="row-ic">${icon('sparkle')}</span><span class="row-main"><span class="row-t">Описать словами</span><span class="row-s">Посчитаем по описанию</span></span></button><button class="row has-ic" data-act="custom"><span class="row-ic">${icon('pencil')}</span><span class="row-main"><span class="row-t">Своё блюдо</span></span></button></div>`;
  }
  function searchView() {
    view = 'search'; stopCam();
    root.innerHTML = `<div class="fa fa-lite"><header class="bar"><button class="ibtn" data-act="close" aria-label="Закрыть">${icon('x')}</button><div class="bar-title is-fixed">${EDIT ? 'Добавить' : esc(F.mealLabel(P.meal || F.mealNow()))}</div></header>
      <div class="fa-sbox"><label class="field">${icon('search')}<input type="search" data-q placeholder="Гречка, плов, творог" value="${esc(q)}" autocomplete="off" enterkeyhint="search" aria-label="Поиск продукта"></label></div>
      <div class="scroll fa-list"><div data-list></div></div>${strip()}</div>`;
    paintList(); if (!P.nofocus) setTimeout(() => { if (view === 'search') $('[data-q]', root)?.focus(); }, 420);
  }

  /* вид: словами */
  function textView() {
    view = 'text'; stopCam();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    root.innerHTML = `<div class="fa fa-lite"><header class="bar"><button class="ibtn" data-act="close" aria-label="Закрыть">${icon('x')}</button><div class="bar-title is-fixed">Словами</div></header>
      <div class="scroll fa-say"><h1 class="t-title">Что вы съели?<span> ${typo('Напишите как другу, мы посчитаем')}</span></h1>
        <div class="fa-ta"><textarea data-say rows="3" maxlength="400" placeholder="тарелка плова и чай с сахаром">${esc(said)}</textarea>${SR ? `<button class="fa-mic" data-act="mic" aria-label="Сказать голосом">${icon('mic')}</button>` : ''}</div>
        <div class="fa-ex">${SAY.map(s => `<button class="chip" data-act="ex">${esc(s)}</button>`).join('')}</div>
        <button class="btn btn-y" data-act="count" ${said.trim().length < 3 ? 'disabled' : ''}>${icon('sparkle')}Посчитать</button></div>${strip()}</div>`;
    if (!P.nofocus) setTimeout(() => { if (view === 'text') $('[data-say]', root)?.focus(); }, 420);
  }
  function mic(btn) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
    try { const r = new SR(); r.lang = 'ru-RU'; r.interimResults = false; btn.classList.add('is-on'); r.onresult = e => { said = `${said} ${e.results[0][0].transcript}`.trim(); const ta = $('[data-say]', root); if (ta) { ta.value = said; $('[data-act="count"]', root).disabled = said.length < 3; } }; r.onend = r.onerror = () => btn.classList.remove('is-on'); r.start(); haptic('medium'); } catch { btn.classList.remove('is-on'); }
  }

  /* вид: разбор идёт */
  const STEPS = ['Нахожу продукты', 'Оцениваю порцию', 'Считаю калории'];
  async function analyze({ full = '', thumb = '', kind = mode, text = '' }) {
    if (busy) return; if (!ai()) return; busy = true; from = view; stopCam(); view = 'scan'; haptic('medium');
    root.innerHTML = `<div class="fa fa-scan ${full ? '' : 'is-text'}">${full ? `<img src="${full}" alt="">` : `<p class="fa-scan-q">${esc(text)}</p>`}<i class="fa-line"></i><div class="fa-scan-t"><b data-st>${STEPS[0]}</b><span class="fa-dots"><i></i><i></i><i></i></span></div><div class="fa-top"><button class="ibtn on-photo" data-act="cancel" aria-label="Отменить">${icon('x')}</button></div></div>`;
    let i = 0; const tm = setInterval(() => { const el = $('[data-st]', root); if (el && i < STEPS.length - 1) el.textContent = STEPS[++i]; }, 1100), t0 = Date.now();
    try {
      const res = await F.recognize({ image: full, hint, mode: kind === 'text' ? 'text' : kind === 'label' ? 'label' : 'photo', text });
      const wait = 1300 - (Date.now() - t0); if (wait > 0) await new Promise(r => setTimeout(r, wait));
      clearInterval(tm); if (gone || view !== 'scan') return;
      R = { ...res, portions: 1, meal: P.meal || F.mealNow(), time: hhmm(new Date()), src: kind === 'text' ? 'text' : kind === 'label' ? 'label' : 'photo', thumb, full, text };
      busy = false; haptic(R.notFood ? 'warn' : 'success'); resView(true);
    } catch (e) {
      clearInterval(tm); busy = false; if (gone) return;
      toast(typo(e && e.code === 'limit' ? 'Сегодня распознаваний слишком много. Запишите через поиск' : 'Не получилось распознать. Попробуйте ещё раз')); back1();
    }
  }
  const back1 = () => { R = null; busy = false; if (from === 'text') textView(); else if (from === 'search') searchView(); else camView(); };

  /* вид: результат и правка записи */
  const total = () => F.totalOf(R.parts, R.portions);
  function paintTotals() {
    const t = total(), set = (k, v) => { const el = $(`[data-${k}]`, root); if (el) el.textContent = v; };
    set('kc', n0(t.kcal)); set('gr', `${n0(t.grams)} г`); set('mp', n0(t.p)); set('mf', n0(t.f)); set('mc', n0(t.c));
    R.parts.forEach((x, i) => { const el = $(`[data-pk="${i}"]`, root); if (el) el.textContent = `${n0(F.totalOf([x], R.portions).kcal)} ккал`; });
    const b = $('[data-save] span', root); if (b) b.textContent = `${EDIT ? 'Сохранить' : 'Записать'} · ${n0(t.kcal)} ккал`;
    const sv = $('[data-save]', root); if (sv) sv.disabled = !R.parts.length || t.kcal <= 0;
  }
  async function loadHidden() { if (hidden) return hidden; hidden = []; for (const h of HIDDEN) { const x = (await F.searchFood(h.q, 1).catch(() => []))[0]; if (x && x.k100) hidden.push({ ...h, name: x.name, k100: x.k100 }); } return hidden; }
  function resView(first) {
    view = 'res'; stopCam(); const sc = $('.fa-res-sc', root), keep = sc ? sc.scrollTop : 0, t = total(), img = R.full || R.thumbUrl || '';
    const notes = [R.demo && !EDIT ? `<p class="fa-note">${icon('info')}<span>${typo(R.note || 'Пример: сервер распознавания не подключён. Проверьте состав и граммы')}</span></p>` : '', !R.demo && R.note ? `<p class="fa-note">${icon('info')}<span>${esc(typo(R.note))}</span></p>` : '',
      !R.demo && !EDIT && R.src !== 'text' && R.conf < .55 ? `<p class="fa-note">${icon('info')}<span>${typo('Не уверены в порции. Поправьте граммы, если видите иначе')}</span></p>` : ''].join('');
    if (R.notFood && !R.parts.length) {
      root.innerHTML = `<div class="fa fa-res is-none">${img ? `<div class="fa-ph"><img src="${img}" alt=""></div>` : ''}<div class="fa-top"><button class="ibtn ${img ? 'on-photo' : ''}" data-act="retake" aria-label="Назад">${icon('left')}</button></div>
        <div class="scroll fa-res-sc"><div class="fa-card ${first ? 'is-in' : ''}"><h1 class="t-title">Еду не нашли<span> ${typo(R.src === 'text' ? 'Опишите иначе или найдите блюдо в базе' : 'Переснимите ближе или запишите иначе')}</span></h1>
          <div class="group fa-ways"><button class="row has-ic" data-act="retake"><span class="row-ic">${R.src === 'text' ? icon('pencil') : IC.camera}</span><span class="row-main"><span class="row-t">${R.src === 'text' ? 'Написать иначе' : 'Переснять'}</span></span>${icon('right', 'row-ch')}</button>
          <button class="row has-ic" data-act="mode" data-id="search"><span class="row-ic">${icon('search')}</span><span class="row-main"><span class="row-t">Найти в базе</span></span>${icon('right', 'row-ch')}</button>
          ${R.src === 'text' ? '' : `<button class="row has-ic" data-act="mode" data-id="text"><span class="row-ic">${icon('sparkle')}</span><span class="row-main"><span class="row-t">Описать словами</span></span>${icon('right', 'row-ch')}</button>`}</div></div></div></div>`;
      return;
    }
    root.innerHTML = `<div class="fa fa-res ${img ? 'has-ph' : ''}">${img ? `<div class="fa-ph"><img src="${img}" alt=""></div>` : ''}
      <div class="fa-top"><button class="ibtn ${img ? 'on-photo' : ''}" data-act="${EDIT ? 'close' : 'retake'}" aria-label="Назад">${icon(EDIT ? 'x' : 'left')}</button><span class="bar-sp"></span><button class="ibtn ${img ? 'on-photo' : ''} fa-fav ${F.isFav(R.name) ? 'is-on' : ''}" data-act="fav" aria-label="Сохранить блюдо">${icon(F.isFav(R.name) ? 'star-fill' : 'star')}</button></div>
      <div class="scroll fa-res-sc"><div class="fa-card ${first ? 'is-in' : ''}">
        <textarea class="fa-name" data-name rows="1" maxlength="60" aria-label="Название блюда" autocomplete="off" enterkeyhint="done">${esc(R.name)}</textarea>
        <div class="fa-big"><span class="fa-kc"><i>≈</i><b data-kc>${n0(t.kcal)}</b><em>ккал</em></span><span class="fa-gr" data-gr>${n0(t.grams)} г</span></div>
        ${macros(t)}
        ${R.question && !EDIT ? `<div class="fa-ask"><p>${esc(typo(R.question))}</p><div class="fa-ask-a"><button class="chip" data-act="answer" data-a="да">Да</button><button class="chip" data-act="answer" data-a="нет">Нет</button><button class="chip" data-act="fixopen">Ответить иначе</button></div></div>` : ''}
        <div class="fa-row"><span class="fa-lab">Порций</span><div class="fa-port" role="group">${PORT.map(([v, l]) => `<button data-act="port" data-v="${v}" class="${v === R.portions ? 'is-on' : ''}" aria-pressed="${v === R.portions}">${l}</button>`).join('')}</div></div>
        ${notes}<h3 class="fa-h">Состав</h3>
        <div class="fa-parts">${R.parts.map((x, i) => `<div class="fa-part"><div class="fa-part-t"><b>${esc(x.name)}</b><span data-pk="${i}">${n0(F.totalOf([x], R.portions).kcal)} ккал</span></div>
          <div class="fa-part-g"><button class="fa-pm is-s" data-act="pminus" data-i="${i}" aria-label="Меньше">${icon('minus')}</button><label><input type="number" inputmode="numeric" data-pg="${i}" value="${Math.round(x.grams)}" aria-label="Граммы: ${esc(x.name)}"><span>г</span></label><button class="fa-pm is-s" data-act="pplus" data-i="${i}" aria-label="Больше">${icon('plus')}</button><button class="fa-del" data-act="pdel" data-i="${i}" aria-label="Убрать ${esc(x.name)}">${icon('x')}</button></div></div>`).join('')}</div>
        <button class="fa-add" data-act="padd">${icon('plus')}Добавить продукт</button>
        <div class="fa-hid" data-hid></div>
        ${EDIT ? '' : `<form class="fa-fix" data-fix><label class="field">${icon('sparkle')}<input data-fixq maxlength="200" placeholder="Исправить словами: это булгур, порция меньше" value="${esc(R.fixSay || '')}" autocomplete="off" enterkeyhint="send" aria-label="Исправить словами"></label><button type="submit" class="fa-send" aria-label="Пересчитать">${icon('send')}</button></form>`}
        <h3 class="fa-h">Когда</h3>${mealChips(R.meal)}
        <label class="fa-time"><span>Время</span><input type="time" data-time value="${esc(R.time)}"></label>
        ${EDIT ? `<div class="group fa-edit"><button class="row has-ic" data-act="repeat"><span class="row-ic">${icon('refresh')}</span><span class="row-main"><span class="row-t">Повторить сегодня</span><span class="row-s">Записать то же ещё раз</span></span></button><button class="row has-ic is-danger" data-act="remove"><span class="row-ic">${icon('trash')}</span><span class="row-main"><span class="row-t">Удалить</span></span></button></div>` : ''}
      </div></div>
      <footer class="foot"><button class="btn btn-y" data-save data-act="save"><span>${EDIT ? 'Сохранить' : 'Записать'} · ${n0(t.kcal)} ккал</span></button></footer></div>`;
    const nm = $('[data-name]', root);
    if (nm) { const fit = () => { nm.style.height = 'auto'; nm.style.height = `${nm.scrollHeight}px`; }; nm.addEventListener('input', () => { if (/\n/.test(nm.value)) { nm.value = nm.value.replace(/\s*\n\s*/g, ' ').trim(); nm.blur(); } fit(); }); fit(); requestAnimationFrame(fit); }
    const s2 = $('.fa-res-sc', root); if (s2 && keep) s2.scrollTop = keep;
    paintTotals();
    loadHidden().then(h => { const el = $('[data-hid]', root); if (el && h.length) el.innerHTML = `<div class="chips" data-scroll>${h.map((x, i) => `<button class="chip" data-act="hid" data-i="${i}">+ ${esc(x.label)}</button>`).join('')}</div><p class="t-foot c-3">${typo(R.src === 'photo' && !EDIT ? 'Масло, соус и сахар камера не видит. Добавьте, если были' : 'Масло, соус и сахар легко забыть. Добавьте, если были')}</p>`; });
    if (R.photoKey && !R.thumbUrl) F.photoGet(R.photoKey).then(v => { if (v && view === 'res') { R.thumbUrl = v; resView(); } });
  }
  async function refix(say) {
    if (busy || !say.trim()) return; if (!ai()) return; busy = true; const card = $('.fa-card', root); card?.classList.add('is-busy');
    try { const res = await F.recognize({ image: R.full || '', mode: R.src === 'text' ? 'text' : R.src === 'label' ? 'label' : 'photo', text: R.text || '', hint, fix: { prev: { name: R.name, parts: R.parts.map(x => ({ name: x.name, grams: x.grams, k100: x.k100 })) }, say } }); if (res && res.parts?.length && !res.demo) { R = { ...R, name: res.name, parts: res.parts, conf: res.conf, question: res.question, note: res.note, demo: false, notFood: false, fixSay: '' }; haptic('success'); } else { R.fixSay = say; toast(typo('Сейчас пересчитать не получилось, поправьте граммы руками')); } }
    catch (e) { R.fixSay = say; toast(typo(e && e.code === 'limit' ? 'Сегодня распознаваний слишком много, поправьте граммы руками' : 'Сейчас пересчитать не получилось, поправьте граммы руками')); }
    busy = false; if (view === 'res') resView();
  }
  async function save() {
    if (busy || !R.parts.length) return; busy = true; haptic('success');
    const t = total(), name = (R.name || '').trim() || 'Блюдо', rec = { name, grams: R.noW && R.parts.length === 1 && Math.round(R.parts[0].grams) === R.noW ? 0 : t.grams, kcal: t.kcal, p: t.p, f: t.f, c: t.c, parts: R.parts.map(x => ({ name: x.name, grams: x.grams, k100: x.k100, hidden: x.hidden })), portions: R.portions, meal: R.meal, t: `${EDIT ? EDIT.date : date}T${R.time || hhmm(new Date())}`, conf: R.conf };
    if (EDIT) { F.updateEntry(EDIT.date, EDIT.id, rec); toast('Сохранено'); close(); return; }
    let photo = ''; if (R.thumb) { try { photo = await F.photoPut(R.thumb); } catch { } }
    F.addEntry({ ...rec, src: R.src, photo, note: hint || undefined }, date); done();
  }

  /* штрихкод */
  async function lookup(code) {
    if (busy) return; busy = true; haptic('medium'); const miss = $('[data-miss]', root); if (miss) { miss.hidden = false; miss.innerHTML = `<p>Ищем товар…</p>`; }
    let it = null; try { it = await F.barcode(code); } catch { }
    if (gone || view !== 'cam') { busy = false; return; }
    if (it) { if (miss) miss.hidden = true; const sh = portionSheet(it, { src: 'barcode', date, meal: P.meal, onDone: done }); sh.result.then(() => { busy = false; }); return; }
    busy = false; haptic('warning');
    if (miss) miss.innerHTML = `<p>${typo(navigator.onLine === false ? 'Нет сети: базу товаров не открыть' : 'Этого товара в базе нет')}</p><div><button class="chip" data-act="mode" data-id="label">Снять этикетку</button><button class="chip" data-act="custom">Ввести руками</button></div>`;
  }

  /* события */
  root.addEventListener('change', async e => {
    const f = e.target.matches('[data-file]') && e.target.files && e.target.files[0]; if (!f) return;
    try { const ph = await F.prepPhoto(f); analyze({ ...ph, kind: mode === 'label' ? 'label' : 'photo' }); } catch { toast('Не получилось открыть снимок'); } e.target.value = '';
  });
  root.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('[data-hint]')) hint = t.value;
    else if (t.matches('[data-q]')) { q = t.value; paintList(); }
    else if (t.matches('[data-say]')) { said = t.value; $('[data-act="count"]', root).disabled = said.trim().length < 3; }
    else if (t.matches('[data-name]')) R.name = t.value;
    else if (t.matches('[data-time]')) R.time = t.value;
    else if (t.matches('[data-pg]')) { const x = R.parts[+t.dataset.pg]; if (x) { x.grams = Math.max(0, Math.min(3000, +t.value || 0)); paintTotals(); } }
  });
  root.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.matches('[data-code]')) { const v = $('input', e.target).value.replace(/\D/g, ''); if (v.length >= 8) { $('input', e.target).blur(); lookup(v); } else toast('В штрихкоде 8 или 13 цифр'); }
    else if (e.target.matches('[data-fix]')) { const i = $('[data-fixq]', e.target); const v = i.value; i.blur(); refix(v); }
  });
  const stepPart = (i, dir) => { const x = R.parts[i]; if (!x) return; haptic('select'); const s = stepOf(x.grams); x.grams = Math.max(s, Math.min(3000, Math.round((x.grams + dir * s) / s) * s)); const inp = $(`[data-pg="${i}"]`, root); if (inp) inp.value = x.grams; paintTotals(); };
  ctx.acts({
    close, cancel: () => { busy = false; back1(); }, pay: () => ai(),
    mode: b => { const id = b.dataset.id; if (id === mode && view !== 'res') return; haptic('select'); mode = id; R = null; busy = false; if (CAM.includes(id)) { stopCam(); camView(); } else if (id === 'search') searchView(); else textView(); },
    shot: async () => {
      if (busy) return; const v = $('video', root); if (!stream || !v.videoWidth) { $('[data-file]', root)?.click(); return; }
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); haptic('heavy');
      try { const ph = await F.prepPhoto(c.toDataURL('image/jpeg', .9)); analyze({ ...ph, kind: mode === 'label' ? 'label' : 'photo' }); } catch { toast('Снимок не получился. Попробуйте ещё раз'); }
    },
    item: b => { const x = listed[+b.dataset.i]; if (!x) return; haptic('select'); $('[data-q]', root)?.blur(); if (!x.k100 && !x.grams) { F.addEntry({ name: x.name, grams: 0, kcal: x.kcal, p: x.p, f: x.f, c: x.c, meal: P.meal || F.mealNow(), src: x.kind === 'fav' ? 'fav' : 'search' }, date); return done(); } portionSheet(x.k100 ? x : { ...x, portion: x.grams || 100, unit: 'как в прошлый раз' }, { src: x.kind === 'fav' ? 'fav' : 'search', date, meal: P.meal, onDone: done }); },
    custom: () => { haptic('select'); customSheet({ date, meal: P.meal, name: view === 'search' && q.trim().length > 1 ? q.trim() : '', onDone: done }); },
    again: () => { const y = iso(addDays(new Date(date + 'T12:00'), -1)), n = F.copyMeal(y, date, P.meal || F.mealNow()); if (n) { haptic('success'); done(); } },
    tosay: () => { said = q; mode = 'text'; textView(); },
    ex: b => { said = b.textContent; const ta = $('[data-say]', root); ta.value = said; $('[data-act="count"]', root).disabled = false; haptic('select'); },
    mic: b => mic(b), count: () => { const v = said.trim(); if (v.length >= 3) { $('[data-say]', root)?.blur(); analyze({ kind: 'text', text: v }); } },
    retake: () => { haptic('light'); back1(); },
    fav: b => { const on = F.toggleFav({ name: (R.name || 'Блюдо').trim(), ...total(), parts: R.parts, photo: R.photoKey }); haptic(on ? 'success' : 'select'); b.classList.toggle('is-on', on); b.innerHTML = icon(on ? 'star-fill' : 'star'); toast(on ? 'Блюдо сохранено: в следующий раз — одно касание' : 'Убрано из сохранённых'); },
    port: b => { haptic('select'); R.portions = +b.dataset.v; $$('[data-act="port"]', root).forEach(x => x.classList.toggle('is-on', x === b)); paintTotals(); },
    pminus: b => stepPart(+b.dataset.i, -1), pplus: b => stepPart(+b.dataset.i, 1),
    pdel: b => { haptic('light'); R.parts.splice(+b.dataset.i, 1); resView(); },
    padd: () => { haptic('select'); pickSheet(x => { R.parts.push(x); resView(); }); },
    hid: b => { const h = hidden[+b.dataset.i]; if (!h) return; haptic('select'); const had = R.parts.find(x => x.name === h.name); if (had) had.grams += h.grams; else R.parts.push({ name: h.name, grams: h.grams, k100: h.k100, hidden: true }); resView(); },
    answer: b => refix(`${R.question} — ${b.dataset.a}`), fixopen: () => { const i = $('[data-fixq]', root); if (i) { i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus(); } },
    meal: b => { haptic('select'); R.meal = b.dataset.id; $$('.fa-res [data-act="meal"]', root).forEach(x => x.classList.toggle('is-on', x === b)); },
    save, remove: () => { haptic('warning'); const g = F.removeEntry(EDIT.date, EDIT.id); toast('Запись удалена', g ? { action: { label: 'Вернуть', fn: () => F.addEntry(g, EDIT.date) } } : {}); close(); },
    repeat: () => { haptic('success'); const t = total(); F.addEntry({ name: R.name, ...t, parts: R.parts.map(x => ({ ...x })), portions: R.portions, src: 'fav', photo: R.photoKey }, iso(now())); toast(leftToast(), { icon: icon('check-circle-fill') }); close(); },
  });

  /* старт */
  if (EDIT) {
    const e = F.entryOf(EDIT.date, EDIT.id);
    if (!e) { root.innerHTML = `<div class="fa fa-lite"><header class="bar"><button class="ibtn" data-act="close">${icon('x')}</button></header><p class="t-call c-2 fa-none">Этой записи уже нет.</p></div>`; }
    else {
      const por = e.portions || 1, parts = e.parts && e.parts.length ? e.parts.map(x => ({ ...x, k100: x.k100 || k100Of(x) })) : [{ name: e.name, grams: Math.round((e.grams || 100) / por), k100: k100Of({ ...e, grams: e.grams || 100 }) }];
      const d = new Date(e.t); R = { name: e.name, parts, portions: PORT.some(([v]) => v === por) ? por : 1, meal: e.meal, time: /T\d\d:\d\d$/.test(e.t || '') ? e.t.slice(11, 16) : isNaN(d) ? hhmm(new Date()) : hhmm(d), src: e.src, photoKey: e.photo || '', conf: e.conf ?? 1, question: '', note: '', demo: false, notFood: false, noW: e.grams ? 0 : Math.round(parts[0]?.grams || 0) };
      if (!PORT.some(([v]) => v === por)) R.parts.forEach(x => { x.grams = Math.round(x.grams * por); });
      resView(true);
    }
  } else if (mode === 'search') searchView(); else if (mode === 'text') textView(); else camView();

  return {
    show() { if (view === 'cam') startCam(); }, hide() { stopCam(); },
    destroy() { gone = true; stopCam(); document.removeEventListener('visibilitychange', onVis); },
    back() { if (view === 'scan') { busy = false; back1(); return true; } if (view === 'res' && !EDIT && R) { back1(); return true; } return false; },
  };
});

/** Открыть ввод еды. mode: 'photo' | 'barcode' | 'label' | 'search' | 'text' | 'fav'; date — день дневника; meal — приём пищи */
export function openAdd({ mode = 'photo', date, meal } = {}) { return nav.push('food-add', { mode, date, meal }); }
/** Правка записи дневника: граммы, порции, приём пищи, удалить, повторить сегодня */
export function openEntry(date, id) { return nav.push('food-add', { edit: { date: String(date).slice(0, 10), id } }); }
route('scan', arg => openAdd({ mode: arg || 'photo' }));
route('food-add', arg => openAdd({ mode: arg || 'photo' }));
