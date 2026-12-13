// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/arcade/arcade.js <<<<<
// The Arcade (base room, no games yet): reached by its hot pink portal on the Gallery's portal wall (bottom row, right).
//   The room:  10 m by 8 m, a 3.6 m ceiling. A black carpet, black gloss panels along the bottom of the walls, dark
//              walls above, a black ceiling. Neon rims run all the way round where the walls meet the floor and the
//              ceiling and up the four corners, washing their color onto the walls, the ceiling and the floor, with a
//              soft colored light from each corner.
//   The light show (lightshow.js, Nate Dec 4, even pattern Dec 11): the floor, the walls and the ceiling covered in an
//              even arcade carpet pattern of glowing retro shapes, a holo lava lamp of a room. Eight switches in a row
//              in the back wall's corner play with it, for everyone: Off, Shapes, Color, Size, Movement, Speed, Layers,
//              Brightness.
//              Off: the shapes go still, each kind its own hot color, and light up wherever people step. Color also colors the neon and the corner lights; its last color,
//              Arcade, drifts through all the hot colors.
//   The back wall (behind you as you come in): the way home, a gold portal with "Gallery" written in gold over it.
//   The centerpiece (cabinet.js, Nate Dec 12): the Star Shooter ship built big, hovering in the middle of the room
//              over a gold ringed pad of emerald light, shown at an angle like a car in a showroom (nose toward you
//              and off to your right). In the far left corner, a black and gold arcade console with amethyst crystal
//              fins, turned toward the door; its screen shows the Arcade menu. Click either: the view glides up to
//              the console's screen, fades, and Star Shooter takes the whole screen (games/shooter/shooter.js);
//              leaving the game fades you back to standing in front of the console. You walk round both.
//   The rest of the floor is kept clear: the games come later, each its own module.
// Everything a site room has: the name box (skipped when you come in from another room), snowmen walking about, chat,
// who's here, and the ⌨ instructions bottom right.
// =====================================================================================================================
import * as THREE from 'three';
import { ref, set, get, update, remove, push, onValue, onDisconnect,
         query, orderByChild, startAt, endAt, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { db, myId, S, hooks, EYE, renderer, scene, camera, canvas, BASE_FOV, envMap,
         std, RAINBOW, RAINBOW_CSS, colorIndex, makeLabel, PHONE } from '../../shared/core.js';
import { sfx, setupMute } from '../../shared/sounds.js';
import { inRoom } from '../../shared/world.js';
import { setupHud } from '../../shared/hud.js';
import { swapTo, takeSwap } from '../../swap.js';
import { makePortalFrame } from '../../ui/portalframe.js';
import { lightPanel } from '../../ui/lightpanel.js';
import { wallText } from '../../ui/walltext.js';
import { makeLightShow, SHAPES, MOVES, SIZES, SPEEDS, LAYERS, BRIGHTS } from './lightshow.js';
import { homeSpot } from '../gallery/wall.js';
import { build as buildCabinet, LAYOUT as CAB_LAYOUT } from './cabinet.js';
import { startShooter } from '../../games/shooter/shooter.js';

const KEY = 'arcade';                // (its place in the database)
const HX = 5, HZ = 4, RH = 3.6;      // half the room's width and length, its height
const WALK = 2.2;                    // walking speed, meters a second
const PANEL = 1.0;                   // the black gloss panels' height along the bottom of the walls
const CAB = CAB_LAYOUT.console;   // the console (cabinet.js): in the far left corner, turned toward the door; how close you can walk to it
const SHIP = CAB_LAYOUT.ship;     // the big ship hovering in the middle of the room

setupHud();
document.querySelector('#ui h1').textContent = 'Arcade';
document.title = 'Arcade';
renderer.toneMappingExposure = 1.25;
scene.background = new THREE.Color(0x050408);

// ---------- The room ----------
const room = new THREE.Group();
scene.add(room);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
function surface(w, h, mat, x, y, z, rx, ry, tile) {   // (a flat surface facing into the room; tile: meters one picture covers)
  const m = new THREE.Mesh(tile ? uvScale(new THREE.PlaneGeometry(w, h), w / tile, h / tile) : new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
  m.receiveShadow = true;
  room.add(m);
  return m;
}
// the carpet: black pile, fine and dark (the glowing shapes on it are the light show's, lightshow.js)
const carpet = (() => {
  const N = PHONE ? 512 : 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  let seed = 23;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#07050c'; g.fillRect(0, 0, N, N);
  for (let i = 0; i < N * 40; i++) {   // (the pile: fine dark speckle)
    const v = 8 + r() * 14;
    g.fillStyle = `rgb(${v},${v * 0.8},${v * 1.3})`;
    g.fillRect(r() * N, r() * N, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
})();
const floor = surface(HX * 2, HZ * 2, carpet, 0, 0, 0, -Math.PI / 2, 0, 1.6);
floor.userData.floor = true;
surface(HX * 2, HZ * 2, new THREE.MeshStandardMaterial({ color: 0x040306, roughness: 0.9 }), 0, RH, 0, Math.PI / 2, 0);
const WALLS = [   // (each wall: its middle, which way it faces, its length)
  { x: 0, z: -HZ, ry: 0, len: HX * 2 },            // the front wall (straight ahead as you come in)
  { x: 0, z: HZ, ry: Math.PI, len: HX * 2 },       // the back wall (the way home)
  { x: -HX, z: 0, ry: Math.PI / 2, len: HZ * 2 },  // the left wall
  { x: HX, z: 0, ry: -Math.PI / 2, len: HZ * 2 }   // the right wall
];
const wallMat = new THREE.MeshStandardMaterial({ color: 0x0f0c16, roughness: 0.85 });
const blackGloss = new THREE.MeshPhysicalMaterial({ color: 0x07060a, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06, envMap, envMapIntensity: 0.6 });
for (const w of WALLS) {
  const along = new THREE.Vector3(Math.cos(w.ry), 0, -Math.sin(w.ry)), inward = new THREE.Vector3(Math.sin(w.ry), 0, Math.cos(w.ry));
  const place = (mesh, a, y, out) => { mesh.position.copy(new THREE.Vector3(w.x, y, w.z).addScaledVector(along, a).addScaledVector(inward, out)); mesh.rotation.y = w.ry; room.add(mesh); return mesh; };
  place(new THREE.Mesh(new THREE.PlaneGeometry(w.len, RH - PANEL), wallMat), 0, PANEL + (RH - PANEL) / 2, 0).receiveShadow = true;
  // the black gloss panels along the bottom, with thin dark seams between them
  const n = Math.round(w.len / 1.25), step = w.len / n;
  for (let i = 0; i < n; i++) place(new THREE.Mesh(new RoundedBoxGeometry(step - 0.012, PANEL, 0.03, 2, 0.006), blackGloss), -w.len / 2 + step * (i + 0.5), PANEL / 2, 0.015);
  place(new THREE.Mesh(new RoundedBoxGeometry(w.len, 0.035, 0.05, 2, 0.01), blackGloss), 0, PANEL + 0.0175, 0.025);   // (the cap along the panels' top)
}

// ---------- Neon: rims all the way round at the floor and the ceiling, and up the four corners ----------
// hot arcade colors; the last, Arcade, drifts through all the others
const NEON_COLORS = [['Hot Pink', 0xff2fa8], ['Electric Purple', 0xa13cff], ['Laser Blue', 0x2f7bff], ['Neon Green', 0x2fff6a],
                     ['Blaze Orange', 0xff6a1a], ['Electric Yellow', 0xffe21a], ['Hot Red', 0xff2335], ['Arcade', null]];
const DRIFT = NEON_COLORS.length - 1;
const neonMats = [];   // { mat, core }
const GLOW = [[1, 1.0, true], [2.2, 0.42, false], [4.5, 0.16, false], [9, 0.06, false]];   // [size, opacity, is the core]
function neonMat(opacity, core, map) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: map || null, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false });
  neonMats.push({ mat, core });
  return mat;
}
function fadeTex(brightAtTop) {   // (white fading to black, for the glow washing off a tube)
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  for (const [at, v] of [[0, 1], [0.25, 0.45], [0.55, 0.14], [1, 0]]) grd.addColorStop(brightAtTop ? at : 1 - at, `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`);
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const IN = 0.05, TOP_Y = RH - 0.06, LOW_Y = 0.06;
const tubeMats = GLOW.map(([, op, core]) => neonMat(op, core));
const down = fadeTex(true), up = fadeTex(false);
const washMats = { ceil: neonMat(0.55, false, up), wallTop: neonMat(0.45, false, down), wallLow: neonMat(0.4, false, up), floor: neonMat(0.35, false, up) };
const tube = (len, x, y, z, ry, upright) => GLOW.forEach(([k], i) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, len, 10), tubeMats[i]);
  if (!upright) { m.rotation.z = Math.PI / 2; m.rotation.y = ry; }
  m.position.set(x, y, z);
  room.add(m);
});
for (const w of WALLS) {
  const side = new THREE.Group();
  side.position.set(w.x, 0, w.z); side.rotation.y = w.ry;
  room.add(side);
  const L = w.len - IN * 2;
  for (const y of [TOP_Y, LOW_Y]) GLOW.forEach(([k], i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, L, 10), tubeMats[i]);
    m.rotation.z = Math.PI / 2; m.position.set(0, y, IN);
    side.add(m);
  });
  const wash = (w2, h, mat, y, z, flat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, h), mat); m.position.set(0, y, z); if (flat) m.rotation.x = flat; side.add(m); };
  wash(w.len, 0.9, washMats.ceil, RH - 0.004, 0.45, Math.PI / 2);   // (on the ceiling, brightest at the wall)
  wash(w.len, 0.7, washMats.wallTop, RH - 0.35, 0.004);              // (down the top of the wall)
  wash(w.len, 0.8, washMats.wallLow, 0.4, 0.034);                    // (up the panels from the floor rim)
  wash(w.len, 0.8, washMats.floor, 0.004, 0.4, -Math.PI / 2);        // (out across the carpet)
}
for (const sx of [-1, 1]) for (const sz of [-1, 1]) tube(RH - 0.12, sx * (HX - IN), RH / 2, sz * (HZ - IN), 0, true);   // (up the corners)
scene.add(new THREE.HemisphereLight(0x8a78b0, 0x0a0610, 0.5));
const cornerLights = [];
if (!PHONE) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const l = new THREE.PointLight(0xffffff, 2.2, 7.5, 1.6);
  l.position.set(sx * (HX - 0.4), RH - 0.4, sz * (HZ - 0.4));
  scene.add(l); cornerLights.push(l);
}
const centerLight = new THREE.PointLight(0xffffff, PHONE ? 2.5 : 1.2, 9, 1.4);   // (a soft fill from over the middle, in the neon's color)
centerLight.position.set(0, RH - 0.3, 0);
scene.add(centerLight);

