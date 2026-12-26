// Общие детали раздела «Тренировки»: обложка, живой показ упражнения, строка упражнения, скачивание для зала без сети.
import { $, $$, esc, plural, typo } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { env, haptic, online } from '../core/platform.js';
import { toast } from '../core/sheet.js';
import { side } from '../data/model.js';
import { EXERCISES, exercise, media, plan, kgText } from '../data/exercises.js';

/** Свёрнутая строка: заголовок, по касанию — подробности. Стили .tr-d в train.css */
export const fold = (title, value, html, cls = '') => `<details class="tr-d ${cls}"><summary class="row"><span class="row-main"><span class="row-t">${title}</span></span>${value ? `<span class="row-v">${esc(value)}</span>` : ''}${icon('down', 'row-ch')}</summary><div class="tr-d-b">${html}</div></details>`;

export const T = s => esc(typo(s));
export const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const exWord = n => `${n} ${plural(n, 'упражнение', 'упражнения', 'упражнений')}`;
export const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
export const norm = t => String(t).toLowerCase().replace(/ё/g, 'е').replace(/[«»"—–-]/g, ' ').replace(/\s+/g, ' ').trim();
export const dayText = t => { const a = new Date(t), b = new Date(); a.setHours(12, 0, 0, 0); b.setHours(12, 0, 0, 0); const d = Math.round((b - a) / 864e5); return d <= 0 ? 'сегодня' : d === 1 ? 'вчера' : d < 7 ? `${d} ${plural(d, 'день', 'дня', 'дней')} назад` : a.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); };
/** Значение подхода словами: «40 кг × 10», «12 повторов», «30 сек», «10 мин» */
export const secText = n => (n >= 120 && n % 60 === 0 ? `${n / 60} мин` : n >= 180 ? `${mmss(n)} мин` : `${n} сек`);
export const setText = (e, [kg, n]) => (e.kind === 't' ? secText(n) : kg > 0 ? `${kgText(kg)} кг × ${n}` : `${n}`);
/** Подходы одной строкой: одинаковый вес не повторяем — «40 кг × 12, 12, 10» */
export function setsText(e, sets) {
  if (!sets.length) return '';
  if (e.kind === 't') return [...new Set(sets.map(s => secText(s[1])))].join(', ');
  const kg = sets[0][0], same = sets.every(s => s[0] === kg);
  return same ? `${kg > 0 ? `${kgText(kg)} кг × ` : ''}${sets.map(s => s[1]).join(', ')}${kg > 0 ? '' : ` ${plural(sets[sets.length - 1][1], 'повтор', 'повтора', 'повторов')}`}` : sets.map(s => setText(e, s)).join(', ');
}
export const planText = str => String(str).replace(/×/g, ' × ').replace(/\s+/g, ' ');

const MISS = `onerror="this.closest('[data-ph]').classList.add('is-none')"`;
export const thumb = (e, cls = '') => e.own ? `<span class="tx-th is-none ${cls}"><i>${esc(e.name[0])}</i></span>` : `<span class="tx-th ${cls}" data-ph><img src="${media(e.id, side()).p}" alt="" loading="lazy" decoding="async" draggable="false" ${MISS}><i>${esc(e.name[0])}</i></span>`;
export const exRow = (e, sub = '', right = '') => `<button class="row tx-row" data-act="exercise" data-id="${e.id}">${thumb(e)}<span class="row-main"><span class="row-t">${T(e.name)}</span><span class="row-s">${esc(sub || e.gear)}</span></span>${right || icon('right', 'row-ch')}</button>`;

/* ───── живой показ ─────
   Если есть второй ролик (VIEW2), он грузится по первому касанию «Другой ракурс». Играет только то, что видно на экране. */
export function player(e, cls = '') {
  const m = media(e.id, side());
  return `<div class="tv ${cls}" data-tv data-id="${e.id}" data-ph>
    <video class="tv-v is-on" muted loop playsinline webkit-playsinline preload="auto" disablepictureinpicture poster="${m.p}" src="${m.v}" aria-label="Показ: ${esc(e.name)}"></video>
    ${m.v2 ? `<video class="tv-v" muted loop playsinline webkit-playsinline preload="none" disablepictureinpicture data-src="${m.v2}" aria-label="Показ с другой стороны"></video>` : ''}
    <button class="tv-tap" data-tv-play aria-label="Остановить или продолжить показ"><i>${icon('play-fill')}</i></button>
    <span class="tv-off">${icon('offline')}Показ откроется, когда будет сеть</span>
    <div class="tv-b"><button class="glass" data-tv-slow aria-pressed="false" aria-label="Медленнее">½×</button>${m.v2 ? `<button class="glass" data-tv-view aria-label="Другой ракурс">${icon('refresh')}</button>` : ''}</div></div>`;
}
export function wirePlayers(root) {
  const cur = tv => $('.tv-v.is-on', tv), start = tv => { if (tv.dataset.stop) return; const v = cur(tv); v.playbackRate = tv.dataset.slow ? .5 : 1; v.play?.().then(() => tv.classList.remove('is-paused')).catch(() => tv.classList.add('is-paused')); };
  const io = new IntersectionObserver(list => list.forEach(x => (x.isIntersecting ? start(x.target) : cur(x.target).pause())), { threshold: .25 });
  const bind = () => $$('[data-tv]', root).forEach(tv => {
    if (tv._on) return; tv._on = 1;
    if (RM()) { tv.dataset.stop = 1; tv.classList.add('is-paused'); }
    $$('video', tv).forEach(v => { v.addEventListener('error', () => { if (v.getAttribute('src')) tv.classList.add('is-off'); }); v.addEventListener('playing', () => tv.classList.remove('is-off', 'is-paused')); });
    io.observe(tv);
  });
  bind();
  root.addEventListener('click', ev => {
    const b = ev.target.closest('[data-tv-play],[data-tv-slow],[data-tv-view]'); if (!b) return;
    ev.stopPropagation(); const tv = b.closest('[data-tv]'), v = cur(tv); haptic('light');
    if (b.matches('[data-tv-play]')) { if (tv.classList.contains('is-off')) { tv.classList.remove('is-off'); v.load(); } if (v.paused) { delete tv.dataset.stop; start(tv); } else { v.pause(); tv.dataset.stop = 1; tv.classList.add('is-paused'); } return; }
    if (b.matches('[data-tv-slow]')) { const on = !tv.dataset.slow; if (on) tv.dataset.slow = 1; else delete tv.dataset.slow; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); v.playbackRate = on ? .5 : 1; if (v.paused) { delete tv.dataset.stop; start(tv); } return; }
    const n = $$('.tv-v', tv).find(x => x !== v); if (!n.getAttribute('src')) n.src = n.dataset.src;
    const at = v.currentTime, go = () => { try { n.currentTime = at; } catch { } n.classList.add('is-on'); v.classList.remove('is-on'); v.pause(); start(tv); };
    if (n.readyState >= 2) go(); else { n.addEventListener('loadeddata', go, { once: true }); n.load(); }
  }, true);
  return { bind, stop: () => { io.disconnect(); $$('video', root).forEach(v => { v.pause(); v.removeAttribute('src'); v.load(); }); } };
}

