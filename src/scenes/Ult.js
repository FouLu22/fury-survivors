// Заставка ульты (src/data/ultimates.js): короткий аниме-сплэш на весь экран, игра стоит. Слои снизу вверх:
// тёмная заливка цвета героини, радиальные линии скорости (перерисовка каждые два кадра, «дрожат»), косая полоса
// цвета ульты, поза героини (PixAI, стадия наряда как у спрайта в мире) въезжает справа, крупный план глаз в
// косой рамке въезжает слева, флирт-реплика и название ульты, белая вспышка в начале и в конце.
// Режимы: full — всё (ULT_CUTSCENE.full с), short — поза, полоса и название (ULT_CUTSCENE.short с),
// banner — кооп: та же короткая версия без паузы игры и полупрозрачная, ввод не перехватывает.
// Любая клавиша, клик или кнопка геймпада — сразу к финальной вспышке.
// Живая поза (data/ult-motion.js, render/ult-motion.js): у героини с картой весов поза и глаза — шейдер: ветер
// хлещет волосы, плащ и юбку задирает, рваные края хлопают (стадии наряда), дыхание, грудь подпрыгивает
// на приземлении, подмигивании и вспышке, бёдра покачиваются, голова докачивается после въезда, румянец
// и полуприкрытые глаза, подмигивание на реплике, рука тянется к удару, свечение и искры растут к вспышке.
// Камера полной заставки: панорама от сапог к глазам, наезд к лицу, рывок на подмигивании; слои расходятся
// параллаксом. Крупный план глаз въезжает после панорамы. Без WebGL — статичная картинка, как раньше.
//
// data: { hero, stage: 0..2, mode: 'full' | 'short' | 'banner', resume?: сцена, которую снять с паузы,
//         onDone?: вызвать в момент вспышки (Game: ульта срабатывает), name?: ник в коопе }
import { t } from '../i18n/index.js';
import { GAME_WIDTH, GAME_HEIGHT, RENDER_ZOOM } from '../data/constants.js';
import { ULTIMATES, ULT_CUTSCENE } from '../data/ultimates.js';
import { readPad } from '../ui/focus.js';
import { textStyle } from '../ui/style.js';
import { playSfx } from '../audio/sfx.js';
import { ULT_MOTION } from '../data/ult-motion.js';
import { canAnimate, createPoseRig, createEyesRig, expression } from '../render/ult-motion.js';

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const FOCUS = { x: 440, y: 150 };   // центр линий скорости: около лица на позе
const POSE = { x: 488, h: 480, top: -10, from: 300 }; // правый край позы за экраном, левый растворяется
const EYES = { x: 0, y: 34, w: 420, h: 96, skew: 34 };
const IN = 0.24;                     // въезд позы, с
const PAN = 0.95;                    // живая поза: панорама снизу вверх до этого момента, с
const FLASH_IN = 0.16;
const FLASH_OUT = 0.14;
const LINES = 56;
const smoothstep = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

// Текстура: исходник, уменьшенный плавно до w×h px холста (как ui/hero-art.js), с косой рамкой (skew px холста).
function sizedArt(scene, key, w, h, skew = 0, fade = 0) {
  const id = `${key}@ult${w}x${h}s${skew}f${fade}`;
  if (scene.textures.exists(id)) return id;
  const src = scene.textures.get(key).getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  if (skew) {
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w - skew, h); g.lineTo(0, h); g.closePath();
    g.clip();
    // глаза: исходник шире рамки, режем по центру с запасом под наклон
    const k = Math.max(w / src.width, h / src.height);
    const sw = w / k;
    const sh = h / k;
    g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
  } else {
    g.drawImage(src, 0, 0, w, h);
  }
  if (fade) {
    // поза обрезана краем исходника (план по бёдра): левый край и низ растворяются, ровной линии нет
    g.globalCompositeOperation = 'destination-out';
    const fw = w * fade;
    const gl = g.createLinearGradient(0, 0, fw, 0);
    gl.addColorStop(0, 'rgba(0,0,0,1)');
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl;
    g.fillRect(0, 0, fw, h);
    const fh = h * fade * 0.6;
    const gb = g.createLinearGradient(0, h - fh, 0, h);
    gb.addColorStop(0, 'rgba(0,0,0,0)');
    gb.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = gb;
    g.fillRect(0, h - fh, w, fh);
    g.globalCompositeOperation = 'source-over';
  }
  const tex = scene.textures.addCanvas(id, canvas);
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return id;
}

