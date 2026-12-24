// The Ice Cutters v0.2.0 — browser presentation.
// Deterministic sim in physics.js; this file renders the dawn
// lake (Three.js 0.160.0), animates the cutter and sled, and
// turns discrete taps/keys into sim actions. No oracle: ice
// state is colour and height on the lake, par is a count.
import * as THREE from 'three';
import {
  VERSION, LEVELS, STAGES, levelByN, createState, applyAction,
  cutTarget, blockStage, adjacent,
} from './physics.js?v=0.2.0';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const unlockAll = params.get('unlock') === '1';
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const settings = Object.assign(
  { sound: true, volume: 80, reduceShake: false, reduceFlash: false },
  JSON.parse(localStorage.getItem('ice-cutters-settings') || '{}'));
let ranks = JSON.parse(localStorage.getItem('ice-cutters-ranks') || '{}');
function saveSettings() { localStorage.setItem('ice-cutters-settings', JSON.stringify(settings)); }
function saveRanks() { localStorage.setItem('ice-cutters-ranks', JSON.stringify(ranks)); }

// ---- Web Audio SFX: saw scrape, ice crack, splash, thunk ----
let audioCtx = null;
function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
  if (!settings.sound) return;
  const ctx = ensureAudio(); if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(); const g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  const vol = gain * (settings.volume / 100);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
function noise(dur, freq, gain = 0.2, delay = 0, q = 1.2) {
  if (!settings.sound) return;
  const ctx = ensureAudio(); if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain * (settings.volume / 100), t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}
const sfx = {
  step() { noise(0.09, 900, 0.10); },
  saw() { noise(0.32, 2400, 0.20, 0, 6); noise(0.3, 1800, 0.14, 0.16, 6); },
  crack() { noise(0.16, 3200, 0.24, 0, 2); tone(1400, 0.22, 'triangle', 0.10, 500, 0.02); },
  splash() { noise(0.4, 700, 0.20, 0.05, 0.8); },
  thunk() { tone(120, 0.18, 'sine', 0.30, 60); noise(0.1, 400, 0.14); },
  deny() { tone(180, 0.14, 'square', 0.07, 140); },
  tick() { tone(880, 0.05, 'triangle', 0.05); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, null, i * 0.13)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, 0.4, 'triangle', 0.14, null, i * 0.17)); },
};

// ---- renderer / scene ----
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 260);
let contextLost = false;
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
canvas.addEventListener('webglcontextrestored', () => { contextLost = false; });

const hemi = new THREE.HemisphereLight(0xcfe6f7, 0x8a9aa8, 0.95);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffdfae, 2.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
sun.shadow.camera.far = 70; sun.shadow.bias = -0.0004;
scene.add(sun); scene.add(sun.target);
const fill = new THREE.DirectionalLight(0xbcd8f0, 0.55);
fill.position.set(-12, 9, 10);
scene.add(fill);

function skyTexture(top, horizon) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  grad.addColorStop(0, hex(top));
  grad.addColorStop(0.62, hex(horizon));
  grad.addColorStop(1, '#f7e3c2');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(120, 24, 14),
  new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }));
scene.add(skyDome);
const sunDisc = new THREE.Mesh(
  new THREE.CircleGeometry(4.2, 32),
  new THREE.MeshBasicMaterial({ color: 0xffe9bb, fog: false, transparent: true, opacity: 0.95 }));
scene.add(sunDisc);

