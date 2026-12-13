// Живая поза заставки ульты (scenes/Ult.js): один WebGL-шейдер гнёт картинку PixAI по карте весов, как Live2D
// гнёт слои. Карта (assets/art/ult/<file>_rig.png, data/ult-motion.js) — две RGB-картинки рядом, 1/5 размера позы:
//   левая  R качание (волосы, плащ, поля шляпы)  G дыхание (грудь, торс)  B голова (лицо, шляпа, корни волос)
//   правая R рука (тянется от плеча)  G парящий предмет (книга)  B глубина (0 дальний план .. 1 ближний)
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
uniform vec3 uJigL;        // грудь, левая по экрану сторона: сдвиг x, y px (+ вправо, вниз), растяжение по y (доля)
uniform vec3 uJigR;        // правая сторона
varying vec2 outTexCoord;

vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }

void main() {
  vec2 uv = vec2(outTexCoord.x, 1.0 - outTexCoord.y);
  vec2 p = uv * uSize;
  vec3 ma = texture2D(uRig, vec2(uv.x * 0.5, uv.y)).rgb;
  vec3 mb = texture2D(uRig, vec2(0.5 + uv.x * 0.5, uv.y)).rgb;
  vec2 q = p;
  // голова: поворот вокруг шеи
  vec2 hq = rot(p - uHeadPivot - uHead.yz, -uHead.x) + uHeadPivot;
  q += (hq - p) * ma.b;
  // дыхание: грудь растёт от центра и поднимается
  q -= ma.g * (vec2((p.x - uChest.x) * uBreath.y * 0.5, (p.y - uChest.y) * uBreath.y) - vec2(0.0, uBreath.x));
  // подпрыгивание: грудь смещается и чуть растягивается по вертикали, края карты гасят сдвиг плавно
  // каждая сторона на своей пружине, между ними плавный переход; ткань на груди едет и тянется вместе с ней
  vec3 jig = mix(uJigL, uJigR, smoothstep(uChest.x - 30.0, uChest.x + 30.0, p.x));
  float jw = ma.g * ma.g;
  q -= jw * vec2(jig.x, jig.y + (p.y - uChest.y) * jig.z);
  q.x -= jw * (p.x - uChest.x) * -jig.z * 0.5;   // растянулась по вертикали — чуть уже, сжалась — чуть шире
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
uniform vec2 uDrift;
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
  if (uBlink > 0.0) {
    q.y = blinkY(q, q.x < uSize.x * 0.5 ? uEyeL : uEyeR, uBlink);
  }
  vec4 col = texture2D(uPose, q / uSize);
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
      uJigL: U('3f', { x: 0, y: 0, z: 0 }), uJigR: U('3f', { x: 0, y: 0, z: 0 }),
    }));
  }
  if (!cache.exists('ultEyes')) {
    cache.add('ultEyes', new Phaser.Display.BaseShader('ultEyes', FRAG_EYES, undefined, {
      uPose: U('sampler2D', null), uSize: U('2f', { x: 1, y: 1 }), uTime: U('1f', 0), uAlpha: U('1f', 1),
      uEyeL: U('4f', { x: 0, y: 0, z: 1, w: 1 }), uEyeR: U('4f', { x: 0, y: 0, z: 1, w: 1 }), uBlink: U('1f', 0),
      uDrift: U('2f', { x: 0, y: 0 }),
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

// Физика груди: две двумерные пружины (левая и правая сторона) с затуханием. Тело движется — пружина отстаёт
// по инерции, проскакивает и гаснет за 2–3 всё меньших колебания. Тело — реальное движение позы за кадр:
// въезд и остановка, подъём на вдохе, рывок руки вперёд; вспышка — толчок отдачи. Стороны чуть различаются
// частотой и силой, поэтому идут не в такт. Сдвиг ограничен, чтобы картинка не рвалась.
const SPRING = { freq: 2.7, damp: 0.17, spread: 0.09, maxPx: 16 };

class ChestSpring {
  constructor(sign) {
    this.sign = sign;                  // -1 левая, +1 правая
    this.w = Math.PI * 2 * SPRING.freq * (1 + sign * SPRING.spread);
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0;
  }

  // ax, ay — ускорение тела, px/с²; шаги по 1/240 с, чтобы жёсткая пружина не разошлась
  step(dt, ax, ay) {
    const w = this.w;
    const c = 2 * SPRING.damp * w;
    const k = 1 + this.sign * 0.06;    // стороны немного разной «массы»
    for (let t = 0; t < dt - 1e-6; t += 1 / 240) {
      const h = Math.min(1 / 240, dt - t);
      this.vx += (-w * w * this.x - c * this.vx - ax * k * 0.6) * h;   // вбок пружина мягче
      this.vy += (-w * w * this.y - c * this.vy - ay * k) * h;
      this.x += this.vx * h;
      this.y += this.vy * h;
    }
  }

  kick(vx, vy) { this.vx += vx * (1 + this.sign * 0.08); this.vy += vy * (1 - this.sign * 0.08); }
}

// Шейдер-поза: texKey — уже уменьшенная текстура позы (w×h px холста), rigKey — карта весов, rig — data/ult-motion.js.
// Возвращает объект с update(T, opts), который ставит униформы на момент T заставки.
export function createPoseRig(scene, texKey, rigKey, rig, w, h, color) {
  ensureShaders(scene);
  const sh = scene.add.shader('ultRig', 0, 0, w, h);
  sh.setSampler2D('uPose', texKey, 0, CLAMP);
  sh.setSampler2D('uRig', rigKey, 1, CLAMP);
  const S = rig.size;
  set(sh, 'uSize', { x: S[0], y: S[1] });
  set(sh, 'uHeadPivot', { x: rig.neck[0], y: rig.neck[1] });
  set(sh, 'uChest', { x: rig.chest[0], y: rig.chest[1] });
  set(sh, 'uShoulder', { x: rig.shoulder[0], y: rig.shoulder[1] });
  set(sh, 'uWindDir', { x: rig.wind[0], y: rig.wind[1] });
  set(sh, 'uEye', { x: rig.eye[0], y: rig.eye[1], z: rig.eye[2], w: rig.eye[3] });
  set(sh, 'uGlowR', rig.glow[2]);
  set(sh, 'uGlowColor', hex3(color));
  const springs = [new ChestSpring(-1), new ChestSpring(1)];
  let prev = null;          // положение тела в прошлых кадрах: для ускорения
  let lastT = 0;
  return {
    shader: sh,
    // T — время заставки, с; enter — доля въезда 0..1; vel — скорость въезда (для инерции головы и волос);
    // charge — 0..1 к удару; alpha — прозрачность (кооп-баннер); cam — сдвиг камеры, px исходника
    // body — где сейчас тело позы, px исходника (сдвиг позы на экране, пересчитанный в px картинки);
    // recoil — толчок отдачи в этот кадр (вспышка), доля
    update(T, { jiggle, enter = 1, charge = 0, alpha = 1, cam = { x: 0, y: 0 }, blink = 0, body = { x: 0, y: 0 },
      recoil = 0 } = {}) {
      const m = rig.motion;
      set(sh, 'uTime', T);
      set(sh, 'uAlpha', alpha);
      // ветер: рывок при въезде (позу «несёт» справа), дальше ровный трепет
      const gust = (1 - enter) * 2.2 + 1;
      set(sh, 'uWind', m.wind * gust);
      set(sh, 'uWindFreq', m.windFreq);
      // голова отстаёт от въезда и докачивается затухающей пружиной, потом лёгкий наклон к камере
      const settle = Math.exp(-T * 4.5) * Math.sin(T * 13);
      const tilt = m.tilt * smooth((T - 0.35) / 0.9);
      set(sh, 'uHead', { x: settle * m.headSwing + tilt, y: settle * 3, z: Math.sin(T * 2.6) * 1.2 });
      // вдох за ~1.1 с и выдох; к удару — глубокий вдох
      const br = 0.5 - 0.5 * Math.cos(T * Math.PI * 2 / m.breathPeriod);
      const deep = br + charge * 0.6;
      const breathBody = deep * m.breathLift * 6;   // для пружины: грудь поднимается сильнее, чем сдвиг картинки
      set(sh, 'uBreath', { x: deep * m.breathLift, y: deep * m.breathSwell });
      // рука тянется — плечо и грудь чуть уводит вперёд-вправо
      const reach = m.reach * (0.3 + 0.7 * smooth((T - 0.25) / 0.5) + charge * 0.6);
      // тело: сдвиг позы + подъём на вдохе + рывок руки
      const bx = body.x + reach * 120;
      const by = body.y - breathBody - reach * 30;
      const dt = T - lastT;
      lastT = T;
      const jig = jiggle ?? m.jiggle;
      if (dt > 0) {
        let ax = 0;
        let ay = 0;
        if (prev && prev.length === 2) {
          const [p1, p2] = prev;
          ax = (bx - 2 * p1.x + p2.x) / (dt * p1.dt);
          ay = (by - 2 * p1.y + p2.y) / (dt * p1.dt);
          const lim = 40000;
          ax = Math.max(-lim, Math.min(lim, ax));
          ay = Math.max(-lim, Math.min(lim, ay));
        }
        for (const sp of springs) {
          if (recoil) sp.kick(-recoil * 70 * jig, recoil * 190 * jig);
          sp.step(dt, ax * jig, ay * jig);
        }
        prev = [{ x: bx, y: by, dt }, ...(prev || []).slice(0, 1)];
      }
      // мягкий предел: большие сдвиги сжимаются, а не обрезаются
      const lim = SPRING.maxPx * Math.max(0.6, jig);
      const out = (sp) => {
        const x = lim * Math.tanh(sp.x / lim);
        const y = lim * Math.tanh(sp.y / lim);
        return { x, y, z: y * 0.004 };
      };
      set(sh, 'uJigL', out(springs[0]));
      set(sh, 'uJigR', out(springs[1]));
      // рука вытягивается к удару
      set(sh, 'uArm', reach);
      set(sh, 'uFloat', Math.sin(T * 3.2) * m.float);
      set(sh, 'uCam', cam);
      set(sh, 'uBlink', blink);
      const g = rig.glow;
      const pulse = 0.75 + 0.25 * Math.sin(T * 14);
      set(sh, 'uGlow', { x: g[0], y: g[1], z: (0.25 + charge * 0.75) * pulse * g[3] });
    },
  };
}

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
  return {
    shader: sh,
    update(T, { alpha = 1, blink = 0, drift = { x: 0, y: 0 } } = {}) {
      set(sh, 'uTime', T);
      set(sh, 'uAlpha', alpha);
      set(sh, 'uBlink', blink);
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
