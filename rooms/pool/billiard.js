// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/pool/billiard.js <<<<<
// The billiard room: a snug room off the Doodle Gallery (about 6 m by 5 m, a 3.2 m ceiling), reached by its red portal on
// the gallery's portal wall. The gold portal in the middle of the back wall here ("Gallery" in gold over it) takes you
// back, in front of Pool's portal there (swap.js).
//   The room:  dark and red, after Nate's Kindroid pictures: a deep oxblood carpet (drawn in code), black wood slats on
//              the ceiling, deep red damask above black wood paneling with carved black and red panels, black lacquered
//              baseboards, chair rail (a thin gold line under it) and crown.
//   The table: the modern black and red pool table (pieces/pooltable.js) in the middle, the balls racked for a game
//              (pieces/poolset.js), three red silk lanterns (pieces/roundlantern.js) in a row over it, small, tall, small,
//              hung high, each throwing a soft warm pool of light down onto the cloth, with real shadows under the balls.
//   The walls: the black cue rack with seven black and red cues (pieces/cuerack.js) on the right wall, the score
//              counter (pieces/scorecounter.js) on the left, the bowling painting on the front wall (straight ahead as you come
//              in), the koi and pool balls paintings on the end walls, each with a hidden light on it from the ceiling.
// Everything a site room has: the name box (skipped when you swap in), snowmen walking about, chat, who's here, and the
// ⌨ instructions bottom right. The game: pool/game.js.
// =====================================================================================================================
import * as THREE from 'three';
import { ref, set, get, update, remove, push, onValue, onDisconnect,
         query, orderByChild, startAt, endAt, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, myId, S, hooks, EYE, renderer, scene, camera, canvas, BASE_FOV,
         std, RAINBOW, RAINBOW_CSS, colorIndex, makeLabel, PHONE } from '../../shared/core.js';
import { sfx, setupMute } from '../../shared/sounds.js';
import { inRoom } from '../../shared/world.js';
import { setupHud } from '../../shared/hud.js';
import { swapTo, takeSwap } from '../../swap.js';
import { make } from '../../shared/materials.js';
import { table, TABLE } from '../../games/pool/pooltable.js';
import { makeGame } from '../../games/pool/game.js';
import { lantern, LANTERN_RED } from './roundlantern.js';
import { scoreCounter } from './scorecounter.js';
import { cueRack } from './cuerack.js';
import { triangle } from '../../games/pool/poolset.js';
import { lightPanel } from '../../ui/lightpanel.js';
import { makePortalFrame } from '../../ui/portalframe.js';
import { wallText } from '../../ui/walltext.js';
import { homeSpot } from '../gallery/wall.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const KEY = 'pool';                  // (its place in the database)
const HX = 3.1, HZ = 2.45, RH = 3.2; // half the room's width and length, its height: snug, about 1.6 m round the table to swing a cue
const WAIN = 1.0;                    // the paneling's height (the chair rail's top)
const WALK = 2.2;                    // walking speed, meters a second
const LANTERNS = [{ x: -0.9, r: 0.1, tall: 1 }, { x: 0, r: 0.1, tall: 2.1, paper: true }, { x: 0.9, r: 0.1, tall: 1 }];   // round, tall paper, round along the table
const LANTERN_LOW = TABLE.BED + 1.25;   // (their bottoms: up out of the way, about 1.25 m over the cloth)

setupHud();
document.querySelector('#ui h1').textContent = 'Pool';
document.title = 'Pool';
renderer.toneMappingExposure = 1.2;

// ---------- Drawing: no bloom here (it made the balls and the black rails glare); the lanterns and lamps carry their
// own soft drawn halos instead ----------
const target = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: PHONE ? 0 : 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());