// ---- materials: dawn lake palette, authored for this game ----
const std = (color, rough = 0.85, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const M = {
  snow: std(0xf2f6f9, 0.95),
  snowShade: std(0xd9e6ee, 0.95),
  pine: std(0x2e5741, 0.9),
  pineDark: std(0x234433, 0.9),
  trunk: std(0x5a4230, 0.95),
  houseRed: std(0x9c3a24, 0.85),
  houseDark: std(0x732a1a, 0.9),
  roof: std(0x4a3a34, 0.9),
  wood: std(0x9a7350, 0.9),
  woodDark: std(0x6e4f33, 0.92),
  woodPale: std(0xc4a173, 0.9),
  iron: std(0x3c4650, 0.55, { metalness: 0.55 }),
  steel: std(0xb9c8d2, 0.35, { metalness: 0.75 }),
  coat: std(0xa83c26, 0.92),
  coatDark: std(0x7e2c1c, 0.92),
  scarf: std(0x1f7a7d, 0.9),
  trousers: std(0x3d4a57, 0.92),
  boots: std(0x2e2620, 0.9),
  skin: std(0xe8b48f, 0.75),
  fur: std(0x6b4c33, 0.98),
  hill: std(0x87a9c2, 1),
  hillFar: std(0xa9c4d8, 1),
  water: std(0x14425e, 0.25, { metalness: 0.1 }),
  whetstone: std(0x8a8f94, 0.95),
};
// Ice stage identity: colour AND height AND opacity, so a still
// frame reads. thin = pale flat sheet, clear = bright cyan-blue,
// deep = tall sapphire, rotten = opaque white crumble.
const STAGE_STYLE = [
  { color: 0xa9c9d8, h: 0.22, opacity: 0.92, emissive: 0x000000 },
  { color: 0x37b6e8, h: 0.52, opacity: 0.94, emissive: 0x0a4a66 },
  { color: 0x1456c8, h: 0.78, opacity: 0.97, emissive: 0x0a2a66 },
  { color: 0xf4f1e8, h: 0.44, opacity: 1, emissive: 0x000000 },
];
const stageMats = STAGE_STYLE.map((s) => std(s.color, 0.32, {
  transparent: s.opacity < 1, opacity: s.opacity,
  emissive: s.emissive, emissiveIntensity: 0.55,
}));

function jitter(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const CELL = 1.7;
let level = LEVELS[0];
let state = createState(1);
let screen = 'menu'; // menu | play | pause | win | lost
let world = null;
let cutter = null, sledGroup = null, blockMeshes = [], waterMeshes = new Map();
let dockPile = null, targetRing = null, snowPoints = null;
let cutterPos = new THREE.Vector3(), cutterTarget = new THREE.Vector3();
let facing = Math.PI / 2, facingTarget = Math.PI / 2;
let azimuth = -0.3, azimuthTarget = -0.3;
let trauma = 0, walkPhase = 0, sawAnim = 0, elapsed = 0;
let chosenBlock = -1; // Tab-chosen adjacent block, -1 = auto best
const particles = [];

const cellToWorld = (x, y) => new THREE.Vector3(
  (x - (level.w - 1) / 2) * CELL, 0, (y - (level.h - 1) / 2) * CELL);

function iceTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#cfe6f2'; g.fillRect(0, 0, 512, 512);
  const rnd = jitter(4242 + level.n * 91);
  for (let i = 0; i < 90; i++) { // milky patches
    g.fillStyle = `rgba(255,255,255,${0.05 + rnd() * 0.13})`;
    g.beginPath();
    g.ellipse(rnd() * 512, rnd() * 512, 24 + rnd() * 90, 10 + rnd() * 34, rnd() * 3, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 46; i++) { // crack lines
    g.strokeStyle = `rgba(90,140,170,${0.18 + rnd() * 0.3})`;
    g.lineWidth = 1 + rnd() * 1.6;
    let x = rnd() * 512, y = rnd() * 512;
    g.beginPath(); g.moveTo(x, y);
    const segs = 3 + Math.floor(rnd() * 4);
    for (let s = 0; s < segs; s++) { x += (rnd() - 0.5) * 130; y += (rnd() - 0.5) * 130; g.lineTo(x, y); }
    g.stroke();
  }
  for (let i = 0; i < 260; i++) { // frozen bubbles
    g.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.5})`;
    g.beginPath(); g.arc(rnd() * 512, rnd() * 512, 0.8 + rnd() * 2.4, 0, 7); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = 4;
  return tex;
}

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cyl(rt, rb, h, mat, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function ball(r, mat, seg = 14) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), mat);
  m.castShadow = true;
  return m;
}

function buildBlock(bi) {
  const g = new THREE.Group();
  const body = box(1.18, 1, 1.18, stageMats[0], 0, 0.5, 0);
  body.name = 'body';
  const cap = box(0.96, 0.16, 0.96, stageMats[0], 0, 1.02, 0);
  cap.name = 'cap';
  g.add(body, cap);
  // Saw score-lines across the top: this block is marked to cut.
  for (const off of [-0.3, 0, 0.3]) {
    const line = box(0.95, 0.022, 0.038, std(0x47687c, 0.7), 0, 1.11, off);
    line.castShadow = false; line.name = 'score';
    g.add(line);
  }
  // Frozen bubbles inside the ice.
  const rnd = jitter(900 + bi * 77);
  for (let i = 0; i < 5; i++) {
    const b = ball(0.032 + rnd() * 0.036, M.snow, 7);
    b.name = 'bubble';
    b.position.set((rnd() - 0.5) * 0.8, 0.3 + rnd() * 0.55, (rnd() - 0.5) * 0.8);
    b.userData.frac = b.position.y;
    b.castShadow = false;
    g.add(b);
  }
  const p = cellToWorld(level.blocks[bi].x, level.blocks[bi].y);
  g.position.copy(p);
  g.userData.block = bi;
  return g;
}

function syncBlock(bi) {
  const g = blockMeshes[bi];
  if (!g) return;
  const alive = state.blocks.includes(bi);
  g.visible = alive;
  if (!alive) return;
  const stage = blockStage(state, bi);
  const style = STAGE_STYLE[stage];
  for (const child of g.children) {
    if (child.name === 'body' || child.name === 'cap') child.material = stageMats[stage];
  }
  const body = g.children.find((c) => c.name === 'body');
  const cap = g.children.find((c) => c.name === 'cap');
  body.scale.y = style.h; body.position.y = style.h / 2;
  cap.position.y = style.h + 0.07;
  g.children.filter((c) => c.name === 'score')
    .forEach((c) => { c.position.y = style.h + 0.16; });
  g.children.filter((c) => c.name === 'bubble')
    .forEach((c) => { c.position.y = Math.max(0.06, c.userData.frac * style.h); });
  g.userData.stage = stage;
}

function buildIceHouse() {
  const g = new THREE.Group();
  // Red ice-house west of the dock, ramp running down to the lake.
  const walls = box(2.6, 2.1, 3.0, M.houseRed, 0, 1.05, 0);
  g.add(walls);
  for (let i = 0; i < 5; i++) { // board seams
    g.add(box(2.64, 0.05, 3.04, M.houseDark, 0, 0.35 + i * 0.42, 0));
  }
  const roofL = box(1.9, 0.14, 3.4, M.roof, -0.78, 2.55, 0);
  roofL.rotation.z = 0.62;
  const roofR = box(1.9, 0.14, 3.4, M.roof, 0.78, 2.55, 0);
  roofR.rotation.z = -0.62;
  const snowL = box(1.86, 0.09, 3.36, M.snow, -0.8, 2.66, 0); snowL.rotation.z = 0.62;
  const snowR = box(1.86, 0.09, 3.36, M.snow, 0.8, 2.66, 0); snowR.rotation.z = -0.62;
  g.add(roofL, roofR, snowL, snowR);
  const door = box(0.1, 1.5, 1.15, M.woodDark, 1.32, 0.85, 0);
  g.add(door);
  const sign = box(0.08, 0.42, 1.7, M.woodPale, 1.34, 1.95, 0);
  g.add(sign);
  const lampGlass = ball(0.13, new THREE.MeshStandardMaterial({
    color: 0xffc46b, emissive: 0xff9a2e, emissiveIntensity: 1.6, roughness: 0.4 }));
  lampGlass.position.set(1.5, 1.7, 0.95);
  const lampCap = cyl(0.03, 0.19, 0.14, M.iron, 10);
  lampCap.position.set(1.5, 1.86, 0.95);
  const lamp = new THREE.PointLight(0xffb050, 14, 12, 1.8);
  lamp.position.set(1.7, 1.7, 0.95);
  g.add(lampGlass, lampCap, lamp);
  const p = cellToWorld(level.dock.x, level.dock.y);
  g.position.set(p.x - 2.6, 0, p.z);
  // Dock ramp on the dock cell itself.
  const ramp = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    ramp.add(box(0.36, 0.09, 1.34, i % 2 ? M.wood : M.woodPale,
      -0.56 + i * 0.37, 0.3 - i * 0.075, 0));
  }
  ramp.add(box(1.5, 0.1, 0.12, M.woodDark, 0, 0.16, -0.72));
  ramp.add(box(1.5, 0.1, 0.12, M.woodDark, 0, 0.16, 0.72));
  ramp.position.copy(p);
  ramp.userData.dock = true;
  dockPile = new THREE.Group();
  dockPile.position.set(p.x - 0.55, 0.1, p.z + 1.5);
  return { house: g, ramp };
}

function buildSled() {
  const g = new THREE.Group();
  for (const side of [-0.34, 0.34]) { // runners with curled tips
    g.add(box(0.09, 0.09, 1.25, M.woodDark, side, 0.08, 0));
    const tip = box(0.09, 0.09, 0.34, M.woodDark, side, 0.2, 0.72);
    tip.rotation.x = -0.7;
    g.add(tip);
    g.add(box(0.07, 0.3, 0.07, M.wood, side, 0.26, -0.42));
    g.add(box(0.07, 0.3, 0.07, M.wood, side, 0.26, 0.42));
  }
  for (let i = 0; i < 4; i++) {
    g.add(box(0.82, 0.07, 0.24, i % 2 ? M.woodPale : M.wood, 0, 0.43, -0.45 + i * 0.3));
  }
  const rope = cyl(0.025, 0.025, 0.85, M.fur, 6);
  rope.rotation.x = Math.PI / 2.4; rope.position.set(0, 0.55, 0.85);
  g.add(rope);
  g.name = 'sled';
  return g;
}

function syncSledLoad() {
  if (!sledGroup) return;
  sledGroup.children.filter((c) => c.name === 'load').forEach((c) => sledGroup.remove(c));
  state.sled.forEach((item, i) => {
    const b = box(0.6, 0.42, 0.6, stageMats[item.stage], (i - 1) * 0.14, 0.68 + i * 0.17, -0.34 + i * 0.34);
    b.name = 'load';
    b.rotation.y = (i - 1) * 0.16;
    sledGroup.add(b);
  });
  // Delivered pile beside the dock grows block by block.
  if (dockPile) {
    dockPile.clear();
    for (let i = 0; i < state.delivered; i++) {
      const b = box(0.66, 0.44, 0.66, stageMats[i < state.deliveredDeep ? 2 : 1],
        (i % 2) * 0.72 - 0.36, 0.22 + Math.floor(i / 4) * 0.46,
        (Math.floor(i / 2) % 2) * 0.72 - 0.36);
      b.rotation.y = i * 0.22;
      dockPile.add(b);
    }
  }
}

function buildCutter() {
  const g = new THREE.Group();
  for (const side of [-0.14, 0.14]) {
    const leg = cyl(0.09, 0.105, 0.52, M.trousers, 8);
    leg.position.set(side, 0.28, 0); leg.name = side < 0 ? 'legL' : 'legR';
    const boot = box(0.17, 0.11, 0.34, M.boots, side, 0.06, 0.06);
    g.add(leg, boot);
  }
  const coat = cyl(0.24, 0.34, 0.68, M.coat, 12);
  coat.position.y = 0.88;
  const coatSkirt = cyl(0.35, 0.4, 0.2, M.coatDark, 12);
  coatSkirt.position.y = 0.58;
  const belt = cyl(0.33, 0.34, 0.1, M.boots, 12);
  belt.position.y = 0.72;
  g.add(coat, coatSkirt, belt);
  for (const side of [-0.33, 0.33]) {
    const arm = cyl(0.075, 0.085, 0.56, M.coat, 8);
    arm.position.set(side, 0.95, 0.02);
    arm.rotation.z = side < 0 ? 0.28 : -0.28;
    arm.name = side < 0 ? 'armL' : 'armR';
    const mitt = ball(0.09, M.scarf, 9);
    mitt.position.set(side * 1.28, 0.68, 0.05);
    g.add(arm, mitt);
  }
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.065, 8, 18), M.scarf);
  scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.24; scarf.castShadow = true;
  const scarfTail = box(0.16, 0.42, 0.05, M.scarf, 0.14, 1.0, 0.27);
  scarfTail.rotation.z = 0.12;
  g.add(scarf, scarfTail);
  const head = ball(0.21, M.skin, 14);
  head.position.y = 1.44;
  const nose = ball(0.045, M.skin, 8);
  nose.position.set(0, 1.42, 0.2);
  const beard = ball(0.15, M.fur, 10);
  beard.scale.set(1, 0.85, 0.8); beard.position.set(0, 1.3, 0.1);
  const hatBand = cyl(0.23, 0.24, 0.14, M.fur, 14);
  hatBand.position.y = 1.58;
  const hatTop = ball(0.2, M.coatDark, 12);
  hatTop.scale.y = 0.62; hatTop.position.y = 1.66;
  const earL = box(0.07, 0.24, 0.2, M.fur, -0.22, 1.44, 0);
  const earR = box(0.07, 0.24, 0.2, M.fur, 0.22, 1.44, 0);
  g.add(head, nose, beard, hatBand, hatTop, earL, earR);
  // The saw: toothed steel blade + wooden handle, right hand.
  const saw = new THREE.Group();
  const blade = box(0.035, 0.2, 0.95, M.steel, 0, 0, 0.42);
  saw.add(blade);
  for (let i = 0; i < 9; i++) {
    const tooth = box(0.04, 0.07, 0.06, M.steel, 0, -0.13, 0.06 + i * 0.1);
    saw.add(tooth);
  }
  const handle = box(0.09, 0.26, 0.2, M.woodDark, 0, 0.02, -0.14);
  saw.add(handle);
  saw.position.set(0.44, 0.66, 0.1);
  saw.rotation.x = 0.35;
  saw.name = 'saw';
  g.add(saw);
  return g;
}

function buildPine(rnd, scale = 1) {
  const g = new THREE.Group();
  const trunk = cyl(0.09, 0.15, 0.8, M.trunk, 7);
  trunk.position.y = 0.4;
  g.add(trunk);
  const tiers = 3 + Math.floor(rnd() * 2);
  for (let i = 0; i < tiers; i++) {
    const r = (1.05 - i * 0.24) * scale;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(r, 1.25 * scale, 9),
      i % 2 ? M.pine : M.pineDark);
    cone.position.y = (0.95 + i * 0.62) * scale;
    cone.castShadow = true;
    g.add(cone);
    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(r * 0.55, 0.5 * scale, 9), M.snow);
    snowCap.position.y = (1.28 + i * 0.62) * scale;
    g.add(snowCap);
  }
  return g;
}

function buildWorld() {
  if (world) { scene.remove(world); }
  world = new THREE.Group();
  scene.add(world);
  blockMeshes = [];
  waterMeshes = new Map();

  skyDome.material.map = skyTexture(level.sky[0], level.sky[1]);
  skyDome.material.needsUpdate = true;
  scene.fog = new THREE.Fog(level.fog, 34, 105);
  sun.color.set(level.sun);
  sun.position.set(level.sunAt[0] * 2.2, level.sunAt[1] * 2.0, -14);
  sunDisc.position.set(level.sunAt[0] * 7.5, level.sunAt[1] * 3.4, -78);
  sunDisc.lookAt(0, 4, 30);

  // The lake sheet and the snow shore beyond it.
  const lakeW = level.w * CELL, lakeH = level.h * CELL;
  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(lakeW + 7, 0.22, lakeH + 7),
    new THREE.MeshStandardMaterial({ map: iceTexture(), roughness: 0.38 }));
  ice.position.y = -0.12;
  ice.receiveShadow = true;
  ice.name = 'ice';
  world.add(ice);
  const shore = new THREE.Mesh(new THREE.CircleGeometry(75, 40), M.snowShade);
  shore.rotation.x = -Math.PI / 2;
  shore.position.y = -0.3;
  shore.receiveShadow = true;
  world.add(shore);

  // Playable cells: faint frost tiles so the grid reads.
  const tileMatA = std(0xe4f1f8, 0.5, { transparent: true, opacity: 0.5 });
  const tileMatB = std(0xcfe4f0, 0.5, { transparent: true, opacity: 0.5 });
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(CELL - 0.07, 0.045, CELL - 0.07),
        (x + y) % 2 ? tileMatA : tileMatB);
      const p = cellToWorld(x, y);
      tile.position.set(p.x, 0.012, p.z);
      tile.receiveShadow = true;
      tile.userData.cell = { x, y };
      world.add(tile);
    }
  }
  // Thin floor ice: pale, crack-webbed, slightly sunken.
  for (const [x, y] of level.thinCells) {
    const p = cellToWorld(x, y);
    const thin = new THREE.Mesh(
      new THREE.BoxGeometry(CELL - 0.16, 0.05, CELL - 0.16),
      std(0xf0f4f2, 0.6, { transparent: true, opacity: 0.88 }));
    thin.position.set(p.x, 0.045, p.z);
    thin.receiveShadow = true;
    world.add(thin);
    const rnd = jitter(300 + x * 31 + y * 57);
    for (let i = 0; i < 5; i++) {
      const crack = box(0.38 + rnd() * 0.5, 0.018, 0.026, std(0x5a86a0, 0.6),
        p.x + (rnd() - 0.5) * 0.8, 0.075, p.z + (rnd() - 0.5) * 0.8);
      crack.rotation.y = rnd() * Math.PI;
      crack.castShadow = false;
      world.add(crack);
    }
  }
  // Whetstone stops (sealed system, displayed from M1).
  for (const [x, y] of level.whetstones) {
    const p = cellToWorld(x, y);
    const stone = cyl(0.34, 0.42, 0.3, M.whetstone, 9);
    stone.position.set(p.x, 0.15, p.z);
    const wheel = cyl(0.3, 0.3, 0.09, M.woodDark, 14);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(p.x, 0.52, p.z);
    world.add(stone, wheel);
  }

  level.blocks.forEach((_, bi) => {
    const mesh = buildBlock(bi);
    blockMeshes[bi] = mesh;
    world.add(mesh);
    syncBlock(bi);
  });

  const { house, ramp } = buildIceHouse();
  world.add(house, ramp, dockPile);

  cutter = buildCutter();
  world.add(cutter);
  sledGroup = buildSled();
  world.add(sledGroup);
  cutterPos.copy(cellToWorld(state.pos.x, state.pos.y));
  cutterTarget.copy(cutterPos);
  syncSledLoad();

  // Target ring under the block Space would saw.
  targetRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.045, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xe8a33d }));
  targetRing.rotation.x = Math.PI / 2;
  targetRing.position.y = 0.07;
  world.add(targetRing);

  // Snow banks, pine shore, hills — layered background.
  const rnd = jitter(99 + level.n * 13);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.2;
    const rx = lakeW / 2 + 4.4 + rnd() * 2.6;
    const rz = lakeH / 2 + 4.4 + rnd() * 2.6;
    const bank = ball(0.55 + rnd() * 0.95, i % 3 ? M.snow : M.snowShade, 10);
    bank.scale.y = 0.3;
    bank.position.set(Math.cos(a) * rx, 0.02, Math.sin(a) * rz);
    bank.receiveShadow = true;
    world.add(bank);
  }
  for (let i = 0; i < 15; i++) {
    const pine = buildPine(rnd, 0.95 + rnd() * 0.85);
    pine.position.set(-lakeW / 2 - 5 + i * ((lakeW + 10) / 14) + (rnd() - 0.5) * 1.6,
      -0.2, -lakeH / 2 - 6.2 - rnd() * 3.2);
    pine.rotation.y = rnd() * Math.PI;
    world.add(pine);
  }
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = 15 + rnd() * 17;
    const x = Math.cos(a) * dist, z = Math.sin(a) * dist - 4;
    if (z > lakeH / 2 + 6 && Math.abs(x) < lakeW / 2 + 4) continue; // keep south view open
    const pine = buildPine(rnd, 0.85 + rnd() * 0.9);
    pine.position.set(x, -0.2, z);
    pine.rotation.y = rnd() * Math.PI;
    world.add(pine);
  }
  for (let i = 0; i < 7; i++) {
    const hill = ball(13 + rnd() * 15, i % 2 ? M.hillFar : M.hill, 12);
    hill.scale.y = 0.3;
    hill.position.set(-52 + i * 17 + rnd() * 6, -1.2, -38 - rnd() * 12);
    world.add(hill);
  }
  // Falling snow.
  const snowGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(420 * 3);
  for (let i = 0; i < 420; i++) {
    pos[i * 3] = (rnd() - 0.5) * 44;
    pos[i * 3 + 1] = rnd() * 16;
    pos[i * 3 + 2] = (rnd() - 0.5) * 36;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snowPoints = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    color: 0xffffff, size: 0.09, transparent: true, opacity: 0.75 }));
  world.add(snowPoints);
  syncWater();
}

function syncWater() {
  for (const k of state.water) {
    if (waterMeshes.has(k)) continue;
    const [x, y] = k.split(',').map(Number);
    const p = cellToWorld(x, y);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.74, 22), M.water);
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(p.x, 0.055, p.z);
    hole.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.07, 7, 24), M.snow);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(p.x, 0.06, p.z);
    rim.scale.z = 0.5;
    const g = new THREE.Group();
    g.add(hole, rim);
    world.add(g);
    waterMeshes.set(k, g);
  }
}

function burst(pos, color, count = 16, speed = 2.2) {
  if (settings.reduceFlash) count = Math.ceil(count / 3);
  for (let i = 0; i < count; i++) {
    const m = ball(0.045 + Math.random() * 0.05, std(color, 0.6), 6);
    m.position.copy(pos);
    m.castShadow = false;
    scene.add(m);
    particles.push({
      mesh: m, life: 0.75,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * speed, 1.4 + Math.random() * speed * 0.8,
        (Math.random() - 0.5) * speed),
    });
  }
}

// ---- HUD / screens ----
function pips(el, total, filled, deepCount = 0, spoiledFlags = null) {
  el.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const s = document.createElement('span');
    s.className = 'pip';
    if (spoiledFlags && spoiledFlags[i]) s.classList.add('spoiled');
    else if (i < filled) s.classList.add(i < deepCount ? 'deep' : 'full');
    el.appendChild(s);
  }
}
function currentTarget() {
  if (chosenBlock >= 0 && state.blocks.includes(chosenBlock) &&
      adjacent(state.pos, level.blocks[chosenBlock])) {
    return { block: chosenBlock, stage: blockStage(state, chosenBlock) };
  }
  return cutTarget(state);
}
function refreshHud(readoutText) {
  $('lake-name').textContent = level.name;
  $('lake-sub').textContent = `${level.place} · Lake ${ROMAN[level.n - 1]}`;
  $('moves-count').textContent = state.moves;
  $('moves-sub').textContent = `par ${level.par} · thaw ${level.budget}`;
  $('hint').textContent = level.hint;
  pips($('quota-pips'), level.quota, state.delivered, state.deliveredDeep);
  pips($('sled-pips'), level.sledCap, state.sled.length,
    state.sled.filter((c) => c.stage === 2).length,
    state.sled.map((c) => !c.good));
  const target = screen === 'play' ? currentTarget() : null;
  if (target) {
    const stageName = STAGES[target.stage];
    const verdict = target.stage === 1 ? 'clear — scores'
      : target.stage === 2 ? 'deep blue — premium'
      : target.stage === 0 ? 'thin — would spoil, wait'
      : 'white-rotten — would spoil';
    $('cut-readout').textContent = `Saw target: ${stageName} block (${verdict})`;
    const p = cellToWorld(level.blocks[target.block].x, level.blocks[target.block].y);
    targetRing.position.set(p.x, 0.07, p.z);
    targetRing.visible = true;
  } else {
    $('cut-readout').textContent = adjacent(state.pos, level.dock) && state.sled.length
      ? 'Beside the dock — Enter unloads the sled.'
      : 'Stand beside a marked block to saw.';
    if (targetRing) targetRing.visible = false;
  }
  if (readoutText) $('readout').textContent = readoutText;
}
let bannerTimer = null;
function banner(text) {
  const el = $('banner');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.add('hidden'), 1700);
}
function show(id) {
  for (const s of ['menu', 'how', 'settings', 'pause', 'win', 'lost']) {
    $(s).classList.toggle('hidden', s !== id);
  }
  $('hud').classList.toggle('hidden', !(screen === 'play' || screen === 'pause'));
}
function buildCards() {
  const wrap = $('lake-cards');
  wrap.innerHTML = '';
  LEVELS.forEach((l) => {
    const unlocked = unlockAll || l.n === 1 || ranks[l.n - 1] || ranks[l.n];
    const btn = document.createElement('button');
    btn.className = 'lake-card';
    btn.disabled = !unlocked;
    btn.innerHTML =
      `<span class="roman">Lake ${ROMAN[l.n - 1]}</span>` +
      `<span class="lname">${l.name}</span>` +
      `<span class="lmeta">${unlocked ? `quota ${l.quota} · par ${l.par}` : 'sealed in ice'}</span>` +
      (ranks[l.n] ? `<span class="stamp">${ranks[l.n]}</span>` : '');
    btn.addEventListener('click', () => { ensureAudio(); sfx.tick(); startLevel(l.n); });
    wrap.appendChild(btn);
  });
}
function toMenu() {
  screen = 'menu';
  buildCards();
  show('menu');
  refreshHud();
}
function startLevel(n) {
  level = levelByN(n);
  state = createState(n);
  chosenBlock = -1;
  azimuth = -0.3; azimuthTarget = -0.3;
  facing = Math.PI / 2; facingTarget = Math.PI / 2;
  buildWorld();
  screen = 'play';
  show(null);
  refreshHud('The lake ticks and settles. Clear ice is ready ice.');
}

function doAction(action) {
  if (screen !== 'play') return { ok: false };
  const result = applyAction(state, action);
  if (!result.ok) {
    sfx.deny();
    refreshHud(result.denial);
    return result;
  }
  state = result.state;
  chosenBlock = -1;
  const ev = result.event;
  let line = '';
  if (ev.type === 'move') {
    sfx.step();
    facingTarget = Math.atan2(action.dx, action.dy);
    line = ev.sharpened ? 'The whetstone sings — the saw is keen again.' : '';
  } else if (ev.type === 'wait') {
    line = 'You wait, breath fogging, while the ice thickens.';
  } else if (ev.type === 'sawHalf') {
    sfx.saw();
    sawAnim = 1;
    line = 'The dull saw bites halfway. One more action frees it.';
  } else if (ev.type === 'cut') {
    sfx.saw(); sfx.crack();
    sawAnim = 1;
    trauma = Math.min(1, trauma + (settings.reduceShake ? 0.08 : 0.32));
    const b = level.blocks[ev.block];
    const p = cellToWorld(b.x, b.y);
    burst(new THREE.Vector3(p.x, 0.7, p.z), ev.good ? 0x9fdcf7 : 0xe8e4da, 18);
    if (ev.cracked.length > 1) {
      sfx.splash();
      banner('The thin ice cracks open!');
      for (const [cx, cy] of ev.cracked.slice(1)) {
        const cp = cellToWorld(cx, cy);
        burst(new THREE.Vector3(cp.x, 0.25, cp.z), 0x3d7ea6, 10, 1.5);
      }
    }
    line = ev.stage === 2 ? 'Deep blue — premium ice on the sled.'
      : ev.stage === 1 ? 'Clear ice, sawn clean and loaded.'
      : ev.stage === 0 ? 'Thin ice cracks and spoils on the sled.'
      : 'White-rotten — spoiled, but loaded all the same.';
  } else if (ev.type === 'unload') {
    sfx.thunk();
    trauma = Math.min(1, trauma + (settings.reduceShake ? 0.05 : 0.18));
    line = ev.spoiled
      ? `Hauled home: ${ev.points} good, ${ev.spoiled} spoiled.`
      : `Hauled home: ${ev.points} good block${ev.points === 1 ? '' : 's'} for the ice-house.`;
    if (state.status === 'playing') banner(`${state.delivered} of ${level.quota} at the dock`);
  }
  cutterTarget.copy(cellToWorld(state.pos.x, state.pos.y));
  level.blocks.forEach((_, bi) => syncBlock(bi));
  syncWater();
  syncSledLoad();
  refreshHud(line || undefined);
  if (state.status === 'won') {
    screen = 'win';
    ranks[level.n] = ranks[level.n] === 'S' ? 'S' : state.rank;
    saveRanks();
    sfx.win();
    $('win-stamp').textContent = state.rank;
    $('win-line').textContent =
      `${level.name} hauled in ${state.moves} moves (par ${level.par}) — ` +
      `${state.delivered} blocks at the dock` +
      (state.deliveredDeep ? `, ${state.deliveredDeep} of them deep blue` : '') +
      (state.deliveredSpoiled ? `, ${state.deliveredSpoiled} spoiled caps the stamp` : ', not one spoiled') +
      '. The frost-stamp is yours.';
    $('next-btn').textContent = level.n < LEVELS.length ? 'Next lake' : 'Back to the board';
    setTimeout(() => { if (screen === 'win') show('win'); }, 650);
  } else if (state.status === 'lost') {
    screen = 'lost';
    sfx.lose();
    const why = {
      thaw: ['The thaw takes the lake', `Move ${state.moves} — the ice softens past saving with ${state.delivered} of ${level.quota} hauled home.`],
      spoiled: ['The ice-house refuses the load', `Too much spoiled ice on the sled. The keeper shakes his head at the dock.`],
      bare: ['No good ice remains', 'Every block left is rotten or under water. The quota cannot be met.'],
    }[state.lostReason] || ['The haul fails', ''];
    $('lost-title').textContent = why[0];
    $('lost-line').textContent = why[1] + ' Restart is free — the dawn comes again.';
    setTimeout(() => { if (screen === 'lost') show('lost'); }, 650);
  }
  return result;
}

// ---- input: discrete taps and keys only ----
function tryCut() {
  const target = currentTarget();
  if (target) return doAction({ type: 'cut', block: target.block });
  // No block in reach: name the denial through the sim.
  const anyBlock = state.blocks[0];
  return doAction({ type: 'cut', block: anyBlock === undefined ? -1 : anyBlock });
}
function stepTowardCell(cx, cy) {
  // One BFS step toward a goal cell (or beside it), avoiding
  // blocks, dock and open water.
  const blocked = (x, y) => x < 0 || y < 0 || x >= level.w || y >= level.h ||
    state.blocks.some((i) => level.blocks[i].x === x && level.blocks[i].y === y) ||
    (level.dock.x === x && level.dock.y === y) ||
    state.water.includes(`${x},${y}`);
  const goals = new Set();
  if (!blocked(cx, cy)) goals.add(`${cx},${cy}`);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const gx = cx + dx, gy = cy + dy;
    if (!blocked(gx, gy)) goals.add(`${gx},${gy}`);
  }
  const queue = [{ x: state.pos.x, y: state.pos.y, first: null }];
  const seen = new Set([`${state.pos.x},${state.pos.y}`]);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.first && goals.has(`${cur.x},${cur.y}`)) return doAction(cur.first);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (blocked(nx, ny) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ x: nx, y: ny, first: cur.first || { type: 'move', dx, dy } });
    }
  }
  refreshHud('No dry-footed way there — the cracks have the say.');
  sfx.deny();
  return { ok: false };
}

const raycaster = new THREE.Raycaster();
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (screen !== 'play') return;
  const ndc = new THREE.Vector2(
    (e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(world.children, true);
  for (const hit of hits) {
    let obj = hit.object;
    while (obj && obj !== world) {
      if (obj.userData.block !== undefined && obj.visible) {
        const bi = obj.userData.block;
        if (adjacent(state.pos, level.blocks[bi])) {
          chosenBlock = bi;
          return tryCut();
        }
        return stepTowardCell(level.blocks[bi].x, level.blocks[bi].y);
      }
      if (obj.userData.dock) {
        if (adjacent(state.pos, level.dock)) return doAction({ type: 'unload' });
        return stepTowardCell(level.dock.x, level.dock.y);
      }
      if (obj.userData.cell) {
        const { x, y } = obj.userData.cell;
        const dx = x - state.pos.x, dy = y - state.pos.y;
        if (Math.abs(dx) + Math.abs(dy) === 1) return doAction({ type: 'move', dx, dy });
        return stepTowardCell(x, y);
      }
      obj = obj.parent;
    }
  }
});

addEventListener('keydown', (e) => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if (k === 'tab') {
    e.preventDefault();
    if (screen !== 'play') return;
    const near = state.blocks.filter((i) => adjacent(state.pos, level.blocks[i]));
    if (near.length > 1) {
      const idx = near.indexOf(chosenBlock);
      chosenBlock = near[(idx + 1) % near.length];
      sfx.tick();
      refreshHud();
    }
    return;
  }
  if (screen === 'menu' && (k === 'enter' || k === ' ')) { e.preventDefault(); startLevel(1); return; }
  if (k === 'escape') { if (screen === 'play' || screen === 'pause') toMenu(); return; }
  if (k === 'm') { settings.sound = !settings.sound; saveSettings(); syncSettings(); return; }
  if (screen === 'play' && k === 'p') { screen = 'pause'; show('pause'); return; }
  if (screen === 'pause' && (k === 'p' || k === 'enter')) { screen = 'play'; show(null); return; }
  if (screen !== 'play') return;
  const dirs = {
    w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1],
    a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0],
  };
  if (dirs[k]) { e.preventDefault(); doAction({ type: 'move', dx: dirs[k][0], dy: dirs[k][1] }); }
  else if (k === ' ') { e.preventDefault(); tryCut(); }
  else if (k === 'enter') { e.preventDefault(); doAction({ type: 'unload' }); }
  else if (k === '.') doAction({ type: 'wait' });
  else if (k === 'r') startLevel(level.n);
  else if (k === 'q') azimuthTarget += Math.PI / 4;
  else if (k === 'e') azimuthTarget -= Math.PI / 4;
});

$('play-btn').addEventListener('click', () => { ensureAudio(); sfx.tick(); startLevel(1); });
$('how-btn').addEventListener('click', () => show('how'));
$('settings-btn').addEventListener('click', () => show('settings'));
document.querySelectorAll('.close-btn').forEach((btn) =>
  btn.addEventListener('click', () => show(screen === 'menu' ? 'menu' : null)));
$('cut-btn').addEventListener('click', () => { ensureAudio(); tryCut(); });
$('unload-btn').addEventListener('click', () => { ensureAudio(); doAction({ type: 'unload' }); });
$('wait-btn').addEventListener('click', () => { ensureAudio(); doAction({ type: 'wait' }); });
$('restart-btn').addEventListener('click', () => startLevel(level.n));
$('pause-btn').addEventListener('click', () => { if (screen === 'play') { screen = 'pause'; show('pause'); } });
$('mute-btn').addEventListener('click', () => { settings.sound = !settings.sound; saveSettings(); syncSettings(); });
$('menu-btn').addEventListener('click', toMenu);
$('resume-btn').addEventListener('click', () => { screen = 'play'; show(null); });
$('pause-menu-btn').addEventListener('click', toMenu);
$('next-btn').addEventListener('click', () => {
  if (level.n < LEVELS.length) startLevel(level.n + 1); else toMenu();
});
$('win-menu-btn').addEventListener('click', toMenu);
$('retry-btn').addEventListener('click', () => startLevel(level.n));
$('lost-menu-btn').addEventListener('click', toMenu);
document.querySelectorAll('button').forEach((btn) =>
  btn.addEventListener('mouseenter', () => { if (audioCtx) sfx.tick(); }));

function syncSettings() {
  $('set-sound').checked = settings.sound;
  $('set-volume').value = settings.volume;
  $('set-shake').checked = settings.reduceShake;
  $('set-flash').checked = settings.reduceFlash;
  $('mute-btn').textContent = settings.sound ? 'Snd' : 'Mut';
}
$('set-sound').addEventListener('change', (e) => { settings.sound = e.target.checked; saveSettings(); syncSettings(); });
$('set-volume').addEventListener('input', (e) => { settings.volume = Number(e.target.value); saveSettings(); });
$('set-shake').addEventListener('change', (e) => { settings.reduceShake = e.target.checked; saveSettings(); });
$('set-flash').addEventListener('change', (e) => { settings.reduceFlash = e.target.checked; saveSettings(); });

// ---- camera + animation ----
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (contextLost) return;
  elapsed += dt;
  trauma = Math.max(0, trauma - dt * 2.4);
  sawAnim = Math.max(0, sawAnim - dt * 2.2);
  azimuth += (azimuthTarget - azimuth) * Math.min(1, dt * 6);

  // Cutter glides cell to cell; sled trails behind the facing.
  const before = cutterPos.clone();
  cutterPos.lerp(cutterTarget, Math.min(1, dt * 7));
  const speed = before.distanceTo(cutterPos) / Math.max(dt, 0.001);
  walkPhase += dt * (2 + speed * 5);
  let df = facingTarget - facing;
  while (df > Math.PI) df -= Math.PI * 2;
  while (df < -Math.PI) df += Math.PI * 2;
  facing += df * Math.min(1, dt * 9);
  if (cutter) {
    const bob = Math.abs(Math.sin(walkPhase * 3.2)) * 0.05 * Math.min(1, speed);
    cutter.position.set(cutterPos.x, bob, cutterPos.z);
    cutter.rotation.y = facing;
    const legL = cutter.children.find((c) => c.name === 'legL');
    const legR = cutter.children.find((c) => c.name === 'legR');
    const swing = Math.sin(walkPhase * 3.2) * 0.5 * Math.min(1, speed);
    if (legL) legL.rotation.x = swing;
    if (legR) legR.rotation.x = -swing;
    const saw = cutter.children.find((c) => c.name === 'saw');
    if (saw) {
      saw.position.z = 0.1 + Math.sin(elapsed * 26) * 0.16 * sawAnim;
      saw.rotation.x = 0.35 + Math.sin(elapsed * 26) * 0.14 * sawAnim;
    }
    const armR = cutter.children.find((c) => c.name === 'armR');
    if (armR) armR.rotation.x = -sawAnim * 0.7 + Math.sin(elapsed * 26) * 0.2 * sawAnim;
  }
  if (sledGroup) {
    const back = new THREE.Vector3(-Math.sin(facing), 0, -Math.cos(facing));
    const target = cutterPos.clone().addScaledVector(back, 1.25);
    sledGroup.position.lerp(new THREE.Vector3(target.x, 0.02, target.z), Math.min(1, dt * 5));
    sledGroup.rotation.y = facing;
  }
  if (targetRing && targetRing.visible) {
    const pulse = 1 + Math.sin(elapsed * 5) * 0.07;
    targetRing.scale.set(pulse, pulse, 1);
  }
  if (snowPoints) {
    const pos = snowPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - dt * 0.85;
      if (y < 0) y = 16;
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(elapsed * 1.4 + i) * dt * 0.35);
    }
    pos.needsUpdate = true;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.vel.y -= dt * 6.5;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.scale.setScalar(Math.max(0.01, p.life));
    if (p.life <= 0) { scene.remove(p.mesh); particles.splice(i, 1); }
  }

  // Camera: framed on the lake, gentle menu drift, trauma shake.
  const span = Math.max(level.w, level.h) * CELL;
  const aspect = innerWidth / innerHeight;
  const dist = span * (aspect < 0.8 ? 3.25 : aspect < 1.3 ? 1.78 : 1.52);
  const menuDrift = screen === 'menu' ? Math.sin(elapsed * 0.14) * 0.16 : 0;
  const ang = azimuth + menuDrift;
  const shake = settings.reduceShake ? 0 : trauma * trauma * 0.35;
  camera.position.set(
    Math.sin(ang) * dist * 0.66 + (Math.random() - 0.5) * shake,
    dist * 0.6 + (Math.random() - 0.5) * shake,
    Math.cos(ang) * dist * 0.94);
  camera.lookAt(0.3, 0.35, -0.7);
  renderer.render(scene, camera);
}

// ---- boot ----
syncSettings();
buildWorld();
buildCards();
const levelParam = Number(params.get('level'));
if (levelParam >= 1 && levelParam <= LEVELS.length) {
  startLevel(levelParam);
} else {
  screen = 'menu';
  show('menu');
  refreshHud();
}
requestAnimationFrame(frame);

// Test hook (render-check / playtests): state snapshot + actions.
window.__ice = {
  version: VERSION,
  state() {
    return {
      version: VERSION, screen, level: level.n, moves: state.moves,
      par: level.par, quota: level.quota, budget: level.budget,
      status: state.status, rank: state.rank,
      pos: { ...state.pos }, sled: state.sled.length,
      sledGood: state.sled.filter((c) => c.good).length,
      delivered: state.delivered, deliveredDeep: state.deliveredDeep,
      deliveredSpoiled: state.deliveredSpoiled,
      water: state.water.length,
      readout: $('readout').textContent,
      cutReadout: $('cut-readout').textContent,
      sealedChips: document.querySelectorAll('#rule-chips .chip.sealed').length,
      settings: { ...settings },
    };
  },
  act(action) { return doAction(action); },
  start(n) { startLevel(n); },
  menu() { toMenu(); },
};
