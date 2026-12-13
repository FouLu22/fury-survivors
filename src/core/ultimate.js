// Ультимейты героинь (данные: src/data/ultimates.js). Без Phaser, детерминировано (время и RNG сима), поэтому
// в коопе ульта применяется командой lockstep на одном тике у обоих.
//
// Поля игрока: ult — очки шкалы (0..ULT.need), ultCap — запас набора (потолок ULT.rate / ULT.burst),
// ultActive — идущая ульта { def, t, done, dmg } или null, ultGuard — сколько ещё неуязвима, ultCount — сколько
// ульт за забег (заставка: полная только у первой).
// События: ultReady { player } — шкала заполнилась; ultFire { player, hero, stage } — ульта пошла (stage — стадия
// наряда для заставки); ultWave { player, kind, n, x, y, r, targets } — удар (эффекты рисуют его по kind);
// ultEnd { player }.
import { ULT, ultFor } from '../data/ultimates.js';
import { applyRoot } from '../behaviors/status.js';
import { FX } from '../data/constants.js';

const TARGETS_SHOWN = 24; // столько точек попадания уходит в событие удара (эффекты рисуют по ним молнии и копья)

export function initUlt(pl) {
  pl.ult = 0;
  pl.ultCap = ULT.burst;
  pl.ultActive = null;
  pl.ultGuard = 0;
  pl.ultCount = 0;
  pl.ultQueued = false; // команда принята, ульта пойдёт в начале следующего шага (события шага видят её)
}

/** Готова ли ульта игрока (шкала полная, не идёт другая, жив, у героя есть ульта). */
export function ultReady(sim, pl) {
  return !pl.dead && !pl.ultActive && !pl.ultQueued && pl.ult >= ULT.need && !!ultFor(pl.hero) && sim.state === 'running';
}

/** Доля шкалы 0..1. */
export function ultFraction(pl) {
  return Math.max(0, Math.min(1, (pl.ult || 0) / ULT.need));
}

// Стадия наряда по HP (как render/world.js _clothKey): 0 целый, 1 ≤ light, 2 ≤ heavy.
export function clothStage(pl) {
  const r = pl.maxHp > 0 ? pl.hp / pl.maxHp : 1;
  const C = FX.clothDamage;
  return r <= C.heavy ? 2 : r <= C.light ? 1 : 0;
}

// Начислить очки шкалы с потолком набора (ultCap копится по ULT.rate в секунду).
export function addUlt(sim, pl, pts) {
  if (!pl || pl.dead || pl.ultActive || !(pts > 0) || pl.ult >= ULT.need) return;
  const got = Math.min(pts, pl.ultCap);
  if (!(got > 0)) return;
  pl.ultCap -= got;
  pl.ult = Math.min(ULT.need, pl.ult + got);
  if (pl.ult >= ULT.need) sim.events.push({ type: 'ultReady', player: pl.id });
}

// Очки за убийство (игрок, чей удар добил).
export function ultOnKill(sim, e) {
  const pl = sim.players[e.lastBy || 0];
  if (!pl) return;
  addUlt(sim, pl, e.boss ? ULT.perBoss : e.elite ? ULT.perElite : ULT.perKill);
}

// Очки за полученный урон (после сопротивления), в процентах максимума HP.
export function ultOnHurt(sim, pl, amount) {
  if (pl.maxHp > 0) addUlt(sim, pl, (amount / pl.maxHp) * 100 * ULT.perHpPct);
}

/**
 * Ульта игрока who: команда (клавиша, lockstep). Сама ульта стартует в начале следующего шага сима: шаг очищает
 * sim.events, и событие ultFire, пущенное вне шага, никто бы не увидел. false — не готова.
 */
export function fireUlt(sim, who = 0) {
  const pl = sim.players[who];
  if (!pl || !ultReady(sim, pl)) return false;
  pl.ultQueued = true;
  return true;
}

