// Какие сюжетные сцены (src/data/story.js) уже показаны: отметки в кодексе (codex.story), поэтому они
// переживают перезагрузку, уходят в резервную копию и восстанавливаются вместе с ним по id.
import { STORY, storyId } from '../data/story.js';
import { getCodex, saveCodex } from './codex.js';

/** @return {boolean} сцена уже показывалась на этом сохранении */
export function storySeen(id) {
  return !!getCodex().story[id];
}

/** Отметить сцену показанной (неизвестный id игнорируется). */
export function markStorySeen(id) {
  if (!Object.prototype.hasOwnProperty.call(STORY, id)) return;
  const c = getCodex();
  if (c.story[id]) return;
  c.story[id] = 1;
  saveCodex();
}

/**
 * Сцену героини этого вида, если её ещё не показывали, иначе null.
 * @param {string} hero id героя (data/heroes.js)
 * @param {string} kind 'intro' | 'victory' | 'boss.<bossId>'
 * @return {?string}
 */
export function pendingStory(hero, kind) {
  const id = storyId(hero, kind);
  return id && !storySeen(id) ? id : null;
}
