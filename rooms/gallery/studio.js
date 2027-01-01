// =====================================================================
// studio.js — the Doodle Gallery room: black and gold marble, the big doodle board, the picture walls,
// walking around, the people in the room, chat, and the main loop.
// This is where everyone arrives: you start a step out from the back wall, facing the doodle board, the neon ring
// overhead. Behind you, the portal wall (wall.js): the colored ring portals hung in two rows, the editors (Blocks,
// Maker, Scene) on top and the games places (Pool, Olympus) under them, each lit by its little picture lamp and named
// in gold on the wall under it.
// In the middle of the room stands the card table (cardtable.js) with its four chairs (cardchair.js): click a chair (or
// the table) to sit, and the card games rise over the table (cardpicker.js); click one and you sparkle away into it,
// a game of its own (sessions.js), and sparkle back into your chair when you leave. Games being played float as gold
// orbs over the table: click one to watch. Z (or Esc) stands you up.
// VERSION 17 (Haven: the card table)
// =====================================================================
import * as THREE from 'three';
import { ref, set, get, update, remove, push, onValue, onDisconnect,
         query, orderByChild, startAt, endAt, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, myId, S, hooks, ROOM, HEIGHT, EYE, rnd, renderer, scene, camera, canvas, BASE_FOV,
         box, std, easeInOut, envMap, goldMat, RAINBOW, RAINBOW_CSS, colorIndex, makeLabel, PHONE } from '../../shared/core.js';
import { sketchViewPose, sketchEnter, sketchLeave, startSketch, updateSketch, SKETCH_NAME, BOARD_SPOT } from './sketch.js';
import { sfx, setupMute } from '../../shared/sounds.js';
import { inRoom } from '../../shared/world.js';
import { makePortalFrame } from '../../ui/portalframe.js';
import { wallText } from '../../ui/walltext.js';
import { PORTRAITS, SCALE, WALL_Z } from './wall.js';
import { setupHud } from '../../shared/hud.js';
import { lightPanel } from '../../ui/lightpanel.js';
import { takeSwap } from '../../swap.js';
import { makeCardTable } from './cardtable.js';
import { makeCardChair } from './cardchair.js';
import { makeCardPicker, CARD_GAMES } from './cardpicker.js';
import { makeSessions } from '../olympus/sessions.js';
import { startSolitaire } from '../../games/solitaire/solitaire.js';
import { startPoker } from '../../games/poker/poker.js';
import { startBlackjack } from '../../games/blackjack/blackjack.js';
setupHud();   // (the corner buttons open and close the chat, the menu and who's here; the title fades: see hud.js)

// ---------- Black and gold marble (marble.jpg, a Kindroid image) ----------
// The picture is big enough to use once per surface, so nothing repeats: each wall shows a different part of it,
// the floor gets thin gold seams drawn on so it reads as big polished tiles, and the ceiling is a darker copy.
// Until the picture has loaded, everything is plain black stone.
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
// All polished: their reflections come from a snapshot of this room (below), so they shine with the real neon
const wallMats = [0, 1, 2, 3].map(() => std(0x0b0a0c, 0.32, { envMapIntensity: 0.45 }));
const floorMat = std(0x0b0a0c, 0.25, { envMapIntensity: 0.7 });
const ceilMat = std(0x0b0a0c, 0.38, { envMapIntensity: 0.35 });
function stoneTex(src) {
  const t = new THREE.Texture(src);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = MAX_ANISO;
  t.needsUpdate = true;
  return t;
}
const marbleImg = new Image();
let marbleDone;
const marbleLoaded = new Promise(r => { marbleDone = r; });
marbleImg.onload = () => {
  // Phones get a smaller copy, so the picture fits in their memory
  let src = marbleImg;
  const maxSize = PHONE ? 1536 : 3072;
  if (marbleImg.width > maxSize) {
    const c = document.createElement('canvas');
    c.width = c.height = maxSize;
    c.getContext('2d').drawImage(marbleImg, 0, 0, maxSize, maxSize);
    src = c;
  }
  // Walls: 9 wide by 4 tall, so each one uses a strip of the picture, a different strip (and some flipped) per wall
  const strips = [[0, false], [0.19, true], [0.37, false], [0.556, true]];
  wallMats.forEach((m, i) => {
    const t = stoneTex(src);
    const [y, flip] = strips[i];
    t.repeat.set(flip ? -1 : 1, HEIGHT / ROOM);
    t.offset.set(flip ? 1 : 0, y);
    m.map = t; m.color.setHex(0xffffff); m.needsUpdate = true;
  });
  // Floor: the whole picture, with thin gold seams every 1.5 meters (8 by 8 tiles)
  const SZ = src.width, fc = document.createElement('canvas');
  fc.width = fc.height = SZ;
  const g = fc.getContext('2d');
  g.drawImage(src, 0, 0, SZ, SZ);
  const TILES = Math.round(ROOM / 1.5), step = SZ / TILES, lw = Math.max(2, SZ / 900);
  for (let i = 0; i <= TILES; i++) {
    const p = Math.round(i * step);
    g.fillStyle = 'rgba(0,0,0,0.55)';          // a dark groove
    g.fillRect(p - lw, 0, lw * 2, SZ); g.fillRect(0, p - lw, SZ, lw * 2);
    g.fillStyle = 'rgba(205,165,70,0.75)';     // with a thin gold line in it
    g.fillRect(p - lw / 2, 0, lw, SZ); g.fillRect(0, p - lw / 2, SZ, lw);
  }
  floorMat.map = stoneTex(fc); floorMat.color.setHex(0xffffff); floorMat.needsUpdate = true;
  // Ceiling: the picture again, turned and darker
  const ct = stoneTex(src);
  ct.rotation = Math.PI / 2; ct.center.set(0.5, 0.5);
  ceilMat.map = ct; ceilMat.color.setHex(0x6a6a6a); ceilMat.needsUpdate = true;
  snapRoom();
  marbleDone();
};
marbleImg.onerror = () => { console.warn('marble.jpg did not load; the room stays plain black'); marbleDone(); };
marbleImg.src = new URL('marble.jpg', import.meta.url).href;   // the picture sits next to this file

