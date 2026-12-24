// Справочник «Тренировки»: группы мышц, упражнения, программы и журнал тренировок на телефоне.
// Описания лежат отдельно (extext.js) и грузятся при открытии упражнения; программы — programs.js.
// Какие тренажёры стоят в каком зале, здесь не утверждается: у каждого упражнения есть замены.
// Анимация: img/ex/<m|f>/<id>.mp4 и <id>-2.mp4 (второй ракурс), обложка <id>.webp. Своя трёхмерная графика клуба, фигура условная.
import { PROGRAMS, GOALS } from './programs.js';
export { PROGRAMS, GOALS };

export const MUSCLE_NAMES = {
  chest: 'грудные', abs: 'пресс', obliques: 'косые мышцы живота', delts: 'дельты', delt_f: 'передняя часть плеч', delt_s: 'средняя часть плеч', delt_r: 'задняя часть плеч',
  biceps: 'бицепс', triceps: 'трицепс', forearms: 'предплечья', lats: 'широчайшие', traps: 'трапеции', mid: 'середина спины', lower: 'поясница',
  glutes: 'ягодичные', quads: 'передняя часть бедра', hams: 'задняя часть бедра', calves: 'икры', adductors: 'внутренняя часть бедра', abductors: 'боковая часть ягодиц',
};
export const GROUPS = [
  { id: 'chest', name: 'Грудь', cover: 'bench', muscles: ['chest'] },
  { id: 'back', name: 'Спина', cover: 'lat-pull', muscles: ['lats', 'mid', 'lower'] },
  { id: 'legs', name: 'Ноги', cover: 'squat', muscles: ['quads', 'hams', 'calves'] },
  { id: 'glutes', name: 'Ягодицы', cover: 'hip-thrust', muscles: ['glutes', 'abductors'] },
  { id: 'shoulders', name: 'Плечи', cover: 'db-ohp', muscles: ['delt_f', 'delt_s', 'delt_r'] },
  { id: 'arms', name: 'Руки', cover: 'curl', muscles: ['biceps', 'triceps'] },
  { id: 'abs', name: 'Пресс', cover: 'crunch', muscles: ['abs', 'obliques'] },
  { id: 'cardio', name: 'Кардио', cover: 'treadmill', muscles: ['quads', 'calves'], cardio: true },
  { id: 'stretch', name: 'Растяжка и разминка', cover: 'hip-flexor', muscles: [], soft: true },
];
export const LEVELS = ['', 'новичку', 'средний', 'опытным'];