export class UltScene extends Phaser.Scene {
  constructor() {
    super('Ult');
  }

  init(data) {
    this.opts = data || {};
    this.def = ULTIMATES[this.opts.hero] || null;
    this.mode = this.opts.mode || 'full';
    this.full = this.mode === 'full';
    this.banner = this.mode === 'banner';
    this.len = this.full ? ULT_CUTSCENE.full : ULT_CUTSCENE.short;
    this.t = 0;
    this.ending = false;
    this.fired = false;
    this.closed = false;
  }

  create() {
    const def = this.def;
    if (!def) { this._fire(); this._close(); return; }
    const a = this.banner ? 0.82 : 1;
    this.root = this.add.container(0, 0).setAlpha(a);
    this.bg = this.add.rectangle(0, 0, W, H, def.dark, this.banner ? 0.55 : 0.94).setOrigin(0, 0);
    this.lines = this.add.graphics();
    this.band = this.add.graphics();
    this.root.add([this.bg, this.lines, this.band]);

    const stage = Math.max(0, Math.min(2, this.opts.stage | 0));
    const poseKey = def.art.pose[stage] && this.textures.exists(def.art.pose[stage]) ? def.art.pose[stage] :
        def.art.pose[0];
    const rig = ULT_MOTION[this.opts.hero];
    const rigKey = `ult_${this.opts.hero}_rig`;
    this.live = !!(rig && canAnimate(this) && this.textures.exists(rigKey));
    this.rig = this.live ? rig : null;
    this.alpha = a;
    if (this.textures.exists(poseKey)) {
      const src = this.textures.get(poseKey).getSourceImage();
      const ph = POSE.h * RENDER_ZOOM;
      const pw = Math.round((src.width / src.height) * ph);
      const tex = sizedArt(this, poseKey, pw, ph, 0, 0.18);
      if (this.live) {
        // шейдер рисует сразу в размер мира: масштаб 1, как у картинки с setScale(1 / RENDER_ZOOM)
        this.poseRig = createPoseRig(this, tex, rigKey, rig, pw / RENDER_ZOOM, ph / RENDER_ZOOM, def.color, stage);
        this.pose = this.poseRig.shader.setOrigin(0.5, 0).setPosition(W + POSE.from, POSE.top);
        this.poseW = pw / RENDER_ZOOM;
        this.poseH = ph / RENDER_ZOOM;
        this.sparks = this.add.graphics();
        this.root.add([this.pose, this.sparks]);
      } else {
        this.pose = this.add.image(W + POSE.from, POSE.top, tex).setOrigin(0.5, 0).setScale(1 / RENDER_ZOOM);
        this.root.add(this.pose);
      }
    }
    if (this.full && this.textures.exists(def.art.eyes)) {
      const ew = EYES.w * RENDER_ZOOM;
      const eh = EYES.h * RENDER_ZOOM;
      this.eyesFrame = this.add.graphics();
      const tex = sizedArt(this, def.art.eyes, ew, eh, EYES.skew * RENDER_ZOOM);
      if (this.live) {
        const src = this.textures.get(def.art.eyes).getSourceImage();
        this.eyesRig = createEyesRig(this, tex, rig.eyes, EYES.w, EYES.h, src.width, src.height);
        this.eyes = this.eyesRig.shader.setOrigin(0, 0).setPosition(-EYES.w, EYES.y);
      } else {
        this.eyes = this.add.image(-EYES.w, EYES.y, tex).setOrigin(0, 0).setScale(1 / RENDER_ZOOM);
      }
      this.root.add([this.eyesFrame, this.eyes]);
    }

    const name = t(`ult.${this.opts.hero}.name`);
    this.nameText = this.add.text(-W, H - 58, name.toUpperCase(), textStyle(30, hex(def.light),
        { stroke: hex(def.dark), strokeThickness: 8 })).setOrigin(0, 0.5);
    this.nameSub = this.add.text(-W, H - 30, this.opts.name || t(`hero.${this.opts.hero}.name`),
        textStyle(13, '#ffffff', { stroke: '#000000', strokeThickness: 4 })).setOrigin(0, 0.5);
    this.root.add([this.nameText, this.nameSub]);
    if (this.full) {
      this.quote = this.add.text(30, EYES.y + EYES.h + 30, `“${t(`ult.${this.opts.hero}.line`)}”`,
          textStyle(17, '#ffffff', { stroke: '#000000', strokeThickness: 5, wordWrap: { width: 290 },
            fontStyle: 'italic' })).setOrigin(0, 0.5).setAlpha(0);
      this.root.add(this.quote);
    }
    this.flash = this.add.rectangle(0, 0, W, H, 0xffffff, 1).setOrigin(0, 0);
    if (this.banner) this.flash.setAlpha(0.6);
    this.seed = 1;
    this._drawLines(0);

    if (!this.banner) {
      // любая клавиша, клик, кнопка геймпада — к концу
      this.input.keyboard.on('keydown', (ev) => { if (!ev.repeat) this.skip(); });
      this.input.on('pointerdown', () => this.skip());
      this.padPrev = this._padDown();
    }
    playSfx(this, 'ult_cutin', { volume: this.banner ? 0.6 : 1 });
  }