// ---------- The back wall: the way home (a gold portal, "Gallery" in gold over it) and the light panel ----------
const home = makePortalFrame({ swirl: 'gold' });
home.group.scale.setScalar(1.5);
home.group.position.set(0, 1.5, HZ - 0.045 * 1.5); home.group.rotation.y = Math.PI;   // (the middle of the back wall: behind you as you come in)
scene.add(home.group);
const homeWords = wallText('Gallery', { height: 0.24, glow: '#ffc35a' });   // (under the frame)
homeWords.position.set(0, 0.78, HZ - 0.004); homeWords.rotation.y = Math.PI;
scene.add(homeWords);
// ---------- The light show and its eight switches (back wall, its right corner as you face it) ----------
const SWITCHES = [['off', 'Off'], ['shape', 'Shapes'], ['color', 'Color'], ['size', 'Size'], ['move', 'Movement'], ['speed', 'Speed'], ['layers', 'Layers'], ['bright', 'Brightness']];
const SW_Y = 1.3, SW_STEP = 0.24, SW_X0 = -(HX - 0.35);   // (the first switch nearest the corner, the rest toward the portal)
const show = makeLightShow({ HX, HZ, RH, PANEL, keepOut: [
  { x: 0, y: 1.85, w: 2.4, h: 2.6 },                                                  // (the portal home, its lamp and "Gallery" under it)
  { x: SW_X0 + SW_STEP * (SWITCHES.length - 1) / 2, y: SW_Y - 0.05, w: SW_STEP * SWITCHES.length + 0.3, h: 0.7 }   // (the switches)
] });
scene.add(show.group);
// ---------- The centerpiece (cabinet.js, Nate Dec 12): the big Star Shooter ship in the middle, the console front left ----------
const cabinet = buildCabinet({ envMap });
cabinet.position.set(0, 0, 0);   // (cabinet.js places the ship and the console in the room itself)
scene.add(cabinet);
const panels = {};
SWITCHES.forEach(([key, name], i) => {
  const p = lightPanel(0xff2fa8);
  p.position.set(SW_X0 + SW_STEP * i, SW_Y, HZ - 0.002); p.rotation.y = Math.PI;   // (facing into the room)
  for (const m of p.userData.solid) m.userData.lightSwitch = key;
  scene.add(p);
  const words = wallText(name, { height: 0.07, maxWidth: SW_STEP - 0.02 });
  words.position.set(SW_X0 + SW_STEP * i, SW_Y - 0.165, HZ - 0.003); words.rotation.y = Math.PI;
  scene.add(words);
  panels[key] = p;
});
// what the switches are set to (shared through arcade/game/neon for the color, arcade/game/lights for the rest)
let neonIndex = -1;
const lights = { off: 0, shape: 0, size: 1, move: 0, speed: 1, layers: 1, bright: 1 };
const roomColor = new THREE.Color(NEON_COLORS[0][1]);
function applyColor(col) {   // the neon, the corner lights, the light show and the switches' orbs
  const hot = col.clone().lerp(new THREE.Color(0xffffff), 0.3);   // (the core a little white-hot, but clearly the color)
  for (const n of neonMats) n.mat.color.copy(n.core ? hot : col);
  for (const l of cornerLights) l.color.copy(col);
  centerLight.color.copy(col).lerp(new THREE.Color(0xffffff), 0.4);
  show.color(col);
  for (const [key, p] of Object.entries(panels)) p.userData.setColor(key === 'off' && !lights.off ? 0x2a2630 : col);
}
function driftColor(t) {   // Arcade: through every hot color, about four seconds on each, blending between
  const n = DRIFT, k = (t / 4) % n, i = Math.floor(k), f = k - i;
  const e = f * f * (3 - 2 * f);
  return new THREE.Color(NEON_COLORS[i][1]).lerp(new THREE.Color(NEON_COLORS[(i + 1) % n][1]), e);
}
function setNeon(i) {
  i = Number.isInteger(i) && i >= 0 && i < NEON_COLORS.length ? i : 0;
  if (i === neonIndex) return;
  neonIndex = i;
  if (i !== DRIFT) { roomColor.set(NEON_COLORS[i][1]); applyColor(roomColor); }
}
function setLights(v) {
  v = v && typeof v === 'object' ? v : {};
  const pick = (x, n, d) => (Number.isInteger(x) && x >= 0 && x < n ? x : d);
  lights.off = v.off ? 1 : 0;
  lights.shape = pick(v.shape, SHAPES.length, 0); lights.size = pick(v.size, SIZES.length, 1);
  lights.move = pick(v.move, MOVES.length, 0); lights.speed = pick(v.speed, SPEEDS.length, 1);
  lights.layers = pick(v.layers, LAYERS.length, 1); lights.bright = pick(v.bright, BRIGHTS.length, 1);
  show.set({ off: lights.off, shape: lights.shape, size: lights.size, move: lights.move, speed: lights.speed, layers: lights.layers, bright: lights.bright });
  if (neonIndex !== DRIFT) applyColor(roomColor);   // (the Off switch's orb lights or dims; drifting, the frame loop does it)
}
setNeon(0);
setLights({});
function flipSwitch(key) {   // a click on a switch: the next option, for everyone
  if (!S.myName) return;
  let says;
  if (key === 'color') {
    const i = (Math.max(0, neonIndex) + 1) % NEON_COLORS.length;
    set(ref(db, KEY + '/game/neon'), i).catch(() => {});
    setNeon(i);
    says = `💡 ${NEON_COLORS[i][0]}`;
  } else {
    const next = { ...lights };
    if (key === 'off') next.off = lights.off ? 0 : 1;
    if (key === 'shape') next.shape = (lights.shape + 1) % SHAPES.length;
    if (key === 'size') next.size = (lights.size + 1) % SIZES.length;
    if (key === 'move') next.move = (lights.move + 1) % MOVES.length;
    if (key === 'speed') next.speed = (lights.speed + 1) % SPEEDS.length;
    if (key === 'layers') next.layers = (lights.layers + 1) % LAYERS.length;
    if (key === 'bright') next.bright = (lights.bright + 1) % BRIGHTS.length;
    set(ref(db, KEY + '/game/lights'), next).catch(() => {});
    setLights(next);
    says = key === 'off' ? (next.off ? '✨ Off: step and see' : '✨ Light show on')
         : key === 'shape' ? `✨ Shapes: ${SHAPES[next.shape]}` : key === 'size' ? `✨ Size: ${SIZES[next.size]}`
         : key === 'move' ? `✨ Movement: ${MOVES[next.move]}` : key === 'speed' ? `✨ Speed: ${SPEEDS[next.speed]}`
         : key === 'layers' ? `✨ Layers: ${LAYERS[next.layers]}` : `✨ Brightness: ${BRIGHTS[next.bright]}`;
  }
  hooks.banner(says, 1.5);
  try { sfx.ping(); } catch (e) {}
}
onValue(ref(db, KEY + '/game/neon'), snap => setNeon(snap.val()));      // (someone else turned it, or how the room was left)
onValue(ref(db, KEY + '/game/lights'), snap => setLights(snap.val()));
const flash = document.createElement('div');
flash.style.cssText = 'position:fixed; inset:0; background:linear-gradient(#020308 0%, #060a16 65%, #0d1526 100%); opacity:0; pointer-events:none; transition:opacity 0.35s; z-index:40;';
document.body.appendChild(flash);
let leaving = false;
function goHome() {
  if (leaving) return;
  leaving = true;
  me.tx = me.tz = null; marker.visible = false;
  try { sfx.ping(); } catch (e) {}
  const t0 = performance.now();
  (function glowUp() { const e = Math.min((performance.now() - t0) / 450, 1); home.flare(e * e); if (e < 1) requestAnimationFrame(glowUp); })();
  setTimeout(() => { flash.style.opacity = '1'; }, 300);
  const spot = homeSpot('arcade');   // (back in the gallery just in front of the Arcade's portal, facing into the room)
  setTimeout(() => {   // (off this room's list first, so you don't show in two rooms at once)
    let gone = false;
    const go = () => { if (!gone) { gone = true; swapTo('gallery', spot); } };
    remove(ref(db, KEY + '/presence/' + myId)).catch(() => {}).then(go);
    setTimeout(go, 1000);
  }, 700);
}

