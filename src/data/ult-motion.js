// Живая поза заставки ульты (render/ult-motion.js): опорные точки, лицо и сила движения по героям.
// Точки — px исходника позы (560×840), у всех стадий наряда поза одна. Карта весов — assets/art/ult/<file>_rig.png
// (три RGB-карты 112×168 рядом, см. render/ult-motion.js), ключ текстуры ult_<hero>_rig.
//   neck       ось поворота головы       chest  центр груди       shoulder  откуда тянется рука
//   waist      ось покачивания бёдер     face   точка, которую камера держит при наезде
//   eye        видимый глаз на позе: x0, y0 (верхние ресницы), x1, y1 (нижнее веко)
//   glow       свечение у ладони: x, y, радиус, яркость
//   wind       куда дует ветер по волосам, clothWind — куда задирает ткань (единичные векторы)
//   eyes       крупный план (1200×400): left, right — как eye; cheeks — румянец: x, y левой и правой щеки,
//              радиусы x, y; winkEye — каким глазом (по экрану) подмигивает
//   motion     wind px размаха волос, windFreq рад/с, cloth px размаха ткани, tear px хлопанья рваных краёв
//              (×1 на стадии 1, ×1.8 на стадии 2), tilt рад наклона головы, headSwing рад докачки после въезда,
//              breathPeriod с, breathLift px, breathSwell доля, bounce px подпрыгивания груди, hips рад
//              покачивания бёдер, reach доля вытягивания руки, float px качания книги
//   expression lid — полуприкрытые глаза (0..1), blush — румянец (0..1), wink — когда подмигнуть на реплике (с),
//              winkHold — сколько держать, blink — обычное моргание (с)
// Героиня без записи здесь — заставка со статичной позой, как раньше.
export const ULT_MOTION = {
  mage: {
    size: [560, 840],
    neck: [300, 280],
    chest: [270, 390],
    shoulder: [390, 300],
    waist: [290, 470],
    face: [305, 190],
    eye: [303, 169, 339, 185],
    glow: [452, 410, 46, 0.9],
    wind: [-0.94, 0.34],
    clothWind: [-0.5, -0.87],
    eyes: { left: [365, 180, 535, 238], right: [688, 188, 848, 243], cheeks: [440, 285, 770, 290, 95, 26],
      winkEye: 'right' },
    motion: {
      wind: 10, windFreq: 8, cloth: 12, tear: 4, tilt: 0.04, headSwing: 0.07,
      breathPeriod: 2.0, breathLift: 4, breathSwell: 0.03, bounce: 9, hips: 0.022, reach: 0.05, float: 5,
    },
    expression: { lid: 0.35, blush: 0.8, wink: 1.45, winkHold: 0.35, blink: 2.05 },
  },
};