// ---------- The room ----------
const room = new THREE.Group();
scene.add(room);
const uvScale = (geo, su, sv) => { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv); return geo; };
function surface(w, h, mat, x, y, z, rx, ry, tile) {   // (a flat surface facing into the room; tile: meters one picture covers)
  const m = new THREE.Mesh(uvScale(new THREE.PlaneGeometry(w, h), w / tile, h / tile), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
  m.receiveShadow = true;
  room.add(m);
  return m;
}
const floor = surface(HX * 2, HZ * 2, make('Carpet, oxblood'), 0, 0, 0, -Math.PI / 2, 0, 1.2);
floor.userData.floor = true;
// the ceiling: long black satin wood slats running the room's length, over a dark matte gap (a modern lounge ceiling)
surface(HX * 2, HZ * 2, new THREE.MeshStandardMaterial({ color: 0x060404, roughness: 0.95 }), 0, RH, 0, Math.PI / 2, 0, 1);
{
  const SLAT_W = 0.05, SLAT_D = 0.045, GAP = 0.03, step = SLAT_W + GAP, n = Math.floor((HZ * 2) / step);
  const geo = uvScale(new THREE.BoxGeometry(HX * 2, SLAT_D, SLAT_W), (HX * 2) / 1.2, 1);   // (the grain repeats every 1.2 m along each slat)
  const slats = new THREE.InstancedMesh(geo, make('Wood, black oak slats'), n), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) slats.setMatrixAt(i, m.makeTranslation(0, RH - SLAT_D / 2 - 0.004, -HZ + (HZ * 2 - (n - 1) * step) / 2 + i * step));
  slats.receiveShadow = true;
  room.add(slats);
}
const WALLS = [   // (each wall: its middle, which way it faces, its length)
  { x: 0, z: -HZ, ry: 0, len: HX * 2 },            // the front wall
  { x: 0, z: HZ, ry: Math.PI, len: HX * 2 },       // the back wall (behind you as you come in)
  { x: -HX, z: 0, ry: Math.PI / 2, len: HZ * 2 },  // the left wall
  { x: HX, z: 0, ry: -Math.PI / 2, len: HZ * 2 }   // the right wall (the cue rack)
];
const damask = make('Damask, red'), paneling = make('Wood, black satin'), mahogany = make('Wood, black lacquer'), burl = make('Carved panel, black and red'), gold = make('Gold, polished');
let burlSeed = 11;
const burlRnd = () => (burlSeed = (burlSeed * 16807) % 2147483647) / 2147483647;
function burlCut(geo) {   // (a different part of the burl picture for each panel, some flipped, some turned)
  const uv = geo.attributes.uv, s = 1, ox = 0, oy = 0;   // (the whole carving on each, flipped and turned so neighbors differ)
  const fu = burlRnd() < 0.5, fv = burlRnd() < 0.5, turn = burlRnd() < 0.5;
  for (let i = 0; i < uv.count; i++) {
    let u = uv.getX(i), v = uv.getY(i);
    if (turn) [u, v] = [v, u];
    if (fu) u = 1 - u; if (fv) v = 1 - v;
    uv.setXY(i, ox + u * s, oy + v * s);
  }
  return geo;
}
for (const w of WALLS) {
  const along = new THREE.Vector3(Math.cos(w.ry), 0, -Math.sin(w.ry)), inward = new THREE.Vector3(Math.sin(w.ry), 0, Math.cos(w.ry));
  const at = (a, y, out) => new THREE.Vector3(w.x, y, w.z).addScaledVector(along, a).addScaledVector(inward, out);
  const place = (mesh, a, y, out) => { mesh.position.copy(at(a, y, out)); mesh.rotation.y = w.ry; room.add(mesh); return mesh; };
  // the damask above, the paneling below
  place(new THREE.Mesh(uvScale(new THREE.PlaneGeometry(w.len, RH - WAIN), w.len / 1.1, (RH - WAIN) / 1.1), damask), 0, WAIN + (RH - WAIN) / 2, 0).receiveShadow = true;
  place(new THREE.Mesh(uvScale(new THREE.PlaneGeometry(w.len, WAIN), w.len / 1.2, WAIN / 1.2), paneling), 0, WAIN / 2, 0).receiveShadow = true;
  // carved black and red panels in black frames, all along
  const n = Math.round(w.len / 0.85), step = w.len / n;
  for (let i = 0; i < n; i++) {
    const a = -w.len / 2 + step * (i + 0.5);
    place(new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.6, 0.016, 2, 0.006), mahogany), a, 0.56, 0.008).castShadow = true;
    place(new THREE.Mesh(burlCut(new RoundedBoxGeometry(0.52, 0.52, 0.012, 2, 0.004)), burl), a, 0.56, 0.018);   // (each the carving turned its own way)
  }
  // the baseboard, the chair rail and the crown
  place(new THREE.Mesh(new RoundedBoxGeometry(w.len, 0.2, 0.03, 2, 0.008), mahogany), 0, 0.1, 0.015);
  place(new THREE.Mesh(new RoundedBoxGeometry(w.len, 0.05, 0.045, 2, 0.015), mahogany), 0, WAIN - 0.02, 0.0225);
  place(new THREE.Mesh(new THREE.BoxGeometry(w.len, 0.004, 0.003), gold), 0, WAIN - 0.05, 0.0035);   // (a thin gold line under the chair rail)
  place(new THREE.Mesh(new RoundedBoxGeometry(w.len, 0.16, 0.06, 2, 0.02), mahogany), 0, RH - 0.08, 0.03);
  place(new THREE.Mesh(new RoundedBoxGeometry(w.len, 0.04, 0.1, 2, 0.015), mahogany), 0, RH - 0.17, 0.05);
}

