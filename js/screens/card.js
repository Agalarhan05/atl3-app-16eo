// «Моя карта»: клубная карта крупно, поворачивается под пальцем. Вид карты выбирают из тех, что у человека есть.
// Рисунок карт — js/core/card-live.js и cards-data.js (те же контуры, что ушли в типографию), руками не править.
import { route, go } from './routes.js';
import { openSheet } from '../core/sheet.js';
import { $, acts } from '../core/dom.js';
import { icon } from '../core/ui.js';
import { haptic } from '../core/platform.js';
import { mountCard, cardPicker, cardHTML, info } from '../core/card-live.js';
import { store, me, membership, clubCards } from '../data/model.js';
import { has } from '../data/features.js';

const names = () => { const [name, ...r] = String(me().name || '').trim().split(/\s+/); return { name, surname: r.join(' ') }; };
export const miniCard = () => cardHTML(clubCards().on);
export const cardTitle = () => info(clubCards().on).title;

export function openCard() {
  let live = null;
  return openSheet({
    detents: ['auto'], className: 'mycard',
    render(ctx) {
      const c = clubCards(), pick = has('cards');
      ctx.el.innerHTML = `<div class="sheet-head"><h2 class="t-title2">Моя карта</h2><button class="sheet-x" data-act="close" aria-label="Закрыть">${icon('x')}</button></div>
        <div class="sheet-body"><div class="mc-big" data-big></div><p class="t-foot c-2 mc-hint">Коснитесь, чтобы увидеть оборот</p>
          ${pick ? '<div class="mc-pick" data-pick></div><p class="t-foot c-2 mc-hint">Это пример. Какие карты будут и кому их дают, решит клуб</p>' : ''}</div>`;
      live = mountCard($('[data-big]', ctx.el), { design: c.on, ...names() });
      if (pick) cardPicker($('[data-pick]', ctx.el), {
        items: ['core', 'ramadan', 'uraza', 'kurban'].map(key => ({ key, owned: c.have.includes(key), how: 'Пример' })), value: c.on, ...names(),
        onChange: key => { haptic('select'); live.set({ design: key }); store.set(s => { s.clubCards.on = key; }); },
      });
      const off = acts(ctx.el, { close: () => ctx.close() });
      return () => { off(); live?.destroy(); };
    },
  });
}
route('card', () => (me() && membership() ? openCard() : go('pass')));      // карты нет — пропуск объяснит, что сделать
