// The Ice Cutters v0.2.0 — headless render check: ice-house
// sign-board menu over the live lake, keyboard playthrough of
// lake I at par, named denials, lake III mid-play with cracked
// water, settings wiring, size sweep (1280x720 / 2560x1080 /
// 1080x2340) with screenshots for the eye.
import path from 'node:path';
import fs from 'node:fs';
import { launchGame, makeChecker, GAME_DIR } from './browser-harness.js';

const { check, summary } = makeChecker('render-check');
const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');

async function shotCheck(game, file) {
  const ok = await game.shot(file);
  const size = ok && fs.existsSync(file) ? fs.statSync(file).size : 0;
  check(`screenshot ${path.basename(file)} captured (${size} bytes)`, ok && size > 20000);
}

const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__ice.state());

try {
  await game.goto('?unlock=1');
  let s = await state();
  check('hook reports version 0.2.0', s.version === '0.2.0', s.version);
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('.title').isVisible());
  check('six lake cards', await page.locator('.lake-card').count() === 6);
  check('sealed rule chips on menu',
    await page.locator('#menu-chips .chip.sealed').count() === 3);
  await page.waitForTimeout(700);
  await shotCheck(game, path.join(SHOTS, 'menu-1280x720.png'));

  // Start lake I from its card; unload-empty denial named + free.
  await page.locator('.lake-card').first().click();
  await page.waitForTimeout(500);
  s = await state();
  check('lake I starts in play', s.screen === 'play' && s.level === 1, JSON.stringify(s));
  check('sealed chips in HUD', s.sealedChips === 3, String(s.sealedChips));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(200);
  s = await state();
  check('unload empty sled denied by name, no move spent',
    s.moves === 0 && /sled is empty/.test(s.readout), s.readout);
  await shotCheck(game, path.join(SHOTS, 'lake1-1280x720.png'));

  // Keyboard playthrough at par 11:
  // right, right, up, saw clear, wait, saw clear, down, saw, left, left, unload.
  for (const k of ['d', 'd', 'w', ' ', '.', ' ', 's', ' ']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(330);
  }
  s = await state();
  check('sled full of good ice after three cuts',
    s.sled === 3 && s.sledGood === 3 && s.moves === 8, JSON.stringify(s));
  check('cut holes opened water', s.water >= 3, String(s.water));
  await shotCheck(game, path.join(SHOTS, 'lake1-loaded-1280x720.png'));
  for (const k of ['a', 'a']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(330);
  }
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__ice.state().screen === 'win', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  s = await state();
  check('lake I hauled at par 11, rank S, win screen',
    s.screen === 'win' && s.moves === 11 && s.rank === 'S' && s.delivered === 3,
    JSON.stringify(s));
  check('win overlay visible', await page.locator('#win').isVisible());
  await shotCheck(game, path.join(SHOTS, 'win-1280x720.png'));

  // Next lake: saw with no block beside is denied; R restarts.
  await page.locator('#next-btn').click();
  await page.waitForTimeout(500);
  s = await state();
  check('lake II starts', s.screen === 'play' && s.level === 2, JSON.stringify(s));
  await page.keyboard.press(' ');
  await page.waitForTimeout(200);
  s = await state();
  check('saw with no block in reach denied by name, free',
    s.moves === 0 && /Too far/.test(s.readout), s.readout);
  await page.keyboard.press('w');
  await page.waitForTimeout(300);
  await page.keyboard.press('r');
  await page.waitForTimeout(300);
  s = await state();
  check('R restarts free', s.moves === 0 && s.level === 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lake2-1280x720.png'));

  // Pause + settings wiring.
  await page.keyboard.press('p');
  await page.waitForTimeout(250);
  check('pause overlay shows', await page.locator('#pause').isVisible());
  await page.locator('#resume-btn').click();
  await page.waitForTimeout(250);
  check('resume hides pause', !(await page.locator('#pause').isVisible()));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  check('Esc returns to sign-board', (await state()).screen === 'menu');
  await page.locator('#settings-btn').click();
  await page.waitForTimeout(250);
  check('settings overlay shows', await page.locator('#settings').isVisible());
  await page.locator('#set-shake').check();
  await page.locator('#set-flash').check();
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('ice-cutters-settings') || '{}'));
  check('settings persist (reduce shake + flashing)',
    saved.reduceShake === true && saved.reduceFlash === true, JSON.stringify(saved));
  await page.locator('#settings .close-btn').click();
  await page.waitForTimeout(250);

  // Lake III mid-play via deep link + hook actions: two cuts,
  // cracked thin cells become open water.
  await game.goto('?level=3&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('lake III deep link starts, par 24',
    s.screen === 'play' && s.level === 3 && s.par === 24, JSON.stringify(s));
  const acts = [
    { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: 0, dy: -1 },
    { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: 0, dy: -1 },
    { type: 'cut', block: 0 }, { type: 'wait' }, { type: 'cut', block: 1 },
    { type: 'move', dx: 0, dy: 1 },
  ];
  for (const a of acts) {
    await page.evaluate((action) => window.__ice.act(action), a);
    await page.waitForTimeout(330);
  }
  s = await state();
  check('lake III mid-play: two good aboard, cracks opened water',
    s.level === 3 && s.moves === 8 && s.status === 'playing' &&
    s.sledGood === 2 && s.water >= 2, JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lake3-1280x720.png'));

  // Lakes IV-VI deep links + lake VI solver line at par 36:
  // north arc, south arc, final pair beside the ice-house.
  for (const n of [4, 5]) {
    await game.goto(`?level=${n}&unlock=1`);
    await page.waitForTimeout(500);
    s = await state();
    check(`lake ${n} deep link starts in play`,
      s.screen === 'play' && s.level === n, JSON.stringify(s));
    await shotCheck(game, path.join(SHOTS, `lake${n}-1280x720.png`));
  }
  await game.goto('?level=6&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('lake VI deep link starts, par 36, quota 8',
    s.screen === 'play' && s.level === 6 && s.par === 36 && s.quota === 8,
    JSON.stringify(s));
  const mv = (dx, dy) => ({ type: 'move', dx, dy });
  const line6 = [mv(1, 0), mv(0, -1), { type: 'cut', block: 0 },
    mv(1, 0), mv(1, 0), { type: 'cut', block: 1 }, mv(1, 0),
    { type: 'wait' }, { type: 'cut', block: 2 }, mv(-1, 0),
    mv(-1, 0), mv(-1, 0), mv(-1, 0), mv(0, 1),
    { type: 'unload' }, mv(1, 0), mv(0, 1), mv(0, 1),
    { type: 'cut', block: 3 }, mv(1, 0), mv(1, 0),
    { type: 'cut', block: 4 }, mv(1, 0), { type: 'cut', block: 5 },
    mv(-1, 0), mv(-1, 0), mv(-1, 0), mv(0, -1), mv(0, -1),
    mv(-1, 0), { type: 'unload' }];
  for (const a of line6) {
    await page.evaluate((action) => window.__ice.act(action), a);
    await page.waitForTimeout(300);
  }
  s = await state();
  check('lake VI two hauls docked: six at the pile, still playing',
    s.delivered === 6 && s.moves === 31 && s.status === 'playing',
    JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lake6-1280x720.png'));
  for (const a of [{ type: 'cut', block: 6 }, mv(1, 0),
    { type: 'cut', block: 7 }, mv(-1, 0), { type: 'unload' }]) {
    await page.evaluate((action) => window.__ice.act(action), a);
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => window.__ice.state().screen === 'win', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  s = await state();
  check('lake VI hauled at par 36, rank S, eight delivered',
    s.screen === 'win' && s.moves === 36 && s.rank === 'S' && s.delivered === 8,
    JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'win6-1280x720.png'));

  // Size sweep: ultrawide + portrait, menu and active play
  // (lake VI is the widest grid, so it owns the sweep).
  await page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto('?level=6&unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'lake6-2560x1080.png'));
  await game.goto('?unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-2560x1080.png'));
  await page.setViewportSize({ width: 1080, height: 2340 });
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-1080x2340.png'));
  await game.goto('?level=6&unlock=1');
  await page.waitForTimeout(600);
  s = await state();
  check('portrait lake VI starts', s.screen === 'play' && s.level === 6);
  await shotCheck(game, path.join(SHOTS, 'lake6-1080x2340.png'));

  check('no console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() ? 1 : 0);