// [id, группа, название, снаряд, где (z зал, h дом), уровень, вид (w вес, r повторы, t время), отдых, основные, помогают, проще, сложнее, замены, [подходы новичку, среднему, опытному], другие названия]
const ROWS = [
  ["bench","chest","Жим штанги лёжа","Скамья, штанга","z",2,"w",120,"chest","triceps delt_f","db-bench","","db-bench chest-press close-bench",["3×10","4×8","5×5"],"жим лёжа, бенч пресс, жим штанги от груди, жим на горизонтальной скамье"],
  ["incline-bar","chest","Жим штанги на наклонной скамье","Наклонная скамья, штанга","z",2,"w",120,"chest","delt_f triceps","db-press","","db-press chest-press cable-fly-low",["3×10","4×8–10","4×6–8"],"жим на наклонной, жим под углом, наклонный жим штанги, инклайн пресс"],
  ["db-press","chest","Жим гантелей на наклонной скамье","Наклонная скамья, гантели","z",1,"w",90,"chest","delt_f triceps","chest-press","incline-bar","incline-bar chest-press cable-fly-low",["3×12","4×10","4×8"],"наклонный жим гантелей, жим гантелей под углом, жим гантелей на верх груди"],
  ["db-bench","chest","Жим гантелей лёжа","Скамья, гантели","zh",1,"w",90,"chest","triceps delt_f","chest-press","bench","bench chest-press pushup",["3×12","4×10","4×8"],"жим гантелей, жим гантелей на горизонтальной скамье, дамбл пресс"],
  ["db-fly","chest","Разведение гантелей лёжа","Скамья, гантели","zh",2,"w",75,"chest","delt_f","pec-deck","","pec-deck crossover cable-fly-low",["2×12","3×12","3×10–12"],"разводка гантелей, разводка лёжа, разведение рук лёжа, флай с гантелями"],
  ["pushup","chest","Отжимания от пола","Без оборудования","zh",1,"r",60,"chest","triceps delt_f abs","pushup-knee","pushup-close","pushup-knee db-bench chest-press",["3×8","3×15","4×20"],"отжимания, пуш ап, классические отжимания, упор лёжа"],
  ["pushup-knee","chest","Отжимания с колен","Коврик","zh",1,"r",60,"chest","triceps delt_f","","pushup","pushup chest-press db-bench",["3×8","3×12","3×15–20"],"отжимания на коленях, облегчённые отжимания, лёгкие отжимания"],
  ["pec-deck","chest","Сведение рук в «бабочке»","Тренажёр «бабочка»","z",1,"w",75,"chest","delt_f","","crossover","crossover db-fly cable-fly-low",["3×12","3×12–15","4×12"],"бабочка, пек дек, баттерфляй, сведение рук в тренажёре"],
  ["chest-press","chest","Жим от груди в тренажёре","Рычажный тренажёр","z",1,"w",90,"chest","triceps delt_f","","db-bench","db-bench bench pushup",["3×12","3×10–12","4×8–10"],"жим в хаммере, жим сидя в тренажёре, чест пресс, жим от груди сидя"],
  ["crossover","chest","Сведение рук в кроссовере","Кроссовер","z",2,"w",75,"chest","delt_f","pec-deck","db-fly","pec-deck db-fly cable-fly-low",["2×12","3×12–15","4×12–15"],"кроссовер, сведение на блоках, сведение с верхних блоков, кейбл кроссовер"],
  ["cable-fly-low","chest","Сведение рук снизу вверх","Кроссовер","z",2,"w",75,"chest","delt_f","pec-deck","","db-press crossover pec-deck",["2×12","3×12–15","4×12"],"сведение с нижних блоков, нижний кроссовер, кроссовер снизу"],
  ["dips-chest","chest","Отжимания на брусьях с наклоном","Брусья","z",3,"r",120,"chest","triceps delt_f","pushup","","dips chest-press bench",["3×6–8","3×6–8","4×10–12"],"брусья на грудь, брусья, дипсы, отжимания на брусьях в наклоне"],
  ["pullover","chest","Пуловер с гантелью","Скамья, гантель","zh",2,"w",75,"chest","lats triceps","pullover-cable","","pullover-cable db-fly pec-deck",["2×12","3×12","3×10–12"],"пуловер, пулловер, пуловер лёжа, гантель из-за головы лёжа"],
  ["lat-pull","back","Тяга верхнего блока к груди","Верхний блок","z",1,"w",90,"lats","biceps mid delt_r","","pullup","lat-close pullup-band row-machine",["3×12","3×10–12","4×8–10"],"тяга верхнего блока, вертикальная тяга, лат пулдаун, тяга сверху широким хватом"],
  ["lat-close","back","Тяга верхнего блока узким хватом","Верхний блок","z",1,"w",90,"lats","biceps mid","","chinup","lat-pull seated-row pullup-band",["3×12","3×10–12","4×8–10"],"тяга узким хватом, тяга параллельным хватом, узкая вертикальная тяга, тяга V-рукояти сверху"],
  ["pullup","back","Подтягивания широким хватом","Турник","z",3,"r",120,"lats","biceps mid forearms","pullup-band","","pullup-band lat-pull chinup",["3×5–8","3×5–8","4×8–12"],"подтягивания, турник, пул ап, подтягивания прямым хватом"],
  ["chinup","back","Подтягивания обратным хватом","Турник","z",3,"r",120,"lats biceps","mid forearms","pullup-band","pullup","lat-close pullup-band pullup",["3×5–8","3×5–8","4×8–12"],"подтягивания на бицепс, чин ап, подтягивания нижним хватом, подтягивания ладонями к себе"],
  ["pullup-band","back","Подтягивания с резинкой","Турник, резиновая петля","z",2,"r",90,"lats","biceps mid","lat-pull","chinup","lat-pull lat-close row-machine",["3×6–8","3×8–10","4×10–12"],"подтягивания с петлёй, подтягивания на резине, подтягивания с помощью, подтягивания с эспандером"],
  ["seated-row","back","Тяга нижнего блока к поясу","Нижний блок","z",1,"w",90,"lats mid","biceps delt_r","","bar-row","row-machine db-row row-incline",["3×12","3×10–12","4×8–10"],"тяга нижнего блока, горизонтальная тяга блока, тяга к животу сидя, гребная тяга"],
  ["db-row","back","Тяга гантели к поясу одной рукой","Скамья, гантель","zh",1,"w",75,"lats mid","biceps delt_r","row-machine","bar-row","seated-row row-incline row-machine",["3×12","3×10–12","4×8–10"],"тяга гантели в наклоне, тяга гантели одной рукой, пила, дамбл роу"],
  ["bar-row","back","Тяга штанги в наклоне","Штанга","z",3,"w",120,"lats mid","biceps delt_r lower","seated-row","","seated-row row-incline db-row",["3×8–10","3×8–10","4×6–8"],"тяга в наклоне, тяга штанги к поясу, тяга штанги к животу, бент овер роу"],
  ["row-incline","back","Тяга гантелей лёжа на наклонной скамье","Наклонная скамья, гантели","z",1,"w",90,"mid lats","delt_r biceps","row-machine","bar-row","row-machine seated-row db-row",["3×12","3×10–12","4×8–10"],"тяга гантелей лёжа на животе, тяга с упором в грудь, тяга гантелей на наклонной"],
  ["pullover-cable","back","Тяга прямыми руками сверху","Верхний блок","z",2,"w",75,"lats","triceps delt_r","lat-pull","pullover","lat-pull pullover lat-close",["2×12–15","3×12–15","4×12"],"пуловер на блоке, тяга прямыми руками, пуловер стоя, пулдаун прямыми руками"],
  ["row-machine","back","Горизонтальная тяга в тренажёре","Рычажный тренажёр","z",1,"w",90,"lats mid","biceps delt_r","","seated-row","seated-row row-incline db-row",["3×12","3×10–12","4×8–10"],"рычажная тяга, тяга в хаммере, тяга сидя в тренажёре, тяга с упором в грудь"],
  ["hyper","back","Гиперэкстензия","Скамья для гиперэкстензии","z",1,"r",60,"lower glutes","hams","superman","rdl","superman bird-dog glute-bridge",["2×12","3×15","3×15–20"],"гиперэкстензии, разгибание спины, римский стул, гипера"],
  ["deadlift","back","Становая тяга","Штанга","z",3,"w",150,"lower glutes","hams quads traps forearms","rdl","","rdl db-rdl hyper",["3×6","3×6","5×5"],"становая, классическая становая тяга, дедлифт, мёртвая тяга"],
  ["shrug","back","Шраги с гантелями","Гантели","zh",1,"w",60,"traps","forearms","","farmer-walk","farmer-walk face-pull",["3×12","3×12–15","4×10–12"],"шраги, пожимания плечами, шраги на трапецию, трапеции с гантелями"],
  ["superman","back","«Супермен»","Коврик","h",1,"r",45,"lower","glutes delt_r","bird-dog","hyper","hyper bird-dog",["2×10","3×12","3×15"],"супермен, лодочка, лодочка на животе, разгибание спины лёжа"],
  ["bird-dog","back","«Птица — собака»","Коврик","h",1,"r",45,"lower glutes","abs delt_s","","superman","dead-bug superman hyper",["2×8","3×10","3×12"],"птица собака, бёрд дог, охотничья собака, рука и нога на четвереньках"],
  ["squat","legs","Приседания со штангой","Стойки, штанга","z",3,"w",150,"quads glutes","hams lower abs","goblet","front-squat","goblet leg-press hack",["3×8","4×6–8","5×5"],"присед, приседания со штангой на спине, сквот, бэк сквот"],
  ["front-squat","legs","Фронтальные приседания","Стойки, штанга","z",3,"w",150,"quads","glutes abs lower","goblet","","goblet squat hack",["3×8","4×6–8","5×5"],"фронтальный присед, фронт сквот, приседания со штангой на груди"],
  ["goblet","legs","Приседания с гантелью у груди","Гантель","zh",1,"w",90,"quads glutes","abs hams","air-squat","squat","leg-press air-squat squat",["3×10","3×12","4×12"],"гоблет, кубковые приседания, гоблет-присед, приседания с гирей у груди"],
  ["air-squat","legs","Приседания без веса","Без оборудования","zh",1,"r",60,"quads glutes","hams","wall-sit","goblet","goblet wall-sit leg-press",["3×12","3×20","4×25"],"приседания, присед с собственным весом, эйр сквот, воздушные приседания"],
  ["sumo-squat","legs","Приседания «сумо» с гантелью","Гантель","zh",1,"w",90,"glutes adductors","quads hams","air-squat","","goblet adduct air-squat",["3×12","3×12–15","4×12"],"сумо, плие, приседания плие, широкие приседания"],
  ["leg-press","legs","Жим ногами","Тренажёр для жима ногами","z",1,"w",120,"quads","glutes hams","","squat","hack goblet squat",["3×12","4×10–12","4×8–10"],"жим платформы, лег пресс, жим ногами лёжа"],
  ["hack","legs","Приседания в гакк-тренажёре","Гакк-тренажёр","z",2,"w",120,"quads","glutes hams","leg-press","squat","leg-press goblet squat",["3×10","4×8–10","4×8"],"гакк, гакк-приседания, хак сквот, гакк-машина"],
  ["lunge","legs","Выпады на месте с гантелями","Гантели","zh",2,"w",90,"quads glutes","hams","lunge-back","bulgarian","lunge-back step-up bulgarian",["3×10","3×10–12","4×10"],"сплит-приседания, выпады, ножницы, сплит сквот"],
  ["lunge-back","legs","Выпады назад","Без оборудования","zh",1,"r",60,"glutes quads","hams","air-squat","lunge","lunge step-up air-squat",["3×10","3×12–15","4×15"],"обратные выпады, реверс ланж, выпады с шагом назад"],
  ["side-lunge","legs","Выпады в сторону","Без оборудования","zh",2,"r",60,"glutes adductors quads","hams","sumo-squat","","sumo-squat adduct lunge-back",["3×8","3×10–12","4×12"],"боковые выпады, сайд ланж, выпады вбок"],
  ["step-up","legs","Шаги на тумбу с гантелями","Тумба, гантели","zh",2,"w",90,"quads glutes","hams calves","lunge-back","bulgarian","lunge lunge-back bulgarian",["3×10","3×10–12","4×10"],"зашагивания на тумбу, степ-ап, зашагивания на платформу, подъёмы на скамью"],
  ["wall-sit","legs","Стульчик у стены","Стена","zh",1,"t",60,"quads","glutes","","air-squat","air-squat leg-ext goblet",["3×20 сек","3×40 сек","3×60 сек"],"стульчик, статический присед у стены, вол сит, стенка"],
  ["leg-ext","legs","Разгибание ног сидя","Тренажёр","z",1,"w",60,"quads","","","leg-press","wall-sit goblet leg-press",["3×12","3×12–15","4×12–15"],"разгибания ног, лег экстеншн, разгибание голени, экстензия ног"],
  ["leg-curl-seated","legs","Сгибание ног сидя","Тренажёр","z",1,"w",60,"hams","calves","","leg-curl","leg-curl db-rdl glute-bridge",["3×12","3×12–15","4×10–12"],"сгибания ног сидя, лег кёрл сидя, бицепс бедра сидя"],
  ["leg-curl","legs","Сгибание ног лёжа","Тренажёр","z",1,"w",60,"hams","calves glutes","","rdl","leg-curl-seated db-rdl glute-bridge",["3×12","3×10–12","4×10–12"],"сгибания ног лёжа, бицепс бедра лёжа, лег кёрл лёжа"],
  ["calf","legs","Подъёмы на носки стоя","Ступенька, гантели","zh",1,"w",45,"calves","","calf-seated","","calf-seated jump-rope",["3×15","4×12–15","4×15–20"],"подъёмы на носки, икры стоя, калф рейз, голень стоя"],
  ["calf-seated","legs","Подъёмы на носки сидя","Тренажёр для голени","z",1,"w",45,"calves","","","calf","calf",["3×15","4×12–15","4×15–20"],"икры сидя, голень сидя, камбаловидная, подъём на носки сидя"],
  ["adduct","legs","Сведение ног в тренажёре","Тренажёр","z",1,"w",60,"adductors","","","sumo-squat","sumo-squat side-lunge",["3×15","3×12–15","4×12–15"],"сведение ног, приводящие, аддуктор, сведение бёдер сидя"],
  ["hip-thrust","glutes","Ягодичный мост со штангой","Скамья, штанга","z",2,"w",120,"glutes","hams quads","glute-bridge","","glute-bridge bridge-single db-rdl",["3×10","4×8–12","4×8–10"],"хип траст, ягодичный мостик со штангой, мост от скамьи, подъём таза со штангой"],
  ["glute-bridge","glutes","Ягодичный мост лёжа","Коврик","zh",1,"r",60,"glutes","hams","","bridge-single","hip-thrust bridge-single donkey-kick",["3×15","3×20","4×20"],"ягодичный мостик, мостик, глют бридж, подъём таза лёжа"],
  ["bridge-single","glutes","Мост на одной ноге","Коврик","zh",2,"r",60,"glutes","hams abs","glute-bridge","hip-thrust","glute-bridge hip-thrust kickback",["3×8","3×12","4×15"],"мостик на одной ноге, ягодичный мост на одной ноге, сингл лег бридж"],
  ["rdl","glutes","Румынская тяга со штангой","Штанга","z",2,"w",120,"hams glutes","lower","db-rdl","deadlift","db-rdl leg-curl hyper",["3×10","4×8–10","4×6–8"],"румынская становая, румынка, мёртвая тяга, тяга на прямых ногах"],
  ["db-rdl","glutes","Румынская тяга с гантелями","Гантели","zh",1,"w",90,"hams glutes","lower","glute-bridge","rdl","rdl leg-curl hyper",["3×12","3×10–12","4×10"],"румынка с гантелями, становая на прямых ногах с гантелями, мёртвая тяга с гантелями"],
  ["bulgarian","glutes","Болгарские выпады","Скамья, гантели","zh",3,"w",90,"glutes quads","hams","lunge","","lunge step-up lunge-back",["3×8","3×8–10","4×8–10"],"болгарские сплит-приседания, болгарский присед, сплит-присед с ногой на скамье, балгериан сплит сквот"],
  ["abduct","glutes","Разведение ног в тренажёре","Тренажёр","z",1,"w",60,"abductors glutes","","","band-walk","band-walk side-leg-raise clamshell",["3×15","3×15–20","4×15"],"разведение ног, отводящие, абдуктор, разведение бёдер сидя"],
  ["kickback","glutes","Отведение ноги назад на блоке","Нижний блок, манжета","z",1,"w",60,"glutes","hams","donkey-kick","","donkey-kick bridge-single glute-bridge",["3×15","3×12–15","4×12–15"],"мах ногой назад в кроссовере, отведение ноги в кроссовере, кикбэк, махи назад"],
  ["donkey-kick","glutes","Отведение ноги назад на четвереньках","Коврик","h",1,"r",45,"glutes","hams","","kickback","kickback glute-bridge fire-hydrant",["3×12","3×15–20","4×20"],"мах ногой назад на четвереньках, донки кик, ослиные удары, отведение бедра назад"],
  ["fire-hydrant","glutes","Отведение ноги в сторону на четвереньках","Коврик","h",1,"r",45,"abductors glutes","","clamshell","band-walk","clamshell side-leg-raise abduct",["3×12","3×15","4×20"],"пожарный гидрант, фаер гидрант, отведение бедра в сторону, собачка"],
  ["clamshell","glutes","«Ракушка»","Коврик","h",1,"r",45,"abductors glutes","","","side-leg-raise","side-leg-raise fire-hydrant abduct",["3×12","3×15–20","4×20"],"раковина, моллюск, клэмшелл, разведение коленей лёжа на боку"],
  ["side-leg-raise","glutes","Подъём ноги лёжа на боку","Коврик","h",1,"r",45,"abductors glutes","","clamshell","fire-hydrant","clamshell abduct fire-hydrant",["3×12","3×15–20","4×20"],"отведение ноги лёжа на боку, махи ногой лёжа на боку, сайд лег рейз"],
  ["band-walk","glutes","Шаги в сторону с резинкой","Резинка для ног","zh",1,"r",45,"abductors glutes","quads","side-leg-raise","","abduct side-leg-raise fire-hydrant",["3×10","3×15","4×20"],"боковые шаги с резинкой, краб, ходьба с фитнес-резинкой, бэнд вок"],
  ["kb-swing","glutes","Махи гирей","Гиря","zh",3,"w",90,"glutes hams","lower abs delt_f","db-rdl","","db-rdl hip-thrust ball-slam",["3×10","4×12–15","5×15–20"],"свинг с гирей, свинги, русский свинг, махи гирей двумя руками"],
  ["ohp","shoulders","Жим штанги стоя","Штанга","z",3,"w",120,"delt_f delt_s","triceps traps abs","db-ohp","","db-ohp press-machine arnold",["3×8","4×6–8","5×5"],"армейский жим, жим стоя, оверхед пресс, солдатский жим"],
  ["db-ohp","shoulders","Жим гантелей сидя","Скамья со спинкой, гантели","zh",1,"w",90,"delt_f delt_s","triceps traps","press-machine","ohp","press-machine arnold ohp",["3×10","3×8–10","4×8"],"жим гантелей над головой, жим на плечи сидя, шолдер пресс"],
  ["arnold","shoulders","Жим Арнольда","Скамья со спинкой, гантели","zh",2,"w",90,"delt_f delt_s","triceps","db-ohp","","db-ohp press-machine",["3×10","3×8–10","4×8–10"],"арнольд пресс, жим гантелей с разворотом, жим шварценеггера"],
  ["press-machine","shoulders","Жим вверх в тренажёре","Рычажный тренажёр","z",1,"w",90,"delt_f delt_s","triceps","","db-ohp","db-ohp arnold",["3×12","3×10–12","4×8–10"],"жим на плечи в тренажёре, жим сидя в хаммере, шолдер пресс в тренажёре"],
  ["lateral","shoulders","Подъём гантелей в стороны","Гантели","zh",1,"w",60,"delt_s","traps delt_f","lateral-machine","cable-lateral","lateral-machine cable-lateral",["3×12","3×12–15","4×12–15"],"махи гантелями в стороны, разведение гантелей стоя, латерал рейз, махи на плечи"],
  ["lateral-machine","shoulders","Подъём рук в стороны в тренажёре","Тренажёр для дельт","z",1,"w",60,"delt_s","traps","","lateral","lateral cable-lateral",["3×12","3×12–15","4×12–15"],"махи в стороны в тренажёре, дельты в тренажёре, латерал рейз в тренажёре, отведение рук сидя"],
  ["cable-lateral","shoulders","Подъём руки в сторону на блоке","Кроссовер","z",2,"w",60,"delt_s","traps delt_r","lateral","","lateral lateral-machine",["3×12","3×12–15","4×12–15"],"махи в сторону в кроссовере, отведение руки на нижнем блоке, кейбл латерал рейз"],
  ["front-raise","shoulders","Подъём гантелей перед собой","Гантели","zh",1,"w",60,"delt_f","delt_s chest","","db-ohp","db-ohp press-machine",["3×12","3×10–12","4×10–12"],"махи гантелями вперёд, фронтальные подъёмы, фронт рейз, подъёмы на переднюю дельту"],
  ["rear-delt","shoulders","Разведение гантелей в наклоне","Гантели","zh",2,"w",60,"delt_r","mid traps","rear-fly-machine","face-pull","rear-fly-machine face-pull",["3×12","3×12–15","4×12–15"],"махи в наклоне, разводка на заднюю дельту, обратные разведения, реверс флай"],
  ["rear-fly-machine","shoulders","Обратная «бабочка»","Тренажёр «бабочка»","z",1,"w",60,"delt_r","mid traps","","rear-delt","rear-delt face-pull",["3×12","3×12–15","4×12–15"],"обратные разведения в тренажёре, задняя дельта в бабочке, реверс пек-дек, обратный пек-дек"],
  ["face-pull","shoulders","Тяга каната к лицу","Верхний блок, канат","z",2,"w",60,"delt_r","mid traps","rear-fly-machine","","rear-fly-machine rear-delt",["3×15","3×12–15","4×12–15"],"фейс пул, тяга к лицу, тяга на заднюю дельту, лицевая тяга"],
  ["ext-rotation","shoulders","Поворот руки наружу с резинкой","Резинка","zh",1,"r",45,"delt_r","delt_s","","face-pull","face-pull rear-fly-machine",["2×12","3×15","3×15–20"],"наружная ротация плеча, вращение плеча с резинкой, ротаторная манжета, экстернал ротейшн"],
  ["curl","arms","Подъём гантелей на бицепс","Гантели","zh",1,"w",60,"biceps","forearms","cable-curl","barbell-curl","cable-curl hammer barbell-curl",["3×12","3×10–12","4×8–10"],"сгибание рук с гантелями, бицепс с гантелями, подъём на бицепс стоя, дамбл кёрл"],
  ["hammer","arms","«Молоток» с гантелями","Гантели","zh",1,"w",60,"biceps forearms","","","curl","curl cable-curl",["3×12","3×10–12","4×8–10"],"молотки, молотковые сгибания, хаммер кёрл, сгибания нейтральным хватом"],
  ["barbell-curl","arms","Подъём штанги на бицепс","EZ-гриф","z",2,"w",75,"biceps","forearms delt_f","curl","preacher","curl cable-curl preacher",["3×10–12","3×10","4×8"],"бицепс со штангой, сгибание рук со штангой, подъём изогнутого грифа на бицепс, барбелл кёрл"],
  ["preacher","arms","Сгибание рук на скамье Скотта","Скамья Скотта, EZ-гриф","z",2,"w",75,"biceps","forearms","cable-curl","","concentration cable-curl barbell-curl",["2×12","3×10–12","4×8–10"],"скамья Скотта, бицепс на парте, сгибания Скотта, причер кёрл"],
  ["concentration","arms","Сгибание руки сидя с упором в бедро","Скамья, гантель","zh",1,"w",60,"biceps","forearms","curl","preacher","preacher curl cable-curl",["2×12","3×12","3×10–12"],"концентрированные сгибания, концентрированный подъём на бицепс, сгибание руки сидя, концентрейшн кёрл"],
  ["cable-curl","arms","Сгибание рук на нижнем блоке","Нижний блок","z",1,"w",60,"biceps","forearms","","barbell-curl","curl barbell-curl hammer",["3×12","3×12–15","4×10–12"],"бицепс на блоке, бицепс в кроссовере, сгибание рук в кроссовере, кейбл кёрл"],
  ["pushdown","arms","Разгибание рук на блоке","Верхний блок","z",1,"w",60,"triceps","forearms","","french","rope-pushdown bench-dips kickback-tri",["3×12","3×12–15","4×10–12"],"трицепс на блоке, разгибание на трицепс, жим вниз на блоке, пушдаун"],
  ["rope-pushdown","arms","Разгибание рук с канатом","Верхний блок, канат","z",1,"w",60,"triceps","forearms","pushdown","french","pushdown kickback-tri overhead-ext",["3×12","3×12–15","4×10–12"],"разгибание с канатом, трицепс с канатом, канат на трицепс, роуп пушдаун"],
  ["french","arms","Французский жим лёжа","Скамья, EZ-гриф","z",2,"w",75,"triceps","forearms","pushdown","close-bench","overhead-ext pushdown close-bench",["2×12","3×10–12","4×8–10"],"французский жим, лобный жим, разгибание рук лёжа, скаллкрашер"],
  ["overhead-ext","arms","Разгибание рук с гантелью из-за головы","Скамья, гантель","zh",2,"w",60,"triceps","delt_f","rope-pushdown","french","french pushdown rope-pushdown",["2×12","3×10–12","4×8–10"],"разгибание из-за головы, французский жим сидя, трицепс с гантелью сидя, оверхед экстеншн"],
  ["kickback-tri","arms","Разгибание рук в наклоне","Гантели","zh",1,"w",60,"triceps","delt_r","","overhead-ext","pushdown rope-pushdown bench-dips",["3×12","3×12–15","4×12"],"кикбэк, трицепс в наклоне, отведение рук назад с гантелями, разгибание гантелей назад"],
  ["bench-dips","arms","Обратные отжимания от скамьи","Скамья","zh",2,"r",60,"triceps","delt_f chest","kickback-tri","dips","pushdown pushup-close kickback-tri",["2×8–10","3×12","3×15–20"],"обратные отжимания, отжимания от лавки, отжимания спиной к скамье, бенч дипс"],
  ["dips","arms","Отжимания на брусьях","Брусья","z",3,"r",120,"triceps","chest delt_f","bench-dips","","bench-dips close-bench pushdown",["3×5–8","3×5–8","4×10–12"],"брусья, брусья на трицепс, дипсы, отжимания на параллельных брусьях"],
  ["close-bench","arms","Жим штанги узким хватом","Скамья, штанга","z",3,"w",120,"triceps","chest delt_f","pushup-close","dips","dips french pushup-close",["3×8–10","3×8–10","4×6–8"],"узкий жим, жим узким хватом лёжа, жим на трицепс, клоуз грип бенч"],
  ["wrist-curl","arms","Сгибание кистей с гантелями","Скамья, гантели","zh",1,"w",45,"forearms","","","farmer-walk","farmer-walk hammer",["2×15","3×15","3×15–20"],"сгибание запястий, предплечья с гантелями, подъём кистей, рист кёрл"],
  ["pushup-close","arms","Отжимания узким хватом","Без оборудования","zh",2,"r",60,"triceps","chest delt_f abs","pushup-knee","close-bench","bench-dips pushdown pushup",["3×6–8","3×10–12","4×15"],"узкие отжимания, отжимания на трицепс, алмазные отжимания, отжимания с узкой постановкой рук"],
  ["crunch","abs","Скручивания","Коврик","zh",1,"r",45,"abs","obliques","dead-bug","cable-crunch","reverse-crunch ball-crunch cable-crunch",["2×12","3×15","4×20"],"кранч, скручивания на пресс, пресс лёжа"],
  ["plank","abs","Планка","Коврик","zh",1,"t",60,"abs","obliques delt_f glutes","dead-bug","mountain-climber","dead-bug pallof side-plank",["3×20 сек","3×40 сек","3×60 сек"],"планка на локтях, планка на предплечьях, планк, упор лёжа на предплечьях"],
  ["side-plank","abs","Боковая планка","Коврик","zh",2,"t",45,"obliques abductors","delt_s abs","heel-touch","","pallof heel-touch woodchop",["2×15 сек","3×30 сек","3×45 сек"],"боковая планка на локте, планка на боку, сайд планк"],
  ["leg-raise","abs","Подъём прямых ног в висе","Турник","z",3,"r",75,"abs","obliques forearms","knee-raise","","knee-raise lying-leg-raise reverse-crunch",["3×5","3×8–10","4×12"],"подъём ног на турнике, подъём ног в висе, уголок в висе, хэнгинг лег рейз"],
  ["knee-raise","abs","Подъём коленей в упоре","Упор для пресса","z",2,"r",60,"abs","obliques","reverse-crunch","leg-raise","reverse-crunch leg-raise lying-leg-raise",["3×8","3×12","4×15"],"подъём коленей в тренажёре, пресс на брусьях, капитанский стул, подъём ног в упоре на локтях"],
  ["lying-leg-raise","abs","Подъём ног лёжа","Коврик","zh",2,"r",60,"abs","obliques","reverse-crunch","knee-raise","reverse-crunch flutter knee-raise",["2×8","3×12","4×15"],"подъём ног лёжа на спине, подъём прямых ног, лег рейз"],
  ["reverse-crunch","abs","Обратные скручивания","Коврик","zh",1,"r",45,"abs","obliques","crunch","lying-leg-raise","crunch lying-leg-raise dead-bug",["2×10","3×15","4×20"],"обратные кранчи, подъём таза лёжа, реверс кранч"],
  ["russian-twist","abs","«Русский твист» с мячом","Коврик, медбол","zh",2,"r",45,"obliques","abs","heel-touch","woodchop","woodchop bicycle heel-touch",["2×8","3×12","4×16"],"русские скручивания, повороты корпуса сидя, рашен твист, твист с медболом"],
  ["bicycle","abs","«Велосипед»","Коврик","zh",2,"r",45,"obliques abs","","crunch","","russian-twist crunch heel-touch",["2×8","3×12","4×16"],"велосипед на пресс, скручивания велосипед, байсикл кранч, велосипед лёжа"],
  ["cable-crunch","abs","Скручивания на блоке","Верхний блок, канат","z",2,"w",60,"abs","obliques","crunch","leg-raise","crunch ball-crunch knee-raise",["2×12","3×12–15","4×15"],"молитва, скручивания в кроссовере, скручивания на коленях с канатом, кейбл кранч"],
  ["mountain-climber","abs","«Скалолаз»","Коврик","zh",2,"t",45,"abs","obliques quads delt_f","plank","burpee","plank high-knees bicycle",["3×15 сек","3×30 сек","4×40 сек"],"альпинист, бег в упоре лёжа, маунтин клаймбер, бег в планке"],
  ["dead-bug","abs","«Жук»","Коврик","zh",1,"r",45,"abs","obliques","","plank","bird-dog plank reverse-crunch",["2×6","3×10","3×12"],"мёртвый жук, дэд баг, жучок, упражнение жук на пресс"],
  ["heel-touch","abs","Касания пяток лёжа","Коврик","zh",1,"r",45,"obliques","abs","","bicycle","russian-twist side-plank bicycle",["2×10","3×15","4×20"],"касание пяток, маятник лёжа, хил тач, боковые скручивания лёжа"],
  ["flutter","abs","«Ножницы» лёжа","Коврик","zh",2,"t",45,"abs","quads","dead-bug","lying-leg-raise","lying-leg-raise reverse-crunch",["3×15 сек","3×25 сек","4×40 сек"],"ножницы на пресс, вертикальные ножницы, флаттер кикс, махи ногами лёжа"],
  ["pallof","abs","Жим Паллофа","Кроссовер","z",1,"w",45,"obliques abs","","dead-bug","woodchop","side-plank plank dead-bug",["2×8","3×10","3×12"],"паллоф пресс, жим паллофа стоя, антивращение на блоке, паллоф"],
  ["woodchop","abs","«Дровосек» на блоке","Кроссовер","z",2,"w",60,"obliques","abs delt_f","pallof","","russian-twist pallof side-plank",["2×10","3×12","4×12"],"дровосек, рубка дров на блоке, вудчоп, диагональная тяга сверху вниз"],
  ["ball-crunch","abs","Скручивания на фитболе","Фитбол","zh",1,"r",45,"abs","obliques","crunch","cable-crunch","crunch cable-crunch reverse-crunch",["2×12","3×15","4×20"],"скручивания на мяче, пресс на фитболе, кранч на фитболе"],
  ["treadmill","cardio","Бег на дорожке","Беговая дорожка","z",2,"t",0,"quads calves","hams glutes","incline-walk","","elliptical bike rowing",["10 мин","20 мин","30 мин"],"беговая дорожка, бег, тредмил, пробежка"],
  ["incline-walk","cardio","Ходьба в горку","Беговая дорожка","z",1,"t",0,"glutes calves","hams quads","","treadmill","bike elliptical stairs",["15 мин","25 мин","40 мин"],"ходьба под наклоном, ходьба на дорожке в гору, подъём в горку, инклайн"],
  ["bike","cardio","Велотренажёр","Велотренажёр","z",1,"t",0,"quads","hams calves","","air-bike","elliptical incline-walk rowing",["15 мин","25 мин","40 мин"],"велосипед, велик, сайкл, велоэргометр"],
  ["air-bike","cardio","Велотренажёр с рычагами","Air Bike","z",3,"t",60,"quads","delt_f triceps hams","bike","","rowing bike battle-ropes",["4×20 сек","6×30 сек","8×40 сек"],"эйрбайк, аэробайк, ассолт байк, велосипед с руками"],
  ["elliptical","cardio","Эллипс","Эллиптический тренажёр","z",1,"t",0,"quads glutes","hams calves delt_f","","treadmill","bike incline-walk treadmill",["15 мин","25 мин","40 мин"],"эллиптический тренажёр, эллипсоид, орбитрек, лыжи"],
  ["rowing","cardio","Гребля","Гребной тренажёр","z",2,"t",60,"lats quads","hams glutes biceps mid","elliptical","air-bike","air-bike elliptical bike",["3×3 мин","4×4 мин","5×5 мин"],"гребной тренажёр, гребец, роуинг, гребля на тренажёре"],
  ["stairs","cardio","Лестница","Тренажёр «лестница»","z",2,"t",0,"glutes quads","calves hams","incline-walk","","incline-walk elliptical step-up",["8 мин","15 мин","25 мин"],"степпер, тренажёр лестница, эскалатор, ходьба по ступеням"],
  ["jump-rope","cardio","Скакалка","Скакалка","zh",2,"t",45,"calves","quads forearms","jumping-jack","","jumping-jack high-knees treadmill",["5×30 сек","6×45 сек","8×60 сек"],"прыжки на скакалке, прыжки со скакалкой, джамп роуп, скиппинг"],
  ["jumping-jack","cardio","Прыжки «ноги врозь»","Без оборудования","zh",1,"t",30,"calves delt_s","quads abductors","","jump-rope","high-knees jump-rope",["3×20 сек","3×40 сек","4×60 сек"],"джампинг джек, прыжки звёздочка, прыжки руки вверх ноги врозь, разножка"],
  ["high-knees","cardio","Бег с высоким подниманием колен","Без оборудования","zh",2,"t",30,"quads","abs calves","jumping-jack","burpee","jumping-jack mountain-climber jump-rope",["3×15 сек","4×30 сек","5×40 сек"],"бег на месте, хай низ, высокое бедро, бег с высоким бедром"],
  ["burpee","cardio","Бёрпи","Без оборудования","zh",3,"r",60,"quads chest","abs delt_f glutes calves","mountain-climber","","mountain-climber high-knees ball-slam",["3×6","4×10","5×12"],"берпи, бурпи, упор присев упор лёжа, бёрпи с прыжком"],
  ["farmer-walk","cardio","Прогулка фермера","Гантели или гири","zh",1,"t",60,"forearms traps","abs glutes calves","","","shrug wrist-curl",["3×20 сек","4×30 сек","4×45 сек"],"фермерская прогулка, ходьба с гантелями, фармер вок, проходка фермера"],
  ["battle-ropes","cardio","Канаты","Боевые канаты","z",2,"t",60,"delt_f delt_s","abs forearms lats","","air-bike","ball-slam boxing-bag air-bike",["4×15 сек","5×25 сек","6×40 сек"],"боевые канаты, канат волны, батл роупс, волны канатами"],
  ["boxing-bag","cardio","Удары по мешку","Боксёрский мешок, перчатки","z",2,"t",60,"delt_f","triceps obliques abs calves","","battle-ropes","battle-ropes jump-rope",["3×1 мин","4×2 мин","5×3 мин"],"бокс по груше, работа на мешке, груша, удары по груше"],
  ["ball-slam","cardio","Броски медбола в пол","Медбол","z",2,"r",60,"abs lats","delt_f glutes triceps","","burpee","battle-ropes kb-swing burpee",["3×8","4×10","4×15"],"слэмбол, удары мячом об пол, бол слэм, броски медицинского мяча"],
  ["cat-cow","stretch","«Кошка — корова»","Коврик","zh",1,"r",0,"lower mid","abs","","","child-pose lying-twist",["2×6","2×10","3×10"],"кошка, кошка корова, кэт кау, поза кошки"],
  ["child-pose","stretch","Поза ребёнка","Коврик","zh",1,"t",0,"lower lats","glutes","","","knees-chest cat-cow",["2×20 сек","2×30 сек","3×40 сек"],"поза ребёнка, баласана, чайлд поуз, отдых на коленях"],
  ["cobra","stretch","«Кобра»","Коврик","zh",1,"t",0,"abs","obliques lower","","","cat-cow",["2×15 сек","2×25 сек","3×30 сек"],"поза кобры, прогиб лёжа, бхуджангасана, кобра лёжа"],
  ["seated-ham","stretch","Наклон к ногам сидя","Коврик","zh",1,"t",0,"hams","lower calves","","","ham-bench",["2×20 сек","2×30 сек","3×40 сек"],"складка сидя, наклон вперёд сидя, растяжка задней поверхности бедра сидя, пашчимоттанасана"],
  ["quad-stretch","stretch","Растяжка передней части бедра стоя","Стена","zh",1,"t",0,"quads","","","","hip-flexor",["2×20 сек","2×30 сек","3×30 сек"],"растяжка квадрицепса, растяжка квадрицепса стоя, пятка к ягодице, растяжка передней поверхности бедра"],
  ["hip-flexor","stretch","Растяжка бедра в выпаде на колене","Коврик","zh",1,"t",0,"quads","glutes","","","quad-stretch",["2×20 сек","2×30 сек","3×40 сек"],"растяжка сгибателей бедра, низкий выпад, растяжка подвздошной мышцы, выпад на колене"],
  ["butterfly","stretch","«Бабочка» сидя","Коврик","zh",1,"t",0,"adductors","","","","deep-squat",["2×20 сек","2×30 сек","3×40 сек"],"бабочка растяжка, растяжка паха сидя, растяжка внутренней поверхности бедра"],
  ["figure-4","stretch","Растяжка ягодиц лёжа","Коврик","zh",1,"t",0,"glutes abductors","","","","knees-chest lying-twist",["2×20 сек","2×30 сек","3×40 сек"],"четвёрка лёжа, растяжка грушевидной мышцы, фигура четыре, голубь лёжа"],
  ["door-chest","stretch","Растяжка груди в проёме","Дверной проём или стойки","zh",1,"t",0,"chest","delt_f biceps","","","open-book",["2×20 сек","2×30 сек","3×30 сек"],"растяжка грудных в дверях, растяжка грудных мышц, раскрытие груди у стойки"],
  ["lat-stretch","stretch","Растяжка широчайших у опоры","Стойка или поручень","zh",1,"t",0,"lats","lower hams","","","child-pose",["2×20 сек","2×30 сек","3×30 сек"],"растяжка широчайших, растяжка спины у опоры, вис в наклоне, растяжка лат"],
  ["cross-shoulder","stretch","Растяжка плеча перед грудью","Без оборудования","zh",1,"t",0,"delt_r delt_s","mid","","","triceps-stretch",["2×20 сек","2×30 сек","3×30 сек"],"растяжка задней дельты, растяжка плеча, рука через грудь"],
  ["triceps-stretch","stretch","Растяжка трицепса за головой","Без оборудования","zh",1,"t",0,"triceps","lats","","","cross-shoulder",["2×20 сек","2×30 сек","3×30 сек"],"растяжка трицепса, локоть за голову, растяжка рук"],
  ["neck-tilt","stretch","Наклон головы в сторону","Без оборудования","zh",1,"t",0,"traps","","","","cross-shoulder",["2×15 сек","2×20 сек","2×30 сек"],"растяжка шеи, наклон головы к плечу, растяжка трапеции"],
  ["open-book","stretch","«Открытая книга»","Коврик","zh",1,"r",0,"mid chest","obliques","","","lying-twist cat-cow",["2×6","2×8","3×10"],"открытая книга, раскрытие грудного отдела, опен бук, книжка лёжа"],
  ["calf-wall","stretch","Растяжка голени у стены","Стена","zh",1,"t",0,"calves","","","","ham-bench",["2×20 сек","2×30 сек","3×40 сек"],"растяжка икр, растяжка икроножных, растяжка голени стоя"],
  ["lying-twist","stretch","Скручивание лёжа","Коврик","zh",1,"t",0,"obliques lower","glutes","","","open-book knees-chest",["2×20 сек","2×30 сек","3×40 сек"],"скрутка лёжа, скручивание позвоночника лёжа, твист лёжа, крокодил"],
  ["knees-chest","stretch","Колени к груди","Коврик","zh",1,"t",0,"lower glutes","","","","child-pose",["2×20 сек","2×30 сек","3×40 сек"],"колени к груди лёжа, группировка лёжа, апанасана, растяжка поясницы лёжа"],
  ["deep-squat","stretch","Глубокий присед с удержанием","Без оборудования","zh",2,"t",0,"adductors glutes","calves","butterfly","","butterfly",["2×20 сек","3×30 сек","3×45 сек"],"глубокий присед, азиатский присед, маласана, сед на корточках"],
  ["ham-bench","stretch","Растяжка задней части бедра у скамьи","Скамья","zh",1,"t",0,"hams","calves lower","","","seated-ham",["2×20 сек","2×30 сек","3×40 сек"],"растяжка бицепса бедра, растяжка задней поверхности бедра стоя, нога на скамью"],
  ["arm-circles","stretch","Круги руками","Без оборудования","zh",1,"r",0,"delt_f delt_s delt_r","mid","","","cross-shoulder",["2×8","2×10","2×15"],"вращения руками, мельница, круговые движения руками, разминка плеч"],
  ["leg-swings","stretch","Махи ногой вперёд и назад","Опора","zh",1,"r",0,"hams quads","glutes","","","hip-circles",["2×10","2×12","2×15"],"махи ногами, маятник ногой, лег свингс, разминка тазобедренных"],
  ["hip-circles","stretch","Круги тазом","Без оборудования","zh",1,"r",0,"abductors lower","obliques","","","leg-swings",["2×8","2×10","2×12"],"вращение тазом, круговые движения тазом, круги бёдрами, разминка таза"],
];
const sp = s => (s ? s.split(' ') : []);
export const EXERCISES = ROWS.map(([id, g, name, gear, place, level, kind, rest, p, s, easy, hard, swap, dose, also]) =>
  ({ id, g, name, gear, place, level, kind, rest, primary: sp(p), secondary: sp(s), easy, hard, swap: sp(swap), dose, also }));