  _padDown() {
    const p = readPad();
    return !!(p && (p.a || p.b || p.ult || p.start));
  }

  // Линии скорости: узкие клинья от края к центру, длина и толщина случайны, раз в два кадра заново.
  _drawLines(time) {
    const g = this.lines;
    const def = this.def;
    g.clear();
    let s = (this.seed = (this.seed * 16807) % 2147483647);
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const far = Math.hypot(W, H);
    const rot = time * 0.35;
    for (let i = 0; i < LINES; i++) {
      const ang = rot + (i / LINES) * Math.PI * 2 + rnd() * 0.08;
      const inner = 90 + rnd() * 140;
      const half = 0.006 + rnd() * 0.014;
      const c = rnd() < 0.3 ? def.color : def.light;
      g.fillStyle(c, 0.18 + rnd() * 0.3);
      g.beginPath();
      g.moveTo(FOCUS.x + Math.cos(ang) * inner, FOCUS.y + Math.sin(ang) * inner);
      g.lineTo(FOCUS.x + Math.cos(ang - half) * far, FOCUS.y + Math.sin(ang - half) * far);
      g.lineTo(FOCUS.x + Math.cos(ang + half) * far, FOCUS.y + Math.sin(ang + half) * far);
      g.closePath();
      g.fillPath();
    }
  }

  // Косая полоса за позой: въезжает и чуть ползёт.
  _drawBand(k, time) {
    const g = this.band;
    const def = this.def;
    g.clear();
    const off = (1 - k) * -W + time * 14;
    const y0 = H * 0.62;
    g.fillStyle(def.color, 0.85);
    g.fillPoints([{ x: off - 60, y: y0 + 70 }, { x: off + W + 60, y: y0 - 210 }, { x: off + W + 60, y: y0 - 130 },
      { x: off - 60, y: y0 + 150 }], true);
    g.fillStyle(def.light, 0.9);
    g.fillPoints([{ x: off - 60, y: y0 + 156 }, { x: off + W + 60, y: y0 - 124 }, { x: off + W + 60, y: y0 - 118 },
      { x: off - 60, y: y0 + 162 }], true);
  }

