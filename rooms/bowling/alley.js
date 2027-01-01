// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/bowling/alley.js <<<<<
// The bowling alley: one lane in a tunnel, reached by its portal on the gallery's portal wall. The gold portal on the
// wall behind you ("Gallery" in gold over it) takes you back (swap.js).
//   The tunnel  a long plain dark vault running the lane's whole length. Nothing on the walls or the ceiling: they're
//               waiting for the blacklight art. The only neon in the place is the gutter capping and the frame round
//               the lane's opening, so the lane itself lights the room.
//   The lane    games/bowling/lane.js, real size, the foul line at z = 0 and the pins away from you at -z. You stand
//               on the approach behind it; you can't walk out onto the boards.
//   The screen  the far wall is one big screen, with the lane's opening squared out of its middle and framed in neon.
//               The pins stand just behind the opening. The count goes on the screen until there's a scorecard.
//   The game    games/bowling/game.js: click the lane to step up.
// Everything a site room has: the name box (skipped when you swap in), snowmen walking about, chat, who's here and the
// ⌨ instructions bottom right.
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
import { lane, LANE, board } from '../../games/bowling/lane.js';
import { neonTube } from '../../shared/neon.js';
import { makeBowling } from '../../games/bowling/game.js';
import { makePortalFrame } from '../../ui/portalframe.js';
import { wallText } from '../../ui/walltext.js';
import { homeSpot } from '../gallery/wall.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const KEY = 'bowling';                 // (its place in the database)
const TUN_R = 3.2, TUN_Y = -0.6;       // the tunnel's radius and how far its middle sits below the floor
const BACK = LANE.APPROACH + 2.6;      // how far the tunnel runs behind the foul line
const FRONT = LANE.END - LANE.PIT;     // and where it ends past the pit
const WALK = 2.2;                      // walking speed, meters a second
const NEON_A = 0x9a4cff, NEON_B = 0x3ad6ff;

setupHud();
document.querySelector('#ui h1').textContent = 'Bowling';
document.title = 'Bowling';
renderer.toneMappingExposure = 1.0;
scene.background = new THREE.Color(0x02020a);
scene.fog = new THREE.Fog(0x02020a, 20, 46);   // (the far end of the tunnel falling away into the dark)

// ---------- Drawing: a little bloom, since nearly every light in here is a neon line ----------
const target = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: PHONE ? 0 : 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
// the tubing's core sits well past white and everything else sits under it, so the bloom takes the glass and leaves the room alone
if (!PHONE) composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.34, 0.45, 0.95));
composer.addPass(new OutputPass());

// ---------- The tunnel ----------
const room = new THREE.Group();
scene.add(room);
const PLAIN = new THREE.MeshStandardMaterial({ color: 0x15131d, roughness: 0.92, metalness: 0 });
const LENGTH = BACK - FRONT;
const SIDE_X = Math.sqrt(Math.max(0.01, TUN_R * TUN_R - TUN_Y * TUN_Y));   // where the arch meets the floor
const ARCH_A = Math.atan2(-TUN_Y, SIDE_X);          // the angle it springs from, on the right
const ARCH_B = Math.PI - ARCH_A;                     // and on the left

// The arch: only the part you can see, springing off the floor and over. Drawn as its cross section and run down
// the length, so there's nothing buried under the floor to poke through anything.
{
  const sec = new THREE.Shape();
  sec.absarc(0, TUN_Y, TUN_R, ARCH_A, ARCH_B, false);
  sec.lineTo(Math.cos(ARCH_B) * (TUN_R + 0.12), TUN_Y + Math.sin(ARCH_B) * (TUN_R + 0.12));
  sec.absarc(0, TUN_Y, TUN_R + 0.12, ARCH_B, ARCH_A, true);
  sec.closePath();
  const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(sec, { depth: LENGTH, bevelEnabled: false, curveSegments: 40 }),
    new THREE.MeshStandardMaterial({ color: 0x15131d, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }));
  arch.position.z = FRONT;
  arch.receiveShadow = true;
  room.add(arch);
}

