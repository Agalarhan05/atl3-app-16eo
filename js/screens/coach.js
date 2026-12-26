// Сторона тренера: клиенты, их питание за неделю и норма, которую тренер ставит сам.
// Имена, блюда и заметки приходят из чужих ссылок: на экран они попадают только через esc().
import { $, $$, esc, num, typo, fmt, cap, iso, acts } from '../core/dom.js';
import { icon, photo } from '../core/ui.js';
import { screen, nav } from '../core/nav.js';
import { openSheet, actionSheet, toast } from '../core/sheet.js';
import { haptic, share } from '../core/platform.js';
import { side, now, clubs, myClub, trainersFor } from '../data/model.js';
import { normSet } from '../data/food.js';
import { clients, client, takeDiary, dropClient, putClient, sendNorm, normLink, coachMe, setCoachMe, coachOn, coachSub, appUrl } from '../data/coach.js';
import { macros, dayBars, normEditor } from './food-kit.js';
import { route, go } from './routes.js';

const T = s => esc(typo(s));
const kg = v => String(v).replace('.', ',');
const g1 = v => v.toFixed(1).replace('.', ',');
const bar = (title, right) => `<header class="bar"><button class="ibtn glass" data-nav="back" aria-label="Назад">${icon('left')}</button><div class="bar-title">${esc(title)}</div><span class="bar-sp"></span>${right}</header>`;
/** Текст и ссылка клиенту. true — ушло или скопировано, false — человек закрыл окно «Поделиться» */
async function give(o, copied) {
  const r = await share(o);
  if (r === 'copied') toast(T(copied), { icon: icon('copy'), ms: 3400 }); else if (r === 'none') toast('Не получилось поделиться');
  return r === true || r === 'copied';
}
const askText = 'Откройте в приложении Atletica «Питание», нажмите «Показать тренеру» и отправьте мне ссылку. Посмотрю, как вы едите, и поставлю вам норму.';
const askLink = () => { coachOn(); return give({ title: 'Дневник питания', text: askText, url: `${appUrl()}?go=food` }, 'Просьба скопирована, вставьте её в сообщение клиенту'); };

/* ───────── клиенты ───────── */
const R = 24, LEN = 2 * Math.PI * R;
function ring(x) {
  const t = x.week.find(d => d.today), p = Math.min(1, t?.pct || 0);
  return `<span class="co-r" aria-hidden="true"><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="${R}"/>${p ? `<circle class="is-v" cx="26" cy="26" r="${R}" style="--len:${LEN.toFixed(1)};stroke-dashoffset:${(LEN * (1 - p)).toFixed(1)}"/>` : ''}</svg><b>${esc((x.name.match(/\p{L}/u) || [''])[0].toUpperCase())}</b></span>`;
}
const clientRow = x => `<button class="co-c" data-act="open" data-id="${esc(x.id)}">${ring(x)}<span class="co-c-t"><b>${esc(x.name)}</b><span>${x.flag.level === 'warn' ? '<i></i>' : ''}${esc(x.flag.text)}</span></span>${icon('right', 'row-ch')}</button>`;

screen('coach', ctx => {
  ctx.el.classList.add('co');
  ctx.el.innerHTML = `${bar('Клиенты', '<button class="ibtn glass co-me" data-act="me"></button><button class="ibtn glass" data-act="add" aria-label="Добавить клиента">' + icon('plus') + '</button>')}
    <div class="scroll glow"><div class="co-top"><div class="large"><h1 class="t-title">Клиенты</h1></div></div><div class="co-b" data-b></div></div>`;
  let was = '';
  const paint = () => {
    const t = coachMe(), me = $('.co-me', ctx.el), xs = clients();
    me.innerHTML = t ? photo(t.photo, t.name, '', false) : icon('user'); me.setAttribute('aria-label', t ? `Вы тренер ${t.name}. Сменить` : 'Выбрать, кто вы');
    const h = xs.length ? `<div class="group co-list">${xs.map(clientRow).join('')}</div>` : `<div class="co-none"><h2 class="t-title2">${T('Здесь будет видно, как питаются ваши клиенты')}</h2><button class="btn btn-y" data-act="add">Добавить клиента</button></div>`;
    if (h !== was) { $('[data-b]', ctx.el).innerHTML = h; $('[data-b]', ctx.el).classList.toggle('is-first', !was); was = h; }
  };
  paint();
  const off = coachSub(paint);
  ctx.acts({ me: () => { haptic('light'); pickCoach(); }, add: () => { haptic('light'); openAdd(); }, open: b => { haptic('light'); nav.push('coach-client', { id: b.dataset.id }); } });
  return { show: paint, destroy: off };
});
route('coach', () => { coachOn(); if (nav.top()?.name !== 'coach') nav.push('coach'); });      // дневник по ссылке клиента открывает route('diary') в food-coach.js

