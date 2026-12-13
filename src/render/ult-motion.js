// Живая поза заставки ульты (scenes/Ult.js): один WebGL-шейдер гнёт картинку PixAI по карте весов, как Live2D
// гнёт слои. Карта (assets/art/ult/<file>_rig.png, data/ult-motion.js) — три RGB-картинки рядом, 1/5 размера позы:
//   1  R качание (волосы, поля шляпы)  G грудь (дыхание, подпрыгивание)  B голова (лицо, шляпа, корни волос)
//   2  R рука (тянется от плеча)  G парящий предмет (книга)  B глубина (0 дальний план .. 1 ближний)
//   3  R бёдра (покачивание у талии)  G ткань (плащ, юбка, фалды: вверх по ветру, рваные края хлопают)  B румянец
// Поза у всех стадий наряда одна, поэтому одна карта на героиню подходит ко всем трём картинкам.
// Шейдер ищет для пикселя, откуда брать цвет (обратное смещение): голова поворачивается у шеи с запаздыванием,
// грудь поднимается на вдохе, волосы и ткань идут волной от корней по ветру, рука тянется вперёд, книга парит,
// слои по глубине расходятся при движении камеры (параллакс). Моргание — сжатие глаза к нижнему веку с полоской
// ресниц, свечение — мягкое пятно цвета ульты у ладони, растёт к удару.
// Без WebGL (canvas-рендер) сцена показывает картинку как раньше: только въезд и наезд камеры.