// the floor. Alongside the lane it's only the strips outside the gutters; behind the foul line it's the full width,
// plain and solid, because that's where you stand.
{
  for (const side of [-1, 1]) {
    const w = SIDE_X - (LANE.HALF + LANE.GUT);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, -FRONT), PLAIN);
    f.rotation.x = -Math.PI / 2;
    f.position.set(side * (LANE.HALF + LANE.GUT + w / 2), 0, FRONT / 2);
    f.receiveShadow = true;
    f.userData.floor = true;
    room.add(f);
  }
  const standOn = new THREE.Mesh(new THREE.PlaneGeometry(SIDE_X * 2, BACK), PLAIN);
  standOn.rotation.x = -Math.PI / 2;
  standOn.position.set(0, 0, BACK / 2);
  standOn.receiveShadow = true;
  standOn.userData.floor = true;
  room.add(standOn);

  const behind = new THREE.Mesh(new THREE.PlaneGeometry(SIDE_X * 2, 4), PLAIN);
  behind.position.set(0, 2, BACK);
  behind.rotation.y = Math.PI;
  room.add(behind);
}
scene.add(new THREE.HemisphereLight(0x2a2440, 0x0a0812, 0.5));
for (let i = 1; i <= 2; i++) {   // (two dim fills so the plain walls are just there, rather than a void)
  const fill = new THREE.PointLight(0x8f7ad0, 0.5, 11, 2);
  fill.position.set(0, 2.0, BACK - i * LENGTH / 3);
  room.add(fill);
}

// ---------- The lane ----------
const theLane = lane();
scene.add(theLane);

// ---------- The far wall: a screen, with the lane's opening squared out of it ----------
const WALL_Z = LANE.HEAD + 0.34;        // (just in front of the head pin, so you see the pins through the opening)
const OPEN_W = LANE.W + LANE.GUT * 2, OPEN_H = 0.95;
const screen = (() => {
  // the wall itself: the tunnel's whole cross section, with the lane's opening squared out of its middle
  const shape = new THREE.Shape();
  shape.absarc(0, TUN_Y, TUN_R - 0.01, ARCH_A, ARCH_B, false);
  shape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-OPEN_W / 2, -0.02); hole.lineTo(-OPEN_W / 2, OPEN_H);
  hole.lineTo(OPEN_W / 2, OPEN_H); hole.lineTo(OPEN_W / 2, -0.02); hole.closePath();
  shape.holes.push(hole);
  const wall = new THREE.Mesh(new THREE.ShapeGeometry(shape, 48), PLAIN);
  wall.position.set(0, 0, WALL_Z);
  wall.rotation.y = Math.PI;
  scene.add(wall);

  // the screen on it, sitting above the opening and kept inside the tunnel's curve
  const SW = 3.2, SH = 1.05, SY = 1.58;
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 336;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (big, small) => {
    g.fillStyle = '#07060e'; g.fillRect(0, 0, 1024, 336);
    g.strokeStyle = 'rgba(154,76,255,0.35)'; g.lineWidth = 5; g.strokeRect(10, 10, 1004, 316);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#9a4cff'; g.shadowBlur = 26;
    g.fillStyle = '#e9ddff'; g.font = '700 118px Georgia, serif';
    g.fillText(big, 512, 136);
    g.shadowBlur = 14; g.fillStyle = '#8ad8ff'; g.font = '600 44px Georgia, serif';
    g.fillText(small, 512, 248);
    tex.needsUpdate = true;
  };
  draw('HAVEN LANES', 'lane one');
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  panel.position.set(0, SY, WALL_Z - 0.02);
  panel.rotation.y = Math.PI;
  scene.add(panel);
  const glow = new THREE.PointLight(0x9a6aff, 1.6, 7, 2);   // (the screen throwing its own light back up the lane)
  glow.position.set(0, SY, WALL_Z + 0.6);
  scene.add(glow);

  // the opening squared in neon
  const frame = new THREE.Group();
  const bar = (len, axis, spill = 0) => neonTube({ color: 0x9a4cff, length: len, axis, radius: 0.012, bright: 1, spill, spillRange: 4 });
  const topBar = bar(OPEN_W, 'x', 2.2);   // (only the top bar throws light: three lights here did the same job as one)
  topBar.position.set(0, OPEN_H, 0);
  frame.add(topBar);
  for (const side of [-1, 1]) {
    const post = bar(OPEN_H, 'y');
    post.position.set(side * OPEN_W / 2, OPEN_H / 2, 0);
    frame.add(post);
  }
  frame.position.z = WALL_Z - 0.04;
  scene.add(frame);
  return { draw };
})();

// ---------- The game ----------
const game = makeBowling({ scene, camera, canvas, renderer, myName: () => S.myName, onExit: standUp,
                           onScore: (big, small) => screen.draw(big, small), baseFov: BASE_FOV });
scene.add(game.group);
function standUp() {   // (back on your feet on the approach, facing down the lane)
  [me.x, me.z] = clampSpot(camera.position.x, Math.max(0.6, camera.position.z));
  yaw = 0; pitch = -0.05;
  me.tx = me.tz = null;
  camera.up.set(0, 1, 0);
  sendSpot(true);
}