// ---------- The light: dim and warm, the lanterns doing the real work over the table ----------
scene.add(new THREE.HemisphereLight(0xffe2c4, 0x2a1208, 0.95));   // (enough to see the walls and the carpet in the dark red)
const shadowSize = PHONE ? 512 : 1024;
const lanterns = [], lanternSpots = [];
for (const { x: lx, r, tall, paper } of LANTERNS) {
  const below = paper ? r * tall + r * 0.32 + r * 0.55 * 0.22 : Math.cos(0.18) * r * 0.86 * tall + r * 0.26;   // (from a lantern's middle to its bottom's end: roundlantern.js)
  const l = lantern({ drop: RH - LANTERN_LOW - below, r, tall, paper });
  l.position.set(lx, RH, 0);
  scene.add(l);
  lanterns.push(l);
  const under = RH - l.userData.tip - 0.02;   // (just under the tassel, so the lantern's own parts aren't lit up close)
  const spot = new THREE.SpotLight(0xfff0dc, lx === 0 ? 3.4 : 2.6, 0, 1.0, 1, 2);   // (a soft warm white pool down onto the cloth)
  spot.position.set(lx, under, 0);
  spot.target.position.set(lx * 1.15, TABLE.BED, 0);
  spot.castShadow = true;
  spot.shadow.mapSize.set(shadowSize, shadowSize);
  spot.shadow.camera.near = 0.1; spot.shadow.camera.far = 3;
  spot.shadow.bias = -0.0003; spot.shadow.normalBias = 0.01; spot.shadow.radius = 4;
  scene.add(spot, spot.target);
  lanternSpots.push(spot);
}

// ---------- On the walls: three paintings, the score counter ----------
const artLoader = new THREE.TextureLoader();
function painting(file, size, x, y, z, ry) {   // (a square oil painting in a glossy black frame with a gold lip, a hidden light from the ceiling on it)
  const g = new THREE.Group();
  const tex = artLoader.load(new URL('./textures/' + file, import.meta.url).href);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const frame = new THREE.Mesh(new RoundedBoxGeometry(size + 0.14, size + 0.14, 0.045, 3, 0.012), mahogany);
  frame.position.z = 0.0225; frame.castShadow = true;
  const lip = new THREE.Mesh(new RoundedBoxGeometry(size + 0.03, size + 0.03, 0.01, 2, 0.003), gold);
  lip.position.z = 0.046;
  const canvasArt = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
  canvasArt.position.z = 0.0515;
  g.add(frame, lip, canvasArt);
  g.position.set(x, y, z); g.rotation.y = ry;
  scene.add(g);
  const out = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  const light = new THREE.SpotLight(0xffe2c0, 5, 0, 0.42, 0.7, 2);   // (from the ceiling, a little out from the wall)
  light.position.set(x + out.x * 1.1, RH - 0.05, z + out.z * 1.1);
  light.target.position.set(x, y, z);
  scene.add(light, light.target);
}
painting('art_bowling.jpg', 0.85, 0, 2.05, -HZ + 0.002, 0);                       // (the front wall: straight ahead as you come in, across the table)
painting('art_koi.jpg', 0.85, -HX + 0.002, 2.05, -1.15, Math.PI / 2);             // (the left wall, toward the front, clear of the score counter)
painting('art_poolballs.jpg', 0.85, HX - 0.002, 2.05, -1.15, -Math.PI / 2);       // (the right wall, toward the front, clear of the cue rack)
const counter = scoreCounter();
counter.position.set(-HX + 0.002, 1.62, 0); counter.rotation.y = Math.PI / 2;   // (the left wall, over the paneling)
scene.add(counter);

