// =====================================================================
// olympus.js: the Olympus garden, the table games' place: a white and gold marble temple standing in water high above
// the clouds (temple.js: the hall, the pool, the petals, the sky). You come in on the marble path from the back wall;
// it leads to the raised platform in the middle, where the white marble table and its four thrones stand under the
// round opening in the ceiling and the gold ring. Everywhere else is a shallow pool you can wade into.
// Come in, hang out, sit at the table: click the circle and the games rise out of it (Checkers, Othello, Chess; each a
// whole game of its own in games/). Pick one and its board forms on the table; Start locks your view onto the board
// (the room steps away while you play), Leave game brings it back. Once nobody's been sitting for a moment, the games
// reset and the board goes away. The gold pole with the black and gold orb, on the path by the middle arch, flashes you
// back to the gallery (swap.js); the light panel on the back side's corner changes the color of the ring, every orb,
// the railing jewels and the pool's lights, for everyone. Shift runs, Space jumps (phones: the jump
// button); everyone sees everyone's jumps, and splashes in the water.
// Games that are their own scene (Solitaire now, Poker next): pick one from the circle and you sparkle away into it,
// leaving the table free; every game going on floats over the table as a small gold orb, click one to watch it
// (sessions.js). Leaving, you sparkle back, standing beside the table.
// Its own place in the database: olympus/presence, olympus/game (the neon); the games keep theirs in tables/.
// =====================================================================
import * as THREE from 'three';
import { ref, set, get, update, remove, push, onValue, onDisconnect,
         query, orderByChild, startAt, endAt, onChildAdded } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, myId, S, hooks, EYE, rnd, renderer, scene, camera, canvas, BASE_FOV,
         box, std, easeInOut, envMap, goldMat, RAINBOW, RAINBOW_CSS, colorIndex, makeLabel, PHONE } from '../../shared/core.js';
import { sfx, setupMute } from '../../shared/sounds.js';
import { inRoom } from '../../shared/world.js';
import { build as buildTable } from './marbletable.js';
import { throne } from './throne.js';
import { buildTemple } from './temple.js';
import { makeSummon } from './summon.js';
import { startCheckers } from '../../games/checkers/checkers.js';
import { startOthello } from '../../games/othello/othello.js';
import { startChess } from '../../games/chess/chess.js';
import { startSolitaire } from '../../games/solitaire/solitaire.js';
import { makeSessions } from './sessions.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setupHud } from '../../shared/hud.js';
import { lightPanel } from '../../ui/lightpanel.js';
import { toggleSwitch } from '../../ui/toggleswitch.js';
import { makePortalFrame } from '../../ui/portalframe.js';
import { wallText } from '../../ui/walltext.js';
import { swapTo, takeSwap } from '../../swap.js';
import { homeSpot } from '../gallery/wall.js';
setupHud();   // (the corner buttons open and close the chat, the menu and who's here; the title fades: see hud.js)
const DB = 'olympus';   // (its place in the database)
document.querySelector('#ui h1').textContent = 'Olympus Garden';
document.title = 'Olympus Garden';

// ---------- The temple (temple.js): the hall, the pool and the sky ----------
const T = buildTemple();
scene.add(T.group);
const R2 = T.INNER;                               // the walls' inner faces
const marbleLoaded = T.ready.then(() => snapRoom());   // (the reflections, once the floor's pictures are in)
// The marble's reflections: a snapshot of this very hall and its sky, so the polish shows the real place. Retaken when
// the pictures land and when the ring changes color (never in the middle of drawing a frame).
let snapTimer = 0;
function snapRoom() {
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    if (roomIsOff) { snapRoom(); return; }   // (the room's switched off for a game: wait until it's back)
    T.snap([marker, ...Object.values(avatars).map(a => a.g)]);   // (not people: they'd freeze in it)
  }, 100);
}
// ---------- The game table, in the middle of the room under the ring (made in the Workshop: pieces/marbletable.js) ----------
// White marble, its jewels, and the summoning circle set into its top, where games will be summoned.
const gameTable = buildTable();
scene.add(gameTable);
// Summoning: click the circle and the games rise out of it side by side, Checkers and Othello, each with its name;
// click one and its board assembles out of glowing motes onto the table (pieces/summon.js). Esc sends it all back.
const summon = makeSummon({ top: 0.85, renderer,
  onChoose: g => set(ref(db, 'tables/board'), g).catch(() => {}),   // (everyone's board comes out: which game's)
  onBoard: on => game.show(on),
  onLaunch: g => launchGame(g) });   // (a game of its own: you sparkle away to it)
scene.add(summon.group);
// ---------- Games of their own (sessions.js): sparkle away into one, sparkle back; orbs over the table to watch ----------
const sessions = makeSessions({ scene, db, myId, stands: T.stands, glowStand: T.glowStand, poolSpot: T.poolSpot });
let inGame = null;   // { sid, play, watching } while you're in a game's own scene
const GAMES = { solitaire: startSolitaire };
function launchGame(g) {
  if (inGame || !S.myName || !GAMES[g]) return;
  const sid = sessions.create(g, S.myName);
  enterGame(sid, g, false);
}
function watchSession(sid) {
  const v = sessions.get(sid);
  if (inGame || !v || !GAMES[v.game]) return;
  if (v.owner === myId) return;
  enterGame(sid, v.game, true);
  showBanner(`👁 Watching ${v.name}'s ${v.game[0].toUpperCase() + v.game.slice(1)}`, 2);
}
function enterGame(sid, g, watching) {
  sessions.burst(me.x, chair != null ? 0.3 : 0, me.z);
  try { sfx.ping(); } catch (e) {}
  sessions.flash(() => {
    if (chair != null) chair = null;   // (your throne is free for someone else while you're away)
    anim = null; seat.sitting = seat.settling = false; me.tx = me.tz = null; marker.visible = false;
    let play;
    try { play = GAMES[g]({ renderer, canvas, sid, watching, banner: showBanner, onLeave: () => exitGame() }); }
    catch (e) {   // (the game couldn't start: say so, tidy up its session, stay in the room)
      console.error('Game failed to start', e);
      if (!watching) sessions.end(sid);
      showBanner('⚠ The game couldn\'t start', 2.5);
      sendSpot(true);
      return;
    }
    inGame = { sid, play, watching };
    sendSpot(true);
  });
}
function exitGame() {
  if (!inGame) return;
  sessions.flash(() => {
    const { sid, play, watching } = inGame;
    play.stop();
    if (!watching) sessions.end(sid);
    inGame = null;
    // back in the room, standing on the platform beside the table, facing it
    const a = Math.random() * Math.PI * 2;
    [me.x, me.z] = clampSpot(Math.sin(a) * 2.1, Math.cos(a) * 2.1);
    yaw = Math.atan2(me.x, me.z); pitch = -0.2; seat.y = EYE;
    camera.position.set(me.x, EYE, me.z); camera.rotation.set(pitch, yaw, 0);
    sendSpot(true);
    sessions.burst(me.x, 0, me.z);
  });
}
// The games on the board (checkers/checkers.js, checkers/othello.js): their pieces stand on the summoned board; Start
// locks your view onto it. `game` is whichever game's board is out.
const gameHooks = {
  onView: (side, watching) => gameView(side, watching),
  seated: () => chair != null,
  onStart: () => {} };
