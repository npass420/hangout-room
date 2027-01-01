// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/mansion/mansion.js (file 5 of 5, 606 lines) <<<<<
// The Mansion (the Dec 13 rebuild, the base): reached by its green portal on the Gallery's portal wall (bottom row,
// left end). One floor of big white marble rooms (layout.js): you come in to the wide entry hall at the front, with a
// side room either side of it and two rows of four rooms behind (house.js builds it all). Every wall between two
// rooms has wood double doors that swing open as anyone walks up and close behind.
//   The Star Room (starroom.js), the side room left of the entry: all space until you finish, full of hanging glass orbs
//   and gold cutouts. The sky shows a constellation: zap the orb that holds it, with E (at the gold dot in the middle of
//   your view; a tap on a phone). Five in a row unlock its back door (to Room 1) and the marble sweeps back in.
//   Top-row 1 resets it (testing).
//   Walk with W A S D, run with Shift, jump with Space. M opens the map (map.js): every room, every door, everyone.
//   The way home: the gold portal in the middle of the entry hall's front wall, behind you as you come in.
// Everything a site room has: the name box (skipped when you come in from another room), snowmen walking about,
// chat, who's here, and the ⌨ instructions bottom right.
// =====================================================================================================================
import * as THREE from 'three';
import { ref, set, get, update, remove, push, onValue, onDisconnect,
         query, orderByChild, startAt, endAt, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, myId, S, hooks, EYE, renderer, scene, camera, canvas, BASE_FOV, envMap,
         std, RAINBOW, RAINBOW_CSS, colorIndex, makeLabel, PHONE } from '../../shared/core.js';
import { sfx, setupMute } from '../../shared/sounds.js';
import { inRoom } from '../../shared/world.js';
import { setupHud } from '../../shared/hud.js';
import { swapTo, takeSwap } from '../../swap.js';
import { makePortalFrame } from '../../ui/portalframe.js';
import { wallText } from '../../ui/walltext.js';
import { homeSpot } from '../gallery/wall.js';
import { buildHouse } from './house.js';
import { PLAN, WALL, DOOR_W, DOOR_H, CELL } from './layout.js';
import { makeMap } from './map.js';
import { buildStarRoom } from './starroom.js';

const KEY = 'mansion';                    // (its place in the database)
const WALK = 2.6, RUN = 5.6;              // meters a second
const JUMP = 6.0, GRAVITY = 19;           // (a jump about a meter high)
const R = 0.28, STEP = 0.42, HEAD = 1.78; // your size: how wide, how high a step you climb without jumping, how tall

setupHud();
document.querySelector('#ui h1').textContent = 'Mansion';
document.title = 'Mansion';
renderer.toneMappingExposure = 1.0;
scene.background = new THREE.Color(0x050403);
camera.near = 0.1; camera.far = 160; camera.updateProjectionMatrix();   // (the house is 72 m across; a near of 0.1 keeps far walls crisp)

// ---------- The house ----------
const STAR = PLAN.rooms.find(rm => rm.name === 'Left side room').id;
const house = buildHouse({ envMap, phone: PHONE, skin: STAR });   // (the Star Room's own surfaces hide while it's space)
scene.add(house.group);
const solids = house.solids;

