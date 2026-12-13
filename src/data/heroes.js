// Герои: единственное место, где они перечислены. Меню, выбор героя (соло и лобби коопа), сим и тесты
// читают этот список, новый герой — новая запись здесь + спрайты в manifest + строка hero.<id>.name в i18n
// (по шагам: docs/CONTENT.md, «Герой»). Порядок записей = порядок карточек выбора.
// Формат записи:
// id: {
//   sprite: 'heroine',           // ключ из assets/sprites/manifest.js: лента ходьбы (кадр 0 — стойка)
//   portrait: 'heroine_portrait',
//   menu: { art: 'heroine_menu', side: 'right' },  // необязательно: картинка у кнопок главного меню
//   art: { full: 'mage_full', bust: 'mage_bust' }, // необязательно: плавный аниме-арт (ui/hero-art.js):
//                                // full — во весь рост на выборе героя, bust — по пояс на уровне и в итогах
//                                // side 'right' | 'left' (слева рисуется отражённой); несколько на одной
//                                // стороне встают дальше от кнопок по порядку записей
//   damage: ['heroine_d1', 'heroine_d2', 'heroine_d3'], // необязательно: ленты ходьбы порванного наряда
//                                // (лёгкий ≤66% HP, тяжёлый ≤33%, лохмотья при 0 HP); настройка clothingDamage
//   cloth: [0xffffff, ...],      // цвета клочков ткани при смене стадии (render/fx.js clothBurst)
//   startWeapon: 'blade_arc',    // id из weapons.js
//   stats: { maxHp, attack, magic, speed, crit, critDmg, area, duration, pickup, haste, luck, resistance, regen,
//            xpGain, dodge, thorns },
//     все статы из src/data/stats.js. maxHp — единицы HP; attack/magic — множители урона оружия своего типа;
//     area/duration/haste/luck/pickup/xpGain — множители (1 = 100%); crit, dodge — доли (0.05 = 5%);
//     critDmg — прибавка к COMBAT.critMul; speed — px/с; resistance — доля снижения удара (0.1 = −10%); regen — HP/с;
//     thorns — доля максимума HP врагов, которую снимают шипы
// }
export const HEROES = {
  // Кайя, ледяная копейщица: стартует с копьём (Spear). Чуть меньше HP, чем у прежней мечницы, зато шире area
  // и сильнее удар; магия слабее.
  heroine: {
    sprite: 'heroine',
    portrait: 'heroine_portrait',
    menu: { art: 'heroine_menu', side: 'right' },
    art: { full: 'heroine_full', bust: 'heroine_bust' },
    damage: ['heroine_d1', 'heroine_d2', 'heroine_d3'],
    cloth: [0xf4f7fb, 0xc9d0e6, 0x7fb6e0, 0x949298],
    startWeapon: 'spear',
    stats: {
      maxHp: 110, attack: 1.1, magic: 0.85, speed: 100, crit: 0.05, critDmg: 0, area: 1.1, duration: 1,
      pickup: 1, haste: 1, luck: 1, resistance: 0.08, regen: 0.25, xpGain: 1, dodge: 0, thorns: 0,
    },
  },
  // Веспер (ведьма, бывшая Магесса): стартует с Hex Volley — гримуар у плеча стреляет самонаводящимися снарядами. Хрупче, зато сильнее магия и чаще критует.
  mage: {
    sprite: 'mage',
    portrait: 'mage_portrait',
    menu: { art: 'mage_menu', side: 'left' },
    art: { full: 'mage_full', bust: 'mage_bust' },
    damage: ['mage_d1', 'mage_d2', 'mage_d3'],
    cloth: [0x1e1528, 0x3b2a4f, 0x5a3a78, 0x2a2233],
    startWeapon: 'hex_volley',
    stats: {
      maxHp: 80, attack: 0.85, magic: 1.4, speed: 100, crit: 0.15, critDmg: 0, area: 1, duration: 1,
      pickup: 1, haste: 1, luck: 1, resistance: 0, regen: 0.25, xpGain: 1, dodge: 0, thorns: 0,
    },
  },
};

// Средний герой: черты в кодексе («+MAGIC», «-HP») — разница статов героя с этими числами
// (core/heroes.js heroTraits). Сами статы игроку не показываются.
export const HERO_BASE = {
  maxHp: 90, attack: 1, magic: 1, speed: 100, crit: 0.05, critDmg: 0, area: 1, duration: 1,
  pickup: 1, haste: 1, luck: 1, resistance: 0, regen: 0.25, xpGain: 1, dodge: 0, thorns: 0,
};

// Герой по умолчанию: первый запуск, неизвестный id (старые сохранения, сообщение из сети).
export const DEFAULT_HERO = 'heroine';