/** Кто тренер на этом телефоне: свой клуб сверху */
function pickCoach() {
  const cur = coachMe()?.id, mine = myClub()?.id, cs = [...clubs()].sort((a, b) => (b.id === mine) - (a.id === mine));
  return openSheet({
    detents: ['auto'], className: 'co-sheet',
    render(c) {
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Кто вы</h3></div><div class="sheet-body">${cs.map(k => { const ts = trainersFor(k.id, side()); return ts.length ? `<p class="co-cap">${esc(k.short || k.name)}</p><div class="group">${ts.map(t => `<button class="row co-t" data-act="pick" data-id="${esc(t.id)}" role="radio" aria-checked="${t.id === cur}"><span class="co-t-ph">${photo(t.photo, t.name)}</span><span class="row-main"><span class="row-t">${esc(t.name)}</span></span><i class="radio ${t.id === cur ? 'is-on' : ''}"></i></button>`).join('')}</div>` : ''; }).join('')}</div>`;
      return acts(c.el, { pick: b => { haptic('select'); $$('.radio', c.el).forEach(r => r.classList.toggle('is-on', b.contains(r))); setCoachMe(b.dataset.id); coachOn(); c.close(b.dataset.id); } });
    },
  }).result;
}

function openAdd() {
  openSheet({
    detents: ['auto'], className: 'co-sheet',
    render(c) {
      const paste = !!navigator.clipboard?.readText;
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Добавить клиента</h3></div>
        <div class="sheet-body"><label class="field co-link"><input data-link placeholder="Ссылка от клиента" aria-label="Ссылка от клиента" inputmode="url" enterkeyhint="done" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false">${paste ? '<button type="button" data-act="paste" data-keep-kb>Вставить</button>' : ''}</label><p class="hint co-hint" data-hint role="status"></p></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="ask">Попросить ссылку</button></div>`;
      const i = $('[data-link]', c.el), hint = $('[data-hint]', c.el); let busy = false;
      const bad = t => { hint.textContent = t; hint.classList.toggle('is-bad', !!t); i.closest('.field').classList.toggle('is-bad', !!t); };
      const take = async loud => {
        const v = i.value.trim(); if (busy || !v) return;
        busy = true; const had = new Set(clients().map(x => x.id)), id = await takeDiary(v); busy = false;
        if (!id) { if (loud) { haptic('warning'); bad('Это не ссылка на дневник клиента'); } return; }
        haptic('success'); i.blur(); c.close(); nav.push('coach-client', { id }); if (had.has(id)) toast('Дневник обновлён');
      };
      i.addEventListener('input', e => { bad(''); take(e.inputType === 'insertFromPaste'); });
      i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); take(true); } });
      return acts(c.el, {
        paste: async () => { try { i.value = (await navigator.clipboard.readText()).slice(0, 20000); bad(''); if (i.value) take(true); else i.focus(); } catch { i.focus(); } },
        ask: async () => { haptic('light'); if (await askLink()) c.close(); },
      });
    },
  });
}

/* ───────── один клиент ───────── */
const GOAL = { lose: 'Похудеть', gain: 'Набрать', keep: 'Держать вес' };
const goalLine = x => (!x.goal ? '' : x.weight ? `${GOAL[x.goal]}, ${kg(x.weight)}${x.target && x.goal !== 'keep' ? ` → ${kg(x.target)}` : ''} кг` : GOAL[x.goal]);
const dayName = d => { const k = iso(now()); return d === k ? 'Сегодня' : cap(`${fmt.wd(d)}, ${fmt.day(d)}`); };
const NORM = [['kcal', 'Калории'], ['p', 'Белки'], ['f', 'Жиры'], ['c', 'Углеводы'], ['add', 'Тренировка']];
const same = (a, b) => NORM.every(([k]) => (a[k] || 0) === (b[k] || 0));
const waits = x => !!x.sent?.at && new Date(x.sent.at) >= new Date(x.at);      // дневник старше отправленной нормы
/** Что с отправленной нормой: клиент принимает её сам, и до свежего дневника тренер этого не знает */
function sentLine(x) {
  if (!x.sent?.at) return '';
  if (!waits(x)) return same(x.norm, x.sent) ? '' : `Новую, ${num(x.sent.kcal)}, клиент ещё не принял`;
  return `Новая, ${num(x.sent.kcal)}, отправлена ${fmt.rel(x.sent.at)}`;
}

