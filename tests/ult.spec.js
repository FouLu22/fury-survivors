// Ultimates (src/data/ultimates.js, src/core/ultimate.js, src/scenes/Ult.js): for every heroine a full meter and
// Space open the full cutscene with her art, any key skips it, the ultimate fires and damages enemies on screen;
// the second ultimate of the run plays the short cutscene, and with the setting Off no cutscene opens at all.
import { test, expect } from '@playwright/test';

const SETTINGS_KEY = 'fury-survivors.settings.v2';
const HEROES = { mage: 'Vesper', heroine: 'Kaia', knight: 'Odessa', dancer: 'Noor' };
const LIVE = { mage: true, heroine: true, knight: true, dancer: true };
const ULT_IDS = { mage: 'ult_mage', heroine: 'ult_heroine', knight: 'ult_knight', dancer: 'ult_dancer' };

const state = (page) => page.evaluate(() => window.__game && window.__game.debug());

// Ult scene: open?, mode, whether the pose and eyes were drawn, whether the pose is the animated shader.
const ult = (page) => page.evaluate(() => {
  const g = window.__game.game;
  const s = g.scene.getScene('Ult');
  return { open: g.scene.isActive('Ult') && !s.closed, mode: s.mode || null, pose: !!s.pose, eyes: !!s.eyes,
    live: !!s.poseRig };
});

async function boot(page, baseURL, hero, extra = {}) {
  const problems = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`); });
  const local = new URL(baseURL).origin;
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(local) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
    return route.abort('blockedbyclient');
  });
  await page.addInitScript(([key, settings]) => {
    localStorage.setItem(key, JSON.stringify(settings));
  }, [SETTINGS_KEY, { hero, music: 0, sfx: 0, ...extra }]);
  await page.goto('index.html');
  await expect.poll(() => state(page).then((s) => s?.scene), { timeout: 30_000 }).toBe('Menu');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if ((await state(page))?.scenes.includes('Game')) break;
  }
  await expect.poll(() => state(page).then((s) => s?.state), { timeout: 15_000 }).toBe('running');
  // intro scene (if this save has not seen it) is closed; Story tests cover it
  if ((await state(page)).scenes.includes('Story')) {
    await page.keyboard.press('Escape');
    await expect.poll(() => state(page).then((s) => s.scenes.includes('Story')), { timeout: 10_000 }).toBe(false);
  }
  await page.evaluate(() => {
    window.__game.god(true);
    // no level-up screens in the way, and a crowd on screen to hit
    const sim = window.__game.game.scene.getScene('Game').sim;
    sim.player.xpNext = 1e9;
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * Math.PI * 2;
      sim.spawnEnemy('slime', sim.player.x + Math.cos(a) * 120, sim.player.y + Math.sin(a) * 80, false);
    }
  });
  return problems;
}

async function fire(page) {
  await page.evaluate(() => window.__game.fillUlt());
  await page.waitForTimeout(150);
  await page.keyboard.press('Space');
}

for (const [HERO, NAME] of Object.entries(HEROES)) {
  test(`${NAME}: full cutscene, skip with any key, ultimate fires, second one is short`, async ({ page, baseURL }) => {
    const problems = await boot(page, baseURL, HERO);
    await fire(page);
    await expect.poll(() => ult(page).then((u) => u.open), { message: 'cutscene opens', timeout: 5_000 }).toBe(true);
    const u = await ult(page);
    expect(u.mode).toBe('full');
    expect(u.pose, 'pose art drawn').toBe(true);
    expect(u.eyes, 'eye close-up drawn').toBe(true);
    // heroines with a motion rig (data/ult-motion.js) get the animated pose under WebGL
    expect(u.live, 'animated pose').toBe(HERO in LIVE);
    // the game waits under the cutscene
    expect(await page.evaluate(() => window.__game.game.scene.isPaused('Game'))).toBe(true);
    await page.waitForTimeout(400);
    await page.keyboard.press('KeyK'); // any key
    await expect.poll(() => ult(page).then((x) => x.open), { message: 'cutscene closes', timeout: 3_000 }).toBe(false);
    await expect.poll(() => state(page).then((s) => s.ult.casts), { message: 'ultimate fires', timeout: 3_000 }).toBe(1);
    await expect.poll(() => page.evaluate((id) => {
      const p = window.__game.game.scene.getScene('Game').sim.player;
      return Math.round(p.damageByWeapon[id] || 0);
    }, ULT_IDS[HERO]), { message: 'ultimate deals damage', timeout: 4_000 }).toBeGreaterThan(0);
    await expect.poll(() => state(page).then((s) => s.ult.active), { timeout: 5_000 }).toBe(false);

    await fire(page);
    await expect.poll(() => ult(page).then((x) => (x.open ? x.mode : null)), { message: 'second is short', timeout: 5_000 })
        .toBe('short');
    await expect.poll(() => state(page).then((s) => s.ult.casts), { timeout: 5_000 }).toBe(2);

    const s = await state(page);
    expect(s.errors, 'errors recorded by the game').toEqual([]);
    expect(problems, 'page errors and console errors').toEqual([]);
  });
}

test('setting Off: no cutscene, the ultimate fires at once', async ({ page, baseURL }) => {
  const problems = await boot(page, baseURL, 'mage', { ultCutscene: 'off' });
  await fire(page);
  await expect.poll(() => state(page).then((s) => s.ult.casts), { timeout: 3_000 }).toBe(1);
  expect((await ult(page)).open).toBe(false);
  expect((await state(page)).errors).toEqual([]);
  expect(problems).toEqual([]);
});