// ---------- The room: four walls, the floor and the ceiling ----------
function plane(w, h, mat, x, y, z, rx, ry) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0); m.receiveShadow = true;
  scene.add(m);
  return m;
}
const H2 = HEIGHT / 2, R2 = ROOM / 2;
plane(ROOM, HEIGHT, wallMats[0], 0, H2, -R2, 0, 0);              // the far wall (the doodle board)
plane(ROOM, HEIGHT, wallMats[1], 0, H2, R2, 0, Math.PI);         // the back wall (behind you as you come in)
plane(ROOM, HEIGHT, wallMats[2], -R2, H2, 0, 0, Math.PI / 2);    // the left wall (pictures)
plane(ROOM, HEIGHT, wallMats[3], R2, H2, 0, 0, -Math.PI / 2);    // the right wall (pictures)
const floor = plane(ROOM, ROOM, floorMat, 0, 0, 0, -Math.PI / 2, 0);
floor.userData.floor = true;
plane(ROOM, ROOM, ceilMat, 0, HEIGHT, 0, Math.PI / 2, 0);
// The marble's reflections: a snapshot of this very room, so the polish on the floor, walls and ceiling shows the
// real ring and neon (and nothing that isn't here). It's retaken when the marble loads and when the neon changes color.
const pmrem = new THREE.PMREMGenerator(renderer);
let roomEnv = null, snapTimer = 0;
function snapRoom() {
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    const hide = [floor, marker, ...Object.values(avatars).map(a => a.g)];   // not the floor itself, or people
    const was = hide.map(o => o.visible);
    hide.forEach(o => { o.visible = false; });
    const env = pmrem.fromScene(scene, 0.02, 0.05, 30);
    hide.forEach((o, i) => { o.visible = was[i]; });
    if (roomEnv) roomEnv.dispose();
    roomEnv = env;
    for (const m of [floorMat, ceilMat, ...wallMats]) { m.envMap = env.texture; m.needsUpdate = true; }
  }, 100);
}
// Gold baseboards along the bottom of every wall, all the way across
for (const [x, z, w, d] of [[0, -R2 + 0.01, ROOM, 0.02], [0, R2 - 0.01, ROOM, 0.02], [-R2 + 0.01, 0, 0.02, ROOM], [R2 - 0.01, 0, 0.02, ROOM]]) {
  box(w, 0.09, d, goldMat, x, 0.045, z, scene).castShadow = false;
}

// ---------- Lights ----------
scene.add(new THREE.HemisphereLight(0xffe2b8, 0x2a2018, 1.0));   // soft, even light everywhere

// ---------- Neon: a ring floating under the middle of the ceiling, and a tube all the way around the top corners of the room ----------
const NEON_COLORS = [['Warm white', 0xffe8c4], ['Yellow', 0xffd23a], ['Orange', 0xff9a2e], ['Pink', 0xff5fa8],
                     ['Purple', 0xb05cff], ['Blue', 0x3d8bff], ['Green', 0x3dff8a], ['Red', 0xff3b3b], ['Off', 0x0c5f5a]];
const NEON_OFF = NEON_COLORS.length - 1;   // (Off, Nate Dec 17: every color switch has one: the neon drops to a gentle dim teal, a safety glow)
const neonMats = [];   // { mat, core } for every neon layer in the room
// A neon tube is a thin bright core with layers of colored glow around it. The layers are kept faint so they add up
// to the color itself instead of washing out to white.
const GLOW = [[1, 1.0, true], [2.2, 0.42, false], [4.5, 0.16, false], [9, 0.06, false]];   // [size, opacity, is the core]
function neonMat(opacity, core, map) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, map: map || null, transparent: true, opacity, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false });
  neonMats.push({ mat, core });
  return mat;
}
// The ring: floats on its own (no cables), with a lid over the tube like a real ring light, so it shines down and out
const RING_R = 2.0, RING_Y = HEIGHT - 0.7;   // 4 m across: big enough to hang over a table for four with its chairs
const ring = new THREE.Group();
scene.add(ring);
const LID_W = 0.075;                                   // how far the lid reaches past the tube on each side
const lidMat = std(0x0d0c0b, 0.35, { envMap, envMapIntensity: 0.25, side: THREE.DoubleSide });
const lid = new THREE.Mesh(new THREE.RingGeometry(RING_R - LID_W, RING_R + LID_W, 180), lidMat);   // the flat top
lid.rotation.x = -Math.PI / 2; lid.position.y = RING_Y + 0.05;
ring.add(lid);
const rimMat = std(0xc9a227, 0.3, { metalness: 0.9, envMap, envMapIntensity: 0.8, side: THREE.DoubleSide });   // gold, seen from both sides
for (const r of [RING_R - LID_W, RING_R + LID_W]) {   // a gold rim down the inside and outside edges
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.07, 180, 1, true), rimMat);
  rim.position.y = RING_Y + 0.015;
  ring.add(rim);
}
for (const [k, op, core] of GLOW) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.011 * k, 12, 180), neonMat(op, core));
  m.rotation.x = Math.PI / 2; m.position.y = RING_Y;
  ring.add(m);
}
// The corner tube: runs around the room right where the walls meet the ceiling, with its glow washing
// onto the ceiling and down the wall, like real cove lighting
function fadeTex(brightAtTop) {   // white fading to black, for the glow wash (black adds nothing when glowing)
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 256);
  const stops = [[0, 1], [0.25, 0.45], [0.55, 0.14], [1, 0]];
  for (const [at, v] of stops) grd.addColorStop(brightAtTop ? at : 1 - at, `rgb(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)})`);
  g.fillStyle = grd; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const COVE_Y = HEIGHT - 0.06, IN = 0.06;   // how high the tube runs, and how far out from the wall
