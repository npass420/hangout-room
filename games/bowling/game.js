// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/bowling/game.js <<<<<
// The bowling game, rolled on the alley's lane (rooms/bowling/alley.js starts it when you click the lane).
// The physics is games/bowling/physics.js; this file is everything you see and touch. Pins aren't in yet: this is the
// roll itself, which is the part worth getting right first.
//   Your ball  🎳 the rack: pick the weight, the skin and the colour of its swirl. Only the weight changes the roll
//              (a heavy one can't be thrown as fast and takes a bit more to spin up); the rest is yours. Your pick is
//              kept, so you aren't building it again every frame.
//   Aiming     a turn starts behind the ball looking down the lane: ← → slide where you stand across the boards,
//              moving the mouse turns the line, click sets it. 🎯 aims again. The glowing line shows where the ball
//              really goes, hook and all, worked out by running the physics ahead.
//   Spin       the dial (bottom right) or J and L: how far the ball's axis is tilted over. None of it rolls straight.
//              The more there is, the harder it comes back off the dry boards at the end.
//   Power      the bar on the right: press and pull down for more, up for less; it stays where you leave it. ROLL
//              lets it go. More speed means it slides further before it bites, so it breaks later and hooks less.
//   Views      🎯 aim, ⬆ down the lane from above, otherwise you're stood on the approach (right-drag to look).
//              While it's rolling the camera runs with the ball.
//   makeBowling({ scene, camera, canvas, renderer, myName, onExit, baseFov })
//     .group       (add to the scene: the ball and the aim line)
//     .active      are you up at the lane
//     .enter()     step up
//     .update(dt, t)
// =====================================================================================================================
import * as THREE from 'three';
import { Alley, PIN_SPOTS, pinPose } from './physics.js';
import { LANE, board } from './lane.js';
import { ball as makeBall, pin as makePin, SKINS } from './bowlset.js';
import { sfx } from '../../shared/sounds.js';

const WEIGHTS = [10, 11, 12, 13, 14, 15, 16];        // pounds, as a real rack
const GLOWS = [
  ['Violet', '#b05cff'], ['Ice', '#3ad6ff'], ['Rose', '#ff4fa8'],
  ['Mint', '#4affd0'], ['Amber', '#ffa63a'], ['Deep blue', '#2a6bff']
];
const SPEED_MIN = 5.2;
const maxSpeedFor = w => 10.6 - (w - 10) * 0.23;     // (a heavier ball can't be thrown as fast)
const revFor = w => 22 - (w - 10) * 0.6;             // (and takes a little more to spin up)