// ---------- The table, the balls, the cue rack ----------
const poolTable = table();
scene.add(poolTable);
// the game (pool/game.js): its balls sit on the table all the time; click the table to play
const net = {   // (online play: two seats and the shots, under pool/game in the database)
  myId,
  send: (k, v) => set(ref(db, KEY + '/game/' + k), v).catch(() => {}),
  listen: (k, cb) => onValue(ref(db, KEY + '/game/' + k), s => cb(s.val())),
  sit: (i, name) => { set(ref(db, KEY + '/game/seats/' + i), { id: myId, name }).catch(() => {}); },   // (the seat stays yours when you go: you're "away" till you're back)
  present: id => !!S.presence[id],   // (is this player in the billiard room)
  stand: i => { remove(ref(db, KEY + '/game/seats/' + i)).catch(() => {}); }
};
const game = makeGame({ scene, camera, canvas, renderer, T: TABLE, myName: () => S.myName, onExit: standUp, net, baseFov: BASE_FOV });
scene.add(game.group);
function standUp() {   // (back on your feet beside the table, facing it)
  [me.x, me.z] = clampSpot(camera.position.x, camera.position.z);
  yaw = Math.atan2(me.x, me.z); pitch = -0.15;
  me.tx = me.tz = null;
  camera.up.set(0, 1, 0);
  sendSpot(true);
}
const floorShade = (() => {   // (a soft darkness on the floor under the table)
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 10, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,0.65)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.OX * 2 + 1.2, TABLE.OZ * 2 + 1.0), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.004;
  return m;
})();
scene.add(floorShade);
const cues = cueRack();
cues.position.set(HX - 0.004, 0, 0); cues.rotation.y = -Math.PI / 2;
{   // the black triangle, hung on a gold peg on the right wall beside the rack, a corner up
  const hang = new THREE.Group();
  hang.position.set(HX - 0.002, 1.3, 0.85); hang.rotation.y = -Math.PI / 2;
  const tri = triangle();
  tri.rotation.x = -Math.PI / 2; tri.position.z = 0.046;   // (stood up flat against the wall)
  const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 12), gold);
  peg.rotation.x = Math.PI / 2; peg.position.set(0, 0.221, 0.04);   // (through the top corner's hole)
  hang.add(tri, peg);
  scene.add(hang);
}
scene.add(cues);

// ---------- The way home: a gold portal in the middle of the back wall (behind you as you come in), "Gallery" under it ----------
const SWITCH_Y = 1.16;   // (the lantern switch's height)
const home = makePortalFrame({ swirl: 'gold' });
home.group.scale.setScalar(1.04);   // (about 48 by 76 cm: sits clear above the chair rail)
home.group.position.set(0, 1.7, HZ - 0.045 * 1.04); home.group.rotation.y = Math.PI;   // (high enough for its name under it, over the chair rail)
home.group.traverse(o => { o.userData.poolSwap = true; });
scene.add(home.group);
const homeWords = wallText('Gallery', { height: 0.2, glow: '#ffc35a' });   // (under the frame)
homeWords.position.set(0, 1.17, HZ - 0.004); homeWords.rotation.y = Math.PI;
homeWords.traverse(o => { if (!o.userData.glow) o.userData.poolSwap = true; });
scene.add(homeWords);
let homeHover = false, homeGlow = 0;

// ---------- The lantern switch: the light panel beside the portal home; each click turns the lanterns the next color, for everyone ----------
const LANTERN_COLORS = [['Red', LANTERN_RED], ['Warm white', 0xffe8c4], ['Yellow', 0xffd23a], ['Orange', 0xff9a2e],
                        ['Pink', 0xff5fa8], ['Purple', 0xb05cff], ['Blue', 0x3d8bff], ['Green', 0x3dff8a], ['Off', null]];
