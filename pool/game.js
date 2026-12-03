// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pool/game.js <<<<<
// The pool game, played on the billiard room's table (pool/billiard.js starts it when you click the table).
// The physics is pool/physics.js; this file is everything you see and touch:
//   Starting   click the table: pick Practice (on your own, re-rack any time) or Two players (taking turns on this
//              screen). ✕ (or Esc) leaves the table and you're standing beside it again.
//   Camera     free cam: right-drag circles the table, Shift + right-drag slides it, scroll zooms.
//   Aiming     each turn (the first too) starts in aiming: a close camera behind the cue ball, held still, and the
//              cue follows the pointer across the table; click to set it and you're back in free cam. 🎯 (1) aims again.
//              Right-drag swings the aiming camera round the ball. ← → fine aim (Shift finer). ⬆ (2) overhead.
//   Ball in hand   drag the cue ball where you want it (behind the line on the break), or just shoot from where it is.
//   Spin       the cue ball picture (bottom right): click where the tip should meet the ball, or I J K L; the dot
//              shows it. High is follow, low is draw, left and right are side.
//   Jump       W and S raise and lower the cue's butt (the ▲ ▼ by the spin picture). Raised and struck down,
//              the cue ball jumps; raised with side, it curves (massé).
//   Power      press on the power bar (right): the mouse locks to it; pull down for more, push up for less, let go
//              and it stays there (↑ ↓ keys too). SHOOT (above the bar) takes the shot.
//   Views      (the 🎯 and ⬆ toggles above; free cam otherwise)
//   Lines      3D aim lines worked out by the real physics: the cue ball's path to whatever it meets first, a ghost
//              ball where it will touch, the object ball's path, and where the cue ball goes after: each line up to
//              its first cushion. They bend with spin and lift with jumps.
//   Rules      8-ball: break, open table, solids and stripes, fouls (scratch, wrong ball first, no ball hit, no
//              cushion after the hit), ball in hand anywhere after a foul (behind the line on the break), and call
//              the pocket for the 8 (click a pocket ring). Big glowing pop-ups say what happened.
//   makeGame({ scene, camera, canvas, renderer, T, addSys, myName, onExit, standAt })
//     .group     (add to the scene: the balls, the cue, the lines)
//     .active    is someone at the table
//     .enter()   show the start menu
//     .update(dt, t)   every frame: moves the balls and the camera when active
// =====================================================================================================================
import * as THREE from 'three';
import { Line2 } from 'three/addons/lines/Line2.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { LineGeometry } from 'three/addons/lines/LineGeometry.js';
import { Pool, R } from './physics.js';
import { planShot } from './ai.js';
import { ball, cue, CUE_LEN } from '../pieces/poolset.js';
import { sfx } from '../sounds.js';

const SOLIDS = [1, 2, 3, 4, 5, 6, 7], STRIPES = [9, 10, 11, 12, 13, 14, 15];
const COLORS = ['#ffffff', '#f2b705', '#1d3fae', '#cc1f1f', '#4e2380', '#ee6a10', '#13703a', '#6e1620', '#111111'];
const MAX_CUE = 8.5;   // the hardest stroke's cue speed (m/s): a hard break

