// The Ice Cutters v0.5.0 — headless render check: ice-house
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
  check('hook reports version 0.5.0', s.version === '0.5.0', s.version);
  check('menu first', s.screen === 'menu', s.screen);
  check('menu title visible', await page.locator('.title').isVisible());
  check('twelve lake cards', await page.locator('.lake-card').count() === 12);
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

  // Lakes IV-XI deep links; VII/VIII/IX each bind one rule
  // (one live chip, two sealed), X/XI bind all three.
  const chipExpect = { 7: [1, 2], 8: [1, 2], 9: [1, 2], 10: [3, 0], 11: [3, 0] };
  for (const n of [4, 5, 6, 7, 8, 9, 10, 11]) {
    await game.goto(`?level=${n}&unlock=1`);
    await page.waitForTimeout(500);
    s = await state();
    check(`lake ${n} deep link starts in play`,
      s.screen === 'play' && s.level === n, JSON.stringify(s));
    if (chipExpect[n]) {
      check(`lake ${n} rule chips live/sealed ${chipExpect[n].join('/')}`,
        s.liveChips === chipExpect[n][0] && s.sealedChips === chipExpect[n][1],
        s.chipText);
    }
    await shotCheck(game, path.join(SHOTS, `lake${n}-1280x720.png`));
  }
  // IX thaw front in the browser: eleven waits take row one,
  // the live chip counts it, melt sheen state follows.
  await game.goto('?level=9&unlock=1');
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    for (let i = 0; i < 11; i++) window.__ice.act({ type: 'wait' });
  });
  await page.waitForTimeout(400);
  s = await state();
  check('lake IX thaw front takes row 1 at move 11',
    s.thawRow === 0 && /Thaw front/.test(s.chipText), JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lake9-thaw-1280x720.png'));
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(500);
  s = await state();
  check('lake XII deep link starts, par 62, quota 11, all rules live',
    s.screen === 'play' && s.level === 12 && s.par === 62 && s.quota === 11 &&
    s.liveChips === 3 && s.sealedChips === 0,
    JSON.stringify(s));
  const parseLine = (str) => str.trim().split(/\s+/).map((t) => {
    if (t === 'E') return { type: 'move', dx: 1, dy: 0 };
    if (t === 'W') return { type: 'move', dx: -1, dy: 0 };
    if (t === 'S') return { type: 'move', dx: 0, dy: 1 };
    if (t === 'N') return { type: 'move', dx: 0, dy: -1 };
    if (t === 'U') return { type: 'unload' };
    if (t === '.') return { type: 'wait' };
    return { type: 'cut', block: Number(t.slice(1)) };
  });
  const line12 = parseLine('E N C0 E E C1 E . C2 W S W W W U ' +
    'S E S C3 E E C4 E C5 W N N W W W U ' +
    'E E E E E E S S E C6 N C7 N C8 W W S W W N W W W U ' +
    'S E C10 W C9 W U');
  for (const a of line12.slice(0, 31)) {
    await page.evaluate((action) => window.__ice.act(action), a);
    await page.waitForTimeout(300);
  }
  s = await state();
  check('lake XII two hauls docked: six at the pile, still playing',
    s.delivered === 6 && s.moves === 31 && s.status === 'playing',
    JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lake12-1280x720.png'));
  for (const a of line12.slice(31)) {
    await page.evaluate((action) => window.__ice.act(action), a);
    await page.waitForTimeout(300);
  }
  await page.waitForFunction(() => window.__ice.state().screen === 'win', null, { timeout: 15000 });
  await page.waitForTimeout(900);
  s = await state();
  check('lake XII hauled at par 62, rank S, eleven delivered',
    s.screen === 'win' && s.moves === 62 && s.rank === 'S' && s.delivered === 11,
    JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'win12-1280x720.png'));

  // Fail state evidence: waiting out lake IX loses the haul.
  await game.goto('?level=9&unlock=1');
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    for (let i = 0; i < 90 && window.__ice.state().status === 'playing'; i++) {
      window.__ice.act({ type: 'wait' });
    }
  });
  await page.waitForTimeout(900);
  s = await state();
  check('lake IX waited out: lost screen',
    s.status === 'lost' && s.screen === 'lost', JSON.stringify(s));
  await shotCheck(game, path.join(SHOTS, 'lost9-1280x720.png'));

  // Size sweep: ultrawide + portrait, menu and active play
  // (lake XII is the widest grid, so it owns the sweep).
  await page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'lake12-2560x1080.png'));
  await game.goto('?unlock=1');
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-2560x1080.png'));
  await page.setViewportSize({ width: 1080, height: 2340 });
  await page.waitForTimeout(600);
  await shotCheck(game, path.join(SHOTS, 'menu-1080x2340.png'));
  await game.goto('?level=12&unlock=1');
  await page.waitForTimeout(600);
  s = await state();
  check('portrait lake XII starts', s.screen === 'play' && s.level === 12);
  await shotCheck(game, path.join(SHOTS, 'lake12-1080x2340.png'));

  check('no console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() ? 1 : 0);