const checkersGame = startCheckers({ center: { x: 0, z: 0 }, top: summon.topOf('checkers'), cell: summon.cellOf('checkers'), parent: summon.group, ...gameHooks });
const othelloGame = startOthello({ center: { x: 0, z: 0 }, top: summon.topOf('othello'), cell: summon.cellOf('othello'), parent: summon.group, board: summon.board, ...gameHooks });
const chessGame = startChess({ center: { x: 0, z: 0 }, top: summon.topOf('chess'), cell: summon.cellOf('chess'), parent: summon.group, ...gameHooks });
const BOARD_GAMES = { checkers: checkersGame, othello: othelloGame, chess: chessGame };
const curGame = () => BOARD_GAMES[summon.game] || checkersGame;
const game = {
  show(on) { const c = curGame(); for (const g of Object.values(BOARD_GAMES)) if (g !== c || !on) g.show(false); if (on) c.show(true); },
  refresh() { for (const g of Object.values(BOARD_GAMES)) g.refresh(); },
  deselect: () => curGame().deselect(),
  busy: () => curGame().busy(),
  shown: () => curGame().shown(),
  tap: p => curGame().tap(p),
  canTap: p => curGame().canTap(p),
  leave: () => curGame().leave(),
  update: t => { for (const g of Object.values(BOARD_GAMES)) g.update(t); }
};
function listenBoard() {   // (the board is shared: out for everyone, or away for everyone; 1 was checkers)
  onValue(ref(db, 'tables/board'), s => {
    const v = s.val(), g = v === 1 ? 'checkers' : v;
    if (BOARD_GAMES[g]) { if (summon.state === 'idle' || summon.state === 'menu') summon.buildNow(g); }
    else if (summon.state === 'board' && !game.busy()) summon.dismiss();
  });
}
// and a white marble throne at each side, facing in (made in the Workshop: pieces/throne.js), pulled back so its base
// clears the table's legs with a little room. Click one (or Z beside it) to sit in it; Z again to get up.
const THRONE_AT = 1.08;                       // each throne's middle, out from the table's middle
const THRONES = [];                           // where each one stands: { x, z, a }
for (let k = 0; k < 4; k++) {
  const a = k * Math.PI / 2, t = throne();
  t.position.set(Math.sin(a) * THRONE_AT, 0, Math.cos(a) * THRONE_AT);
  t.rotation.y = a + Math.PI;   // (its front toward the table)
  t.traverse(o => { o.userData.throne = k; });
  scene.add(t);
  THRONES.push({ x: t.position.x, z: t.position.z, a, mesh: t });
}

// ---------- Clearing the table ----------
// Nobody sitting for a couple of seconds after someone was: both games reset and the board goes away (for everyone).
// Arriving to an empty room, whatever was left is cleared before anything shows. While you play (the game view), the
// room's own things are switched off, not drawn at all.
let roomOff = [], roomIsOff = false;
function setRoom(on) {
  if (!on === roomIsOff) return;
  roomIsOff = !on;
  scene.background.setHex(on ? T.SKY : 0x0a0908);   // (the game's board on the dark, as before)
  if (!on) {
    const keep = new Set([gameTable, summon.group, marker, ...THRONES.map(t => t.mesh)]);
    roomOff = scene.children.filter(o => o.visible && !keep.has(o) && !o.isLight && !o.userData.avatar);
    for (const o of roomOff) o.visible = false;
  } else { for (const o of roomOff) o.visible = true; roomOff = []; }
}
function clearTable() {
  Promise.all(Object.values(BOARD_GAMES).map(g => g.reset()))
    .then(() => set(ref(db, 'tables/board'), 0)).catch(() => {});
}
get(ref(db, DB + '/presence')).then(ps => {
  if (Object.keys(ps.val() || {}).length) return;
  return Promise.all([set(ref(db, 'tables/board'), 0), ...Object.values(BOARD_GAMES).map(g => g.reset())]);
}).catch(() => {}).then(() => listenBoard());
setTimeout(() => {   // (the games' boards and pieces, ready before they're needed)
  const was = [];
  summon.group.traverse(o => { was.push([o, o.visible]); o.visible = true; });
  try { renderer.compile(scene, camera); } catch (e) {}
  for (const [o, v] of was) o.visible = v;
}, 600);

// ---------- Neon: the ring, floating over the table under the round opening in the ceiling ----------
// (rich bold jewel colors, deep and saturated, for the ring and every orb together; teal first. Never turquoise.)
const NEON_COLORS = [['Teal', 0x12b5ad], ['Amethyst', 0x7a2bd6], ['Ruby', 0xd0123a], ['Sapphire', 0x1f4fe0],
                     ['Emerald', 0x12a64a], ['Gold', 0xe8a317], ['Rose', 0xe0367f], ['Warm white', 0xffe8c4], ['Off', 0x0c5f5a]];
const NEON_OFF = NEON_COLORS.length - 1;   // (Off, Nate Dec 17: every color switch has one: everything drops to a gentle dim teal, a safety glow, never pitch black)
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
const RING_R = 2.0, RING_Y = 4.4;            // 4 m across: big enough to hang over a table for four with its chairs
const ring = new THREE.Group();   // (Nate, Dec 17: taken out of the room; kept here unused in case it comes back)
const LID_W = 0.075;                                   // how far the lid reaches past the tube on each side
const lidMat = std(0xf1ede6, 0.25, { side: THREE.DoubleSide });   // (white, to go with the marble)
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
let neonIndex = -1;
function setNeon(i) {
  i = Number.isInteger(i) && i >= 0 && i < NEON_COLORS.length ? i : 0;
  if (i === neonIndex) return;
  neonIndex = i;
  const col = new THREE.Color(NEON_COLORS[i][1]);
  const hot = i === NEON_OFF ? col.clone() : col.clone().lerp(new THREE.Color(0xffffff), 0.3);    // the core is a little white-hot, but clearly the color
  for (const n of neonMats) n.mat.color.copy(n.core ? hot : col);
  T.setOrbColor(col);                  // every orb, railing jewel and pool light
  panel.userData.setColor(col);
  snapRoom();   // the marble's reflections change color too
}