const SIDE = ROOM - IN * 2;                // each run of tube, so the four meet at the corners
const washDown = fadeTex(true), washOut = fadeTex(false);
const ceilWashMat = neonMat(0.55, false, washOut), wallWashMat = neonMat(0.5, false, washDown);
const tubeMats = GLOW.map(([, op, core]) => neonMat(op, core));
for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {   // the far wall, then turned around to the other three
  const side = new THREE.Group();
  side.rotation.y = turn;
  scene.add(side);
  GLOW.forEach(([k], i) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * k, 0.009 * k, SIDE, 10), tubeMats[i]);
    m.rotation.z = Math.PI / 2;   // lying along the wall
    m.position.set(0, COVE_Y, -R2 + IN);
    side.add(m);
  });
  const ceilWash = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, 0.8), ceilWashMat);   // glow on the ceiling, brightest at the wall
  ceilWash.rotation.x = Math.PI / 2;
  ceilWash.position.set(0, HEIGHT - 0.004, -R2 + 0.4);
  side.add(ceilWash);
  const wallWash = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, 0.6), wallWashMat);   // and down the top of the wall
  wallWash.position.set(0, HEIGHT - 0.3, -R2 + 0.004);
  side.add(wallWash);
}
let neonIndex = -1;
function setNeon(i) {
  i = Number.isInteger(i) && i >= 0 && i < NEON_COLORS.length ? i : 0;
  if (i === neonIndex) return;
  neonIndex = i;
  const col = new THREE.Color(NEON_COLORS[i][1]);
  const hot = i === NEON_OFF ? col.clone() : col.clone().lerp(new THREE.Color(0xffffff), 0.3);    // the core is a little white-hot, but clearly the color (Off: dark)
  for (const n of neonMats) n.mat.color.copy(n.core ? hot : col);
  switchOrb.userData.setColor(col);
  snapRoom();   // the marble's reflections change color too
}

// The light switch on the right-hand picture wall, in the gap past its last column of frames (by the back wall corner),
// level with the middle of the bottom row: click it to change the neon color for everyone
// (the light panel, ui/lightpanel.js: black glass, its orb glowing the neon's color)
const switchOrb = lightPanel(0xffe8c4);
switchOrb.position.set(R2 - 0.002, 1.16, R2 - 0.45);   // between the last frame's edge and the back wall
switchOrb.rotation.y = -Math.PI / 2;                    // facing into the room
for (const m of switchOrb.userData.solid) m.userData.lightSwitch = true;
scene.add(switchOrb);

// ---------- The portal wall: the back wall, behind you as you come in (wall.js) ----------
// The colored ring portals in two rows, each in its room's color under its little picture lamp, its name in engraved
// gold on the wall under it.
// Point at one: it brightens and its name glows; click: it flares, a golden flash, and you're there.
const portraits = PORTRAITS.map(p => {
  const frame = makePortalFrame({ swirl: p.swirl });   // (with its little picture lamp over it)
  frame.group.scale.setScalar(SCALE);
  frame.group.position.set(p.x, p.y, WALL_Z - 0.045 * SCALE);
  frame.group.rotation.y = Math.PI;   // (facing into the room)
  frame.group.traverse(o => { o.userData.portal = p.room; });
  scene.add(frame.group);
  const words = wallText(p.name, { height: 0.22, glow: p.glow });
  words.position.set(p.x, p.y - 0.76, WALL_Z - 0.004); words.rotation.y = Math.PI;   // (under the frame)
  words.traverse(o => { if (!o.userData.glow) o.userData.portal = p.room; });   // (its name counts as a click on it too)
  scene.add(words);
  return { p, frame, words, glow: 0, flareAt: -1 };
});
function updatePortraits(dt, t) {
  for (const it of portraits) {
    it.glow += ((pointedPortal === it.p.room ? 1 : 0) - it.glow) * Math.min(1, dt * 6);
    const fl = it.flareAt < 0 ? 0 : Math.min(1, (performance.now() - it.flareAt) / 450);
    it.frame.update(t);
    it.frame.flare(it.glow * 0.4 + fl * fl);
    it.words.userData.setGlow(Math.min(1, it.glow + fl));
  }
}
let pointedPortal = null;   // (which portal you're pointing at: its name glows)
let leaving = false;
function leaveFor(room, delay) {   // (off this room's list first, so you don't show in both rooms while the server notices)
  setTimeout(() => {
    let gone = false;
    const go = () => { if (!gone) { gone = true; location.href = location.pathname + '?room=' + room; } };
    remove(ref(db, 'room/presence/' + myId)).catch(() => {}).then(go);
    setTimeout(go, 1200);   // (if the network's slow, go anyway)
  }, delay);
}
function goRoom(room) {
  if (leaving || anim) return;
  leaving = true;
  me.tx = me.tz = null; marker.visible = false;
  const it = portraits.find(i => i.p.room === room);
  if (it) it.flareAt = performance.now();
  try { sfx.ping(); } catch (e) {}
  setTimeout(() => { whiteout.style.transition = 'opacity 0.35s'; whiteout.style.opacity = '1'; }, 300);
  leaveFor(room, 700);
}
setNeon(0);
onValue(ref(db, 'room/decor/neon'), s => setNeon(s.val()));
const neonLoaded = get(ref(db, 'room/decor/neon'));
function nextNeon() {
  if (!S.myName) return;
  const i = (Math.max(0, neonIndex) + 1) % NEON_COLORS.length;
  set(ref(db, 'room/decor/neon'), i).catch(e => console.warn('Light switch', e));
  setNeon(i);
  showBanner(`💡 ${NEON_COLORS[i][0]}`, 1.5);
  sfx.ping();
}

