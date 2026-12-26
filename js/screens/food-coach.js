// Питание и тренер, сторона клиента: показать дневник тренеру и принять норму, которую он поставил.
// route('norm', код) — норма по ссылке тренера; route('diary', код) — дневник клиента, открывается у тренера. Адрес: #fn:код и #fc:код.
import { nav } from '../core/nav.js';
import { route, go } from './routes.js';
import { $, $$, esc, num, typo, acts } from '../core/dom.js';
import { icon, photo } from '../core/ui.js';
import { haptic, share } from '../core/platform.js';
import { openSheet, toast } from '../core/sheet.js';
import { foodState, normOf, takeNorm, setCoach, coach, isSetup } from '../data/food.js';
import { coaches, coachFace, diaryLink, readNorm, takeDiary } from '../data/coach.js';
import { MACRO } from './food-kit.js';

const T = s => esc(typo(s));

/** «Показать тренеру»: кому, показывать ли вес, отправить ссылку */
export function openShare() {
  if (!isSetup()) return go('food');
  const list = coaches(), was = coach(); let tid = was?.tid || list[0]?.id || '', weight = was?.weight !== false, url = '';
  openSheet({
    detents: ['auto'], className: 'sh-coach',
    render(c) {
      const prep = () => { url = ''; diaryLink({ weight }).then(u => { url = u; }).catch(() => { }); };   // ссылка готовится заранее: системное «Поделиться» открывается только прямо из касания
      c.el.innerHTML = `<div class="sheet-head"><h3 class="t-title2">${T('Показать тренеру')}</h3><p class="t-call c-2 fc-sub">${T('Он увидит ваше питание за две недели и поставит норму')}</p></div>
        <div class="sheet-body">${list.length ? `<div class="fc-faces" data-scroll>${list.map(t => `<button class="${t.id === tid ? 'is-on' : ''}" data-act="who" data-id="${esc(t.id)}"><span>${photo(t.photo, t.name, '', false)}</span><b>${esc(t.name)}</b>${list.filter(x => x.name === t.name).length > 1 ? `<em>${esc((t.role || '').replace('Персональный тренер', 'Тренер'))}</em>` : ''}</button>`).join('')}</div>` : ''}
          <div class="group"><div class="row"><span class="row-main"><span class="row-t">Показать вес</span></span><button class="sw" role="switch" aria-checked="${weight}" data-act="weight" aria-label="Показать вес"></button></div></div></div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="send">${icon('share')}Отправить ссылку</button></div>`;
      prep();
      acts(c.el, {
        who: b => { haptic('select'); tid = b.dataset.id; $$('[data-act="who"]', c.el).forEach(x => x.classList.toggle('is-on', x === b)); },
        weight: b => { haptic('select'); weight = !weight; b.setAttribute('aria-checked', weight); prep(); },
        send: async () => {
          const t = list.find(x => x.id === tid), u = url || await diaryLink({ weight }); setCoach({ tid, name: t?.name || '', weight, at: new Date().toISOString() });
          const r = await share({ title: 'Моё питание', text: 'Моё питание в Atletica', url: u });
          if (r === false) return; haptic('success'); c.close(); if (r === 'copied') toast('Ссылка скопирована, отправьте её тренеру'); else if (r === 'none') toast('Не получилось скопировать ссылку');
        },
      });
    },
  });
}

/** Норма от тренера: было → стало, пара слов, принять */
export async function openNorm(code) {
  const n = await readNorm(code);
  if (!n) { toast('Ссылка неполная. Попросите тренера отправить её ещё раз'); return; }
  const was = foodState().plan ? normOf(foodState().plan) : null, face = coachFace({ tid: n.tid });
  openSheet({
    detents: ['auto'], className: 'sh-norm',
    render(c) {
      const d = was ? n.kcal - was.kcal : 0;
      c.el.innerHTML = `<div class="sheet-head fc-n-h">${face ? `<span class="fc-n-ph">${photo(face, n.by, '', false)}</span>` : ''}<p class="t-call c-2">${esc(n.by)}</p><h3 class="t-title2">Ваша новая норма</h3></div>
        <div class="sheet-body"><div class="fc-n-k"><b class="tnum">${num(n.kcal)}</b><span>${T(`ккал в день${d ? `, ${d > 0 ? 'больше' : 'меньше'} на ${num(Math.abs(d))}` : ''}`)}</span></div>
          <div class="fc-n-m">${MACRO.map(([k, name]) => `<div class="is-${k}"><b class="tnum">${num(n[k])}<small>г</small></b><span>${name}</span></div>`).join('')}</div>
          ${n.add ? `<p class="fc-n-a">${T(`В день тренировки ещё +${num(n.add)} ккал`)}</p>` : ''}
          ${n.note ? `<p class="fc-n-q">${esc(n.note)}</p>` : ''}</div>
        <div class="sheet-foot"><button class="btn btn-y" data-act="take">Принять</button><button class="btn btn-quiet" data-act="no">Не сейчас</button></div>`;
      acts(c.el, { no: () => c.close(), take: () => { takeNorm(n); haptic('success'); c.close(); go('food'); } });
    },
  });
}
route('norm', code => openNorm(code));
route('diary', async code => { const id = await takeDiary(code); if (!id) return toast('Ссылка неполная. Попросите клиента отправить её ещё раз'); try { nav.push('coach-client', { id }); } catch (e) { console.warn(e); } });
