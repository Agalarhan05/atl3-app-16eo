// Временные перебои в клубе (нет воды, нет света…): что это, как называется и что говорить людям.
// Один словарь на приложение, кабинет управляющего и рассылку уведомлений — тексты везде совпадают.
export const CLUB_IDS = ['beybulatova', 'etazhi', 'mirkato'];
export const CLUB_NAME = { beybulatova: 'Бейбулатова', etazhi: '«Этажи»', mirkato: '«Миркато»' };
export const CLUB_AT = { beybulatova: 'на Бейбулатова', etazhi: 'в «Этажах»', mirkato: 'в «Миркато»' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

export const KINDS = [
  { id: 'water', label: 'Нет воды', what: 'нет воды', back: 'Воду вернули', backText: 'Душевые и умывальники снова работают.',
    text: 'Душевые и умывальники пока не работают. Зал открыт, тренироваться можно — возьмите воду с собой.',
    agent: at => `Сейчас ${at} временно нет воды: душевые не работают. Зал открыт, тренироваться можно. Как только воду вернут, напишу.` },
  { id: 'hot', label: 'Нет горячей воды', what: 'нет горячей воды', back: 'Горячую воду вернули', backText: 'В душевых снова тёплая вода.',
    text: 'В душевых пока только холодная вода. Зал работает как обычно.',
    agent: at => `Сейчас ${at} временно нет горячей воды, в душевых только холодная. Сам зал работает как обычно.` },
  { id: 'power', label: 'Нет света', what: 'нет света', back: 'Свет дали', backText: 'Клуб работает как обычно.',
    text: 'В клубе временно нет электричества, часть оборудования может не работать. Перед выходом загляните в приложение: сообщим, как только свет дадут.',
    agent: at => `Сейчас ${at} временно нет света, часть оборудования не работает. Лучше прийти чуть позже: как только свет дадут, сообщу.` },
  { id: 'closed', label: 'Клуб закрыт', what: 'клуб закрыт', back: 'Клуб снова открыт', backText: 'Ждём вас на тренировке.',
    text: 'Клуб временно не принимает гостей. Сообщим сразу, как откроемся.',
    agent: at => `Сейчас клуб ${at} временно закрыт. Сообщу, как только откроется.` },
];
export const kind = id => KINDS.find(k => k.id === id) || KINDS[0];

/** Активные перебои клуба из состояния { clubs: { id: { water: { on, since, until, note } } } } */
export function issuesOf(state, clubId) {
  const c = state?.clubs?.[clubId] || {};
  return KINDS.filter(k => c[k.id]?.on).map(k => ({ ...k, ...c[k.id], clubId }));
}
export const untilText = u => (!u ? '' : /^\d{1,2}:\d{2}$/.test(u) ? `ориентировочно до ${u}` : u);

/** Заголовок и текст сообщения для людей: перебой начался (on) или закончился */
export function message(clubId, kindId, on, info = {}) {
  const k = kind(kindId), at = CLUB_AT[clubId] || 'в клубе';
  if (!on) return { title: `${k.back} ${at}`, body: k.backText };
  const u = untilText(info.until);
  return { title: k.id === 'closed' ? `Клуб ${at} временно закрыт` : `${cap(at)} временно ${k.what}`, body: [k.text, u ? `Срок: ${u}.` : '', info.note || ''].filter(Boolean).join(' ') };
}

/** Значок перебоя (24×24, линия) */
export function glyph(kindId, cls = '') {
  const p = {
    water: '<path d="M12 3.2c3 3.4 5.6 6.6 5.6 10a5.6 5.6 0 0 1-11.2 0c0-3.4 2.6-6.6 5.6-10Z"/><path d="M4.5 4.5l15 15"/>',
    hot: '<path d="M12 3.2c3 3.4 5.6 6.6 5.6 10a5.6 5.6 0 0 1-11.2 0c0-3.4 2.6-6.6 5.6-10Z"/><path d="M10 13.4c0 1.6.8 2.6 2 2.6"/>',
    power: '<path d="M13.2 2.8 6 13.2h5l-1 8 7.2-10.4h-5l1-8Z"/><path d="M4.5 4.5l15 15"/>',
    closed: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
  }[kindId] || '';
  return `<svg class="og ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

/** Значок приложения с меткой перебоя: как его увидит человек на экране телефона */
export function appIcon(kindId, size = 64) {
  const mark = '<path fill="#141310" fill-rule="evenodd" transform="translate(21 30) scale(.258)" d="M272.58 102.49L240.12 126.08L302.98 201.76L277.76 102.13L250.30 0.00L0.00 223.82L272.58 102.49Z"/>';
  const badge = kindId ? `<circle cx="92" cy="28" r="23" fill="#141310" stroke="#F1F1EE" stroke-width="4"/><g transform="translate(78 14) scale(1.17)" fill="none" stroke="#FDDF40" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${glyph(kindId).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>` : '';
  return `<svg class="appic" width="${size}" height="${size}" viewBox="0 0 120 120" aria-hidden="true"><rect width="120" height="120" rx="27" fill="${kindId ? '#FDDF40' : '#F1F1EE'}"/><rect x=".5" y=".5" width="119" height="119" rx="26.5" fill="none" stroke="rgba(20,19,16,.1)"/>${mark}${badge}</svg>`;
}