// ---------- Other people: a standing snowman with a name tag, gliding to wherever they walk ----------
const avatars = {};
const footShadow = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.5)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.22)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
})();
function makeAvatar(name, c) {
  const g = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), footShadow);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.01;
  g.add(shadow);
  const mat = std(new THREE.Color(RAINBOW[c]), 0.75);
  for (const [r, y] of [[0.28, 0.28], [0.21, 0.74], [0.15, 1.1]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat);
    b.position.y = y; b.castShadow = true;
    g.add(b);
  }
  const label = makeLabel(name, RAINBOW_CSS[c]);
  label.position.y = 1.47;
  g.add(label);
  g.traverse(o => { o.userData.avatar = true; });
  scene.add(g);
  return { g, name, c };
}
const LIMIT_X = HX - 0.45, LIMIT_Z = HZ - 0.45;
function clampSpot(x, z) {
  x = Math.max(-LIMIT_X, Math.min(LIMIT_X, x)); z = Math.max(-LIMIT_Z, Math.min(LIMIT_Z, z));
  for (const B of [CAB, SHIP]) {   // (round the console and the ship, never through them)
    const dx = x - B.x, dz = z - B.z, d = Math.hypot(dx, dz);
    if (d < B.keep) { if (d < 1e-4) x = B.x + B.keep; else { x = B.x + dx / d * B.keep; z = B.z + dz / d * B.keep; } }
  }
  return [x, z];
}
function refreshAvatars() {
  for (const id of Object.keys(avatars)) {
    const p = S.presence[id];
    if (!p || id === myId || p.name !== avatars[id].name || colorIndex(p) !== avatars[id].c) { scene.remove(avatars[id].g); delete avatars[id]; }
  }
  for (const [id, p] of Object.entries(S.presence)) {
    if (id === myId) continue;
    const fresh = !avatars[id];
    if (fresh) avatars[id] = makeAvatar(p.name, colorIndex(p));
    const a = avatars[id];
    a.tx = Number.isFinite(p.x) ? p.x : 0; a.tz = Number.isFinite(p.z) ? p.z : HZ - 1.3;
    if (fresh) a.g.position.set(a.tx, 0, a.tz);
  }
}
function moveAvatars(dt) {
  for (const a of Object.values(avatars)) {
    const p = a.g.position, dx = a.tx - p.x, dz = a.tz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.001) {
      const step = Math.min(d, WALK * 1.2 * dt);
      p.x += dx / d * step; p.z += dz / d * step;
      a.phase = (a.phase || 0) + step * 5;
    }
    p.y = d > 0.001 ? Math.abs(Math.sin(a.phase)) * 0.08 : 0;
  }
}