const byId = new Map(EXERCISES.map(e => [e.id, e]));
/** Упражнение каталога или своё, которое добавил человек */
export const exercise = id => byId.get(id) || trainState().own?.[id];
export const group = id => GROUPS.find(g => g.id === id);
export const exercisesOf = gid => EXERCISES.filter(e => e.g === gid);
const FREE = { id: 'free', name: 'Без программы', weeks: 1, perWeek: 1, days: [{ name: 'Без программы', items: [] }] };
export const program = id => (id === 'free' ? FREE : null) || PROGRAMS.find(p => p.id === id) || (trainState().mine || []).find(p => p.id === id);
export const programsFor = sd => PROGRAMS.filter(p => !p.side || p.side === sd).sort((a, b) => (b.side === sd) - (a.side === sd));
export const totalOf = p => p.weeks * p.perWeek;
/** Анимация: на женской стороне — женская фигура в закрытой одежде, на мужской — мужская */
/* второй ракурс (<id>-2.mp4): включить, когда в img/ex лежат все ролики -2, и поднять SAVE_MB в train.js до 12 */
export const VIEW2 = false;
export const media = (id, sd = 'men') => { const b = `img/ex/${sd === 'women' ? 'f' : 'm'}/${id}`; return { v: `${b}.mp4`, v2: VIEW2 ? `${b}-2.mp4` : '', p: `${b}.webp` }; };