// ---------- The way home: the gold portal on the wall behind you ----------
const home = makePortalFrame({ swirl: 'gold' });
home.group.scale.setScalar(1.04);
home.group.position.set(0, 1.9, BACK - 0.05);
home.group.rotation.y = Math.PI;
home.group.traverse(o => { o.userData.bowlSwap = true; });
scene.add(home.group);
const homeWords = wallText('Gallery', { height: 0.2, glow: '#ffc35a' });
homeWords.position.set(0, 1.37, BACK - 0.012);
homeWords.rotation.y = Math.PI;
homeWords.traverse(o => { if (!o.userData.glow) o.userData.bowlSwap = true; });
scene.add(homeWords);
let homeHover = false, homeGlow = 0;

const flash = document.createElement('div');
flash.style.cssText = 'position:fixed; inset:0; background:linear-gradient(#02020a 0%, #0a0616 65%, #140d26 100%); opacity:0; pointer-events:none; transition:opacity 0.35s; z-index:40;';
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
  const spot = homeSpot(KEY);
  setTimeout(() => {
    let gone = false;
    const go = () => { if (!gone) { gone = true; swapTo('gallery', spot); } };
    remove(ref(db, KEY + '/presence/' + myId)).catch(() => {}).then(go);
    setTimeout(go, 1000);
  }, 700);
}

// ---------- Other people: a standing snowman with a name tag ----------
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
  return { g, name, c };
}
// you stay behind the foul line, and off the gutters
// The arch leans in as it rises, so how far out you can stand is set by its width at head height, not at the floor.
const WALK_X = Math.sqrt(Math.max(0.04, TUN_R * TUN_R - Math.pow(EYE - TUN_Y, 2))) - 0.35;
function clampSpot(x, z) {
  z = Math.max(0.55, Math.min(BACK - 0.8, z));
  x = Math.max(-WALK_X, Math.min(WALK_X, x));
  return [x, z];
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
    const a = avatars[id];
    a.tx = Number.isFinite(p.x) ? p.x : 0; a.tz = Number.isFinite(p.z) ? p.z : 2.5;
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
  for (const [id, p] of Object.entries(after)) if (id !== myId && !before[id]) { addSys(`${p.name} joined the lane`, colorIndex(p)); sfx.join(); }
  for (const [id, p] of Object.entries(before)) if (id !== myId && !after[id]) { addSys(`${p.name} left the lane`, colorIndex(p)); sfx.leave(); }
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
hint.textContent = PHONE ? 'Drag to look · tap the floor to walk · tap the lane to bowl'
                         : 'Right-drag to look · W A S D to walk · click the lane to bowl · ⌨ bottom right for every key';
takeSwap(KEY);
const me = { x: 0, z: 0, tx: null, tz: null, phase: 0, moving: 0 };
[me.x, me.z] = clampSpot(0, LANE.APPROACH * 0.7);
let yaw = 0, pitch = -0.05;   // (looking straight down the lane at the pin deck)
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
  new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 0.5, 1).multiplyScalar(1.6), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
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

// ---------- The instructions ----------
const css = document.createElement('style');
css.textContent = `
  #keysBtn { right: 66px; bottom: 16px; font-size: 19px; }
  #keysBtn.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
  #keysCard { position: fixed; right: 16px; bottom: 66px; z-index: 15; display: none; max-height: calc(100vh - 150px); overflow-y: auto;
    padding: 14px 18px; border-radius: 16px; background: rgba(14,10,22,0.92); color: #f3e6cf; font-size: 14px; line-height: 1.5;
    box-shadow: 0 4px 16px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(154,76,255,0.5); }
  #keysCard.up { display: block; }
  #keysCard h4 { margin: 8px 0 4px; color: #c9a7ff; font-size: 14px; letter-spacing: 0.05em; }
  #keysCard h4:first-child { margin-top: 0; }
  #keysCard td { padding: 1px 0; vertical-align: top; }
  #keysCard td:first-child { padding-right: 14px; white-space: nowrap; color: #ffe6a0; font-weight: 600; }
  @media (max-width: 700px) { #keysBtn { right: 58px; bottom: 8px; } #keysCard { right: 8px; bottom: 56px; } }`;
