// Audio test: every music track and sound effect loads, the menu plays its own music, a run switches to the
// run music, and a boss crossfades to the boss theme and back once it dies. Requests that leave the local
// server are blocked, as in the smoke test.
import { test, expect } from '@playwright/test';

test('menu, run and boss music switch, all audio loads', async ({ page, baseURL }) => {
  const problems = [];
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => { if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`); });
  const local = new URL(baseURL).origin;
  await page.route('**/*', (route) => (route.request().url().startsWith(local) ? route.continue() : route.abort()));

  const state = () => page.evaluate(() => window.__game && window.__game.debug());
  // The music track at full fade (the one that should be heard), and every music track that is still playing.
  const music = () => page.evaluate(() => {
    const snd = window.__game.game.sound;
    const playing = snd.getAllPlaying().filter((s) => s.key.startsWith('music_'));
    const max = Math.max(0, ...playing.map((s) => s.volume));
    return { loudest: playing.find((s) => s.volume === max && max > 0)?.key || '', keys: playing.map((s) => s.key) };
  });

  await page.goto('index.html');
  await expect.poll(async () => (await state())?.scene, { timeout: 30_000 }).toBe('Menu');
  await page.mouse.click(5, 5); // a gesture unlocks Web Audio
  await expect.poll(async () => (await music()).loudest, { message: 'menu music', timeout: 10_000 }).toBe('music_menu');

  // run and boss tracks load in the background from the menu
  const cached = () => page.evaluate(() => {
    const c = window.__game.game.cache.audio;
    return ['music_menu', 'music_run', 'music_boss'].filter((k) => c.exists(k));
  });
  await expect.poll(cached, { message: 'music loaded', timeout: 20_000 }).toHaveLength(3);
  const sfx = await page.evaluate(async () => {
    const { SFX_NAMES } = await import('./src/audio/sfx.js');
    return SFX_NAMES.filter((n) => !window.__game.game.cache.audio.exists(`sfx_${n}`));
  });
  expect(sfx, 'sound effects that failed to load').toEqual([]);

  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    if ((await state())?.scenes.includes('Game')) break;
  }
  await expect.poll(async () => (await state())?.state, { timeout: 15_000 }).toBe('running');
  await page.evaluate(() => window.__game.god(true));
  await expect.poll(async () => (await music()).loudest, { message: 'run music', timeout: 10_000 }).toBe('music_run');
  await expect.poll(async () => (await music()).keys, { message: 'menu music faded out', timeout: 10_000 })
    .not.toContain('music_menu');

  await page.evaluate(() => window.__game.game.scene.getScene('Game').sim.spawnBoss('kitsune_empress'));
  await expect.poll(async () => (await music()).loudest, { message: 'boss music', timeout: 10_000 }).toBe('music_boss');

  await page.evaluate(() => { const b = window.__game.game.scene.getScene('Game').sim.boss; b.hp = 0; b.dead = true; });
  await expect.poll(async () => (await music()).loudest, { message: 'back to run music', timeout: 10_000 }).toBe('music_run');

  expect((await state()).errors, 'errors recorded by the game').toEqual([]);
  expect(problems, 'page errors and console errors').toEqual([]);
});