// ---------- Other people: a standing snowman with a name tag, gliding to wherever they walk ----------
const WALK = 2.2;     // walking speed, meters a second
const avatars = {};   // id -> { g, name, c }
const footShadow = (() => {   // a soft dark spot on the floor under each snowman
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.6)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.3)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
})();
function makeAvatar(name, c) {
  const g = new THREE.Group();
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), footShadow);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.003;
  g.add(shadow);
  const mat = std(new THREE.Color(RAINBOW[c]), 0.75);
  for (const [r, y] of [[0.28, 0.28], [0.21, 0.74], [0.15, 1.1]]) {   // three stacked snowballs: big bottom, middle, small head
    const b = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat);
    b.position.y = y;
    b.castShadow = true;
    g.add(b);
  }
  const label = makeLabel(name, RAINBOW_CSS[c]);
  label.position.y = 1.47;
  g.add(label);
  g.traverse(o => { o.userData.avatar = true; });
  scene.add(g);
  return { g, name, c };
}
function spotOf(p) {   // where someone is standing (kept inside the room)
  const lim = R2 - 0.5;
  const x = Number.isFinite(p.x) ? p.x : 0, z = Number.isFinite(p.z) ? p.z : R2 - 1.3;
  return { x: Math.max(-lim, Math.min(lim, x)), z: Math.max(-lim, Math.min(lim, z)) };
}
function refreshAvatars() {
  for (const id of Object.keys(avatars)) {
    const p = S.presence[id];
    if (!p || id === myId || p.name !== avatars[id].name || colorIndex(p) !== avatars[id].c) {
      scene.remove(avatars[id].g);
      delete avatars[id];
    }
  }
  for (const [id, p] of Object.entries(S.presence)) {
    if (id === myId) continue;
    const fresh = !avatars[id];
    if (fresh) avatars[id] = makeAvatar(p.name, colorIndex(p));
    const a = avatars[id], to = spotOf(p);
    a.tx = to.x; a.tz = to.z;
    a.ty = 0;
    const away = !!p.s;   // (away in a game: they vanish in sparkles, and come back the same way)
    if (!fresh && away !== !!a.inGame) sessions.burst(a.g.position.x, a.g.position.y, a.g.position.z);
    a.inGame = away; a.g.visible = !away;
    if (Number.isInteger(p.cs) && CHAIRS[p.cs]) { const c = CHAIRS[p.cs]; a.tx = c.x; a.tz = c.z; a.ty = 0.24; }   // (in a card table chair: down on its cushion)
    if (fresh) a.g.position.set(a.tx, a.ty, a.tz);   // someone new just appears where they are
  }
}
function moveAvatars(dt) {   // everyone else glides toward where they're walking
  for (const a of Object.values(avatars)) {
    const p = a.g.position, dx = a.tx - p.x, dz = a.tz - p.z, d = Math.hypot(dx, dz);
    p.y += ((a.ty || 0) - p.y) * Math.min(1, dt * 6);   // (easing up into a throne, or down out of it)
    if (d < 0.001) continue;
    const step = Math.min(d, WALK * dt);
    p.x += dx / d * step; p.z += dz / d * step;
  }
}

// ---------- Who's online: everyone, in every room, each with an icon for where they are (world.js) ----------
const connEl = document.getElementById('conn');
const whoBtn = document.getElementById('whoBtn');
inRoom('gallery');

function refreshAll() {
  refreshAvatars();
}
hooks.refreshAll = refreshAll;

// ---------- Chat ----------
const msgs = document.getElementById('msgs');
const chatInput = document.getElementById('chatInput');
const newDot = document.getElementById('newDot');

// Two tabs on the chat box: 💬 Chat is only what people type, 🔔 Room is joins, leaves and gallery news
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
const chatTabs = document.createElement('div');
chatTabs.id = 'chatTabs';
const chatTabBtn = document.createElement('button');
chatTabBtn.textContent = '💬 Chat';
const roomTabBtn = document.createElement('button');
roomTabBtn.textContent = '🔔 Room';
const roomDot = document.createElement('span');
roomDot.id = 'roomDot';
roomTabBtn.appendChild(roomDot);
chatTabs.append(chatTabBtn, roomTabBtn);
const roomLog = document.createElement('div');
roomLog.id = 'roomLog';
msgs.parentNode.insertBefore(chatTabs, msgs);
msgs.parentNode.insertBefore(roomLog, msgs.nextSibling);
function showTab(room) {
  document.body.classList.toggle('roomTab', room);
  chatTabBtn.classList.toggle('on', !room);
  roomTabBtn.classList.toggle('on', room);
  if (room) { roomDot.style.display = 'none'; roomLog.scrollTop = roomLog.scrollHeight; }
  else msgs.scrollTop = msgs.scrollHeight;
}
chatTabBtn.addEventListener('click', () => showTab(false));
roomTabBtn.addEventListener('click', () => showTab(true));
showTab(false);
function addMsg(name, text, mine, c) {
  const div = document.createElement('div');
  const b = document.createElement('b');
  b.textContent = (mine ? 'You' : name) + ': ';
  if (Number.isInteger(c) && c >= 0 && c < 7) b.style.color = RAINBOW_CSS[c];   // name in their rainbow color
  div.appendChild(b);
  div.appendChild(document.createTextNode(text));
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
  if (!mine) {
    sfx.ping();
    if (!document.body.classList.contains('chatOpen')) newDot.style.display = 'block';
  }
}
function addSys(text, c) {   // grey line in the Room tab, like "Sam joined the room"
  const div = document.createElement('div');
  div.className = 'sys';
  const dot = document.createElement('span');
  dot.textContent = '● ';
  if (Number.isInteger(c) && c >= 0 && c < 7) dot.style.color = RAINBOW_CSS[c];
  div.appendChild(dot);
  div.appendChild(document.createTextNode(text));
  roomLog.appendChild(div);
  while (roomLog.children.length > 100) roomLog.removeChild(roomLog.firstChild);   // keep only the latest 100
  roomLog.scrollTop = roomLog.scrollHeight;
  if (!document.body.classList.contains('roomTab')) roomDot.style.display = 'block';
}
hooks.addSys = addSys;

// ---------- Big on-screen messages, like "Saved to the Doodle Gallery!" ----------
const banner = document.getElementById('banner');
let bannerTimer = 0;
function showBanner(text, secs = 3) {
  banner.textContent = text;
  banner.classList.remove('show');
  void banner.offsetWidth;   // restart the pop-in animation
  banner.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => banner.classList.remove('show'), secs * 1000);
}
hooks.banner = showBanner;
function logJoinsLeaves(before, after) {
  for (const [id, p] of Object.entries(after)) {
    if (id !== myId && !before[id]) { addSys(`${p.name} joined the room`, colorIndex(p)); sfx.join(); }
  }
  for (const [id, p] of Object.entries(before)) {
    if (id !== myId && !after[id]) { addSys(`${p.name} left the room`, colorIndex(p)); sfx.leave(); }
  }
}
function sendChat() {
  const text = chatInput.value.trim();
  if (!text || !S.myName) return;
  push(ref(db, 'room/chat'), { name: S.myName, text: text.slice(0, 200), t: Date.now(), id: myId, c: S.myHue });
  chatInput.value = '';
  showTab(false);   // back to the chat to see your message
}
document.getElementById('send').addEventListener('click', sendChat);
chatInput.addEventListener('keydown', e => { if (e.key === 'Enter') sendChat(); });

setupMute(document.getElementById('mute'));

// ---------- Entering the room (the name box over the gallery, set up by start.js) ----------
const nameBox = document.getElementById('nameBox');
const nameInput = document.getElementById('nameInput');
try { nameInput.value = localStorage.getItem('hangoutName') || ''; } catch (e) {}