// ---------- Who's online ----------
const connEl = document.getElementById('conn');
inRoom(KEY);
hooks.refreshAll = refreshAvatars;

// ---------- Chat (two tabs: what people say, and the room's news) ----------
const msgs = document.getElementById('msgs');
const chatInput = document.getElementById('chatInput');
const newDot = document.getElementById('newDot');
const tabStyle = document.createElement('style');
tabStyle.textContent = `#chatTabs { display: flex; gap: 6px; margin-bottom: 6px; }
  #chatTabs button { position: relative; margin: 0; font-size: 13px; padding: 4px 12px; background: rgba(233,201,143,0.25); color: #f3e6cf; }
  #chatTabs button.on { background: #e9c98f; color: #2a1c10; }
  #roomDot { display: none; position: absolute; top: 1px; right: 1px; width: 8px; height: 8px; border-radius: 50%; background: #ff3b2f; }
  #roomLog { display: none; height: 150px; overflow-y: auto; font-size: 14px; margin-bottom: 8px; word-wrap: break-word; }
  #roomLog .sys { font-style: italic; opacity: 0.75; font-size: 13px; }
  body.roomTab #msgs { display: none; }
  body.roomTab #roomLog { display: block; }
  @media (max-width: 700px) { #roomLog { height: 110px; } }`;