const FRAG = `
precision mediump float;
uniform sampler2D uPose;
uniform sampler2D uRig;
uniform vec2 uSize;        // размер позы в px исходника (560×840): все точки ниже в этих px
uniform float uTime;
uniform float uAlpha;
uniform float uWind;       // размах качания, px
uniform float uWindFreq;
uniform vec2 uWindDir;     // куда дует ветер (единичный)
uniform vec2 uHeadPivot;
uniform vec3 uHead;        // угол, рад; сдвиг x, y px
uniform vec2 uChest;
uniform vec2 uBreath;      // подъём px, раздув (доля)
uniform vec2 uShoulder;
uniform float uArm;        // вытягивание руки (доля)
uniform float uFloat;      // книга: смещение по y, px
uniform vec2 uCam;         // параллакс: сдвиг переднего плана относительно дальнего, px
uniform vec4 uEye;         // глаз: x0, y0 (верх ресниц), x1, y1 (нижнее веко), px
uniform float uBlink;      // 0 открыт .. 1 закрыт
uniform vec3 uGlow;        // x, y px, сила
uniform float uGlowR;
uniform vec3 uGlowColor;
uniform vec2 uHipPivot;
uniform float uHips;       // угол покачивания бёдер, рад
uniform vec2 uClothDir;    // куда задирает ткань ветром
uniform float uCloth;      // размах ткани, px
uniform float uTear;       // рваные края (стадия наряда): добавка частого хлопанья, px
uniform float uJiggle;     // подпрыгивание груди, px (+ вниз)
uniform float uSwell;      // натяжение ткани на стадиях наряда (доля)
uniform float uBlush;      // румянец 0..1
varying vec2 outTexCoord;

vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

void main() {
  vec2 uv = vec2(outTexCoord.x, 1.0 - outTexCoord.y);
  vec2 p = uv * uSize;
  vec3 ma = texture2D(uRig, vec2(uv.x / 3.0, uv.y)).rgb;
  vec3 mb = texture2D(uRig, vec2((1.0 + uv.x) / 3.0, uv.y)).rgb;
  vec3 mc = texture2D(uRig, vec2((2.0 + uv.x) / 3.0, uv.y)).rgb;
  vec2 q = p;
  // бёдра: поворот низа вокруг талии
  vec2 bq = rot(p - uHipPivot, -uHips) + uHipPivot;
  q += (bq - p) * mc.r;
  // грудь: подпрыгивание с лёгким растяжением по вертикали
  q.y -= ma.g * (uJiggle + (p.y - uChest.y) * uJiggle * 0.012);
  q -= ma.g * (p - uChest) * uSwell;
  // голова: поворот вокруг шеи
  vec2 hq = rot(p - uHeadPivot - uHead.yz, -uHead.x) + uHeadPivot;
  q += (hq - p) * ma.b;
  // дыхание: грудь растёт от центра и поднимается
  q -= ma.g * (vec2((p.x - uChest.x) * uBreath.y * 0.5, (p.y - uChest.y) * uBreath.y) - vec2(0.0, uBreath.x));
  // рука: растёт от плеча (тянется к камере)
  q -= mb.r * (p - uShoulder) * uArm;
  // книга
  q.y -= mb.g * uFloat;
  // ветер: волна бежит от головы к кончикам, поперёк ветра сильнее, чем вдоль
  float d = length(p - uHeadPivot);
  float ph = uTime * uWindFreq - d * 0.035;
  vec2 across = vec2(-uWindDir.y, uWindDir.x);
  vec2 sw = across * sin(ph) + uWindDir * (0.5 + 0.5 * sin(ph * 0.7 + 1.3)) * 0.6
      + across * 0.35 * sin(ph * 2.3 + d * 0.05);
  q -= ma.r * sw * uWind;
  // ткань: задирает по ветру волной, рваные края хлопают часто
  float pc = uTime * uWindFreq * 1.3 - d * 0.03;
  vec2 cdir = vec2(-uClothDir.y, uClothDir.x);
  vec2 cw = uClothDir * (0.6 + 0.4 * sin(pc * 0.8)) + cdir * sin(pc) * 0.8;
  cw += (cdir * sin(uTime * 23.0 + p.y * 0.09) + uClothDir * sin(uTime * 17.0 + p.x * 0.07)) * uTear / max(uCloth, 0.001);
  q -= mc.g * cw * uCloth;
  // параллакс
  q -= (mb.b - 0.5) * uCam;
  // моргание
  if (uBlink > 0.0) {
    vec2 c = vec2((uEye.x + uEye.z) * 0.5, uEye.y);
    float hw = (uEye.z - uEye.x) * 0.5;
    float eh = uEye.w - uEye.y;
    float m = clamp(1.0 - pow(abs(q.x - c.x) / hw, 4.0), 0.0, 1.0);
    if (m > 0.0 && q.y > uEye.y - eh * 0.2 && q.y < uEye.w + eh * 0.25) {
      float lid = uEye.y + eh * uBlink * m;          // где сейчас верхнее веко
      float lash = eh * 0.28;
      if (q.y < lid) {
        q.y = uEye.w + eh * 0.25 + (q.y - uEye.y) * 0.15;   // кожа века: берём щёку под глазом
      } else if (q.y < lid + lash) {
        q.y = uEye.y + (q.y - lid);                        // полоска ресниц едет вниз с веком
      } else {
        q.y = mix(q.y, uEye.w, uBlink * m * 0.6);           // остаток глаза сжат к нижнему веку
      }
    }
  }
  vec4 col = texture2D(uPose, q / uSize);
  if (q.x < 0.0 || q.y < 0.0 || q.x > uSize.x || q.y > uSize.y) col = vec4(0.0);
  // свечение у ладони (премультипликация: прибавка к цвету и к альфе)
  float g = uGlow.z * exp(-dot(p - uGlow.xy, p - uGlow.xy) / (uGlowR * uGlowR));
  // румянец: розовый поверх щёк, только где есть картинка
  col.rgb = mix(col.rgb, vec3(1.0, 0.38, 0.5) * col.a, mc.b * uBlush * 0.55);
  col.rgb += uGlowColor * g;
  col.a = max(col.a, clamp(g, 0.0, 1.0));
  gl_FragColor = col * uAlpha;
}
`;