function enterRoom() {
  if (S.myName) return;   // already in
  const name = nameInput.value.trim().slice(0, 20);
  if (!name) { nameBox.classList.remove('nudge'); void nameBox.offsetWidth; nameBox.classList.add('nudge'); nameInput.focus(); return; }
  S.myName = name;
  try { localStorage.setItem('hangoutName', name); } catch (e) {}
  nameBox.style.display = 'none';

  // Say we're here, and have the room remove us automatically if we close the tab or lose connection
  const meRef = ref(db, 'room/presence/' + myId);
  onValue(ref(db, '.info/connected'), s => {
    if (s.val() === true) {
      onDisconnect(meRef).remove();
      get(ref(db, 'room/presence')).then(ps => {
        if (S.myHue < 0) {
          const used = new Set(Object.entries(ps.val() || {}).filter(([id]) => id !== myId).map(([, p]) => colorIndex(p)));
          let hue = 0;
          while (hue < 7 && used.has(hue)) hue++;
          if (hue >= 7) hue = Object.keys(ps.val() || {}).length % 7;   // more than 7 people: colors repeat
          S.myHue = hue;
        }
        set(meRef, { name: S.myName, c: S.myHue, t: Date.now(), ...mySpot() });
      });
      connEl.textContent = 'Online';
    } else {
      connEl.textContent = 'Reconnecting…';
    }
  });
  let firstPresence = true;
  onValue(ref(db, 'room/presence'), s => {
    const next = s.val() || {};
    if (!firstPresence) logJoinsLeaves(S.presence, next);   // the first list is just who's already here
    firstPresence = false;
    S.presence = next;
    refreshAll();
  });

  startSketch();    // LittleSketch, the big doodle board

  // Chat: show messages from about now on, and tidy away anything older than an hour
  const joinTime = Date.now() - 60000;
  onChildAdded(query(ref(db, 'room/chat'), orderByChild('t'), startAt(joinTime)), s => {
    const m = s.val();
    if (m && m.name && m.text) addMsg(m.name, m.text, m.id === myId, m.c);
  });
  get(query(ref(db, 'room/chat'), orderByChild('t'), endAt(Date.now() - 3600000))).then(s => {
    s.forEach(ch => { remove(ch.ref); });
  });
}
document.getElementById('enter').addEventListener('click', enterRoom);
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') enterRoom(); });

// ---------- Walking around: right-drag to look, W A S D / arrow keys to walk (phones: tap the floor to walk there) ----------
const hint = document.getElementById('hint');
const HINT_WALK = PHONE ? 'Drag to look · tap the floor to walk · tap the board to doodle · tap a chair at the card table to play cards · the portals behind you go to the rooms'
                        : 'Right-drag to look · W A S D to walk · Z to sit · click the board to doodle · click a chair at the card table to play cards · the portals on the wall behind you go to the rooms';
hint.textContent = HINT_WALK;
let cardSeat = null;                          // the card table chair you're sitting in (0..3), or null
let inGame = null;                            // { sid, play, watching } while you're away in a card game's own scene
const TABLE_KEEP = 1.3;                       // how close to the middle you can walk (the card table and its chairs)
const LIMIT = R2 - 0.5;                       // how close to the walls you can walk
const me = { x: (Math.random() - 0.5) * 2.4, z: R2 - 1.2, tx: null, tz: null };   // you start a step out from the back wall (spread a little, so nobody stacks up)
let yaw = 0, pitch = -0.05;                   // facing the doodle board
{ const back = takeSwap('gallery');   // (back from a room: just in front of its portal, facing into the room)
  if (back && Number.isFinite(back.x) && Number.isFinite(back.z)) {
    [me.x, me.z] = clampSpot(back.x, back.z);
    if (Number.isFinite(back.yaw)) yaw = back.yaw;
    if (Number.isFinite(back.pitch)) pitch = Math.max(-1.2, Math.min(1.2, back.pitch));
  } }
let anim = null;                              // a camera move in progress (walking up to the board and back)
const boardSaved = { x: 0, z: 0, yaw: 0, pitch: 0 };
const boardSpot = { x: 0, z: 0 };            // where your snowman stands while you're at the board
function clampSpot(x, z) {   // (inside the walls, and not walking through the card table)
  x = Math.max(-LIMIT, Math.min(LIMIT, x)); z = Math.max(-LIMIT, Math.min(LIMIT, z));
  const d = Math.hypot(x, z);
  if (d < TABLE_KEEP) { if (d < 1e-4) { x = 0; z = TABLE_KEEP; } else { x *= TABLE_KEEP / d; z *= TABLE_KEEP / d; } }
  return [x, z];
}
function mySpot() {   // what everyone else sees: where you're standing (or walking to), and whether you're at the board
  const s = inGame ? inGame.sid : null;   // (away in a game: everyone sees you vanish)
  if (S.atSketch) return { x: +boardSpot.x.toFixed(2), z: +boardSpot.z.toFixed(2), b: true, ch: null, cs: null, s };
  if (cardSeat != null) return { x: +CHAIRS[cardSeat].x.toFixed(2), z: +CHAIRS[cardSeat].z.toFixed(2), b: null, ch: null, cs: cardSeat, s };
  const x = me.tx != null ? me.tx : me.x, z = me.tz != null ? me.tz : me.z;
  return { x: +x.toFixed(2), z: +z.toFixed(2), b: null, ch: null, cs: null, s };
}
let sentAt = 0, sendTimer = 0;
function sendSpot(now) {   // tell everyone where you're going (a few times a second at most)
  if (!S.myName) return;
  clearTimeout(sendTimer); sendTimer = 0;
  if (!now && performance.now() - sentAt < 250) { sendTimer = setTimeout(() => sendSpot(true), 250); return; }
  sentAt = performance.now();
  update(ref(db, 'room/presence/' + myId), mySpot()).catch(() => {});
}
function walkTo(x, z) {
  if (seat.sitting || cardSeat != null) return;   // (sitting: stand up first, with Z)
  [me.tx, me.tz] = clampSpot(x, z);
  marker.position.set(me.tx, 0.012, me.tz);
  marker.visible = true; markerFade = 1;
  sendSpot(true);
}
function setFov(f) {
  camera.fov = Math.max(20, Math.min(BASE_FOV, f));
  camera.updateProjectionMatrix();
}
function lookQuat(pos, target) {
  const m = new THREE.Matrix4().lookAt(pos, target, new THREE.Vector3(0, 1, 0));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}