  // Живая поза. Полная заставка: въезд, панорама от сапог к лицу (до PAN с), наезд к лицу до конца, рывок камеры
  // на подмигивании. Короткая и баннер: въезд и наезд, без панорамы.
  _animatePose(T, ease) {
    const k = ease(T / IN);
    const len = this.len;
    const rig = this.rig;
    const e = rig.expression;
    // заряд: последние ~0.9 с перед вспышкой (короткая заставка — почти сразу)
    const charge = Math.max(0, Math.min(1, (T - (len - 0.95)) / 0.8));
    const pan = this.full ? smoothstep((T - 0.15) / (PAN - 0.15)) : 1;
    const after = this.full ? Math.max(0, (T - PAN) / (len - PAN)) : Math.min(1, T / len);
    const winkZoom = this.full ? 0.07 * Math.exp(-Math.pow((T - e.wink - 0.12) / 0.22, 2)) : 0;
    const push = 1 + 0.12 * (1 - Math.pow(1 - after, 2)) + winkZoom;
    const pose = this.pose;
    // лицо (rig.face, px исходника) держим на месте, пока камера наезжает
    const fx = (rig.face[0] / rig.size[0] - 0.5) * this.poseW;
    const fy = (rig.face[1] / rig.size[1]) * this.poseH;
    const low = H - this.poseH * 0.97;                 // сапоги у нижнего края экрана
    const y0 = low + (POSE.top - low) * pan;
    pose.x = W + POSE.from + (POSE.x - W - POSE.from) * k - T * 10 - fx * (push - 1);
    pose.y = y0 - fy * (push - 1);
    pose.setScale(push);
    // параллакс: на въезде передний план опережает, на панораме ближние слои едут быстрее, дальше камера плывёт
    const cam = { x: (1 - k) * 46 - T * 7, y: (1 - pan) * -30 - T * 3 };
    this.face = expression(T, rig, this.full);
    const kicks = [[IN * 0.9, 1], [len - FLASH_OUT - 0.05, 1.3]];
    if (this.full) kicks.push([e.wink + 0.05, 0.6]);
    this.poseRig.update(T, { enter: k, charge, alpha: this.alpha, cam, kicks, face: this.face });
    this._drawSparks(T, charge, push);
  }

  // Искры от ладони: сносит ветром влево-вверх, к удару их больше и они ярче. Точки детерминированы по индексу.
  _drawSparks(T, charge, push) {
    const g = this.sparks;
    const rig = this.rig;
    const def = this.def;
    g.clear();
    const sx = this.poseW * push / rig.size[0];
    const sy = this.poseH * push / rig.size[1];
    const hx = this.pose.x + (rig.glow[0] - rig.size[0] / 2) * sx;
    const hy = this.pose.y + rig.glow[1] * sy;
    const N = 34;
    const life = 0.9;
    for (let i = 0; i < N; i++) {
      const r1 = ((i * 9301 + 49297) % 233280) / 233280;
      const r2 = ((i * 4271 + 1013) % 7919) / 7919;
      const born = (i / N) * 2.4 - 0.4 + r1 * 0.2;
      const age = (T - born) / life;
      if (age <= 0 || age >= 1) continue;
      if (r2 > 0.35 + charge * 0.65) continue;
      const ang = -2.2 + r2 * 1.6;
      const dist = age * (30 + r1 * 50);
      const x = hx + Math.cos(ang) * dist - age * age * 30 + Math.sin(T * 9 + i) * 3;
      const y = hy + Math.sin(ang) * dist - age * 12;
      const a = (1 - age) * (0.6 + charge * 0.4);
      const s = (1.2 + r1 * 1.8) * (1 - age * 0.5);
      g.fillStyle(r1 < 0.4 ? def.color : def.light, a);
      // ромбик-искра
      g.fillPoints([{ x, y: y - s * 1.8 }, { x: x + s, y }, { x, y: y + s * 1.8 }, { x: x - s, y }], true);
    }
  }