// The light panel on the back wall, one pier out to the left of the middle arch (ui/lightpanel.js): click it to step
// the room's color for everyone. The way home is a small gold portal one pier out the other way, "Gallery" in gold
// under it (below). The light switch (lights up or down) is just above the light panel (below).
const panel = lightPanel(NEON_COLORS[0][1]);
panel.position.set(T.LIGHT_PANEL.x, T.LIGHT_PANEL.y, T.LIGHT_PANEL.z);
panel.rotation.y = T.LIGHT_PANEL.ry;   // facing into the room
for (const m of panel.userData.solid) m.userData.lightSwitch = true;
scene.add(panel);

// The way home: a small gold portal one pier out to the right of the middle arch (as you look out through it), "Gallery" in gold under it
const HOME_S = 1.1;   // (about 51 by 81 cm)
const home = makePortalFrame({ swirl: 'gold', lamp: false });
home.group.scale.setScalar(HOME_S);
home.group.position.set(T.HOME_PORTAL.x, T.HOME_PORTAL.y, T.HOME_PORTAL.z - 0.045 * HOME_S);
home.group.rotation.y = T.HOME_PORTAL.ry;
home.group.traverse(o => { o.userData.poolSwap = true; });
scene.add(home.group);
const homeWords = wallText('Gallery', { height: 0.18, maxWidth: 0.8 });
homeWords.position.set(T.HOME_PORTAL.x, T.HOME_PORTAL.y - 0.56, T.HOME_PORTAL.z - 0.004);   // (under the frame)
homeWords.rotation.y = T.HOME_PORTAL.ry;
homeWords.traverse(o => { if (!o.userData.glow) o.userData.poolSwap = true; });
scene.add(homeWords);
let homeHover = false, homeGlow = 0;

const swapFlash = document.createElement('div');
swapFlash.style.cssText = 'position:fixed; inset:0; background:linear-gradient(#020308 0%, #060a16 65%, #0d1526 100%); opacity:0; pointer-events:none; transition:opacity 0.35s; z-index:40;';
document.body.appendChild(swapFlash);
function swapBack() {
  if (leaving || chair != null || anim) return;
  leaving = true;
  me.tx = me.tz = null; marker.visible = false;
  try { sfx.ping(); } catch (e) {}
  const t0 = performance.now();
  (function glowUp() { const e = Math.min((performance.now() - t0) / 450, 1); home.flare(e * e); if (e < 1) requestAnimationFrame(glowUp); })();
  setTimeout(() => { swapFlash.style.opacity = '1'; }, 300);
  const spot = homeSpot('olympus');   // (back in the gallery just in front of Olympus' portal, facing into the room)
  setTimeout(() => {   // (off this room's list first, so you don't show in both rooms at once)
    let gone = false;
    const go = () => { if (!gone) { gone = true; swapTo('gallery', spot); } };
    remove(ref(db, DB + '/presence/' + myId)).catch(() => {}).then(go);
    setTimeout(go, 1000);
  }, 700);
}

// The light switch (ui/toggleswitch.js), just above the light panel: a gold lever, up with the lights up, down with
// them down. Click it: the sun and daylight fade out for everyone (the orbs, jewels, pool lights, rim lights and the
// glows stay on); click again and they come back. In the database at olympus/game/dark. (The orb panel is only ever
// for color, Nate Dec 17.)
const darkPanel = toggleSwitch(true);
darkPanel.position.set(T.DARK_PANEL.x, T.DARK_PANEL.y, T.DARK_PANEL.z);
darkPanel.rotation.y = T.DARK_PANEL.ry;
for (const m of darkPanel.userData.solid) m.userData.darkSwitch = true;
scene.add(darkPanel);
let darkOn = false, darkK = 0, darkSnapped = true;
function setDark(v) {
  v = v === true;
  if (v === darkOn) return;
  darkOn = v; darkSnapped = false;
  darkPanel.userData.setUp(!v);
}
function toggleDark() {
  if (!S.myName) return;
  const v = !darkOn;
  set(ref(db, DB + '/game/dark'), v).catch(e => console.warn('Dark switch', e));
  setDark(v);
  showBanner(v ? '🌙 Lights down' : '☀️ Lights up', 1.5);
  sfx.ping();
}
function darkFrame(dt) {   // (the light fades over about a second and a half; the marble's reflections are retaken after)
  darkPanel.userData.update(dt);
  const target = roomIsOff ? 0 : (darkOn ? 1 : 0);   // (a game's board always gets the daylight)
  if (Math.abs(target - darkK) < 0.001) {
    if (!darkSnapped && !roomIsOff) { darkSnapped = true; snapRoom(); }
    return;
  }
  darkK += Math.sign(target - darkK) * Math.min(Math.abs(target - darkK), dt / 1.5);
  T.setDark(darkK * darkK * (3 - 2 * darkK));
  if (Math.abs(target - darkK) < 0.001) darkK = target;
}
onValue(ref(db, DB + '/game/dark'), s => setDark(s.val()));

let leaving = false;
setNeon(0);
onValue(ref(db, DB + '/game/neon'), s => setNeon(s.val()));
const neonLoaded = get(ref(db, DB + '/game/neon'));
function nextNeon() {
  if (!S.myName) return;
  const i = (Math.max(0, neonIndex) + 1) % NEON_COLORS.length;
  set(ref(db, DB + '/game/neon'), i).catch(e => console.warn('Light switch', e));
  setNeon(i);
  showBanner(`💡 ${NEON_COLORS[i][0]}`, 1.5);
  sfx.ping();
}

