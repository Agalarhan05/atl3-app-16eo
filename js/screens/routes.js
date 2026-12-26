// Переходы по имени: с главного экрана, из уведомлений, из ответов помощника, по ссылке ?go=… и с ярлыка на значке.
// Раздел сам объявляет свои имена: route('freeze', () => openFreeze()). Имя с двоеточием несёт параметр: go('club:mirkato').
// Если имя никто не объявил, открывается экран с таким именем из стопки: go('trainer:t13') → nav.push('trainer', {id: 't13'}).
// Вкладки: «Сегодня» (today), «Тренировки» (train), «Питание» (food), «Запись» (book). «Клуб» (club) и карта клубов (clubs) открываются поверх.
import { nav } from '../core/nav.js';
import { openFor, has } from '../data/features.js';
const table = new Map();
/** Вкладки дока. «Клуб» — вкладка только там, где запись закрыта; иначе он открывается поверх (route('club') в clubs.js) */
export const isTab = n => (n === 'club' ? !has('booking') : n === 'book' ? has('booking') : ['today', 'train', 'food'].includes(n));
export const route = (name, fn) => table.set(name, fn);
export function go(name, opts = {}) {
  const s = String(name || ''), i = s.indexOf(':'), n = i < 0 ? s : s.slice(0, i), arg = i < 0 ? undefined : s.slice(i + 1);
  if (!n) return;
  if (!openFor(n)) {                 // раздела нет в первой версии: покупка идёт через клуб, остальное просто не открывается
    if (n === 'buy' || n === 'renew' || n === 'single') return import('./account.js').then(m => m.openClubBuy(n));
    return;
  }
  if (table.has(n)) return table.get(n)(arg, opts);
  if (isTab(n)) { try { nav.popToRoot(); return nav.tab(n); } catch (e) { console.warn('Раздел не загрузился:', name, e); return; } }
  try { return nav.push(n, arg !== undefined ? { id: arg } : {}, opts); } catch (e) { console.warn('Нет перехода:', name, e); }
}
