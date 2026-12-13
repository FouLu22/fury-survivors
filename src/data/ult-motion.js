// Живая поза заставки ульты (render/ult-motion.js): опорные точки и сила движения по героям.
// Точки — px исходника позы (560×840), у всех стадий наряда поза одна. Карта весов — assets/art/ult/<file>_rig.png
// (две RGB-карты 112×168 рядом, см. render/ult-motion.js), ключ текстуры ult_<hero>_rig.
//   fade       доля растворения левого края и низа позы (иначе 0.18, как у статичной)
//   poseX      центр позы на экране по x (px мира), если поза не влезает в общий (Ult.js POSE.x)
//   neck       ось поворота головы          chest   центр дыхания          shoulder  откуда тянется рука
//   eye        глаз на позе: x0, y0 (верхние ресницы), x1, y1 (нижнее веко); eye2 — второй, если виден
//   glow       свечение у ладони: x, y, радиус, яркость      wind  куда дует ветер (единичный вектор)
//   eyes       крупный план (1200×400): left, right — как eye
//   motion     wind px размаха волос, windFreq рад/с, tilt рад наклона головы к камере, headSwing рад докачки
//              после въезда, breathPeriod с, breathLift px, breathSwell доля, reach доля вытягивания руки,
//              float px качания книги
//   blink      когда моргнуть, с от начала полной заставки
// Героиня без записи здесь — заставка со статичной позой, как раньше. Позы и стадии наряда — PixAI
// (через плечо, оружие над головой), карты весов — art/ult-rig/make_rig.py в файлах проекта.
export const ULT_MOTION = {
  // поза «через плечо, гримуар над головой» (assets/art/ult/vesper_s*.webp, PixAI)
  mage: {
    size: [560, 840],
    poseX: 470,
    fade: 0.05,
    neck: [320, 255],
    chest: [400, 345],
    shoulder: [500, 445],
    eye: [314, 165, 342, 184],
    eye2: [360, 197, 378, 213],
    glow: [510, 285, 36, 0.9],
    wind: [-0.94, 0.34],
    eyes: { left: [365, 180, 535, 238], right: [688, 188, 848, 243] },
    motion: {
      wind: 6, windFreq: 7, tilt: 0.035, headSwing: 0.06,
      breathPeriod: 2.2, breathLift: 4, breathSwell: 0.025, reach: 0.05, float: 6,
    },
    blink: 1.25,
  },
  // Кайя: через плечо, копьё над головой, лёд у ладони
  heroine: {
    size: [560, 840], poseX: 470, fade: 0.1,
    neck: [300, 245], chest: [390, 375], shoulder: [400, 260],
    eye: [262, 182, 292, 200], eye2: [308, 176, 334, 194],
    glow: [490, 480, 40, 0.8],
    wind: [-0.95, 0.2],
    eyes: { left: [345, 205, 500, 278], right: [680, 195, 860, 272] },
    motion: {
      wind: 6, windFreq: 7, tilt: 0.035, headSwing: 0.06,
      breathPeriod: 2.2, breathLift: 4, breathSwell: 0.025, reach: 0.04, float: 5,
    },
    blink: 1.25,
  },
  // Одесса: через плечо, двуручник над головой, искры с клинка
  knight: {
    size: [560, 840], poseX: 470, fade: 0.08,
    neck: [320, 275], chest: [400, 385], shoulder: [430, 300],
    eye: [290, 202, 318, 220], eye2: [326, 186, 348, 202],
    glow: [180, 135, 46, 0.8],
    wind: [-0.95, 0.25],
    eyes: { left: [290, 178, 525, 268], right: [745, 180, 945, 275] },
    motion: {
      wind: 6, windFreq: 7, tilt: 0.03, headSwing: 0.05,
      breathPeriod: 2.2, breathLift: 4, breathSwell: 0.025, reach: 0.03, float: 3,
    },
    blink: 1.25,
  },
  // Нур: через плечо в танце, веер кинжалов над головой, шарфы и монеты
  dancer: {
    size: [560, 840], poseX: 470, fade: 0.1,
    neck: [300, 265], chest: [430, 400], shoulder: [330, 250],
    eye: [282, 186, 312, 204], eye2: [322, 176, 346, 192],
    glow: [250, 60, 40, 0.7],
    wind: [-0.8, 0.5],
    eyes: { left: [300, 200, 495, 268], right: [680, 120, 905, 205] },
    motion: {
      wind: 6, windFreq: 7, tilt: 0.035, headSwing: 0.06,
      breathPeriod: 2.2, breathLift: 4, breathSwell: 0.025, reach: 0.04, float: 3,
    },
    blink: 1.25,
  },
};