// ---------- Other people: a standing snowman with a name tag, gliding to wherever they walk ----------
const WALK = 2.2;     // walking speed, meters a second
const RUN = 2.1;      // running: this many times faster
const JUMP_V = 4.6, GRAV = 13;   // a jump: how fast you leave the floor, and how hard you come back down (about 0.8 m up)
// Running and jumping, shared through olympus/game/moves/<id>: { r: running?, j: how many jumps } (each new jump number
// makes your snowman hop on everyone's screen)
const moves = {};
onValue(ref(db, DB + '/game/moves'), s => {
  Object.keys(moves).forEach(k => delete moves[k]);
  Object.assign(moves, s.val() || {});
  for (const [id, a] of Object.entries(avatars)) {
    const m = moves[id] || {};
    a.run = !!m.r;
    if (Number.isFinite(m.j) && a.lastJ != null && m.j > a.lastJ && a.jh <= 0.001) a.jv = JUMP_V;
    if (Number.isFinite(m.j)) a.lastJ = m.j;
  }
});
const myMove = { r: 0, j: 0 };
function sendMove() {
  if (!S.myName) return;
  set(ref(db, DB + '/game/moves/' + myId), { r: myMove.r, j: myMove.j }).catch(() => {});
}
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
function spotOf(p) {   // where someone is standing (kept inside the room, or out on a balcony)
  const [x, z] = T.walkClamp(Number.isFinite(p.x) ? p.x : 0, Number.isFinite(p.z) ? p.z : R2 - 1.3);
  return { x, z };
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
    if (fresh) { avatars[id] = makeAvatar(p.name, colorIndex(p)); const m = moves[id] || {}; Object.assign(avatars[id], { run: !!m.r, lastJ: Number.isFinite(m.j) ? m.j : 0, jv: 0, jh: 0, base: 0 }); }
    const a = avatars[id], to = spotOf(p);
    a.tx = to.x; a.tz = to.z;
    const away = !!p.s;   // (away in a game: they vanish in sparkles, and come back the same way)
    if (!fresh && away !== !!a.inGame) sessions.burst(a.g.position.x, a.g.position.y, a.g.position.z);
    a.inGame = away;
    a.seated = Number.isInteger(p.ch) && !!THRONES[p.ch];   // (sitting in a throne: up on its cushion)
    if (Number.isInteger(p.ch) && THRONES[p.ch]) { const t = THRONES[p.ch]; a.tx = t.x - Math.sin(t.a) * 0.04; a.tz = t.z - Math.cos(t.a) * 0.04; }
    if (fresh) { a.base = a.seated ? 0.4 : -T.depthAt(a.tx, a.tz); a.g.position.set(a.tx, a.base, a.tz); }   // someone new just appears where they are
  }
}
function moveAvatars(dt) {   // everyone else glides toward where they're walking
  for (const a of Object.values(avatars)) {
    const p = a.g.position, dx = a.tx - p.x, dz = a.tz - p.z, d = Math.hypot(dx, dz);
    const ty = a.seated ? 0.4 : -T.depthAt(p.x, p.z);   // (up into a throne, or down into the water)
    a.base += (ty - a.base) * Math.min(1, dt * 6);
    if (a.jv || a.jh > 0) {   // (a hop, and a splash if they land in the water)
      a.jv -= GRAV * dt; a.jh += a.jv * dt;
      if (a.jh <= 0) { a.jh = 0; a.jv = 0; T.land(p.x, p.z); }
    }
    p.y = a.base + a.jh;
    if (d < 0.001) continue;
    const step = Math.min(d, WALK * (a.run ? RUN : 1) * dt);
    p.x += dx / d * step; p.z += dz / d * step;
  }
}

// ---------- Who's online: everyone, in every room, each with an icon for where they are (world.js) ----------
const connEl = document.getElementById('conn');
const whoBtn = document.getElementById('whoBtn');
inRoom(DB);