document.head.appendChild(css);
const KEYS = [
  ['Walking', [['W A S D / arrows', 'Walk the approach'], ['Right-drag', 'Look around'], ['Scroll', 'Zoom'],
    ['R', 'Look straight down the lane again'], ['Right-click', 'Close whatever\'s open']]],
  ['The room', [['Gold portal', 'On the wall behind you: back to the Gallery'], ['Click the lane', 'Step up and bowl']]],
  ['Bowling', [['← →', 'Slide across the boards'], ['Move the mouse', 'Turn your line; click to set it'],
    ['🎯 Aim / 1', 'Back to the aiming view'], ['⬆ / 2', 'Look down the lane from above'],
    ['Hook dial / J L', 'How far the ball\'s axis is tilted over'],
    ['Power bar / ↑ ↓', 'Press and pull down for more speed, up for less'],
    ['ROLL / Space', 'Let it go'], ['↻ Ball Back / R', 'Put the ball back on the approach'],
    ['🎳 Your Ball', 'Weight, skin and the colour of its swirl'], ['🚪 Leave Lane / Esc', 'Stand up']]]
];
const keysBtn = document.createElement('button');
keysBtn.id = 'keysBtn'; keysBtn.className = 'corner'; keysBtn.title = 'Instructions'; keysBtn.textContent = '⌨';
const keysCard = document.createElement('div');
keysCard.id = 'keysCard';
keysCard.innerHTML = KEYS.map(([head, rows]) => `<h4>${head}</h4><table>${rows.map(([k, w]) => `<tr><td>${k}</td><td>${w}</td></tr>`).join('')}</table>`).join('');
document.body.append(keysBtn, keysCard);
keysBtn.addEventListener('click', () => { keysBtn.blur(); keysBtn.classList.toggle('on', keysCard.classList.toggle('up')); });
window.addEventListener('close-panels', () => { keysCard.classList.remove('up'); keysBtn.classList.remove('on'); });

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
}
document.getElementById('enter').addEventListener('click', enterRoom);
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') enterRoom(); });

// ---------- Keys ----------
const keys = new Set();
const typing = () => { const a = document.activeElement; return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); };
window.addEventListener('keydown', e => {
  if (typing() || !S.myName || game.active) return;
  const k = e.key.toLowerCase();
  if (k === 'r' && !e.ctrlKey) { setFov(BASE_FOV); pitch = -0.05; yaw = 0; return; }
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
  const hit = raycaster.intersectObjects(scene.children.filter(o => o !== game.group), true).find(h => shown(h.object)
    && !h.object.userData.avatar && h.object !== marker && !h.object.isSprite
    && !(h.object.material && h.object.material.blending === THREE.AdditiveBlending));
  if (!hit) return null;
  if (hit.object.userData.bowlSwap) return { swap: true };
  if (hit.object.userData.laneBed) return { lane: true };
  if (hit.object.userData.floor) return { floor: hit.point };
  return null;
}
const touchPts = new Map();
let pinchDist = 0;
const pinchSpread = () => { const [a, b] = [...touchPts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
canvas.addEventListener('pointerdown', e => {
  if (e.button === 1 || game.active) return;
  if (document.activeElement && document.activeElement.tagName === 'INPUT') document.activeElement.blur();
  touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2) { pinchDist = pinchSpread(); down = null; return; }
  down = { x: e.clientX, y: e.clientY, look: e.button === 2 || e.pointerType === 'touch', act: e.button === 0 };
  lastX = e.clientX; lastY = e.clientY;
});
const endTouch = e => { touchPts.delete(e.pointerId); if (touchPts.size < 2) pinchDist = 0; };
window.addEventListener('pointercancel', e => { down = null; endTouch(e); });
window.addEventListener('pointermove', e => {
  if (game.active) return;
  if (touchPts.has(e.pointerId)) touchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPts.size === 2 && pinchDist > 0) { const d = pinchSpread(); if (d > 0) setFov(camera.fov * pinchDist / d); pinchDist = d; return; }
  if (down && down.look) {
    const k = 0.004 * (camera.fov / BASE_FOV);
    yaw -= (e.clientX - lastX) * k;
    pitch = Math.max(-1.3, Math.min(1.3, pitch - (e.clientY - lastY) * k));
  }
  lastX = e.clientX; lastY = e.clientY;
  if (!down && e.target === canvas && !PHONE) {
    const p = pickUnder(e);
    homeHover = !!(p && p.swap);
    canvas.style.cursor = p && (p.swap || p.lane) ? 'pointer' : 'default';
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
  else if (p.lane) game.enter();
  else if (p.floor && e.pointerType === 'touch') walkTo(p.floor.x, p.floor.z);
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
  home.update(t);
  homeGlow += ((homeHover || leaving ? 1 : 0) - homeGlow) * Math.min(1, dt * 6);
  homeWords.userData.setGlow(homeGlow);
  composer.render();
});

// ---------- Coming in ----------
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : window.requestAnimationFrame(f)); window.requestAnimationFrame(f); });
(async () => {
  await frames(2);
  renderer.compile(scene, camera);
  composer.render();
  await frames(2);
  window.dispatchEvent(new Event('room-ready'));
})();
// >>>>> END OF FILE: Haven/rooms/bowling/alley.js <<<<<
