// Hex Volley (Веспер): гримуар парит у плеча героя и раз в cooldown выпускает залп из amount самонаводящихся
// снарядов. Гримуар — отдельный снаряд-картинка w.def.book без урона: держится сбоку от героя (на стороне,
// противоположной взгляду, плавно перелетает при развороте), покачивается вверх-вниз (bob) и вздрагивает при
// касте (pulse). Снаряды залпа — w.def.sprite: вылетают из книги веером (spread), каждый к своей цели
// (разные враги по штампу залпа, если их хватает), доворачивают на неё не быстрее turn рад/с и, если цель умерла,
// ищут новую ближайшую. pierce — сколько врагов пробьёт сверх первого. Числа поведения — WEAPON_BEHAVIOR.grimoire.
import { WEAPON_BEHAVIOR } from '../../data/weapons.js';

const S = WEAPON_BEHAVIOR.grimoire;

function addBook(w, sim) {
  const pl = w.owner;
  const p = sim.addProjectile('player', w.def.book);
  p.life = 1e9;
  p.x = pl.x - pl.facing * S.side;
  p.y = pl.y - S.lift;
  p.wid = w.id;
  p.slot = w.slot;
  p.ws = w;
  p.bk = grimoire;
  w.book = p;
}

// Цель снаряда: ближайший враг или объект, не взятый этим залпом (mark), иначе любой ближайший.
function pickTarget(sim, x, y, mark) {
  const t = sim.nearestTarget(x, y, S.targetRange, mark) || sim.nearestTarget(x, y, S.targetRange);
  if (t && mark) t.mark = mark;
  return t;
}

function volley(w, sim) {
  const P = w.params;
  const b = w.book;
  const first = sim.nearestTarget(b.x, b.y, S.targetRange);
  if (!first) return false;
  const mark = sim.nextStamp();
  const base = Math.atan2(first.y - b.y, first.x - b.x);
  const n = P.amount;
  for (let i = 0; i < n; i++) {
    const t = i === 0 ? first : pickTarget(sim, b.x, b.y, mark);
    if (i === 0) first.mark = mark;
    // веер: снаряды расходятся от книги и сходятся на целях дугой
    const a = base + (n > 1 ? (i / (n - 1) - 0.5) * 2 * (P.spread ?? S.spread) : 0);
    const s = sim.addProjectile('player', w.def.sprite);
    s.ws = w;
    s.x = b.x; s.y = b.y;
    s.angle = a;
    s.vx = Math.cos(a) * P.speed;
    s.vy = Math.sin(a) * P.speed;
    s.life = P.duration;
    s.radius = S.hitRadius;
    s.dmg = P.damage;
    s.kb = P.knockback || 0;
    s.pierce = P.pierce || 0;
    s.wid = w.id;
    s.slot = w.slot;
    if (w.def.tint) s.tint = w.def.tint;
    s.tgt = t;
    s.b = t ? t.uid : 0;
    s.c = S.armDelay; // первые доли секунды летит прямо веером, потом доворачивает
    s.bk = bolt;
  }
  w.pulse = S.pulse;
  return true;
}

// Полёт снаряда: доворот к живой цели не больше turn·dt за тик; цель умерла — новая ближайшая (не чаще retarget с).
const bolt = {
  moveProjectile(p, w, sim, dt) {
    if (p.c > 0) {
      p.c -= dt;
    } else {
      let t = p.tgt;
      if (!t || t.dead || t.uid !== p.b) {
        t = null;
        p.a -= dt;
        if (p.a <= 0) {
          p.a = S.retarget;
          t = sim.nearestTarget(p.x, p.y, S.seekRange);
        }
        p.tgt = t;
        p.b = t ? t.uid : 0;
      }
      if (t) {
        let d = Math.atan2(t.y - p.y, t.x - p.x) - p.angle;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        const m = ((w && w.params.turn) || S.turn) * dt;
        p.angle += d > m ? m : d < -m ? -m : d;
        const v = Math.hypot(p.vx, p.vy);
        p.vx = Math.cos(p.angle) * v;
        p.vy = Math.sin(p.angle) * v;
      }
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  },
};

export const grimoire = {
  init(w) { w.book = null; w.t = 0; w.c = S.first; w.pulse = 0; w.sideK = 0; },
  update(w, sim, dt) {
    w.t += dt;
    if (!w.book || w.book.ws !== w) addBook(w, sim);
    if (w.pulse > 0) w.pulse = Math.max(0, w.pulse - dt);
    w.c -= dt;
    if (w.c > 0) return;
    if (volley(w, sim)) {
      w.c = w.params.cooldown;
      sim.events.push({ type: 'weaponFire', weapon: w.id });
    } else {
      w.c = S.retry;
    }
  },
  // Книга: сбоку от героя, на стороне за спиной, покачивается; при касте подпрыгивает и чуть крупнее.
  moveProjectile(p, w, sim, dt) {
    if (w.removed) { p.life = 0; return; }
    const pl = w.owner;
    // sideK плавно идёт к -facing: книга перелетает за спину при развороте
    const want = -pl.facing;
    w.sideK += (want - w.sideK) * Math.min(1, S.swap * dt);
    const k = w.pulse / S.pulse;
    const tx = pl.x + w.sideK * S.side;
    const ty = pl.y - S.lift + Math.sin(w.t * S.bobSpeed) * S.bob - k * S.kick;
    const f = Math.min(1, S.follow * dt);
    p.x += (tx - p.x) * f;
    p.y += (ty - p.y) * f;
    p.angle = Math.sin(w.t * S.bobSpeed * 0.5) * S.tilt;
    p.scale = 1 + k * S.grow;
  },
  expire(p, w) {
    if (w && w.book === p) w.book = null;
  },
};