function refreshAll() {
  refreshAvatars();
  if (typeof game !== 'undefined') game.refresh();   // (the board's panel: who's here to play)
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
  const meRef = ref(db, DB + '/presence/' + myId);
  onValue(ref(db, '.info/connected'), s => {
    if (s.val() === true) {
      onDisconnect(meRef).remove();
      onDisconnect(ref(db, DB + '/game/moves/' + myId)).remove();
      get(ref(db, DB + '/presence')).then(ps => {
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
  onValue(ref(db, DB + '/presence'), s => {
    const next = s.val() || {};
    if (!firstPresence) logJoinsLeaves(S.presence, next);   // the first list is just who's already here
    firstPresence = false;
    S.presence = next;
    refreshAll();
  });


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
const HINT_WALK = PHONE ? 'Drag to look · tap the floor to walk (far: you run) · ⤒ to jump · tap a throne to sit · sitting, tap the gold circle for a game'
                        : 'Right-drag to look · W A S D to walk · Shift to run · Space to jump · click a throne (or Z) to sit · sitting, click the gold circle for a game';
hint.textContent = HINT_WALK;
const LIMIT = R2 - 0.45;                      // how close to the walls you can walk
const TABLE_KEEP = THRONE_AT + 0.31 + 0.25;   // how close to the table's middle you can walk (out past the thrones, plus your body)
const me = { x: 0.35 + (Math.random() - 0.5) * 1.1, z: R2 - 1.5, tx: null, tz: null };   // you start on the path by the middle arch (spread a little, so nobody stacks up)
let yaw = 0, pitch = -0.05;                   // facing the table
{ const back = takeSwap(DB);
  if (back && Number.isFinite(back.x) && Number.isFinite(back.z)) {
    [me.x, me.z] = clampSpot(back.x, back.z);
    if (Number.isFinite(back.yaw)) yaw = back.yaw;
    if (Number.isFinite(back.pitch)) pitch = Math.max(-1.2, Math.min(1.2, back.pitch));
  } }
let anim = null;                              // a camera move in progress (walking up to the board and back)
const boardSaved = { x: 0, z: 0, yaw: 0, pitch: 0 };
const boardSpot = { x: 0, z: 0 };            // where your snowman stands while you're at the board
function clampSpot(x, z) {   // (inside the walls, and not in the table, or in the den with its curtain down)
  [x, z] = T.walkClamp(x, z);   // (inside the hall, through the middle arches, out on the balconies)
  if (Math.abs(x) < TABLE_KEEP && Math.abs(z) < TABLE_KEEP) {   // (pushed out the nearest side)
    if (TABLE_KEEP - Math.abs(x) < TABLE_KEEP - Math.abs(z)) x = Math.sign(x || 1) * TABLE_KEEP; else z = Math.sign(z || 1) * TABLE_KEEP;
  }
  for (const b of T.blockers) {   // (round the columns and the orb stands, not through them)
    const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz);
    if (d >= b.r) continue;
    if (d < 0.0001) x = b.x + b.r; else { x = b.x + dx / d * b.r; z = b.z + dz / d * b.r; }
  }
  return [x, z];
}
function mySpot() {   // what everyone else sees: where you're standing (or walking to), and whether you're at the board
  const s = typeof inGame !== 'undefined' && inGame ? inGame.sid : null;   // (away in a game: everyone sees you vanish)
  if (S.atSketch) return { x: +boardSpot.x.toFixed(2), z: +boardSpot.z.toFixed(2), b: true, ch: null, s };
  if (chair != null) return { x: +THRONES[chair].x.toFixed(2), z: +THRONES[chair].z.toFixed(2), b: null, ch: chair, s };
  const x = me.tx != null ? me.tx : me.x, z = me.tz != null ? me.tz : me.z;
  return { x: +x.toFixed(2), z: +z.toFixed(2), b: null, ch: null, s };
}
let sentAt = 0, sendTimer = 0;
function sendSpot(now) {   // tell everyone where you're going (a few times a second at most)
  if (!S.myName) return;
  clearTimeout(sendTimer); sendTimer = 0;
  if (!now && performance.now() - sentAt < 250) { sendTimer = setTimeout(() => sendSpot(true), 250); return; }
  sentAt = performance.now();
  update(ref(db, DB + '/presence/' + myId), mySpot()).catch(() => {});
}
function walkTo(x, z) {
  if (seat.sitting || chair != null) return;   // (sitting: stand up first, with Z)
  [me.tx, me.tz] = clampSpot(x, z);
  setRun(Math.hypot(me.tx - me.x, me.tz - me.z) > 5);   // (a long way: you run there)
  marker.position.set(me.tx, T.depthAt(me.tx, me.tz) > 0 ? T.waterY + 0.006 : 0.012, me.tz);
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
  if (chair != null) { leaveThrone(); return; }   // (in a throne: Z gets you up)
  if (!seat.sitting) {   // (standing right beside a free throne: Z sits you in it)
    const near = THRONES.findIndex(t => Math.hypot(t.x - me.x, t.z - me.z) < 0.95);
    if (near >= 0 && !throneTaken(near)) { sitThrone(near); return; }
  }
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

// ---------- Sitting in a throne: the view glides down into the seat, facing the table ----------
const CHAIR_EYE = 1.32;                       // your eye height sitting in a throne (raised Dec 13: higher over the boards)
let chair = null;                             // which throne you're in (or null)
function throneTaken(k) { return Object.entries(S.presence).some(([id, p]) => id !== myId && p.ch === k); }
function sitThrone(k) {
  if (anim || chair != null || S.atSketch) return;
  if (throneTaken(k)) { showBanner('Someone is sitting there'); return; }
  const t = THRONES[k];
  seat.sitting = seat.settling = false;
  me.tx = me.tz = null; marker.visible = false;
  chair = k;
  const x = t.x - Math.sin(t.a) * 0.06, z = t.z - Math.cos(t.a) * 0.06;   // (a touch forward on the cushion)
  me.x = x; me.z = z;
  yaw = Math.atan2(t.x, t.z); pitch = -0.3;   // (facing the table, looking down at it a little)
  moveCamera(new THREE.Vector3(x, CHAIR_EYE, z), viewQuat(yaw, pitch), () => { seat.y = CHAIR_EYE; });
  sendSpot(true);
  game.refresh();
}
function leaveThrone() {
  if (anim || chair == null) return;
  const t = THRONES[chair];
  chair = null;
  [me.x, me.z] = clampSpot(t.x + Math.sin(t.a) * 0.6, t.z + Math.cos(t.a) * 0.6);   // (up, and a step back out behind it)
  pitch = -0.05;
  moveCamera(new THREE.Vector3(me.x, EYE, me.z), viewQuat(yaw, pitch), () => { seat.y = EYE; });
  sendSpot(true);
  game.refresh();
}

// A soft gold ring on the floor showing where you'll walk
const marker = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.22, 40),
  new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
marker.rotation.x = -Math.PI / 2;
marker.visible = false;
scene.add(marker);
let markerFade = 0;

// ---------- Running and jumping ----------
let running = false;
function setRun(on) {
  on = !!on;
  if (on === running) return;
  running = on; myMove.r = on ? 1 : 0;
  sendMove();
}
const hop = { h: 0, v: 0, dip: 0, dipV: 0 };   // how high you are, how fast you're going up; and the little bounce on landing
function jump() {
  if (!S.myName || chair != null || seat.sitting || seat.settling || anim || S.atSketch || S.galleryOpen || gameCam || hop.h > 0 || hop.v > 0) return;
  hop.v = JUMP_V;
  myMove.j++; sendMove();
}
function hopFrame(dt) {
  if (hop.v || hop.h > 0) {
    hop.v -= GRAV * dt; hop.h += hop.v * dt;
    if (hop.h <= 0) { hop.dipV = Math.min(0, hop.v) * 0.28; hop.h = 0; hop.v = 0; T.land(me.x, me.z); }
  }
  hop.dipV += (-hop.dip * 160 - hop.dipV * 16) * dt;   // (knees bend as you land, and spring back)
  hop.dip += hop.dipV * dt;
}
// Phones: a round gold jump button above the menu button
if (PHONE) {
  const jb = document.createElement('button');
  jb.className = 'corner'; jb.id = 'jumpBtn'; jb.textContent = '⤒';
  jb.style.cssText = 'right:8px; bottom:56px; font-size:20px;';
  const st = document.createElement('style');
  st.textContent = 'body.menuOpen #jumpBtn { display: none; }';
  document.head.appendChild(st);
  jb.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); jump(); });
  document.body.appendChild(jb);
}

// ---------- Keys ----------
const keys = new Set();
function typing() { const a = document.activeElement; return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')); }
window.addEventListener('keydown', e => {
  if (typing() || !S.myName || inGame) return;
  if (e.key === 'Escape') {
    if (typing()) return;
    else if (game.deselect()) return;                                                  // (a picked piece, or the board's panel)
    else if (gameCam) return;                                                          // (in the game: Leave game, top left)
    else if (summon.state === 'board') { if (!game.busy()) set(ref(db, 'tables/board'), 0).catch(() => {}); }   // (the board away, for everyone)
    else summon.back();
    return;
  }
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.repeat && !S.atSketch && !S.galleryOpen && !anim) { toggleSit(); return; }
  if (k === 'r' && !S.atSketch && !S.galleryOpen && !anim) { setFov(BASE_FOV); pitch = -0.05; return; }   // R: look straight ahead again, zoomed back out
  if (k === ' ') { e.preventDefault(); if (!e.repeat) jump(); return; }   // Space: jump (and never presses a button or scrolls)
  if (k === 'shift') { keys.add('shift'); return; }                        // Shift: run
  if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    keys.add(k);
    if (k.startsWith('arrow')) e.preventDefault();   // don't scroll the page
  }
});
window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'shift') keys.delete('shift'); });
window.addEventListener('blur', () => keys.clear());
function keyWalk(dt) {   // W/S or up/down walk, A/D step sideways, left/right turn
  if (seat.sitting || seat.settling || chair != null) { if (keys.has('arrowleft')) yaw += 1.8 * dt; if (keys.has('arrowright')) yaw -= 1.8 * dt; return; }   // (sitting: turn only)
  if (!keys.size || S.atSketch || anim || S.galleryOpen || typing()) return;
  if (keys.has('arrowleft')) yaw += 1.8 * dt;
  if (keys.has('arrowright')) yaw -= 1.8 * dt;
  const f = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const sdir = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
  if (!f && !sdir) return;
  setRun(keys.has('shift'));
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);   // the way you're facing, flat on the floor
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);    // to your right
  let mx = fx * f + rx * sdir, mz = fz * f + rz * sdir;
  const len = Math.hypot(mx, mz);
  mx /= len; mz /= len;
  me.tx = me.tz = null; marker.visible = false;
  const sp = WALK * (keys.has('shift') ? RUN : 1);
  [me.x, me.z] = clampSpot(me.x + mx * sp * dt, me.z + mz * sp * dt);
  sendSpot(false);
}