function viewQuat(y, p) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(p, y, 0, 'YXZ')); }
function moveCamera(toPos, toQuat, done) {
  anim = { fromPos: camera.position.clone(), fromQuat: camera.quaternion.clone(), toPos, toQuat, t: 0, dur: 0.9, done };
}
camera.position.set(me.x, EYE, me.z);
camera.rotation.set(pitch, yaw, 0);

// ---------- Z: sit down on the floor (a quick plop with a little bounce), Z again to stand; sitting, you can look but not walk ----------
const SIT = 0.9, PLOP = [90, 9], RISE = [30, 11];   // (eye height sitting; how it pulls you down, and back up)
const seat = { sitting: false, y: EYE, fall: 0, settling: false };
function toggleSit() {
  seat.sitting = !seat.sitting;
  seat.settling = true; seat.fall = 0;
  if (seat.sitting) { me.tx = me.tz = null; marker.visible = false; }
}
function settle(dt) {
  if (!seat.settling) return;
  const target = seat.sitting ? SIT : EYE, pull = seat.sitting ? PLOP : RISE;
  seat.fall += ((target - seat.y) * pull[0] - seat.fall * pull[1]) * dt;
  seat.y += seat.fall * dt;
  if (Math.abs(target - seat.y) < 0.002 && Math.abs(seat.fall) < 0.02) { seat.y = target; seat.settling = false; }
}

// A soft gold ring on the floor showing where you'll walk
const marker = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.22, 40),
  new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
marker.rotation.x = -Math.PI / 2;
marker.visible = false;
scene.add(marker);
let markerFade = 0;

// ---------- Walking up to the doodle board, and stepping back ----------
function enterSketch() {
  if (anim || S.atSketch || !S.myName) return;
  seat.sitting = seat.settling = false; seat.y = EYE;   // (up off the floor to draw)
  boardSaved.x = me.x; boardSaved.z = me.z; boardSaved.yaw = yaw; boardSaved.pitch = pitch;
  me.tx = me.tz = null;
  const others = Object.entries(S.presence).filter(([id, p]) => id !== myId && p.b).length;
  const side = others % 2 ? 1 : -1, row = Math.floor(others / 2);   // off to the sides of the board, so nobody blocks the view
  boardSpot.x = BOARD_SPOT.x + side * Math.min(LIMIT, BOARD_SPOT.side + row * 0.7);
  boardSpot.z = BOARD_SPOT.z;
  S.atSketch = true;
  setFov(BASE_FOV);
  const v = sketchViewPose(camera.aspect);
  moveCamera(v.pos, lookQuat(v.pos, v.target), null);
  document.body.classList.add('atSketch');
  hint.textContent = `${SKETCH_NAME} · Esc or Back to step away`;
  sketchEnter();
  sendSpot(true);
}
function leaveSketch() {
  if (!S.atSketch || anim) return;
  S.atSketch = false;
  document.body.classList.remove('atSketch');
  sketchLeave();
  me.x = boardSaved.x; me.z = boardSaved.z; yaw = boardSaved.yaw; pitch = boardSaved.pitch;
  moveCamera(new THREE.Vector3(me.x, EYE, me.z), viewQuat(yaw, pitch), null);
  hint.textContent = HINT_WALK;
  sendSpot(true);
}
hooks.sketchBack = leaveSketch;

// ---------- The card table (Nate, Dec 14): the round red wood and ruby table in the middle of the room, four chairs ----------
const cardTable = makeCardTable();
scene.add(cardTable.group);
const CHAIR_R = 0.98;                       // the chairs' distance from the middle
const SEAT_EYE = 1.12;                      // your eyes, sitting at the table
const CHAIRS = [0, 1, 2, 3].map(i => {
  const a = i * Math.PI / 2, x = Math.sin(a) * CHAIR_R, z = Math.cos(a) * CHAIR_R;
  const c = makeCardChair();
  c.group.position.set(x, 0, z); c.group.rotation.y = a + Math.PI;   // (facing the table)
  c.group.traverse(o => { o.userData.cardSeat = i; });
  scene.add(c.group);
  return { a, x, z };
});
const picker = makeCardPicker({ top: cardTable.HEIGHT });
scene.add(picker.group);
function seatTaken(i) { return Object.entries(S.presence || {}).some(([id, p]) => id !== myId && p && p.cs === i); }
function nearestFreeSeat(x, z) {   // (clicking the table itself: the free chair nearest you)
  let best = null, bd = 1e9;
  CHAIRS.forEach((c, i) => { const d = Math.hypot(c.x - x, c.z - z); if (!seatTaken(i) && d < bd) { bd = d; best = i; } });
  return best;
}
function seatView(i) {   // where your eyes are in chair i, and looking over the table
  const c = CHAIRS[i];
  return { pos: new THREE.Vector3(c.x * 1.1, SEAT_EYE, c.z * 1.1), yaw: Math.atan2(c.x, c.z), pitch: -0.26 };
}
function sitAtTable(i) {
  if (i == null || cardSeat != null || anim || inGame) return;
  if (seatTaken(i)) { showBanner('That seat is taken', 1.5); return; }
  keys.clear(); me.tx = me.tz = null; marker.visible = false;
  seat.sitting = seat.settling = false;
  cardSeat = i;
  const v = seatView(i);
  moveCamera(v.pos, viewQuat(v.yaw, v.pitch), () => {
    me.x = v.pos.x; me.z = v.pos.z; seat.y = SEAT_EYE; yaw = v.yaw; pitch = v.pitch;
    picker.show(CHAIRS[i].a);
  });
  sendSpot(true);
}
function standFromTable() {
  if (cardSeat == null || anim) return;
  const c = CHAIRS[cardSeat];
  cardSeat = null; picker.hide();
  const d = Math.hypot(c.x, c.z), k = (TABLE_KEEP + 0.25) / d;
  [me.x, me.z] = clampSpot(c.x * k, c.z * k);
  moveCamera(new THREE.Vector3(me.x, EYE, me.z), viewQuat(yaw, pitch), () => { seat.y = EYE; });
  sendSpot(true);
}
// ---------- Card games of their own (sessions.js): sparkle away into one, sparkle back into your chair; the games
//            being played float as gold orbs over the table, click one to watch ----------
const sessions = makeSessions({ scene, db, myId, room: 'gallery',
  poolSpot: () => { const a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.3; return { x: Math.cos(a) * r, y: 1.75 + Math.random() * 0.35, z: Math.sin(a) * r }; } });