/** План подхода: «3×8–12», «3×30 сек», «7 мин» → { sets, lo, hi, unit: 'rep' | 'sec' } (минуты — в секундах) */
export function plan(str) {
  const m = /^(?:(\d+)\s*[×x]\s*)?(\d+)(?:\s*[–-]\s*(\d+))?\s*(сек|мин)?/.exec(str || '');
  if (!m) return { sets: 1, lo: 10, hi: 10, unit: 'rep' };
  const k = m[4] === 'мин' ? 60 : 1, a = +m[2] * k, b = m[3] ? +m[3] * k : a;
  return { sets: m[1] ? +m[1] : 1, lo: a, hi: b, unit: m[4] ? 'sec' : 'rep' };
}

/* ───── журнал на телефоне: ключ atletica3.train ─────
   progs: {id: {done, last}}, log: [{t, pid, day, name, mins, sets, vol, ex: [[id, [[кг, повторы], …]], …]}], live — незаконченная тренировка,
   mine — свои программы и программы от тренера, shown — что показал тренер */
const KEY = 'atletica3.train';
/** Повторы считаются на одну сторону; вес гантелей и парных блоков — на одну руку */
const ONE = new Set('db-row concentration bird-dog dead-bug lunge lunge-back side-lunge step-up bulgarian bridge-single kickback donkey-kick fire-hydrant clamshell side-leg-raise band-walk cable-lateral ext-rotation russian-twist bicycle heel-touch pallof woodchop side-plank'.split(' '));
export const oneSide = e => ONE.has(e.id);
export const pairOf = e => (/гантели/i.test(e.gear || '') ? 'Одна гантель, кг' : ['crossover', 'cable-fly-low'].includes(e.id) ? 'Один блок, кг' : '');
/** Сколько поднято за подходы упражнения: обе руки и обе стороны */
export const volume = (e, sets) => (e?.kind === 'w' ? sets.reduce((a, v) => a + v[0] * v[1], 0) * (pairOf(e) ? 2 : 1) * (oneSide(e) ? 2 : 1) : 0);
/** Начатая тренировка, в которой уже что-то сделано */
export const liveOn = s => (Array.isArray(s.live?.items) && (s.live.work || s.live.items.some(x => x.sets.length)) ? s.live : null);
/** Пройдено в текущем круге программы */
export const passed = p => { const d = trainState().progs[p.id]?.done || 0, t = totalOf(p); return d && d % t === 0 ? t : d % t; };
const EMPTY = () => ({ progs: {}, log: [], live: null, mine: [], shown: {} });
let cache = null, cacheRaw = null;
export const trainState = () => {
  try { const raw = localStorage.getItem(KEY); if (raw !== cacheRaw || !cache) { cacheRaw = raw; cache = { ...EMPTY(), ...(JSON.parse(raw || 'null') || {}) }; } return cache; } catch { return cache || (cache = EMPTY()); }
};
export const trainSave = s => { cache = s; try { cacheRaw = JSON.stringify(s); localStorage.setItem(KEY, cacheRaw); } catch { } };

