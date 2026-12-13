// Эффекты ульт в мире (src/core/ultimate.js шлёт ultFire, ultWave, ultEnd). Одна Graphics в координатах мира,
// перерисовка каждый кадр по списку живых эффектов, плюс полупрозрачная заливка экрана цветом ульты на ударе.
// Только картинка: урон уже посчитан симом, здесь его точки (ev.targets) и центр (ev.x, ev.y, ev.r).
//   storm — фиолетовые молнии-хексы с неба в точки попадания;
//   lance — ледяные копья косыми рядами через весь экран, иней в точках попадания;
//   slam  — огромный клинок падает на героиню, кольцо углей расходится до края экрана;
//   whirl — кольцо золотых кинжалов вращается вокруг героини, радиус растёт, следы-дуги.
import { GAME_WIDTH, GAME_HEIGHT } from '../data/constants.js';
import { ULTIMATES } from '../data/ultimates.js';
import { getSetting } from '../ui/settings.js';

const DEPTH = 299990;
const W = GAME_WIDTH;
const H = GAME_HEIGHT;

export class UltFx {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.g = scene.add.graphics().setDepth(DEPTH);
    this.tint = scene.add.rectangle(0, 0, W, H, 0xffffff, 0).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH);
    this.tintA = 0;
    this.list = [];
    this.whirls = new Map(); // игрок -> вихрь (идёт всю ульту)
  }

  onEvents(events) {
    const sim = this.scene.sim;
    for (const ev of events) {
      if (ev.type === 'ultFire') {
        const def = ULTIMATES[ev.hero];
        if (!def) continue;
        this._flash(def.color, 0.35);
        if (def.kind === 'whirl') this.whirls.set(ev.player, { def, t: 0, r: def.r0 });
      } else if (ev.type === 'ultWave') {
        const pl = sim.players[ev.player];
        const def = pl && ULTIMATES[pl.hero];
        if (!def) continue;
        this._wave(ev, def);
      } else if (ev.type === 'ultEnd') {
        this.whirls.delete(ev.player);
      }
    }
  }

  // Вспышка экрана: цвет, яркость (затухает в update).
  _flash(color, a) {
    this.tint.fillColor = color;
    this.tintA = Math.max(this.tintA, a);
  }

  _add(e) {
    e.t = 0;
    this.list.push(e);
    if (this.list.length > 400) this.list.shift();
  }

  _wave(ev, def) {
    const t = ev.targets || [];
    const fx = this.fx;
    if (def.kind === 'storm') {
      this._flash(def.color, 0.18);
      for (let i = 0; i < t.length; i += 2) {
        this._add({ k: 'bolt', x: t[i], y: t[i + 1], sx: t[i] + (Math.random() - 0.5) * 60, life: 0.28,
          c: def.color, l: def.light, seed: Math.random() * 1000 });
        fx._burst(t[i], t[i + 1] - 4, 3, 60, 0.3, [def.color, def.light], 1);
      }
      fx.shake(2.5, 0.15);
    } else if (def.kind === 'lance') {
      this._flash(def.light, 0.25);
      const v = this.scene.sim.view;
      const dir = ev.n % 2 ? -1 : 1; // залпы чередуют наклон
      for (let i = 0; i < 9; i++) {
        const off = (i - 4) * 70 + (Math.random() - 0.5) * 30;
        this._add({ k: 'lance', cx: v.x + off, cy: v.y + (Math.random() - 0.5) * 120, dir, life: 0.45,
          delay: i * 0.025, c: def.color, l: def.light });
      }
      for (let i = 0; i < t.length; i += 2) fx._burst(t[i], t[i + 1] - 4, 4, 50, 0.45, [def.light, def.color], 1);
      fx.shake(3, 0.2);
    } else if (def.kind === 'slam') {
      this._flash(def.color, 0.45);
      this._add({ k: 'blade', x: ev.x, y: ev.y, life: 0.5, c: def.color, l: def.light });
      this._add({ k: 'ring', x: ev.x, y: ev.y, life: 0.6, c: def.color, l: def.light });
      for (let i = 0; i < t.length; i += 2) fx._burst(t[i], t[i + 1] - 4, 5, 80, 0.6, [def.color, 0xffd060, 0x401010], 1);
      fx.shake(7, 0.45);
    } else if (def.kind === 'whirl') {
      this._flash(def.color, 0.12);
      for (let i = 0; i < t.length; i += 2) {
        this._add({ k: 'slash', x: t[i], y: t[i + 1], a: Math.random() * Math.PI, life: 0.22, c: def.color, l: def.light });
      }
      fx.shake(1.5, 0.1);
    }
  }

  update(dt) {
    this.tintA = Math.max(0, this.tintA - dt * 1.6);
    this.tint.setAlpha(getSetting('glow') ? this.tintA : this.tintA * 0.6);
    const g = this.g;
    g.clear();
    const sim = this.scene.sim;
    for (const [pid, w] of this.whirls) {
      const pl = sim.players[pid];
      if (!pl) continue;
      w.t += dt;
      const far = Math.hypot(W / 2 + 20, H / 2 + 20);
      w.r = w.def.r0 + (far - w.def.r0) * Math.min(1, w.t / w.def.grow);
      this._drawWhirl(g, pl.x, pl.y - 8, w);
    }
    const keep = [];
    for (const e of this.list) {
      e.t += dt;
      if (e.t >= e.life + (e.delay || 0)) continue;
      keep.push(e);
      const k = Math.max(0, e.t - (e.delay || 0)) / e.life;
      if (e.t < (e.delay || 0)) continue;
      this['_draw_' + e.k](g, e, k);
    }
    this.list = keep;
  }

  // Молния: зигзаг с неба в цель, толстая цветная и светлая середина.
  _draw_bolt(g, e, k) {
    const a = 1 - k;
    const top = e.y - 200;
    const pts = [];
    let s = e.seed;
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      s = (s * 9301 + 49297) % 233280;
      const j = i === 0 || i === n ? 0 : (s / 233280 - 0.5) * 18;
      pts.push({ x: e.sx + (e.x - e.sx) * f + j, y: top + (e.y - top) * f });
    }
    g.lineStyle(4, e.c, 0.8 * a).strokePoints(pts);
    g.lineStyle(1.5, e.l, a).strokePoints(pts);
    g.fillStyle(e.l, 0.7 * a).fillCircle(e.x, e.y, 6 + 10 * k);
  }

  // Ледяное копьё: длинное древко с ромбом-наконечником летит через экран по диагонали.
  _draw_lance(g, e, k) {
    const ang = e.dir > 0 ? 0.42 : Math.PI - 0.42;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const span = 900;
    const p = -span / 2 + span * k;
    const hx = e.cx + cos * p;
    const hy = e.cy + sin * p;
    const len = 90;
    const tx = hx - cos * len;
    const ty = hy - sin * len;
    const a = k < 0.8 ? 1 : (1 - k) / 0.2;
    g.lineStyle(6, e.c, 0.35 * a).lineBetween(tx - cos * 60, ty - sin * 60, hx, hy); // след
    g.lineStyle(3, e.l, a).lineBetween(tx, ty, hx, hy);
    const nx = -sin;
    const ny = cos;
    g.fillStyle(e.l, a).fillTriangle(hx + cos * 16, hy + sin * 16, hx + nx * 5, hy + ny * 5, hx - nx * 5, hy - ny * 5);
    g.fillStyle(e.c, a).fillTriangle(hx + cos * 10, hy + sin * 10, hx + nx * 3, hy + ny * 3, hx - nx * 3, hy - ny * 3);
  }

  // Клинок: огромный силуэт меча падает сверху на героиню и вбивается в землю.
  _draw_blade(g, e, k) {
    const fall = Math.min(1, k / 0.35);
    const y = e.y - 260 * (1 - fall);
    const a = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    const w = 26;
    const h = 150;
    g.fillStyle(e.c, 0.85 * a).fillTriangle(e.x - w / 2, y - h, e.x + w / 2, y - h, e.x, y + 10);
    g.fillStyle(e.l, a).fillTriangle(e.x - 4, y - h, e.x + 4, y - h, e.x, y + 4);
    g.fillStyle(0x3a2a20, a).fillRect(e.x - 30, y - h - 8, 60, 8);
    g.fillRect(e.x - 5, y - h - 40, 10, 32);
  }

  // Кольцо углей: расходится до края экрана, толстое и рыжее, со светлой кромкой.
  _draw_ring(g, e, k) {
    const r = 20 + 420 * Math.sqrt(k);
    const a = 1 - k;
    g.lineStyle(14 * a + 2, e.c, 0.55 * a).strokeCircle(e.x, e.y, r);
    g.lineStyle(3, e.l, a).strokeCircle(e.x, e.y, r);
    g.fillStyle(e.c, 0.18 * a).fillCircle(e.x, e.y, r);
  }

  // След кинжала: короткая светлая дуга-росчерк по врагу.
  _draw_slash(g, e, k) {
    const a = 1 - k;
    const len = 14;
    const cx = Math.cos(e.a) * len;
    const cy = Math.sin(e.a) * len;
    g.lineStyle(3, e.c, a).lineBetween(e.x - cx, e.y - cy, e.x + cx, e.y + cy);
    g.lineStyle(1, e.l, a).lineBetween(e.x - cx, e.y - cy, e.x + cx, e.y + cy);
  }

  // Вихрь: 12 кинжалов на кольце радиуса r, вращение, полупрозрачный золотой обод.
  _drawWhirl(g, x, y, w) {
    const n = 12;
    const rot = w.t * 9;
    g.lineStyle(10, w.def.color, 0.18).strokeCircle(x, y, w.r);
    g.lineStyle(2, w.def.light, 0.5).strokeCircle(x, y, w.r);
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * w.r;
      const py = y + Math.sin(a) * w.r;
      const tx = -Math.sin(a);
      const ty = Math.cos(a);
      g.fillStyle(w.def.light, 0.95).fillTriangle(px + tx * 12, py + ty * 12, px - tx * 4 + Math.cos(a) * 3,
          py - ty * 4 + Math.sin(a) * 3, px - tx * 4 - Math.cos(a) * 3, py - ty * 4 - Math.sin(a) * 3);
      g.lineStyle(2, w.def.color, 0.6).lineBetween(px, py, px - tx * 22, py - ty * 22);
    }
  }
}
