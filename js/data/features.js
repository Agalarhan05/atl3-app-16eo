// Что показывать в первой версии. Не готово — значит, этого в приложении нет: ни пункта, ни слова «скоро».
// Полный вид — для показа и дальнейшей работы; первая версия включается ссылкой ?first=1 (на одно открытие) или в листе «Показ».
// Открыть раздел в первой версии — поменять здесь false на true.
export const FIRST = {
  pass: true, membership: true, freeze: true, guest: true, account: true, entry: true, clubs: true, news: true, notes: true, status: true, docs: true,
  timetable: true,       // расписание занятий: смотреть можно
  buy: false,            // покупка и продление в приложении: пока через клуб
  booking: false,        // запись на занятия и к тренеру: нет живых мест и часов тренера
  cocktail: false,       // остаток коктейлей: списывает бар, сверки с приложением нет
  crowd: false,          // загруженность зала: пока это модель, а не отметки входа
  form: false,           // «Форма»: своя статистика, тело, достижения
  train: false,          // упражнения и программы
  ask: false,            // разговор с клубом внутри приложения (есть WhatsApp и звонок)
  feedback: false,       // замечания с фото
  review: false,         // оценка тренера
  food: false,           // питание: счётчик калорий по фото, пробные дни и подписка
  cards: false,          // выбор вида карты: кому какая положена, клуб ещё не решил
};
// Ссылка действует только на текущее открытие: ?first=1 — первая версия, ?first=0 или ?demo=… без first — полная.
// Запоминает телефон только переключатель в листе «Показ».
const KEY = 'atletica3.first.on';
const link = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
let first = false;
try { localStorage.removeItem('atletica3.first'); first = localStorage.getItem(KEY) === '1'; } catch { }      // прежний ключ запоминал и ссылку
if (link.has('first')) first = link.get('first') === '1'; else if (link.has('demo')) first = false;
export const isFirst = () => first;
export const setFirst = v => { first = !!v; try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { } };
export const has = name => !first || FIRST[name] !== false;

// имя перехода → раздел; закрытый раздел не открывается ни по ссылке, ни из уведомления
const OF = { buy: 'buy', renew: 'buy', single: 'buy', book: 'booking', bookings: 'booking', trainers: 'booking', trainer: 'booking', cocktail: 'cocktail', form: 'form', body: 'form', achieve: 'form', goal: 'form', train: 'train', ask: 'ask', feedback: 'feedback', feedbacks: 'feedback', review: 'review', food: 'food', 'food-add': 'food', 'food-quiz': 'food', meal: 'food', scan: 'food', 'food-plan': 'food', 'food-stats': 'food', paywall: 'food', norm: 'food', diary: 'food', coach: 'food', 'coach-client': 'food' };
export const openFor = name => has(OF[name] || name);
