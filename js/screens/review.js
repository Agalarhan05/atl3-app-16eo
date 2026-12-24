// «Отзыв о тренере»: вечером после персональной тренировки клуб спрашивает одним касанием — пять звёзд,
// пара меток, по желанию слова. После третьей тренировки вопросов больше: продолжит ли человек и что тренеру изменить.
// Отзыв уходит управляющему (relay.js, тема rv/<id>). Тренер видит оценку без имени, если человек так выбрал.
// Переходы: go('review'), go('review:t36'), go('review:t36.3') — опрос после третьей тренировки.
import { screen, nav } from '../core/nav.js';
import { $, $$, esc, typo } from '../core/dom.js';
import { page, photo } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { store, me, side, myClub, membership, now, trainer, trainersFor, visits } from '../data/model.js';
import { pub } from '../data/relay.js';
import { route, go } from './routes.js';
import { devId } from './status.js';

const KEY = 'atletica3.reviews';
const GOOD = ['Объяснил технику', 'Внимателен', 'Вовремя начал', 'Нагрузка в самый раз', 'Мотивирует', 'Составил план'];
const BAD = ['Опоздал', 'Отвлекался на телефон', 'Мало объяснял', 'Слишком тяжело', 'Слишком легко', 'Не следил за техникой'];
const GOOD_F = ['Объяснила технику', 'Внимательна', 'Вовремя начала', 'Нагрузка в самый раз', 'Мотивирует', 'Составила план'];
const BAD_F = ['Опоздала', 'Отвлекалась на телефон', 'Мало объясняла', 'Слишком тяжело', 'Слишком легко', 'Не следила за техникой'];
const WORD = ['', 'Плохо', 'Так себе', 'Нормально', 'Хорошо', 'Отлично'];
const AGAIN = [['yes', 'Да'], ['think', 'Пока думаю'], ['other', 'Хочу другого тренера']];
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.9l2.75 5.72 6.25.86-4.55 4.37 1.1 6.25L12 17.1l-5.55 3 1.1-6.25L3 9.48l6.25-.86z" stroke-linejoin="round"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="fbk-chk" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

let items = []; try { items = JSON.parse(localStorage.getItem(KEY) || '[]') || []; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items.slice(0, 40))); } catch { } };
export const myReviews = () => items;
let preset = 0;                                   // оценка, выбранная звездой на главной

const wire = ({ sent, ...it }) => it;
async function send(it) { const ok = await pub('rv/' + it.id, wire(it), { retain: true }).catch(() => false); if (ok) { it.sent = true; save(); } return ok; }
setTimeout(() => items.filter(x => !x.sent).forEach(send), 4000);

// чей отзыв спрашивать: тренер из записи на персональную, иначе первый тренер своего клуба
function pickTrainer() {
  const pts = (store.get().bookings || []).filter(b => b.kind === 'pt' && b.trainerId).sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  return (pts[0] && trainer(pts[0].trainerId)) || trainersFor(myClub().id)[0] || trainersFor()[0] || null;
}

// карточка на главной: вопрос и пять звёзд, касание звезды открывает отзыв с этой оценкой
export function reviewCard() {
  if (!me() || visits().length < 3 || membership()?.state === 'frozen') return '';
  if (items.some(x => Date.now() - new Date(x.t).getTime() < 7 * 864e5)) return '';
  const tr = pickTrainer(); if (!tr) return '';
  return `<div class="sec rv-home"><div class="rv-hc">
    <button class="rv-hc-t" data-act="review" data-id="${esc(tr.id)}"><span class="rv-hc-ph">${tr.photo ? photo(tr.photo, tr.name, '', false) : esc(tr.name[0])}</span><span><b>Как прошла тренировка?</b><small>${esc(typo(`Тренер: ${tr.name}. Одно касание`))}</small></span></button>
    <div class="rv-hc-s" role="group" aria-label="Оценка">${[1, 2, 3, 4, 5].map(n => `<button class="rv-st" data-act="review" data-id="${esc(tr.id)}" data-s="${n}" aria-label="${n} из 5">${STAR}</button>`).join('')}</div>
  </div></div>`;
}
export function openReview(id = '', stars = 0) { preset = +stars || 0; go(id ? `review:${id}` : 'review'); }

