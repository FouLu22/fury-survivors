// Smoke test: the game boots, a solo run starts through the real menu, and the run reaches its first level-up
// screen with no errors. Runs once per hero in HEROES below (Vesper, and the new Odessa and Noor).
//
// Every request that leaves the local server is blocked (and listed in the report), so the test never
// talks to Firebase, the TURN worker or anything else online, and still passes while those features are off.
import { test, expect } from '@playwright/test';

const HEROES = { mage: 'Vesper', knight: 'Odessa', dancer: 'Noor' };
const SETTINGS_KEY = 'fury-survivors.settings.v2';

for (const [HERO, NAME] of Object.entries(HEROES)) {
test(`boots, starts a run as ${NAME} and reaches level-up without errors`, async ({ page, baseURL }) => {
  const problems = [];
  const external = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`); });

  const local = new URL(baseURL).origin;
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(local) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    external.push(url);
    return route.abort('blockedbyclient');
  });

  // Pick the hero ahead of time so the hero picker opens focused on her card.
  await page.addInitScript(([key, hero]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ hero }));
  }, [SETTINGS_KEY, HERO]);

  const state = () => page.evaluate(() => window.__game && window.__game.debug());

  await page.goto('index.html');
  await expect.poll(async () => (await state())?.scene, { message: 'menu shows up', timeout: 30_000 }).toBe('Menu');

  // Menu: Play -> difficulty (Normal is focused) -> hero (the stored hero is focused); picking the hero starts the run.
  // Short pause between presses: each submenu is rebuilt on select.
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if ((await state())?.scenes.includes('Game')) break;
  }
  await expect.poll(async () => (await state())?.state, { message: 'run is running', timeout: 15_000 }).toBe('running');

  // A fresh save opens the heroine's intro scene over the run; skip it (tests/story.spec.js covers the scenes).
  await expect.poll(async () => (await state())?.scenes.includes('Story'), { message: 'intro scene opens', timeout: 10_000 }).toBe(true);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state())?.scenes.includes('Story'), { message: 'intro scene closes', timeout: 10_000 }).toBe(false);

  const hero = await page.evaluate(() => window.__game.game.scene.getScene('Game').sim.player.hero);
  expect(hero, `run started as ${NAME}`).toBe(HERO);

  // Keep her alive and walk in circles to collect XP gems until the level-up screen opens.
  await page.evaluate(() => window.__game.god(true));
  const dirs = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyA', 'KeyS'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyD', 'KeyW']];
  const deadline = Date.now() + 90_000;
  let reached = false;
  for (let i = 0; !reached && Date.now() < deadline; i++) {
    const keys = dirs[i % dirs.length];
    for (const k of keys) await page.keyboard.down(k);
    await page.waitForTimeout(600);
    for (const k of keys) await page.keyboard.up(k);
    const s = await state();
    reached = s.overlays.some((o) => o.key === 'LevelUp' && o.active);
    if (s.errors.length) break;
  }
  const s = await state();
  expect(reached, `level-up opened (level ${s.level}, kills ${s.kills}, time ${s.time})`).toBe(true);
  expect(s.weapons.length, `${NAME} has her starting weapon`).toBeGreaterThan(0);

  if (external.length) console.log(`blocked ${external.length} external request(s):\n  ${[...new Set(external)].join('\n  ')}`);
  expect(s.errors, 'errors recorded by the game').toEqual([]);
  expect(problems, 'page errors and console errors').toEqual([]);
});
}