// ---------- The Star Room: its back door (to Room 1) stays locked until the chain is found ----------
const ROOM1 = PLAN.rooms.find(rm => rm.name === 'Room 1').id;
const starDoor = house.doors.find(d => (d.seg.a === STAR && d.seg.b === ROOM1) || (d.seg.a === ROOM1 && d.seg.b === STAR));
function lockStarDoor(on) { starDoor.locked = on; starDoor.seg.locked = on; }
lockStarDoor(true);
const starRoom = buildStarRoom({
  room: PLAN.rooms[STAR], envMap, W2: WALL / 2,
  socketSpot: { x: starDoor.x, y: DOOR_H + 0.95, z: starDoor.z + WALL / 2 + 0.08 },   // (over the back door, on the Star Room's side)
  doors: house.doors.filter(d => d.seg.a === STAR || d.seg.b === STAR).map(d => ({ x: d.x, z: d.z, locked: d === starDoor })),
  reveal: house.reveal,
  on: {
    start() { hooks.banner(PHONE ? '✨ Find the orb that holds the sky\'s constellation · tap it' : '✨ Find the orb that holds the sky\'s constellation · E to zap it', 3.6); try { sfx.ping(); } catch (e) {} },
    found(step, total) { hooks.banner(`✦ ${step} of ${total}`, 1.4); try { sfx.poolGood(); } catch (e) {} },
    wrong() { try { sfx.leave(); } catch (e) {} },
    miss() {},
    solved() {
      hooks.banner('✨ The way opens', 3);
      try { sfx.win(); setTimeout(() => sfx.whooshSoft(), 600); } catch (e) {}
      setTimeout(() => house.setDim(STAR, false), 3000);   // (the lights come up as the marble sweeps back in)
      setTimeout(() => lockStarDoor(false), 5800);          // (the back door opens once the marble's all back)
    }
  }
});
scene.add(starRoom.group);
house.setDim(STAR, true);   // (the galaxy is dark: the house's lights dim while you're in it)
// the zap: E (or a tap on a phone) fires from just below and right of your eyes, at whatever's in the middle of your view
const zapRay = new THREE.Ray(), zapFrom = new THREE.Vector3();
function zapAlong(ray) {
  zapFrom.set(0.18, -0.22, -0.3).applyQuaternion(camera.quaternion).add(camera.position);
  starRoom.zap(ray, zapFrom);
}
function zapCenter() {
  zapRay.origin.copy(camera.position);
  zapRay.direction.set(0, 0, -1).applyQuaternion(camera.quaternion);
  zapAlong(zapRay);
}
// the aiming dot: a small gold point in the middle of your view, only in the Star Room
const aim = document.createElement('div');
aim.style.cssText = 'position:fixed; left:50%; top:50%; width:6px; height:6px; margin:-3px 0 0 -3px; border-radius:50%; background:#ffd36a; box-shadow:0 0 6px 2px rgba(255,200,90,0.7); pointer-events:none; z-index:5; display:none;';
document.body.appendChild(aim);

// ---------- The map (M) ----------
const map = makeMap(PLAN, { WALL, DOOR_W, CELL });