const GAMES = { solitaire: startSolitaire, poker: startPoker, blackjack: startBlackjack };
const gameName = g => (CARD_GAMES.find(c => c[0] === g) || [g, g])[1];
function launchGame(g) {
  if (inGame || !S.myName || cardSeat == null) return;
  if (!GAMES[g]) { showBanner(`🃏 ${gameName(g)} is on its way`, 2); return; }
  const sid = sessions.create(g, S.myName);
  enterGame(sid, g, false);
}
function watchSession(sid) {
  const v = sessions.get(sid);
  if (inGame || !v || !GAMES[v.game] || v.owner === myId) return;
  enterGame(sid, v.game, true);
  showBanner(`👁 Watching ${v.name}'s ${gameName(v.game)}`, 2);
}
function enterGame(sid, g, watching) {
  sessions.burst(me.x, cardSeat != null ? 0.3 : 0, me.z);
  try { sfx.ping(); } catch (e) {}
  sessions.flash(() => {
    anim = null; keys.clear(); me.tx = me.tz = null; marker.visible = false;
    picker.hide();
    let play;
    try { play = GAMES[g]({ renderer, canvas, sid, watching, banner: showBanner, onLeave: () => exitGame() }); }
    catch (e) {   // (the game couldn't start: say so, tidy up its session, stay in the room)
      console.error('Game failed to start', e);
      if (!watching) sessions.end(sid);
      showBanner('⚠ The game couldn\'t start', 2.5);
      if (cardSeat != null) picker.show(CHAIRS[cardSeat].a);
      sendSpot(true);
      return;
    }
    inGame = { sid, play, watching }; S.inGame = true;   // (gallery.js: no opening pictures from inside a game)
    sendSpot(true);
  });
}
function exitGame() {
  if (!inGame) return;
  sessions.flash(() => {
    const { sid, play, watching } = inGame;
    play.stop();
    if (!watching) sessions.end(sid);
    inGame = null; S.inGame = false;
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    if (cardSeat != null && !seatTaken(cardSeat)) {   // back in your chair, the games over the table again
      const v = seatView(cardSeat);
      me.x = v.pos.x; me.z = v.pos.z; seat.y = SEAT_EYE; yaw = v.yaw; pitch = v.pitch;
      picker.show(CHAIRS[cardSeat].a);
    } else {   // (watching from where you stood: back there)
      cardSeat = null; seat.y = EYE;
      [me.x, me.z] = clampSpot(me.x, me.z);
    }
    camera.position.set(me.x, seat.y, me.z); camera.rotation.set(pitch, yaw, 0);
    sendSpot(true);
    sessions.burst(me.x, cardSeat != null ? 0.3 : 0, me.z);
  });
}

// ---------- Keys ----------
const keys = new Set();
function typing() { const a = document.activeElement; return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); }
window.addEventListener('keydown', e => {
  if (typing() || !S.myName || inGame) return;   // (in a card game of its own: the game has the keys)
  if (e.key === 'Escape') {
    if (S.atSketch) leaveSketch();
    else if (cardSeat != null) standFromTable();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.repeat && cardSeat != null) { standFromTable(); return; }   // (at the card table: Z stands you up)
  if (k === 'z' && !e.repeat && !S.atSketch && !S.galleryOpen && !anim) { toggleSit(); return; }
  if (k === 'r' && !S.atSketch && !S.galleryOpen && !anim) { setFov(BASE_FOV); pitch = -0.05; return; }   // R: look straight ahead again, zoomed back out
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();   // don't scroll the page
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
function keyWalk(dt) {   // W/S or up/down walk, A/D step sideways, left/right turn
  if (seat.sitting || seat.settling || cardSeat != null) { if (keys.has('arrowleft')) yaw += 1.8 * dt; if (keys.has('arrowright')) yaw -= 1.8 * dt; return; }   // (sitting: turn only)
  if (!keys.size || S.atSketch || anim || S.galleryOpen || typing()) return;
  if (keys.has('arrowleft')) yaw += 1.8 * dt;
  if (keys.has('arrowright')) yaw -= 1.8 * dt;
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const sdir = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  if (!f && !sdir) return;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);   // the way you're facing, flat on the floor
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);    // to your right
  let mx = fx * f + rx * sdir, mz = fz * f + rz * sdir;
  const len = Math.hypot(mx, mz);
  mx /= len; mz /= len;
  me.tx = me.tz = null; marker.visible = false;
  [me.x, me.z] = clampSpot(me.x + mx * WALK * dt, me.z + mz * WALK * dt);
  sendSpot(false);
}

// Scroll to zoom
canvas.addEventListener('wheel', e => {
  if (S.atSketch || inGame) return;
  e.preventDefault();
  setFov(camera.fov + e.deltaY * 0.03);
}, { passive: false });

// ---------- The fade to the night sky, for going through a portal (the next room opens under the snow) ----------
const whiteout = document.createElement('div');
whiteout.style.cssText = 'position:fixed; inset:0; background:linear-gradient(#020308 0%, #060a16 65%, #0d1526 100%); opacity:0; pointer-events:none; transition:opacity 0.2s; z-index:5;';
document.body.appendChild(whiteout);

