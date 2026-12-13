// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/shooter.js <<<<<
// Star Shooter (Nate, Dec 12): an upward shooter in the Arcade's cabinet, in the spirit of Silpheed: long runs with
// enemies flying by and circling all over, fair bullets, and a score that builds slowly.
//   Controls   W A S D or arrows to fly (the ship eases into and out of moves and banks), hold Space (or the left
//              mouse button) to fire, hold Shift to fly slow and precise (your hit core shows: only that small dot
//              counts), Esc to pause. Phones: drag anywhere to fly, it fires while you touch.
//   Ships      3, each starting with a shield; an extra one at 3,000, 8,000 and 15,000 points, then every 10,000.
//              Losing a ship starts you over at level 1 with Shield I; the bullets near you burst away.
//   Hitting    shots spark where they land, the enemy flashes and is knocked back, big kills freeze the action for a
//              blink. Big gold ringed bullets can be shot down (5 points). Points come only from what you shoot.
//   Leveling   (Nate, Dec 12: no drops) kills fill the level bar; at each level the action freezes in a gold flash and
//              a split menu offers a WEAPON (Double 2/3/4 streams, Spread 4/6/10, Laser thin/wide/huge: weak at first,
//              great at max) or an EXTRA (Shield 1/2/3 hits, refilling; Option 1 turret, 2, then they fire double;
//              Missiles 1/2/4). Each has three levels; a weapon's level stays when you switch. Speed is free at levels
//              3 and 5. Start: level 1, a single nose shot, Shield I. About 10 levels a stage; top: level 18.
//   Enemies    ten ships (enemies.js), about three in stage 1 and more each stage. Every group comes in from out of
//              sight, does one or two random moves (loop, circle, zigzag, hover, swoop, figure 8; new every time),
//              fires at least once (more as the stages go on) and leaves out of sight.
//   Stages     three 4 minute timelines from levels.js, one into the next: Amethyst Nebula, Emerald Drift, The Storm
//              (the Nebula Queen waits at its end). Anything you miss flies off with its points. A gold journey bar
//              under the scores fills as you fly through each stage.
//   The view   tipped about 45 degrees, from above and behind you looking out ahead, as close in as fits the whole
//              field; it drifts with you a little side to side. Space streams past below (fx.js makeSpace): clouds,
//              stars, speed streaks, crystal rocks, the stage's planets, the citadel at the very end.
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
import { makeKit, TYPES } from './enemies.js';
import { STAGES, pathPoints } from './levels.js';