// Scroll to zoom
canvas.addEventListener('wheel', e => {
  if (S.atSketch || inGame) return;
  e.preventDefault();
  if (gameCam && gameCam.view === 'free') { if (!gameCam.lock) gameCam.od = Math.max(0.45, Math.min(4, gameCam.od * Math.exp(e.deltaY * 0.001))); return; }
  if (gameCam) { gameCam.zoom = Math.max(0.6, Math.min(2.2, gameCam.zoom * Math.exp(e.deltaY * 0.001))); return; }   // (the angled and top views: nearer or further back)
  setFov(camera.fov + e.deltaY * 0.03);
}, { passive: false });

let porting = false;

// ---------- Changing thrones: sitting at the table, click an open throne and you glide round the table into it ----------
function switchThrone(k) {
  if (anim || porting || chair == null || k === chair || gameCam) return;
  if (throneTaken(k)) { showBanner('Someone is sitting there'); return; }
  const from = THRONES[chair].a, t = THRONES[k];
  let d = t.a - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  chair = k;
  me.x = t.x - Math.sin(t.a) * 0.06; me.z = t.z - Math.cos(t.a) * 0.06;
  yaw = Math.atan2(t.x, t.z); pitch = -0.3;
  anim = { fromPos: camera.position.clone(), fromQuat: camera.quaternion.clone(), toPos: new THREE.Vector3(me.x, CHAIR_EYE, me.z),
    toQuat: viewQuat(yaw, pitch), t: 0, dur: 0.7 + Math.abs(d) * 0.35, done: () => { seat.y = CHAIR_EYE; },
    around: { a0: from, d, r: THRONE_AT - 0.06 } };   // (round the table, swinging out behind the thrones on the way)
  sendSpot(true); game.refresh();
}

// ---------- Mouse / touch ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let down = null;
let lastX = 0, lastY = 0;
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
function underSummon(o) { for (; o; o = o.parent) if (o === summon.group) return true; return false; }
function pickUnder(e) {   // the first real thing under the pointer (not the neon glow, the marker or other people)
  pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(scene.children, true).find(h => shown(h.object) && !h.object.userData.avatar
    && h.object !== marker && !(h.object.material && h.object.material.blending === THREE.AdditiveBlending));
  if (!hit) return null;
  const u = hit.object.userData;
  // anything on the summoned board (the board, its pieces, their glows): the board, at the point straight under the
  // pointer on the squares' level (so a click on a tall piece or a king's orb counts for the square it stands on)
  if (u.chessPiece) return { board: u.chessPiece.getWorldPosition(new THREE.Vector3()) };   // (a chess piece: its own square, however tall it is)
  if (u.boardPick || (game.shown() && underSummon(hit.object))) {
    const y = TABLE_TOP + summon.TOP, p = new THREE.Vector3();
    return { board: raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) || hit.point };
  }
  if (u.summonPick) return { summon: u.summonPick };   // (the game picked)
  if (u.circle) return { circle: true };
  if (u.throne != null) return { throne: u.throne };
  if (u.sketch) return { sketch: true };
  if (u.session) return { session: u.session };
  if (u.lightSwitch) return { lightSwitch: true };
  if (u.darkSwitch) return { darkSwitch: true };
  if (u.poolSwap) return { poolSwap: true };
  if (u.portalFrame) return { portalFrame: u.portalFrame, portalName: u.portalName };
  if (u.gallery) return { gallery: true };   // the gallery opens its own viewer
  if (u.floor) return { floor: hit.point };
  return null;
}
// Two-finger pinch zooms (phones)
const touchPts = new Map();
let pinchDist = 0;
function pinchSpread() { const [a, b] = [...touchPts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }
canvas.addEventListener('pointerdown', e => {
  if (inGame) return;           // (in a game of its own: the game has the mouse)
  if (e.button === 1) return;   // (right-drag turns the view; a right-click alone closes what's open: hud.js)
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
  if (down && down.look && gameCam) {   // in the game, free view: drag turns you round the board (unless it's locked)
    if (gameCam.view === 'free' && !gameCam.lock) {
      gameCam.oy -= (e.clientX - lastX) * 0.006;
      gameCam.op = Math.max(0.12, Math.min(1.5, gameCam.op + (e.clientY - lastY) * 0.005));
    }
  } else if (down && down.look && !S.atSketch && !anim) {   // right-drag to look around: the view follows the mouse (drag right to turn right, up to look up)
    const k = 0.004 * (camera.fov / BASE_FOV);   // slower when zoomed in
    yaw -= (e.clientX - lastX) * k;
    pitch = Math.max(-1.2, Math.min(1.2, pitch - (e.clientY - lastY) * k));
  }
  lastX = e.clientX; lastY = e.clientY;
  if (!down && e.target === canvas && !PHONE) {   // show where a click would take you
    const p = S.atSketch || anim ? null : pickUnder(e);
    homeHover = !!(p && p.poolSwap);
    summon.hover(p && p.summon || null);   // (the game pointed at comes forward and lights up)
    canvas.style.cursor = p && (p.session || p.summon || p.circle || (p.board && game.canTap(p.board)) || p.throne != null || p.lightSwitch || p.darkSwitch || p.poolSwap) ? 'pointer' : 'default';   // (the floor's only clickable on phones)
  }
});
window.addEventListener('pointerup', e => {
  if (inGame) { down = null; endTouch(e); return; }
  const wasTap = down && down.act && e.target === canvas && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
  down = null;
  endTouch(e);
  if (!wasTap || !S.myName || S.atSketch || anim || S.galleryOpen) return;
  const p = pickUnder(e);
  if (!p) return;
  if (p.board) game.tap(p.board);
  else if (gameCam) return;   // (in the game, only the board)
  else if (p.session) watchSession(p.session);
  else if (p.summon) summon.choose(p.summon);
  else if (p.circle) summon.circleClicked();
  else if (p.throne != null) { if (chair == null) sitThrone(p.throne); else switchThrone(p.throne); }
  else if (p.lightSwitch) nextNeon();
  else if (p.darkSwitch) toggleDark();
  else if (p.poolSwap) swapBack();
  else if (p.floor && e.pointerType === 'touch') walkTo(p.floor.x, p.floor.z);   // (tap to walk with a finger only; with a mouse it's W A S D)
});

// ---------- Window resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  if (inGame) inGame.play.resize();
});

