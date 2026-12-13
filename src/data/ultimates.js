// Ультимейты героинь: шкала копится от убийств и полученного урона, полная — одна клавиша (Space, на геймпаде Y,
// на таче кнопка у шкалы) запускает удар по всему экрану. Перед ударом — заставка (scenes/Ult.js), игра стоит.
// Числа и формулы — здесь, поведение — src/core/ultimate.js, заставка — src/scenes/Ult.js.
//
// Шкала (ULT):
//   need          очков до полной шкалы
//   perKill       за убийство своим ударом обычного врага; perElite, perBoss — элиты и босса
//   perHpPct      за каждый 1% максимума HP, снятый врагами (после сопротивления): чем хуже, тем ближе ульта
//   rate, burst   потолок набора: не больше rate очков в секунду в среднем, запас до burst. Поздно убийств
//                 в 8 раз больше, чем в начале (бот: ~200 в 1-ю минуту, ~1500 в 14-ю); без потолка ульта шла бы
//                 раз в 10 с, с ним не чаще раза в need / rate = 80 с
//   guardTail     неуязвимость после конца ульты, с (во время ульты героиня неуязвима всегда)
// Урон удара: base × стат владельца (attack или magic по dmgType) × (1 + perLevel × (уровень − 1)) × mul ульты.
// Уровень растёт вместе с HP врагов (forest.scaling), поэтому ульта сносит обычных врагов и в 1-ю, и в 15-ю
// минуту, но элиту (×8 HP) лишь ранит. bossMul — доля урона по боссам: ульта — кнопка паники в толпе,
// а не убийца боссов.
// Баланс (бот по кругу, 15 минут, 3 сида на героиню, tools/simulation не нужен): 10–11 ульт за забег, медиана
// ~11% урона забега, разброс 6–33% от сборки; одна эволюция у бота даёт 10–12%. base 30 и perLevel 0.09 вместо
// 22 и 0.12: первая ульта (~80 с, уровень 4) добивает кошек, Нур и Кайя без этого их только ранили.
export const ULT = {
  need: 100,
  perKill: 0.25,
  perElite: 4,
  perBoss: 15,
  perHpPct: 0.6,
  rate: 1.25,
  burst: 20,
  guardTail: 0.5,
  base: 30,
  perLevel: 0.09,
  bossMul: 0.5,
  // половина ширины и высоты области удара вокруг центра экрана (мир 640×360 плюс запас на край)
  reach: { x: 340, y: 200 },
};

// Заставка (scenes/Ult.js): длительность полной и короткой, с. Настройка ultCutscene: full — полная при
// первой ульте забега, дальше короткая; short — всегда короткая; off — только вспышка в мире.
export const ULT_CUTSCENE = { full: 2.4, short: 0.9 };

// По героям (id из data/heroes.js). Поля:
//   id        id урона в статистике (DPS-метр, итоги, кодекс, телеметрия), строки weapon.<id>.name в i18n
//   icon      иконка в DPS-метре и итогах (иконка эволюции её оружия)
//   dmgType   'attack' | 'magic'
//   kind      поведение (core/ultimate.js):
//     storm — hits ударов по всем врагам на экране, равномерно за duration (Веспер: ливень хексов с неба)
//     lance — hits залпов копий через экран, каждый бьёт всех и пригвождает на pin с (Кайя)
//     slam  — один удар по всем через delay с, отбрасывание knockback от героини, ожог status (Одесса)
//     whirl — hits ударов вихря кинжалов вокруг героини за duration, радиус растёт от r0 до края экрана
//             за grow с; героиня быстрее на speedMul, пока вихрь крутится (Нур)
//   duration  сколько длится удар, с; mul — доля урона на удар (сумма за ульту = hits × mul)
//   color, light  цвета эффекта и заставки (основной и светлый)
//   art       ключи текстур заставки (manifest.js): поза по стадиям наряда (0 целый, 1 лёгкий, 2 тяжёлый), глаза
export const ULTIMATES = {
  mage: {
    id: 'ult_mage', icon: 'icon_witching_hour', dmgType: 'magic', kind: 'storm',
    duration: 2.0, hits: 5, mul: 0.24, knockback: 20,
    color: 0x9b5cff, light: 0xe6d6ff, dark: 0x1a0f2e,
    art: { pose: ['ult_mage_s0', 'ult_mage_s1', 'ult_mage_s2'], eyes: 'ult_mage_eyes' },
  },
  heroine: {
    id: 'ult_heroine', icon: 'icon_dragon_lance', dmgType: 'attack', kind: 'lance',
    duration: 1.5, hits: 3, mul: 0.33, pin: 2.5, knockback: 10,
    color: 0x7fd8ff, light: 0xe8f8ff, dark: 0x0c1a2e,
    art: { pose: ['ult_heroine_s0', 'ult_heroine_s1', 'ult_heroine_s2'], eyes: 'ult_heroine_eyes' },
  },
  knight: {
    id: 'ult_knight', icon: 'icon_crimson_arc', dmgType: 'attack', kind: 'slam',
    duration: 1.0, delay: 0.25, hits: 1, mul: 1.0, knockback: 420,
    status: { type: 'burning', chance: 1, share: 0.5 },
    color: 0xff7a2e, light: 0xffe0b0, dark: 0x2a0d08,
    art: { pose: ['ult_knight_s0', 'ult_knight_s1', 'ult_knight_s2'], eyes: 'ult_knight_eyes' },
  },
  dancer: {
    id: 'ult_dancer', icon: 'icon_thousand_edge', dmgType: 'attack', kind: 'whirl',
    duration: 2.5, hits: 10, mul: 0.12, r0: 60, grow: 0.8, speedMul: 1.3, knockback: 40,
    color: 0xffc93c, light: 0xfff2c0, dark: 0x062a2e,
    art: { pose: ['ult_dancer_s0', 'ult_dancer_s1', 'ult_dancer_s2'], eyes: 'ult_dancer_eyes' },
  },
};

// Ульта героя или null (герой без ульты).
export function ultFor(hero) {
  return Object.prototype.hasOwnProperty.call(ULTIMATES, hero) ? ULTIMATES[hero] : null;
}

// Ульта по id урона (ult_mage) или null: подписи и иконки в DPS-метре и итогах.
export function ultById(id) {
  for (const k in ULTIMATES) if (ULTIMATES[k].id === id) return ULTIMATES[k];
  return null;
}