export function makeGame({ scene, camera, canvas, renderer, T, myName, onExit, net }) {
  const group = new THREE.Group();
  const pool = new Pool(T);
  const Y0 = T.BED + R;   // (a resting ball's middle)

  // ---------- The balls, each with a soft dark spot on the cloth under it ----------
  const spotTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,0.7)'); grd.addColorStop(0.4, 'rgba(0,0,0,0.3)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const meshes = pool.balls.map(b => {
    const m = ball(b.n);
    m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    const spot = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.6, R * 2.6), new THREE.MeshBasicMaterial({ map: spotTex, transparent: true, depthWrite: false }));
    spot.rotation.x = -Math.PI / 2;
    group.add(m, spot);
    return { m, spot };
  });
  const spin = new THREE.Quaternion(), axis = new THREE.Vector3();
  function drawBalls(dt) {
    pool.balls.forEach((b, i) => {
      const { m, spot } = meshes[i];
      if (b.state === 'off' || (b.n === 0 && b.state === 'in')) { m.visible = spot.visible = false; return; }
      m.visible = true;
      m.position.set(b.x, Y0 + b.y, b.z);
      const w = Math.hypot(b.wx, b.wy, b.wz);
      if (w > 1e-3 && dt > 0) { axis.set(b.wx / w, b.wy / w, b.wz / w); spin.setFromAxisAngle(axis, w * dt); m.quaternion.premultiply(spin); }
      spot.visible = b.state === 'rest' || b.state === 'move';
      spot.position.set(b.x, T.BED + 0.0008, b.z);
      const lift = Math.max(0, Math.min(1, b.y / 0.1));
      spot.material.opacity = 1 - lift * 0.8; spot.scale.setScalar(1 + lift);
    });
  }

  // ---------- The cue ----------
  const stick = cue();
  const stickHolder = new THREE.Group();
  stickHolder.add(stick);
  stick.position.y = -CUE_LEN;   // (so the holder's origin is the tip)
  group.add(stickHolder);
  stickHolder.visible = false;

  // ---------- The aim lines and the ghost ball ----------
  const lineMat = color => new LineMaterial({ color, linewidth: 3, transparent: true, opacity: 0.85, depthTest: true, worldUnits: false });
  const lines = { cue: new Line2(new LineGeometry(), lineMat(0xffffff)), obj: new Line2(new LineGeometry(), lineMat(0xffd36a)), after: new Line2(new LineGeometry(), lineMat(0x8fd3ff)) };
  for (const l of Object.values(lines)) { l.visible = false; l.renderOrder = 5; group.add(l); }
  const ghost = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }));
  ghost.visible = false;
  group.add(ghost);
  function setLine(l, pts) {
    if (pts.length < 2) { l.visible = false; return; }
    const flat = [];
    for (const p of pts) flat.push(p[0], Y0 + p[1], p[2]);
    l.geometry.dispose();
    l.geometry = new LineGeometry();
    l.geometry.setPositions(flat);
    l.computeLineDistances();
    l.visible = true;
  }
  const res = new THREE.Vector2();
  function sizeLines() { renderer.getSize(res); for (const l of Object.values(lines)) l.material.resolution.copy(res); }
  sizeLines();
  window.addEventListener('resize', sizeLines);

  // ---------- The pocket rings (for calling the 8) ----------
  const rings = pool.pockets.map((p, i) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(p.r + 0.006, p.r + 0.02, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(p.x, T.BED + T.CUSH_H + 0.003, p.z);
    ring.userData.pocketRing = i;
    ring.visible = false;
    group.add(ring);
    return ring;
  });

  // ---------- The game's own screen parts ----------
  const css = document.createElement('style');
  css.textContent = `
    #poolUI { display: none; }
    body.pooling #poolUI { display: block; }
    body.pooling #hint, body.pooling #ui h1 { display: none; }
    #poolBar { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 16; display: flex; gap: 8px; }
    #poolBar button, #poolSpinWrap button, #poolMenu button { margin: 0; border: none; cursor: pointer; font: inherit; }
    #poolBar button { width: 44px; height: 44px; border-radius: 50%; font-size: 19px; background: rgba(20,16,12,0.82); color: #f3e6cf;
      box-shadow: inset 0 0 0 1px rgba(201,162,39,0.6); }
    #poolBar button.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #poolInfo { position: fixed; top: 66px; left: 50%; transform: translateX(-50%); z-index: 16; padding: 6px 14px; border-radius: 14px;
      background: rgba(20,16,12,0.78); color: #f3e6cf; font-size: 14px; text-align: center; white-space: nowrap;
      box-shadow: inset 0 0 0 1px rgba(201,162,39,0.45); }
    #poolInfo .dots span { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin: 0 1px; vertical-align: middle; }
    #poolInfo .dots span.stripe { background-image: linear-gradient(#f7f4ec 25%, transparent 25%, transparent 75%, #f7f4ec 75%); }
    #poolInfo b.turn { color: #ffd36a; }
    #poolPower { position: fixed; right: 18px; top: 50%; transform: translateY(-50%); z-index: 16; width: 46px; height: 260px; border-radius: 23px;
      background: rgba(20,16,12,0.8); box-shadow: inset 0 0 0 1px rgba(201,162,39,0.6); touch-action: none; cursor: ns-resize; overflow: hidden; }
    #poolPower .fill { position: absolute; left: 0; right: 0; top: 0; height: 0%; background: linear-gradient(#ffd36a, #ff5a2a); opacity: 0.9; }
    #poolPower .lab { position: absolute; left: 0; right: 0; bottom: 8px; text-align: center; font-size: 11px; color: #f3e6cf; pointer-events: none; }
    #poolShoot { position: fixed; right: 10px; top: calc(50% - 130px - 72px); z-index: 16; width: 62px; height: 62px; border-radius: 50%; border: none;
      cursor: pointer; font: 800 12px Georgia, serif; letter-spacing: 0.06em; color: #2a1c10; background: radial-gradient(circle at 40% 35%, #ffe7a8, #ffb347 60%, #e0701a);
      box-shadow: 0 0 14px rgba(255,140,40,0.7), inset 0 0 0 2px rgba(120,60,10,0.5); margin: 0; }
    #poolShoot:active { transform: scale(0.95); }
    #poolSpinWrap { position: fixed; right: 18px; bottom: 82px; z-index: 16; display: flex; flex-direction: column; align-items: center; gap: 6px;
      padding: 8px; border-radius: 16px; background: rgba(20,16,12,0.8); box-shadow: inset 0 0 0 1px rgba(201,162,39,0.6); }
    #poolSpin { width: 92px; height: 92px; border-radius: 50%; position: relative; cursor: crosshair; touch-action: none;
      background: radial-gradient(circle at 38% 34%, #ffffff, #e9e4d8 45%, #a9a397 100%); }
    #poolSpin .dot { position: absolute; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%; background: #d01a1a;
      box-shadow: 0 0 6px #ff4040; pointer-events: none; }
    #poolSpin .ring { position: absolute; inset: 22%; border-radius: 50%; border: 1px dashed rgba(0,0,0,0.25); pointer-events: none; }
    #poolElev { display: flex; align-items: center; gap: 6px; color: #f3e6cf; font-size: 13px; }
    #poolElev button { width: 28px; height: 24px; border-radius: 8px; background: rgba(233,201,143,0.25); color: #f3e6cf; font-size: 12px; }
    #poolPop { position: fixed; left: 50%; top: 38%; transform: translate(-50%, -50%) scale(0.6); z-index: 30; pointer-events: none; opacity: 0;
      font: 800 64px Georgia, serif; letter-spacing: 0.04em; color: #fff3d0; white-space: nowrap; text-align: center;
      text-shadow: 0 0 10px #ffb347, 0 0 26px #ff6a1a, 0 0 52px #ff2a00; transition: opacity 0.25s, transform 0.35s cubic-bezier(.2,1.6,.4,1); }
    #poolPop.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    #poolPop small { display: block; font-size: 22px; font-weight: 600; margin-top: 6px; text-shadow: 0 0 8px #ff8a3a; }
    #poolMenu { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 31; display: none; padding: 18px 22px; border-radius: 18px;
      background: rgba(20,16,12,0.92); color: #f3e6cf; text-align: center; box-shadow: 0 6px 24px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7); }
    #poolMenu.up { display: block; }
    #poolMenu h3 { margin: 0 0 12px; color: #ffd36a; font: 700 22px Georgia, serif; text-shadow: 0 0 10px rgba(255,140,40,0.6); }
    #poolMenu button { display: block; width: 220px; margin: 8px auto 0; padding: 10px; border-radius: 12px; font-size: 15px;
      background: rgba(233,201,143,0.92); color: #2a1c10; }
    #poolMenu button.quiet { background: rgba(233,201,143,0.2); color: #f3e6cf; }
    @media (max-width: 700px) { #poolPop { font-size: 40px; } #poolPower { height: 200px; } }`;
  document.head.appendChild(css);
  const ui = document.createElement('div'); ui.id = 'poolUI';
  ui.innerHTML = `
    <div id="poolBar">
      <button data-view="aim" title="Aim: lock the view behind the cue and zoom in (1); again to go back to free look">🎯</button>
      <button data-view="top" title="Overhead (2); again to go back to free look">⬆</button>
      <button id="poolRerack" title="Re-rack">↻</button>
      <button id="poolLeave" title="Leave the table (Esc)">✕</button>
    </div>
    <div id="poolInfo"></div>
    <button id="poolShoot" title="Shoot">SHOOT</button>
    <div id="poolPower" title="Press and pull down for more power, up for less; let go and it stays"><div class="fill"></div><div class="lab">50%</div></div>
    <div id="poolSpinWrap">
      <div id="poolSpin"><div class="ring"></div><div class="dot"></div></div>
      <div id="poolElev"><button id="poolDown" title="Lower the cue (S)">▼</button><span id="poolElevVal">0°</span><button id="poolUp" title="Raise the cue (W)">▲</button></div>
    </div>`;
  document.body.appendChild(ui);
  const pop = document.createElement('div'); pop.id = 'poolPop'; document.body.appendChild(pop);
  const menu = document.createElement('div'); menu.id = 'poolMenu'; document.body.appendChild(menu);
  const $ = id => document.getElementById(id);
  const info = $('poolInfo'), powerBar = $('poolPower'), powerFill = powerBar.querySelector('.fill'), powerLab = powerBar.querySelector('.lab'), spinPad = $('poolSpin'), spinDot = spinPad.querySelector('.dot');
  let popTimer = 0;
  function popUp(text, sub = '', secs = 1.8) {
    pop.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    clearTimeout(popTimer); popTimer = setTimeout(() => pop.classList.remove('show'), secs * 1000);
  }

  // ---------- The shot being set up ----------
  const shot = { angle: 0, elevation: 0, side: 0, height: 0, power: 0.45 };
  let view = 'free', camT = 0, aimZoom = 1, aimCam = 0, aimDir = 0, wasReady = false;   // (aimCam: the aim camera swung round the cue ball; aimDir: the way it faces, fixed while you aim)
  let free = { yaw: -0.6, pitch: 0.75, dist: 3.2, x: 0, z: 0 };   // (x, z: the spot it circles; right-drag slides it)
  const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
  let dirty = true;       // (aim lines need working out again)
  function drawSpin() {
    spinDot.style.left = (50 + shot.side * 40) + '%';
    spinDot.style.top = (50 - shot.height * 40) + '%';
    $('poolElevVal').textContent = Math.round(shot.elevation * 180 / Math.PI) + '°';
    dirty = true;
  }
  drawSpin();

  // ---------- The game: players, turns and the rules ----------
  const game = {
    mode: null,             // 'practice' | 'two' (this screen) | 'cpu' (the computer) | 'online' (seated) | 'watch' (an online game)
    players: [],            // [{ name, group: null | 'solids' | 'stripes', cpu }]
    turn: 0,
    breaker: 0,             // (who broke this rack: the other one breaks the next)
    open: true,             // (groups not decided yet)
    breaking: true,
    inHand: 'kitchen',      // where the cue ball may be placed: 'kitchen' (behind the head string), 'table', or null
    called: -1,             // the pocket called for the 8
    over: false,
    shooting: false,        // (balls rolling from a shot)
    thinking: false,        // (the computer working out its shot)
    log: null,              // what happened during the shot
    seat: -1,               // online: which seat is mine (-1: none)
    n: 0,                   // online: the last shot (or rack) played
    lastBy: -1,             // online: whose shot it was
    pendingAfter: null      // online: the shooter's final table, arrived before this screen finished playing it out
  };
  const me = () => game.players[game.turn] || { name: '', group: null };
  const groupBalls = g => g === 'solids' ? SOLIDS : g === 'stripes' ? STRIPES : [];
  const left = g => groupBalls(g).filter(n => pool.balls[n].state !== 'in');
  const ruled = () => !!game.mode && game.mode !== 'practice';   // (8-ball rules)
  const onEight = p => ruled() ? !!(p.group && left(p.group).length === 0) : (left('solids').length + left('stripes').length === 0);
  const myTurn = () => !!game.mode && !game.over && game.mode !== 'watch' && (game.mode === 'online' ? game.turn === game.seat && bothSeated() : !me().cpu);
  const needCall = () => ruled() && myTurn() && !game.inHand && onEight(me()) && pool.balls[8].state !== 'in';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function drawInfo() {
    if (!game.mode) { info.textContent = ''; return; }
    const dots = g => left(g).map(n => `<span class="${n > 8 ? 'stripe' : ''}" style="background-color:${COLORS[n > 8 ? n - 8 : n]}"></span>`).join('');
    let html;
    if (game.mode === 'practice') {
      html = `<b class="turn">Practice</b> · ${pool.balls.filter(b => b.n && b.state !== 'in').length} balls left`;
    } else if (game.mode === 'online' && !bothSeated()) {
      html = `<b class="turn">Waiting for a second player</b><br>anyone who clicks the table and picks Play online joins you`;
    } else {
      html = game.players.map((p, i) => `${i === game.turn ? '<b class="turn">▶ ' : ''}${esc(p.name)}${i === game.turn ? '</b>' : ''}` +
        (p.group ? ` <span class="dots">${dots(p.group)}</span>` : (game.open && !game.breaking ? ' <i>open</i>' : ''))).join(' &nbsp;·&nbsp; ');
      if (game.mode === 'watch') html = '👁 Watching · ' + html;
    }
    if (game.thinking) html += '<br>The computer is lining up its shot…';
    else if (view === 'aim' && myTurn() && !game.shooting && !game.over) html += `<br>Aiming: move to aim${game.inHand ? ', drag the cue ball to move it' : ''} · click to set`;
    else if (game.inHand && !game.shooting && myTurn()) html += `<br>Ball in hand${game.inHand === 'kitchen' ? ' (behind the line)' : ''}: drag the cue ball to move it, or just shoot · 🎯 to aim again`;
    else if (myTurn() && !game.shooting && !game.over && !needCall() && game.mode !== 'watch') html += '<br>🎯 to aim again · set the power · SHOOT';
    else if (!game.shooting && needCall()) html += `<br>${game.called < 0 ? 'Call the 8: click a pocket ring' : 'Pocket called · click another ring to change'}`;
    info.innerHTML = html;
  }

  function startGame(mode) {
    menu.classList.remove('up');
    if (mode === 'online') { sitOnline(); return; }
    if (mode === 'watch') { game.mode = 'watch'; namesFromSeats(); drawInfo(); return; }
    if (game.mode === 'online') standOnline();
    game.mode = mode;
    const you = myName() || 'You';
    game.players = mode === 'two' ? [{ name: myName() || 'Player 1', group: null }, { name: 'Player 2', group: null }]
      : mode === 'cpu' ? [{ name: you, group: null }, { name: 'Computer', group: null, cpu: true }] : [{ name: you, group: null }];
    game.turn = game.breaker = 0; newRack();
    popUp(mode === 'practice' ? 'PRACTICE' : 'BREAK!', mode === 'practice' ? 'break when you\'re ready' : `${esc(me().name)} breaks`);
  }
  function newRack() {
    pool.rack();
    for (const p of game.players) p.group = null;
    Object.assign(game, { open: true, breaking: true, inHand: 'kitchen', called: -1, over: false, shooting: false, thinking: false });
    shot.angle = 0; shot.elevation = 0; shot.side = 0; shot.height = 0; shot.power = 0.75;
    drawSpin(); drawInfo(); dirty = true;
  }
  function showMenu(after) {
    const live = net && bothSeated() && game.seat < 0;
    const waiting = net && !bothSeated() && online.seats.find(s => s);
    const onlineBtn = !net ? '' : live ? `<button data-m="watch" class="quiet">Watch ${esc(online.seats[0].name)} vs ${esc(online.seats[1].name)}</button>`
      : `<button data-m="online"${after ? ' class="quiet"' : ''}>Play online${waiting && waiting.id !== myId() ? ` (with ${esc(waiting.name)})` : ''}</button>`;
    const again = after && game.mode !== 'watch' ? `<button data-m="again">Rack again</button>` : '';
    const q = after ? ' class="quiet"' : '';
    menu.innerHTML = `<h3>${after || '🎱 Pool'}</h3>${again}<button data-m="practice"${q}>Practice</button><button data-m="cpu"${q}>Play the computer</button>` +
      `<button data-m="two"${q}>Two players (this screen)</button>${onlineBtn}<button data-m="leave" class="quiet">Leave the table</button>`;
    menu.classList.add('up');
  }
  menu.addEventListener('click', e => {
    const m = e.target.dataset && e.target.dataset.m;
    if (!m) return;
    if (m === 'leave') { leave(); return; }
    if (m === 'again') {
      menu.classList.remove('up');
      if (game.mode === 'online') { rackOnline(1 - game.breaker); return; }
      game.breaker = (game.breaker + 1) % game.players.length; game.turn = game.breaker;
      newRack(); popUp('BREAK!', `${esc(me().name)} breaks`); return;
    }
    startGame(m);
  });

  // what happened in a shot, gathered from the physics' events as it plays out
  function logShot() { game.log = { first: -1, pocketed: [], cueIn: false, off: [], railAfter: false, hit: false }; }
  function readEvents() {
    const L = game.log;
    for (const e of pool.events) {
      if (e.type === 'hit') {
        if ((e.a === 0 || e.b === 0) && L.first < 0) L.first = e.a === 0 ? e.b : e.a;
        L.hit = true;
        sfx.poolClack(Math.min(1, e.speed / 3));
      } else if (e.type === 'cushion') {
        if (L.first >= 0) L.railAfter = true;
        sfx.poolCushion(Math.min(1, e.speed / 3));
      } else if (e.type === 'pocket') {
        if (e.a === 0) L.cueIn = true; else L.pocketed.push(e.a);
        if (e.a === 8) L.eightPocket = e.pocket;
        sfx.poolDrop();
      } else if (e.type === 'off') {
        if (e.a === 0) L.cueIn = true; else L.off.push(e.a);
      } else if (e.type === 'land') sfx.poolLand(Math.min(1, e.speed / 2));
      else if (e.type === 'strike') sfx.poolCue(Math.min(1, e.speed / MAX_CUE));
    }
    pool.events.length = 0;
  }
  // the shot's over: the rules decide what's next (the same on every screen, so an online game stays in step)
  function judge() {
    const L = game.log, p = me(), other = (game.turn + 1) % Math.max(1, game.players.length);
    for (const n of L.off) respot(n);   // (balls knocked off the table come back on the foot spot)
    if (L.cueIn) {   // (the cue ball comes back up for ball in hand, set on the head spot to start)
      let x = -T.L / 4;
      while (x > -T.L / 2 + R && !pool.freeSpot(x, 0, 0)) x -= R * 2.05;
      pool.place(0, x, 0);
    }
    const own = p.group ? groupBalls(p.group) : null;
    const wasOnEight = L.wasOnEight;
    let foul = '';
    if (L.cueIn) foul = 'Scratch';
    else if (L.first < 0) foul = 'No ball hit';
    else if (ruled() && !game.breaking) {
      if (L.first === 8 && !wasOnEight) foul = '8 ball hit first';
      else if (own && !wasOnEight && !own.includes(L.first)) foul = 'Wrong ball first';
      else if (!L.railAfter && !L.pocketed.length) foul = 'No cushion after the hit';
    }
    const potted8 = L.pocketed.includes(8);
    // ---------- practice: no turns, just keep going ----------
    if (!ruled()) {
      game.breaking = false;
      if (foul === 'Scratch') { game.inHand = 'table'; popUp('SCRATCH', 'ball in hand'); sfx.poolFoul(); }
      else if (potted8 && left('solids').length + left('stripes').length > 0) popUp('8 BALL', 'early, but nice');
      else if (L.pocketed.length >= 2) { popUp('NICE SHOT!', `${L.pocketed.length} down`); sfx.poolGood(); }
      if (pool.balls.filter(b => b.n && b.state !== 'in').length === 0) { popUp('TABLE CLEARED!', '', 2.5); sfx.win(); setTimeout(() => api.active && showMenu('Table cleared!'), 1600); }
      return finish();
    }
    // ---------- 8-ball ----------
    if (potted8) {
      if (game.breaking && !L.cueIn) {   // (8 on the break: re-rack, same breaker)
        popUp('8 ON THE BREAK', 're-rack, same breaker');
        const t = game.turn; pool.rack(); for (const q of game.players) q.group = null;
        Object.assign(game, { open: true, breaking: true, inHand: 'kitchen', called: -1, turn: t });
        return finish(true);
      }
      const won = !foul && wasOnEight && L.eightPocket === calledOf();
      game.over = true;
      const winner = won ? p : game.players[other];
      popUp(won ? '8 BALL!' : 'LOST ON THE 8', `${esc(winner.name)} wins`, 3);
      if (won) sfx.win(); else sfx.poolFoul();
      setTimeout(() => api.active && showMenu(`${esc(winner.name)} wins!`), 2200);
      return finish();
    }
    if (game.breaking) {
      game.breaking = false;
      if (foul) { pass(other, foul); return finish(); }
      if (L.pocketed.length) { popUp('GOOD BREAK', 'keep shooting'); sfx.poolGood(); return finish(); }
      pass(other); return finish();
    }
    if (foul) { pass(other, foul); return finish(); }
    let keep = false;
    if (game.open) {
      const first = L.pocketed.find(n => n !== 8);
      if (first) {
        p.group = first < 8 ? 'solids' : 'stripes';
        game.players[other].group = first < 8 ? 'stripes' : 'solids';
        game.open = false;
        popUp(p.group === 'solids' ? 'SOLIDS' : 'STRIPES', `${esc(p.name)} has them`);
        keep = true;
      }
    } else keep = L.pocketed.some(n => own.includes(n));
    if (keep) {
      if (L.pocketed.length >= 2 && !game.open) { popUp('NICE SHOT!', `${L.pocketed.length} down`); sfx.poolGood(); }
      if (onEight(p)) popUp('ON THE 8', 'call your pocket');
      return finish();
    }
    pass(other);
    return finish();
  }
  function pass(to, foul) {
    game.turn = to;
    if (foul) { game.inHand = 'table'; popUp('FOUL', `${foul} · ${esc(me().name)} has ball in hand`, 2.2); sfx.poolFoul(); }
    else popUp(`${esc(me().name).toUpperCase()}`, game.mode === 'online' && game.turn === game.seat ? 'your shot' : 'to shoot', 1.2);
  }
  function finish(skip) {
    game.called = -1;
    if (!skip && pool.balls[0].state !== 'rest') game.inHand = 'table';
    if (myTurn()) aimAtNearest();
    if (game.mode === 'online' && game.lastBy === game.seat) net.send('after', { n: game.n, snap: snap() });   // (the shooter's table is the true one)
    if (game.pendingAfter) { const a = game.pendingAfter; game.pendingAfter = null; afterArrived(a); }
    drawInfo(); dirty = true;
  }
  function respot(n) {
    let x = T.L / 4;
    while (x < T.L / 2 - R && !pool.freeSpot(x, 0, n)) x += R * 2.05;
    pool.place(n, x, 0);
  }
  function targets() {   // (the balls the shooter may hit first)
    const p = me();
    if (!ruled() || game.breaking) return pool.balls.filter(b => b.n && b.state === 'rest').map(b => b.n);
    if (onEight(p)) return [8];
    if (game.open) return pool.balls.filter(b => b.n && b.n !== 8 && b.state === 'rest').map(b => b.n);
    return left(p.group).filter(n => pool.balls[n].state === 'rest');
  }
  function aimAtNearest() {   // (point the cue at a sensible ball to start)
    const c = pool.balls[0], want = targets();
    let best = null, bd = 1e9;
    for (const n of want) {
      const b = pool.balls[n];
      const d = Math.hypot(b.x - c.x, b.z - c.z);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) shot.angle = Math.atan2(best.z - c.z, best.x - c.x);
  }

  // ---------- Taking the shot ----------
  const cueSpeed = p => 0.35 + (MAX_CUE - 0.35) * Math.pow(p, 1.35);
  function doShot(s) {   // (anyone's shot: yours, the computer's, or one from online)
    logShot();
    game.log.wasOnEight = ruled() && onEight(me());
    game.called = s.called != null ? s.called : game.called;
    game.log.called = game.called;
    Object.assign(shot, { angle: s.angle, elevation: s.elevation || 0, side: s.side || 0, height: s.height || 0, power: s.power });
    setPower(shot.power);   // (the bar shows the shot that went)
    const r = pool.strike({ angle: s.angle, power: cueSpeed(s.power), elevation: s.elevation || 0, side: s.side || 0, height: s.height || 0 });
    if (r.miscue) popUp('MISCUE', 'too far off center');
    game.shooting = true; game.inHand = null;
    stickHolder.visible = false;
    for (const l of Object.values(lines)) l.visible = false;
    ghost.visible = false;
    for (const ring of rings) ring.visible = false;
    drawSpin(); drawInfo();
  }
  function shoot(power) {   // (your stroke)
    if (game.shooting || game.over || !myTurn()) return;
    const s = { angle: shot.angle, power, elevation: shot.elevation, side: shot.side, height: shot.height, called: game.called };
    if (game.mode === 'online') { const msg = { kind: 'shot', n: game.n + 1, by: game.seat, snap: snap(), s }; net.send('shot', msg); shotArrived(msg); }
    else doShot(s);
  }
  // the judge reads the called pocket from the log
  const calledOf = () => game.log ? game.log.called : game.called;

  // ---------- The computer's turn ----------
  let cpuMove = null;   // { s, t }: lining up (the cue swings round, pulls back, then strikes)
  function cpuTurn() {
    game.thinking = true; drawInfo();
    planShot(pool, { targets: targets(), onEight: onEight(me()), inHand: game.inHand, breaking: game.breaking }, s => {
      game.thinking = false;
      if (!api.active && game.mode !== 'cpu') return;
      if (s.place) pool.place(0, s.place.x, s.place.z);
      game.inHand = null;
      if (s.called >= 0 && onEight(me())) game.called = s.called;
      cpuMove = { s, from: shot.angle, t: 0 };
      Object.assign(shot, { side: s.side, height: s.height, elevation: 0 }); drawSpin(); drawInfo();
    });
  }
  function cpuTick(dt) {
    if (!cpuMove) return;
    const m = cpuMove; m.t += dt;
    let d = m.s.angle - m.from; d = Math.atan2(Math.sin(d), Math.cos(d));
    shot.angle = m.from + d * Math.min(1, m.t / 0.7);
    if (m.t > 0.8 && m.t < 1.6) cpuPull = Math.min(1, (m.t - 0.8) / 0.6) * m.s.power;
    if (m.t >= 1.75) { cpuMove = null; cpuPull = 0; doShot({ ...m.s, called: game.called }); }
  }
  let cpuPull = 0;

  // ---------- Online: two seats at the table, the shots shared through the database ----------
  const online = { seats: [null, null] };
  const myId = () => net ? net.myId : '';
  const bothSeated = () => !!(online.seats[0] && online.seats[1]);
  function namesFromSeats() {
    game.players = [0, 1].map(i => ({ name: online.seats[i] ? online.seats[i].name : '(empty seat)', group: game.players[i] ? game.players[i].group : null }));
  }
  function snap() {
    return { b: pool.balls.map(b => [b.x, b.y, b.z, b.state, b.pocket]), ip: [...pool.inPocket],
      r: { open: game.open, breaking: game.breaking, turn: game.turn, breaker: game.breaker, g: game.players.map(p => p.group || ''), inHand: game.inHand || '', called: game.called, over: game.over } };
  }
  function loadSnap(s) {
    if (!s || !s.b) return;
    s.b.forEach((a, i) => Object.assign(pool.balls[i], { x: a[0], y: a[1], z: a[2], state: a[3], pocket: a[4], vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 }));
    pool.inPocket = [...(s.ip || [0, 0, 0, 0, 0, 0])]; pool.events.length = 0; pool.acc = 0;
    const r = s.r || {};
    namesFromSeats();
    Object.assign(game, { open: !!r.open, breaking: !!r.breaking, turn: r.turn || 0, breaker: r.breaker || 0, inHand: r.inHand || null, called: r.called != null ? r.called : -1, over: !!r.over });
    (r.g || []).forEach((g, i) => { if (game.players[i]) game.players[i].group = g || null; });
  }
  const follows = () => game.mode === 'online' || game.mode === 'watch' || (!game.mode && !api.active);
  let firstShot = true;
  function shotArrived(msg) {
    if (!msg || msg.n <= game.n) return;
    game.n = msg.n;
    if (!follows()) return;
    if (firstShot) {   // (just arrived: show the table as it stands, without replaying the last shot)
      firstShot = false;
      loadSnap(msg.snap); game.lastBy = msg.by;
      if (!game.mode && bothSeated()) game.mode = 'watch';
      drawInfo(); return;
    }
    if (game.mode === null) game.mode = 'watch';
    loadSnap(msg.snap);
    game.lastBy = msg.by;
    if (msg.kind === 'rack') { popUp('BREAK!', `${esc(me().name)} breaks`); aimAtNearest(); drawInfo(); dirty = true; return; }
    doShot(msg.s);
  }
  function afterArrived(msg) {
    if (!msg || msg.n !== game.n || !follows() || game.lastBy === game.seat) return;
    if (game.shooting) { game.pendingAfter = msg; return; }
    loadSnap(msg.snap); drawInfo(); dirty = true;
  }
  function aimArrived(msg) {
    if (!msg || msg.n !== game.n || !follows() || myTurn() || game.shooting) return;
    Object.assign(shot, { angle: msg.a, elevation: msg.e, side: msg.sd, height: msg.h });
    remotePull = msg.p || 0;
    if (game.inHand && msg.cx != null) { const b = pool.balls[0]; b.x = msg.cx; b.z = msg.cz; b.y = 0; b.state = 'rest'; }
    if (msg.placed) game.inHand = null;
    drawSpin();
  }
  let remotePull = 0, aimSent = 0, aimLast = '';
  function sendAim(t) {
    if (game.mode !== 'online' || !myTurn() || game.shooting || t - aimSent < 0.1) return;
    const b = pool.balls[0];
    const msg = { n: game.n, a: shot.angle, e: shot.elevation, sd: shot.side, h: shot.height, p: shot.power, cx: b.x, cz: b.z, placed: !game.inHand };
    const key = JSON.stringify(msg);
    if (key === aimLast) return;
    aimLast = key; aimSent = t;
    net.send('aim', msg);
  }
  function seatsChanged(seats) {
    const before = online.seats;
    online.seats = [seats && seats[0] || null, seats && seats[1] || null];
    game.seat = online.seats.findIndex(s => s && s.id === myId());
    if (game.mode === 'online' || game.mode === 'watch') {
      namesFromSeats();
      for (const i of [0, 1]) if (before[i] && !online.seats[i]) popUp('LEFT THE TABLE', esc(before[i].name), 1.6);
      if (game.mode === 'online' && game.seat < 0) game.mode = null;   // (lost my seat)
    }
    if (!game.mode && !api.active && bothSeated()) { game.mode = 'watch'; namesFromSeats(); }
    if (menu.classList.contains('up') && !game.over) showMenu();
    drawInfo();
  }
  function sitOnline() {
    if (!net) return;
    let seat = online.seats.findIndex(s => s && s.id === myId());
    if (seat < 0) seat = online.seats.findIndex(s => !s);
    if (seat < 0) { startGame('watch'); return; }
    net.sit(seat, myName() || 'Player');
    online.seats[seat] = { id: myId(), name: myName() || 'Player' };
    game.mode = 'online'; game.seat = seat; namesFromSeats();
    if (bothSeated()) rackOnline(0);   // (the second to sit starts it: the first one breaks)
    else { popUp('WAITING', 'for a second player'); pool.rack(); Object.assign(game, { open: true, breaking: true, inHand: 'kitchen', over: false }); }
    drawInfo();
  }
  function standOnline() { if (net && game.seat >= 0) net.stand(game.seat); game.seat = -1; }
  function rackOnline(breaker) {
    pool.rack();
    namesFromSeats();
    for (const p of game.players) p.group = null;
    Object.assign(game, { open: true, breaking: true, inHand: 'kitchen', called: -1, over: false, turn: breaker, breaker });
    const msg = { kind: 'rack', n: game.n + 1, by: game.seat, snap: snap() };
    net.send('shot', msg); shotArrived(msg);
  }

  // ---------- Working out the aim lines (the real physics, run ahead on a copy) ----------
  function predict() {
    dirty = false;
    const c = pool.balls[0];
    if (!game.mode || game.shooting || game.over || c.state !== 'rest' || !myTurn()) {
      for (const l of Object.values(lines)) l.visible = false;
      ghost.visible = false;
      return;
    }
    const sim = pool.copy();
    const power = shot.power;
    sim.strike({ angle: shot.angle, power: 0.35 + (MAX_CUE - 0.35) * Math.pow(power, 1.35), elevation: shot.elevation, side: shot.side, height: shot.height });
    sim.events.length = 0;
    const cuePts = [[c.x, 0, c.z]], objPts = [], afterPts = [];
    let phase = 0, obj = -1, objDone = false, afterDone = false, ghostAt = null;
    const pos = b => [b.x, Math.max(0, b.y), b.z];
    for (let k = 0; k < 600 && !(phase === 1 && objDone && afterDone); k++) {
      sim.step(1 / 200);
      const C = sim.balls[0];
      for (const e of sim.events) {
        if (phase === 0) {
          if (e.type === 'hit' && (e.a === 0 || e.b === 0)) {
            phase = 1; obj = e.a === 0 ? e.b : e.a;
            const cueFirst = e.a === 0;
            ghostAt = cueFirst ? [e.ax, e.ay, e.az] : [e.bx, 0, e.bz];
            cuePts.push(ghostAt);
            const O = sim.balls[obj];
            objPts.push(cueFirst ? [e.bx, 0, e.bz] : [e.ax, 0, e.az]);
            afterPts.push(ghostAt);
            void O;
          } else if (e.a === 0 && (e.type === 'cushion' || e.type === 'pocket' || e.type === 'off')) {
            cuePts.push(e.type === 'cushion' ? [e.x, Math.max(0, e.y), e.z] : pos(C)); phase = 2;
          }
        } else if (phase === 1) {
          if (!objDone && e.a === obj && (e.type === 'cushion' || e.type === 'pocket' || e.type === 'off')) { objDone = true; objPts.push(e.type === 'cushion' ? [e.x, 0, e.z] : pos(sim.balls[obj])); }
          if (!objDone && e.type === 'hit' && (e.a === obj || e.b === obj) && e.a !== 0 && e.b !== 0) { objDone = true; objPts.push(pos(sim.balls[obj])); }
          if (!afterDone && e.a === 0 && (e.type === 'cushion' || e.type === 'pocket' || e.type === 'off')) { afterDone = true; afterPts.push(e.type === 'cushion' ? [e.x, Math.max(0, e.y), e.z] : pos(C)); }
          if (!afterDone && e.type === 'hit' && (e.a === 0 || e.b === 0) && (e.a !== obj && e.b !== obj)) { afterDone = true; afterPts.push(pos(C)); }
        }
      }
      sim.events.length = 0;
      if (phase === 2) break;
      if (phase === 0) cuePts.push(pos(C));
      if (phase === 1) {
        if (!objDone) { objPts.push(pos(sim.balls[obj])); if (sim.balls[obj].state === 'rest') objDone = true; }
        if (!afterDone) { afterPts.push(pos(C)); if (C.state === 'rest') afterDone = true; }
      }
      if (phase === 0 && C.state === 'rest') break;
    }
    setLine(lines.cue, cuePts);
    setLine(lines.obj, objPts);
    setLine(lines.after, afterPts);
    ghost.visible = !!ghostAt;
    if (ghostAt) ghost.position.set(ghostAt[0], Y0 + ghostAt[1], ghostAt[2]);
  }

  // ---------- The cue stick: lined up on the shot, pulled back with the stroke ----------
  function drawStick(t) {
    const c = pool.balls[0];
    const show = game.mode && !game.shooting && !game.over && c.state === 'rest' && !game.thinking && !(game.mode === 'online' && !bothSeated()) && !(game.inHand && !myTurn());
    stickHolder.visible = !!show;
    if (!show) return;
    const th = shot.elevation, f = new THREE.Vector3(Math.cos(shot.angle), 0, Math.sin(shot.angle));
    const d = new THREE.Vector3(f.x * Math.cos(th), -Math.sin(th), f.z * Math.cos(th));   // (the cue's direction, toward the ball)
    const s = new THREE.Vector3(-f.z, 0, f.x), n = new THREE.Vector3(f.x * Math.sin(th), Math.cos(th), f.z * Math.sin(th));
    const a = shot.side * R, h = shot.height * R, cc = Math.sqrt(Math.max(0, R * R - a * a - h * h));
    const hitPt = new THREE.Vector3(c.x, Y0, c.z).addScaledVector(s, a).addScaledVector(n, h).addScaledVector(d, -cc);
    const pull = lunge ? shot.power * Math.max(0, 1 - lunge.t / 0.12) : cpuMove ? cpuPull : !myTurn() ? remotePull : shot.power;
    const gap = 0.006 + pull * 0.26 + (lunge || cpuMove ? 0 : Math.sin(t * 2) * 0.004);   // (pulled back as far as the power; driven in on SHOOT)
    stickHolder.position.copy(hitPt).addScaledVector(d, -gap);
    stickHolder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  }

  // ---------- The camera ----------
  function placeCamera(dt) {
    const c = pool.balls[0], center = new THREE.Vector3(c.x, Y0, c.z);
    const want = { pos: new THREE.Vector3(), look: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0) };
    if (view === 'top' || (view === 'aim' && game.shooting && camT > 0.6)) {
      const fit = Math.max(T.OX / Math.max(0.5, camera.aspect), T.OZ) / Math.tan(camera.fov * Math.PI / 360);
      if (view === 'top') { want.pos.set(0, T.BED + fit * 1.08, 0.0001); want.look.set(0, T.BED, 0); want.up.set(0, 0, -1); }
      else { const f = new THREE.Vector3(Math.cos(shot.angle), 0, Math.sin(shot.angle)); want.pos.set(-f.x * 1.6, T.BED + 1.7, -f.z * 1.6); want.look.set(f.x * 0.3, T.BED, f.z * 0.3); }
    } else if (view === 'free') {
      const cp = Math.cos(free.pitch);
      want.pos.set(free.x + Math.cos(free.yaw) * cp * free.dist, T.BED + Math.sin(free.pitch) * free.dist, free.z + Math.sin(free.yaw) * cp * free.dist);
      want.look.set(free.x, T.BED, free.z);
    } else {
      const f = new THREE.Vector3(Math.cos(aimDir + aimCam), 0, Math.sin(aimDir + aimCam));   // (held still while the cue follows the pointer)
      const back = (0.5 + shot.elevation * 0.25) * aimZoom, up = (0.15 + shot.elevation * 0.45) * aimZoom;   // (aim view: locked behind the cue, zoomed in)
      want.pos.copy(center).addScaledVector(f, -back); want.pos.y = Y0 + up;
      want.look.copy(center).addScaledVector(f, 0.7); want.look.y = T.BED + 0.01;
    }
    const k = Math.min(1, dt * 6);
    cam.pos.lerp(want.pos, k); cam.look.lerp(want.look, k); cam.up.lerp(want.up, k).normalize();
    camera.position.copy(cam.pos); camera.up.copy(cam.up); camera.lookAt(cam.look);
  }
  function setView(v) {
    view = v;
    if (v === 'aim') { aimDir = shot.angle; aimCam = 0; }
    drawInfo();
    if (v === 'free') {   // (free look picks up from wherever the camera is now)
      const d = cam.pos.clone().sub(new THREE.Vector3(free.x, T.BED, free.z));
      free.dist = Math.max(1.2, Math.min(7, d.length())); free.pitch = Math.max(0.15, Math.min(1.5, Math.asin(Math.max(-1, Math.min(1, d.y / (d.length() || 1))))));
      free.yaw = Math.atan2(d.z, d.x);
    }
    for (const b of ui.querySelectorAll('#poolBar button[data-view]')) b.classList.toggle('on', b.dataset.view === v);
  }
  for (const b of ui.querySelectorAll('#poolBar button[data-view]')) b.addEventListener('click', () => { b.blur(); setView(view === b.dataset.view ? 'free' : b.dataset.view); });   // (a toggle: again goes back to free look)
  $('poolLeave').addEventListener('click', e => { e.currentTarget.blur(); leave(); });
  $('poolRerack').addEventListener('click', e => {
    e.currentTarget.blur();
    if (game.shooting) return;
    if (game.mode === 'watch' || (game.mode === 'online' && game.seat < 0)) return;
    if (ruled() && !game.over) { showMenu('Start over?'); return; }
    newRack(); popUp('RE-RACKED');
  });
  $('poolUp').addEventListener('click', e => { e.currentTarget.blur(); shot.elevation = Math.min(1.4, shot.elevation + 5 * Math.PI / 180); drawSpin(); });
  $('poolDown').addEventListener('click', e => { e.currentTarget.blur(); shot.elevation = Math.max(0, shot.elevation - 5 * Math.PI / 180); drawSpin(); });

  // ---------- Pointer and keys ----------
  // The table: a click (no drag) on it sets the aim at that spot; dragging looks round (free view) or turns the aim
  // (aim view, overhead). With ball in hand, drag the cue ball itself to move it.
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const bedPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -Y0);
  const toNdc = e => { const r = canvas.getBoundingClientRect(); ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  function tablePoint(e) {
    toNdc(e);
    ray.setFromCamera(ptr, camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(bedPlane, p) ? p : null;
  }
  function ringUnder(e) {
    toNdc(e);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(rings.filter(r => r.visible))[0];
    return hit ? hit.object.userData.pocketRing : -1;
  }
  function onCueBall(e) {   // (is the pointer on the cue ball, give or take a little)
    const b = pool.balls[0], v = new THREE.Vector3(b.x, Y0, b.z).project(camera);
    const r = canvas.getBoundingClientRect();
    const sx = (v.x + 1) / 2 * r.width + r.left, sy = (1 - v.y) / 2 * r.height + r.top;
    const edge = new THREE.Vector3(b.x, Y0 + R, b.z).project(camera), rad = Math.abs(edge.y - v.y) / 2 * r.height;
    return Math.hypot(e.clientX - sx, e.clientY - sy) < Math.max(14, rad * 1.6);
  }
  let drag = null;
  canvas.addEventListener('contextmenu', e => e.preventDefault());   // (right-drag turns the view; no menu)
  // Left: aiming (the cue follows the pointer; a click sets it and drops you back to free cam), dragging the cue ball
  // with ball in hand, calling the 8. Right-drag: the camera (free: circle the table, Shift slides it; aiming: swing
  // round the cue ball). A finger does what the left button does, and two fingers... (phones: drag with one finger
  // circles the table in free cam).
  const aiming = () => view === 'aim' && myTurn() && !game.shooting && !game.over && !lunge;
  canvas.addEventListener('pointerdown', e => {
    if (!api.active || menu.classList.contains('up') || e.button === 1) return;
    const base = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, moved: false, shift: e.shiftKey };
    if (e.button === 2) { drag = { ...base, kind: view === 'aim' ? 'swing' : view === 'free' ? 'orbit' : 'none' }; return; }
    if (game.inHand && !game.shooting && myTurn() && onCueBall(e)) { drag = { ...base, kind: 'place', from: { x: pool.balls[0].x, z: pool.balls[0].z } }; movePlace(e); return; }
    drag = { ...base, kind: 'click', touch: e.pointerType === 'touch' };
  });
  window.addEventListener('pointermove', e => {
    if (!api.active) return;
    if (!drag) {   // (aiming: the cue follows the pointer round the table)
      if (aiming() && e.target === canvas && e.pointerType !== 'touch') aimAt(e);
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 5) drag.moved = true;
    if (!drag.moved) return;
    if (drag.kind === 'place') movePlace(e);
    else if (drag.kind === 'orbit' && drag.shift) {   // (slide the spot the free cam circles, across the table)
      const s = free.dist * 0.0016, cy = Math.cos(free.yaw), sy = Math.sin(free.yaw);
      free.x = Math.max(-T.OX, Math.min(T.OX, free.x + (sy * dx - cy * dy) * s));
      free.z = Math.max(-T.OZ, Math.min(T.OZ, free.z + (-cy * dx - sy * dy) * s));
    }
    else if (drag.kind === 'orbit' || (drag.kind === 'click' && drag.touch && view === 'free')) { free.yaw += dx * 0.006; free.pitch = Math.max(0.15, Math.min(1.5, free.pitch + dy * 0.005)); }
    else if (drag.kind === 'swing') aimCam = Math.max(-1.2, Math.min(1.2, aimCam + dx * 0.004));
    else if (drag.kind === 'click' && drag.touch && aiming()) aimAt(e);   // (a finger: drag to aim, let go to set)
  });
  window.addEventListener('pointerup', e => {
    const d = drag; drag = null;
    if (!d || !api.active) return;
    if (d.kind === 'place') { setPlace(d.from); return; }
    if (d.kind !== 'click') return;
    if (d.moved && !d.touch) return;
    // a click: call a pocket (shooting the 8), or, aiming, set the aim and go back to free cam
    if (needCall() && !game.shooting) { const r = ringUnder(e); if (r >= 0) { game.called = r; drawInfo(); return; } }
    if (!aiming() || e.target !== canvas) return;
    aimAt(e);
    setView('free');
  });
  function aimAt(e) {
    const p = tablePoint(e), c = pool.balls[0];
    if (p && Math.hypot(p.x - c.x, p.z - c.z) > R * 1.5) { shot.angle = Math.atan2(p.z - c.z, p.x - c.x); dirty = true; }
  }
  canvas.addEventListener('wheel', e => {
    if (!api.active) return;
    e.preventDefault();
    if (view === 'free') free.dist = Math.max(1.2, Math.min(7, free.dist * (1 + e.deltaY * 0.001)));
    else if (view === 'aim') aimZoom = Math.max(0.4, Math.min(1.6, aimZoom * (1 + e.deltaY * 0.001)));
  }, { passive: false });
  // ball in hand: drag the cue ball where you want it (or just shoot from where it is)
  function movePlace(e) {
    const p = tablePoint(e);
    if (!p) return;
    const head = -T.L / 4;
    const x = Math.max(-T.L / 2 + R, Math.min(game.inHand === 'kitchen' ? head : T.L / 2 - R, p.x)), z = Math.max(-T.W / 2 + R, Math.min(T.W / 2 - R, p.z));
    const b = pool.balls[0];
    b.x = x; b.z = z; b.y = 0; b.state = 'rest';
    meshes[0].m.material.transparent = true;
    meshes[0].m.material.opacity = pool.freeSpot(x, z, 0) ? 1 : 0.4;
    dirty = true;
  }
  function setPlace(from) {
    const b = pool.balls[0];
    meshes[0].m.material.opacity = 1; meshes[0].m.material.transparent = false;
    if (!pool.freeSpot(b.x, b.z, 0)) { b.x = from.x; b.z = from.z; popUp('NO ROOM', 'try another spot', 1.1); }
    dirty = true;
  }
  // the power: press on the bar (the mouse locks to it), pull down for more, push up for less; let go and it stays.
  // Then SHOOT.
  let powering = null;
  function setPower(p) { shot.power = Math.max(0.03, Math.min(1, p)); powerFill.style.height = (shot.power * 100) + '%'; powerLab.textContent = Math.round(shot.power * 100) + '%'; dirty = true; }
  setPower(shot.power);
  powerBar.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    if (!myTurn() || game.shooting) return;
    powering = { y: e.clientY, touch: e.pointerType !== 'mouse' };
    if (!powering.touch && powerBar.requestPointerLock) { try { powerBar.requestPointerLock(); } catch (err) {} }
    else { try { powerBar.setPointerCapture(e.pointerId); } catch (err) {} }
  });
  document.addEventListener('mousemove', e => {
    if (!powering || powering.touch) return;
    if (document.pointerLockElement === powerBar) setPower(shot.power + e.movementY / 320);
    else { setPower(shot.power + (e.clientY - powering.y) / 320); powering.y = e.clientY; }
  });
  powerBar.addEventListener('pointermove', e => { if (powering && powering.touch) { setPower(shot.power + (e.clientY - powering.y) / 260); powering.y = e.clientY; } });
  const stopPower = () => { if (!powering) return; powering = null; if (document.pointerLockElement === powerBar) document.exitPointerLock(); };
  window.addEventListener('pointerup', stopPower);
  window.addEventListener('mouseup', stopPower);
  $('poolShoot').addEventListener('click', e => { e.currentTarget.blur(); strikeNow(); });
  let lunge = null;   // { t }: the cue driving forward into the ball, then the shot goes
  function strikeNow() {
    if (lunge || game.shooting || game.over || !myTurn() || pool.balls[0].state !== 'rest') return;
    if (game.inHand && !pool.freeSpot(pool.balls[0].x, pool.balls[0].z, 0)) { popUp('NO ROOM', 'move the cue ball first', 1.2); return; }
    if (needCall() && game.called < 0) { popUp('CALL THE 8', 'click a pocket ring first'); return; }
    lunge = { t: 0 };
  }
  // the spin picture: where the tip meets the ball
  function setSpin(e) {
    const r = spinPad.getBoundingClientRect();
    let sx = ((e.clientX - r.left) / r.width - 0.5) / 0.4, sy = -((e.clientY - r.top) / r.height - 0.5) / 0.4;
    const m = Math.hypot(sx, sy); if (m > 1) { sx /= m; sy /= m; }
    shot.side = Math.round(sx * 20) / 20; shot.height = Math.round(sy * 20) / 20;
    drawSpin();
  }
  let spinning = false;
  spinPad.addEventListener('pointerdown', e => { e.stopPropagation(); if (!myTurn()) return; spinning = true; try { spinPad.setPointerCapture(e.pointerId); } catch (err) {} setSpin(e); });
  spinPad.addEventListener('pointermove', e => { if (spinning) setSpin(e); });
  spinPad.addEventListener('pointerup', () => { spinning = false; });
  spinPad.addEventListener('dblclick', () => { if (myTurn()) { shot.side = shot.height = 0; drawSpin(); } });
  window.addEventListener('keydown', e => {
    if (!api.active) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { if (document.pointerLockElement) return; leave(); return; }
    if (k === '1') setView(view === 'aim' ? 'free' : 'aim');
    else if (k === '2') setView(view === 'top' ? 'free' : 'top');
    if (!myTurn() || game.shooting) return;
    if (k === 'arrowleft' || k === 'arrowright') { shot.angle += (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 0.0004 : 0.004); dirty = true; e.preventDefault(); }
    if (k === 'arrowup' || k === 'arrowdown') { setPower(shot.power + (k === 'arrowdown' ? 0.02 : -0.02)); e.preventDefault(); }
    if (k === 'w') { shot.elevation = Math.min(1.4, shot.elevation + 2 * Math.PI / 180); drawSpin(); }
    if (k === 's') { shot.elevation = Math.max(0, shot.elevation - 2 * Math.PI / 180); drawSpin(); }
    const sp = 0.1;
    if (k === 'i') { shot.height = Math.min(1, shot.height + sp); drawSpin(); }
    if (k === 'k') { shot.height = Math.max(-1, shot.height - sp); drawSpin(); }
    if (k === 'j') { shot.side = Math.max(-1, shot.side - sp); drawSpin(); }
    if (k === 'l') { shot.side = Math.min(1, shot.side + sp); drawSpin(); }
  });

  // ---------- In and out ----------
  function leave() {
    api.active = false;
    if (game.mode === 'online') { standOnline(); game.mode = null; }
    document.body.classList.remove('pooling');
    menu.classList.remove('up');
    stickHolder.visible = false;
    for (const l of Object.values(lines)) l.visible = false;
    ghost.visible = false;
    for (const ring of rings) ring.visible = false;
    camera.up.set(0, 1, 0);
    onExit();
  }
  const api = {
    group, active: false,
    enter() {
      api.active = true;
      document.body.classList.add('pooling');
      cam.pos.copy(camera.position); cam.look.set(0, T.BED, 0);
      setView(view);
      if (!game.mode || game.over || (game.mode === 'watch' && !bothSeated())) { if (game.mode === 'watch') game.mode = null; showMenu(); }
      else { drawInfo(); dirty = true; }
    },
    update(dt, t) {
      if (game.shooting) {
        pool.step(dt);
        readEvents();
        camT += dt;
        if (!pool.moving()) { game.shooting = false; camT = 0; judge(); }
      } else camT = 0;
      if (lunge) { lunge.t += dt; if (lunge.t >= 0.12) { lunge = null; shoot(shot.power); } }
      if (game.mode === 'cpu' && me().cpu && !game.shooting && !game.over && !game.thinking && !cpuMove) cpuTurn();
      cpuTick(dt);
      sendAim(t);
      drawBalls(dt);
      if (!api.active) return;
      // your turn (the first one too): start in aiming
      const ready = !!game.mode && myTurn() && !game.shooting && !game.over && !game.thinking && !lunge && pool.balls[0].state === 'rest'
        && !(game.mode === 'online' && !bothSeated()) && !menu.classList.contains('up');
      if (ready && !wasReady) setView('aim');
      else if (!ready && view === 'aim' && !game.shooting && !lunge && game.mode && !myTurn()) setView('free');   // (not your turn: back to free cam)
      wasReady = ready;
      if (dirty) predict();
      drawStick(t);
      const calling = needCall() && !game.shooting;
      rings.forEach((r, i) => {
        r.visible = calling;
        r.material.opacity = i === game.called ? 0.95 : 0.35 + 0.25 * Math.sin(t * 4);
        r.material.color.set(i === game.called ? 0xffd36a : 0xffffff);
      });
      placeCamera(dt);
    }
  };
  if (net) {   // (online: the seats and the shots, shared through the database)
    net.listen('seats', seatsChanged);
    net.listen('shot', msg => { shotArrived(msg); firstShot = false; });
    net.listen('after', afterArrived);
    net.listen('aim', aimArrived);
  }
  drawBalls(0);
  return api;
}
// >>>>> END OF FILE: HangoutRoom/pool/game.js <<<<<