function startUlt(sim, pl) {
  pl.ultQueued = false;
  if (pl.dead || pl.ultActive || pl.ult < ULT.need) return;
  const def = ultFor(pl.hero);
  pl.ult = 0;
  pl.ultCount++;
  pl.ultActive = { def, t: 0, done: 0 };
  pl.ultGuard = def.duration + ULT.guardTail;
  sim.events.push({ type: 'ultFire', player: pl.id, hero: pl.hero, stage: clothStage(pl), n: pl.ultCount });
}

// Урон одного удара ульты: база × стат × уровень × доля.
export function ultHitDamage(sim, pl, def) {
  const st = pl.stats[def.dmgType] ?? 1;
  return ULT.base * st * (1 + ULT.perLevel * (sim.player.level - 1)) * def.mul;
}

// Враги в области удара: на экране (вокруг центра вида) или в радиусе r от героини (whirl).
function inReach(sim, e, pl, r) {
  if (r > 0) {
    const dx = e.x - pl.x;
    const dy = e.y - pl.y;
    return dx * dx + dy * dy <= r * r;
  }
  return Math.abs(e.x - sim.view.x) <= ULT.reach.x && Math.abs(e.y - sim.view.y) <= ULT.reach.y;
}

function wave(sim, pl, def, n, r) {
  const dmg = ultHitDamage(sim, pl, def);
  const targets = [];
  const list = sim.enemies;
  // копия: удар может убить врага и запустить спавн (орда у сундука элиты), список растёт
  const hit = [];
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.dead && inReach(sim, e, pl, r)) hit.push(e);
  }
  for (const e of hit) {
    if (e.dead) continue;
    if (targets.length < TARGETS_SHOWN) targets.push(Math.round(e.x), Math.round(e.y));
    const amount = e.boss ? dmg * ULT.bossMul : dmg;
    const kb = def.knockback || 0;
    sim.damageEnemy(e, amount, def.id, kb, pl.x, pl.y, pl, 'ult', def.status || null);
    if (def.pin && !e.dead) applyRoot(e, sim, def.pin);
  }
  sim.events.push({ type: 'ultWave', player: pl.id, kind: def.kind, n, hits: def.hits,
    x: Math.round(pl.x), y: Math.round(pl.y), r: Math.round(r), targets });
}

// Когда удар k (0..hits-1) ульты: slam — через delay, остальные — равномерно, первый сразу.
function waveAt(def, k) {
  if (def.kind === 'slam') return def.delay || 0;
  return (k * def.duration) / def.hits;
}

function whirlRadius(def, t) {
  const far = Math.hypot(ULT.reach.x, ULT.reach.y);
  return def.r0 + (far - def.r0) * Math.min(1, t / def.grow);
}

/** Шаг ульт всех игроков (после оружия). */
export function updateUlts(sim, dt) {
  for (const pl of sim.players) {
    if (pl.ultGuard > 0) pl.ultGuard -= dt;
    if (pl.ultCap < ULT.burst) pl.ultCap = Math.min(ULT.burst, pl.ultCap + ULT.rate * dt);
    if (pl.ultQueued) startUlt(sim, pl);
    const a = pl.ultActive;
    if (!a) continue;
    if (pl.dead) { pl.ultActive = null; continue; }
    a.t += dt;
    const def = a.def;
    while (a.done < def.hits && a.t >= waveAt(def, a.done)) {
      const r = def.kind === 'whirl' ? whirlRadius(def, a.t) : 0;
      wave(sim, pl, def, a.done, r);
      a.done++;
    }
    if (a.t >= def.duration && a.done >= def.hits) {
      pl.ultActive = null;
      sim.events.push({ type: 'ultEnd', player: pl.id });
    }
  }
}

/** Множитель скорости героини от ульты (вихрь Нур). */
export function ultSpeedMul(pl) {
  const a = pl.ultActive;
  return a && a.def.speedMul ? a.def.speedMul : 1;
}