screen('coach-client', ctx => {
  const id = ctx.params.id; let sel = '';
  ctx.el.classList.add('co');
  ctx.el.innerHTML = `${bar('', `<button class="ibtn glass" data-act="more" aria-label="Ещё">${icon('dots')}</button>`)}
    <div class="scroll glow"><div class="co-top"><div class="large"><h1 class="t-title" data-n></h1><p class="co-goal" data-g></p></div></div><div class="co-b" data-b></div></div>
    <footer class="co-foot"><button class="btn btn-y" data-act="edit">Изменить норму</button></footer>`;
  const paint = () => {
    const x = client(id); if (!x) return;
    ctx.title(x.name); $('[data-n]', ctx.el).textContent = x.name; $('[data-g]', ctx.el).textContent = goalLine(x);
    const n = x.norm, d = x.week.find(a => a.date === sel), v = d || x.avg, none = d ? d.status === 'none' : !x.logged;
    const sub = d ? (d.train ? `Норма ${num(d.target)}, день тренировки` : `Норма ${num(d.target)}`) : `Норма ${num(n.kcal)}${n.add ? `, в день тренировки ${num(n.kcal + n.add)}` : ''}`;
    const tg = d?.train ? { ...n, c: n.c + Math.round(n.add / 4) } : n, note = sentLine(x);
    $('[data-b]', ctx.el).innerHTML = `<section class="co-w">
        <div class="co-w-h"><span>${d ? esc(dayName(d.date)) : 'В среднем за день'}</span>${d ? '<button data-act="week">Вся неделя</button>' : ''}</div>
        <div class="lead-n co-n ${none ? 'is-none' : ''}">${none ? 'Нет записей' : `${num(v.kcal)}<small>ккал</small>`}</div>
        <p class="co-w-s tnum">${T(sub)}${note ? `<br>${T(note)}` : ''}</p>
        ${dayBars(x.week.map(a => ({ ...a, label: fmt.wdS(a.date), aria: `${dayName(a.date)}: ${a.status === 'none' ? 'нет записей' : `${num(a.kcal)} из ${num(a.target)} ккал`}` })), { sel })}
        ${macros(v, tg)}
      </section>
      ${d?.meals.length ? `<div class="group co-meals">${d.meals.map(m => `<div class="row"><span class="row-main"><span class="row-t">${esc(m.label)}</span>${m.text ? `<span class="row-s">${esc(m.text)}</span>` : ''}</span><span class="row-v tnum">${num(m.kcal)}</span></div>`).join('')}</div>` : ''}
      ${x.stale ? `<div class="co-old"><span>${esc(x.flag.text)}</span><button class="pill" data-act="fresh">Попросить свежий</button></div>` : ''}`;
  };
  paint();
  const off = coachSub(paint);
  ctx.acts({
    bar: b => { haptic('select'); sel = sel === b.dataset.d ? '' : b.dataset.d; paint(); },
    week: () => { haptic('select'); sel = ''; paint(); },
    fresh: () => askLink(),
    edit: () => { haptic('light'); openNorm(id); },
    more: async () => {
      haptic('light');
      const r = await actionSheet({ items: [{ id: 'ask', title: 'Попросить свежий дневник', icon: 'refresh' }, { id: 'del', title: 'Удалить клиента', icon: 'trash', danger: true }] });
      if (r === 'ask') askLink();
      if (r !== 'del') return;
      const x = dropClient(id); if (!x) return;
      if (nav.top()?.el === ctx.el) nav.pop();
      toast(`${esc(x.name)}: клиент удалён`, { action: { label: 'Вернуть', fn: () => putClient(x) } });
    },
  });
  return { show: paint, destroy: off };
});

/* ───────── норма ───────── */
const GKG = [1.6, 1.8, 2, 2.2];
const LOW = { women: [1200, 'женщинам'], men: [1500, 'мужчинам'] };
const drafts = new Map();        // недосланная правка переживает случайно смахнутый лист