// Крупный план глаз: только моргание (два глаза) и блик, рамку и обрезку уже сделал холст.
const FRAG_EYES = `
precision mediump float;
uniform sampler2D uPose;
uniform vec2 uSize;
uniform float uTime;
uniform float uAlpha;
uniform vec4 uEyeL;
uniform vec4 uEyeR;
uniform float uBlink;
uniform float uBlinkR;
uniform vec2 uDrift;
uniform float uBlush;
uniform vec4 uCheeks;      // центры румянца: левый x, y, правый x, y (px холста)
uniform vec2 uCheekR;      // радиусы румянца
varying vec2 outTexCoord;

float blinkY(vec2 q, vec4 e, float b) {
  float cx = (e.x + e.z) * 0.5;
  float hw = (e.z - e.x) * 0.5;
  float eh = e.w - e.y;
  float m = clamp(1.0 - pow(abs(q.x - cx) / hw, 4.0), 0.0, 1.0);
  if (m <= 0.0 || q.y < e.y - eh * 0.15 || q.y > e.w + eh * 0.3) return q.y;
  float lid = e.y + eh * b * m;
  float lash = eh * 0.3;
  if (q.y < lid) return e.w + eh * 0.3 + (q.y - e.y) * 0.1;
  if (q.y < lid + lash) return e.y + (q.y - lid);
  return mix(q.y, e.w, b * m * 0.6);
}

void main() {
  vec2 uv = vec2(outTexCoord.x, 1.0 - outTexCoord.y);
  vec2 q = uv * uSize + uDrift;
  bool left = q.x < (uEyeL.z + uEyeR.x) * 0.5;
  float b = left ? uBlink : uBlinkR;
  if (b > 0.0) q.y = blinkY(q, left ? uEyeL : uEyeR, b);
  vec4 col = texture2D(uPose, q / uSize);
  vec2 dl = (q - uCheeks.xy) / uCheekR;
  vec2 dr = (q - uCheeks.zw) / uCheekR;
  float bl = exp(-dot(dl, dl)) + exp(-dot(dr, dr));
  col.rgb = mix(col.rgb, vec3(1.0, 0.4, 0.52) * col.a, clamp(bl, 0.0, 1.0) * uBlush * 0.5);
  gl_FragColor = col * uAlpha;
}
`;

const U = (type, value) => ({ type, value });

function ensureShaders(scene) {
  const cache = scene.cache.shader;
  if (!cache.exists('ultRig')) {
    cache.add('ultRig', new Phaser.Display.BaseShader('ultRig', FRAG, undefined, {
      uPose: U('sampler2D', null), uRig: U('sampler2D', null),
      uSize: U('2f', { x: 1, y: 1 }), uTime: U('1f', 0), uAlpha: U('1f', 1),
      uWind: U('1f', 0), uWindFreq: U('1f', 6), uWindDir: U('2f', { x: -1, y: 0 }),
      uHeadPivot: U('2f', { x: 0, y: 0 }), uHead: U('3f', { x: 0, y: 0, z: 0 }),
      uChest: U('2f', { x: 0, y: 0 }), uBreath: U('2f', { x: 0, y: 0 }),
      uShoulder: U('2f', { x: 0, y: 0 }), uArm: U('1f', 0), uFloat: U('1f', 0), uCam: U('2f', { x: 0, y: 0 }),
      uEye: U('4f', { x: 0, y: 0, z: 1, w: 1 }), uBlink: U('1f', 0),
      uGlow: U('3f', { x: 0, y: 0, z: 0 }), uGlowR: U('1f', 40), uGlowColor: U('3f', { x: 1, y: 1, z: 1 }),
      uHipPivot: U('2f', { x: 0, y: 0 }), uHips: U('1f', 0), uClothDir: U('2f', { x: 0, y: -1 }),
      uCloth: U('1f', 0), uTear: U('1f', 0), uJiggle: U('1f', 0), uSwell: U('1f', 0), uBlush: U('1f', 0),
    }));
  }
  if (!cache.exists('ultEyes')) {
    cache.add('ultEyes', new Phaser.Display.BaseShader('ultEyes', FRAG_EYES, undefined, {
      uPose: U('sampler2D', null), uSize: U('2f', { x: 1, y: 1 }), uTime: U('1f', 0), uAlpha: U('1f', 1),
      uEyeL: U('4f', { x: 0, y: 0, z: 1, w: 1 }), uEyeR: U('4f', { x: 0, y: 0, z: 1, w: 1 }), uBlink: U('1f', 0),
      uBlinkR: U('1f', 0), uDrift: U('2f', { x: 0, y: 0 }), uBlush: U('1f', 0),
      uCheeks: U('4f', { x: 0, y: 0, z: 0, w: 0 }), uCheekR: U('2f', { x: 1, y: 1 }),
    }));
  }
}

const CLAMP = { wrapS: 'clamp_to_edge', wrapT: 'clamp_to_edge' };

export function canAnimate(scene) {
  return scene.sys.game.renderer.type === Phaser.WEBGL && !!Phaser.Display.BaseShader;
}