const LANTERN_OFF = LANTERN_COLORS.length - 1;   // (Off, Nate Dec 17: the lanterns drop to a gentle dim teal glow, a safety light; a dim pool stays on the table)
const spotBase = [];
let lanternIndex = 0;
const switchOrb = lightPanel(LANTERN_RED);   // (the light panel, ui/lightpanel.js: black glass, its orb glowing the lanterns' color)
switchOrb.position.set(-0.7, SWITCH_Y, HZ - 0.002); switchOrb.rotation.y = Math.PI;   // (the back wall, just right of the portal as you face it)
for (const m of switchOrb.userData.solid) m.userData.lanternSwitch = true;
scene.add(switchOrb);
const tableWhite = new THREE.Color(0xfff0dc), tint = new THREE.Color();
function setLanterns(i) {
  lanternIndex = i;
  const off = i === LANTERN_OFF, hex = off ? 0x0c5f5a : LANTERN_COLORS[i][1];
  for (const l of lanterns) l.userData.setColor(hex);
  switchOrb.userData.setColor(hex);
  tint.set(hex);
  lanternSpots.forEach((sp, k) => {
    if (spotBase[k] == null) spotBase[k] = sp.intensity;
    sp.color.copy(tableWhite).lerp(tint, off ? 0 : 0.15);   // (the light on the cloth stays mostly white)
    sp.intensity = spotBase[k] * (off ? 0.3 : 1);
  });
}
function nextLantern() {
  if (!S.myName) return;
  const i = (lanternIndex + 1) % LANTERN_COLORS.length;
  set(ref(db, KEY + '/game/lantern'), i).catch(() => {});
  setLanterns(i);
  try { reflect(); } catch (e) {}
  hooks.banner(`🏮 ${LANTERN_COLORS[i][0]}`, 1.5);
  try { sfx.ping(); } catch (e) {}
}
onValue(ref(db, KEY + '/game/lantern'), snap => {   // (someone else flicked it, or it's how the room was left)
  const i = snap.val();
  if (!Number.isInteger(i) || i < 0 || i >= LANTERN_COLORS.length || i === lanternIndex) return;
  setLanterns(i);
  try { reflect(); } catch (e) {}
});
const flash = document.createElement('div');
flash.style.cssText = 'position:fixed; inset:0; background:linear-gradient(#020308 0%, #060a16 65%, #0d1526 100%); opacity:0; pointer-events:none; transition:opacity 0.35s; z-index:40;';
document.body.appendChild(flash);
let leaving = false;
function swapBack() {
  if (leaving) return;
  leaving = true;
  me.tx = me.tz = null; marker.visible = false;
  try { sfx.ping(); } catch (e) {}
  const t0 = performance.now();
  (function glowUp() { const e = Math.min((performance.now() - t0) / 450, 1); home.flare(e * e); if (e < 1) requestAnimationFrame(glowUp); })();
  setTimeout(() => { flash.style.opacity = '1'; }, 300);
  const spot = homeSpot('pool');   // (back in the gallery just in front of Pool's portal, facing into the room)
  setTimeout(() => {   // (off this room's list first, so you don't show in two rooms at once)
    let gone = false;
    const go = () => { if (!gone) { gone = true; swapTo('gallery', spot); } };
    remove(ref(db, KEY + '/presence/' + myId)).catch(() => {}).then(go);
    setTimeout(go, 1000);
  }, 700);
}

// ---------- Reflections: a snapshot of the room for the glossy things (the balls, the lacquer, the brass) ----------
const pmrem = new THREE.PMREMGenerator(renderer);
const noReflect = new Set();
function reflect() {
  const glows = [];   // (the drawn halos and washes stay out of the reflections)
  scene.traverse(o => { if (o.userData.glow && o.visible) glows.push(o); });
  const hidden = [...noReflect, ...glows].filter(o => o.visible);
  hidden.forEach(o => { o.visible = false; });
  game.group.visible = false;
  scene.position.y = -1.4;   // (taken from just over the table)
  const env = pmrem.fromScene(scene, 0.02, 0.05, 60);
  scene.position.y = 0;
  game.group.visible = true;
  hidden.forEach(o => { o.visible = true; });
  scene.environment = env.texture;
}

