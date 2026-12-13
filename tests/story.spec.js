// Story scenes (src/data/story.js, src/scenes/Story.js): the intro plays before a heroine's first run and only
// once per save, a boss line plays the first time she meets each boss, the victory scene plays before the
// results screen, the codex Story tab replays what has been seen, and every scene's text fits its box.
import { test, expect } from '@playwright/test';

const SETTINGS_KEY = 'fury-survivors.settings.v2';

async function boot(page, baseURL, hero) {
  const problems = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`); });
  const local = new URL(baseURL).origin;
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(local) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    return route.abort('blockedbyclient');
  });
  await page.addInitScript(([key, h]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ hero: h }));
  }, [SETTINGS_KEY, hero]);
  await page.goto('index.html');
  await expect.poll(() => state(page).then((s) => s?.scene), { timeout: 30_000 }).toBe('Menu');
  return problems;
}

const state = (page) => page.evaluate(() => window.__game && window.__game.debug());

// Story scene: open?, its id and the line shown.
const story = (page) => page.evaluate(() => {
  const g = window.__game.game;
  const s = g.scene.getScene('Story');
  return { open: g.scene.isActive('Story') && !s.closed, id: s.opts && s.opts.id, line: s.lineIdx };
});

// Menu: Play -> difficulty -> hero; picking the hero starts the run.
async function startRun(page) {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
  }
  await expect.poll(() => state(page).then((s) => s.state), { timeout: 15_000 }).toBe('running');
}

async function waitStory(page, id) {
  await expect.poll(() => story(page).then((s) => (s.open ? s.id : null)), { message: `${id} opens`, timeout: 10_000 }).toBe(id);
}

async function waitClosed(page) {
  await expect.poll(() => story(page).then((s) => s.open), { message: 'story closes', timeout: 10_000 }).toBe(false);
}

test('intro plays once per save, boss and victory scenes play, codex replays them', async ({ page, baseURL }) => {
  const problems = await boot(page, baseURL, 'heroine');
  await startRun(page);

  // Intro: read it through with Enter (first press finishes the typing, the second goes on).
  await waitStory(page, 'heroine.intro');
  let presses = 0;
  while ((await story(page)).open && presses < 40) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(80);
    presses++;
  }
  await waitClosed(page);
  expect(presses, 'intro took more than one press per line').toBeGreaterThan(5);
  await expect.poll(() => page.evaluate(() => window.__game.game.scene.isActive('Game'))).toBe(true);

  // Boss arrives: her line plays over the paused run; skip it with Esc.
  // (spawned from outside a tick, so the scene is handed the spawn event the way a tick would hand it over)
  await page.evaluate(() => {
    const gs = window.__game.game.scene.getScene('Game');
    gs.sim.events.length = 0;
    gs.sim.spawnBoss('kitsune_empress');
    gs.handleEvents(gs.sim.events);
  });
  // a level-up that comes first goes before the scene: take a card
  for (let i = 0; i < 20 && !(await story(page)).open; i++) {
    if ((await state(page)).overlays.some((o) => o.key === 'LevelUp' && o.active)) await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
  }
  await waitStory(page, 'heroine.boss.kitsune_empress');
  expect(await page.evaluate(() => window.__game.game.scene.isPaused('Game')), 'run is paused under the scene').toBe(true);
  await page.keyboard.press('Escape');
  await waitClosed(page);
  await expect.poll(() => page.evaluate(() => window.__game.game.scene.isActive('Game'))).toBe(true);
  expect((await state(page)).overlays.find((o) => o.key === 'Pause').active, 'Esc did not also pause the run').toBe(false);

  // Victory: the scene plays first, then the results screen.
  await page.evaluate(() => window.__game.game.scene.getScene('Game').sim._win());
  await waitStory(page, 'heroine.victory');
  expect((await state(page)).scenes.includes('Victory'), 'results wait for the scene').toBe(false);
  await page.keyboard.press('Escape');
  await waitClosed(page);
  await expect.poll(() => state(page).then((s) => s.scenes.includes('Victory')), { timeout: 10_000 }).toBe(true);

  // A second run with the same heroine starts with no intro.
  await page.evaluate(() => {
    const g = window.__game.game;
    g.scene.stop('Victory');
    g.scene.stop('Game');
    g.scene.start('Menu');
  });
  await expect.poll(() => state(page).then((s) => s.scene)).toBe('Menu');
  await startRun(page);
  await page.waitForTimeout(1500);
  expect((await story(page)).open, 'intro does not play twice').toBe(false);

  // The seen scenes survive a reload (they live in the codex) and the codex Story tab replays them.
  await page.evaluate(() => {
    const g = window.__game.game;
    g.scene.stop('Game');
    g.scene.start('Codex', { from: 'Menu' });
  });
  await expect.poll(() => state(page).then((s) => s.scene)).toBe('Codex');
  await page.reload();
  await expect.poll(() => state(page).then((s) => s.scene), { timeout: 30_000 }).toBe('Menu');
  await page.evaluate(() => window.__game.game.scene.start('Codex', { from: 'Menu' }));
  await expect.poll(() => state(page).then((s) => s.scene)).toBe('Codex');
  const tab = await page.evaluate(() => {
    const c = window.__game.game.scene.getScene('Codex');
    c.setTab('story');
    const items = Object.fromEntries(c.nav.items.filter((it) => it.key && it.key.startsWith('story:'))
        .map((it) => [it.key.slice(6), !it.disabled]));
    return items;
  });
  expect(Object.keys(tab).length, 'one button per scene').toBe(24);
  expect(Object.entries(tab).filter(([, on]) => on).map(([id]) => id).sort())
      .toEqual(['heroine.boss.kitsune_empress', 'heroine.intro', 'heroine.victory']);
  await page.evaluate(() => {
    const c = window.__game.game.scene.getScene('Codex');
    c.nav.items.find((it) => it.key === 'story:heroine.intro').onSelect();
  });
  await waitStory(page, 'heroine.intro');
  await page.keyboard.press('Escape');
  await waitClosed(page);
  await page.waitForTimeout(300);
  expect((await state(page)).scene, 'Esc closes the replay, not the codex').toBe('Codex');

  expect((await state(page)).errors).toEqual([]);
  expect(problems).toEqual([]);
});

test('every scene opens, its text fits the box, and it reads to the end', async ({ page, baseURL }) => {
  const problems = await boot(page, baseURL, 'mage');
  const ids = await page.evaluate(async () => Object.keys((await import('./src/data/story.js')).STORY));
  expect(ids.length).toBe(24);
  for (const id of ids) {
    await page.evaluate((sid) => window.__game.game.scene.run('Story', { id: sid, replay: true }), id);
    await waitStory(page, id);
    const res = await page.evaluate(() => {
      const s = window.__game.game.scene.getScene('Story');
      const out = [];
      for (let i = 0; i < 20 && !s.closed; i++) {
        s.advance(); // finish typing
        out.push({ key: s.def.lines[s.lineIdx].key, h: s.textBody.height, text: s.textBody.text });
        s.advance(); // next line or close
      }
      return { lines: out, closed: s.closed };
    });
    expect(res.closed, `${id} reaches its end`).toBe(true);
    for (const l of res.lines) {
      expect(l.text.startsWith('story.'), `${l.key} has text`).toBe(false);
      expect(l.h, `${l.key} fits the text box`).toBeLessThan(62);
    }
    await waitClosed(page);
  }
  expect((await state(page)).errors).toEqual([]);
  expect(problems).toEqual([]);
});

test('a run started from a prepared sim opens no scenes', async ({ page, baseURL }) => {
  // Scenes play only in the player's own solo run: not in co-op (same gate in Game.create, not covered here
  // because co-op needs two browsers) and not in a prepared sim (playtests, screenshots).
  const problems = await boot(page, baseURL, 'knight');
  await page.evaluate(async () => {
    const { createSim } = await import('./src/core/sim.js');
    const sim = createSim({ hero: 'knight', stage: 'forest', seed: 1, lootScreen: true });
    const g = window.__game.game;
    g.scene.stop('Menu');
    g.scene.start('Game', { sim });
  });
  await expect.poll(() => state(page).then((s) => s.state), { timeout: 15_000 }).toBe('running');
  await page.waitForTimeout(1000);
  expect((await story(page)).open).toBe(false);
  expect((await state(page)).errors).toEqual([]);
  expect(problems).toEqual([]);
});