  skip() {
    if (this.ending || this.closed) return;
    playSfx(this, 'ui_move', { volume: 0.5 });
    this.t = Math.max(this.t, this.len - FLASH_OUT);
  }

  _fire() {
    if (this.fired) return;
    this.fired = true;
    const o = this.opts;
    if (o.resume && this.scene.isPaused(o.resume)) this.scene.resume(o.resume);
    if (o.onDone) o.onDone();
  }

  _close() {
    if (this.closed) return;
    this.closed = true;
    this.scene.stop();
  }

  update(time, delta) {
    if (this.closed || !this.def) return;
    const dt = Math.min(delta / 1000, 0.05);
    this.t += dt;
    const T = this.t;
    const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);

    if (!this.banner && this._padDown() && !this.padPrev) this.skip();
    if (!this.banner) this.padPrev = this._padDown();

    if (Math.floor(T * 30) !== this.lineFrame) {
      this.lineFrame = Math.floor(T * 30);
      this._drawLines(T);
    }
    this._drawBand(ease(T / 0.2), T);

    // вспышка в начале
    if (!this.ending) this.flash.setAlpha(Math.max(0, 1 - T / FLASH_IN) * (this.banner ? 0.6 : 1));

    if (this.pose && this.poseRig) {
      this._animatePose(T, ease);
    } else if (this.pose) {
      const k = ease(T / IN);
      this.pose.x = W + POSE.from + (POSE.x - W - POSE.from) * k - T * 8;
      this.pose.setScale((1 + T * 0.025) / RENDER_ZOOM);
    }
    if (this.eyesRig) {
      // крупный план медленно ползёт (камера), лицо то же, что на позе
      this.eyesRig.update(T, { alpha: this.alpha, face: this.face, drift: { x: -T * 6, y: 0 } });
    }
    if (this.eyes) {
      const k = ease((T - (this.live ? 0.85 : 0.3)) / 0.2);
      this.eyes.x = -EYES.w + (EYES.x + EYES.w) * k;
      const g = this.eyesFrame;
      g.clear();
      if (k > 0) {
        const x = this.eyes.x;
        g.fillStyle(0x000000, 1).fillPoints([{ x, y: EYES.y - 4 }, { x: x + EYES.w + 4, y: EYES.y - 4 },
          { x: x + EYES.w - EYES.skew + 2, y: EYES.y + EYES.h + 4 }, { x, y: EYES.y + EYES.h + 4 }], true);
        g.fillStyle(this.def.light, 1).fillRect(x, EYES.y + EYES.h + 4, (EYES.w - EYES.skew) * k, 2);
      }
    }
    const nk = ease((T - (this.full ? 0.42 : 0.12)) / 0.22);
    this.nameText.x = -W + (22 + W) * nk;
    this.nameSub.x = -W + (26 + W) * ease((T - (this.full ? 0.5 : 0.18)) / 0.22);
    if (this.quote) {
      const q = Math.max(0, Math.min(1, (T - (this.live ? 1.1 : 0.62)) / 0.12));
      this.quote.setAlpha(q).setScale(1 + (1 - q) * 0.25);
    }

    // конец: белая вспышка, на её пике ульта срабатывает и игра идёт, вспышка гаснет уже поверх мира
    if (T >= this.len - FLASH_OUT && !this.ending) {
      this.ending = true;
      this.endAt = T;
    }
    if (this.ending) {
      const k = (T - this.endAt) / FLASH_OUT;
      if (k < 1) {
        this.flash.setAlpha(k * (this.banner ? 0.5 : 1));
      } else {
        if (!this.fired) {
          this._fire();
          this.root.setVisible(false);
          playSfx(this, 'ult_fire');
        }
        const out = (k - 1) * FLASH_OUT / 0.25;
        this.flash.setAlpha(Math.max(0, 1 - out) * (this.banner ? 0.5 : 0.9));
        if (out >= 1) this._close();
      }
    }
  }
}