/** Все прошлые выполнения упражнения, свежие первыми: [{t, sets: [[кг, повторы]]}] */
export const historyOf = id => trainState().log.flatMap(l => (l.ex || []).filter(([x]) => x === id).map(([, sets]) => ({ t: l.t, sets })));
/** Лучший подход: больше вес, при равном — больше повторов */
export const bestOf = hist => hist.flatMap(h => h.sets.map(s => ({ kg: s[0], n: s[1], t: h.t }))).reduce((a, s) => (!a || s.kg > a.kg || (s.kg === a.kg && s.n > a.n) ? s : a), null);
/** Шаг прибавки: гантели мельче, ноги и тяжёлые тяги крупнее */
export const stepOf = e => (/гантел/i.test(e.gear) ? 2 : ['leg-press', 'hack', 'hip-thrust', 'deadlift'].includes(e.id) ? 5 : 2.5);
export const kgText = v => String(Math.round(v * 100) / 100).replace('.', ',');
/** Что делать сегодня. Простое правило: закрыли все подходы по верхней границе — прибавьте; дважды не дотянули до нижней — сбросьте 10 %; иначе вес тот же. */
export function nextTarget(e, planStr) {
  const p = plan(planStr), hist = historyOf(e.id), last = hist[0], st = stepOf(e);
  if (!last) return { kg: null, n: p.lo, first: true, say: e.kind === 'w' ? 'Возьмите вес, с которым останутся 2⁠–⁠3 повтора в запасе' : '' };
  const full = last.sets.length >= p.sets, reps = last.sets.map(s => s[1]), kg = Math.max(...last.sets.map(s => s[0]));
  if (e.kind === 'w' && kg > 0) {
    if (full && reps.every(n => n >= p.hi)) return { kg: kg + st, n: p.lo, up: true, say: `Все подходы закрыты. Сегодня ${kgText(kg + st)} кг` };
    const low = h => h && h.sets.filter(s => s[1] < p.lo).length > h.sets.length / 2;
    if (low(last) && low(hist[1])) { const d = Math.max(st, Math.floor(kg * .9 / st) * st); return { kg: d, n: p.hi, down: true, say: `Два раза не дотянули. Сбросьте до ${kgText(d)} кг и доберите повторы` }; }
    return { kg, n: Math.min(p.hi, Math.max(p.lo, Math.min(...reps) + 1)), say: `Тот же вес, прибавьте повтор` };
  }
  const min = Math.min(...reps), plus = p.unit === 'sec' ? 5 : 1;
  return { kg: 0, n: p.unit === 'sec' && p.hi >= 180 ? p.hi : Math.max(p.lo, min + (full ? plus : 0)), say: full && p.hi < 180 ? (p.unit === 'sec' ? 'Прибавьте 5 секунд' : 'Прибавьте по повтору') : '' };
}

