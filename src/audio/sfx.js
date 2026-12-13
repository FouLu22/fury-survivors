// Звук: эффекты, музыка, маппинг событий sim на звуки. Громкости берутся из ui/settings.js.
import { getVolume } from '../ui/settings.js';
import { AUDIO } from '../data/constants.js';

export const SFX_NAMES = [
  'hit', 'crit', 'kill', 'kill_elite', 'player_hurt', 'pickup_xp', 'pickup_food', 'levelup', 'chest',
  'ui_move', 'ui_select', 'ui_back', 'boss_spawn', 'gameover', 'victory', 'weapon_fire', 'cloth_tear',
  'ult_cutin', 'ult_fire',
];

const PER_SOUND_LIMIT = 4;   // одновременно одного звука
const TOTAL_LIMIT = 16;      // одновременно всего
const MIN_GAP = { hit: 40, weapon_fire: 70, pickup_xp: 30, kill: 30 }; // мс между запусками
const DETUNE = 120;          // центы, случайный разброс +-
const NO_DETUNE = new Set(['levelup', 'cloth_tear', 'chest', 'gameover', 'victory', 'boss_spawn', 'ui_move', 'ui_select', 'ui_back']);

let game = null;
const active = [];           // { name, end } для лимитов
const lastPlay = {};

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function initAudio(g) {
  if (game) return;
  game = g;
}

// Подключить звуки в preload Boot.
export function preloadAudio(scene) {
  for (const n of SFX_NAMES) scene.load.audio(`sfx_${n}`, `assets/audio/sfx/${n}.wav`);
  scene.load.audio(MUSIC.menu.key, musicUrls(MUSIC.menu.file));
}

export function playSfx(scene, name, opts = {}) {
  const mgr = (scene && scene.sound) || (game && game.sound);
  if (!mgr) return;
  const key = `sfx_${name}`;
  if (scene && scene.cache && !scene.cache.audio.exists(key)) return;
  const t = now();
  if (MIN_GAP[name] && t - (lastPlay[name] || 0) < MIN_GAP[name]) return;
  for (let i = active.length - 1; i >= 0; i--) if (active[i].end <= t) active.splice(i, 1);
  if (active.length >= TOTAL_LIMIT) return;
  let same = 0;
  for (const a of active) if (a.name === name) same++;
  if (same >= PER_SOUND_LIMIT) return;
  lastPlay[name] = t;

  const vol = (opts.volume ?? 1) * getVolume('sfx') * AUDIO.gain;
  if (vol <= 0) return;
  const detune = opts.detune ?? (NO_DETUNE.has(name) ? 0 : (Math.random() * 2 - 1) * DETUNE);
  const sound = mgr.add(key, { volume: vol, detune });
  sound.once('complete', () => sound.destroy());
  sound.play();
  active.push({ name, end: t + 1200 });
}

// Маппинг событий sim.events на звуки. Звать раз за кадр после sim.step.
export function handleSimEvents(scene, events) {
  for (const e of events) {
    switch (e.type) {
      case 'hit': playSfx(scene, e.crit ? 'crit' : 'hit', { volume: e.crit ? 0.9 : 0.6 }); break;
      case 'kill': playSfx(scene, e.elite || e.boss ? 'kill_elite' : 'kill', { volume: 0.7 }); break;
      case 'playerHurt': playSfx(scene, 'player_hurt'); break;
      case 'pickup': if (e.kind !== 'chest') playSfx(scene, e.kind === 'xp' ? 'pickup_xp' : 'pickup_food', { volume: e.kind === 'xp' ? 0.6 : 0.9 }); break; // звук сундука даёт событие chest
      case 'levelup': playSfx(scene, 'levelup', { volume: 1.6 }); break;
      case 'chest': playSfx(scene, 'chest'); break;
      case 'bossSpawn': playSfx(scene, 'boss_spawn'); break;
      case 'bossRage': playSfx(scene, 'boss_spawn', { detune: -300 }); break;
      case 'gameover': playSfx(scene, 'gameover', { volume: 1.5 }); break;
      case 'victory': playSfx(scene, 'victory'); break;
      case 'overtime': playSfx(scene, 'boss_spawn'); break;
      case 'weaponFire': playSfx(scene, 'weapon_fire', { volume: 0.5 }); break;
      default: break;
    }
  }
}

// Музыка: menu — в меню и его экранах, run — в забеге, boss — пока жив босс (кроссфейд с run).
// Треки — CC0, список и лицензии в assets/audio/CREDITS.md. ogg (Vorbis, бесшовная петля) с запасным mp3 для
// браузеров без Vorbis; Phaser берёт первый, который умеет устройство. menu грузится в Boot, run и boss —
// фоном из меню (loadMusic), чтобы не тормозить первый экран.
// gain выравнивает громкость треков между собой (menu мастерили тише остальных).
export const MUSIC = {
  menu: { key: 'music_menu', file: 'menu', gain: 2 },
  run: { key: 'music_run', file: 'run', gain: 1 },
  boss: { key: 'music_boss', file: 'boss', gain: 1 },
};

