// Сюжетные сцены в духе визуальной новеллы: бюст героини (PixAI-арт из HEROES[id].art.bust), табличка с
// именем и текст внизу экрана. Показ — сцена Story (src/scenes/Story.js), отметки «уже видел» — в кодексе
// (src/services/story.js), повтор — вкладка Story в кодексе. Весь текст в i18n (src/i18n/en-story.js).
//
// На каждую героиню:
//   <hero>.intro            — перед первым соло-забегом этой героиней;
//   <hero>.boss.<bossId>    — при первой встрече с боссом: реплика босса story.boss.<bossId>, ответ героини;
//   <hero>.victory          — при первой победе, перед экраном итогов.
// Каждая сцена показывается один раз на сохранение. В коопе сцены не показываются.
//
// Строки: story.<hero>.intro.<n> и story.<hero>.victory.<n> с 1; число строк — в STORY_LINES.
import { HEROES } from './heroes.js';

// Боссы со своей сценой, в порядке появления (5:00, 10:00, 15:00, Жница в овертайме).
export const STORY_BOSSES = ['kitsune_empress', 'harpy_queen', 'dryad_queen', 'reaper'];

// Сколько строк в интро и победе у каждой героини (ключи i18n идут подряд с 1).
export const STORY_LINES = {
  mage: { intro: 6, victory: 5 },
  heroine: { intro: 5, victory: 5 },
  knight: { intro: 5, victory: 5 },
  dancer: { intro: 5, victory: 5 },
};

// Порядок сцен одной героини (строка вкладки Story в кодексе).
export const STORY_KINDS = ['intro', ...STORY_BOSSES.map((b) => `boss.${b}`), 'victory'];

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

function heroScenes(hero) {
  const n = STORY_LINES[hero] || { intro: 0, victory: 0 };
  const out = {};
  out[`${hero}.intro`] = {
    hero, kind: 'intro',
    lines: range(n.intro).map((i) => ({ speaker: hero, key: `story.${hero}.intro.${i}` })),
  };
  for (const boss of STORY_BOSSES) {
    out[`${hero}.boss.${boss}`] = {
      hero, kind: `boss.${boss}`, boss,
      lines: [
        { speaker: 'boss', boss, key: `story.boss.${boss}` },
        { speaker: hero, key: `story.${hero}.boss.${boss}` },
      ],
    };
  }
  out[`${hero}.victory`] = {
    hero, kind: 'victory',
    lines: range(n.victory).map((i) => ({ speaker: hero, key: `story.${hero}.victory.${i}` })),
  };
  return out;
}

// id сцены -> { hero, kind, boss?, lines: [{ speaker: heroId | 'boss', boss?, key }] }
export const STORY = Object.assign({}, ...Object.keys(STORY_LINES).filter((h) => HEROES[h]).map(heroScenes));

/** id сцены по героине и виду ('intro' | 'victory' | 'boss.<id>'), или null, если такой нет. */
export function storyId(hero, kind) {
  const id = `${hero}.${kind}`;
  return Object.prototype.hasOwnProperty.call(STORY, id) ? id : null;
}

// Скорость печати текста, знаков в секунду.
export const STORY_UI = {
  charsPerSec: 55,
};