/* ───── программа строкой: тренер собирает план у себя и передаёт клиенту кодом или ссылкой, сервер не нужен ───── */
const b64 = { on: s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), off: s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))) };
const cut = (s, n) => String(s ?? '').replace(/[~|;<>]/g, ' ').trim().slice(0, n);
export const packProgram = p => b64.on(['1', cut(p.name, 40), cut(p.by, 40), p.weeks, p.perWeek].join('~') + '|' + p.days.map(d => [cut(d.name, 30), ...d.items.map(([id, pl]) => `${id} ${pl}`)].join(';')).join('|'));
export function unpackProgram(code) {
  try {
    const [h, ...days] = b64.off(String(code).trim().replace(/^.*tp:/, '').replace(/[^\w-]/g, '')).split('|'), [v, name, by, weeks, per] = h.split('~');
    if (v !== '1') return null;
    const ds = days.slice(0, 7).map(d => { const [n, ...it] = d.split(';'); const items = it.map(x => { const i = x.indexOf(' '); return [x.slice(0, i), cut(x.slice(i + 1), 14)]; }).filter(([id, pl]) => byId.has(id) && /^\d/.test(pl)).slice(0, 14); return { name: cut(n, 30) || 'Тренировка', focus: '', items }; }).filter(d => d.items.length);
    if (!ds.length) return null;
    const num = (x, a, b, d) => Math.min(b, Math.max(a, parseInt(x, 10) || d));
    return { name: cut(name, 40) || 'Программа тренера', by: cut(by, 40), weeks: num(weeks, 1, 26, 4), perWeek: num(per, 1, 7, ds.length), days: ds };
  } catch { return null; }
}
/** Приблизительная длительность дня, минут */
export const minsOf = day => Math.max(5, Math.round(day.items.reduce((a, [id, pl]) => { const e = exercise(id), p = plan(pl); return a + p.sets * ((p.unit === 'sec' ? p.hi : p.hi * 3.5) + (e?.rest ?? 60)); }, 0) / 60));

/** Блок-вход для вкладки «Форма» и главной: одна строка о том, что внутри или что продолжить */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function trainEntry(sd = 'men') {
  const s = trainState(), live = liveOn(s);
  const pid = Object.keys(s.progs).sort((a, b) => (s.progs[b].last || '').localeCompare(s.progs[a].last || ''))[0], p = pid && program(pid);
  const sub = live ? `Продолжить: ${live.name}` : p && passed(p) < totalOf(p) ? `${p.name}: ${passed(p)} из ${totalOf(p)} тренировок` : `${EXERCISES.length} ${EXERCISES.length % 10 === 1 ? 'упражнение' : EXERCISES.length % 10 < 5 && EXERCISES.length % 10 ? 'упражнения' : 'упражнений'} с живым показом и ${programsFor(sd).length} программ`;
  return `<section class="sec"><button class="tr-entry tap" data-act="train"><span class="tr-entry-fig"><img src="${media(sd === 'women' ? 'goblet' : 'db-press', sd).p}" alt="" loading="lazy" decoding="async" draggable="false"></span><span class="tr-entry-t"><b>Тренировки</b><span>${esc(sub)}</span></span><svg class="row-ch" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></section>`;
}
