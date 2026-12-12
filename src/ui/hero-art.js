// Плавный арт героя (аниме-рисунок, не пиксели) в меню: full — во весь рост (выбор героя), bust — по пояс
// (уровень, итоги забега). Ключи текстур в HEROES[id].art, сами текстуры в manifest.js с smooth: true.
// У героя без арта ничего не рисуется.
// Исходник крупнее любого показа (1024×1536, 768×768). Под каждый размер на холсте он один раз плавно
// уменьшается в отдельную текстуру и рисуется 1:1, как иконки (ui/icons.js sizedTexture), но без порога альфы:
// мягкий край рисунка остаётся мягким. Пиксельный режим игры (main.js pixelArt) этот арт не задевает.
import { HEROES } from '../data/heroes.js';
import { RENDER_ZOOM } from '../data/constants.js';

/**
 * Ключ текстуры арта героя или null.
 * @param {string} heroId
 * @param {string} kind 'full' | 'bust'
 * @return {?string}
 */
export function heroArtKey(heroId, kind) {
  const def = HEROES[heroId];
  const key = def && def.art && def.art[kind];
  return key || null;
}

// fade: низ рисунка растворяется (арт по пояс посреди экрана, а не у его края, не обрывается ровной линией).
const FADE = 0.22;

function smoothTexture(scene, key, w, h, fade) {
  const id = `${key}@${w}x${h}${fade ? 'f' : ''}`;
  if (scene.textures.exists(id)) return id;
  const src = scene.textures.get(key).getSourceImage();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, w, h);
  if (fade) {
    const grad = g.createLinearGradient(0, h * (1 - FADE), 0, h);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = grad;
    g.fillRect(0, h * (1 - FADE), w, h * FADE);
    g.globalCompositeOperation = 'source-over';
  }
  const tex = scene.textures.addCanvas(id, canvas);
  tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return id;
}

/**
 * Арт героя, вписанный в maxW×maxH px мира, опора origin в точке (x, y). Нет арта — null.
 * @param {!Phaser.Scene} scene
 * @param {string} heroId
 * @param {string} kind 'full' | 'bust'
 * @param {{x: number, y: number, maxW: number, maxH: number, origin: (!Array<number>|undefined),
 *     fade: (boolean|undefined)}} o
 * @return {?Phaser.GameObjects.Image}
 */
export function addHeroArt(scene, heroId, kind, o) {
  const key = heroArtKey(heroId, kind);
  if (!key || !scene.textures.exists(key)) return null;
  const src = scene.textures.get(key).getSourceImage();
  const k = Math.min(o.maxW / src.width, o.maxH / src.height);
  const w = Math.max(1, Math.round(src.width * k * RENDER_ZOOM));
  const h = Math.max(1, Math.round(src.height * k * RENDER_ZOOM));
  const [ox, oy] = o.origin || [0.5, 0.5];
  return scene.add.image(o.x, o.y, smoothTexture(scene, key, w, h, !!o.fade)).setOrigin(ox, oy).setScale(1 / RENDER_ZOOM);
}