function openNorm(id) {
  const x = client(id); if (!x) return;
  const was = waits(x) ? x.sent : x.norm, low = LOW[x.sex ? (x.sex === 'f' ? 'women' : 'men') : side()] || LOW.men;
  let n = { ...(drafts.get(id)?.n || Object.fromEntries(NORM.map(([k]) => [k, was[k] || 0]))) }, note = drafts.get(id)?.note || '', done = '';
  openSheet({
    detents: ['auto'], className: 'co-sheet co-norm',
    render(c) {
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-head">Новая норма</h3></div>
        <div class="sheet-body"><div data-ed></div>
          ${x.weight ? `<div class="co-g"><span>Белок, г/кг</span>${GKG.map(k => `<button type="button" data-act="gkg" data-k="${k}" aria-label="${g1(k)} грамма белка на килограмм">${g1(k)}</button>`).join('')}</div>` : ''}
          <label class="field co-note"><textarea data-note rows="2" maxlength="200" placeholder="Пара слов клиенту" aria-label="Пара слов клиенту">${esc(note)}</textarea></label></div>
        <div class="sheet-foot"><div class="co-d" data-d aria-live="polite"></div><button class="btn btn-y" data-act="send">Отправить клиенту</button></div>`;
      const keep = () => { if (!done) drafts.set(id, { n, note }); };
      const paint = () => {
        const ch = NORM.filter(([k]) => (n[k] || 0) !== (was[k] || 0));
        $('[data-d]', c.el).innerHTML = `<div class="co-d-r tnum">${ch.length ? ch.map(([k, w]) => `<span>${w} ${num(was[k] || 0)} → <b>${num(n[k] || 0)}</b></span>`).join('') : '<span>Пока без изменений</span>'}</div>${n.kcal < low[0] ? `<p class="co-low">${T(`Меньше ${num(low[0])} ккал ${low[1]} обычно не ставят`)}</p>` : ''}`;
        $$('[data-k]', c.el).forEach(b => { const on = n.p === Math.round(x.weight * b.dataset.k); b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
      };
      const ed = normEditor($('[data-ed]', c.el), n, { weight: x.weight, onChange: v => { n = v; keep(); paint(); } });
      paint();
      $('[data-note]', c.el).addEventListener('input', e => { note = e.target.value; keep(); });
      // клавиатура поднимает лист: поле под пальцем остаётся на виду
      const seen = () => { const a = document.activeElement; if (!a || !c.el.contains(a) || !a.matches('input,textarea')) return;
        for (let p = c.sheet; p; p = p.parentElement) p.scrollTop = 0;          // браузер, показывая поле, сдвигает и сам лист
        const r = a.getBoundingClientRect(), b = c.body.getBoundingClientRect(); c.body.scrollTop += (r.top + r.bottom - b.top - b.bottom) / 2;
      };
      const late = () => setTimeout(seen, 320);
      c.el.addEventListener('focusin', late); window.visualViewport?.addEventListener('resize', seen);
      const off = acts(c.el, {
        // белок на кг меняет только доли: калории остаются, разницу забирают углеводы
        gkg: b => { haptic('select'); n = normSet(normSet(n, 'p', x.weight * b.dataset.k), 'kcal', n.kcal); ed.set(n); keep(); paint(); },
        send: async b => {
          if (b.disabled) return;
          if (!coachMe() && !(await pickCoach())) return;
          b.disabled = true;
          try {
            if (x.self) {                              // показ на одном телефоне: клиент — тоже мы
              const link = await sendNorm(id, n, note); done = link.split('#fn:')[1]; drafts.delete(id); haptic('success');
              c.el.innerHTML = `<div class="sheet-body co-ok"><span>${icon('check')}</span><h3 class="t-title2">Норма готова</h3></div><div class="sheet-foot"><button class="btn btn-y" data-act="see">Открыть у клиента</button></div>`;
              return c.refresh();
            }
            const text = `Ваша новая норма: ${num(n.kcal)} ккал, белки ${n.p} г, жиры ${n.f} г, углеводы ${n.c} г. Откройте ссылку, чтобы принять её в приложении Atletica.`;
            if (!(await give({ title: 'Норма питания', text, url: await normLink(id, n, note) }, 'Норма скопирована, вставьте её в сообщение клиенту'))) return;
            await sendNorm(id, n, note); done = '1'; drafts.delete(id); haptic('success'); c.close();
          } finally { b.disabled = false; }
        },
        see: async () => { haptic('light'); const code = done; await c.close(); go(`norm:${code}`); },
      });
      return () => { off(); window.visualViewport?.removeEventListener('resize', seen); };
    },
  });
}
