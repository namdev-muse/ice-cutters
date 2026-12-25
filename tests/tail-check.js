// The Ice Cutters v1.0.0 — tail check: shipped files, version
// strings, identity hygiene.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

for (const f of ['index.html', 'style.css', 'game.js', 'physics.js', 'README.md',
  'docs/DEVLOG.md', 'favicon.svg', 'LICENSE', 'package.json']) {
  check(`ships ${f}`, fs.existsSync(path.join(ROOT, f)));
}
const pkg = JSON.parse(read('package.json'));
check('package version 1.0.0', pkg.version === '1.0.0', pkg.version);
const index = read('index.html');
check('style cache-bust 1.0.0', index.includes('style.css?v=1.0.0'));
check('game cache-bust 1.0.0', index.includes('game.js?v=1.0.0'));
check('three pinned 0.160.0', index.includes('three@0.160.0'));
check('title present', index.includes('The Ice Cutters'));
check('sealed chips in menu and HUD templates',
  (index.match(/chip sealed/g) || []).length === 6);
const game = read('game.js');
check('game.js header version 1.0.0', game.includes('Ice Cutters v1.0.0'));
check('physics import cache-bust 1.0.0', game.includes('physics.js?v=1.0.0'));
check('test hook window.__ice', game.includes('window.__ice'));
check('live rule chips rendered by game.js',
  game.includes('chip live') && game.includes('refreshChips'));
check('ACES tone mapping', game.includes('ACESFilmicToneMapping'));
check('shadows on', game.includes('shadowMap.enabled = true'));
check('DPR capped at 2', game.includes('Math.min(devicePixelRatio, 2)'));
check('context-lost handled', game.includes('webglcontextlost'));
check('deep links supported', game.includes("params.get('level')"));
const physics = read('physics.js');
check('physics header version 1.0.0', physics.includes('Ice Cutters v1.0.0'));
check('physics VERSION 1.0.0', physics.includes("VERSION = '1.0.0'"));
check('sim has no DOM', !physics.includes('document.') && !physics.includes('window.'));
check('sim has no Math.random', !physics.includes('Math.random'));
const readme = read('README.md');
check('README play link', readme.includes('https://namdev-muse.github.io/ice-cutters/'));
check('README lists lakes', /First Cutting/.test(readme) && /Long Haul/.test(readme) &&
  /Cutter's Round/.test(readme) && /Broad Reach/.test(readme) &&
  /Narrow Water/.test(readme) && /Morning Haul/.test(readme) &&
  /Singing Ice/.test(readme) && /Dull Edge/.test(readme) &&
  /Thaw Line/.test(readme) && /Three Rules/.test(readme) &&
  /Long Morning/.test(readme) && /Last Haul/.test(readme));
check('README names the depth rules',
  /sled weight/i.test(readme) && /saw wear/i.test(readme) && /thaw front/i.test(readme));
check('README names crack propagation', /crack/i.test(readme));
check('DEVLOG has v1.0.0 entry', read('docs/DEVLOG.md').includes('v1.0.0'));
check('LICENSE is MIT', read('LICENSE').includes('MIT License'));

const banned = 'ne' + 'on';
for (const f of ['index.html', 'style.css', 'game.js', 'physics.js', 'README.md', 'docs/DEVLOG.md']) {
  check(`no banned glow-word in ${f}`, !read(f).toLowerCase().includes(banned));
  check(`no placeholder text in ${f}`, !/lorem|TODO|FIXME|placeholder/i.test(read(f)));
}

console.log(`tail-check: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