const SHIP_S = 0.78;                         // the ship's size in the game
const FOE_S = 1.3;                           // the enemies' size in the game (their hit sizes grow with it)
const MIN_X = -FW / 2 + 0.4, MAX_X = FW / 2 - 0.4, MIN_Z = -4.4, MAX_Z = FH / 2 - 0.6;   // where you can fly: all but the top band, where formations gather
const CORE_R = 0.085;                        // your hit core
const SPEEDS = [6.4, 7.8, 9.2], SLOW = 0.42; // flying speed with no, one, two speed power ups; slow mode
const ACCEL = 16;                            // how quickly the ship eases into and out of moves
const EXTRA = [3000, 8000, 15000];           // extra ships, then every 10,000
const BULLET = 0.75;                         // all enemy bullet speeds (Nate: fewer and slower)
// Leveling (Nate, Dec 12): no drops. Shooting enemies fills the level bar; each level the action freezes and a split
// menu offers a weapon or an extra. Everything has three levels. Speed comes free at levels 3 and 5. You start at
// level 1 with Shield I, so 17 picks take you to the top: level 18.
const POWER = {   // name, color, the mark on its card, what each of its three levels does
  double:   { name: 'DOUBLE SHOT', color: '#ffd36a', mark: 'II', kind: 'weapon', what: ['2 streams', '3 streams', '4 streams'] },
  spread:   { name: 'SPREAD SHOT', color: '#ff9a3c', mark: 'W',  kind: 'weapon', what: ['a fan of 4', 'a fan of 6', 'a fan of 10'] },
  laser:    { name: 'LASER',       color: '#ff5fd2', mark: 'L',  kind: 'weapon', what: ['a thin beam', 'a wide beam', 'a huge beam'] },
  shield:   { name: 'SHIELD',      color: '#3dffa8', mark: '◯', kind: 'extra',  what: ['takes 1 hit', 'takes 2 hits', 'takes 3 hits'] },
  option:   { name: 'OPTION',      color: '#5ff4ff', mark: '✦', kind: 'extra',  what: ['1 turret', '2 turrets', 'turrets fire double'] },
  missiles: { name: 'MISSILES',    color: '#ff5a4a', mark: 'M',  kind: 'extra',  what: ['1 missile', '2 missiles', '4 missiles'] }
};
const PICKS = Object.keys(POWER), ROMAN = ['', 'I', 'II', 'III'];
const SPEED_AT = [3, 5];                                        // (the levels that bring a free speed up)
const NEED = n => 120 + 95 * n;                                 // (points of kills from level n to the next: about 10 levels a stage)
const SHIELD_REFILL = 16;                                       // (seconds for a lost shield hit to come back)
const LASER = [null, { w: 0.12, dps: 20 }, { w: 0.26, dps: 40 }, { w: 0.5, dps: 78 }];   // (Nate: weak at first, great at max: beam half width, damage a second)
const SPREAD = [null, 4, 6, 10];                                                       // (shots in the fan at each step)
const MISSILES = [0, 1, 2, 4];
const DOUBLE = [null, 2, 3, 4];                                                         // (streams at each step)                                                          // (missiles each launch at each step)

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
  const camera = new THREE.PerspectiveCamera(46, innerWidth / innerHeight, 0.1, 900);
  const camBase = new THREE.Vector3(), camTarget = new THREE.Vector3(0, 0, 0.9);
  // (tipped about 45 degrees: from above and behind you, looking out ahead; as close in as fits the whole field, near
  // to far, with the near part filling the screen. FOLLOW: how much it drifts with you side to side)
  const TILT = 0.8, FOLLOW = 0.3;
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
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const onResize = () => { fit(); composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight); };
  addEventListener('resize', onResize);

  let si = 0, stage = STAGES[0];
  let space = makeSpace(scene, stage.look);
  const eb = new Glows(scene, 1400, 0.62);    // enemy bullets
  const pb = new Glows(scene, 500, 0.56);     // your shots and rockets
  const fx = new Glows(scene, 1600, 0.68);    // sparks, rings, flashes
  const kit = makeKit({ envMap });
  eb.stretch = pb.stretch = fx.stretch = 1 / Math.cos(0.8);   // (round from the tipped camera: matches TILT)
  // ---------- Your ship ----------
  const ship = makeShip({ envMap });
  ship.group.scale.setScalar(SHIP_S);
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
    #starShooter .lvl .track { margin-top: 3px; height: 5px; border-radius: 3px; background: rgba(20, 8, 30, 0.7); box-shadow: 0 0 0 1px rgba(240, 192, 96, 0.55); }
    #starShooter .lvl .fill { height: 100%; width: 0; border-radius: 3px; background: linear-gradient(90deg, #2dffa0, #ffd36a); box-shadow: 0 0 8px rgba(255, 200, 90, 0.8); transition: width 0.2s; }
    #starShooter .flash { position: absolute; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(circle at 50% 70%, rgba(255, 250, 220, 1), rgba(255, 210, 120, 0.6) 40%, rgba(255, 190, 80, 0) 75%); }
    #starShooter .panel[data-p="level"] { background: radial-gradient(ellipse at center, rgba(40, 14, 60, 0.55), rgba(2, 1, 6, 0.86)); }
    #starShooter .panel[data-p="level"] h1 { animation: lvPop 0.6s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
    @keyframes lvPop { from { transform: scale(0.3); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    #starShooter .split { display: flex; gap: clamp(14px, 4vw, 48px); align-items: flex-start; animation: lvIn 0.5s 0.25s both; }
    @keyframes lvIn { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 1; } }
    #starShooter .col { display: flex; flex-direction: column; gap: 10px; width: min(40vw, 300px); }
    #starShooter .col h2 { margin: 0 0 2px; text-align: center; font-size: 18px; letter-spacing: 6px; }
    #starShooter .pick { display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 14px; cursor: pointer; text-align: left;
      background: linear-gradient(180deg, rgba(48, 30, 14, 0.94), rgba(16, 9, 4, 0.94)); border: 1px solid rgba(240, 192, 96, 0.7);
      box-shadow: 0 0 10px rgba(255, 190, 80, 0.25), inset 0 1px 0 rgba(255, 235, 180, 0.25); transition: transform 0.1s, box-shadow 0.15s; color: #f6e2b0; font-family: Georgia, serif; }
    #starShooter .pick.on, #starShooter .pick:hover { transform: scale(1.04); border-color: #ffe7a8; box-shadow: 0 0 26px rgba(255, 210, 110, 0.85), inset 0 1px 0 rgba(255, 240, 200, 0.5); }
    #starShooter .pick i { flex: none; width: 42px; height: 42px; border-radius: 50%; display: grid; place-items: center; font: bold 18px Georgia, serif; font-style: normal; color: #1a0a02;
      box-shadow: 0 0 0 2px #ffd36a, 0 0 14px var(--c); background: radial-gradient(circle at 38% 34%, #fff, var(--c) 45%, #140620 100%); }
    #starShooter .pick b { display: block; font-size: 15px; letter-spacing: 2px; }
    #starShooter .pick small { display: block; font-size: 12px; color: #e8d6ff; letter-spacing: 1px; margin-top: 2px; }
    #starShooter .pips { display: inline-flex; gap: 4px; margin-left: 8px; vertical-align: middle; }
    #starShooter .pips u { width: 9px; height: 9px; border-radius: 50%; text-decoration: none; background: rgba(255, 255, 255, 0.12); box-shadow: 0 0 0 1px rgba(240, 192, 96, 0.6); }
    #starShooter .pips u.have { background: #ffd36a; box-shadow: 0 0 6px #ffd36a; }
    #starShooter .pips u.next { background: #2dffa0; box-shadow: 0 0 8px #2dffa0; animation: pip 0.8s infinite alternate; }
    @keyframes pip { from { opacity: 0.45; } to { opacity: 1; } }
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
  <div class="lvl gold"><span data-k="lv">LEVEL 1</span><div class="track"><div class="fill"></div></div></div>
  <div class="lives"></div>
  <div class="powers"></div>
  <div class="banner"><div class="big gold"></div><div class="sub"></div></div>
  <div class="toast gold"></div>
  <div class="panel" data-p="title">
    <h1 class="gold">STAR SHOOTER</h1>
    <p>${phone ? 'Drag anywhere to fly · it fires while you touch' : 'W A S D or arrows: fly · hold Space or the mouse: fire · hold Shift: slow and precise · Esc: pause'}</p>
    <p>Only the small glowing core of your ship can be hit. Gold ringed bullets can be shot down.</p>
    <button class="btn" data-a="play">PLAY</button>
    <button class="btn dim" data-a="quit">BACK TO ARCADE</button>
  </div>
  <div class="panel" data-p="pause">
    <h1 class="gold">PAUSED</h1>
    <button class="btn" data-a="resume">RESUME</button>
    <button class="btn" data-a="play">RESTART</button>
    <button class="btn dim" data-a="quit">BACK TO ARCADE</button>
  </div>
  <div class="panel" data-p="level">
    <h1 class="gold" data-k="lvtitle">LEVEL UP</h1>
    <p>Pick a weapon or an extra</p>
    <div class="split"><div class="col" data-k="weapons"><h2 class="gold">WEAPON</h2></div><div class="col" data-k="extras"><h2 class="gold">EXTRA</h2></div></div>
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
    <p>More stages are on their way.</p>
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
  const fresh = () => ({ x: 0, z: 5.6, vx: 0, vz: 0, lives: 3, alive: true, invuln: 2, respawn: 0, speed: 0, weapon: 'base', fireT: 0, rocketT: 0, optT: 0, score: 0, nextExtra: 0, deaths: 0, stageDeaths: 0,
    lv: { double: 0, spread: 0, laser: 0, shield: 1, option: 0, missiles: 0 }, shieldHits: 1, shieldT: 0, level: 1, xp: 0, pending: 0 });
  const P = fresh();
  const wl = () => P.lv[P.weapon] || 0;   // (the level of the weapon you're using)
  let enemies = [], items = [], shake = 0, hitStop = 0;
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
    if (P.speed) chips.push('SPEED ' + ROMAN[P.speed]);
    if (P.weapon !== 'base') chips.push(POWER[P.weapon].name + ' ' + ROMAN[wl()]);
    for (const k of ['option', 'missiles']) if (P.lv[k]) chips.push(POWER[k].name + ' ' + ROMAN[P.lv[k]]);
    if (P.lv.shield) chips.push('SHIELD ' + '◆'.repeat(P.shieldHits) + '◇'.repeat(P.lv.shield - P.shieldHits));
    K('lv').textContent = P.level >= 18 ? 'LEVEL 18 · MAX' : 'LEVEL ' + P.level;
    $('.lvl .fill').style.width = (P.level >= 18 ? 100 : Math.min(100, P.xp / NEED(P.level - 1) * 100)) + '%';
    $('.powers').innerHTML = chips.map(c => `<span class="chip">${c}</span>`).join('');
  }
  function nextExtraAt() { return P.nextExtra < EXTRA.length ? EXTRA[P.nextExtra] : EXTRA[EXTRA.length - 1] + (P.nextExtra - EXTRA.length + 1) * 10000; }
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
    enemies = []; for (const it of items) scene.remove(it.sprite); items = [];
    eb.clear(); pb.clear(); fx.clear();
    $('.bossbar').style.display = 'none';
  }
  function loadStage(i) {
    si = i; stage = STAGES[i];
    space.dispose(); space = makeSpace(scene, stage.look);
    K('where').textContent = stage.name;
    run.ev = stage.events; run.ei = 0; run.groups = []; run.later = []; run.boss = null; run.diveT = 3; run.fireT = 2; run.endT = 0; run.between = 0;
    F.next = 0; st = 0; P.stageDeaths = 0;
    for (const e of enemies) if (!e.boss) { e.mode = 'leave'; e.group = null; }   // (anything still about flies off: a new stage starts clean)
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
  const GAME_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift', 'j', 'k', 'z', 'x', 'escape', 'p', 'enter'];
  const onKeyDown = e => {
    const k = e.key.toLowerCase();
    if (!GAME_KEYS.includes(k)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    snd.wake();
    if (k === 'escape' || k === 'p') { if (mode === 'play') setMode('pause'); else if (mode === 'pause') setMode('play'); return; }
    if ((k === ' ' || k === 'enter') && (mode === 'title' || mode === 'over' || mode === 'clear') && !e.repeat) { newGame(); return; }
    if (mode === 'level') {   // (the level menu: arrows or W A S D move between the cards, Space or Enter picks)
      const dx = (k === 'arrowright' || k === 'd') - (k === 'arrowleft' || k === 'a'), dz = (k === 'arrowdown' || k === 's') - (k === 'arrowup' || k === 'w');
      if (dx || dz) moveSel(dx, dz);
      else if ((k === ' ' || k === 'enter') && !e.repeat && lvLock <= 0 && !lvNeedRelease && lvCards[lvSel]) { keys.add(k); choose(lvCards[lvSel].dataset.pick); return; }
    }
    keys.add(k);
  };
  const onKeyUp = e => { const k = e.key.toLowerCase(); if (GAME_KEYS.includes(k)) { keys.delete(k); e.stopImmediatePropagation(); } };
  const onBlur = () => { keys.clear(); mouseFire = false; touch = null; if (mode === 'play') setMode('pause'); };
  addEventListener('keydown', onKeyDown, true); addEventListener('keyup', onKeyUp, true); addEventListener('blur', onBlur);
  ui.addEventListener('pointerdown', e => {
    if (e.target.closest('.btn') || e.target.closest('.pick')) return;
    snd.wake();
    if (e.pointerType === 'touch') touch = { id: e.pointerId, x: e.clientX, y: e.clientY, px: P.x, pz: P.z };
    else if (e.button === 0) mouseFire = true;
  });
  ui.addEventListener('pointermove', e => {
    if (!touch || e.pointerId !== touch.id || mode !== 'play' || !P.alive) return;
    const k = (FH + 1.4) / innerHeight * 1.25;   // (finger moves to field meters, a little quicker than the finger)
    touch.tx = THREE.MathUtils.clamp(touch.px + (e.clientX - touch.x) * k, MIN_X, MAX_X);
    touch.tz = THREE.MathUtils.clamp(touch.pz + (e.clientY - touch.y) * k, MIN_Z, MAX_Z);
  });
  const endPointer = e => { if (touch && e.pointerId === touch.id) touch = null; if (e.button === 0) mouseFire = false; };
  ui.addEventListener('pointerup', endPointer); ui.addEventListener('pointercancel', endPointer);
  const firing = () => keys.has(' ') || keys.has('j') || keys.has('z') || mouseFire || !!touch;

  // ---------- Effects ----------
  const C = { emerald: [0.25, 1.0, 0.62], gold: [1.0, 0.72, 0.3], white: [1, 1, 1], violet: [0.75, 0.35, 1.0], pink: [1.0, 0.3, 0.85], red: [1.0, 0.35, 0.25], cyan: [0.4, 0.95, 1.0] };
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
  function popBullets(test) {   // bullets turn into little sparks (when you're hit, between boss phases)
    for (const b of eb.list) if (test(b)) { b.dead = true; fx.spawn({ x: b.x, z: b.z, w: 0.18, h: 0.18, shape: SHAPE.spark, color: b.color, life: 0.3, fade: true }); }
  }
  // ---------- Enemy bullets (fewer and slower: BULLET) ----------
  const bcol = i => stage.look.bullet[i % stage.look.bullet.length];
  const ramp = () => Math.min(1, st / stage.len);                 // (0 at a stage's start .. 1 at its end: also the journey bar)
  const heat = () => 0.15 + ramp() * 0.7 + si * 0.15;              // (how keen enemies are to shoot)
  const bsp = s => s * BULLET * (1 + si * 0.08 + ramp() * 0.12);   // (bullet speed)
  function shoot(x, z, ang, sp, o = {}) {   // ang: 0 = right, PI/2 = straight down at you
    if (o.big) return eb.spawn({ x, z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, w: 0.62, h: 0.62, r: 0.18, shape: SHAPE.goldOrb, color: o.color || bcol(0), turn: o.turn || 0, life: 16, shootable: true });
    eb.spawn({ x, z, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, w: o.needle ? 0.16 : 0.26, h: o.needle ? 0.42 : 0.26, r: 0.075,
      shape: o.needle ? SHAPE.needle : SHAPE.orb, color: o.color || bcol(0), turn: o.turn || 0, life: 16 });
  }
  const aimAt = (x, z) => Math.atan2(P.z - z, P.x - x);
  function fan(x, z, n, spread, sp, o) { const a0 = aimAt(x, z); for (let i = 0; i < n; i++) shoot(x, z, a0 + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0), sp, o); }
  function ring(x, z, n, sp, off = 0, o) { for (let i = 0; i < n; i++) shoot(x, z, off + i / n * Math.PI * 2, sp, o); }
  const canShoot = (x, z) => P.alive && z < P.z - 1.2 && z > -7.8 && Math.abs(x) < FW / 2 + 0.5;   // (never point blank, never from off screen)

  // ---------- Enemies ----------
  function spawnEnemy(type, x, z, extra = {}) {
    const model = kit.make(type), T = TYPES[type];
    model.group.position.set(x, 0.3, z); model.group.scale.setScalar(FOE_S);
    scene.add(model.group);
    const e = Object.assign({ type, model, x, z, hp: T.hp, maxHp: T.hp, r: T.r * FOE_S * 0.9, score: T.score, mode: 'idle', t: 0, flash: 0, kb: 0, vx: 0, vz: 0 }, extra);
    enemies.push(e);
    return e;
  }
  function slotPos(i) {
    const col = i % 8, row = Math.floor(i / 8) % 5;
    const spread = 1 + 0.06 * Math.sin(F.t * 1.3);
    return { x: (col - 3.5) * 0.98 * spread + Math.sin(F.t * 0.55) * 0.7, z: -6.3 + row * 0.86 };
  }
  function followPath(e, pts, speed, then) {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    e.path = curve; e.pathLen = curve.getLength(); e.pathS = 0; e.pathSpeed = speed; e.pathThen = then; e.mode = 'path';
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
    hitStop = Math.max(hitStop, big >= 3 ? 0.25 : big >= 2 ? 0.14 : big >= 1.5 ? 0.06 : 0.025);   // (a blink of freeze on a kill: bigger kills, longer)
    addScore(e.score); gainXP(e.score);
    if (e.onDie) e.onDie(e);
  }
  function hurt(e, dmg, fromZ) {
    if (e.dead || e.shielded) return;
    e.hp -= dmg; e.flash = 0.07;
    if (!e.boss) e.kb = Math.min(0.35, e.kb + 0.09 * dmg);   // (knocked back up the screen a little)
    if (e.hp <= 0) killEnemy(e);
  }

  // ---------- Power ups ----------
  const iconTex = {};
  function icon(type) {
    if (iconTex[type]) return iconTex[type];
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), Pw = POWER[type];
    const gr = g.createRadialGradient(54, 50, 6, 64, 64, 60); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, Pw.color); gr.addColorStop(0.85, '#140620'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#ffd36a'; g.lineWidth = 6; g.shadowColor = '#ffcc66'; g.shadowBlur = 10; g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
    g.shadowBlur = 8; g.shadowColor = '#000'; g.fillStyle = '#1a0a02'; g.font = 'bold 50px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Pw.mark, 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; iconTex[type] = t; return t;
  }
  function dropItem(x, z, type) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: icon(type), transparent: true, depthWrite: false, toneMapped: false }));
    sprite.scale.setScalar(0.75); sprite.position.set(x, 0.75, z); scene.add(sprite);
    items.push({ type, x: THREE.MathUtils.clamp(x, -4.4, 4.4), z: Math.min(z, 2), sprite, t: 0 });
  }
  function applyPowers() { ship.setWings(P.speed); ship.setShield(P.shieldHits); for (const [i, o] of opts.entries()) o.visible = P.alive && P.lv.option > i; }   // (the shield shows one bubble layer for each hit it can still take)

  // ---------- Leveling (Nate, Dec 12): kills fill the bar; each level a split menu, a weapon or an extra ----------
  function gainXP(n) {
    if (P.level >= 18) return;
    P.xp += n;
    while (P.level + P.pending < 18 && P.xp >= NEED(P.level + P.pending - 1)) { P.xp -= NEED(P.level + P.pending - 1); P.pending++; }
    hud();
  }
  let lvSel = 0, lvLock = 0, lvNeedRelease = false, lvCards = [];
  function openLevel() {
    P.pending--; P.level++;
    if (SPEED_AT.includes(P.level) && P.speed < 2) { P.speed++; applyPowers(); }   // (speed is a gimme at levels 3 and 5)
    // the cards: each weapon and extra not yet at III, showing its next level
    const card = k => {
      const Pw = POWER[k], have = P.lv[k], next = have + 1;
      const pips = [1, 2, 3].map(i => `<u class="${i <= have ? 'have' : i === next ? 'next' : ''}"></u>`).join('');
      const extra = k === 'shield' ? ', refills' : '';
      return `<button class="pick" data-pick="${k}" style="--c:${Pw.color}"><i>${Pw.mark}</i><span><b>${Pw.name} ${ROMAN[next]}<span class="pips">${pips}</span></b><small>${Pw.what[next - 1]}${extra}${Pw.kind === 'weapon' && P.weapon !== k && P.weapon !== 'base' ? ' · switches weapon' : ''}</small></span></button>`;
    };
    const open = PICKS.filter(k => P.lv[k] < 3);
    if (!open.length) { addScore(1000); toast('MAX LEVEL'); hud(); return; }
    K('weapons').innerHTML = '<h2 class="gold">WEAPON</h2>' + open.filter(k => POWER[k].kind === 'weapon').map(card).join('');
    K('extras').innerHTML = '<h2 class="gold">EXTRA</h2>' + open.filter(k => POWER[k].kind === 'extra').map(card).join('');
    K('lvtitle').textContent = P.level >= 18 ? 'LEVEL 18 · MAX' : 'LEVEL ' + P.level;
    lvCards = [...ui.querySelectorAll('.pick')];
    for (const c of lvCards) c.addEventListener('click', e => { e.stopPropagation(); if (lvLock <= 0) choose(c.dataset.pick); });
    lvSel = 0; markSel();
    lvLock = 0.55; lvNeedRelease = firing();   // (you're likely holding fire: let go before Space picks)
    // the flash: the screen goes white-gold, a ring bursts off your ship, the menu pops in
    const fl = $('.flash'); fl.style.transition = 'none'; fl.style.opacity = 1; void fl.offsetWidth; fl.style.transition = 'opacity 0.7s'; fl.style.opacity = 0;
    burst(P.x, P.z, 2.2, C.gold); fx.spawn({ x: P.x, z: P.z, w: 0.8, h: 0.8, grow: 14, shape: SHAPE.ring, color: C.emerald, life: 0.8, fade: true });
    snd.power(); snd.oneUp();
    beam.visible = false; $('.banner').style.opacity = 0; bannerT = 0;   // (no stage title behind the menu)
    setMode('level');
  }
  function markSel() { lvCards.forEach((c, i) => c.classList.toggle('on', i === lvSel)); }
  function moveSel(dx, dz) {
    if (!lvCards.length) return;
    const cols = [lvCards.filter(c => POWER[c.dataset.pick].kind === 'weapon'), lvCards.filter(c => POWER[c.dataset.pick].kind === 'extra')];
    const cur = lvCards[lvSel]; let ci = cols[0].includes(cur) ? 0 : 1, ri = cols[ci].indexOf(cur);
    if (dx && cols[1 - ci].length) { ci = 1 - ci; ri = Math.min(ri, cols[ci].length - 1); }
    if (dz) ri = (ri + dz + cols[ci].length) % cols[ci].length;
    lvSel = lvCards.indexOf(cols[ci][ri]); markSel();
  }
  function choose(k) {
    snd.power(); toast(POWER[k].name + ' ' + ROMAN[P.lv[k] + 1]);
    P.lv[k]++;
    if (POWER[k].kind === 'weapon') P.weapon = k;
    if (k === 'shield') P.shieldHits = Math.min(P.lv.shield, P.shieldHits + 1);
    applyPowers();
    setMode('play'); hud();
    burst(P.x, P.z, 1.2, C.emerald);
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
    if (!P.lv.option || !P.alive || !firing()) return;
    P.optT -= dt;
    if (P.optT > 0) return;
    P.optT = 1 / 8;
    for (const [i, o] of opts.entries()) {
      if (i >= Math.min(2, P.lv.option)) continue;
      const u = o.userData, two = P.lv.option >= 3;
      for (const dx of two ? [-0.08, 0.08] : [0]) pb.spawn({ x: u.x + dx, z: u.z - 0.3, vx: 0, vz: -26, w: 0.13, h: 0.5, r: 0.14, shape: SHAPE.needle, color: C.cyan, dmg: two ? 0.9 : 0.8, life: 2 });
    }
  }

  // ---------- Maneuvers (Nate: nothing just flies down and across; every group does random moves each time) ----------
  // A plan is a list of steps: { path: [[x, z], ...], last } flown along a smooth curve, or { hover: { x, z, dur, amp,
  // w } } (hold a spot sliding side to side). Each plan: in from out of sight, one or two moves, out of sight again.
  const rnd = (a, b) => a + Math.random() * (b - a), pickOf = a => a[(Math.random() * a.length) | 0];
  const cX = x => THREE.MathUtils.clamp(x, -4.4, 4.4), cZ = z => THREE.MathUtils.clamp(z, -6.4, 2.4);
  const MOVES = {
    loop(x, z, d) {       // a full loop on the way across
      const r = rnd(1.0, 1.5), cx = x + d * r, dir = Math.random() < 0.5 ? 1 : -1, a0 = d > 0 ? Math.PI : 0, pts = [];
      for (let i = 1; i <= 16; i++) { const a = a0 + dir * i / 16 * Math.PI * 2 * 1.05; pts.push([cX(cx + Math.cos(a) * r), cZ(z + Math.sin(a) * r * 0.85)]); }
      pts.push([cX(cx + d * r * 1.8), cZ(z + rnd(-0.6, 0.8))]);
      return [{ path: pts }];
    },
    circle(x, z, d) {     // circles a spot a turn and a half
      const r = rnd(1.2, 1.7), cx = cX(x + d * r), cz = cZ(z + rnd(0.3, 1.2)), dir = Math.random() < 0.5 ? 1 : -1, a0 = Math.atan2(z - cz, x - cx), pts = [];
      for (let i = 1; i <= 22; i++) { const a = a0 + dir * i / 22 * Math.PI * 3; pts.push([cX(cx + Math.cos(a) * r), cZ(cz + Math.sin(a) * r * 0.8)]); }
      return [{ path: pts }];
    },
    figure8(x, z, d) {    // a figure 8 across the field
      const cx = cX(x + d * 2), cz = cZ(z + 0.6), A = rnd(1.6, 2.2), B = rnd(0.7, 1.0), pts = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24 * Math.PI * 2; pts.push([cX(cx - d * A * Math.sin(t) * -1), cZ(cz + B * Math.sin(2 * t))]); }
      return [{ path: pts }];
    },
    zigzag(x, z, d) {     // sharp side to side, working down the screen
      const pts = [], n = 4 + ((Math.random() * 2) | 0), w = rnd(1.2, 1.8);
      for (let i = 1; i <= n; i++) pts.push([cX(x + d * i * 0.5 + (i % 2 ? w : -w) * d), cZ(z + i * 0.75)]);
      return [{ path: pts }];
    },
    hover(x, z) {         // stops and slides side to side a moment
      return [{ hover: { x: cX(x), z: cZ(Math.min(z, -1.5)), dur: rnd(1.8, 3.2), amp: rnd(0.5, 1.2), w: rnd(1.4, 2.4) } }];
    },
    swoop(x, z, d) {      // swoops down toward you and pulls back up
      const tx = cX(P.x + rnd(-1.2, 1.2)), tz = cZ(Math.min(P.z - 2.6, 1.6));
      return [{ path: [[cX(x + d * 0.6), cZ(z + 0.8)], [cX((x + tx) / 2), cZ((z + tz) / 2 + 0.4)], [tx, tz], [cX(tx + d * 1.5), cZ(tz - 1.4)], [cX(tx + d * 2.2), cZ(tz - 3)]] }];
    }
  };
  const MOVESET = {   // (which moves each ship likes; heavy ships keep to slow ones)
    carrier: ['hover', 'zigzag', 'circle'], sentinel: ['hover', 'circle', 'figure8', 'hover'], scarab: ['hover', 'circle', 'zigzag', 'loop', 'swoop'],
    moth: ['hover', 'circle', 'figure8', 'loop', 'zigzag']
  };
  const ALL_MOVES = Object.keys(MOVES);
  function endOf(steps, x, z) { const s = steps[steps.length - 1]; return s.path ? s.path[s.path.length - 1] : [s.hover.x, s.hover.z]; }
  function makePlan(type) {
    const T = TYPES[type], d = Math.random() < 0.5 ? 1 : -1, heavy = T.big;
    // in: from out of sight above or from a side, to a first spot in the upper half
    const ax = cX(-d * rnd(1.2, 3.4)), az = rnd(-5.8, -3.4);
    const from = Math.random() < 0.5 ? [cX(ax + rnd(-1.5, 1.5)), -14] : [-d * 12.5, rnd(-7, -3)];
    const steps = [{ path: [from, [(from[0] + ax) / 2, (from[1] + az) / 2 - 0.4], [ax, az]] }];
    let x = ax, z = az;
    // (stage 1's first stretch keeps to the gentle moves: no swoops at you or sharp zigzags yet)
    const early = si === 0 && ramp() < 0.4, gentle = m => !early || (m !== 'swoop' && m !== 'zigzag');
    const n = heavy ? 2 : Math.random() < 0.3 + si * 0.25 ? 2 : 1, likes = (MOVESET[type] || ALL_MOVES).filter(gentle);
    let last = '';
    for (let i = 0; i < n; i++) {
      let m = pickOf(likes); if (m === last) m = pickOf(likes);
      last = m;
      const st2 = MOVES[m](x, z, x < 0 ? 1 : -1);   // (moves head toward the open side of the field)
      steps.push(...st2); [x, z] = endOf(st2);
    }
    // out: up and away, off a side, or (quick ships) on down past you
    const outs = [[cX(x + rnd(-2, 2)), -14.5], [(x < 0 ? -1 : 1) * 13, z - rnd(0.5, 3)]];
    if (!heavy && T.speed >= 6) outs.push([cX(x + rnd(-2, 2)), 14]);
    const to = pickOf(outs);
    steps.push({ path: [[(x + to[0]) / 2, (z + to[1]) / 2 + (to[1] < 0 ? 0.6 : 0)], to], last: true });
    return { from, steps, speed: T.speed * (1 + si * 0.06) };
  }
  function startStep(e) {
    const s = e.plan[e.si];
    if (!s) { killEnemy(e, false); return; }   // (the plan's done: it's out of sight)
    if (s.path) {
      let pts = s.path;
      if (Math.hypot(pts[0][0] - e.x, pts[0][1] - e.z) < 0.3) pts = pts.slice(1);
      pts = [[e.x, e.z], ...pts];
      if (pts.length < 2) pts.push([e.x, e.z + 0.01]);
      e.path = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
      e.pathLen = Math.max(0.01, e.path.getLength()); e.pathS = 0; e.step = 'path';
    } else { e.step = 'hover'; e.hT = 0; e.hov = s.hover; }
    e.leaving = !!s.last;
  }
  function runPlan(e, dt) {
    if (e.step === 'path') {
      e.pathS += e.speed * dt;
      const k = Math.min(1, e.pathS / e.pathLen), p = e.path.getPointAt(k);
      e.x = p.x; e.z = p.z;
      if (k >= 1) { e.si++; startStep(e); }
    } else {
      const h = e.hov; e.hT += dt;
      const tx = cX(h.x + e.off + Math.sin(e.hT * h.w + e.ph0) * h.amp), tz = h.z + Math.sin(e.hT * h.w * 0.7 + e.ph0) * 0.25, f = Math.min(1, dt * 3);
      e.x += (tx - e.x) * f; e.z += (tz - e.z) * f;
      if (e.hT > h.dur) { e.si++; startStep(e); }
    }
  }
  // every ship fires at least once on its run, more as the stages go on (Nate: one shot, and then more)
  function shotCount(type) {
    const extra = ramp() * 1.0 + si * 1.1;
    return 1 + Math.floor(Math.random() * (extra + 0.6)) + (TYPES[type].big ? 2 : 0);
  }
  function soon(delay, e, fn) { run.later.push({ at: st + delay, fn: () => { if (!e.dead && canShoot(e.x, e.z)) fn(); } }); }
  function volley(e) {
    const T = TYPES[e.type], x = e.x, z = e.z + 0.2, twice = si >= 2;   // (in The Storm small ships fire doubles)
    switch (T.fire) {
      case 'one': fan(x, z, 1, 0, bsp(4.4), { color: bcol(0) }); if (twice) soon(0.2, e, () => fan(e.x, e.z + 0.2, 1, 0, bsp(4.4), { color: bcol(0) })); break;
      case 'burst': for (let i = 0; i < 3; i++) soon(i * 0.14, e, () => fan(e.x, e.z + 0.2, 1, 0, bsp(5.2), { color: bcol(1), needle: true })); break;
      case 'fan3': fan(x, z, 3, 0.55, bsp(3.4), { color: bcol(2) }); break;
      case 'pair': { const a = aimAt(x, z); for (const s of [-1, 1]) shoot(x + s * 0.2, z, a, bsp(6), { color: bcol(1), needle: true }); break; }
      case 'fan5': fan(x, z, 5, 1.0, bsp(3.2), { color: bcol(0) }); break;
      case 'needle': fan(x, z, 1, 0, bsp(6.4), { color: bcol(1), needle: true }); if (twice) soon(0.16, e, () => fan(e.x, e.z + 0.2, 1, 0, bsp(6.4), { color: bcol(1), needle: true })); break;
      case 'curl': for (const s of [-1, 1]) shoot(x + s * 0.35, z + 0.3, Math.PI / 2 - s * 0.6, bsp(4.2), { color: bcol(2), needle: true, turn: s * 0.5 }); break;
      case 'ring': ring(x, z, 6 + si * 2, bsp(2.8), Math.random() * 6, { color: bcol(2) }); break;
      case 'launch': launchDarts(e); fan(x, z, 1, 0, bsp(4.4), { color: bcol(0) }); break;
      case 'heavy': e.vol = (e.vol || 0) + 1; if (e.vol % 2) fan(x, z + 0.5, 5, 0.8, bsp(3.6), { color: bcol(1) }); else ring(x, z, 10, bsp(2.6), Math.random() * 6, { color: bcol(2) }); break;
    }
  }
  function launchDarts(c) {   // (the carrier lets out two darts that swoop and leave)
    for (const s of [-1, 1]) {
      const x = cX(c.x + s * 0.6), z = c.z + 0.2, sw = MOVES.swoop(x, z, s), [ex, ez] = endOf(sw);
      const steps = [...sw, { path: [[ex + s * 3, ez - 4], [ex + s * 5, -14.5]], last: true }];
      const e = spawnEnemy('dart', x, z, { mode: 'plan', plan: steps, si: 0, speed: TYPES.dart.speed, off: 0, ph0: 0, shots: 1, shotT: 0.9 });
      startStep(e);
    }
  }

  // ---------- The stage's timeline ----------
  function newGroup(n, drop) { const g = { left: n, total: n, drop, missed: false }; run.groups.push(g); return g; }
  function startEvent(ev) {
    if (ev.banner) { banner(ev.banner[0], ev.banner[1]); return; }
    if (ev.squad) {    // a group comes in from out of sight, does its random moves in a line, fires and leaves
      const q = ev.squad, T = TYPES[q.type], group = newGroup(q.n, ev.drop), plan = makePlan(q.type), gap = 1.9 / T.speed;
      for (let k = 0; k < q.n; k++) run.later.push({ at: st + k * gap, fn: () => {
        const e = spawnEnemy(q.type, plan.from[0], plan.from[1], { group, mode: 'plan', plan: plan.steps, si: 0, speed: plan.speed,
          off: (k - (q.n - 1) / 2) * 0.8, ph0: k * 0.7, shots: shotCount(q.type), shotT: rnd(0.4, 1.6) });
        startStep(e);
      } });
      return;
    }
    if (ev.orb) {
      const group = newGroup(1, ev.drop);
      spawnEnemy('orb', ev.orb.x, -14, { group, mode: 'orbIn', home: { x: ev.orb.x, z: -3.4 }, holdEnd: st + 2.5 + ev.orb.hold, ringT: 1.4, rot: Math.random() * 6, rings: 0 });
      return;
    }
    if (ev.formation) {
      const fm = ev.formation, total = fm.groups.reduce((a, g) => a + g.n, 0), group = newGroup(total, ev.drop);
      group.formEnd = st + fm.hold + 5;
      fm.groups.forEach((g, gi) => {
        const t0 = Math.floor(gi / 2) * 2.2, pts = pathPoints(g.path).slice(0, -2);   // (stop short of the path's exit: break off to the formation)
        for (let k = 0; k < g.n; k++) run.later.push({ at: st + 0.4 + t0 + k * 0.16, fn: () => {
          const e = spawnEnemy(g.type, pts[0][0], pts[0][1], { group, slot: F.next++ % 40, fireAt: -1 });
          followPath(e, pts, 7.4, 'toSlot');
        } });
      });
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
    // a stage ends when its timeline is done and the field has emptied (or its boss has fallen)
    const timelineDone = run.ei >= run.ev.length && !run.later.length;
    if (!timelineDone || run.between) return;
    const bossAlive = run.boss && !run.boss.dead;
    if (bossAlive) return;
    if (st >= stage.len || (run.boss && run.boss.dead)) {
      const left = enemies.filter(e => !e.dead).length;
      run.endT += left ? 0 : 1;
      if (left === 0 || st > stage.len + 10) stageDone();
    }
  }
  function stageDone() {
    const bonus = 500 * (si + 1) + (P.stageDeaths === 0 ? 1000 : 0);
    addScore(bonus);
    banner(`STAGE ${si + 1} CLEAR`, `BONUS ${bonus.toLocaleString()}${P.stageDeaths === 0 ? '  ·  NO SHIPS LOST' : ''}`, 4);
    snd.clear();
    run.between = st + 5;
  }

  // ---------- Enemy behavior ----------
  function updateEnemies(dt) {
    F.t += dt;
    const inSlot = enemies.filter(e => e.mode === 'slot' && !e.dead);
    // a formation (Galaga moment) fires down at you now and then, and sends divers
    if (inSlot.length) {
      run.fireT -= dt;
      if (run.fireT <= 0) { run.fireT = (2.4 - heat()) * (0.7 + Math.random() * 0.6); const e = inSlot[(Math.random() * inSlot.length) | 0]; if (canShoot(e.x, e.z)) fan(e.x, e.z + 0.3, 1, 0, bsp(4.4), { color: bcol(0) }); }
      run.diveT -= dt;
      if (run.diveT <= 0) {
        run.diveT = (2.8 - heat() * 0.8) * (0.8 + Math.random() * 0.4);
        const divers = inSlot.filter(e => TYPES[e.type].dive), from = divers.length && Math.random() < 0.6 ? divers : inSlot, e = from[(Math.random() * from.length) | 0];
        const side = e.x < 0 ? -1 : 1, tx = THREE.MathUtils.clamp(P.x, -4, 4);
        followPath(e, [[e.x, e.z], [e.x + side * 1.3, e.z - 0.6], [e.x + side * 2.0, e.z + 1.0], [(e.x + tx) / 2, 1.6], [tx + side * 0.8, 5.2], [tx - side * 1.8, 9.6], [tx - side * 2.6, 13.5]], Math.max(7.6, TYPES[e.type].speed + 1), 'reenter');
        e.mode = 'dive'; e.fireAt = 0.25 + Math.random() * 0.2;
      }
    }
    for (const e of enemies) {
      if (e.dead) continue;
      e.t += dt;
      if (e.flash > 0) e.flash -= dt;
      e.kb *= Math.pow(0.002, dt);
      const ox = e.x, oz = e.z;
      if (e.mode === 'path' || e.mode === 'dive') {
        e.pathS += e.pathSpeed * dt;
        const k = Math.min(1, e.pathS / e.pathLen), p = e.path.getPointAt(k);
        e.x = p.x; e.z = p.z;
        if (e.fireAt > 0 && k >= e.fireAt) { e.fireAt = -1; if (canShoot(e.x, e.z)) volley(e); }
        if (k >= 1) {
          if (e.pathThen === 'exit') killEnemy(e, false);
          else if (e.pathThen === 'reenter') {
            if (e.group && e.group.formEnd && st > e.group.formEnd) killEnemy(e, false);
            else { e.x = slotPos(e.slot).x; e.z = -13; e.mode = 'toSlot'; }
          } else e.mode = 'toSlot';
        }
      } else if (e.mode === 'toSlot') {
        const s = slotPos(e.slot), dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz), stp = 8 * dt;
        if (d <= stp) { e.x = s.x; e.z = s.z; e.mode = 'slot'; } else { e.x += dx / d * stp; e.z += dz / d * stp; }
      } else if (e.mode === 'slot') {
        const s = slotPos(e.slot); e.x = s.x; e.z = s.z;
        if (e.group && e.group.formEnd && st > e.group.formEnd) { e.mode = 'leave'; }
      } else if (e.mode === 'plan') {
        runPlan(e, dt);
        if (!e.dead && e.shots > 0 && e.z > -7.4 && Math.abs(e.x) < 5) {   // (counts down only while on screen)
          e.shotT -= dt;
          if (e.shotT <= 0) {
            if (canShoot(e.x, e.z)) { volley(e); e.shots--; e.shotT = rnd(0.9, 1.7) * (TYPES[e.type].big ? 1.4 : 1); }
            else e.shotT = 0.2;
          }
        }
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
      if (!e.boss) {   // (face the way it flies; in its place, face you)
        const sp = Math.hypot(e.vx, e.vz), want = sp > 0.6 && e.mode !== 'slot' ? Math.atan2(e.vx, e.vz) : 0;
        let d = want - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, dt * 10);
        g.rotation.z = THREE.MathUtils.clamp(-e.vx * 0.05, -0.5, 0.5);   // (banking into turns)
      }
      g.scale.setScalar(FOE_S * (e.flash > 0 ? 1.14 : 1));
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
      const L = LASER[wl()], w = L.w * (keys.has('shift') ? 0.8 : 1), z0 = P.z + NOSE.z;
      beam.position.set(P.x, 0.55, z0); beam.scale.set(w * 1.6, 1, z0 + 12);
      beam.material.uniforms.uTime.value = gt; beam.material.uniforms.uLen.value = z0 + 12;
      for (const e of enemies) if (!e.dead && e.z < P.z && Math.abs(e.x - P.x) < w + e.r * 0.7) {
        hurt(e, L.dps * dt);
        if (Math.random() < dt * 24) fx.spawn({ x: e.x + (Math.random() - 0.5) * 0.3, z: e.z + e.r * 0.5, vx: (Math.random() - 0.5) * 5, vz: 2 + Math.random() * 3, w: 0.18, h: 0.18, shape: SHAPE.spark, color: C.emerald, life: 0.3, fade: true });
      }
      for (const b of eb.list) if (b.shootable && b.z < P.z && Math.abs(b.x - P.x) < w + 0.15) popShootable(b);
      snd.laser();
    } else if (firing() && P.alive && P.fireT <= 0) {
      P.fireT = 1 / 12;
      const out = [];   // each shot: [from x, from z, angle (0 straight ahead), damage]
      if (P.weapon === 'base') out.push([NOSE.x, NOSE.z, 0, 1.4]);
      else if (P.weapon === 'double') {
        const n = DOUBLE[wl()], dmg = [0, 1.2, 1.1, 1.0][wl()];
        for (const m of MUZ) out.push([m.x, m.z, 0, dmg]);                                            // (2: both barrels)
        if (n === 3) out.push([NOSE.x, NOSE.z, 0, dmg]);                                               // (3: and the nose)
        if (n === 4) for (const m of MUZ) out.push([m.x + Math.sign(m.x) * 0.16, m.z + 0.08, 0, dmg]);  // (4: two more, outside them)
      } else if (P.weapon === 'spread') {
        const n = SPREAD[wl()], arc = 0.16 + wl() * 0.14, dmg = [0, 0.9, 0.85, 0.72][wl()];
        for (let i = 0; i < n; i++) { const f = n > 1 ? i / (n - 1) - 0.5 : 0, m = f < 0 ? MUZ[0] : MUZ[1]; out.push([m.x, m.z, f * arc * 2, dmg]); }
      }
      for (const [ox, oz, a, dmg] of out) {
        const sp = 27;
        pb.spawn({ x: P.x + ox, z: P.z + oz, vx: Math.sin(a) * sp + P.vx * 0.15, vz: -Math.cos(a) * sp, w: 0.16, h: 0.66, r: 0.17, shape: SHAPE.needle, color: C.emerald, dmg, life: 2 });
      }
      for (const m of (P.weapon === 'base' ? [NOSE] : MUZ)) fx.spawn({ x: P.x + m.x, z: P.z + m.z - 0.08, w: 0.42, h: 0.42, shape: SHAPE.spark, color: C.emerald, life: 0.05, fade: true });
      snd.shot();
    }
    updateOptions(dt);
    if (P.lv.missiles && P.alive && firing()) {   // missiles: 1, 2 or 4 each launch, homing on the nearest enemies
      P.rocketT -= dt;
      if (P.rocketT <= 0) {
        P.rocketT = 0.8; snd.rocket();
        const n = MISSILES[P.lv.missiles];
        for (let i = 0; i < n; i++) {
          const m = MUZ[i % 2], side = Math.sign(m.x), spreadOut = i < 2 ? 1 : 1.8;
          pb.spawn({ x: P.x + m.x, z: P.z + m.z, vx: side * 4 * spreadOut, vz: -3 + (i >= 2 ? 1 : 0), w: 0.2, h: 0.5, r: 0.22, shape: SHAPE.needle, color: C.red, dmg: 4, life: 3, rocket: true, pick: i });
        }
      }
    }
  }
  function popShootable(b) {
    b.dead = true; addScore(5); snd.hit();
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; fx.spawn({ x: b.x, z: b.z, vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, w: 0.16, h: 0.16, shape: SHAPE.spark, color: C.gold, life: 0.3, fade: true }); }
    fx.spawn({ x: b.x, z: b.z, w: 0.3, h: 0.3, grow: 3, shape: SHAPE.ring, color: C.gold, life: 0.25, fade: true });
  }
  function hitMe() {
    if (P.invuln > 0 || !P.alive) return;
    if (P.shieldHits > 0) {   // the shield takes it (and refills over time, up to its level)
      P.shieldHits--; P.shieldT = 0; P.invuln = 1.2; applyPowers(); hud(); snd.shieldBreak(); hitStop = 0.08;
      burst(P.x, P.z, 1.3, C.emerald); popBullets(b => Math.hypot(b.x - P.x, b.z - P.z) < 2.2);
      return;
    }
    P.alive = false; P.deaths++; P.stageDeaths++; P.lives--; P.respawn = 1.6;
    ship.group.visible = false; beam.visible = false;
    burst(P.x, P.z, 2.6, C.emerald); snd.die(); shake = 0.6; hitStop = 0.2;
    popBullets(b => Math.hypot(b.x - P.x, b.z - P.z) < 3.5);
    // (Nate, Dec 12: losing a ship starts you over: level 1, a single nose shot, Shield I)
    const f = fresh();
    Object.assign(P, { lv: f.lv, level: 1, xp: 0, pending: 0, speed: 0, weapon: 'base', shieldHits: 0, vx: 0, vz: 0 });
    applyPowers(); hud();
  }
  function updateMe(dt) {
    if (!P.alive) {
      P.respawn -= dt;
      if (P.respawn <= 0) {
        if (P.lives <= 0) { setMode('over'); return; }
        P.alive = true; P.invuln = 2.6; P.x = 0; P.z = 6.2; P.shieldHits = P.lv.shield; applyPowers(); hud(); ship.group.visible = true;   // (every new ship starts with a shield)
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
      const len = Math.hypot(mx, mz) || 1, sp = SPEEDS[P.speed] * (slow ? SLOW : 1);
      const tvx = mx / len * sp, tvz = mz / len * sp, k = Math.min(1, dt * (slow ? ACCEL * 1.6 : ACCEL));
      P.vx += (tvx - P.vx) * k; P.vz += (tvz - P.vz) * k;
      P.x += P.vx * dt; P.z += P.vz * dt;
    }
    P.x = THREE.MathUtils.clamp(P.x, MIN_X, MAX_X); P.z = THREE.MathUtils.clamp(P.z, MIN_Z, MAX_Z);
    const rvx = (P.x - ox) / dt, rvz = (P.z - oz) / dt;
    if (touch) { P.vx = rvx; P.vz = rvz; }
    if (P.invuln > 0) P.invuln -= dt;
    if (P.shieldHits < P.lv.shield && (P.shieldT += dt) >= SHIELD_REFILL) { P.shieldT = 0; P.shieldHits++; applyPowers(); hud(); snd.power(); }
    const g = ship.group;
    g.position.set(P.x, 0.3, P.z);
    g.rotation.z += (THREE.MathUtils.clamp(-rvx * 0.07, -0.55, 0.55) - g.rotation.z) * Math.min(1, dt * 12);   // (banks into its moves)
    g.rotation.x += (THREE.MathUtils.clamp(rvz * 0.025, -0.2, 0.2) - g.rotation.x) * Math.min(1, dt * 8);
    g.visible = P.invuln <= 0 || Math.floor(P.invuln * 14) % 2 === 0;
    ship.setThrust(0.55 - rvz * 0.09 + Math.abs(rvx) * 0.02);   // (the exhaust flares as you push up the screen)
    ship.setCore(slow || !!touch);
    fireShots(dt);
    // bullets and bodies against your core
    for (const b of eb.list) if (!b.dead && Math.abs(b.x - P.x) < 0.6 && Math.abs(b.z - P.z) < 0.6 && Math.hypot(b.x - P.x, b.z - P.z) < b.r + CORE_R) { b.dead = true; hitMe(); break; }
    if (P.alive) for (const e of enemies) if (!e.dead && !e.shielded && Math.hypot(e.x - P.x, e.z - P.z) < e.r * 0.6 + CORE_R) { hitMe(); if (!e.boss) hurt(e, 999); break; }
  }
  function updateShots(dt) {
    pb.update(dt, b => {
      if (b.rocket) {   // steer toward the nearest enemy, leave a trail
        const near = enemies.filter(e => !e.dead && !e.shielded && e.z < b.z + 1).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
        const best = near.length ? near[(b.pick || 0) % Math.min(near.length, 4)] : null;   // (each missile of a launch takes a different one of the nearest)
        const sp = Math.min(11, Math.hypot(b.vx, b.vz) + 14 * dt);
        let a = Math.atan2(b.vz, b.vx);
        const want = best ? Math.atan2(best.z - b.z, best.x - b.x) : -Math.PI / 2, d = Math.atan2(Math.sin(want - a), Math.cos(want - a));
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
  function updateItems(dt) {
    for (const it of items) {
      it.t += dt;
      if (P.alive && Math.hypot(it.x - P.x, it.z - P.z) < 2.2) { it.x += (P.x - it.x) * dt * 3; it.z += (P.z - it.z) * dt * 3; }   // (a gentle pull when you're close)
      else { it.z += 1.4 * dt; it.x += Math.sin(it.t * 2) * 0.6 * dt; }
      it.sprite.position.set(it.x, 0.75, it.z);
      it.sprite.scale.setScalar(0.72 + 0.08 * Math.sin(it.t * 6));
      if (Math.random() < dt * 10) fx.spawn({ x: it.x + (Math.random() - 0.5) * 0.5, z: it.z + (Math.random() - 0.5) * 0.5, w: 0.12, h: 0.12, shape: SHAPE.spark, color: C.gold, life: 0.4, fade: true });
      if (it.z > 8.5) it.taken = true;
    }
    for (const it of items) if (it.taken) scene.remove(it.sprite);
    items = items.filter(it => !it.taken);
  }

  // ---------- The frame ----------
  let rt = 0, camX = 0;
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
      } else runTimeline();
      updateEnemies(dt);
      updateMe(dt);
      updateShots(dt);
      updateItems(dt);
      if (P.pending > 0 && P.alive && !run.between && mode === 'play') openLevel();
      eb.update(dt);
      fx.update(dt);
      if (run.boss && !run.boss.dead) $('.bossbar .fill').style.width = Math.max(0, run.boss.hp / run.boss.maxHp * 100) + '%';
      if (stage.look.storm && Math.random() < dt * 0.12) { shake = Math.max(shake, 0.05); space.flash(); }   // (lightning in the storm)
    } else {
      ship.group.position.set(P.x, 0.3, P.z); beam.visible = false;
      if (mode === 'title') { ship.group.rotation.z = Math.sin(rt * 1.2) * 0.12; ship.setCore(false); }
      fx.update(mode === 'pause' ? 0 : dt); eb.update(0); pb.update(0);
      if (mode === 'level') { lvLock -= dt; if (lvNeedRelease && !firing()) lvNeedRelease = false; }
    }
    const cruise = mode === 'play' ? 1 + ramp() * 0.6 + Math.max(0, -P.vz) * 0.05 : 0.45;   // (faster as the stage builds, and when you push ahead)
    space.update(mode === 'pause' || mode === 'level' ? 0 : dt, rt, cruise, mode === 'play' || mode === 'pause' || mode === 'level' ? ramp() : 0);
    if (mode === 'play') $('.journey .fill').style.width = (ramp() * 100).toFixed(2) + '%';
    ship.tick(dt, rt);
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('.banner').style.opacity = 0; }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('.toast').style.opacity = 0; }
    shake *= Math.pow(0.02, dt);
    camX += (P.x * FOLLOW - camX) * Math.min(1, dt * 3);   // (drifts with you side to side)
    camera.position.copy(camBase).add(new THREE.Vector3(camX + (Math.random() - 0.5) * shake, 0, (Math.random() - 0.5) * shake));
    camera.lookAt(camTarget.x + camX + shake * 0.2 * (Math.random() - 0.5), 0, camTarget.z);
    composer.render();
  }

  // ---------- Leaving ----------
  let stopped = false;
  function stop() {
    if (stopped) return; stopped = true;
    removeEventListener('keydown', onKeyDown, true); removeEventListener('keyup', onKeyUp, true); removeEventListener('blur', onBlur); removeEventListener('resize', onResize);
    ui.remove();
    clearField();
    space.dispose(); kit.dispose();
    for (const g of [eb, pb, fx]) { g.mesh.geometry.dispose(); g.mesh.material.dispose(); }
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const t of Object.values(iconTex)) t.dispose();
    composer.dispose();
    renderer.toneMappingExposure = prevExposure;
  }

  showPanel('title'); hud();
  return { frame, stop };
}
// >>>>> END OF FILE: Haven/games/shooter/shooter.js <<<<<
