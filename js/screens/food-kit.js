// Общие детали питания для человека и для тренера: БЖУ тремя полосками, столбики недели, правка нормы.
import { $, $$, esc, num } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { normSet, NORM_LIM } from '../data/food.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MACRO = [['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы']];

/** Белки, жиры, углеводы: полоска и «съедено / норма». */
export const macros = (eat, tg) => `<div class="mx">${MACRO.map(([k, name]) => `<div class="is-${k}"><span>${name}</span><i><u style="transform:scaleX(${clamp(eat[k] / (tg[k] || 1), 0, 1).toFixed(3)})"></u></i><b>${num(eat[k])}<small> / ${num(tg[k])} г</small></b></div>`).join('')}</div>`;

/** Столбики дней: высота — доля нормы этого дня, черта — норма. days: [{date, pct, status, today, label}] */
export function dayBars(days, { sel = '', act = 'bar', dense = false } = {}) {
  const top = Math.max(1.2, ...days.map(d => d.pct || 0));
  return `<div class="kb ${dense ? 'is-dense' : ''}"><i class="kb-line" style="bottom:calc(24px + (100% - 24px) * ${(1 / top).toFixed(3)})"></i>${days.map(d => `<button class="kb-d is-${d.status} ${d.today ? 'is-today' : ''} ${d.date === sel ? 'is-sel' : ''}" data-act="${act}" data-d="${d.date}" aria-label="${esc(d.aria || d.date)}"><span class="kb-t"><u style="height:${d.status === 'none' ? 0 : Math.max(4, (d.pct || 0) / top * 100).toFixed(1)}%"></u></span><em>${esc(d.label)}</em></button>`).join('')}</div>`;
}

/** Правка нормы: калории крупно, под ними доли и три столбца БЖУ. Числа всегда сходятся (normSet). Число можно нажать и набрать.
 *  host — пустой элемент; norm — { kcal, p, f, c, add }; onChange(norm). → { get value(), set(norm) } */
export function normEditor(host, norm, { onChange = () => { }, add = true, weight = 0 } = {}) {
  let n = { ...norm };
  const STEP = { kcal: 50, p: 5, f: 5, c: 10, add: 50 };
  const btn = (k, d) => `<button type="button" class="ne-b" data-ne="${k}" data-s="${d}" aria-label="${d < 0 ? 'Меньше' : 'Больше'}">${icon(d < 0 ? 'minus' : 'plus')}</button>`;
  const inp = (k, label) => `<input class="tnum" data-nk="${k}" inputmode="numeric" pattern="[0-9]*" maxlength="4" aria-label="${label}" autocomplete="off">`;
  host.innerHTML = `<div class="ne">
    <div class="ne-k">${btn('kcal', -1)}<label>${inp('kcal', 'Калории')}<span>ккал в день</span></label>${btn('kcal', 1)}</div>
    <div class="ne-bar" aria-hidden="true">${MACRO.map(([k]) => `<i class="is-${k}"></i>`).join('')}</div>
    <div class="ne-m">${MACRO.map(([k, name]) => `<div class="is-${k}"><span>${name}</span><label>${inp(k, name)}<small>г</small></label>${weight ? `<em class="tnum" data-pk="${k}"></em>` : ''}<div>${btn(k, -1)}${btn(k, 1)}</div></div>`).join('')}</div>
    ${add ? `<div class="ne-add"><span>В день тренировки</span>${btn('add', -1)}<b class="tnum" data-add></b>${btn('add', 1)}</div>` : ''}</div>`;
  const paint = (skip) => {
    $$('[data-nk]', host).forEach(i => { if (i !== skip) i.value = i.dataset.nk === 'kcal' ? num(n.kcal) : String(n[i.dataset.nk]); });
    const kc = { p: n.p * 4, f: n.f * 9, c: n.c * 4 }; $$('.ne-bar i', host).forEach((b, x) => { b.style.flexGrow = Math.max(1, kc[MACRO[x][0]]); });
    if (weight) $$('[data-pk]', host).forEach(e => { e.textContent = `${(n[e.dataset.pk] / weight).toFixed(1).replace('.', ',')} г/кг`; });
    const a = $('[data-add]', host); if (a) a.textContent = n.add ? `+${num(n.add)}` : 'без прибавки';
  };
  const put = (k, v, skip) => { const was = n; n = normSet(n, k, v); paint(skip); if (JSON.stringify(was) !== JSON.stringify(n)) onChange(n, k); };
  // долгое нажатие повторяет шаг
  let t = 0, rep = 0;
  const stop = () => { clearTimeout(t); clearInterval(rep); };
  const step = b => { const k = b.dataset.ne, d = +b.dataset.s, s = STEP[k]; haptic('select'); put(k, (d > 0 ? Math.floor(n[k] / s + 1e-9) + 1 : Math.ceil(n[k] / s - 1e-9) - 1) * s); };
  host.addEventListener('pointerdown', e => { const b = e.target.closest('[data-ne]'); if (!b) return; stop(); t = setTimeout(() => { rep = setInterval(() => step(b), 110); }, 420); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) host.addEventListener(ev, stop);
  host.addEventListener('click', e => { const b = e.target.closest('[data-ne]'); if (b) step(b); });
  host.addEventListener('focusin', e => { const i = e.target.closest('[data-nk]'); if (i) { i.value = String(n[i.dataset.nk]); requestAnimationFrame(() => i.select()); } });
  host.addEventListener('focusout', e => { const i = e.target.closest('[data-nk]'); if (!i) return; const v = parseInt(i.value.replace(/\D/g, ''), 10); if (!isNaN(v) && v !== n[i.dataset.nk]) put(i.dataset.nk, clamp(v, ...NORM_LIM[i.dataset.nk])); else paint(); });
  host.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-nk]')) e.target.blur(); });
  paint();
  return { get value() { return n; }, set(v) { n = { ...v }; paint(); }, put };
}