function set(shader, name, v) {
  const u = shader.uniforms[name];
  if (typeof v === 'number') u.value = v;
  else Object.assign(u.value, v);
}

const smooth = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const hex3 = (c) => ({ x: ((c >> 16) & 255) / 255, y: ((c >> 8) & 255) / 255, z: (c & 255) / 255 });

// Шейдер-поза: texKey — уже уменьшенная текстура позы (w×h px холста), rigKey — карта весов, rig — data/ult-motion.js.
// Возвращает объект с update(T, opts), который ставит униформы на момент T заставки.
// Подпрыгивание: затухающая пружина от толчков (приземление после въезда, наезд на подмигивании, вспышка).
function spring(T, kicks) {
  let v = 0;
  for (const [at, amp] of kicks) {
    const dt = T - at;
    if (dt > 0) v += amp * Math.exp(-dt * 5.5) * Math.sin(dt * 24);
  }
  return v;
}

// Выражение лица по времени: полуприкрытые глаза, подмигивание на реплике, румянец. Общее для позы и крупного плана.
// T — время заставки, с; full — полная заставка (в короткой только полуприкрытые глаза и румянец).
export function expression(T, rig, full) {
  const e = rig.expression;
  const lid = e.lid * smooth((T - 0.5) / 0.4);
  let wink = 0;
  if (full) {
    const x = T - e.wink;
    wink = x < 0 ? Math.max(0, 1 + x / 0.07) : x < e.winkHold ? 1 : Math.max(0, 1 - (x - e.winkHold) / 0.12);
    wink = Math.max(wink, blinkAt(T, e.blink));
  }
  const blush = e.blush * smooth((T - 0.4) / 0.8) * (1 + 0.15 * Math.sin(T * 5));
  return { lid, wink, blush };
}

// Шейдер-поза: texKey — уже уменьшенная текстура позы (w×h px холста), rigKey — карта весов, rig — data/ult-motion.js,
// stage — стадия наряда 0..2 (рваные края хлопают и ткань натянута сильнее). Возвращает update(T, opts).
export function createPoseRig(scene, texKey, rigKey, rig, w, h, color, stage = 0) {
  ensureShaders(scene);
  const sh = scene.add.shader('ultRig', 0, 0, w, h);
  sh.setSampler2D('uPose', texKey, 0, CLAMP);
  sh.setSampler2D('uRig', rigKey, 1, CLAMP);
  const S = rig.size;
  const m = rig.motion;
  set(sh, 'uSize', { x: S[0], y: S[1] });
  set(sh, 'uHeadPivot', { x: rig.neck[0], y: rig.neck[1] });
  set(sh, 'uChest', { x: rig.chest[0], y: rig.chest[1] });
  set(sh, 'uShoulder', { x: rig.shoulder[0], y: rig.shoulder[1] });
  set(sh, 'uHipPivot', { x: rig.waist[0], y: rig.waist[1] });
  set(sh, 'uWindDir', { x: rig.wind[0], y: rig.wind[1] });
  set(sh, 'uClothDir', { x: rig.clothWind[0], y: rig.clothWind[1] });
  set(sh, 'uEye', { x: rig.eye[0], y: rig.eye[1], z: rig.eye[2], w: rig.eye[3] });
  set(sh, 'uGlowR', rig.glow[2]);
  set(sh, 'uGlowColor', hex3(color));
  set(sh, 'uTear', m.tear * [0, 1, 1.8][stage]);
  const swell = [0, 0.012, 0.022][stage];
  return {
    shader: sh,
    // T — время заставки, с; enter — доля въезда 0..1; charge — 0..1 к удару; alpha — прозрачность (кооп-баннер);
    // cam — сдвиг камеры, px исходника; kicks — толчки для подпрыгивания [[время, сила]]; face — expression()
    update(T, { enter = 1, charge = 0, alpha = 1, cam = { x: 0, y: 0 }, kicks = [], face = null } = {}) {
      set(sh, 'uTime', T);
      set(sh, 'uAlpha', alpha);
      // ветер: рывок при въезде (позу «несёт» справа) и перед вспышкой, между ними ровный сильный трепет
      const gust = (1 - enter) * 2.2 + 1 + charge * 0.8;
      set(sh, 'uWind', m.wind * gust);
      set(sh, 'uWindFreq', m.windFreq);
      set(sh, 'uCloth', m.cloth * gust);
      // голова отстаёт от въезда и докачивается затухающей пружиной, потом наклон к камере
      const settle = Math.exp(-T * 4.5) * Math.sin(T * 13);
      const tilt = m.tilt * smooth((T - 0.35) / 0.9);
      set(sh, 'uHead', { x: settle * m.headSwing + tilt, y: settle * 3, z: Math.sin(T * 2.6) * 1.2 });
      // вдох и выдох; к удару — глубокий вдох; ткань на поздних стадиях натянута
      const br = 0.5 - 0.5 * Math.cos(T * Math.PI * 2 / m.breathPeriod);
      const deep = br + charge * 0.6;
      set(sh, 'uBreath', { x: deep * m.breathLift, y: deep * m.breathSwell });
      set(sh, 'uSwell', swell * (0.7 + 0.3 * br));
      set(sh, 'uJiggle', spring(T, kicks) * m.bounce);
      // бёдра покачиваются, на въезде — с размаху
      set(sh, 'uHips', Math.sin(T * 4.2) * m.hips + spring(T, kicks.slice(0, 1)) * m.hips * 0.8);
      // рука вытягивается к удару
      set(sh, 'uArm', m.reach * (0.3 + 0.7 * smooth((T - 0.25) / 0.5) + charge * 0.6));
      set(sh, 'uFloat', Math.sin(T * 3.2) * m.float);
      set(sh, 'uCam', cam);
      set(sh, 'uBlink', face ? Math.max(face.lid, face.wink) : 0);
      set(sh, 'uBlush', face ? face.blush : 0);
      const g = rig.glow;
      const pulse = 0.75 + 0.25 * Math.sin(T * 14);
      set(sh, 'uGlow', { x: g[0], y: g[1], z: (0.25 + charge * 0.75) * pulse * g[3] });
    },
  };
}