// ---------- The way home: the gold portal on the entry hall's front wall, "Gallery" in gold under it ----------
// (door-sized: standing on the floor like a door, no picture lamp)
// (Nate, Dec 14: it was far bigger than a door: now the whole frame stands exactly as tall as a doorway with its
//  casing and header, 4.62 m)
const HOME_TALL = DOOR_H + 0.42;
const home = makePortalFrame({ swirl: 'gold', lamp: false });
const HOME_S = HOME_TALL / new THREE.Box3().setFromObject(home.group).getSize(new THREE.Vector3()).y;
home.group.scale.setScalar(HOME_S);
const homeBox = new THREE.Box3().setFromObject(home.group);
home.group.position.set(house.portalSpot.x, -homeBox.min.y, house.portalSpot.z - 0.045 * HOME_S);
home.group.rotation.y = Math.PI;   // (facing into the foyer)
scene.add(home.group);
const homeWords = wallText('Gallery', { height: 0.5, glow: '#ffc35a' });
homeWords.position.set(house.portalSpot.x, homeBox.max.y - homeBox.min.y + 0.45, house.portalSpot.z - 0.004);   // (over it)
homeWords.rotation.y = Math.PI;
scene.add(homeWords);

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
  const spot = homeSpot(KEY);   // (back in the gallery just in front of the Mansion's portal, facing into the room)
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
    b.position.y = y;
    g.add(b);
  }
  const label = makeLabel(name, RAINBOW_CSS[c]);
  label.position.y = 1.47;
  g.add(label);
  g.traverse(o => { o.userData.avatar = true; });
  scene.add(g);
  return { g, name, c };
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
    a.tx = Number.isFinite(p.x) ? p.x : 0; a.tz = Number.isFinite(p.z) ? p.z : house.portalSpot.z - 2.2; a.ty = Number.isFinite(p.y) ? p.y : 0;
    if (fresh) a.g.position.set(a.tx, a.ty, a.tz);
  }
}
function moveAvatars(dt) {
  for (const a of Object.values(avatars)) {
    const p = a.g.position, dx = a.tx - p.x, dz = a.tz - p.z, d = Math.hypot(dx, dz);
    if (d > 4) { p.x = a.tx; p.z = a.tz; }   // (too far behind: there at once, not gliding through walls)
    else if (d > 0.001) {
      const step = Math.min(d, RUN * 1.2 * dt);
      p.x += dx / d * step; p.z += dz / d * step;
      a.phase = (a.phase || 0) + step * 5;
    }
    a.y = (a.y == null ? a.ty : a.y) + (a.ty - (a.y == null ? a.ty : a.y)) * Math.min(1, dt * 10);
    p.y = a.y + (d > 0.001 ? Math.abs(Math.sin(a.phase)) * 0.08 : 0);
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
                         : 'W A S D to walk · Shift to run · Space to jump · M for the map · ⌨ bottom right for every key';
takeSwap(KEY);   // (always in at the same spot, however you came)
const me = { x: 0, y: 0, z: house.portalSpot.z - 3.8, vy: 0, ground: true, tx: null, tz: null, phase: 0, moving: 0, eye: EYE };
let yaw = 0, pitch = -0.04;   // (facing into the house)
let myRoom = PLAN.entry;
function mySpot() {
  return { x: +me.x.toFixed(2), z: +me.z.toFixed(2), y: +me.y.toFixed(2) };
}
let sentAt = 0, sendTimer = 0;
function sendSpot(now) {
  if (!S.myName) return;
  clearTimeout(sendTimer); sendTimer = 0;
  if (!now && performance.now() - sentAt < 200) { sendTimer = setTimeout(() => sendSpot(true), 200); return; }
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
  me.tx = x; me.tz = z;
  marker.position.set(x, me.y + 0.02, z);
  marker.visible = true; markerFade = 1;
}
function setFov(f) { camera.fov = Math.max(20, Math.min(BASE_FOV, f)); camera.updateProjectionMatrix(); }
camera.position.set(me.x, EYE, me.z);
camera.rotation.set(pitch, yaw, 0);

// ---------- Bumping into things: walls and closed doors ----------
// (every solid is a box; a box only stops you if it's above your knees and below your head, so you walk up steps
//  and under the landings)
function pushOut(x, z, y) {
  for (let it = 0; it < 3; it++) {
    let moved = false;
    for (const b of solids) {
      if (!b.on || b.y1 <= y + STEP || b.y0 >= y + HEAD) continue;
      const cx = Math.max(b.x0, Math.min(b.x1, x)), cz = Math.max(b.z0, Math.min(b.z1, z));
      const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
      if (d2 >= R * R) continue;
      if (d2 > 1e-10) { const d = Math.sqrt(d2); x = cx + dx / d * R; z = cz + dz / d * R; }
      else {   // (right inside it: out the nearest side)
        const opts = [[b.x0 - R - x, 0], [b.x1 + R - x, 0], [0, b.z0 - R - z], [0, b.z1 + R - z]].sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]));
        x += opts[0][0]; z += opts[0][1];
      }
      moved = true;
    }
    if (!moved) break;
  }
  return [x, z];
}
function groundAt(x, z, y) {   // the highest thing under you that you could stand on from here
  let g = 0;
  const r = R * 0.7;
  for (const b of solids) {
    if (!b.on || b.y1 > y + STEP + 0.001 || b.y1 <= g) continue;
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) g = b.y1;
  }
  return g;
}
function ceilingAt(x, z, y) {
  let c = Infinity;
  const r = R * 0.7;
  for (const b of solids) {
    if (!b.on || b.y0 < y + STEP || b.y0 >= c) continue;
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) c = b.y0;
  }
  const rm = house.roomAt(x, z);
  if (rm >= 0) c = Math.min(c, PLAN.rooms[rm].h);
  return c;
}
function moveBy(dx, dz) {   // walk, in small steps so nothing thin gets skipped
  const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.12));
  for (let i = 0; i < n; i++) [me.x, me.z] = pushOut(me.x + dx / n, me.z + dz / n, me.y);
}
function physics(dt) {
  if (me.ground) {
    const g = groundAt(me.x, me.z, me.y);
    if (g >= me.y - STEP - 0.02) me.y = g;               // (up or down a step: stay on it)
    else { me.ground = false; me.vy = 0; }                // (walked off an edge)
  }
  if (!me.ground) {
    me.vy -= GRAVITY * dt;
    me.y += me.vy * dt;
    const c = ceilingAt(me.x, me.z, me.y);
    if (me.y + HEAD > c) { me.y = c - HEAD; me.vy = Math.min(0, me.vy); }
    const g = groundAt(me.x, me.z, Math.max(me.y, me.y - me.vy * dt));
    if (me.y <= g) { me.y = g; me.vy = 0; me.ground = true; }
  }
}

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
  ['Moving', [['W A S D / arrows', 'Walk (left and right arrows turn)'], ['Shift', 'Run'], ['Space', 'Jump'], ['Right-drag', 'Look around'],
    ['Scroll', 'Zoom'], ['R', 'Look straight ahead again'], ['Right-click', 'Close whatever\'s open']]],
  ['The house', [['M', 'The map: every room, every door, everyone in the house'], ['Doors', 'Open as you walk up to them, and close behind you'],
    ['Gold portal', 'The middle of the entry hall\'s front wall, behind you as you come in: back to the Gallery']]],
  ['The Star Room', [['Left of the entry', 'All space till you finish. Find the orb holding the sky\'s constellation and zap it. Five in a row unlock the back door'],
    ['E', 'Zap whatever\'s at the gold dot in the middle of your view']]],
  ['Testing', [['1 (top row)', 'Reset the Star Room with a new chain']]]
];
const keysBtn = document.createElement('button');
keysBtn.id = 'keysBtn'; keysBtn.className = 'corner'; keysBtn.title = 'Instructions'; keysBtn.textContent = '⌨';
const keysCard = document.createElement('div');
keysCard.id = 'keysCard';
keysCard.innerHTML = KEYS.map(([head, rows]) => `<h4>${head}</h4><table>${rows.map(([k, w]) => `<tr><td>${k}</td><td>${w}</td></tr>`).join('')}</table>`).join('');
document.body.append(keysBtn, keysCard);
keysBtn.addEventListener('click', () => { keysBtn.blur(); keysBtn.classList.toggle('on', keysCard.classList.toggle('up')); });
window.addEventListener('close-panels', () => { keysCard.classList.remove('up'); keysBtn.classList.remove('on'); map.close(); });   // (right-click closes them)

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
let jumpAsked = false;
window.addEventListener('keydown', e => {
  if (typing() || !S.myName) return;
  const k = e.key.toLowerCase();
  if (k === 'r' && !e.ctrlKey) { setFov(BASE_FOV); pitch = -0.04; return; }
  if (k === 'm' && !e.repeat && !e.ctrlKey) { map.toggle(); return; }
  if (e.code === 'Digit1' && !e.repeat) { starRoom.reset(); lockStarDoor(true); house.setDim(STAR, true); hooks.banner('Star Room reset: a new chain', 1.6); return; }   // (testing)
  if (k === 'e' && !e.repeat && myRoom === STAR && !leaving) { zapCenter(); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) jumpAsked = true; return; }
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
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
  const speed = keys.has('shift') ? RUN : WALK;
  const ox = me.x, oz = me.z;
  moveBy(mx * speed * dt, mz * speed * dt);
  return Math.hypot(me.x - ox, me.z - oz);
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
  raycaster.far = 80;
  const hit = raycaster.intersectObjects(scene.children, true).find(h => shown(h.object) && !h.object.userData.avatar && h.object !== marker
    && !h.object.isSprite && !h.object.isPoints && !h.object.isLine && !(h.object.material && h.object.material.blending === THREE.AdditiveBlending));
  if (!hit) return null;
  if (hit.object.userData.portalFrame) return { home: true };
  if (house.isFloor(hit.object)) return { floor: hit.point };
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
    canvas.style.cursor = p && p.home ? 'pointer' : 'default';
  }
});
window.addEventListener('pointerup', e => {
  const wasTap = downAt && downAt.act && e.target === canvas && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 6;
  downAt = null;
  endTouch(e);
  if (!wasTap || !S.myName || leaving) return;
  if (e.pointerType === 'touch' && myRoom === STAR) {   // (on a phone a tap zaps where you tapped; the floor still walks)
    pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const p0 = pickUnder(e);
    if (!p0 || !p0.floor) { zapAlong(raycaster.ray); return; }
  }
  const p = pickUnder(e);
  if (!p) return;
  if (p.home) goHome();
  else if (p.floor && e.pointerType === 'touch') walkTo(p.floor.x, p.floor.z);   // (tap to walk with a finger only; with a mouse it's W A S D)
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- The frame loop ----------
const clock = new THREE.Clock();
let homeGlow = 0;
const people = [me];
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  let went = keyWalk(dt);
  if (me.tx != null) {   // (tapped somewhere: walk there, and stop if something's in the way)
    const dx = me.tx - me.x, dz = me.tz - me.z, d = Math.hypot(dx, dz), step = Math.min(d, WALK * dt);
    if (d > 0.05) {
      const ox = me.x, oz = me.z;
      moveBy(dx / d * step, dz / d * step);
      const moved = Math.hypot(me.x - ox, me.z - oz);
      went += moved;
      if (moved < step * 0.3) { me.tx = me.tz = null; marker.visible = false; }
    } else { me.tx = me.tz = null; }
  }
  if (jumpAsked && me.ground && !leaving) { me.vy = JUMP; me.ground = false; }
  jumpAsked = false;
  const wasUp = !me.ground, oy = me.y;
  physics(dt);
  if (went > 0 || me.y !== oy || wasUp) sendSpot(false);
  me.phase += went * 3.6;
  me.moving += ((went > 0 && me.ground ? 1 : 0) - me.moving) * Math.min(1, dt * 8);
  // the eye follows your feet, smoothed on the stairs, straight with you in a jump
  const eyeTo = me.y + EYE;
  me.eye = me.ground ? me.eye + (eyeTo - me.eye) * Math.min(1, dt * 16) : eyeTo;
  camera.position.set(me.x, me.eye + Math.abs(Math.sin(me.phase)) * 0.035 * me.moving, me.z);
  camera.rotation.set(pitch, yaw, 0);
  if (marker.visible && me.tx == null) {
    markerFade -= dt * 2.5;
    marker.material.opacity = Math.max(0, markerFade) * 0.8;
    if (markerFade <= 0) marker.visible = false;
  } else if (marker.visible) marker.material.opacity = 0.8;
  moveAvatars(dt);
  // which room you're in (the lights follow it)
  const rm = house.roomAt(me.x, me.z);
  if (rm >= 0) myRoom = rm;
  people.length = 1;
  for (const a of Object.values(avatars)) people.push({ x: a.g.position.x, y: a.y || 0, z: a.g.position.z });
  house.tick(dt, t, people, myRoom);
  starRoom.tick(dt, t, myRoom === STAR, me, camera.position);
  aim.style.display = myRoom === STAR && !starRoom.solved && S.myName ? 'block' : 'none';
  if (map.open) map.draw({ x: me.x, z: me.z, yaw }, Object.values(avatars).map(a => ({ x: a.g.position.x, z: a.g.position.z, color: RAINBOW_CSS[a.c] })));
  home.update(t);
  homeGlow += ((pointedHome || leaving ? 1 : 0) - homeGlow) * Math.min(1, dt * 6);
  homeWords.userData.setGlow(homeGlow);
  renderer.render(scene, camera);
});

// ---------- Coming in: everything drawn once behind start.js's cover (pictures loaded first), then the cover fades ----------
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : window.requestAnimationFrame(f)); window.requestAnimationFrame(f); });
(async () => {
  await Promise.race([house.ready, new Promise(r => setTimeout(r, 8000))]);
  await frames(2);
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  await frames(2);
  window.dispatchEvent(new Event('room-ready'));
})();
// >>>>> END OF FILE: Studio/rooms/mansion/mansion.js (file 5 of 5, 606 lines) <<<<<