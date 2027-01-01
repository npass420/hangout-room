// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/shooter.js <<<<<
// Star Shooter (Nate, Dec 12; reworked Dec 14): a shooter in the Arcade's cabinet, in the spirit of Silpheed and
// NieR's flying parts: you fly a field seen from above and aim all the way round with the mouse.
//   Controls   W A S D or arrows to fly (the ship eases into and out of moves and banks), the mouse to aim (the ship
//              turns to face it; Nate, Dec 14: no sight drawn, just your mouse pointer), hold the left mouse button or Space to fire, hold Shift to fly slow and precise (your
//              hit core shows: only that small dot counts), Esc to pause. Phones: drag anywhere to fly, it fires
//              straight ahead while you touch.
//   Ships      3, an extra one at 10,000 and 30,000 points, then every 30,000. (Nate, Dec 14) your shield takes the
//              first hit (any hit, an asteroid too) and comes back on its own 30 s after it breaks; then your hull takes
//              3 hits (HULL) from bullets or ramming ships and the ship goes down. With no shield up, an asteroid takes
//              the ship down outright. Losing a ship costs only the ship: you come back with a full hull and
//              everything you had.
//   Leveling   (Nate, Dec 14) no menus and no power ups: three level ups come at set times in the board (the board's
//              levels), each +15% damage on everything: the first gives double shot, the second speed +1 (the wings
//              open), the third missiles ×2 (two heavy homing missiles every 1.4 s).
//   Hitting    shots spark where they land, the target flashes and is knocked back, big kills freeze the action for a
//              blink. Every hit shows its own damage number: the real damage that hit did.
//   Enemies    board 1 has only the small fighter (the dart, enemies.js): fighters fly in from ahead and stay to fight,
//              moving round you and firing, until they're dead. The fighter fleet comes in as a formation and breaks off
//              to attack in pairs and threes.
//   Asteroids  (asteroids.js) drift in from ahead and split when shot: big into two medium, medium into two small,
//              small to dust. The asteroid wall slows the trip right down while a wall of rocks rolls in; the boss is
//              a minute long meteor shower of big rocks.
//   The board  one timeline from levels.js (about 3½ minutes, then the boss); it's clear once everything is dead or
//              gone. A gold journey bar under the scores fills as you fly through.
//   The fight  runs slower than real time (FIGHT) while the scenery rushes past (SCENERY).
//   The view   tipped about 55 degrees through a narrow lens, from above and behind you looking out ahead, as close
//              in as fits the whole field; it drifts with you a little side to side. Space streams past below (fx.js makeSpace): clouds,
//              stars, speed streaks, far off meteors, the board's planets.
//   startShooter({ renderer, envMap, onExit, phone })
//     takes over the screen with its own scene, glow and menus (title, pause, game over, all clear, all in gold);
//     gives back { frame(dt), stop() }: call frame every frame instead of drawing the room; onExit() is called when
//     you quit back to the Arcade (everything it made is cleaned up first).
// =====================================================================================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeShip } from './ship.js';
import { Glows, SHAPE, makeSpace, snd, FW, FH } from './fx.js';
import { makeKit, TYPES as SHIP_TYPES } from './enemies.js';
import { makeRocks, ROCK_TYPES } from './asteroids.js';
import { STAGES } from './levels.js';
const TYPES = { ...SHIP_TYPES, ...ROCK_TYPES };   // (every kind of target: the ships and the asteroid sizes)

const SHIP_S = 1.0;                          // the ship's size in the game
const FOE_S = 1.6;                           // the enemies' size in the game (their hit sizes grow with it)
const MIN_X = -FW / 2 + 0.4, MAX_X = FW / 2 - 0.4, MIN_Z = -4.4, MAX_Z = FH / 2 - 0.6;   // where you can fly: all but the top band, where formations gather
const CORE_R = 0.085;                        // your hit core
const SPEED0 = 5.6, SPEED_UP = 1.2, SLOW = 0.42;   // flying speed, and how much faster each speed step is (Nate, Dec 14: speed +1 at the second level up); slow mode
const ACCEL = 16;                            // how quickly the ship eases into and out of moves
const EXTRA = [10000, 30000];                // extra ships, then every 30,000 (Nate, Dec 13: losing a ship no longer resets you, so they're rarer)
const BULLET = 0.75;                         // all enemy bullet speeds (Nate: fewer and slower)
const FIGHT = 0.78;                          // (Nate, Dec 13: the fight runs slower than real time: enemies and their bullets move at this pace, the scenery doesn't)
const SCENERY = 2;                           // (and the scenery streams past this much faster: you feel the trip)
const POWER = {   // name, what each level does (Nate, Dec 14: double shot and missiles come with the level ups)
  multi:    { name: 'MULTI SHOT', what: ['double shot', '4 streams', '6 streams'] },
  missiles: { name: 'MISSILES',   what: ['2 homing missiles', '4 homing missiles', '6 homing missiles'] },
  // (kept for later: spec and upgrades between boards)
  spread:   { name: 'SPREAD SHOT', what: ['a fan of 4', 'a fan of 6', 'a fan of 10'] },
  laser:    { name: 'LASER',       what: ['a thin beam', 'a wide beam', 'a huge beam'] },
  option:   { name: 'DRONES',      what: ['1 drone', '2 drones'] }
};
const ROMAN = ['', 'I', 'II', 'III'];
const LEVEL_GIFTS = ['multi', 'speed', 'missiles'];             // (Nate, Dec 14: what the board's three level ups give, in order)
const DMG_UP = 0.15;                                            // (each level: +15% damage on everything you fire)
const HP_CREEP = 0.15;                                          // (each board: enemies have 15% more HP than the first board)
const HULL = 3;                                                 // (Nate, Dec 14: hits your ship takes before it goes down, after the shield)
const SHIELD_BACK = 30;                                         // (Nate, Dec 14: seconds after it breaks until your shield comes back on its own)
const LASER = [null, { w: 0.12, dps: 200 }, { w: 0.26, dps: 400 }, { w: 0.5, dps: 780 }];   // (all damage is real: the numbers you see)
const SPREAD = [null, 4, 6, 10];
const MISSILES = [0, 2, 4, 6];                                  // (missiles each launch: Nate, Dec 14: level 1 is 2)
const MISSILE_DMG = 80, MISSILE_EVERY = 1.4;                    // (slower firing, heavy damage, homing)
const MULTI = [null, 2, 4, 6];                                  // (straight streams at each level)