document.head.appendChild(tabStyle);
const chatTabs = document.createElement('div'); chatTabs.id = 'chatTabs';
const chatTabBtn = document.createElement('button'); chatTabBtn.textContent = '💬 Chat';
const roomTabBtn = document.createElement('button'); roomTabBtn.textContent = '🔔 Room';
const roomDot = document.createElement('span'); roomDot.id = 'roomDot';
roomTabBtn.appendChild(roomDot);
chatTabs.append(chatTabBtn, roomTabBtn);
const roomLog = document.createElement('div'); roomLog.id = 'roomLog';
msgs.parentNode.insertBefore(chatTabs, msgs);
msgs.parentNode.insertBefore(roomLog, msgs.nextSibling);
function showTab(r) {
  document.body.classList.toggle('roomTab', r);
  chatTabBtn.classList.toggle('on', !r); roomTabBtn.classList.toggle('on', r);
  if (r) { roomDot.style.display = 'none'; roomLog.scrollTop = roomLog.scrollHeight; } else msgs.scrollTop = msgs.scrollHeight;
}
chatTabBtn.addEventListener('click', () => showTab(false));
roomTabBtn.addEventListener('click', () => showTab(true));
showTab(false);
function addMsg(name, text, mine, c) {
  const div = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = (mine ? 'You' : name) + ': ';
  if (Number.isInteger(c) && c >= 0 && c < 7) b.style.color = RAINBOW_CSS[c];
  div.append(b, document.createTextNode(text));
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  if (!mine) { sfx.ping(); if (!document.body.classList.contains('chatOpen')) newDot.style.display = 'block'; }
}
function addSys(text, c) {
  const div = document.createElement('div'); div.className = 'sys';
  const dot = document.createElement('span'); dot.textContent = '● ';
  if (Number.isInteger(c) && c >= 0 && c < 7) dot.style.color = RAINBOW_CSS[c];
  div.append(dot, document.createTextNode(text));
  roomLog.appendChild(div);
  while (roomLog.children.length > 100) roomLog.removeChild(roomLog.firstChild);
  roomLog.scrollTop = roomLog.scrollHeight;
  if (!document.body.classList.contains('roomTab')) roomDot.style.display = 'block';
}
hooks.addSys = addSys;
const banner = document.getElementById('banner');
let bannerTimer = 0;
hooks.banner = (text, secs = 3) => {
  banner.textContent = text;
  banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('show'), secs * 1000);
};
function logJoinsLeaves(before, after) {
  for (const [id, p] of Object.entries(after)) if (id !== myId && !before[id]) { addSys(`${p.name} joined the room`, colorIndex(p)); sfx.join(); }
  for (const [id, p] of Object.entries(before)) if (id !== myId && !after[id]) { addSys(`${p.name} left the room`, colorIndex(p)); sfx.leave(); }
}
function sendChat() {
  const text = chatInput.value.trim();
  if (!text || !S.myName) return;
  push(ref(db, 'room/chat'), { name: S.myName, text: text.slice(0, 200), t: Date.now(), id: myId, c: S.myHue });
  chatInput.value = '';
  showTab(false);
}
document.getElementById('send').addEventListener('click', sendChat);
chatInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });
setupMute(document.getElementById('mute'));

// ---------- You ----------
const hint = document.getElementById('hint');
hint.textContent = PHONE ? 'Drag to look · tap the floor to walk · the gold portal behind you goes home'
                         : 'Right-drag to look · W A S D to walk · the gold portal behind you goes home · ⌨ bottom right for every key';
