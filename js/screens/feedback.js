// «Замечания»: человек спокойно говорит клубу, что не так, — один экран, чипы вместо полей, фото по желанию.
// Обращение уходит управляющему клуба (relay.js), статус и ответ клуба приходят обратно вживую.
// Переходы: go('feedback'), go('feedback:etazhi'), go('feedback:etazhi.shower'), go('feedbacks') — «Мои обращения».
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, typo, iso } from '../core/dom.js';
import { page, icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { toast, actionSheet } from '../core/sheet.js';
import { store, me, side, myClub, clubs, club, now } from '../data/model.js';
import { pub, sub } from '../data/relay.js';
import { route, go } from './routes.js';

export const ZONES = [
  { id: 'gym', t: 'Тренажёрный зал' }, { id: 'locker', t: 'Раздевалка' }, { id: 'shower', t: 'Душевые' }, { id: 'wc', t: 'Туалет' },
  { id: 'desk', t: 'Ресепшен' }, { id: 'group', t: 'Групповой зал' }, { id: 'other', t: 'Другое' },
];
export const CATS = [
  { id: 'clean', t: 'Чистота', ic: 'sparkle', ph: 'Например: в раздевалке не убрано у шкафчиков', tips: ['Не убрано', 'Нет мыла или бумаги', 'Неприятный запах', 'Мокрый пол'] },
  { id: 'broken', t: 'Сломан тренажёр', ic: 'barbell', ph: 'Какой тренажёр и что с ним: «вторая дорожка, не работает экран»', tips: ['Не работает экран', 'Порван трос', 'Шатается', 'Нет фиксатора'] },
  { id: 'water', t: 'Вода', ic: 'drop', ph: 'Например: в душе нет горячей воды', tips: ['Нет горячей воды', 'Нет воды совсем', 'Слабый напор', 'Пустой кулер'] },
  { id: 'air', t: 'Духота, холод', ic: 'sun', ph: 'Где именно душно или холодно', tips: ['Душно', 'Холодно', 'Не работает кондиционер'] },
  { id: 'staff', t: 'Персонал', ic: 'users', ph: 'Что произошло. Можно и поблагодарить', tips: ['Хочу поблагодарить', 'Грубо ответили', 'Не было тренера в зале'] },
  { id: 'idea', t: 'Предложение', ic: 'smile', ph: 'Что добавить или поменять в клубе', tips: ['Добавить тренажёр', 'Изменить расписание', 'Музыка в зале'] },
  { id: 'other', t: 'Другое', ic: 'chat', ph: 'Напишите своими словами', tips: [] },
];
const STATUS = { wait: 'Ждёт сети', sent: 'Отправлено', seen: 'Принято', work: 'В работе', done: 'Исправлено' };
const STEPS = ['sent', 'seen', 'work', 'done'];
const TRACK = [['sent', 'Отправлено'], ['seen', 'Управляющий увидел'], ['work', 'Взяли в работу'], ['done', 'Исправлено']];
const hm = t => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="fbk-chk" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
/** Шкала обращения: где оно сейчас. Строки не пересоздаются при смене статуса, поэтому линия «доезжает» */
const trackLi = (it, i) => {
  const k = STEPS.indexOf(it.status);
  const sub = i === 0 ? (k < 0 ? 'уйдёт, как появится сеть' : `в ${hm(it.t)}${it.photo ? ', вместе с фото' : ''}`)
    : k >= i ? (k === i && it.st ? `в ${hm(it.st)}` : '') : i === 1 ? 'Замечание уже у него в кабинете' : i === 3 ? 'Придёт уведомление' : '';
  return { cls: `${k >= i ? 'is-on' : ''} ${k === i ? 'is-now' : ''} ${k > i ? 'is-past' : ''}`, sub };
};
const trackHTML = it => `<ol class="fbk-track">${TRACK.map(([s, t], i) => { const x = trackLi(it, i); return `<li class="${x.cls}"><b>${t}</b><span>${esc(x.sub)}</span></li>`; }).join('')}</ol>`;
const zoneT = id => ZONES.find(z => z.id === id)?.t || id || '';
const catT = id => CATS.find(c => c.id === id)?.t || id || '';
const CAMERA = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.2c0-.9.7-1.6 1.6-1.6h2.4l1.5-2.2h6l1.5 2.2h2.4c.9 0 1.6.7 1.6 1.6v9.7c0 .9-.7 1.6-1.6 1.6H5.1c-.9 0-1.6-.7-1.6-1.6z"/><circle cx="12" cy="12.9" r="3.7"/></svg>';

/* ───────── свои обращения на телефоне ───────── */
const KEY = 'atletica3.feedback';
const listeners = new Set();
let items = [];
try { items = JSON.parse(localStorage.getItem(KEY) || '[]'); if (!Array.isArray(items)) items = []; } catch { items = []; }
function save() {
  items = items.slice(0, 30);
  try { localStorage.setItem(KEY, JSON.stringify(items)); }
  catch { try { localStorage.setItem(KEY, JSON.stringify(items.map(x => ({ ...x, photo: '', photo2: '' })))); } catch { } }
  for (const f of [...listeners]) { try { f(); } catch (e) { console.error(e); } }
}
export const myFeedback = () => items;
export const openCount = () => items.filter(x => x.status !== 'done').length;

const watching = new Set();
function watch(id) {
  if (watching.has(id)) return; watching.add(id);
  sub('fbs/' + id, m => {
    const it = items.find(x => x.id === id); if (!it || !m || !STATUS[m.status]) return;
    const changed = it.status !== m.status || (m.reply || '') !== (it.reply || '');
    if (!changed) return;
    const first = it.status !== m.status;
    it.status = m.status; it.reply = m.reply || it.reply || ''; it.st = m.t || new Date().toISOString(); save();
    const title = m.status === 'done' ? 'Клуб исправил замечание' : m.status === 'work' ? 'Замечание взяли в работу' : 'Клуб принял замечание';
    const text = m.reply ? m.reply : `${catT(it.cat)}, ${it.clubName}`;
    try { store.set(s => { s.notes.unshift({ id: 'nfb' + id + m.status + (m.reply ? 'r' : ''), t: now().toISOString(), kind: 'support', title, text, go: 'feedbacks', read: false }); }); } catch { }
    // на экране со шкалой этого обращения перемену и так видно — подсказка поверх кнопки не нужна
    if (first || m.reply) { haptic('success'); if (!document.querySelector('.fbk-live, .fbk-list')) toast(esc(title), { icon: icon('check-circle'), action: { label: 'Открыть', fn: () => go('feedbacks') } }); }
  });
}
const wire = x => ({ id: x.id, t: x.t, club: x.club, clubName: x.clubName, zone: x.zone, cat: x.cat, text: x.text, photo: x.photo || '', photo2: x.photo2 || '', from: x.from, src: 'app', side: x.side, dev: (() => { try { return localStorage.getItem('atletica3.dev') || ''; } catch { return ''; } })() });
async function deliver(it) {
  const ok = await pub('fb/' + it.id, wire(it), { retain: true });
  if (ok && it.status === 'wait') { it.status = 'sent'; save(); }
  if (ok) watch(it.id);
  return ok;
}
// при запуске: следим за ответами клуба и досылаем то, что не ушло без сети
for (const it of items) { if (it.status === 'wait') deliver(it); else if (it.status !== 'done') watch(it.id); }
if (typeof addEventListener !== 'undefined') addEventListener('online', () => items.filter(x => x.status === 'wait').forEach(deliver));

/* ───────── фото: уменьшаем на телефоне, чтобы ушло и по слабой сети ───────── */
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      let out = '';
      for (const [side_, q] of [[1000, .6], [800, .5], [640, .45], [480, .4]]) {
        const k = Math.min(1, side_ / Math.max(img.naturalWidth, img.naturalHeight)), w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
        out = c.toDataURL('image/jpeg', q);
        if (out.length <= 160000) break;            // ≈120 КБ
      }
      URL.revokeObjectURL(url); res(out);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('img')); };
    img.src = url;
  });
}