screen('review', ctx => {
  const arg = String((ctx.params || {}).id || ''), third = /\.3$/.test(arg);
  const tr = trainer(arg.replace(/\.3$/, '')) || pickTrainer() || { id: '', name: 'Тренер' };
  const u = me() || {}, fem = tr.side === 'women';
  const st = { stars: preset, tags: new Set(), text: '', again: null, change: '', anon: true, busy: false };
  preset = 0;

  const more = () => `
    <section class="sec rv-sec"><h2 class="rv-h">${st.stars >= 4 ? 'Что понравилось' : 'Что было не так'}</h2>
      <div class="rv-chips">${(st.stars >= 4 ? (fem ? GOOD_F : GOOD) : (fem ? BAD_F : BAD)).map(t => `<button class="chip ${st.tags.has(t) ? 'is-on' : ''}" data-act="tag" aria-pressed="${st.tags.has(t)}">${esc(t)}</button>`).join('')}</div></section>
    ${third ? `<section class="sec rv-sec"><h2 class="rv-h">Продолжите заниматься с этим тренером?</h2>
      <div class="rv-again" role="radiogroup">${AGAIN.map(([id, t]) => `<button class="chip ${st.again === id ? 'is-on' : ''}" role="radio" aria-checked="${st.again === id}" data-act="again" data-id="${id}">${t}</button>`).join('')}</div></section>
    <section class="sec rv-sec"><h2 class="rv-h">Что тренеру стоит изменить <span>можно не писать</span></h2>
      <label class="field fbk-ta"><textarea data-c rows="2" maxlength="500" placeholder="Например: больше объяснять, зачем упражнение">${esc(st.change)}</textarea></label></section>` : ''}
    <section class="sec rv-sec"><h2 class="rv-h">Замечания и пожелания <span>можно не писать</span></h2>
      <label class="field fbk-ta"><textarea data-t rows="3" maxlength="800" placeholder="${st.stars >= 4 ? 'Что запомнилось или что добавить в следующий раз' : 'Что произошло. Управляющий прочитает сам'}">${esc(st.text)}</textarea></label></section>
    ${u.name ? `<section class="sec rv-sec"><div class="group"><div class="row"><span class="row-main"><span class="row-t">Не показывать моё имя тренеру</span><span class="row-s" data-who></span></span><button class="sw" role="switch" aria-checked="${st.anon}" aria-label="Не показывать моё имя тренеру" data-act="anon"></button></div></div></section>` : ''}
    <div class="rv-end"></div>`;

  const who = () => { const w = $('[data-who]', ctx.el); if (w) w.textContent = st.anon ? 'Тренер увидит оценку без имени. Имя видит только управляющий' : `Тренер увидит: ${u.name}`; };
  const stars = fresh => {
    $$('.rv-stars .rv-st', ctx.el).forEach((b, i) => { const on = i < st.stars; b.classList.toggle('is-on', on); b.style.setProperty('--i', i); if (fresh && on) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } });
    const w = $('[data-word]', ctx.el); if (w) { w.textContent = WORD[st.stars] || 'Коснитесь звезды'; w.classList.toggle('is-set', !!st.stars); }
    const b = $('[data-act="send"]', ctx.el); if (b) b.disabled = !st.stars;
  };
  const form = () => {
    ctx.el.innerHTML = page({
      title: third ? 'Как вам тренер?' : 'Как прошла тренировка?', cls: 'rv fbk',
      sub: typo(third ? 'Позади три тренировки. Пара минут — и клуб будет знать, всё ли вам подходит.' : 'Одна оценка помогает клубу держать уровень тренеров.'),
      body: `
        <section class="sec rv-who"><span class="rv-ph">${tr.photo ? photo(tr.photo, tr.name, '', false) : esc(tr.name[0])}</span><span class="rv-who-t"><small>${third ? 'Три тренировки с тренером' : 'Тренировка с тренером'}</small><b>${esc(tr.name)}</b>${tr.role ? `<span>${esc(typo(tr.role.split(/[;—(]/)[0].trim()))}</span>` : ''}</span></section>
        <section class="sec rv-rate"><div class="rv-stars" role="radiogroup" aria-label="Оценка тренировки">${[1, 2, 3, 4, 5].map(n => `<button class="rv-st" role="radio" data-act="star" data-s="${n}" aria-label="${n} из 5">${STAR}</button>`).join('')}</div><p class="rv-word" data-word aria-live="polite"></p></section>
        <div data-more>${st.stars ? more() : ''}</div>`,
      foot: `<button class="btn btn-y" data-act="send" data-keep-kb disabled>Отправить</button>`,
    });
    stars(true); who();
  };
  const done = it => {
    const low = it.stars <= 3;
    ctx.el.innerHTML = page({
      title: '', large: false, back: false, cls: 'rv fbk',
      body: `<div class="fbk-done rv-done">
          <span class="fbk-done-ic">${CHECK}</span>
          <h1 class="t-title">${esc(typo(low ? 'Спасибо, что сказали честно' : 'Спасибо за отзыв'))}</h1>
          <p class="t-call c-2">${esc(typo(low ? 'Управляющий клуба увидит отзыв и разберётся.' : it.stars === 5 ? `${tr.name} увидит вашу оценку.` : 'Отзыв у управляющего клуба. Тренер узнает, что стоит улучшить.'))}</p>
          <div class="rv-sum"><div class="rv-sum-s">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= it.stars ? 'is-on' : ''}" style="--i:${n}">${STAR}</i>`).join('')}</div>${it.tags.length ? `<p>${esc(it.tags.map((t, i) => i ? t[0].toLowerCase() + t.slice(1) : t).join(', '))}</p>` : ''}</div>
          <p class="t-foot c-3">${esc(typo(it.anon ? 'Тренер увидит оценку без вашего имени.' : 'Тренер увидит оценку и ваше имя.'))}</p></div>`,
      foot: `<button class="btn btn-y" data-act="close">Готово</button>`,
    });
  };

  ctx.el.addEventListener('input', e => { if (e.target.matches('[data-t]')) st.text = e.target.value; if (e.target.matches('[data-c]')) st.change = e.target.value; });
  ctx.acts({
    star: b => {
      const n = +b.dataset.s, flip = !st.stars || (st.stars >= 4) !== (n >= 4);
      haptic(n === 5 ? 'success' : 'select'); st.stars = n; if (flip) st.tags.clear();
      const host = $('[data-more]', ctx.el);
      if (flip) { host.innerHTML = more(); host.classList.remove('is-in'); void host.offsetWidth; host.classList.add('is-in'); who(); }
      stars(true);
    },
    tag: b => { haptic('select'); const t = b.textContent; st.tags.has(t) ? st.tags.delete(t) : st.tags.add(t); b.classList.toggle('is-on', st.tags.has(t)); b.setAttribute('aria-pressed', st.tags.has(t)); },
    again: b => { haptic('select'); st.again = b.dataset.id; $$('[data-act="again"]', ctx.el).forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); }); },
    anon: b => { haptic('select'); st.anon = !st.anon; b.setAttribute('aria-checked', String(st.anon)); who(); },
    send: async b => {
      if (st.busy || !st.stars) return; st.busy = true; b.disabled = true; haptic('success');
      const c = myClub();
      const it = {
        id: 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), t: now().toISOString(),
        trainer: { id: tr.id, name: tr.name }, club: c.id, clubName: c.short || c.name, n: third ? 3 : 1, stars: st.stars, tags: [...st.tags],
        text: st.text.trim(), again: third ? st.again : null, change: st.change.trim(), anon: st.anon,
        from: u.name ? { name: u.name, phone: u.phone || '' } : null, side: side(), dev: devId(), sent: false,
      };
      items.unshift(it); save(); send(it);
      document.querySelectorAll('.rv-home').forEach(x => x.remove());
      done(it);
    },
    close: () => nav.back(),
  });
  form();
});

route('review', (arg, opts) => nav.push('review', arg ? { id: arg } : {}, opts));