export function startShooter({ renderer, envMap = null, onExit = () => {}, phone = false }) {
  // ---------- The stage: scene, camera, light, glow ----------
  const prevExposure = renderer.toneMappingExposure;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020106);
  scene.fog = new THREE.Fog(0x05020b, 80, 420);   // (depth haze: far things (meteors) dim into the dark; the play field is much nearer than 90)
  scene.environment = envMap;
  scene.add(new THREE.AmbientLight(0x8877aa, 0.4));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-3, 10, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xb070ff, 0.9); rim.position.set(4, 4, -8); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 1400);   // (Nate, Dec 13: a narrower lens, so the far end of the field isn't tiny)
  const camBase = new THREE.Vector3(), camTarget = new THREE.Vector3(0, 0, 0.9);
  // (tipped about 45 degrees: from above and behind you, looking out ahead; as close in as fits the whole field, near
  // to far, with the near part filling the screen. FOLLOW: how much it drifts with you side to side)
  const TILT = 0.96, FOLLOW = 0.3;   // (Nate, Dec 13: more isometric, about 55 degrees, and closer: everything's bigger)
  function fit() {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    const dir = new THREE.Vector3(0, Math.cos(TILT), Math.sin(TILT)), corners = [[-FW / 2, -FH / 2 - 0.4], [FW / 2, -FH / 2 - 0.4], [-FW / 2 + 0.6, FH / 2 - 0.2], [FW / 2 - 0.6, FH / 2 - 0.2]];
    const p = new THREE.Vector3();
    for (let d = 6; d < 80; d += 0.1) {
      camera.position.copy(camTarget).addScaledVector(dir, d); camera.lookAt(camTarget); camera.updateMatrixWorld();
      if (corners.every(([x, z]) => { p.set(x, 0, z).project(camera); return Math.abs(p.x) <= 1 && Math.abs(p.y) <= 0.97; })) { camBase.copy(camera.position); return; }
    }
    camBase.copy(camera.position);
  }
  fit();
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType }));
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.85, 0.5, 0.82);
  // (Nate, Dec 14: the bloom's blur is cut off at one spread wide, which turns it into a box blur and draws squares round
  // small bright dots; this gives each blur a true round Gaussian, three spreads wide)
  for (const m of bloom.separableBlurMaterials) {
    const R = m.defines.KERNEL_RADIUS, sg = R / 3;
    m.uniforms.gaussianCoefficients.value = Array.from({ length: R }, (_, i) => Math.exp(-0.5 * i * i / (sg * sg)));
  }
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const onResize = () => { fit(); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight); if (typeof sizeNums === 'function') sizeNums(); };
  addEventListener('resize', onResize);

  let si = 0, stage = STAGES[0];
  let space = makeSpace(scene, stage.look);
  const eb = new Glows(scene, 1400, 0.62);    // enemy bullets
  const pb = new Glows(scene, 500, 0.56);     // your shots and rockets
  const fx = new Glows(scene, 1600, 0.68);    // sparks, rings, flashes
  const kit = makeKit({ envMap });
  const rocks = makeRocks({ envMap });
  eb.stretch = pb.stretch = fx.stretch = 1 / Math.cos(TILT);   // (round from the tipped camera)
  // ---------- Your ship ----------
  const ship = makeShip({ envMap });
  ship.group.scale.setScalar(SHIP_S);
  ship.group.rotation.order = 'YXZ';   // (it turns to face where you aim first, then banks)
  scene.add(ship.group);
  const MUZ = ship.muzzles.map(m => new THREE.Vector3(m.x * SHIP_S, 0, m.z * SHIP_S));   // (the two front barrels)
  const NOSE = new THREE.Vector3(0, 0, -0.45 * SHIP_S);                                     // (the single starting shot fires from the nose)
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLen: { value: 10 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uLen; varying vec2 vUv;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float core = smoothstep(0.35, 0.0, x), glow = smoothstep(1.0, 0.0, x);
        float flow = 0.75 + 0.25 * sin(vUv.y * uLen * 6.0 - uTime * 40.0);
        vec3 c = vec3(0.25, 1.0, 0.65) * glow * glow * 0.9 * flow + vec3(0.85, 1.0, 0.92) * core * 1.1;   // (slim and clear, so bullets near it still show)
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
  }));
  beam.visible = false; beam.position.y = 0.55; scene.add(beam);

  // ---------- The menus and the heads-up display (gold, polished) ----------
  const ui = document.createElement('div');
  ui.id = 'starShooter';
  ui.innerHTML = `
  <style>
    #starShooter { position: fixed; inset: 0; z-index: 60; font-family: Georgia, 'Times New Roman', serif; color: #f6e2b0; user-select: none; touch-action: none; }
    #starShooter .gold { background: linear-gradient(180deg, #fff4cc 0%, #f0c060 45%, #9a6420 100%); -webkit-background-clip: text; background-clip: text; color: transparent; filter: drop-shadow(0 0 6px rgba(255, 190, 80, 0.55)); }
    #starShooter .hud { position: absolute; top: 14px; font-size: 15px; letter-spacing: 2px; }
    #starShooter .hud b { display: block; font-size: 24px; letter-spacing: 1px; }
    #starShooter .journey { position: absolute; top: 74px; left: 50%; transform: translateX(-50%); width: min(44vw, 380px); text-align: center; font-size: 11px; letter-spacing: 3px; }
    #starShooter .journey .track { position: relative; margin-top: 4px; height: 4px; border-radius: 3px; background: rgba(20, 8, 30, 0.7); box-shadow: 0 0 0 1px rgba(240, 192, 96, 0.55); }
    #starShooter .journey .fill { height: 100%; width: 0; border-radius: 3px; background: linear-gradient(90deg, #a8702a, #ffd36a); box-shadow: 0 0 8px rgba(255, 200, 90, 0.8); position: relative; }
    #starShooter .journey .fill::after { content: ''; position: absolute; right: -6px; top: -4px; width: 12px; height: 12px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #eafff4, #2dffa0 50%, #06553a); box-shadow: 0 0 10px #2dffa0; }
    #starShooter .bossbar { position: absolute; top: 108px; left: 50%; transform: translateX(-50%); width: min(60vw, 520px); display: none; text-align: center; font-size: 13px; letter-spacing: 3px; }
    #starShooter .bossbar .track { margin-top: 5px; height: 10px; border-radius: 6px; background: rgba(20, 6, 30, 0.8); box-shadow: 0 0 0 1px rgba(240, 192, 96, 0.8), 0 0 14px rgba(200, 90, 255, 0.5); overflow: hidden; }
    #starShooter .bossbar .fill { height: 100%; width: 100%; background: linear-gradient(90deg, #ff5fd2, #c070ff 55%, #ffd36a); box-shadow: 0 0 12px #ff5fd2; transition: width 0.12s; }
    #starShooter .lives { position: absolute; left: 18px; bottom: 16px; display: flex; gap: 8px; }
    #starShooter .lives svg { width: 36px; height: 36px; filter: drop-shadow(0 0 5px rgba(255, 200, 90, 0.75)); }
    #starShooter .lvl { position: absolute; left: 18px; bottom: 44px; width: 170px; font-size: 13px; letter-spacing: 2px; }
    #starShooter .lvl small { display: block; font-size: 11px; letter-spacing: 2px; }
    #starShooter .hull { position: absolute; left: 200px; bottom: 18px; display: flex; gap: 6px; align-items: center; }
    #starShooter .hull i { width: 22px; height: 10px; border-radius: 5px; background: linear-gradient(180deg, #eafff4, #2dffa0 50%, #06553a); box-shadow: 0 0 0 1.5px #ffd36a, 0 0 10px #2dffa0; }
    #starShooter .hull i.gone { background: rgba(20, 8, 30, 0.7); box-shadow: 0 0 0 1px rgba(255, 211, 106, 0.5); }
    #starShooter .hull span { font-size: 11px; letter-spacing: 2px; margin-left: 4px; }
    #starShooter .nums { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
    #starShooter .flash { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(circle at 50% 70%, rgba(255, 250, 220, 1), rgba(255, 210, 120, 0.6) 40%, rgba(255, 190, 80, 0) 75%); }
    #starShooter .powers { position: absolute; right: 18px; bottom: 14px; display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; max-width: 60vw; }
    #starShooter .chip { padding: 5px 10px; border-radius: 14px; font-size: 12px; letter-spacing: 1.5px; color: #1d0f02; background: linear-gradient(180deg, #fff1c2, #e9b75a 55%, #a8702a); box-shadow: 0 0 10px rgba(255, 196, 90, 0.6); }
    #starShooter .banner { position: absolute; left: 0; right: 0; top: 36%; text-align: center; pointer-events: none; opacity: 0; transition: opacity 0.5s; }
    #starShooter .banner .big { font-size: clamp(38px, 7vw, 78px); letter-spacing: 6px; }
    #starShooter .banner .sub { margin-top: 6px; font-size: clamp(16px, 2.4vw, 24px); letter-spacing: 8px; color: #e6c2ff; text-shadow: 0 0 12px #c070ff; }
    #starShooter .toast { position: absolute; left: 0; right: 0; bottom: 60px; text-align: center; font-size: 20px; letter-spacing: 4px; opacity: 0; transition: opacity 0.3s; pointer-events: none; }
    #starShooter .panel { position: absolute; inset: 0; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 14px; background: radial-gradient(ellipse at center, rgba(30, 8, 50, 0.55), rgba(2, 1, 6, 0.82)); }
    #starShooter .panel h1 { margin: 0 0 6px; font-size: clamp(40px, 8vw, 92px); letter-spacing: 8px; font-weight: bold; }
    #starShooter .panel p { margin: 0; font-size: 15px; letter-spacing: 1.5px; color: #e8d6ff; text-align: center; line-height: 1.7; max-width: 90vw; }
    #starShooter .btn { min-width: 220px; padding: 12px 26px; border: 0; border-radius: 26px; cursor: pointer; font: bold 18px Georgia, serif; letter-spacing: 3px; color: #2a1404;
      background: linear-gradient(180deg, #fff4cc 0%, #f0c060 48%, #b07a2c 100%); box-shadow: 0 0 0 1.5px #ffe7a8 inset, 0 0 18px rgba(255, 190, 80, 0.55), 0 4px 0 #6b4310; transition: transform 0.08s, box-shadow 0.15s; }
    #starShooter .btn:hover { box-shadow: 0 0 0 1.5px #fff7d8 inset, 0 0 28px rgba(255, 210, 110, 0.9), 0 4px 0 #6b4310; transform: translateY(-1px); }
    #starShooter .btn:active { transform: translateY(3px); box-shadow: 0 0 0 1.5px #ffe7a8 inset, 0 0 14px rgba(255, 190, 80, 0.5), 0 1px 0 #6b4310; }
    #starShooter .btn.dim { background: linear-gradient(180deg, #e9dcc0, #b9a27a 50%, #7d6440); }
  </style>
  <div class="hud gold" style="left:18px">SCORE<b data-k="score">0</b></div>
  <div class="hud gold" style="left:50%;transform:translateX(-50%);text-align:center">HIGH<b data-k="hi">0</b></div>
  <div class="hud gold" style="right:18px;text-align:right">STAGE<b data-k="stage">1</b></div>
  <div class="journey"><span class="gold" data-k="where"></span><div class="track"><div class="fill"></div></div></div>
  <div class="bossbar"><span class="gold" data-k="bossname"></span><div class="track"><div class="fill"></div></div></div>
  <canvas class="nums"></canvas>
  <div class="lvl gold"><span data-k="lv">LEVEL 1</span><small data-k="dmg"></small></div>
  <div class="lives"></div>
  <div class="hull"></div>
  <div class="powers"></div>
  <div class="banner"><div class="big gold"></div><div class="sub"></div></div>
  <div class="toast gold"></div>
  <div class="panel" data-p="title">
    <h1 class="gold">STAR SHOOTER</h1>
    <p>${phone ? 'Drag anywhere to fly · it fires while you touch' : 'W A S D or arrows: fly · the mouse: aim · hold the left mouse or Space: fire · hold Shift: slow and precise · Esc: pause'}</p>
    <p>Only the small glowing core of your ship can be hit. Your shield takes the first hit and comes back 30 seconds later;</p>
    <p>then your hull takes three hits before the ship goes down · with no shield, an asteroid destroys you · you level up three times along the way</p>
    <button class="btn" data-a="play">PLAY</button>
    <button class="btn dim" data-a="quit">BACK TO ARCADE</button>
  </div>
  <div class="panel" data-p="pause">
    <h1 class="gold">PAUSED</h1>
    <button class="btn" data-a="resume">RESUME</button>
    <button class="btn" data-a="play">RESTART</button>
    <button class="btn dim" data-a="quit">BACK TO ARCADE</button>
  </div>
  <div class="flash"></div>
  <div class="panel" data-p="over">
    <h1 class="gold">GAME OVER</h1>
    <p data-k="overscore"></p>
    <button class="btn" data-a="play">PLAY AGAIN</button>
    <button class="btn dim" data-a="quit">BACK TO ARCADE</button>
  </div>
  <div class="panel" data-p="clear">
    <h1 class="gold">ALL CLEAR</h1>
    <p data-k="clearscore"></p>
    <p>More boards are on their way.</p>
    <button class="btn" data-a="play">PLAY AGAIN</button>
    <button class="btn dim" data-a="quit">BACK TO ARCADE</button>
  </div>`;
  document.body.appendChild(ui);
  const $ = s => ui.querySelector(s), K = k => ui.querySelector(`[data-k="${k}"]`);
  const panels = {}; ui.querySelectorAll('.panel').forEach(p => { panels[p.dataset.p] = p; });
  function showPanel(name) { for (const [k, p] of Object.entries(panels)) p.style.display = k === name ? 'flex' : 'none'; }
  ui.addEventListener('contextmenu', e => e.preventDefault());
  ui.querySelectorAll('[data-a]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation(); snd.wake();
    const a = b.dataset.a;
    if (a === 'play') newGame();
    else if (a === 'resume') setMode('play');
    else if (a === 'quit') quit();
  }));
  let bannerT = 0, toastT = 0;
  function banner(big, sub = '', dur = 2.8) { $('.banner .big').textContent = big; $('.banner .sub').textContent = sub; $('.banner').style.opacity = 1; bannerT = dur; }
  function toast(text) { $('.toast').textContent = text; $('.toast').style.opacity = 1; toastT = 1.4; }

  // ---------- Game state ----------
  let mode = 'title', gt = 0, st = 0;   // (gt: game time; st: time into this stage)
  let hi = 0; try { hi = +localStorage.getItem('starShooterHi') || 0; } catch (e) {}
  const fresh = () => ({ x: 0, z: 5.6, vx: 0, vz: 0, ax: 0, az: -1, yaw: 0, lives: 3, alive: true, invuln: 2, respawn: 0, weapon: 'base', fireT: 0, rocketT: 0, optT: 0, score: 0, nextExtra: 0, deaths: 0, stageDeaths: 0,
    lv: { multi: 0, spread: 0, laser: 0, option: 0, missiles: 0, speed: 0 }, shield: true, shieldT: 0, hull: HULL, drones: 0, level: 1 });
  const P = fresh();
  const wl = () => P.lv[P.weapon] || 0;   // (the level of the weapon you're using)
  const dmgMul = () => 1 + DMG_UP * (P.level - 1);   // (Nate, Dec 13: every level, everything you fire hits a bit harder)
  const speedNow = () => SPEED0 + SPEED_UP * P.lv.speed;   // (Nate, Dec 14: speed +1 comes with the second level up)
  const wingsNow = () => P.lv.speed;                         // (the wings open with each speed step)
  let enemies = [], shake = 0, hitStop = 0;
  const F = { next: 0, t: 0 };   // the formation (for Galaga moments): next free place, its own clock
  const run = { ev: [], ei: 0, groups: [], diveT: 3, fireT: 2, endT: 0, between: 0 };

  // a spare ship: your ship from above in gold (round hull, emerald canopy, barrels up front, thrusters and wings behind)
  const LIFE_ICON = `<svg viewBox="0 0 40 40"><defs><linearGradient id="ssGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4cc"/><stop offset="0.5" stop-color="#f0c060"/><stop offset="1" stop-color="#9a6420"/></linearGradient>
    <radialGradient id="ssGem" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#eafff4"/><stop offset="0.5" stop-color="#2dffa0"/><stop offset="1" stop-color="#06553a"/></radialGradient></defs>
    <path d="M3 27 L13 22 L13 30 Z M37 27 L27 22 L27 30 Z" fill="url(#ssGold)" opacity="0.85"/>
    <ellipse cx="10" cy="13" rx="4" ry="5" fill="url(#ssGold)"/><ellipse cx="30" cy="13" rx="4" ry="5" fill="url(#ssGold)"/>
    <ellipse cx="11" cy="27" rx="4.5" ry="6" fill="url(#ssGold)"/><ellipse cx="29" cy="27" rx="4.5" ry="6" fill="url(#ssGold)"/>
    <ellipse cx="20" cy="20" rx="10" ry="13" fill="url(#ssGold)" stroke="#5a3a10" stroke-width="0.8"/>
    <ellipse cx="20" cy="17" rx="5" ry="6" fill="url(#ssGem)"/>
    <circle cx="10" cy="8.5" r="1.6" fill="#2dffa0"/><circle cx="30" cy="8.5" r="1.6" fill="#2dffa0"/></svg>`;
  function hud() {
    K('score').textContent = P.score.toLocaleString(); K('hi').textContent = Math.max(hi, P.score).toLocaleString(); K('stage').textContent = si + 1;
    $('.lives').innerHTML = LIFE_ICON.repeat(Math.max(0, P.lives - 1));   // (your spare ships, as little gold ships)
    const chips = [];
    if (P.weapon !== 'base') chips.push(POWER[P.weapon].name + ' ' + ROMAN[wl()]);
    for (const k of ['option', 'missiles']) if (P.lv[k]) chips.push(POWER[k].name + ' ' + ROMAN[P.lv[k]]);
    if (P.lv.speed) chips.push('SPEED ' + ROMAN[P.lv.speed]);
    chips.push(P.shield ? 'SHIELD ◆' : 'SHIELD ' + Math.ceil(P.shieldT) + 's');
    K('lv').textContent = 'LEVEL ' + P.level;
    K('dmg').textContent = P.level > 1 ? 'DAMAGE +' + Math.round(DMG_UP * (P.level - 1) * 100) + '%' : '';
    $('.hull').innerHTML = Array.from({ length: HULL }, (_, i) => `<i class="${i < P.hull ? '' : 'gone'}"></i>`).join('') + '<span class="gold">HULL</span>';
    $('.powers').innerHTML = chips.map(c => `<span class="chip">${c}</span>`).join('');
  }
  function nextExtraAt() { return P.nextExtra < EXTRA.length ? EXTRA[P.nextExtra] : EXTRA[EXTRA.length - 1] + (P.nextExtra - EXTRA.length + 1) * 30000; }
  function addScore(n) {
    P.score += n;
    if (P.score >= nextExtraAt()) { P.nextExtra++; P.lives++; snd.oneUp(); toast('EXTRA SHIP'); }
    hud();
  }
  function setMode(m) {
    mode = m;
    showPanel(m === 'play' ? null : m);
    if (m === 'over' || m === 'clear') {
      if (P.score > hi) { hi = P.score; try { localStorage.setItem('starShooterHi', String(hi)); } catch (e) {} }
      K('overscore').textContent = `Score ${P.score.toLocaleString()}  ·  High ${hi.toLocaleString()}`;
      K('clearscore').textContent = `Score ${P.score.toLocaleString()}  ·  High ${hi.toLocaleString()}`;
    }
    hud();
  }
  function clearField() {
    for (const e of enemies) scene.remove(e.model.group);
    enemies = [];
    eb.clear(); pb.clear(); fx.clear();
    $('.bossbar').style.display = 'none';
  }
  function loadStage(i) {
    si = i; stage = STAGES[i];
    space.dispose(); space = makeSpace(scene, stage.look);
    K('where').textContent = stage.name;
    run.ev = stage.events; run.ei = 0; run.groups = []; run.later = []; run.boss = null; run.diveT = 3; run.fireT = 2; run.between = 0;
    run.rocks = null; run.rockT = 0; run.wallEnd = 0; run.shower = null; run.lvI = 0;
    F.next = 0; st = 0; P.stageDeaths = 0;
    hud();
  }
  function newGame() {
    clearField();
    Object.assign(P, fresh());
    applyPowers();
    gt = 0; hitStop = 0;
    loadStage(0);
    ship.group.visible = true;
    setMode('play');
  }
  function quit() { stop(); onExit(); }

  // ---------- Input ----------
  const keys = new Set();
  let mouseFire = false, touch = null;
  const mouse = { x: innerWidth / 2, y: innerHeight * 0.3, seen: false };   // (where the mouse is on screen: you aim at it)
  const GAME_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift', 'j', 'z', 'escape', 'p', 'enter'];
  const onKeyDown = e => {
    const k = e.key.toLowerCase();
    if (!GAME_KEYS.includes(k)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    snd.wake();
    if (k === 'escape' || k === 'p') { if (mode === 'play') setMode('pause'); else if (mode === 'pause') setMode('play'); return; }
    if ((k === ' ' || k === 'enter') && (mode === 'title' || mode === 'over' || mode === 'clear') && !e.repeat) { newGame(); return; }
    keys.add(k);
  };
  const onKeyUp = e => { const k = e.key.toLowerCase(); if (GAME_KEYS.includes(k)) { keys.delete(k); e.stopImmediatePropagation(); } };
  const onBlur = () => { keys.clear(); mouseFire = false; touch = null; if (mode === 'play') setMode('pause'); };
  addEventListener('keydown', onKeyDown, true); addEventListener('keyup', onKeyUp, true); addEventListener('blur', onBlur);
  ui.addEventListener('pointerdown', e => {
    if (e.target.closest('.btn')) return;
    snd.wake();
    if (e.pointerType === 'touch') touch = { id: e.pointerId, x: e.clientX, y: e.clientY, px: P.x, pz: P.z };
    else { mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true; if (e.button === 0) mouseFire = true; }
  });
  ui.addEventListener('pointermove', e => {
    if (e.pointerType !== 'touch') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true; return; }
    if (!touch || e.pointerId !== touch.id || mode !== 'play' || !P.alive) return;
    const k = (FH + 1.4) / innerHeight * 1.25;   // (finger moves to field meters, a little quicker than the finger)
    touch.tx = THREE.MathUtils.clamp(touch.px + (e.clientX - touch.x) * k, MIN_X, MAX_X);
    touch.tz = THREE.MathUtils.clamp(touch.pz + (e.clientY - touch.y) * k, MIN_Z, MAX_Z);
  });
  const endPointer = e => { if (touch && e.pointerId === touch.id) touch = null; if (e.button === 0) mouseFire = false; };
  ui.addEventListener('pointerup', endPointer); ui.addEventListener('pointercancel', endPointer);
  const firing = () => keys.has(' ') || keys.has('j') || keys.has('z') || mouseFire || !!touch;
  // aiming (Nate, Dec 14): the mouse's spot on the field, seen through the camera; you fire from the ship toward it
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), aimAt3 = new THREE.Vector3();
  function updateAim() {
    if (phone || !mouse.seen) { P.ax = 0; P.az = -1; return; }   // (phones: straight ahead)
    ndc.set(mouse.x / innerWidth * 2 - 1, -(mouse.y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(aimPlane, aimAt3)) return;
    const dx = aimAt3.x - P.x, dz = aimAt3.z - P.z, d = Math.hypot(dx, dz);
    if (d > 0.35) { P.ax = dx / d; P.az = dz / d; }   // (right on top of the ship: keep the last aim)
  }
  // a spot on the ship (x across, z along: -z is its nose) turned to where it faces, in field meters
  const turned = (lx, lz) => { const c = Math.cos(P.yaw), s = Math.sin(P.yaw); return [lx * c + lz * s, -lx * s + lz * c]; };

  // ---------- Effects ----------
  const C = { emerald: [0.25, 1.0, 0.62], gold: [1.0, 0.72, 0.3], white: [1, 1, 1], violet: [0.75, 0.35, 1.0], pink: [1.0, 0.3, 0.85], red: [1.0, 0.35, 0.25], cyan: [0.4, 0.95, 1.0], dust: [0.78, 0.68, 0.95] };
  function burst(x, z, size = 1, color = C.violet) {
    const n = Math.round(12 + 18 * size);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (2 + Math.random() * 6) * (0.6 + size * 0.5);
      fx.spawn({ x, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, w: 0.12 + Math.random() * 0.14 * size, h: 0.12 + Math.random() * 0.14 * size, shape: SHAPE.spark, color: Math.random() < 0.3 ? C.white : color, life: 0.35 + Math.random() * 0.5 * size, fade: true });
    }
    fx.spawn({ x, z, w: 0.4 * size, h: 0.4 * size, grow: 6 * size, shape: SHAPE.ring, color, life: 0.35 + 0.15 * size, fade: true });
    fx.spawn({ x, z, w: 1.4 * size, h: 1.4 * size, shape: SHAPE.spark, color: C.white, life: 0.12, fade: true });
    if (size >= 1.4) shake = Math.max(shake, 0.12 * size);
    if (size >= 2) fx.spawn({ x, z, w: 0.6, h: 0.6, grow: 10, shape: SHAPE.ring, color: C.gold, life: 0.7, fade: true });
  }
  // ---------- Damage numbers (Nate, Dec 14: every hit shows its own number, the real damage it did) ----------
  // (a beam's steady damage is added up into one number while it keeps hitting)
  const numCv = $('.nums'), ng = numCv.getContext('2d'), nums = [], npt = new THREE.Vector3();
  function sizeNums() { const r = Math.min(2, devicePixelRatio || 1); numCv.width = innerWidth * r; numCv.height = innerHeight * r; }
  sizeNums();
  function dmgNum(e, dmg, steady = false) {
    const n = e.num;
    if (steady && n && !n.done && n.t < 0.3) { n.val += dmg; n.t = 0; n.x = e.x; n.z = e.z; return; }
    const m = { x: e.x, z: e.z, val: dmg, t: 0, pop: 1.25, rise: 0, done: false, dx: (Math.random() - 0.5) * 30 };
    if (steady) e.num = m;
    nums.push(m); if (nums.length > 160) nums.shift();
  }
  function updateNums(dt) {
    for (const n of nums) { n.t += dt; n.pop += (1 - n.pop) * Math.min(1, dt * 14); if (n.t >= 0.15) n.done = true; if (n.done) n.rise += dt * 55; }
    for (let i = nums.length - 1; i >= 0; i--) if (nums[i].done && nums[i].t > 0.6) nums.splice(i, 1);
  }
  function drawNums() {
    const r = numCv.width / innerWidth;
    ng.clearRect(0, 0, numCv.width, numCv.height);
    ng.textAlign = 'center'; ng.textBaseline = 'middle'; ng.lineJoin = 'round';
    for (const n of nums) {
      npt.set(n.x, 0.6, n.z).project(camera);
      const x = (npt.x * 0.5 + 0.5) * innerWidth + (n.done ? n.dx * n.rise / 60 : 0), y = (-npt.y * 0.5 + 0.5) * innerHeight - 26 - n.rise;
      const a = n.done ? Math.max(0, 1 - n.t / 0.6) : 1;
      const big = Math.min(1.8, 0.85 + Math.log10(1 + n.val) * 0.28);
      ng.globalAlpha = a;
      ng.font = `bold ${Math.round(17 * big * n.pop * r)}px Georgia, serif`;
      const txt = Math.round(n.val).toLocaleString();
      ng.lineWidth = 4 * r; ng.strokeStyle = 'rgba(20, 6, 24, 0.85)'; ng.strokeText(txt, x * r, y * r);
      ng.shadowColor = '#2dffa0'; ng.shadowBlur = 12 * r;
      ng.fillStyle = '#eafff4'; ng.fillText(txt, x * r, y * r);
      ng.shadowBlur = 0;
    }
    ng.globalAlpha = 1;
  }
  function popBullets(test) {   // bullets turn into little sparks (when you're hit, between boss phases)
    for (const b of eb.list) if (test(b)) { b.dead = true; fx.spawn({ x: b.x, z: b.z, w: 0.18, h: 0.18, shape: SHAPE.spark, color: b.color, life: 0.3, fade: true }); }
  }
  // ---------- Enemy bullets (fewer and slower: BULLET) ----------
  const bcol = i => stage.look.bullet[i % stage.look.bullet.length];
  const ramp = () => Math.min(1, st / stage.len);                 // (0 at a stage's start .. 1 at its end: also the journey bar)
  const heat = () => 0.15 + ramp() * 0.6 + si * 0.1;              // (how keen enemies are to shoot)
  const bsp = s => s * BULLET * (1 + si * 0.05 + ramp() * 0.1);   // (bullet speed)
  function shoot(x, z, ang, sp, o = {}) {   // ang: 0 = right, PI/2 = straight down at you
    if (o.big) return eb.spawn({ x, z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, w: 0.62, h: 0.62, r: 0.18, shape: SHAPE.goldOrb, color: o.color || bcol(0), turn: o.turn || 0, life: 16, shootable: true });
    eb.spawn({ x, z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, w: o.needle ? 0.16 : 0.26, h: o.needle ? 0.42 : 0.26, r: 0.075,
      shape: o.needle ? SHAPE.needle : SHAPE.orb, color: o.color || bcol(0), turn: o.turn || 0, life: 16 });
  }
  const aimAt = (x, z) => Math.atan2(P.z - z, P.x - x);
  function fan(x, z, n, spread, sp, o) { const a0 = aimAt(x, z); for (let i = 0; i < n; i++) shoot(x, z, a0 + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), sp, o); }
  function ring(x, z, n, sp, off = 0, o) { for (let i = 0; i < n; i++) shoot(x, z, off + i / n * Math.PI * 2, sp, o); }
  const canShoot = (x, z) => P.alive && Math.hypot(x - P.x, z - P.z) > 2.0 && z > -7.8 && z < FH / 2 && Math.abs(x) < FW / 2 + 0.5;   // (never point blank, never from off screen)

  // ---------- Enemies ----------
  function spawnEnemy(type, x, z, extra = {}) {
    const T = TYPES[type], model = T.rock ? rocks.make(type) : kit.make(type), S = T.rock ? 1 : FOE_S;
    model.group.position.set(x, 0.3, z); model.group.scale.setScalar(S);
    scene.add(model.group);
    const hp = T.hp * (extra.boss ? 1 : 1 + HP_CREEP * si);   // (T.hp in real damage points, enemies.js)   // (Nate, Dec 13: enemies get tougher each board)
    const e = Object.assign({ type, model, x, z, hp, maxHp: hp, r: T.r * S * 0.9, size: S, rock: !!T.rock, score: T.score, mode: 'idle', t: 0, flash: 0, kb: 0, vx: 0, vz: 0 }, extra);
    enemies.push(e);
    return e;
  }
  function slotPos(i) {
    const col = i % 8, row = Math.floor(i / 8) % 5;
    const spread = 1 + 0.06 * Math.sin(F.t * 1.3);
    return { x: (col - 3.5) * 0.98 * spread + Math.sin(F.t * 0.55) * 0.7, z: -6.3 + row * 0.86 };
  }
  function killEnemy(e, byPlayer = true) {
    if (e.dead) return;
    e.dead = true;
    scene.remove(e.model.group);
    if (e.group) e.group.left--;
    if (!byPlayer) { if (e.group) e.group.missed = true; return; }
    const T = TYPES[e.type], big = T.big || 0.9;
    burst(e.x, e.z, big, C[T.color] || C.violet);
    big >= 2 ? snd.boom() : snd.pop();
    hitStop = Math.max(hitStop, e.rock ? 0.015 : big >= 3 ? 0.25 : big >= 2 ? 0.14 : big >= 1.5 ? 0.06 : 0.025);   // (a blink of freeze on a kill: bigger kills, longer; rocks barely, there are so many)
    addScore(e.score);
    if (T.split) splitRock(e, T.split);
    if (e.onDie) e.onDie(e);
  }
  function hurt(e, dmg, mine = true, steady = false) {   // (steady: a beam's damage every frame, added up into one number)
    if (e.dead || e.shielded) return;
    e.hp -= dmg; e.flash = 0.07;
    if (mine && isFinite(dmg)) dmgNum(e, dmg, steady);
    if (!e.boss && !e.rock) e.kb = Math.min(0.35, e.kb + 0.009 * Math.min(dmg, 100));   // (knocked back up the screen a little)
    if (e.hp <= 0) killEnemy(e);
  }

  function applyPowers() { ship.setWings(wingsNow()); ship.setShield(P.shield ? 1 : 0); for (const [i, o] of opts.entries()) o.visible = P.alive && P.drones > i; }

  // ---------- Leveling (Nate, Dec 14): three level ups at set times in the board, no menu: +15% damage each, and in
  // turn double shot, speed +1, missiles x2 ----------
  function levelUp(i) {
    P.level++;
    const gift = LEVEL_GIFTS[i];
    let what = '';
    if (gift === 'multi') { P.lv.multi = Math.min(3, P.lv.multi + 1); P.weapon = 'multi'; what = POWER.multi.what[P.lv.multi - 1].toUpperCase(); }
    else if (gift === 'speed') { P.lv.speed = Math.min(2, P.lv.speed + 1); what = 'SPEED +' + P.lv.speed; }
    else if (gift === 'missiles') { P.lv.missiles = Math.min(3, P.lv.missiles + 1); what = 'MISSILES ×' + MISSILES[P.lv.missiles]; }
    applyPowers(); hud();
    const fl = $('.flash'); fl.style.transition = 'none'; fl.style.opacity = 0.7; void fl.offsetWidth; fl.style.transition = 'opacity 0.7s'; fl.style.opacity = 0;
    burst(P.x, P.z, 2.2, C.gold); fx.spawn({ x: P.x, z: P.z, w: 0.8, h: 0.8, grow: 14, shape: SHAPE.ring, color: C.emerald, life: 0.8, fade: true });
    snd.power(); snd.oneUp();
    banner('LEVEL ' + P.level, what + '  ·  DAMAGE +' + Math.round(DMG_UP * (P.level - 1) * 100) + '%', 2.6);
  }

  // ---------- Options (turrets that fly beside you and fire with you) ----------
  const optMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 1.6), toneMapped: false });
  const optGold = new THREE.MeshPhysicalMaterial({ color: 0xe0ab48, metalness: 1, roughness: 0.22, envMap, envMapIntensity: 1.2, emissive: 0x3a2306, emissiveIntensity: 0.7 });
  const opts = [-1, 1].map(side => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 12), optMat));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 8, 32), optGold); g.add(ring);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), optGold); barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.16; g.add(barrel);
    g.userData = { side, ring, x: 0, z: 6 }; g.visible = false; scene.add(g);
    return g;
  });
  function updateOptions(dt) {
    for (const [i, o] of opts.entries()) {
      const u = o.userData, tx = P.x + u.side * 0.95, tz = P.z + 0.25 + Math.sin(gt * 3 + i) * 0.06;
      u.x += (tx - u.x) * Math.min(1, dt * 9); u.z += (tz - u.z) * Math.min(1, dt * 9);   // (they trail a touch behind your moves)
      o.position.set(u.x, 0.3, u.z); u.ring.rotation.x = gt * 4; u.ring.rotation.y = gt * 2.6;
    }
    if (!P.drones || !P.alive || !firing()) return;
    P.optT -= dt;
    if (P.optT > 0) return;
    P.optT = 1 / 8;
    for (const [i, o] of opts.entries()) {   // (Nate, Dec 13: drones fire a smaller copy of your weapon, at half power)
      if (i >= P.drones) continue;
      const u = o.userData, m = dmgMul() * 0.5;
      const lanes = P.weapon === 'multi' ? MULTI[wl()] / 2 : 1, arc = P.weapon === 'spread' ? 0.3 : 0;
      for (let k = 0; k < lanes; k++) {   // (along your aim)
        const f = lanes > 1 ? k / (lanes - 1) - 0.5 : 0, a = f * arc, [ox, oz] = turned(arc ? 0 : f * 0.3, -0.3), [dx, dz] = turned(Math.sin(a), -Math.cos(a));
        pb.spawn({ x: u.x + ox, z: u.z + oz, vx: dx * 22, vz: dz * 22, w: 0.13, h: 0.5, r: 0.14, shape: SHAPE.needle, color: C.cyan, dmg: 12 * m, life: 2 });
      }
    }
  }

  // ---------- Fighters (Nate, Dec 14: they fly in from ahead and stay to fight, moving round you and firing, until
  // they're dead) ----------
  const rnd = (a, b) => a + Math.random() * (b - a), pickOf = a => a[(Math.random() * a.length) | 0];
  const FX = 4.4, FZ0 = -6.3, FZ1 = 5.8;   // (where they move about: the whole field)
  function fightSpot(e) {   // a new spot to fly to: somewhere round you, never too close or too far, not on top of another
    let best = null, bestScore = -9;
    for (let i = 0; i < 16; i++) {
      const x = rnd(-FX, FX), z = rnd(FZ0, FZ1), d = Math.hypot(x - P.x, z - P.z);
      if (d < 2.8 || d > 7) continue;
      const crowded = enemies.some(o => o !== e && !o.dead && o.fight && Math.hypot(o.fight.tx - x, o.fight.tz - z) < 1.4);
      const score = Math.random() + (crowded ? -1 : 0) + (z < P.z ? 0.35 : 0);   // (mostly ahead of you, sometimes beside or behind)
      if (score > bestScore) { bestScore = score; best = [x, z]; }
    }
    return best || [THREE.MathUtils.clamp(P.x + rnd(-3, 3), -FX, FX), Math.max(FZ0, P.z - 4.5)];
  }
  function startFight(e, first) {
    const [tx, tz] = first || fightSpot(e);
    e.mode = 'fight';
    e.fight = { tx, tz, wait: 0, vx: e.fight ? e.fight.vx : 0, vz: e.fight ? e.fight.vz : 0 };
    if (e.shotT == null) e.shotT = rnd(1.2, 2.0);
  }
  function addFighter(type, x, z = -10.5) {
    const e = spawnEnemy(type, x, z, {});
    startFight(e, [THREE.MathUtils.clamp(x + rnd(-1.5, 1.5), -FX, FX), rnd(-5.6, -3.4)]);
    return e;
  }
  function runFight(e, dt) {
    const f = e.fight, T = TYPES[e.type];
    if (f.wait > 0) { f.wait -= dt; if (f.wait <= 0) [f.tx, f.tz] = fightSpot(e); }
    const dx = f.tx - e.x, dz = f.tz - e.z, d = Math.hypot(dx, dz);
    const sp = T.speed * 0.62 * Math.min(1, d / 1.2 + 0.15);   // (eases in as it arrives)
    let wvx = d > 0.01 ? dx / d * sp : 0, wvz = d > 0.01 ? dz / d * sp : 0;
    for (const o of enemies) if (o !== e && !o.dead && o.mode === 'fight') {   // (keeps a little apart from the others)
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz);
      if (od > 0.01 && od < 1.1) { wvx += ox / od * 1.6; wvz += oz / od * 1.6; }
    }
    const k = Math.min(1, dt * 3);
    f.vx += (wvx - f.vx) * k; f.vz += (wvz - f.vz) * k;
    e.x += f.vx * dt; e.z += f.vz * dt;
    if (d < 0.35 && f.wait <= 0) f.wait = rnd(0.4, 1.4);   // (holds a moment, then picks a new spot)
    if (e.z > -7.4) {   // (fires once it's on screen)
      e.shotT -= dt;
      if (e.shotT <= 0) { if (canShoot(e.x, e.z)) { volley(e); e.shotT = rnd(1.8, 3.0); } else e.shotT = 0.25; }
    }
  }
  function soon(delay, e, fn) { run.later.push({ at: st + delay, fn: () => { if (!e.dead && canShoot(e.x, e.z)) fn(); } }); }
  function volley(e) {
    const T = TYPES[e.type], x = e.x, z = e.z + 0.2, twice = si >= 3;   // (from board 4 small ships fire doubles)
    switch (T.fire) {
      case 'one': fan(x, z, 1, 0, bsp(4.4), { color: bcol(0) }); if (twice) soon(0.2, e, () => fan(e.x, e.z + 0.2, 1, 0, bsp(4.4), { color: bcol(0) })); break;
      case 'burst': for (let i = 0; i < 3; i++) soon(i * 0.14, e, () => fan(e.x, e.z + 0.2, 1, 0, bsp(5.2), { color: bcol(1), needle: true })); break;
      case 'fan3': fan(x, z, 3, 0.55, bsp(3.4), { color: bcol(2) }); break;
      case 'pair': { const a = aimAt(x, z); for (const s of [-1, 1]) shoot(x + s * 0.2, z, a, bsp(6), { color: bcol(1), needle: true }); break; }
      case 'fan5': fan(x, z, 5, 1.0, bsp(3.2), { color: bcol(0) }); break;
      case 'needle': fan(x, z, 1, 0, bsp(6.4), { color: bcol(1), needle: true }); if (twice) soon(0.16, e, () => fan(e.x, e.z + 0.2, 1, 0, bsp(6.4), { color: bcol(1), needle: true })); break;
      case 'curl': for (const s of [-1, 1]) shoot(x + s * 0.35, z + 0.3, Math.PI / 2 - s * 0.6, bsp(4.2), { color: bcol(2), needle: true, turn: s * 0.5 }); break;
      case 'ring': ring(x, z, 6 + si, bsp(2.8), Math.random() * 6, { color: bcol(2) }); break;
      case 'launch': for (const sd of [-1, 1]) addFighter('dart', THREE.MathUtils.clamp(e.x + sd * 0.6, -4.4, 4.4), e.z + 0.2); fan(x, z, 1, 0, bsp(4.4), { color: bcol(0) }); break;
      case 'heavy': e.vol = (e.vol || 0) + 1; if (e.vol % 2) fan(x, z + 0.5, 5, 0.8, bsp(3.6), { color: bcol(1) }); else ring(x, z, 10, bsp(2.6), Math.random() * 6, { color: bcol(2) }); break;
    }
  }

  // ---------- Asteroids (Nate, Dec 14: they drift in from ahead and split when shot; asteroids.js) ----------
  function addRock(type, x, z, vx, vz) { return spawnEnemy(type, x, z, { mode: 'drift', dvx: vx, dvz: vz }); }
  // (Nate, Dec 14: each size drifts at its own steady speed, big ones slow, small ones quicker, mostly straight down
  // the field at you; now and then an odd one comes faster or at an angle)
  function rockIn(mix, fast = 1) {   // one drifts in from ahead, sized by the mix [big, medium, small]
    const r = Math.random(), type = r < mix[0] ? 'rockL' : r < mix[0] + mix[1] ? 'rockM' : 'rockS';
    const x = rnd(-4.6, 4.6), odd = Math.random() < 0.15;
    let a = Math.PI / 2 + rnd(-0.08, 0.08), sp = TYPES[type].drift * rnd(0.92, 1.08) * fast;   // (straight down, a hair off)
    if (odd) { if (Math.random() < 0.5) sp *= 1.6; else a += (x < 0 ? -1 : 1) * rnd(0.35, 0.6); }   // (the odd one: quicker, or angled across toward the middle)
    addRock(type, x, -10.5 - TYPES[type].r, Math.cos(a) * sp, Math.sin(a) * sp);
  }
  function splitRock(e, into) {   // two smaller rocks fly apart from where it broke, at their own size's speed
    const a0 = Math.atan2(e.dvz || 1, e.dvx || 0), sp = TYPES[into].drift, r = TYPES[into].r;
    for (const sd of [-1, 1]) {
      const a = a0 + sd * rnd(0.35, 0.7);
      addRock(into, e.x + Math.cos(a) * r * 0.7, e.z + Math.sin(a) * r * 0.7, Math.cos(a) * sp, Math.sin(a) * sp);
    }
  }
  function asteroidWall() {   // three rows of rocks of every size right across the field, rolling in slowly
    for (let row = 0; row < 3; row++) {
      let x = -5.2 + rnd(0, 0.4);
      const z = -10 - row * 1.9;
      while (x < 5.2) {
        const r = Math.random(), type = r < 0.4 ? 'rockL' : r < 0.75 ? 'rockM' : 'rockS', R = TYPES[type].r;
        addRock(type, x + R, z + rnd(-0.4, 0.4), rnd(-0.08, 0.08), 1.25);
        x += R * 2 + rnd(0.02, 0.15);
      }
    }
  }
  function rockStream(dt) {   // the board's steady asteroids
    if (!run.rocks) return;
    run.rockT -= dt;
    if (run.rockT <= 0) { const g = run.rocks.gap; run.rockT = rnd(g[0], g[1]); rockIn(run.rocks.mix); }
  }
  function showerStep(dt) {   // the boss: big rocks rain in for a minute
    const S = run.shower;
    if (!S || S.done) return;
    if (st >= S.end) { S.done = true; $('.bossbar').style.display = 'none'; return; }
    $('.bossbar .fill').style.width = Math.max(0, (S.end - st) / S.dur * 100) + '%';
    S.t -= dt;
    if (S.t <= 0) {
      S.t = rnd(0.7, 1.2);
      rockIn(Math.random() < 0.72 ? [1, 0, 0] : [0, 1, 0], 1.45);
      if (Math.random() < 0.25) rockIn([1, 0, 0], 1.6);
    }
  }

  // ---------- The fighter fleet (Nate, Dec 14: a big formation of fighters that breaks off to attack in pairs and
  // threes) ----------
  function startFleet(n) {
    const group = newGroup(n);
    F.next = 0;
    for (let k = 0; k < n; k++) run.later.push({ at: st + 0.3 + (k % 8) * 0.12 + Math.floor(k / 8) * 0.6, fn: () => {
      const slot = F.next++ % 40, sp = slotPos(slot);
      spawnEnemy('dart', sp.x, -11, { group, slot, mode: 'toSlot' });
    } });
    run.diveT = 4.5;
  }

  // ---------- The board's timeline ----------
  function newGroup(n, drop) { const g = { left: n, total: n, drop, missed: false }; run.groups.push(g); return g; }
  function startEvent(ev) {
    if (ev.banner) { banner(ev.banner[0], ev.banner[1]); return; }
    if ('rocks' in ev) { run.rocks = ev.rocks; run.rockT = 0.3; return; }
    if (ev.fighters) { for (let k = 0; k < ev.fighters; k++) run.later.push({ at: st + k * 0.45, fn: () => addFighter('dart', rnd(-4, 4)) }); return; }
    if (ev.wall) { run.wallEnd = st + ev.wall.dur; asteroidWall(); return; }
    if (ev.fleet) { startFleet(ev.fleet.n); return; }
    if (ev.shower) {
      run.shower = { end: st + ev.shower.dur, dur: ev.shower.dur, t: 1.2, done: false };
      banner('WARNING', 'METEOR SHOWER', 2.6); snd.warn();
      $('.bossbar').style.display = 'block'; K('bossname').textContent = 'METEOR SHOWER';
      return;
    }
    if (ev.orb) {
      const group = newGroup(1, ev.drop);
      spawnEnemy('orb', ev.orb.x, -14, { group, mode: 'orbIn', home: { x: ev.orb.x, z: -3.4 }, holdEnd: st + 2.5 + ev.orb.hold, ringT: 1.4, rot: Math.random() * 6, rings: 0 });
      return;
    }
    if (ev.boss) startBoss(ev.boss);
  }
  function startBoss(type) {
    const isQueen = type === 'queen';
    banner('WARNING', isQueen ? 'THE NEBULA QUEEN' : 'THE CRYSTAL WARDEN', 2.6); snd.warn();
    const e = spawnEnemy(type, 0, -10.5, { mode: 'bossIn', shielded: true, boss: true, rot: 0, rot2: 0, phase: 0, timers: {}, pauseT: 0 });
    $('.bossbar').style.display = 'block'; K('bossname').textContent = isQueen ? 'NEBULA QUEEN' : 'CRYSTAL WARDEN';
    run.boss = e;
    e.onDie = () => { $('.bossbar').style.display = 'none'; popBullets(() => true); snd.clear(); };
  }
  function runTimeline() {
    while (run.ei < run.ev.length && st >= run.ev[run.ei].t) startEvent(run.ev[run.ei++]);
    run.later = run.later.filter(l => { if (st >= l.at) { l.fn(); return false; } return true; });
    // the board ends once its timeline is done, the shower is over, and everything is dead or has drifted past
    const timelineDone = run.ei >= run.ev.length && !run.later.length;
    if (!timelineDone || run.between) return;
    if (run.shower && !run.shower.done) return;
    if (run.boss && !run.boss.dead) return;
    if (!enemies.some(e => !e.dead)) stageDone();
  }
  function stageDone() {
    const bonus = 500 * (si + 1) + (P.stageDeaths === 0 ? 1000 : 0);
    addScore(bonus);
    banner(`STAGE ${si + 1} CLEAR`, `BONUS ${bonus.toLocaleString()}${P.stageDeaths === 0 ? '  ·  NO SHIPS LOST' : ''}`, 4);
    snd.clear();
    run.between = st + (si + 1 < STAGES.length ? 4.5 : 5);
  }
  // ---------- Enemy behavior ----------
  function updateEnemies(dt) {
    F.t += dt;
    const inSlot = enemies.filter(e => e.mode === 'slot' && !e.dead);
    // the fighter fleet's formation fires at you now and then, and breaks off pairs and threes to attack
    if (inSlot.length) {
      run.fireT -= dt;
      if (run.fireT <= 0) { run.fireT = (2.4 - heat()) * (0.7 + Math.random() * 0.6); const e = pickOf(inSlot); if (canShoot(e.x, e.z)) fan(e.x, e.z, 1, 0, bsp(4.4), { color: bcol(0) }); }
      run.diveT -= dt;
      if (run.diveT <= 0 && P.alive) {
        run.diveT = rnd(1.4, 2.2);
        const lead = pickOf(inSlot), n = Math.random() < 0.5 ? 2 : 3, side = lead.x < P.x ? -1 : 1;
        const pack = inSlot.slice().sort((a, b) => Math.hypot(a.x - lead.x, a.z - lead.z) - Math.hypot(b.x - lead.x, b.z - lead.z)).slice(0, n);
        pack.forEach((e, i) => startFight(e, [THREE.MathUtils.clamp(P.x + side * (1.8 + i * 0.9), -FX, FX), THREE.MathUtils.clamp(P.z - 3 + i * 0.6, FZ0, FZ1)]));
      }
    }
    for (const e of enemies) {
      if (e.dead) continue;
      e.t += dt;
      if (e.flash > 0) e.flash -= dt;
      e.kb *= Math.pow(0.002, dt);
      const ox = e.x, oz = e.z;
      if (e.mode === 'toSlot') {
        const s = slotPos(e.slot), dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz), stp = 8 * dt;
        if (d <= stp) { e.x = s.x; e.z = s.z; e.mode = 'slot'; } else { e.x += dx / d * stp; e.z += dz / d * stp; }
      } else if (e.mode === 'slot') {
        const s = slotPos(e.slot); e.x = s.x; e.z = s.z;
      } else if (e.mode === 'fight') {
        runFight(e, dt);
      } else if (e.mode === 'drift') {   // (asteroids: drift on through, gone once well past the field)
        e.x += e.dvx * dt; e.z += e.dvz * dt;
        if (e.z > FH / 2 + 1.5 + e.r || Math.abs(e.x) > FW / 2 + 2.5 + e.r || e.z < -16) killEnemy(e, false);
      } else if (e.mode === 'leave') {
        e.z -= 6 * dt; e.x += Math.sign(e.x || 1) * 2 * dt;
        if (e.z < -14) killEnemy(e, false);
      } else if (e.mode === 'orbIn') {
        e.x += (e.home.x - e.x) * Math.min(1, dt * 1.6); e.z += (e.home.z - e.z) * Math.min(1, dt * 1.6);
        if (Math.abs(e.home.z - e.z) < 0.05) e.mode = 'orb';
      } else if (e.mode === 'orb') {
        e.x = e.home.x + Math.sin(e.t * 0.9) * 0.6; e.z = e.home.z + Math.sin(e.t * 1.3) * 0.25;
        e.ringT -= dt;
        if (e.ringT <= 0 && P.alive) {
          e.ringT = 2.8 / (0.7 + heat() * 0.5); e.rot += 0.3; e.rings++;
          if (e.rings % 3 === 0) ring(e.x, e.z, 6, bsp(2.6), e.rot, { color: bcol(2), big: true });   // (every third ring: big gold ones to shoot down)
          else ring(e.x, e.z, 8 + Math.round(heat() * 2), bsp(3.0), e.rot, { color: bcol(2) });
        }
        if (st > e.holdEnd) e.mode = 'leave';
      } else if (e.mode === 'bossIn') {
        e.z += (-4.1 - e.z) * Math.min(1, dt * 0.9);
        if (e.z > -4.25) { e.mode = 'boss'; e.shielded = false; e.bt = 0; }
      } else if (e.mode === 'boss') bossAct(e, dt);
      e.vx = (e.x - ox) / Math.max(dt, 1e-4); e.vz = (e.z - oz) / Math.max(dt, 1e-4);
      const g = e.model.group;
      g.position.set(e.x, 0.3, e.z - e.kb);
      if (!e.boss && !e.rock) {   // (fighting or in formation, face you; otherwise face the way it flies)
        const sp = Math.hypot(e.vx, e.vz), faceYou = e.mode === 'fight' || e.mode === 'slot';
        const want = faceYou ? Math.atan2(P.x - e.x, P.z - e.z) : sp > 0.6 ? Math.atan2(e.vx, e.vz) : 0;
        let d = want - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, dt * 10);
        g.rotation.z = THREE.MathUtils.clamp(-e.vx * 0.05, -0.5, 0.5);   // (banking into turns)
      }
      g.scale.setScalar(e.size * (e.flash > 0 ? (e.rock ? 1.06 : 1.14) : 1));
      e.model.spin(dt, gt);
    }
    enemies = enemies.filter(e => !e.dead);
  }
  function bossAct(e, dt) {
    e.bt += dt;
    const T = e.timers, every = (k, gap, fn) => { T[k] = (T[k] ?? gap * 0.5) - dt; if (T[k] <= 0) { T[k] += gap; fn(); } };
    const frac = e.hp / e.maxHp, B = BULLET * 1.05;
    if (e.type !== 'queen') return;
    const phase = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
    if (phase !== e.phase) {   // a new phase: her bullets burst away, a breath, then the new pattern
      e.phase = phase; e.pauseT = 1.8; popBullets(() => true); burst(e.x, e.z, 2.2, C.pink); snd.boom(); hitStop = 0.18;
      banner(phase === 1 ? 'PHASE II' : 'PHASE III', '', 1.4);
    }
    e.x = Math.sin(e.bt * 0.38) * (phase === 2 ? 1.2 : 2.2); e.z = -4.2 + Math.sin(e.bt * 0.7) * 0.35;
    if (e.pauseT > 0) { e.pauseT -= dt; return; }
    if (!P.alive) return;
    if (phase === 0) {
      every('fan', 1.9, () => fan(e.x, e.z + 1, 7, 0.9, 5.0 * B, { color: bcol(2) }));
      every('blades', 0.32, () => { for (const s of [-1, 1]) shoot(e.x + s * 1.95, e.z + 0.25, Math.PI / 2 - s * 0.75, 4.0 * B, { color: bcol(1), turn: s * 0.55, needle: true }); });
    } else if (phase === 1) {
      every('flower', 0.2, () => { e.rot += 0.27; ring(e.x, e.z + 0.3, 5, 3.6 * B, e.rot, { color: bcol(0) }); });
      every('big', 2.4, () => fan(e.x, e.z + 1, 3, 0.6, 3.0 * B, { color: bcol(2), big: true }));
    } else {
      every('spiralA', 0.16, () => { e.rot += 0.2; ring(e.x, e.z + 0.3, 4, 3.4 * B, e.rot, { color: bcol(0) }); });
      every('spiralB', 0.2, () => { e.rot2 -= 0.16; ring(e.x, e.z + 0.3, 3, 3.0 * B, e.rot2, { color: bcol(1) }); });
      every('wall', 4.2, () => {
        const n = 22, gap = Math.floor(Math.random() * n);
        for (let i = 0; i < n; i++) if ((i - gap + n) % n > 4) shoot(e.x, e.z, i / n * Math.PI * 2, 2.2 * B, { color: bcol(2), big: true });
      });
    }
  }

  // ---------- You ----------
  function fireShots(dt) {
    P.fireT -= dt;
    const laser = P.weapon === 'laser' && wl() > 0 && firing() && P.alive;
    beam.visible = laser;
    if (laser) {
      const L = LASER[wl()], w = L.w * (keys.has('shift') ? 0.8 : 1), [nx, nz] = turned(NOSE.x, NOSE.z), len = 22;
      beam.position.set(P.x + nx, 0.55, P.z + nz); beam.rotation.y = P.yaw; beam.scale.set(w * 1.6, 1, len);   // (along your aim)
      beam.material.uniforms.uTime.value = gt; beam.material.uniforms.uLen.value = len;
      const along = (x, z) => (x - P.x) * P.ax + (z - P.z) * P.az, across = (x, z) => Math.abs((x - P.x) * P.az - (z - P.z) * P.ax);
      for (const e of enemies) if (!e.dead && along(e.x, e.z) > 0 && across(e.x, e.z) < w + e.r * 0.7) {
        hurt(e, L.dps * dmgMul() * dt, true, true);
        if (Math.random() < dt * 24) fx.spawn({ x: e.x + (Math.random() - 0.5) * 0.3, z: e.z + e.r * 0.5, vx: (Math.random() - 0.5) * 5, vz: 2 + Math.random() * 3, w: 0.18, h: 0.18, shape: SHAPE.spark, color: C.emerald, life: 0.3, fade: true });
      }
      for (const b of eb.list) if (b.shootable && along(b.x, b.z) > 0 && across(b.x, b.z) < w + 0.15) popShootable(b);
      snd.laser();
    } else if (firing() && P.alive && P.fireT <= 0) {
      P.fireT = 1 / 12;
      const out = [];   // each shot: [from x, from z, angle (0 straight ahead), damage]
      if (P.weapon === 'base') out.push([NOSE.x, NOSE.z, 0, 14]);
      else if (P.weapon === 'multi') {   // (Nate, Dec 13: straight parallel streams, 2, 4, then 6)
        const n = MULTI[wl()], dmg = [0, 11, 10, 9][wl()];
        for (let k = 0; k < n / 2; k++) for (const m of MUZ) out.push([m.x + Math.sign(m.x) * k * 0.2, m.z + k * 0.1, 0, dmg]);
      } else if (P.weapon === 'spread') {
        const n = SPREAD[wl()], arc = 0.16 + wl() * 0.14, dmg = [0, 9, 8.5, 7.2][wl()];
        for (let i = 0; i < n; i++) { const f = n > 1 ? i / (n - 1) - 0.5 : 0, m = f < 0 ? MUZ[0] : MUZ[1]; out.push([m.x, m.z, f * arc * 2, dmg]); }
      }
      for (const [lx, lz, a, dmg] of out) {   // (turned to your aim: from the barrels, out along where you point)
        const sp = 24, [ox, oz] = turned(lx, lz), [dx, dz] = turned(Math.sin(a), -Math.cos(a));
        pb.spawn({ x: P.x + ox, z: P.z + oz, vx: dx * sp + P.vx * 0.15, vz: dz * sp + P.vz * 0.15, w: 0.17, h: 0.72, r: 0.18, shape: SHAPE.needle, color: C.emerald, dmg: dmg * dmgMul(), life: 2 });
      }
      for (const m of (P.weapon === 'base' ? [NOSE] : MUZ)) { const [ox, oz] = turned(m.x, m.z - 0.08); fx.spawn({ x: P.x + ox, z: P.z + oz, w: 0.42, h: 0.42, shape: SHAPE.spark, color: C.emerald, life: 0.05, fade: true }); }
      snd.shot();
    }
    updateOptions(dt);
    if (P.lv.missiles && P.alive && firing()) {   // missiles: 2, 4 or 6 each launch, homing on the nearest targets
      P.rocketT -= dt;
      if (P.rocketT <= 0) {
        P.rocketT = MISSILE_EVERY; snd.rocket();
        const n = MISSILES[P.lv.missiles];
        for (let i = 0; i < n; i++) {
          const m = MUZ[i % 2], side = Math.sign(m.x), spreadOut = 1 + Math.floor(i / 2) * 0.8;
          const [ox, oz] = turned(m.x, m.z), [vx, vz] = turned(side * 4 * spreadOut, -3 + Math.floor(i / 2));   // (out to the sides, then they turn in)
          pb.spawn({ x: P.x + ox, z: P.z + oz, vx, vz, w: 0.2, h: 0.5, r: 0.22, shape: SHAPE.needle, color: C.red, dmg: MISSILE_DMG * dmgMul(), life: 3, rocket: true, pick: i });
        }
      }
    }
  }
  function popShootable(b) {
    b.dead = true; addScore(5); snd.hit();
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; fx.spawn({ x: b.x, z: b.z, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, w: 0.16, h: 0.16, shape: SHAPE.spark, color: C.gold, life: 0.3, fade: true }); }
    fx.spawn({ x: b.x, z: b.z, w: 0.3, h: 0.3, grow: 3, shape: SHAPE.ring, color: C.gold, life: 0.25, fade: true });
  }
  function hitMe(rock = false) {   // (Nate, Dec 14: a hit takes a drone first, then your shield (any one hit, a rock too), then a piece of your hull;
    // the third hull hit and the ship goes down. With no shield up, a rock takes the ship down outright)
    if (P.invuln > 0 || !P.alive) return;
    if (P.drones > 0) {
      P.drones--; P.invuln = 1.2; const o = opts[P.drones].userData;
      burst(o.x, o.z, 1.2, C.cyan); applyPowers(); hud(); snd.shieldBreak(); hitStop = 0.08; toast('DRONE LOST');
      popBullets(b => Math.hypot(b.x - P.x, b.z - P.z) < 2.2);
      return;
    }
    if (P.shield) {   // (one hit; it comes back on its own after SHIELD_BACK seconds)
      P.shield = false; P.shieldT = SHIELD_BACK; P.invuln = 1.2; applyPowers(); hud(); snd.shieldBreak(); hitStop = 0.08;
      burst(P.x, P.z, 1.3, C.emerald); popBullets(b => Math.hypot(b.x - P.x, b.z - P.z) < 2.2);
      return;
    }
    P.hull = rock ? 0 : P.hull - 1;
    if (P.hull > 0) {   // (the hull takes it: sparks, a jolt, a moment to get clear)
      P.invuln = 1.4; hitStop = 0.1; shake = Math.max(shake, 0.35); snd.die();
      burst(P.x, P.z, 1.1, C.red); popBullets(b => Math.hypot(b.x - P.x, b.z - P.z) < 2.4);
      toast(P.hull === 1 ? 'HULL CRITICAL' : 'HULL HIT'); hud();
      return;
    }
    P.alive = false; P.deaths++; P.stageDeaths++; P.lives--; P.respawn = 1.6;
    ship.group.visible = false; beam.visible = false;
    burst(P.x, P.z, 2.6, C.emerald); snd.die(); shake = 0.6; hitStop = 0.2;
    popBullets(b => Math.hypot(b.x - P.x, b.z - P.z) < 3.5);
    // (losing a ship costs the ship; your level and upgrades stay)
    P.vx = 0; P.vz = 0;
    applyPowers(); hud();
  }
  function updateMe(dt) {
    if (P.alive && !P.shield && P.shieldT > 0) {   // (the shield coming back on its own)
      const was = Math.ceil(P.shieldT);
      P.shieldT -= dt;
      if (Math.ceil(P.shieldT) !== was) hud();
      if (P.shieldT <= 0) { P.shieldT = 0; P.shield = true; applyPowers(); hud(); snd.power(); toast('SHIELD'); }
    }
    if (!P.alive) {
      P.respawn -= dt;
      if (P.respawn <= 0) {
        if (P.lives <= 0) { setMode('over'); return; }
        P.alive = true; P.invuln = 2.6; P.x = 0; P.z = 6.2; P.shield = true; P.shieldT = 0; P.hull = HULL; applyPowers(); hud(); ship.group.visible = true;   // (every new ship starts with a shield)
        popBullets(b => b.z > 1.5);
      }
      return;
    }
    const slow = keys.has('shift');
    const ox = P.x, oz = P.z;
    if (touch) {   // (finger: glide to where the finger says)
      if (touch.tx != null) { P.x += (touch.tx - P.x) * Math.min(1, dt * 22); P.z += (touch.tz - P.z) * Math.min(1, dt * 22); }
    } else {       // (keys: ease into and out of moves)
      let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      let mz = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
      const len = Math.hypot(mx, mz) || 1, sp = speedNow() * (slow ? SLOW : 1);
      const tvx = mx / len * sp, tvz = mz / len * sp, k = Math.min(1, dt * (slow ? ACCEL * 1.6 : ACCEL));
      P.vx += (tvx - P.vx) * k; P.vz += (tvz - P.vz) * k;
      P.x += P.vx * dt; P.z += P.vz * dt;
    }
    P.x = THREE.MathUtils.clamp(P.x, MIN_X, MAX_X); P.z = THREE.MathUtils.clamp(P.z, MIN_Z, MAX_Z);
    const rvx = (P.x - ox) / dt, rvz = (P.z - oz) / dt;
    if (touch) { P.vx = rvx; P.vz = rvz; }
    if (P.invuln > 0) P.invuln -= dt;
    const g = ship.group;
    g.position.set(P.x, 0.3, P.z);
    updateAim();   // (turn to face your aim, quick but smooth)
    const wantYaw = Math.atan2(-P.ax, -P.az); let dy = wantYaw - P.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    P.yaw += dy * Math.min(1, dt * 18); g.rotation.y = P.yaw;
    const side = rvx * Math.cos(P.yaw) - rvz * Math.sin(P.yaw), fwd = -(rvx * Math.sin(P.yaw) + rvz * Math.cos(P.yaw));   // (your move, seen from the ship)
    g.rotation.z += (THREE.MathUtils.clamp(-side * 0.07, -0.55, 0.55) - g.rotation.z) * Math.min(1, dt * 12);   // (banks into its moves)
    g.rotation.x += (THREE.MathUtils.clamp(-fwd * 0.025, -0.2, 0.2) - g.rotation.x) * Math.min(1, dt * 8);
    g.visible = P.invuln <= 0 || Math.floor(P.invuln * 14) % 2 === 0;
    ship.setThrust(0.55 + fwd * 0.09 + Math.abs(side) * 0.02);   // (the exhaust flares as you push forward)
    ship.setCore(slow || !!touch);
    fireShots(dt);
    // bullets and bodies against your core
    for (const b of eb.list) if (!b.dead && Math.abs(b.x - P.x) < 0.6 && Math.abs(b.z - P.z) < 0.6 && Math.hypot(b.x - P.x, b.z - P.z) < b.r + CORE_R) { b.dead = true; hitMe(); break; }
    if (P.alive) for (const e of enemies) if (!e.dead && !e.shielded && Math.hypot(e.x - P.x, e.z - P.z) < e.r * (e.rock ? 0.85 : 0.6) + CORE_R) { hitMe(e.rock); if (!e.boss) hurt(e, Infinity, false); break; }
  }
  function updateShots(dt) {
    pb.update(dt, b => {
      if (b.rocket) {   // steer toward the nearest enemy, leave a trail
        const live = enemies.filter(e => !e.dead && !e.shielded && e.z > -8), ships = live.filter(e => !e.rock);   // (ships first, rocks when there are none)
        const near = (ships.length ? ships : live).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
        const best = near.length ? near[(b.pick || 0) % Math.min(near.length, 4)] : null;   // (each missile of a launch takes a different one of the nearest)
        const sp = Math.min(11, Math.hypot(b.vx, b.vz) + 14 * dt);
        let a = Math.atan2(b.vz, b.vx);
        const want = best ? Math.atan2(best.z - b.z, best.x - b.x) : a, d = Math.atan2(Math.sin(want - a), Math.cos(want - a));
        a += THREE.MathUtils.clamp(d, -5 * dt, 5 * dt);
        b.vx = Math.cos(a) * sp; b.vz = Math.sin(a) * sp;
        if (Math.random() < 0.7) fx.spawn({ x: b.x, z: b.z, w: 0.16, h: 0.16, shape: SHAPE.spark, color: C.gold, life: 0.25, fade: true });
      }
      for (const e of enemies) {
        if (e.dead || e.shielded) continue;
        if (Math.abs(e.x - b.x) < e.r + 0.35 && Math.abs(e.z - b.z) < e.r + 0.35 && Math.hypot(e.x - b.x, e.z - b.z) < e.r + b.r * 0.6) {
          b.dead = true; hurt(e, b.dmg); snd.hit();
          // (the hit: a bright splash where it landed, sparks thrown back toward you, a white flash over the enemy)
          fx.spawn({ x: b.x, z: b.z, w: b.rocket ? 0.7 : 0.38, h: b.rocket ? 0.7 : 0.38, shape: SHAPE.spark, color: C.white, life: 0.07, fade: true });
          for (let i = 0; i < 3; i++) fx.spawn({ x: b.x, z: b.z, vx: (Math.random() - 0.5) * 6, vz: 2 + Math.random() * 4, w: 0.12, h: 0.12, shape: SHAPE.spark, color: C.emerald, life: 0.18, fade: true });
          if (!e.dead) fx.spawn({ x: e.x, z: e.z - e.kb, w: e.r * 2.6, h: e.r * 2.6, shape: SHAPE.spark, color: [0.9, 0.85, 1.0], life: 0.06, fade: true });
          if (b.rocket) burst(b.x, b.z, 0.4, C.gold);
          return;
        }
      }
      for (const s of eb.list) if (s.shootable && !s.dead && Math.abs(s.x - b.x) < 0.4 && Math.abs(s.z - b.z) < 0.4 && Math.hypot(s.x - b.x, s.z - b.z) < s.r + b.r * 0.6) { b.dead = true; popShootable(s); return; }
    });
  }
  // ---------- The frame ----------
  let rt = 0, camX = 0, slowK = 1;
  run.later = [];
  function frame(dt) {
    dt = Math.min(dt, 1 / 30);
    rt += dt;
    if (mode === 'play' && hitStop > 0) {   // (the blink of freeze on a big hit: everything holds, the glow still plays)
      hitStop -= dt;
      fx.update(dt * 0.15);
    } else if (mode === 'play') {
      gt += dt; st += dt;
      if (run.between) {   // (between stages: the clear banner, then the next stage)
        if (st >= run.between) {
          if (si + 1 < STAGES.length) { loadStage(si + 1); }
          else { setMode('clear'); }
        }
      } else {
        runTimeline(); rockStream(dt * FIGHT); showerStep(dt);
        const L = stage.levels || [];
        if (run.lvI < L.length && st >= L[run.lvI] && P.alive) levelUp(run.lvI++);   // (Nate, Dec 14: the board's three level ups)
      }
      updateEnemies(dt * FIGHT);   // (the fight runs slower than real time)
      updateMe(dt);
      updateShots(dt);
      updateNums(dt);
      eb.update(dt * FIGHT);
      fx.update(dt);
      if (run.boss && !run.boss.dead && !run.shower) $('.bossbar .fill').style.width = Math.max(0, run.boss.hp / run.boss.maxHp * 100) + '%';
      if (stage.look.storm && Math.random() < dt * 0.12) { shake = Math.max(shake, 0.05); space.flash(); }   // (lightning in the storm)
    } else {
      ship.group.position.set(P.x, 0.3, P.z); beam.visible = false;
      if (mode === 'title') { ship.group.rotation.z = Math.sin(rt * 1.2) * 0.12; ship.setCore(false); }
      fx.update(mode === 'pause' ? 0 : dt); eb.update(0); pb.update(0);
    }
    slowK += ((mode === 'play' && st < run.wallEnd ? 0.2 : 1) - slowK) * Math.min(1, dt * 1.2);   // (the asteroid wall: the trip slows right down)
    const cruise = (mode === 'play' ? 1 + ramp() * 0.6 + Math.max(0, -P.vz) * 0.05 : 0.45) * SCENERY * slowK;   // (faster as the board builds, and when you push ahead; Nate, Dec 13: the scenery rushes, the fight is slow)
    space.update(mode === 'pause' ? 0 : dt, rt, cruise, mode === 'play' || mode === 'pause' ? ramp() : 0);
    if (mode === 'play') $('.journey .fill').style.width = (ramp() * 100).toFixed(2) + '%';
    ship.tick(dt, rt);
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('.banner').style.opacity = 0; }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('.toast').style.opacity = 0; }
    shake *= Math.pow(0.02, dt);
    camX += (P.x * FOLLOW - camX) * Math.min(1, dt * 3);   // (drifts with you side to side)
    camera.position.copy(camBase).add(new THREE.Vector3(camX + (Math.random() - 0.5) * shake, 0, (Math.random() - 0.5) * shake));
    camera.lookAt(camTarget.x + camX + shake * 0.2 * (Math.random() - 0.5), 0, camTarget.z);
    composer.render();
    drawNums();
  }

  // ---------- Leaving ----------
  let stopped = false;
  function stop() {
    if (stopped) return; stopped = true;
    removeEventListener('keydown', onKeyDown, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('blur', onBlur); removeEventListener('resize', onResize);
    ui.remove();
    clearField();
    space.dispose(); kit.dispose(); rocks.dispose();
    for (const g of [eb, pb, fx]) { g.mesh.geometry.dispose(); g.mesh.material.dispose(); }
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    composer.dispose();
    renderer.toneMappingExposure = prevExposure;
  }

  showPanel('title'); hud();
  return { frame, stop };
}
// >>>>> END OF FILE: Haven/games/shooter/shooter.js <<<<<
