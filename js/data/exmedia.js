// Иллюстрации упражнений «старт → пик движения»: a — исходное положение, b — пик. Пути от корня приложения.
// Источник: рисунки Everkinetic из открытого каталога wger.de, лицензия CC BY-SA 3.0 — подпись CREDIT обязательна рядом с рисунком
// или в разделе «О приложении». Упражнений без точного рисунка в списке нет: для них интерфейс показывает запасной вид.
export const MEDIA = {
  'bench': { a: 'img/ex/bench-0.jpg', b: 'img/ex/bench-1.jpg' },
  'db-press': { a: 'img/ex/db-press-0.jpg', b: 'img/ex/db-press-1.jpg' },
  'pec-deck': { a: 'img/ex/pec-deck-1.jpg', b: 'img/ex/pec-deck-0.jpg' },
  'crossover': { a: 'img/ex/crossover-1.jpg', b: 'img/ex/crossover-0.jpg' },
  'pullup': { a: 'img/ex/pullup-0.jpg', b: 'img/ex/pullup-1.jpg' },
  'seated-row': { a: 'img/ex/seated-row-1.jpg', b: 'img/ex/seated-row-0.jpg' },
  'hyper': { a: 'img/ex/hyper-0.jpg', b: 'img/ex/hyper-1.jpg' },
  'lunge': { a: 'img/ex/lunge-0.jpg', b: 'img/ex/lunge-1.jpg' },
  'leg-curl': { a: 'img/ex/leg-curl-0.jpg', b: 'img/ex/leg-curl-1.jpg' },
  'ohp': { a: 'img/ex/ohp-0.jpg', b: 'img/ex/ohp-1.jpg' },
  'lateral': { a: 'img/ex/lateral-1.jpg', b: 'img/ex/lateral-0.jpg' },
  'curl': { a: 'img/ex/curl-0.jpg', b: 'img/ex/curl-1.jpg' },
  'barbell-curl': { a: 'img/ex/barbell-curl-0.jpg', b: 'img/ex/barbell-curl-1.jpg' },
  'french': { a: 'img/ex/french-0.jpg', b: 'img/ex/french-1.jpg' },
  'crunch': { a: 'img/ex/crunch-0.jpg', b: 'img/ex/crunch-1.jpg' },
};
export const CREDIT = 'Рисунки: Everkinetic, CC BY-SA 3.0';
export const media = id => MEDIA[id] || null;