takeSwap(KEY);   // (always in at the same spot, however you came)
const me = { x: 0, z: HZ - 1.4, tx: null, tz: null, phase: 0, moving: 0 };   // (a step in from the back wall, the way home behind you)
let yaw = 0, pitch = -0.05;                                                   // (facing into the room)
function mySpot() {
  const x = me.tx != null ? me.tx : me.x, z = me.tz != null ? me.tz : me.z;
  return { x: +x.toFixed(2), z: +z.toFixed(2) };
}
let sentAt = 0, sendTimer = 0;
function sendSpot(now) {
  if (!S.myName) return;
  clearTimeout(sendTimer); sendTimer = 0;
  if (!now && performance.now() - sentAt < 250) { sendTimer = setTimeout(() => sendSpot(true), 250); return; }
  sentAt = performance.now();
  update(ref(db, KEY + '/presence/' + myId), mySpot()).catch(() => {});
}
const marker = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.22, 40),
  new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
marker.rotation.x = -Math.PI / 2;
marker.visible = false;
scene.add(marker);
let markerFade = 0;
function walkTo(x, z) {
  [me.tx, me.tz] = clampSpot(x, z);
  marker.position.set(me.tx, 0.02, me.tz);
  marker.visible = true; markerFade = 1;
  sendSpot(true);
}
function setFov(f) { camera.fov = Math.max(20, Math.min(BASE_FOV, f)); camera.updateProjectionMatrix(); }
camera.position.set(me.x, EYE, me.z);
camera.rotation.set(pitch, yaw, 0);

// ---------- The instructions: the ⌨ button (bottom right) opens a card with every key ----------
const css = document.createElement('style');
css.textContent = `
  #keysBtn { right: 66px; bottom: 16px; font-size: 19px; }   /* (just left of the ☰ menu) */
  #keysBtn.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
  #keysCard { position: fixed; right: 16px; bottom: 66px; z-index: 15; display: none; max-height: calc(100vh - 150px); overflow-y: auto;
    padding: 14px 18px; border-radius: 16px; background: rgba(20,16,12,0.9); color: #f3e6cf; font-size: 14px; line-height: 1.5;
    box-shadow: 0 4px 16px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(201,162,39,0.6); }
  #keysCard.up { display: block; }
  #keysCard h4 { margin: 8px 0 4px; color: #ffd36a; font-size: 14px; letter-spacing: 0.05em; }
  #keysCard h4:first-child { margin-top: 0; }
  #keysCard td { padding: 1px 0; vertical-align: top; }
  #keysCard td:first-child { padding-right: 14px; white-space: nowrap; color: #ffe6a0; font-weight: 600; }
  @media (max-width: 700px) { #keysBtn { right: 58px; bottom: 8px; } #keysCard { right: 8px; bottom: 56px; } }`;
document.head.appendChild(css);
const KEYS = [
  ['Walking', [['W A S D / arrows', 'Walk (left and right arrows turn)'], ['Right-drag', 'Look around'],
    ['Scroll', 'Zoom'], ['R', 'Look straight ahead again'], ['Right-click', 'Close whatever\'s open']]],
  ['The room', [['Gold portal', 'On the back wall, behind you as you come in: back to the Gallery'],
    ['Arcade console', 'In the far left corner (or click the big ship in the middle): plays Star Shooter'],
    ['Light switches', 'In the back wall\'s corner, for everyone: Off (still shapes that light up where you step), Shapes, Color, Size, Movement, Speed, Layers (1, 2, 3), Brightness (bright, brighter, glowing)']]]
];
const keysBtn = document.createElement('button');
keysBtn.id = 'keysBtn'; keysBtn.className = 'corner'; keysBtn.title = 'Instructions'; keysBtn.textContent = '⌨';
const keysCard = document.createElement('div');
keysCard.id = 'keysCard';
keysCard.innerHTML = KEYS.map(([head, rows]) => `<h4>${head}</h4><table>${rows.map(([k, w]) => `<tr><td>${k}</td><td>${w}</td></tr>`).join('')}</table>`).join('');
document.body.append(keysBtn, keysCard);
keysBtn.addEventListener('click', () => { keysBtn.blur(); keysBtn.classList.toggle('on', keysCard.classList.toggle('up')); });
window.addEventListener('close-panels', () => { keysCard.classList.remove('up'); keysBtn.classList.remove('on'); });   // (right-click closes it)

// ---------- Entering ----------
const nameBox = document.getElementById('nameBox');
const nameInput = document.getElementById('nameInput');
try { nameInput.value = localStorage.getItem('hangoutName') || ''; } catch (e) {}
function enterRoom() {
  if (S.myName) return;
  const name = nameInput.value.trim().slice(0, 20);
  if (!name) { nameInput.focus(); return; }
  S.myName = name;
  try { localStorage.setItem('hangoutName', name); } catch (e) {}
  nameBox.style.display = 'none';
  const meRef = ref(db, KEY + '/presence/' + myId);
  onValue(ref(db, '.info/connected'), s => {
    if (s.val() === true) {
      onDisconnect(meRef).remove();
      get(ref(db, KEY + '/presence')).then(ps => {
        if (S.myHue < 0) {
          const used = new Set(Object.entries(ps.val() || {}).filter(([id]) => id !== myId).map(([, p]) => colorIndex(p)));
          let hue = 0;
          while (hue < 7 && used.has(hue)) hue++;
          if (hue >= 7) hue = Object.keys(ps.val() || {}).length % 7;
          S.myHue = hue;
        }
        set(meRef, { name: S.myName, c: S.myHue, t: Date.now(), ...mySpot() });
      });
      connEl.textContent = 'Online';
    } else connEl.textContent = 'Reconnecting…';
  });
  let firstPresence = true;
  onValue(ref(db, KEY + '/presence'), s => {
    const next = s.val() || {};
    if (!firstPresence) logJoinsLeaves(S.presence, next);
    firstPresence = false;
    S.presence = next;
    refreshAvatars();
  });
  const joinTime = Date.now() - 60000;
  onChildAdded(query(ref(db, 'room/chat'), orderByChild('t'), startAt(joinTime)), s => {
    const m = s.val();
    if (m && m.name && m.text) addMsg(m.name, m.text, m.id === myId, m.c);
  });
  get(query(ref(db, 'room/chat'), orderByChild('t'), endAt(Date.now() - 3600000))).then(s => { s.forEach(ch => { remove(ch.ref); }); });
}
document.getElementById('enter').addEventListener('click', enterRoom);
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') enterRoom(); });