/* ───────── экран «Замечание» ───────── */
screen('feedback', ctx => {
  const p = ctx.params || {}, arg = String(p.id || ''), dot = arg.indexOf('.');
  const argClub = dot < 0 ? arg : arg.slice(0, dot), argZone = dot < 0 ? '' : arg.slice(dot + 1);
  const u = me() || {}, anonUser = !u.phone;
  const st = {
    clubId: clubs().some(c => c.id === argClub) ? argClub : myClub().id,
    zone: ZONES.find(z => z.id === argZone || z.t.toLowerCase() === argZone.toLowerCase())?.id || p.zone || '',
    cat: CATS.some(c => c.id === p.cat) ? p.cat : '', text: '', photos: [], anon: anonUser, busy: false,
  };
  const form = () => {
    ctx.el.innerHTML = page({
      title: 'Замечание', sub: typo('Что не так в клубе или что сделать лучше. Управляющий увидит сразу.'), cls: 'fbk',
      right: items.length ? `<button class="fbk-mine" data-act="mine">Мои${openCount() ? `<i>${openCount()}</i>` : ''}</button>` : '',
      body: `
        <section class="sec fbk-first"><button class="fbk-club tap" data-act="club"><span class="fbk-club-ic">${icon('pin')}</span><span class="fbk-club-t"><small>Клуб</small><b data-club></b></span><span class="fbk-club-ch">Сменить</span></button></section>
        <section class="sec fbk-sec"><h2 class="fbk-h">Где именно</h2><div class="fbk-chips" role="radiogroup">${ZONES.map(z => `<button class="chip" role="radio" data-act="zone" data-id="${z.id}">${esc(z.t)}</button>`).join('')}</div></section>
        <section class="sec fbk-sec"><h2 class="fbk-h">О чём</h2><div class="fbk-chips" role="radiogroup">${CATS.map(c => `<button class="chip" role="radio" data-act="cat" data-id="${c.id}">${icon(c.ic)}${esc(c.t)}</button>`).join('')}</div></section>
        <section class="sec fbk-sec"><h2 class="fbk-h">Подробности <span>можно не писать</span></h2>
          <label class="field fbk-ta"><textarea data-t rows="3" maxlength="800" placeholder="Напишите своими словами"></textarea></label>
          <div class="fbk-tips" data-tips></div>
          <div class="fbk-ph" data-ph></div>
          <input type="file" accept="image/*" hidden data-file>
        </section>
        <section class="sec fbk-sec">${anonUser ? `<p class="t-foot c-3 fbk-anon-n">${esc(typo('Вы без входа: замечание уйдёт без имени. Ответ клуба появится в «Моих обращениях».'))}</p>` : `<div class="group"><div class="row"><span class="row-main"><span class="row-t">Анонимно</span><span class="row-s" data-who></span></span><button class="sw" role="switch" aria-checked="false" aria-label="Анонимно" data-act="anon"></button></div></div>`}</section>
        <div class="fbk-end"></div>`,
      foot: `<button class="btn btn-y" data-act="send" data-keep-kb disabled>Отправить</button>`,
    });
    const ta = $('[data-t]', ctx.el), file = $('[data-file]', ctx.el);
    ta.addEventListener('input', () => { st.text = ta.value; ready(); });
    file.addEventListener('change', async () => {
      const f = [...file.files].find(x => /^image\//.test(x.type)); file.value = '';
      if (!f) return;
      try { const url = await shrink(f); if (st.photos.length < 2) st.photos.push(url); haptic('light'); paint(); } catch { toast('Не получилось открыть фото'); }
    });
    paint();
  };
  const ready = () => { const b = $('[data-act="send"]', ctx.el); if (b) b.disabled = !(st.cat || st.text.trim().length > 2 || st.photos.length); };
  const paint = () => {
    const c = club(st.clubId), cat = CATS.find(x => x.id === st.cat);
    $('[data-club]', ctx.el).textContent = c.short;
    $$('[data-act="zone"]', ctx.el).forEach(b => { const on = b.dataset.id === st.zone; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
    $$('[data-act="cat"]', ctx.el).forEach(b => { const on = b.dataset.id === st.cat; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
    $('[data-t]', ctx.el).placeholder = cat ? cat.ph : 'Напишите своими словами';
    $('[data-tips]', ctx.el).innerHTML = (cat?.tips || []).map(t => `<button class="fbk-tip tap" data-act="tip">${esc(t)}</button>`).join('');
    $('[data-ph]', ctx.el).innerHTML = st.photos.map((url, i) => `<button class="fbk-th tap" data-act="rm" data-i="${i}" aria-label="Убрать фото"><img src="${url}" alt=""><i>${icon('x')}</i></button>`).join('')
      + (st.photos.length < 2 ? `<button class="fbk-add tap" data-act="add">${CAMERA}<span>${st.photos.length ? 'Ещё фото' : 'Приложить фото'}</span></button>` : '');
    const who = $('[data-who]', ctx.el); if (who) who.textContent = st.anon ? 'Клуб не узнает, кто написал' : `От имени: ${u.name}, ${u.phone}. Клуб сможет ответить`;
    const sw = $('[data-act="anon"]', ctx.el); if (sw) sw.setAttribute('aria-checked', String(st.anon));
    ready();
  };
  const done = it => {
    ctx.el.innerHTML = page({
      title: '', large: false, back: false, cls: 'fbk',
      body: `<div class="fbk-done">
          <span class="fbk-done-ic">${CHECK}</span>
          <h1 class="t-title" data-dh>${esc(typo(it.status === 'wait' ? 'Отправим, как появится сеть' : 'Передали управляющему клуба'))}</h1>
          <p class="t-call c-2">${esc(typo(it.status === 'wait' ? 'Замечание сохранено на телефоне и уйдёт само. Ничего повторять не нужно.' : `${club(it.club).short}: ${[zoneT(it.zone), catT(it.cat)].filter(Boolean).join(', ').toLowerCase() || 'замечание'}. Спасибо, что сказали.`))}</p>
          <div class="fbk-live" data-live>${trackHTML(it)}<div data-rp></div></div>
          <p class="t-foot c-3 fbk-live-n">${esc(typo('Экран можно закрыть: статус и ответ клуба придут уведомлением и останутся в «Моих обращениях».'))}</p></div>`,
      foot: `<button class="btn btn-y" data-act="close">Готово</button><button class="btn btn-quiet" data-act="mine">Мои обращения</button>`,
    });
    // живое обновление: статус меняется в кабинете — шкала доезжает на глазах
    live = () => {
      const cur = items.find(x => x.id === it.id), host = $('[data-live]', ctx.el); if (!cur || !host) return;
      $$('.fbk-track li', host).forEach((li, i) => { const x = trackLi(cur, i); li.className = x.cls; li.lastElementChild.textContent = x.sub; });
      const rp = $('[data-rp]', host);
      if (cur.reply && rp.dataset.t !== cur.reply) { rp.dataset.t = cur.reply; rp.innerHTML = `<div class="fbk-reply"><small>Ответ клуба</small><p>${esc(cur.reply)}</p></div>`; }
      const h = $('[data-dh]', ctx.el);
      if (h) h.textContent = typo(cur.status === 'done' ? 'Клуб исправил. Спасибо, что сказали' : cur.status === 'work' ? 'Клуб взял замечание в работу' : cur.status === 'seen' ? 'Управляющий увидел замечание' : cur.status === 'wait' ? 'Отправим, как появится сеть' : 'Передали управляющему клуба');
    };
    listeners.add(live);
  };
  let live = null;
  form();
  ctx.acts({
    club: async () => {
      const id = await actionSheet({ title: 'В каком клубе', items: clubs().map(c => ({ id: c.id, title: c.short, note: c.address, icon: st.clubId === c.id ? 'check' : 'pin' })) });
      if (id) { st.clubId = id; paint(); }
    },
    zone: b => { haptic('select'); st.zone = st.zone === b.dataset.id ? '' : b.dataset.id; paint(); },
    cat: b => { haptic('select'); st.cat = st.cat === b.dataset.id ? '' : b.dataset.id; paint(); },
    tip: b => { haptic('select'); const ta = $('[data-t]', ctx.el), t = b.textContent; ta.value = ta.value.trim() ? `${ta.value.trim().replace(/[.,;]$/, '')}. ${t}` : t; st.text = ta.value; ready(); },
    add: () => $('[data-file]', ctx.el).click(),
    rm: b => { st.photos.splice(+b.dataset.i, 1); paint(); },
    anon: () => { haptic('select'); st.anon = !st.anon; paint(); },
    mine: () => (ctx.el.querySelector('.fbk-done') ? nav.replace('feedbacks') : nav.push('feedbacks')),
    close: () => nav.back(),
    send: async b => {
      if (st.busy) return; st.busy = true; b.classList.add('is-busy');
      const c = club(st.clubId), two = st.photos.length > 1 && st.photos[0].length + st.photos[1].length <= 190000;
      const it = {
        id: Math.random().toString(36).slice(2, 8), t: new Date().toISOString(), club: c.id, clubName: c.short, zone: zoneT(st.zone), cat: st.cat, text: st.text.trim(),
        photo: st.photos[0] || '', photo2: two ? st.photos[1] : '', from: st.anon ? null : { name: u.name || '', phone: u.phone || '' }, src: 'app', side: side(), status: 'wait', reply: '',
      };
      it.cat = catT(st.cat);
      items.unshift(it); save();
      await deliver(it);
      haptic('success'); st.busy = false;
      done(it);
    },
  });
  return { destroy() { if (live) listeners.delete(live); } };
});

/* ───────── «Мои обращения» ───────── */
const when = t => { const d = new Date(t), td = iso(now()) === iso(d); return (td ? 'сегодня' : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })) + ', ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); };
screen('feedbacks', ctx => {
  const paint = () => {
    const sc = ctx.el.querySelector('.scroll'), keep = sc ? sc.scrollTop : 0;
    ctx.el.innerHTML = page({
      title: 'Мои обращения', cls: 'fbk',
      body: items.length ? `<div class="sec fbk-list">${items.map(it => {
        const k = STEPS.indexOf(it.status);
        return `<article class="fbk-it ${it.status === 'done' ? 'is-done' : ''}">
          <header><b>${esc([it.cat, it.zone].filter(Boolean).join(' · ') || 'Замечание')}</b><span class="fbk-st fbk-st-${it.status}">${esc(STATUS[it.status] || '')}</span></header>
          <p class="fbk-meta">${esc(`${it.clubName}, ${when(it.t)}${it.from ? '' : ', анонимно'}`)}</p>
          ${it.text || it.photo ? `<div class="fbk-body">${it.photo ? `<img src="${it.photo}" alt="">` : ''}${it.text ? `<p>${esc(it.text)}</p>` : ''}</div>` : ''}
          <div class="fbk-steps" aria-hidden="true">${STEPS.map((s, i) => `<i class="${k >= i ? 'is-on' : ''} ${k === i && k < 3 ? 'is-now' : ''}"></i>`).join('')}</div>
          <div class="fbk-steps-l" aria-hidden="true">${STEPS.map((s, i) => `<span class="${k === i ? 'is-now' : ''}">${STATUS[s]}</span>`).join('')}</div>
          ${it.reply ? `<div class="fbk-reply"><small>Ответ клуба</small><p>${esc(it.reply)}</p></div>` : ''}
          ${it.status === 'wait' ? `<button class="btn btn-s btn-line" data-act="retry" data-id="${it.id}">Отправить сейчас</button>` : ''}
        </article>`;
      }).join('')}</div><div class="fbk-end"></div>`
        : `<div class="nt-empty"><span class="nt-empty-ic">${icon('chat')}</span><h2 class="t-title2">Обращений пока нет</h2><p class="t-call c-2">${esc(typo('Если в клубе что-то не так, напишите. Это занимает минуту, а управляющий видит замечание сразу.'))}</p></div>`,
      foot: `<button class="btn btn-y" data-act="new">Написать замечание</button>`,
    });
    ctx.el.querySelector('.scroll').scrollTop = keep;
  };
  paint();
  listeners.add(paint);
  items.forEach(it => { if (it.status !== 'wait') watch(it.id); });
  ctx.acts({
    new: () => nav.push('feedback'),
    retry: async b => { const it = items.find(x => x.id === b.dataset.id); if (!it) return; b.classList.add('is-busy'); const ok = await deliver(it); if (!ok) { b.classList.remove('is-busy'); toast('Сети пока нет. Отправим сами, как появится'); } },
  });
  return { destroy() { listeners.delete(paint); } };
});

route('feedback', (arg, opts) => nav.push('feedback', arg ? { id: arg } : {}, opts));
route('feedbacks', () => nav.push('feedbacks'));