// ---------- Other people: a standing snowman with a name tag, gliding to wherever they walk ----------
const avatars = {};
const footShadow = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.45)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.2)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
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
  noReflect.add(g);
  return { g, name, c };
}
const LIMIT_X = HX - 0.45, LIMIT_Z = HZ - 0.45;
const KEEP_X = TABLE.OX + 0.32, KEEP_Z = TABLE.OZ + 0.32;   // (how close to the table's middle you can walk)
function clampSpot(x, z) {
  x = Math.max(-LIMIT_X, Math.min(LIMIT_X, x)); z = Math.max(-LIMIT_Z, Math.min(LIMIT_Z, z));
  if (Math.abs(x) < KEEP_X && Math.abs(z) < KEEP_Z) {   // (pushed out the nearest side)
    if (KEEP_X - Math.abs(x) < KEEP_Z - Math.abs(z)) x = Math.sign(x || 1) * KEEP_X; else z = Math.sign(z || 1) * KEEP_Z;
  }
  return [x, z];
}
function refreshAvatars() {
  for (const id of Object.keys(avatars)) {
    const p = S.presence[id];
    if (!p || id === myId || p.name !== avatars[id].name || colorIndex(p) !== avatars[id].c) {
      scene.remove(avatars[id].g); noReflect.delete(avatars[id].g);
      delete avatars[id];
    }
  }
  for (const [id, p] of Object.entries(S.presence)) {
    if (id === myId) continue;
    const fresh = !avatars[id];
    if (fresh) avatars[id] = makeAvatar(p.name, colorIndex(p));
    const a = avatars[id];
    a.tx = Number.isFinite(p.x) ? p.x : 0; a.tz = Number.isFinite(p.z) ? p.z : HZ - 0.8;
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
hint.textContent = PHONE ? 'Drag to look · tap the floor to walk · tap the table to play'
                         : 'Right-drag to look · W A S D to walk · click the table to play · ⌨ bottom right for every key';
takeSwap(KEY);   // (always in at the same spot, however you came)
const me = { x: 0, z: 0, tx: null, tz: null, phase: 0, moving: 0 };
[me.x, me.z] = clampSpot(0, TABLE.OZ + 0.75);   // (the middle of the table's long side, a step back from the rail)
let yaw = 0, pitch = -0.12;                      // (looking straight across the table at the bowling painting)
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
  new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.55, 0.4).multiplyScalar(1.4), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
marker.rotation.x = -Math.PI / 2;
marker.visible = false;
scene.add(marker); noReflect.add(marker);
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

// ---------- The instructions: the ⌨ button (top left) opens a card with every key ----------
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
  ['The room', [['Gold portal', 'In the middle of the back wall: back to the Gallery'],
    ['Lantern switch', 'Beside the portal: the lanterns\' next color, for everyone'],
    ['Click the table', 'Play pool: Practice, or Two players taking turns']]],
  ['Pool', [['A D / right-drag / scroll', 'Free cam: walk round the table, look round, zoom'],
    ['Your turn', 'Starts in aiming: move the mouse to turn the cue (Shift: finer), click to set (back to free cam)'],
    ['Right-drag (aiming)', 'Big turns: the cue and camera together'], ['🎯 Aim / 1', 'Aim again'],
    ['← →', 'Fine aim (Shift: finer)'], ['Power bar / ↑ ↓', 'Press and pull down for more power, up for less; it stays where you leave it'],
    ['SHOOT', 'Take the shot'], ['Drag the cue ball', 'Ball in hand: move it (or just shoot)'],
    ['Cue ball picture / I J K L', 'Where the tip hits: high follow, low draw, side (double click: center)'],
    ['W S / ▲ ▼', 'Raise or lower the cue: jump shots, and massé with side'],
    ['⬆ Top View / 2', 'Overhead; again back to where you were'], ['↻ Rerack', 'Press twice'],
    ['✕ Leave Game', 'You leave the game (press twice); the table stays as it is'], ['🚪 Leave Table / Esc', 'Stand up; the game stays for when you come back'],
    ['Pocket rings', 'Shooting the 8: click a ring to call its pocket']]]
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
    if (game.presenceChanged) game.presenceChanged();   // (the pool seats: who's away)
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
  if (typing() || !S.myName || game.active) return;
  const k = e.key.toLowerCase();
  if (k === 'r' && !e.ctrlKey) { setFov(BASE_FOV); pitch = -0.08; return; }
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
function keyWalk(dt) {
  if (!keys.size || typing()) return 0;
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
canvas.addEventListener('wheel', e => { if (game.active) return; e.preventDefault(); setFov(camera.fov + e.deltaY * 0.03); }, { passive: false });

// ---------- Mouse / touch ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let down = null, lastX = 0, lastY = 0;
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
function pickUnder(e) {
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  // (not the game's pieces: its fat aim lines can't be ray-picked)
  const hit = raycaster.intersectObjects(scene.children.filter(o => o !== game.group), true).find(h => shown(h.object) && !h.object.userData.avatar && h.object !== marker
    && !h.object.isSprite && !(h.object.material && h.object.material.blending === THREE.AdditiveBlending));
  if (!hit) return null;
  if (hit.object.userData.poolSwap) return { swap: true };
  if (hit.object.userData.lanternSwitch) return { lanternSwitch: true };
  for (let o = hit.object; o; o = o.parent) if (o === poolTable) return { table: true };
  if (hit.object.userData.floor) return { floor: hit.point };
  return null;
}
const touchPts = new Map();
let pinchDist = 0;
const pinchSpread = () => { const [a, b] = [...touchPts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', e => {
  if (e.button === 1 || game.active) return;   // (at the table, the game has the mouse; right-drag turns the view, a right-click alone closes what's open: hud.js)
  if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2) { pinchDist = pinchSpread(); down = null; return; }
  down = { x: e.clientX, y: e.clientY, look: e.button === 2 || e.pointerType === 'touch', act: e.button === 0 };   // (right-drag turns the view, left clicks; a finger does both)
  lastX = e.clientX; lastY = e.clientY;
});
const endTouch = e => { touchPts.delete(e.pointerId); if (touchPts.size < 2) pinchDist = 0; };
window.addEventListener('pointercancel', e => { down = null; endTouch(e); });
window.addEventListener('pointermove', e => {
  if (game.active) return;
  if (touchPts.has(e.pointerId)) touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2 && pinchDist > 0) { const d = pinchSpread(); if (d > 0) setFov(camera.fov * pinchDist / d); pinchDist = d; return; }
  if (down && down.look) {   // (right-drag to look: the view follows the mouse)
    const k = 0.004 * (camera.fov / BASE_FOV);
    yaw -= (e.clientX - lastX) * k;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - (e.clientY - lastY) * k));
  }
  lastX = e.clientX; lastY = e.clientY;
  if (!down && e.target === canvas && !PHONE) {
    const p = pickUnder(e);
    homeHover = !!(p && p.swap);
    canvas.style.cursor = p && (p.swap || p.lanternSwitch || p.table) ? 'pointer' : 'default';   // (the floor's only clickable on phones)
  }
});
window.addEventListener('pointerup', e => {
  if (game.active) { down = null; endTouch(e); return; }
  const wasTap = down && down.act && e.target === canvas && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
  down = null;
  endTouch(e);
  if (!wasTap || !S.myName) return;
  const p = pickUnder(e);
  if (!p) return;
  if (p.swap) swapBack();
  else if (p.lanternSwitch) nextLantern();
  else if (p.table) game.enter();
  else if (p.floor && e.pointerType === 'touch') walkTo(p.floor.x, p.floor.z);   // (tap to walk with a finger only; with a mouse it's W A S D)
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- The frame loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1), t = clock.elapsedTime;
  let went = keyWalk(dt);
  if (me.tx != null) {
    const dx = me.tx - me.x, dz = me.tz - me.z, d = Math.hypot(dx, dz), step = Math.min(d, WALK * dt);
    if (d > 0.001) { me.x += dx / d * step; me.z += dz / d * step; went += step; }
    if (d - step < 0.001) { me.x = me.tx; me.z = me.tz; me.tx = me.tz = null; }
  }
  me.phase += went * 4.2;
  me.moving += ((went > 0 ? 1 : 0) - me.moving) * Math.min(1, dt * 8);
  game.update(dt, t);
  if (!game.active) {
    camera.position.set(me.x, EYE + Math.abs(Math.sin(me.phase)) * 0.04 * me.moving, me.z);
    camera.rotation.set(pitch, yaw, 0);
  }
  if (marker.visible && me.tx == null) {
    markerFade -= dt * 2.5;
    marker.material.opacity = Math.max(0, markerFade) * 0.8;
    if (markerFade <= 0) marker.visible = false;
  } else if (marker.visible) marker.material.opacity = 0.8;
  moveAvatars(dt);
  for (const l of lanterns) l.userData.tick(dt, t);
  home.update(t);
  homeGlow += ((homeHover || leaving ? 1 : 0) - homeGlow) * Math.min(1, dt * 6);
  homeWords.userData.setGlow(homeGlow);
  composer.render();
  game.renderBallCam(renderer);   // (the pool ball cam, top left, over the picture)
});

// ---------- Coming in: everything drawn once behind start.js's cover, then the cover fades ----------
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : window.requestAnimationFrame(f)); window.requestAnimationFrame(f); });
(async () => {
  await frames(2);
  reflect();
  await frames(4);
  renderer.compile(scene, camera);
  composer.render();
  await frames(2);
  window.dispatchEvent(new Event('room-ready'));
})();
// >>>>> END OF FILE: Haven/rooms/pool/billiard.js <<<<<