// ---------- Main loop ----------
// Top left, while you play: a button to leave the game
const leaveBtn = document.createElement('button');
leaveBtn.className = 'corner'; leaveBtn.id = 'leaveBtn'; leaveBtn.textContent = '⤺ Leave game';
leaveBtn.style.cssText = 'left:16px; top:16px; width:auto; padding:0 16px; border-radius:20px; font-size:15px; display:none;';
document.body.appendChild(leaveBtn);
leaveBtn.addEventListener('click', () => {
  leaveBtn.blur();
  if (gameCam) { game.leave(); return; }   // (in the game: out of it, back to your throne)
});
// In the game: four small view buttons down the left, always there: close isometric (angled down from your side), top
// (straight down), look around (right-drag round the board, scroll in and out) and lock (holds the view where it is; from
// the other two it locks wherever you're looking from now)
const viewBtns = {};
[['angled', '◩', 'Close isometric'], ['top', '⬒', 'Top'], ['free', '✥', 'Look around'], ['lock', '🔓', 'Lock the view']].forEach(([v, icon, title], i) => {
  const b = document.createElement('button');
  b.className = 'corner'; b.textContent = icon; b.title = title;
  b.style.cssText = `left:16px; top:${68 + i * 50}px; display:none;`;
  document.body.appendChild(b);
  b.addEventListener('click', () => { b.blur(); setGameView(v); });
  viewBtns[v] = b;
});
function setGameView(v) {
  if (!gameCam) return;
  if (v === 'lock') {
    if (gameCam.view !== 'free') setGameView('free');
    gameCam.lock = !gameCam.lock;
  } else if (v !== gameCam.view) {
    if (v === 'free') {   // (free starts from wherever you're looking from now)
      const off = camera.position.clone().sub(BOARD_MID), d = off.length();
      gameCam.od = d; gameCam.op = Math.max(0.12, Math.min(1.5, Math.asin(off.y / d))); gameCam.oy = Math.atan2(off.x, off.z);
    }
    gameCam.view = v; gameCam.lock = false;
  }
  showViewBtns();
}
function showViewBtns() {   // (the view you're in, and the lock when it's on, lit gold)
  for (const [v, b] of Object.entries(viewBtns)) {
    b.style.display = gameCam ? 'block' : 'none';
    const on = !!gameCam && (v === 'lock' ? gameCam.lock : gameCam.view === v);
    b.style.background = on ? 'rgba(233,201,143,0.92)' : '';
    b.style.color = on ? '#2a1c10' : '';
  }
  viewBtns.lock.textContent = gameCam && gameCam.lock ? '🔒' : '🔓';
}

// ---------- The game view: Start locks you onto the board ----------
// Your view glides over the board from your side and stays there; the thrones, the lamp and everyone else go, the
// curtain's sky stays (the room behind is already off), with a soft dark fade round the screen's edges. Scroll zooms.
const vignette = document.createElement('div');
vignette.style.cssText = 'position:fixed; inset:0; pointer-events:none; opacity:0; transition:opacity 1.2s; z-index:1;' +
  'background:radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 85%, rgba(0,0,0,0.85) 100%);';