const musicUrls = (file) => [`assets/audio/music/${file}.ogg`, `assets/audio/music/${file}.mp3`];

// Затухания идут по таймеру страницы, а не твину сцены: сцена Game на экране итогов стоит на паузе.
// tracks: имя → { sound, fade 0..1, target 0..1, speed (доля в секунду) }; want — что должно звучать.
const tracks = {};
let want = null;
let fadeTimer = null;
let lastTick = 0;

function trackVolume(name) {
  const tr = tracks[name];
  return getVolume('music') * AUDIO.musicGain * MUSIC[name].gain * (tr ? tr.fade : 0);
}

function tick() {
  const t = Date.now();
  const dt = Math.min(0.25, (t - lastTick) / 1000);
  lastTick = t;
  let moving = false;
  for (const name of Object.keys(tracks)) {
    const tr = tracks[name];
    const d = tr.target - tr.fade;
    const step = tr.speed * dt;
    tr.fade = Math.abs(d) <= step ? tr.target : tr.fade + Math.sign(d) * step;
    if (tr.fade === 0 && tr.target === 0) { dropTrack(name); continue; }
    if (tr.fade !== tr.target) moving = true;
  }
  applyVolumes();
  if (!moving) { clearInterval(fadeTimer); fadeTimer = null; }
}

function runFades() {
  if (fadeTimer) return;
  lastTick = Date.now();
  fadeTimer = setInterval(tick, 50);
}

function dropTrack(name) {
  const tr = tracks[name];
  if (!tr) return;
  delete tracks[name];
  if (tr.sound) { tr.sound.stop(); tr.sound.destroy(); }
}

function startTrack(scene, name) {
  const mgr = (scene && scene.sound) || (game && game.sound);
  const cache = (scene && scene.cache) || (game && game.cache);
  if (!mgr || !cache || !cache.audio.exists(MUSIC[name].key)) return false;
  const sound = mgr.add(MUSIC[name].key, { loop: true, volume: 0 });
  tracks[name] = { sound, fade: 0, target: 1, speed: 1 / Math.max(0.05, AUDIO.fadeIn) };
  sound.play();
  return true;
}

// Сделать name единственной звучащей музыкой: остальные затухают, name нарастает с начала трека (или с
// того места, где он затихал, если ещё не умолк). Трек ещё не загружен — заиграет, когда загрузится.
export function playMusic(scene, name) {
  if (!MUSIC[name]) return;
  if (want === name && tracks[name] && tracks[name].target === 1) return;
  want = name;
  for (const other of Object.keys(tracks)) {
    if (other === name) continue;
    tracks[other].target = 0;
    tracks[other].speed = 1 / Math.max(0.05, AUDIO.crossfade);
  }
  const tr = tracks[name];
  if (tr) { tr.target = 1; tr.speed = 1 / Math.max(0.05, AUDIO.crossfade); }
  else startTrack(scene, name);
  runFades();
}

// Фоновая загрузка треков забега (зовёт меню). Если пока грузилось, музыку уже попросили, — включить её.
export function loadMusic(scene, names = ['run', 'boss']) {
  if (!scene || !scene.load || !scene.cache) return;
  const missing = names.filter((n) => MUSIC[n] && !scene.cache.audio.exists(MUSIC[n].key));
  if (!missing.length) return;
  for (const n of missing) scene.load.audio(MUSIC[n].key, musicUrls(MUSIC[n].file));
  scene.load.once('complete', () => {
    if (want && !tracks[want] && missing.includes(want)) { startTrack(scene, want); runFades(); }
  });
  scene.load.start();
}

// Совместимость: старт забега = музыка run.
export function startMusic(scene) {
  playMusic(scene, 'run');
}

export function fadeOutMusic() {
  want = null;
  for (const tr of Object.values(tracks)) { tr.target = 0; tr.speed = 1 / Math.max(0.05, AUDIO.fadeOut); }
  runFades();
}

export function stopMusic() {
  want = null;
  clearInterval(fadeTimer);
  fadeTimer = null;
  for (const name of Object.keys(tracks)) dropTrack(name);
}

// Применить текущие громкости (вызывается слайдером и затуханием).
export function applyVolumes() {
  for (const name of Object.keys(tracks)) {
    const s = tracks[name].sound;
    if (s && s.manager) s.setVolume(trackVolume(name));
  }
}