export function makeBowling({ scene, camera, canvas, renderer, myName, onExit, onScore, baseFov = 60 }) {
  const group = new THREE.Group();
  const alley = new Alley();

  // ---------- Your ball ----------
  const kit = { weight: 14, skin: 'nebula', glow: '#b05cff' };
  try {
    const saved = JSON.parse(localStorage.getItem('havenBowlKit') || 'null');
    if (saved && saved.weight) Object.assign(kit, saved);
  } catch (e) {}
  const saveKit = () => { try { localStorage.setItem('havenBowlKit', JSON.stringify(kit)); } catch (e) {} };

  const ballMesh = makeBall(kit.skin, kit.glow);
  group.add(ballMesh);
  const spinQ = new THREE.Quaternion();   // (how far the ball has turned, kept as its own turning)

  // ---------- The pins ----------
  const pinMeshes = new Map();        // pin number -> its model
  const pinAxis = new THREE.Vector3();
  for (const spot of PIN_SPOTS) {
    const m = makePin();
    m.position.set(spot.x, 0, spot.z);
    group.add(m);
    pinMeshes.set(spot.n, m);
  }
  function showPins() {
    for (const [n, m] of pinMeshes) {
      const p = alley.pins.find(q => q.n === n);
      m.visible = !!p && !p.gone;
      if (!p || p.gone) continue;
      const pose = pinPose(p);
      m.position.set(pose.x, pose.y, pose.z);
      m.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
    }
  }
  const frame = { ball: 1, first: 0 };   // (two balls a frame; the scorecard itself comes with the screen)

  // ---------- The aim line: glowing beads along the path the ball really takes ----------
  const BEADS = 90;
  const beadGeo = new THREE.SphereGeometry(0.022, 8, 6);
  const beadMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(kit.glow).multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0.9 });
  const beads = new THREE.InstancedMesh(beadGeo, beadMat, BEADS);
  beads.frustumCulled = false;
  beads.userData.glow = true;
  group.add(beads);
  const landing = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.1, 24), new THREE.MeshBasicMaterial({
    color: new THREE.Color(kit.glow).multiplyScalar(2), toneMapped: false, transparent: true, opacity: 0.85, depthWrite: false }));
  landing.rotation.x = -Math.PI / 2;
  landing.userData.glow = true;
  group.add(landing);

  // ---------- The throw being set up ----------
  const shot = { x: board(22), angle: 0.021, side: 0.45, power: 0.62 };
  let view = 'aim', rolling = false, dirty = true, held = new Set(), counted = false;
  let free = { yaw: 0, pitch: -0.08 }, camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  let rollT = 0, settleT = 0;

  const speed = () => SPEED_MIN + shot.power * (maxSpeedFor(kit.weight) - SPEED_MIN);
  const throwArgs = () => ({ x: shot.x, angle: shot.angle, speed: speed(), side: shot.side, rev: revFor(kit.weight), lbs: kit.weight });

  // ---------- The screen parts: the same smoked glass and gold as the pool table ----------
  const css = document.createElement('style');
  css.textContent = `
    #bowlUI { display: none; }
    body.bowling #bowlUI { display: block; }
    body.bowling #hint, body.bowling #ui h1 { display: none; }
    #bowlBar { position: fixed; left: 14px; bottom: 66px; z-index: 16; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
    #bowlBar button, #bowlRack button, #bowlSpinWrap button { margin: 0; border: none; cursor: pointer; font: inherit; }
    #bowlBar button { display: flex; align-items: center; height: 44px; max-width: 44px; padding: 0; border-radius: 22px; overflow: hidden;
      white-space: nowrap; font-size: 19px; color: #f3e6cf; transition: max-width 0.22s ease, box-shadow 0.2s, transform 0.12s;
      background: linear-gradient(180deg, rgba(30,22,15,0.86), rgba(14,10,8,0.8)); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
      box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(233,201,143,0.45), inset 0 1px 0 rgba(255,236,190,0.15); }
    #bowlBar button .ic { flex: 0 0 44px; text-align: center; }
    #bowlBar button .lab { padding-right: 16px; font: 600 15px Georgia, serif; letter-spacing: 0.06em; font-variant: small-caps; color: #ffe2a3; }
    #bowlBar button:hover { max-width: 210px; box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,226,163,0.9), 0 0 14px rgba(255,205,120,0.45); }
    #bowlBar button:active { transform: scale(0.96); }
    #bowlBar button.on { background: linear-gradient(180deg, #f8e2ae, #e6c07a 48%, #c99a4c); color: #2a1c10; }
    #bowlBar button.on .lab { color: #2a1c10; }
    #bowlInfo { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 16; padding: 7px 18px; border-radius: 16px;
      color: #f3e6cf; font-size: 14px; letter-spacing: 0.02em; text-align: center; white-space: nowrap;
      background: linear-gradient(180deg, rgba(30,22,15,0.86), rgba(14,10,8,0.8)); backdrop-filter: blur(6px);
      box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(233,201,143,0.45); }
    #bowlInfo b { color: #ffe2a3; text-shadow: 0 0 8px rgba(255,190,90,0.65); }
    #bowlPower { position: fixed; right: 18px; top: 50%; transform: translateY(-50%); z-index: 16; width: 46px; height: 260px; border-radius: 23px;
      touch-action: none; cursor: ns-resize; overflow: hidden;
      background: linear-gradient(180deg, rgba(30,22,15,0.86), rgba(14,10,8,0.8));
      box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(233,201,143,0.45); }
    #bowlPower .fill { position: absolute; left: 0; right: 0; top: 0; height: 0%;
      background: linear-gradient(#fff0c4, #ffcf6a 35%, #ff9a3a 75%, #ff5a2a); opacity: 0.95; box-shadow: 0 0 14px rgba(255,170,60,0.6); }
    #bowlPower::after { content: ''; position: absolute; inset: 0; pointer-events: none; border-radius: inherit;
      background: repeating-linear-gradient(180deg, transparent 0 25%, rgba(255,226,163,0.18) 25% calc(25% + 1px)); }
    #bowlPower .lab { position: absolute; left: 0; right: 0; bottom: 8px; text-align: center; font-size: 11px; color: #ffe2a3;
      font-weight: 600; text-shadow: 0 1px 2px #000; pointer-events: none; }
    #bowlRoll { position: fixed; right: 10px; top: calc(50% - 130px - 72px); z-index: 16; width: 62px; height: 62px; border-radius: 50%; border: none;
      cursor: pointer; font: 800 12px Georgia, serif; letter-spacing: 0.06em; color: #2a1c10; margin: 0;
      background: radial-gradient(circle at 38% 32%, #fff3cc, #ffcf6a 45%, #e8902a 80%, #b9601a);
      box-shadow: 0 0 18px rgba(255,170,60,0.7), 0 4px 12px rgba(0,0,0,0.5), inset 0 0 0 2px rgba(255,236,190,0.6); transition: transform 0.1s; }
    #bowlRoll:active { transform: scale(0.95); }
    #bowlRoll[disabled] { filter: grayscale(0.7) brightness(0.6); cursor: default; }
    #bowlSpinWrap { position: fixed; right: 18px; bottom: 82px; z-index: 16; display: flex; flex-direction: column; align-items: center; gap: 6px;
      padding: 10px 12px; border-radius: 18px; color: #ffe2a3; font-size: 13px;
      background: linear-gradient(180deg, rgba(30,22,15,0.86), rgba(14,10,8,0.8));
      box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(233,201,143,0.45); }
    #bowlSpin { width: 132px; height: 52px; border-radius: 26px; position: relative; cursor: ew-resize; touch-action: none;
      background: rgba(0,0,0,0.45); box-shadow: inset 0 0 0 1px rgba(233,201,143,0.4); overflow: hidden; }
    #bowlSpin .mid { position: absolute; left: 50%; top: 6px; bottom: 6px; width: 1px; background: rgba(233,201,143,0.5); }
    #bowlSpin .knob { position: absolute; top: 50%; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%;
      background: radial-gradient(circle at 35% 35%, #fff3cc, #ffb347 60%, #e0701a); box-shadow: 0 0 10px rgba(255,150,40,0.8); pointer-events: none; }
    #bowlSpinLab { letter-spacing: 0.04em; }
    #bowlRack { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 31; display: none; padding: 18px 22px; border-radius: 20px;
      color: #f3e6cf; text-align: center; min-width: 320px;
      background: linear-gradient(180deg, rgba(32,24,16,0.94), rgba(14,10,8,0.92)); backdrop-filter: blur(10px);
      box-shadow: 0 16px 44px rgba(0,0,0,0.65), inset 0 0 0 1px rgba(233,201,143,0.6); }
    #bowlRack.up { display: block; }
    #bowlRack h3 { margin: 0 0 4px; color: #ffe2a3; font: 700 22px Georgia, serif; font-variant: small-caps; letter-spacing: 0.1em; }
    #bowlRack h4 { margin: 14px 0 6px; font: 600 12px Georgia, serif; letter-spacing: 0.12em; color: #c9a86a; text-transform: uppercase; }
    #bowlRack .row { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
    #bowlRack .row button { padding: 7px 12px; border-radius: 11px; font-size: 14px; background: rgba(233,201,143,0.12); color: #f3e6cf;
      box-shadow: inset 0 0 0 1px rgba(233,201,143,0.35); }
    #bowlRack .row button.on { background: linear-gradient(180deg, #f8e2ae, #e6c07a 48%, #c99a4c); color: #2a1c10; }
    #bowlRack .row button.swatch { width: 34px; height: 34px; padding: 0; border-radius: 50%; }
    #bowlRack .done { margin-top: 16px; padding: 9px 26px; border-radius: 12px; font-size: 15px;
      background: linear-gradient(180deg, #f8e2ae, #e6c07a 48%, #c99a4c); color: #2a1c10; }
    #bowlRack .note { display: block; margin-top: 8px; font-size: 12px; opacity: 0.7; }
    #bowlPop { position: fixed; left: 50%; top: 36%; transform: translate(-50%, -50%) scale(0.6); z-index: 30; pointer-events: none; opacity: 0;
      font: 800 56px Georgia, serif; font-variant: small-caps; letter-spacing: 0.08em; color: #fff6dc; white-space: nowrap;
      text-shadow: 0 0 6px #ffe2a3, 0 0 16px #ffc24a, 0 0 34px rgba(255,150,30,0.85); transition: opacity 0.25s, transform 0.35s cubic-bezier(.2,1.6,.4,1); }
    #bowlPop.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    #bowlPop small { display: block; font-size: 20px; font-weight: 600; margin-top: 6px; font-variant: normal; }
    @media (max-width: 700px) { #bowlPop { font-size: 38px; } #bowlPower { height: 200px; } }`;
  document.head.appendChild(css);

  const ui = document.createElement('div');
  ui.id = 'bowlUI';
  ui.innerHTML = `
    <div id="bowlBar">
      <button id="bowlExit"><span class="ic">🚪</span><span class="lab">Leave Lane</span></button>
      <button id="bowlRackBtn"><span class="ic">🎳</span><span class="lab">Your Ball</span></button>
      <button id="bowlReset"><span class="ic">↻</span><span class="lab">Ball Back</span></button>
      <button data-view="top"><span class="ic">⬆</span><span class="lab">Down The Lane</span></button>
      <button data-view="aim"><span class="ic">🎯</span><span class="lab">Aim</span></button>
    </div>
    <div id="bowlInfo"></div>
    <button id="bowlRoll" title="Let it go">ROLL</button>
    <div id="bowlPower" title="Press and pull down for more speed, up for less"><div class="fill"></div><div class="lab">50%</div></div>
    <div id="bowlSpinWrap">
      <div id="bowlSpin"><div class="mid"></div><div class="knob"></div></div>
      <div id="bowlSpinLab">Hook</div>
    </div>`;
  document.body.appendChild(ui);
  const rack = document.createElement('div'); rack.id = 'bowlRack'; document.body.appendChild(rack);
  const pop = document.createElement('div'); pop.id = 'bowlPop'; document.body.appendChild(pop);
  const $ = id => document.getElementById(id);
  const info = $('bowlInfo'), powerBar = $('bowlPower'), powerFill = powerBar.querySelector('.fill'),
        powerLab = powerBar.querySelector('.lab'), spinPad = $('bowlSpin'), spinKnob = spinPad.querySelector('.knob'),
        spinLab = $('bowlSpinLab'), rollBtn = $('bowlRoll');

  let popTimer = 0;
  function popUp(text, sub = '', secs = 2) {
    pop.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
    clearTimeout(popTimer); popTimer = setTimeout(() => pop.classList.remove('show'), secs * 1000);
  }

  // ---------- Drawing the dials ----------
  function drawPower() {
    powerFill.style.height = (shot.power * 100) + '%';
    powerLab.textContent = speed().toFixed(1) + ' m/s';
  }
  function drawSpin() {
    spinKnob.style.left = (50 + shot.side * 44) + '%';
    const n = Math.abs(shot.side);
    spinLab.textContent = n < 0.06 ? 'Straight' : `${n < 0.35 ? 'Easy' : n < 0.7 ? 'Strong' : 'Big'} hook ${shot.side > 0 ? 'left' : 'right'}`;
    dirty = true;
  }
  function drawInfo() {
    const b = 20 - shot.x / LANE.BOARD;
    info.innerHTML = rolling ? '<b>Rolling…</b>'
      : lineSet ? `Board <b>${b.toFixed(0)}</b> · ${kit.weight} lb · line <b>${(shot.angle * 180 / Math.PI).toFixed(1)}°</b> · 🎯 to aim again`
                : `Turning the line — <b>click to set it</b> · line <b>${(shot.angle * 180 / Math.PI).toFixed(1)}°</b>`;
  }

  // ---------- The rack card: weight, skin, the swirl's colour ----------
  function showRack() {
    rack.innerHTML = `<h3>Your ball</h3>
      <h4>Weight</h4><div class="row" id="rowW"></div>
      <h4>Skin</h4><div class="row" id="rowS"></div>
      <h4>Swirl</h4><div class="row" id="rowG"></div>
      <button class="done" id="rackDone">Take it</button>
      <small class="note">Only the weight changes how it rolls</small>`;
    rack.classList.add('up');
    const rowW = $('rowW'), rowS = $('rowS'), rowG = $('rowG');
    for (const w of WEIGHTS) {
      const b = document.createElement('button');
      b.textContent = w + ' lb';
      b.classList.toggle('on', w === kit.weight);
      b.addEventListener('click', () => { kit.weight = w; saveKit(); showRack(); drawPower(); drawInfo(); dirty = true; });
      rowW.appendChild(b);
    }
    for (const s of SKINS) {
      const b = document.createElement('button');
      b.textContent = s.name;
      b.classList.toggle('on', s.key === kit.skin);
      b.addEventListener('click', () => { kit.skin = s.key; saveKit(); ballMesh.userData.setSkin(s.key); showRack(); });
      rowS.appendChild(b);
    }
    for (const [name, hex] of GLOWS) {
      const b = document.createElement('button');
      b.className = 'swatch' + (hex === kit.glow ? ' on' : '');
      b.title = name;
      b.style.background = hex;
      b.style.boxShadow = hex === kit.glow ? `0 0 0 2px #ffe2a3, 0 0 14px ${hex}` : `inset 0 0 0 1px rgba(233,201,143,0.35)`;
      b.addEventListener('click', () => {
        kit.glow = hex; saveKit();
        ballMesh.userData.setGlow(hex);
        beadMat.color.set(hex).multiplyScalar(2.2);
        landing.material.color.set(hex).multiplyScalar(2);
        showRack();
      });
      rowG.appendChild(b);
    }
    $('rackDone').addEventListener('click', () => rack.classList.remove('up'));
  }

  // ---------- Working out the path ahead, and drawing it as beads ----------
  const m4 = new THREE.Matrix4();
  function predict() {
    dirty = false;
    const { path, gutter } = alley.predict(throwArgs(), 0.035);
    const n = Math.min(BEADS, path.length);
    for (let i = 0; i < BEADS; i++) {
      if (i < n) {
        const p = path[Math.floor(i * (path.length - 1) / Math.max(1, BEADS - 1))];
        m4.makeTranslation(p.x, LANE.BALL_R * 0.35, p.z);
      } else m4.makeTranslation(0, -99, 0);
      beads.setMatrixAt(i, m4);
    }
    beads.instanceMatrix.needsUpdate = true;
    const last = path[path.length - 1];
    landing.position.set(last.x, 0.006, Math.max(last.z, LANE.END + 0.1));
    landing.material.color.set(gutter ? 0xff4040 : kit.glow).multiplyScalar(2);
    beadMat.color.set(gutter ? 0xff4040 : kit.glow).multiplyScalar(2.2);
  }
  const showAimLine = on => { beads.visible = on; landing.visible = on; };

  // ---------- Letting it go ----------
  function roll() {
    if (rolling) return;
    alley.throwBall(throwArgs());
    rolling = true; rollT = 0; settleT = 0;
    showAimLine(false);
    rollBtn.disabled = true;
    sfx.skeeRelease ? sfx.skeeRelease(1) : null;
    drawInfo();
  }
  function newFrame() {
    frame.ball = 1; frame.first = 0;
    alley.rack();
    showPins();
    if (onScore) onScore('HAVEN LANES', 'ten standing');
  }
  function reset() {
    rolling = false;
    alley.ball.state = 'rest';
    alley.ball.x = shot.x; alley.ball.y = LANE.BALL_R; alley.ball.z = 0;
    alley.ball.vx = alley.ball.vy = alley.ball.vz = 0;
    alley.ball.wx = alley.ball.wy = alley.ball.wz = 0;
    spinQ.identity();
    ballMesh.quaternion.identity();
    rollBtn.disabled = false;
    showAimLine(true);
    dirty = true;
    view = 'aim';
    lineSet = true;        // (your line stays as you set it, roll after roll, until you press 🎯)
    drawInfo();
  }

  // ---------- What went down ----------
  function countThem() {
    const down = alley.knockedDown();
    const got = down - frame.first;
    const left = 10 - down;
    if (frame.ball === 1 && down === 10) {
      popUp('Strike', 'all ten', 2.6);
      if (onScore) onScore('STRIKE', 'all ten down');
      frame.ball = 1; frame.first = 0;
      alley.rack();
    } else if (frame.ball === 2 && down === 10) {
      popUp('Spare', `${got} with the second`, 2.6);
      if (onScore) onScore('SPARE', 'all ten down');
      frame.ball = 1; frame.first = 0;
      alley.rack();
    } else if (frame.ball === 1) {
      popUp(String(got), left === 1 ? 'one standing' : `${left} standing`, 2.2);
      if (onScore) onScore(String(got), left === 1 ? 'one standing' : `${left} standing`);
      frame.ball = 2;
      frame.first = down;
      alley.rack(alley.standing());        // (the deadwood is swept, whatever's still up stays where it is)
    } else {
      popUp(String(frame.first + got), `${left} left standing`, 2.2);
      if (onScore) onScore(String(frame.first + got), 'open frame');
      frame.ball = 1; frame.first = 0;
      alley.rack();
    }
    showPins();
  }

  // ---------- The camera ----------
  const EYE_ON_APPROACH = 1.55;
  function placeCamera(dt) {
    const b = alley.ball;
    if (rolling) {
      // running with the ball: a little behind it and above, looking at where it's heading
      const nearDeck = b.z < LANE.HEAD + 3.2;
      const wantZ = nearDeck ? LANE.HEAD + 3.4 : b.z + 2.4;      // (it stops running and lets the ball arrive)
      camPos.lerp(new THREE.Vector3(b.x * 0.5, nearDeck ? 1.1 : 0.95, wantZ), Math.min(1, dt * 3.4));
      camLook.lerp(nearDeck ? new THREE.Vector3(0, 0.3, LANE.HEAD - 0.5)
                            : new THREE.Vector3(b.x * 0.4, 0.25, b.z - 3.5), Math.min(1, dt * 3.4));
    } else if (view === 'top') {
      camPos.lerp(new THREE.Vector3(0, 2.15, -1.6), Math.min(1, dt * 3));          // (high, but still under the arch)
      camLook.lerp(new THREE.Vector3(0, 0, LANE.HEAD * 0.72), Math.min(1, dt * 3));
    } else if (view === 'aim') {
      camPos.lerp(new THREE.Vector3(shot.x * 0.9, 0.62, 1.55), Math.min(1, dt * 5));
      camLook.lerp(new THREE.Vector3(shot.x + Math.sin(shot.angle) * 9, 0.18, -9), Math.min(1, dt * 5));
    } else {
      const look = new THREE.Vector3(
        shot.x - Math.sin(free.yaw) * 6, EYE_ON_APPROACH + Math.sin(free.pitch) * 6, 2.2 - Math.cos(free.yaw) * 6);
      camPos.lerp(new THREE.Vector3(shot.x, EYE_ON_APPROACH, 2.2), Math.min(1, dt * 4));
      camLook.lerp(look, Math.min(1, dt * 4));
    }
    camera.position.copy(camPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(camLook);
  }
  function setView(v) {
    view = v;
    for (const b of document.querySelectorAll('#bowlBar button[data-view]')) b.classList.toggle('on', b.dataset.view === v);
    if (v === 'aim') showAimLine(true);
  }

  // ---------- Pointer and keys ----------
  let powerDrag = null, spinDrag = false, aimDrag = null;
  powerBar.addEventListener('pointerdown', e => {
    powerBar.setPointerCapture(e.pointerId);
    powerDrag = { y: e.clientY, from: shot.power };
  });
  powerBar.addEventListener('pointermove', e => {
    if (!powerDrag) return;
    shot.power = Math.max(0.05, Math.min(1, powerDrag.from + (e.clientY - powerDrag.y) / 220));
    drawPower(); dirty = true;
  });
  const endPower = () => { powerDrag = null; };
  powerBar.addEventListener('pointerup', endPower);
  powerBar.addEventListener('pointercancel', endPower);

  const spinAt = e => {
    const r = spinPad.getBoundingClientRect();
    shot.side = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2.2));
    if (Math.abs(shot.side) < 0.05) shot.side = 0;
    drawSpin();
  };
  spinPad.addEventListener('pointerdown', e => { spinDrag = true; spinPad.setPointerCapture(e.pointerId); spinAt(e); });
  spinPad.addEventListener('pointermove', e => { if (spinDrag) spinAt(e); });
  spinPad.addEventListener('pointerup', () => { spinDrag = false; });

  rollBtn.addEventListener('click', roll);
  $('bowlExit').addEventListener('click', () => leave());
  $('bowlReset').addEventListener('click', () => { counted = false; newFrame(); reset(); });
  $('bowlRackBtn').addEventListener('click', () => rack.classList.contains('up') ? rack.classList.remove('up') : showRack());
  for (const b of document.querySelectorAll('#bowlBar button[data-view]')) {
    b.addEventListener('click', () => {
      b.blur();
      if (b.dataset.view === 'aim') { setView('aim'); aimAgain(); return; }
      setView(view === b.dataset.view ? 'free' : b.dataset.view);
    });
  }
  window.addEventListener('close-panels', () => rack.classList.remove('up'));

  // ---------- Aiming: the mouse is taken over and turns the line, a click sets it ----------
  // The mouse is properly locked while you're aiming (the browser hands over raw movement and hides the pointer), so
  // the line keeps turning however far you push and you never run out of screen edge. Click and the line is set: the
  // pointer comes back for the dials and ROLL, and the line stays put until you aim again. 🎯 takes it back.
  const AIM_SPEED = 0.14;        // (the screen's width, left to right, is about eight degrees of line)
  let lineSet = false, lastAimX = null;
  const locked = () => document.pointerLockElement === canvas;
  function grabMouse() {
    if (locked()) return;
    try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  function freeMouse() {
    lastAimX = null;
    if (locked()) { try { document.exitPointerLock(); } catch (e) {} }
  }
  function aimAgain() {
    lineSet = false;
    if (view !== 'aim' && view !== 'top') setView('aim');
    grabMouse();
    drawInfo();
  }
  function setLine() {
    lineSet = true;
    freeMouse();
    canvas.style.cursor = '';
    drawInfo();
  }
  document.addEventListener('pointerlockchange', () => {
    if (!locked() && api.active && !lineSet) lastAimX = null;   // (they pressed Esc out of the lock: the line still follows the mouse, just unlocked)
  });

  canvas.addEventListener('pointerdown', e => {
    if (!api.active) return;
    if (e.button === 2) { aimDrag = { x: e.clientX, y: e.clientY, yaw: free.yaw, pitch: free.pitch, look: true }; return; }
    if (!lineSet && !rolling) { setLine(); return; }   // (a click sets the line you're on)
    aimDrag = { x: e.clientX, y: e.clientY, yaw: free.yaw, pitch: free.pitch, look: false };
  });
  window.addEventListener('pointermove', e => {
    if (!api.active) return;
    if (aimDrag && aimDrag.look) {   // (right-drag still looks round, once the line is set)
      free.yaw = aimDrag.yaw - (e.clientX - aimDrag.x) * 0.004;
      free.pitch = Math.max(-0.9, Math.min(0.9, aimDrag.pitch - (e.clientY - aimDrag.y) * 0.004));
      if (view === 'aim' && lineSet) setView('free');
      return;
    }
    if (lineSet || rolling) return;
    // how far the mouse moved: the locked pointer's own movement, or the plain difference when it isn't locked
    let dx = locked() ? (e.movementX || 0) : (lastAimX == null ? 0 : e.clientX - lastAimX);
    lastAimX = e.clientX;
    if (!dx) return;
    shot.angle += dx * AIM_SPEED / window.innerWidth * (e.shiftKey ? 0.25 : 1);
    shot.angle = Math.max(-0.1, Math.min(0.1, shot.angle));
    dirty = true; drawInfo();
  });
  window.addEventListener('pointerup', () => { aimDrag = null; });

  window.addEventListener('keydown', e => {
    if (!api.active) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    held.add(k);
    if (k === '1') { setView('aim'); aimAgain(); }
    else if (k === '2') setView(view === 'top' ? 'free' : 'top');
    else if (k === 'j') { shot.side = Math.max(-1, +(shot.side - 0.05).toFixed(2)); drawSpin(); }
    else if (k === 'l') { shot.side = Math.min(1, +(shot.side + 0.05).toFixed(2)); drawSpin(); }
    else if (k === ' ') { e.preventDefault(); if (!rolling) roll(); }
    else if (k === 'escape') { if (!lineSet) setLine(); else leave(); }   // (the first Esc is the browser giving the mouse back, not you walking off)
    else if (k === 'r' && !e.ctrlKey) reset();
  });
  window.addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());

  // ---------- In and out ----------
  function leave() {
    api.active = false;
    freeMouse();
    canvas.style.cursor = '';
    document.body.classList.remove('bowling');
    rack.classList.remove('up');
    showAimLine(false);
    camera.fov = baseFov; camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    onExit();
  }

  const api = {
    group,
    active: false,
    enter() {
      api.active = true;
      document.body.classList.add('bowling');
      camPos.copy(camera.position);
      camLook.set(0, 0.2, -6);
      newFrame();
      reset();
      setView('aim');
      drawPower(); drawSpin(); drawInfo();
      aimAgain();
      popUp('Lane open', 'Turn with the mouse, click to set your line', 2.6);
    },
    update(dt, t) {
      const b = alley.ball;
      if (rolling) {
        alley.step(dt);
        rollT += dt;
        for (const ev of alley.events.splice(0)) {
          if (ev.type === 'gutter') { popUp('Gutter', '', 1.6); sfx.skeeGutter && sfx.skeeGutter(1); }
          else if (ev.type === 'roll') sfx.skeeThump && sfx.skeeThump(0.25);
          else if (ev.type === 'hit') sfx.skeeThump && sfx.skeeThump(0.6 + ev.hard * 0.4);
          else if (ev.type === 'click' && ev.hard > 0.25) sfx.skeeThump && sfx.skeeThump(ev.hard * 0.5);
          else if (ev.type === 'kickback') sfx.skeeThump && sfx.skeeThump(0.35);
          else if (ev.type === 'thud') sfx.skeeThump && sfx.skeeThump(ev.hard);
        }
        showPins();
        if (sfx.skeeRoll) sfx.skeeRoll(Math.min(1, Math.hypot(b.vx, b.vz) / 9) * (b.state === 'roll' ? 1 : 0.3));
        if (!alley.moving()) {
          settleT += dt;
          if (settleT > 1.6 && !counted) { counted = true; countThem(); }
          if (settleT > 3.6) { counted = false; reset(); }
        }
      } else if (dirty && api.active) predict();

      // the ball where the physics says, turning the way its spin says
      ballMesh.position.set(b.x, b.y, b.z);
      if (rolling) {
        const w = new THREE.Vector3(b.wx, b.wy, b.wz);
        const mag = w.length();
        if (mag > 1e-5) {
          spinQ.setFromAxisAngle(w.normalize(), mag * dt);
          ballMesh.quaternion.premultiply(spinQ);
        }
      }
      if (!api.active) return;
      canvas.style.cursor = (!lineSet && !rolling) ? 'none' : '';
      if (!rolling) {
        if (held.has('arrowleft')) { shot.x = Math.min(LANE.HALF - LANE.BALL_R, shot.x + 0.45 * dt); dirty = true; drawInfo(); }
        if (held.has('arrowright')) { shot.x = Math.max(-LANE.HALF + LANE.BALL_R, shot.x - 0.45 * dt); dirty = true; drawInfo(); }
        if (held.has('arrowup')) { shot.power = Math.min(1, shot.power + 0.35 * dt); drawPower(); dirty = true; }
        if (held.has('arrowdown')) { shot.power = Math.max(0.05, shot.power - 0.35 * dt); drawPower(); dirty = true; }
        ballMesh.position.set(shot.x, LANE.BALL_R, 0.12);
      }
      placeCamera(dt);
    }
  };
  reset();
  showPins();
  showAimLine(false);
  return api;
}
// >>>>> END OF FILE: Haven/games/bowling/game.js <<<<<