// Крупный план: eyes — data/ult-motion.js (глаза и щёки в px исходника 1200×400); winkEye — каким глазом
// (по экрану) подмигивает: 'left' | 'right'.
export function createEyesRig(scene, texKey, eyes, w, h, srcW, srcH) {
  ensureShaders(scene);
  const sh = scene.add.shader('ultEyes', 0, 0, w, h);
  sh.setSampler2D('uPose', texKey, 0, CLAMP);
  set(sh, 'uSize', { x: w, y: h });
  // глаза заданы в px исходника 1200×400; холст — центр исходника, ужатый с обрезкой (Ult.js sizedArt)
  const k = Math.max(w / srcW, h / srcH);
  const ox = (srcW - w / k) / 2;
  const oy = (srcH - h / k) / 2;
  const map = (r) => ({ x: (r[0] - ox) * k, y: (r[1] - oy) * k, z: (r[2] - ox) * k, w: (r[3] - oy) * k });
  set(sh, 'uEyeL', map(eyes.left));
  set(sh, 'uEyeR', map(eyes.right));
  const c = eyes.cheeks;
  set(sh, 'uCheeks', map([c[0], c[1], c[2], c[3]]));
  set(sh, 'uCheekR', { x: c[4] * k, y: c[5] * k });
  const winkRight = eyes.winkEye !== 'left';
  return {
    shader: sh,
    update(T, { alpha = 1, face = null, drift = { x: 0, y: 0 } } = {}) {
      set(sh, 'uTime', T);
      set(sh, 'uAlpha', alpha);
      const lid = face ? face.lid : 0;
      const wink = face ? face.wink : 0;
      set(sh, 'uBlink', winkRight ? lid : Math.max(lid, wink));
      set(sh, 'uBlinkR', winkRight ? Math.max(lid, wink) : lid);
      set(sh, 'uBlush', face ? face.blush : 0);
      set(sh, 'uDrift', drift);
    },
  };
}

// Моргание: 0..1..0 за dur секунд с центром в at (закрытие быстрее открытия).
export function blinkAt(T, at, dur = 0.16) {
  const x = (T - at) / dur;
  if (x <= -0.4 || x >= 0.6) return 0;
  return x < 0 ? 1 + x / 0.4 : 1 - x / 0.6;
}