/* ───── показ без сети: ролики своей стороны складываются в отдельный кеш ───── */
const CACHE = 'atl3-ex';
export const canSave = () => !env.native && 'caches' in window && !!navigator.serviceWorker?.controller;
const filesOf = sd => EXERCISES.flatMap(e => { const m = media(e.id, sd); return m.v2 ? [m.v, m.v2] : [m.v]; }).map(u => new URL(u, location.href.split('?')[0]).href);
export async function savedShare() { try { const c = await caches.open(CACHE), have = new Set((await c.keys()).map(r => r.url)), all = filesOf(side()); return all.filter(u => have.has(u)).length / all.length; } catch { return 0; } }
export async function saveAll(onStep) {
  if (!online()) return toast('Нет сети. Попробуйте, когда появится связь');
  const c = await caches.open(CACHE), have = new Set((await c.keys()).map(r => r.url)), all = filesOf(side()), todo = all.filter(u => !have.has(u)); let done = all.length - todo.length, bad = 0;
  const next = async () => { for (let u; (u = todo.pop());) { try { const r = await fetch(u); if (!r.ok) throw 0; await c.put(u, r); done++; } catch { bad++; } onStep(done / all.length); } };
  await Promise.all([next(), next(), next(), next()]);
  toast(bad ? 'Часть показа не скачалась. Нажмите ещё раз' : 'Готово: показ работает без сети', { icon: icon(bad ? 'info' : 'check') });
}
export const planOf = str => plan(str);
export const exs = items => items.map(([id]) => exercise(id)).filter(Boolean);