document.body.appendChild(vignette);
let gameCam = null;   // { side, view: 'angled' | 'top' | 'free', lock, oy, op, od } while in the game view
const TABLE_TOP = 0.85;
const GAME_FOV = 46;   // (a slightly longer lens in the game: the board big, no edge stretch)
const BOARD_MID = new THREE.Vector3(0, TABLE_TOP + summon.TOP, 0);
// The game: just the board, floating in the den's sky (the table, thrones, lamp and everyone else go: studio's loop)
function gameView(side, watching) {
  if (side) {
    fitBoard();
    anim = null;   // (any camera glide in progress gives way to the game view)
    me.tx = me.tz = null; marker.visible = false; seat.sitting = seat.settling = false;
    gameCam = { side, watching: !!watching, view: 'angled', lock: false, oy: 0, op: 0.9, od: 1.6, zoom: summon.game === 'chess' ? 1.15 : 1 };
    vignette.style.opacity = '1';
    leaveBtn.textContent = watching ? '⤺ Stop watching' : '⤺ Leave game';
    setFov(GAME_FOV);
    showViewBtns();
  } else if (gameCam) {
    setFov(BASE_FOV);
    gameCam = null;
    vignette.style.opacity = '0';
    showViewBtns();
    camera.up.set(0, 1, 0);
    const t = THRONES[chair != null ? chair : 1];
    me.x = t.x - Math.sin(t.a) * 0.06; me.z = t.z - Math.cos(t.a) * 0.06;   // (back in your throne)
    yaw = Math.atan2(t.x, t.z); pitch = -0.3; seat.y = CHAIR_EYE;
    moveCamera(new THREE.Vector3(me.x, seat.y, me.z), viewQuat(yaw, pitch), null);
  }
}
// The glow (bloom), only in the game view: the room is off then, so there's power for it. Anything brighter than
// white (the jewels' hot cores, their glitter and light, the lasers) glows softly out around itself, as in the Workshop.
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType }));
composer.setPixelRatio(renderer.getPixelRatio());
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.75, 0.55, 0.95));
composer.addPass(new OutputPass());
const camGoal = new THREE.PerspectiveCamera();   // (a camera, so lookAt points it the way a camera looks)
// Fitting the board to the screen: the closest the camera can come along a direction with the whole board (its frame
// and the pieces standing on it) still on screen, a little in from the edges
const boardCorners = [];
function fitBoard() {   // (the game's board: its middle and corners, for whichever game is out)
  BOARD_MID.y = TABLE_TOP + summon.TOP;
  const half = summon.CELL * 4 * (summon.game === 'checkers' ? 1.12 : 1.2);
  boardCorners.length = 0;
  for (const y of [0, 0.07]) for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) boardCorners.push(new THREE.Vector3(cx * half, y, cz * half).add(BOARD_MID));
}
fitBoard();
const fitCam = new THREE.PerspectiveCamera(), fitP = new THREE.Vector3();
function fitDistance(dir, up) {
  fitCam.fov = GAME_FOV; fitCam.aspect = camera.aspect; fitCam.near = 0.01; fitCam.far = 100; fitCam.updateProjectionMatrix();
  fitCam.up.copy(up);
  let lo = 0.2, hi = 8;
  for (let i = 0; i < 22; i++) {
    const d = (lo + hi) / 2;
    fitCam.position.copy(BOARD_MID).addScaledVector(dir, d); fitCam.lookAt(BOARD_MID); fitCam.updateMatrixWorld();
    let fits = true;
    for (const c of boardCorners) { fitP.copy(c).project(fitCam); if (fitP.z > 1 || Math.abs(fitP.x) > 0.97 || Math.abs(fitP.y) > 0.94) { fits = false; break; } }   // (close: the board fills the screen)
    if (fits) hi = d; else lo = d;
  }
  return hi;
}
const ANGLED = 0.87;   // (the angled view's height: about 50 degrees up, from your side)
const CHESS_ANGLED = 0.62;   // (chess's tall pieces: a lower view from behind your own pieces, about 35 degrees up, a little further back)
const UP = new THREE.Vector3(0, 1, 0), camDir = new THREE.Vector3(), camUp = new THREE.Vector3();
function steerGameCam(dt) {
  const s = gameCam.side === 2 ? -1 : 1;
  if (gameCam.view === 'top') { camDir.set(s * 0.0001, 1, 0).normalize(); camUp.set(-s, 0, 0); }
  else if (gameCam.view === 'free') { camDir.set(Math.cos(gameCam.op) * Math.sin(gameCam.oy), Math.sin(gameCam.op), Math.cos(gameCam.op) * Math.cos(gameCam.oy)); camUp.copy(UP); }
  else { const ang = summon.game === 'chess' ? CHESS_ANGLED : ANGLED; camDir.set(s * Math.cos(ang), Math.sin(ang), 0); camUp.copy(UP); }
  const d = gameCam.view === 'free' ? gameCam.od : fitDistance(camDir, camUp) * gameCam.zoom;
  camGoal.position.copy(BOARD_MID).addScaledVector(camDir, d);
  camGoal.up.copy(camUp); camGoal.lookAt(BOARD_MID);
  const k = 1 - Math.exp(-dt * 3.5);
  camera.position.lerp(camGoal.position, k);
  camera.quaternion.slerp(camGoal.quaternion, k);
}
// Every frame: who sees what. In the game, just the board (the room, the thrones and everyone else step away).
let emptyFor = 0, hadSitters = false;
function roomFrame(dt) {
  const seatedIds = new Set(Object.entries(S.presence).filter(([id, p]) => id !== myId && Number.isInteger(p.ch)).map(([id]) => id));
  const sitting = chair != null || seatedIds.size > 0;
  if (sitting) { hadSitters = true; emptyFor = 0; }
  else if (hadSitters && S.myName && S.presence[myId]) {   // (nobody sitting for a couple of seconds: the table clears)
    emptyFor += dt;
    if (emptyFor > 2) { emptyFor = 0; hadSitters = false; clearTable(); }
  } else emptyFor = 0;
  setRoom(!gameCam);
  gameTable.visible = !gameCam;
  for (const t of THRONES) t.mesh.visible = !gameCam;
  for (const a of Object.values(avatars)) a.g.visible = !gameCam && !a.inGame;
  leaveBtn.style.display = gameCam ? 'block' : 'none';
}
const clock = new THREE.Clock();
let wade = 0;   // how far down into the water you're standing (eased)
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (inGame) {   // (away in a game of its own: just the game, drawn in its own scene)
    moveAvatars(dt);
    sessions.update(dt, clock.elapsedTime);
    inGame.play.update(dt, clock.elapsedTime);
    renderer.render(inGame.play.scene, inGame.play.camera);
    return;
  }
  if (gameCam) steerGameCam(dt);
  else if (anim) {
    anim.t += dt;
    const e = easeInOut(Math.min(anim.t / anim.dur, 1));
    if (anim.around) {   // (changing thrones: round the table, facing it)
      const a = anim.around, th = a.a0 + a.d * e, out = Math.sin(Math.PI * e), r = a.r + out * 0.85;
      camera.position.set(Math.sin(th) * r, CHAIR_EYE + out * 0.3, Math.cos(th) * r);
      camera.quaternion.copy(viewQuat(th, -0.3 - out * 0.12));
    } else {
      camera.position.lerpVectors(anim.fromPos, anim.toPos, e);
      camera.quaternion.slerpQuaternions(anim.fromQuat, anim.toQuat, e);
    }
    if (anim.t >= anim.dur) { const done = anim.done; anim = null; if (done) done(); }
  } else if (!S.atSketch) {
    keyWalk(dt);
    if (me.tx != null) {   // walking to where you clicked
      const dx = me.tx - me.x, dz = me.tz - me.z, d = Math.hypot(dx, dz);
      const step = Math.min(d, WALK * (running ? RUN : 1) * dt);
      if (d > 0.001) { me.x += dx / d * step; me.z += dz / d * step; }
      if (d - step < 0.001) { me.x = me.tx; me.z = me.tz; me.tx = me.tz = null; setRun(false); }
      [me.x, me.z] = clampSpot(me.x, me.z);   // (round the table, not through it)
    }
    if (running && me.tx == null && !keys.has('shift')) setRun(false);
    if (running && me.tx == null && !['w', 'a', 's', 'd', 'arrowup', 'arrowdown'].some(k => keys.has(k))) setRun(false);
    settle(dt);
    hopFrame(dt);
    wade += (T.depthAt(me.x, me.z) - wade) * Math.min(1, dt * 7);   // (stepping down into the water, or up out of it)
    camera.position.set(me.x, seat.y - wade + hop.h + hop.dip, me.z);
    camera.rotation.set(pitch, yaw, 0);
  }
  if (marker.visible && me.tx == null) {   // the ring fades once you get there
    markerFade -= dt * 2.5;
    marker.material.opacity = Math.max(0, markerFade) * 0.8;
    if (markerFade <= 0) marker.visible = false;
  } else if (marker.visible) marker.material.opacity = 0.8;
  moveAvatars(dt);
  roomFrame(dt);
  darkFrame(dt);
  if (!gameCam) {   // the water, the petals, and ripples round everyone wading
    const walkers = Object.entries(avatars).map(([id, a]) => ({ id, x: a.g.position.x, z: a.g.position.z, run: a.run, air: a.jh > 0.05 }));
    if (chair == null && !S.atSketch) walkers.push({ id: myId, x: me.x, z: me.z, run: running, air: hop.h > 0.05 });
    T.update(dt, clock.elapsedTime, walkers, chair == null && !S.atSketch ? me : null);   // (out on a balcony, its view takes over)
  }
  home.update(clock.elapsedTime);
  homeGlow += ((homeHover || leaving ? 1 : 0) - homeGlow) * Math.min(1, dt * 6);
  homeWords.userData.setGlow(homeGlow);
  summon.update(dt, camera);
  sessions.update(dt, clock.elapsedTime);
  game.update(clock.elapsedTime);
  renderer.render(scene, camera);   // (no extra glow pass: it only cost the computer without making the pieces better)
});

// ---------- Coming in: the room gets ready behind start.js's cover, then the cover fades away ----------
// The pictures and the first data load, the reflections are taken and everything is drawn once, all while the cover
// is up, so any stutter happens where nobody can see it. Then the cover fades and you're standing inside.
const wait = ms => new Promise(r => setTimeout(r, ms));
const frames = n => new Promise(r => { const f = () => (--n <= 0 ? r() : window.requestAnimationFrame(f)); window.requestAnimationFrame(f); });
camera.position.set(me.x, EYE, me.z); camera.rotation.set(pitch, yaw, 0);
(async () => {
  await Promise.race([Promise.all([marbleLoaded, neonLoaded]), wait(8000)]);   // a slow connection doesn't keep you out forever
  await wait(300);                                    // the reflection snapshot is taken just after the pictures land
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  await frames(3);
  window.dispatchEvent(new Event('room-ready'));
})();