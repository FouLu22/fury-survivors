// Живая поза заставки ульты (render/ult-motion.js): опорные точки и сила движения по героям.
// Точки — px исходника позы (560×840), у всех стадий наряда поза одна. Карта весов — assets/art/ult/<file>_rig.png
// (две RGB-карты 112×168 рядом, см. render/ult-motion.js), ключ текстуры ult_<hero>_rig.
//   neck       ось поворота головы          chest   центр дыхания          shoulder  откуда тянется рука
//   eye        видимый глаз на позе: x0, y0 (верхние ресницы), x1, y1 (нижнее веко)
//   glow       свечение у ладони: x, y, радиус, яркость      wind  куда дует ветер (единичный вектор)
//   eyes       крупный план (1200×400): left, right — как eye
//   motion     wind px размаха волос, windFreq рад/с, tilt рад наклона головы к камере, headSwing рад докачки
//              после въезда, breathPeriod с, breathLift px, breathSwell доля, reach доля вытягивания руки,
//              float px качания книги, jiggle — сила физики груди (одна ручка: 0 нет, 0.6 мало, 1 средне,
//              1.6 много; пружины — render/ult-motion.js SPRING)
//   blink      когда моргнуть, с от начала полной заставки
// Героиня без записи здесь — заставка со статичной позой, как раньше.
export const ULT_MOTION = {
  mage: {
    size: [560, 840],
    neck: [300, 280],
    chest: [270, 390],
    shoulder: [390, 300],
    eye: [303, 169, 339, 185],
    glow: [452, 410, 46, 0.9],
    wind: [-0.94, 0.34],
    eyes: { left: [365, 180, 535, 238], right: [688, 188, 848, 243] },
    motion: {
      wind: 6, windFreq: 7, tilt: 0.035, headSwing: 0.06,
      breathPeriod: 2.2, breathLift: 4, breathSwell: 0.025, jiggle: 1, reach: 0.05, float: 5,
    },
    blink: 1.25,
  },
};