// ---------- Keys ----------
const keys = new Set();
const typing = () => { const a = document.activeElement; return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); };
window.addEventListener('keydown', e => {
  if (typing() || !S.myName) return;
  const k = e.key.toLowerCase();
  if (k === 'r' && !e.ctrlKey) { setFov(BASE_FOV); pitch = -0.05; return; }
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
function keyWalk(dt) {
  if (!keys.size || typing() || leaving) return 0;
  if (keys.has('arrowleft')) yaw += 1.8 * dt;
  if (keys.has('arrowright')) yaw -= 1.8 * dt;
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const sd = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  if (!f && !sd) return 0;
  let mx = -Math.sin(yaw) * f + Math.cos(yaw) * sd, mz = -Math.cos(yaw) * f - Math.sin(yaw) * sd;
  const len = Math.hypot(mx, mz); mx /= len; mz /= len;
  me.tx = me.tz = null; marker.visible = false;
  [me.x, me.z] = clampSpot(me.x + mx * WALK * dt, me.z + mz * WALK * dt);
  sendSpot(false);
  return WALK * dt;
}
canvas.addEventListener('wheel', e => { e.preventDefault(); setFov(camera.fov + e.deltaY * 0.03); }, { passive: false });

// ---------- Mouse / touch ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downAt = null, lastX = 0, lastY = 0, pointedHome = false;
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
function pickUnder(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(scene.children, true).find(h => shown(h.object) && !h.object.userData.avatar && h.object !== marker
    && !h.object.isSprite && !(h.object.material && h.object.material.blending === THREE.AdditiveBlending));
  if (!hit) return null;
  if (hit.object.userData.portalFrame) return { home: true };
  if (hit.object.userData.lightSwitch) return { lightSwitch: hit.object.userData.lightSwitch };
  if (hit.object.userData.cabinet) return { cabinet: true };
  if (hit.object.userData.floor) return { floor: hit.point };
  return null;
}
const touchPts = new Map();
let pinchDist = 0;
const pinchSpread = () => { const [a, b] = [...touchPts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', e => {
  if (e.button === 1) return;   // (right-drag turns the view, a right-click alone closes what's open: hud.js)
  if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2) { pinchDist = pinchSpread(); downAt = null; return; }
  downAt = { x: e.clientX, y: e.clientY, look: e.button === 2 || e.pointerType === 'touch', act: e.button === 0 };
  lastX = e.clientX; lastY = e.clientY;
});
const endTouch = e => { touchPts.delete(e.pointerId); if (touchPts.size < 2) pinchDist = 0; };
window.addEventListener('pointercancel', e => { downAt = null; endTouch(e); });
window.addEventListener('pointermove', e => {
  if (touchPts.has(e.pointerId)) touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2 && pinchDist > 0) { const d = pinchSpread(); if (d > 0) setFov(camera.fov * pinchDist / d); pinchDist = d; return; }
  if (downAt && downAt.look) {   // (right-drag to look: the view follows the mouse)
    const k = 0.004 * (camera.fov / BASE_FOV);
    yaw -= (e.clientX - lastX) * k;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - (e.clientY - lastY) * k));
  }
  lastX = e.clientX; lastY = e.clientY;
  if (!downAt && e.target === canvas && !PHONE) {
    const p = pickUnder(e);
    pointedHome = !!(p && p.home);
    canvas.style.cursor = p && (p.home || p.lightSwitch || p.cabinet) ? 'pointer' : 'default';
  }
});
window.addEventListener('pointerup', e => {
  const wasTap = downAt && downAt.act && e.target === canvas && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6;
  downAt = null;
  endTouch(e);
  if (!wasTap || !S.myName || leaving) return;
  const p = pickUnder(e);
  if (!p) return;
  if (p.home) goHome();
  else if (p.lightSwitch) flipSwitch(p.lightSwitch);
  else if (p.cabinet) playShooter();
  else if (p.floor && e.pointerType === 'touch') walkTo(p.floor.x, p.floor.z);   // (tap to walk with a finger only; with a mouse it's W A S D)
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Playing at the cabinet: glide up to its screen, fade, the game takes the screen; back out the same way ----------
let game = null, glide = null;
const hidden = [];
function hideRoomUi(hide) {   // (the room's buttons and words hide while you play: the game has its own)
  if (hide) { for (const el of document.body.children) if (el !== canvas && el !== flash && el.id !== 'starShooter' && el.tagName !== 'SCRIPT' && el.style.display !== 'none') { hidden.push([el, el.style.display]); el.style.display = 'none'; } }
  else { for (const [el, d] of hidden) el.style.display = d; hidden.length = 0; }
}
function playShooter() {
  if (game || glide || leaving || !S.myName) return;
  try { sfx.ping(); } catch (e) {}
  me.tx = me.tz = null; marker.visible = false; keys.clear();
  // in front of the console's screen, looking straight at it (it's turned toward the door, leaning back a little)
  const S2 = CAB_LAYOUT.screen, out = Math.cos(S2.tilt) * 0.58;
  const to = { x: S2.x + Math.sin(S2.ry) * out, y: S2.y + Math.sin(S2.tilt) * 0.58, z: S2.z + Math.cos(S2.ry) * out, yaw: S2.ry, pitch: -S2.tilt };
  glide = { t: 0, from: { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw, pitch }, to };
}
function glideStep(dt) {
  glide.t += dt / 1.2;
  const k = Math.min(1, glide.t), e = k * k * (3 - 2 * k), f = glide.from, g = glide.to;
  let dy = g.yaw - f.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  camera.position.set(f.x + (g.x - f.x) * e, f.y + (g.y - f.y) * e, f.z + (g.z - f.z) * e);
  camera.rotation.set(f.pitch + (g.pitch - f.pitch) * e, f.yaw + dy * e, 0);
  if (k > 0.72) flash.style.opacity = '1';
  if (k >= 1 && !game) {
    glide = null;
    setTimeout(() => {   // (once the fade to dark has finished, the game takes over and the dark lifts)
      hideRoomUi(true);
      game = startShooter({ renderer, envMap, phone: PHONE, onExit: leaveShooter });
      flash.style.opacity = '0';
    }, 380);
  }
}
function leaveShooter() {
  flash.style.transition = 'none'; flash.style.opacity = '1';
  game = null;
  hideRoomUi(false);
  [me.x, me.z] = clampSpot(CAB.x + Math.sin(CAB.ry) * 1.2, CAB.z + Math.cos(CAB.ry) * 1.2);   // (standing in front of the console, facing it)
  yaw = CAB.ry; pitch = -0.05;
  renderer.setSize(window.innerWidth, window.innerHeight);
  requestAnimationFrame(() => { flash.style.transition = 'opacity 0.35s'; flash.style.opacity = '0'; });
}

// ---------- The frame loop ----------
const clock = new THREE.Clock();
let homeGlow = 0;
const lastStep = {};
function stepFrom(id, x, z) {
  const l = lastStep[id];
  if (!l) { lastStep[id] = { x, z }; return; }
  if (Math.hypot(x - l.x, z - l.z) < 0.45) return;
  l.x = x; l.z = z;
  show.step(x, z);
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  if (game) { game.frame(dt); return; }   // (playing: the game draws the whole screen)
  if (glide) { glideStep(dt); show.update(t); cabinet.userData.tick(dt, t); renderer.render(scene, camera); return; }
  let went = keyWalk(dt);
  if (me.tx != null) {
    const dx = me.tx - me.x, dz = me.tz - me.z, d = Math.hypot(dx, dz), step = Math.min(d, WALK * dt);
    if (d > 0.001) {
      const ox = me.x, oz = me.z;
      me.x += dx / d * step; me.z += dz / d * step; went += step;
      [me.x, me.z] = clampSpot(me.x, me.z);   // (slides round the cabinet)
      if (step > 0.001 && Math.hypot(me.x - ox, me.z - oz) < step * 0.3) { me.tx = me.tz = null; marker.visible = false; }   // (blocked by it: stop there)
    }
    if (me.tx != null && d - step < 0.001) { me.x = me.tx; me.z = me.tz; me.tx = me.tz = null; }
  }
  me.phase += went * 4.2;
  me.moving += ((went > 0 ? 1 : 0) - me.moving) * Math.min(1, dt * 8);
  camera.position.set(me.x, EYE + Math.abs(Math.sin(me.phase)) * 0.04 * me.moving, me.z);
  camera.rotation.set(pitch, yaw, 0);
  if (marker.visible && me.tx == null) {
    markerFade -= dt * 2.5;
    marker.material.opacity = Math.max(0, markerFade) * 0.8;
    if (markerFade <= 0) marker.visible = false;
  } else if (marker.visible) marker.material.opacity = 0.8;
  moveAvatars(dt);
  // footsteps for the light show (it shows them while Off): yours and everyone else's, one every half meter or so
  stepFrom('me', me.x, me.z);
  for (const [id, a] of Object.entries(avatars)) stepFrom(id, a.g.position.x, a.g.position.z);
  if (neonIndex === DRIFT) applyColor(driftColor(t));
  show.update(t);
  cabinet.userData.tick(dt, t);
  home.update(t);
  homeGlow += ((pointedHome || leaving ? 1 : 0) - homeGlow) * Math.min(1, dt * 6);
  homeWords.userData.setGlow(homeGlow);
  renderer.render(scene, camera);
});

// ---------- Coming in: everything drawn once behind start.js's cover, then the cover fades ----------
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : window.requestAnimationFrame(f)); window.requestAnimationFrame(f); });
(async () => {
  await frames(4);
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  await frames(2);
  window.dispatchEvent(new Event('room-ready'));
})();
// >>>>> END OF FILE: Haven/rooms/arcade/arcade.js <<<<<