// ---------- Mouse / touch ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let down = null;
let lastX = 0, lastY = 0;
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
function pickUnder(e) {   // the first real thing under the pointer (not the neon glow, the marker or other people)
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(scene.children, true).find(h => shown(h.object) && !h.object.userData.avatar
    && h.object !== marker && !(h.object.material && h.object.material.blending === THREE.AdditiveBlending));
  if (!hit) return null;
  const u = hit.object.userData;
  if (u.sketch) return { sketch: true };
  if (u.lightSwitch) return { lightSwitch: true };
  if (u.portal) return { portal: u.portal };
  if (u.gallery) return { gallery: true };   // the gallery opens its own viewer
  if (u.cardGame) return { cardGame: u.cardGame };     // a card game over the table (only while you're sitting there)
  if (u.session) return { session: u.session };        // a card game being played: watch it
  if (u.cardSeat != null) return { cardSeat: u.cardSeat };
  if (u.cardTable) return { cardTable: hit.point };
  if (u.floor) return { floor: hit.point };
  return null;
}
// Two-finger pinch zooms (phones)
const touchPts = new Map();
let pinchDist = 0;
function pinchSpread() { const [a, b] = [...touchPts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
canvas.addEventListener('pointerdown', e => {
  if (e.button === 1 || inGame) return;   // (in a card game of its own: the game has the mouse)   // (right-drag turns the view; a right-click alone closes what's open: hud.js)
  if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2) { pinchDist = pinchSpread(); down = null; return; }   // a pinch, not a tap
  down = { x: e.clientX, y: e.clientY, look: e.button === 2 || e.pointerType === 'touch', act: e.button === 0 };   // (right-drag turns the view, left clicks; a finger does both)
  lastX = e.clientX; lastY = e.clientY;
});
function endTouch(e) { touchPts.delete(e.pointerId); if (touchPts.size < 2) pinchDist = 0; }
window.addEventListener('pointercancel', e => { down = null; endTouch(e); });
window.addEventListener('pointermove', e => {
  if (inGame) return;
  if (touchPts.has(e.pointerId)) touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2 && pinchDist > 0) {
    const d = pinchSpread();
    if (!S.atSketch && d > 0) setFov(camera.fov * pinchDist / d);
    pinchDist = d;
    return;
  }
  if (down && down.look && !S.atSketch && !anim) {   // right-drag to look around: the view follows the mouse (drag right to turn right, up to look up)
    const k = 0.004 * (camera.fov / BASE_FOV);   // slower when zoomed in
    yaw -= (e.clientX - lastX) * k;
    pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - lastY) * k));
  }
  lastX = e.clientX; lastY = e.clientY;
  if (!down && e.target === canvas && !PHONE) {   // show where a click would take you
    const p = S.atSketch || anim ? null : pickUnder(e);
    pointedPortal = p && p.portal ? p.portal : null;   // (its name glows)
    picker.hover(p && p.cardGame || null);             // (a card game glows up and leans toward you)
    canvas.style.cursor = p && (p.sketch || p.lightSwitch || p.portal || p.gallery || p.cardGame || p.session
      || (cardSeat == null && (p.cardSeat != null || p.cardTable))) ? 'pointer' : 'default';   // (the floor's only clickable on phones)
  }
});
window.addEventListener('pointerup', e => {
  if (inGame) { down = null; endTouch(e); return; }
  const wasTap = down && down.act && e.target === canvas && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
  down = null;
  endTouch(e);
  if (!wasTap || !S.myName || S.atSketch || anim || leaving || S.galleryOpen) return;
  const p = pickUnder(e);
  if (!p) return;
  if (p.cardGame) launchGame(p.cardGame);
  else if (p.session) watchSession(p.session);
  else if (p.cardSeat != null) { if (cardSeat == null) sitAtTable(p.cardSeat); }
  else if (p.cardTable) { if (cardSeat == null) sitAtTable(nearestFreeSeat(me.x, me.z)); }
  else if (cardSeat != null) return;   // (sitting at the card table: stand up first, with Z)
  else if (p.sketch) enterSketch();
  else if (p.lightSwitch) nextNeon();
  else if (p.portal) goRoom(p.portal);
  else if (p.floor && e.pointerType === 'touch') walkTo(p.floor.x, p.floor.z);   // (tap to walk with a finger only; with a mouse it's W A S D)
});

// ---------- Window resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (inGame) inGame.play.resize();
});

// ---------- Main loop ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (inGame) {   // (away in a card game of its own: just the game, drawn in its own scene)
    sessions.update(dt, clock.elapsedTime);
    inGame.play.update(dt, clock.elapsedTime);
    renderer.render(inGame.play.scene, inGame.play.camera);
    return;
  }
  if (anim) {
    anim.t += dt;
    const e = easeInOut(Math.min(anim.t / anim.dur, 1));
    camera.position.lerpVectors(anim.fromPos, anim.toPos, e);
    camera.quaternion.slerpQuaternions(anim.fromQuat, anim.toQuat, e);
    if (anim.t >= anim.dur) { const done = anim.done; anim = null; if (done) done(); }
  } else if (!S.atSketch) {
    keyWalk(dt);
    if (me.tx != null) {   // walking to where you clicked
      const dx = me.tx - me.x, dz = me.tz - me.z, d = Math.hypot(dx, dz);
      const step = Math.min(d, WALK * dt);
      if (d > 0.001) { me.x += dx / d * step; me.z += dz / d * step; }
      if (d - step < 0.001) { me.x = me.tx; me.z = me.tz; me.tx = me.tz = null; }
      [me.x, me.z] = clampSpot(me.x, me.z);   // (inside the walls)
    }
    settle(dt);
    camera.position.set(me.x, seat.y, me.z);
    camera.rotation.set(pitch, yaw, 0);
  }
  if (marker.visible && me.tx == null) {   // the ring fades once you get there
    markerFade -= dt * 2.5;
    marker.material.opacity = Math.max(0, markerFade) * 0.8;
    if (markerFade <= 0) marker.visible = false;
  } else if (marker.visible) marker.material.opacity = 0.8;
  moveAvatars(dt);
  updatePortraits(dt, clock.elapsedTime);
  updateSketch(dt);
  picker.update(dt, clock.elapsedTime);
  sessions.update(dt, clock.elapsedTime);
  renderer.render(scene, camera);   // (no extra glow pass: it only cost the computer without making the pieces better)
});

// ---------- Coming in: the room gets ready behind start.js's cover, then the cover fades away ----------
// The pictures and the first data load, the reflections are taken and everything is drawn once, all while the cover
// is up, so any stutter happens where nobody can see it. Then the cover fades and you're standing inside.
const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : window.requestAnimationFrame(f)); window.requestAnimationFrame(f); });
camera.position.set(me.x, EYE, me.z); camera.rotation.set(pitch, yaw, 0);
(async () => {
  await Promise.race([Promise.all([marbleLoaded, neonLoaded, get(ref(db, 'room/sketch/doodles')), get(ref(db, 'room/sketch/gallery'))]), wait(8000)]);   // a slow connection doesn't keep you out forever
  await wait(300);                                    // the reflection snapshot is taken just after the pictures land
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  await frames(3);
  window.dispatchEvent(new Event('room-ready'));
})();