// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/game.js <<<<<
// The pool game, played on the billiard room's table (pool/billiard.js starts it when you click the table).
// The physics is pool/physics.js; this file is everything you see and touch:
//   Starting   click the table: pick Practice (on your own, re-rack any time) or Two players (taking turns on this
//              screen). ✕ Leave Game: you leave the game (the table stays as it is), back to the menu. 🚪 Leave Table
//              (or Esc): you stand up beside it; your game stays for when you come back.
//   Camera     free cam: you stand on a path just outside the rails; A D walk you round the table, right-drag looks round
//              from where you stand, scroll zooms (◀ ▶ walk on phones). ⬆ (2) overhead
//              and back again to where you were.
//   Aiming     each turn (the first too) starts in aiming: a close camera behind the cue ball and no cursor; moving
//              the mouse turns the cue a little at a time (the screen's width is 60°, Shift a quarter of that); click to
//              set it and you're back in free cam. Right-drag turns the cue and the camera together (big turns).
//              🎯 (1) aims again. ← → fine aim (Shift finer). ⬆ (2) overhead.
//   Ball in hand   drag the cue ball where you want it (behind the line on the break), or just shoot from where it is.
//   Spin       the cue ball picture (bottom right): click where the tip should meet the ball, or I J K L; the dot
//              shows it. High is follow, low is draw, left and right are side.
//   Jump       W and S raise and lower the cue's butt (the ▲ ▼ by the spin picture). Raised and struck down,
//              the cue ball jumps; raised with side, it curves (massé).
//   Power      press on the power bar (right): the mouse locks to it; pull down for more, push up for less, let go
//              and it stays there (↑ ↓ keys too). SHOOT (above the bar) takes the shot.
//   Views      (the 🎯 and ⬆ toggles above; free cam otherwise)
//   Stream     the aim, worked out by the real physics: glowing dots flowing along the cue ball's path into a tiny
//              glowing pool on the ball it will hit, the spot (no line for where that ball goes: you judge it, with the
//              ball cam). It bends with spin and lifts with jumps.
//   Ball cam   top left, while it's your turn: a close look at the ball your line hits, a glowing dot where it's hit.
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
import { Pool, R } from './physics.js';
import { planShot } from './ai.js';
import { ball, cue, CUE_LEN } from './poolset.js';
import { sfx } from '../../shared/sounds.js';

const SOLIDS = [1, 2, 3, 4, 5, 6, 7], STRIPES = [9, 10, 11, 12, 13, 14, 15];
const COLORS = ['#ffffff', '#f2b705', '#1d3fae', '#cc1f1f', '#4e2380', '#ee6a10', '#13703a', '#6e1620', '#111111'];
const BALLCAM = 180;   // the ball cam's size (px), top left
const MAX_CUE = 8.5;   // the hardest stroke's cue speed (m/s): a hard break

export function makeGame({ scene, camera, canvas, renderer, T, myName, onExit, net, baseFov = 60 }) {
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

  // ---------- The aim streams and the aim dot ----------
  // ---------- The aim streams: small glowing dots flowing along each path (the cue ball's, then the ball it hits) ----------
  const STREAM_DENSITY = 38, STREAM_SIZE = 0.0075, STREAM_MAX = 160;   // (particles a meter of path, their size (m), most at once)
  const CUE_GLOW = '#ffc45c';   // (warm gold)
  const glowOf = n => n === 8 ? '#d8dcf0' : COLORS[n > 8 ? n - 8 : n];   // (the ball's own color; the 8 can't glow black: pale silver)
  const streamMat = () => new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, size: { value: STREAM_SIZE }, scale: { value: 500 } },
    vertexShader: `attribute float alpha; attribute float psize; varying float vA; uniform float size, scale;
      void main() { vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, size * psize * scale / -mv.z); }`,
    fragmentShader: `uniform vec3 color; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
        float glow = pow(1.0 - d, 1.6), core = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4((color * 1.6 + vec3(1.0, 0.9, 0.7) * core * 0.6) * glow * vA, 1.0); }`,   // (a gold-white core)
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  function makeStream() {
    const geo = new THREE.BufferGeometry();
    const posA = new THREE.BufferAttribute(new Float32Array(STREAM_MAX * 3), 3), alphaA = new THREE.BufferAttribute(new Float32Array(STREAM_MAX), 1);
    posA.setUsage(THREE.DynamicDrawUsage); alphaA.setUsage(THREE.DynamicDrawUsage);
    const sizeA = new THREE.BufferAttribute(new Float32Array(STREAM_MAX).fill(1), 1);
    geo.setAttribute('position', posA); geo.setAttribute('alpha', alphaA); geo.setAttribute('psize', sizeA);
    for (let i = 0; i < STREAM_MAX; i++) sizeA.setX(i, 0.45 + 0.75 * ((i * 0.618034) % 1));   // (big and small motes)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 10);
    const pts = new THREE.Points(geo, streamMat());
    pts.layers.set(1); pts.renderOrder = 5; pts.visible = false; pts.frustumCulled = false;
    group.add(pts);
    let path = null, cum = null, total = 0, endFade = 0.1;
    return {
      set(list, color, fade = 0.1) {
        endFade = fade;
        if (list.length < 2) { pts.visible = false; path = null; return; }
        path = list.map(p => new THREE.Vector3(p[0], Y0 + p[1], p[2]));
        cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
        total = cum[cum.length - 1];
        const c = new THREE.Color(color); c.lerp(new THREE.Color(1, 0.95, 0.85), 0.1);
        pts.material.uniforms.color.value.copy(c);
        pts.visible = total > 0.005;
      },
      hide() { pts.visible = false; path = null; },
      tick(t) {   // (a loose stream of motes drifting along the path, each at its own pace, weaving a little, twinkling)
        if (!pts.visible || !path) return;
        pts.material.uniforms.scale.value = window.innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
        const n = Math.min(STREAM_MAX, Math.max(10, Math.round(total * STREAM_DENSITY)));
        let k = 0;
        for (let i = 0; i < n; i++) {
          const h1 = (i * 0.618034) % 1, h2 = (i * 0.414214 + 0.3) % 1;
          const speed = 0.22 + 0.22 * h2;
          const sAt = (t * speed + h1 * total) % total;
          let seg = 1;
          while (seg < path.length - 1 && cum[seg] < sAt) seg++;
          const a = path[seg - 1], b = path[seg], L = cum[seg] - cum[seg - 1], f = L > 0 ? (sAt - cum[seg - 1]) / L : 0;
          const dx = L > 0 ? (b.x - a.x) / L : 0, dz = L > 0 ? (b.z - a.z) / L : 0;
          const side = Math.sin(t * 2.1 + i * 1.7) * 0.0028 * Math.min(1, sAt / 0.08), up = Math.sin(t * 2.9 + i * 2.3) * 0.002;   // (weaving, calmer near the ball)
          posA.setXYZ(k, a.x + (b.x - a.x) * f - dz * side, a.y + (b.y - a.y) * f + up, a.z + (b.z - a.z) * f + dx * side);
          const twinkle = 0.72 + 0.28 * Math.sin(t * 2.6 + i * 4.1);   // (a slow gold shimmer)
          alphaA.setX(k, Math.min(1, sAt / 0.05) * Math.min(1, (total - sAt) / endFade) * twinkle * 0.8);
          k++;
        }
        geo.setDrawRange(0, k);
        posA.needsUpdate = true; alphaA.needsUpdate = true;
      }
    };
  }
  const streams = { cue: makeStream(), obj: makeStream() };
  // the ball cam (top left): a close look at the ball your line hits, a glowing dot where the cue ball meets it.
  // The streams are on layer 1 (the main view only); the dot is on layers 1 and 2 (the main view and the ball cam).
  camera.layers.enable(1);
  const ballCam = new THREE.PerspectiveCamera(28, 1, 0.004, 6);
  ballCam.layers.set(0); ballCam.layers.enable(2);
  // the aim dot: where the cue stream ends, its glowing dots flow into a tiny round glowing target on the ball you'll hit
  const POOL_N = 18;
  const dot = new THREE.Points(new THREE.BufferGeometry(), streamMat());
  {
    const posA = new THREE.BufferAttribute(new Float32Array(POOL_N * 3), 3), alphaA = new THREE.BufferAttribute(new Float32Array(POOL_N), 1);
    posA.setUsage(THREE.DynamicDrawUsage);
    dot.geometry.setAttribute('position', posA); dot.geometry.setAttribute('alpha', alphaA);
    dot.geometry.setAttribute('psize', new THREE.BufferAttribute(new Float32Array(POOL_N).fill(1), 1));
    alphaA.setUsage(THREE.DynamicDrawUsage);
    dot.material.uniforms.color.value.set(CUE_GLOW);
    dot.material.uniforms.size.value = STREAM_SIZE * 0.7;
    dot.layers.set(1);   // (the main view only: the ball cam gets its gold target, camDot)
    dot.frustumCulled = false; dot.renderOrder = 6;
  }
  dot.visible = false;
  group.add(dot);
  // the ball cam's target: a soft glowing gold pool on the spot, pulsing (the pool the main view's particles make, without the particles)
  const camDot = new THREE.Group();
  const glowTex = (stops) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(([at, col]) => gr.addColorStop(at, col));
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const glowMat = map => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const camGlow = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.6, R * 0.6), glowMat(glowTex([
    [0, 'rgba(255,205,105,0.6)'], [0.35, 'rgba(255,185,75,0.28)'], [0.7, 'rgba(255,165,55,0.08)'], [1, 'rgba(255,150,50,0)']])));
  const camCore = new THREE.Mesh(new THREE.PlaneGeometry(R * 0.2, R * 0.2), glowMat(glowTex([
    [0, 'rgba(255,248,220,1)'], [0.3, 'rgba(255,222,140,0.8)'], [0.65, 'rgba(255,190,80,0.25)'], [1, 'rgba(255,170,60,0)']])));
  camCore.position.z = 0.0001;
  camDot.add(camGlow, camCore);
  camDot.traverse(o => o.layers.set(2));   // (the ball cam only)
  camDot.visible = false;
  group.add(camDot);
  const poolAt = { c: new THREE.Vector3(), n: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(), v: new THREE.Vector3() };
  function tickPool(t) {
    if (!dot.visible) return;
    dot.material.uniforms.scale.value = window.innerHeight / (2 * Math.tan(camera.fov * Math.PI / 360));
    const posA = dot.geometry.attributes.position, { c, n, u, v } = poolAt;
    const alphaA = dot.geometry.attributes.alpha;
    for (let i = 0; i < POOL_N; i++) {   // (each dot drifts in from the rim and sinks into the middle, over and over: a tiny round glowing target)
      const p = (t * 0.7 + i / POOL_N) % 1, r = R * 0.075 * (1 - p);
      const a = i * 2.39996 + p * 2.2, ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      const lift = Math.sqrt(Math.max(0, R * R - r * r)) - R + R * 0.03;   // (hugging the ball's curve)
      posA.setXYZ(i, c.x + u.x * ca + v.x * sa + n.x * lift, c.y + u.y * ca + v.y * sa + n.y * lift, c.z + u.z * ca + v.z * sa + n.z * lift);
      alphaA.setX(i, Math.min(1, p * 3) * 0.8);
    }
    alphaA.needsUpdate = true;
    posA.needsUpdate = true;
  }
  let hitView = null;   // { g: where the cue ball's center is at the hit, o: the object ball's center } when your line meets a ball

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
    #poolBar { position: fixed; left: 14px; bottom: 66px; z-index: 16; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }   /* (stacked above the chat button) */
    #poolBar button, #poolSpinWrap button, #poolMenu button { margin: 0; border: none; cursor: pointer; font: inherit; }
    #poolBar button { display: flex; align-items: center; height: 44px; max-width: 44px; padding: 0; border-radius: 22px; overflow: hidden;
      white-space: nowrap; font-size: 19px; background: rgba(20,16,12,0.82); color: #f3e6cf; box-shadow: inset 0 0 0 1px rgba(201,162,39,0.6);
      transition: max-width 0.22s ease; }
    #poolBar button .ic { flex: 0 0 44px; text-align: center; }
    #poolBar button .lab { padding-right: 16px; font: 600 15px Georgia, serif; letter-spacing: 0.03em; }
    #poolBar button:hover { max-width: 200px; }   /* (pointing at one slides out what it does) */
    #poolBar button.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #poolInfo { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); z-index: 16; padding: 6px 14px; border-radius: 14px;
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
    #poolBallCam { position: fixed; left: 12px; top: 12px; width: ${BALLCAM}px; height: ${BALLCAM}px; z-index: 16; display: none; pointer-events: none;
      border-radius: 10px; box-shadow: 0 0 0 3px rgba(233,201,143,0.85), 0 4px 16px rgba(0,0,0,0.6); border: 4px solid transparent; }
    #poolPop { position: fixed; left: 50%; top: 38%; transform: translate(-50%, -50%) scale(0.6); z-index: 30; pointer-events: none; opacity: 0;
      font: 800 64px Georgia, serif; letter-spacing: 0.04em; color: #fff3d0; white-space: nowrap; text-align: center;
      text-shadow: 0 0 10px #ffb347, 0 0 26px #ff6a1a, 0 0 52px #ff2a00; transition: opacity 0.25s, transform 0.35s cubic-bezier(.2,1.6,.4,1); }
    #poolPop.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    #poolPop small { display: block; font-size: 22px; font-weight: 600; margin-top: 6px; text-shadow: 0 0 8px #ff8a3a; }
    #poolMenu { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 31; display: none; padding: 18px 22px; border-radius: 18px;
      background: rgba(20,16,12,0.92); color: #f3e6cf; text-align: center; box-shadow: 0 6px 24px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7); }
    #poolMenu.up { display: block; }
    #poolWalk { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); z-index: 16; display: none; gap: 60px; }
    @media (pointer: coarse) { body.pooling.poolFree #poolWalk { display: flex; } }
    #poolWalk button { width: 56px; height: 56px; border-radius: 50%; border: none; font-size: 22px; background: rgba(20,16,12,0.82); color: #f3e6cf;
      box-shadow: inset 0 0 0 1px rgba(201,162,39,0.6); touch-action: none; }
    #poolAsk { position: fixed; left: 50%; top: 30%; transform: translate(-50%, -50%); z-index: 32; display: none; padding: 16px 20px; border-radius: 18px;
      background: rgba(20,16,12,0.94); color: #f3e6cf; text-align: center; font: 600 16px Georgia, serif;
      box-shadow: 0 6px 24px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7); }
    #poolAsk.up { display: block; }
    #poolAsk button { margin: 12px 6px 0; padding: 8px 18px; border: none; border-radius: 12px; cursor: pointer; font: inherit;
      background: rgba(233,201,143,0.92); color: #2a1c10; }
    #poolAsk button.quiet { background: rgba(233,201,143,0.2); color: #f3e6cf; }
    #poolMenu h3 { margin: 0 0 12px; color: #ffd36a; font: 700 22px Georgia, serif; text-shadow: 0 0 10px rgba(255,140,40,0.6); }
    #poolMenu button { display: block; width: 220px; margin: 8px auto 0; padding: 10px; border-radius: 12px; font-size: 15px;
      background: rgba(233,201,143,0.92); color: #2a1c10; }
    #poolMenu button.quiet { background: rgba(233,201,143,0.2); color: #f3e6cf; }
    #poolMenu .note { display: block; margin-top: 4px; font-size: 12px; opacity: 0.7; }

    /* ---------- the polished look: smoked glass, gold trim, gold glow ---------- */
    #poolBar button, #poolInfo, #poolPower, #poolSpinWrap, #poolWalk button {
      background: linear-gradient(180deg, rgba(30,22,15,0.86), rgba(14,10,8,0.8)); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
      box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(233,201,143,0.45), inset 0 1px 0 rgba(255,236,190,0.15); }
    #poolBar button { transition: max-width 0.22s ease, box-shadow 0.2s, transform 0.12s; }
    #poolBar button:hover { box-shadow: 0 6px 18px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,226,163,0.9), 0 0 14px rgba(255,205,120,0.45); }
    #poolBar button:active { transform: scale(0.96); }
    #poolBar button .lab { font: 600 15px Georgia, serif; letter-spacing: 0.06em; font-variant: small-caps; color: #ffe2a3; }
    #poolBar button.on { background: linear-gradient(180deg, #f8e2ae, #e6c07a 48%, #c99a4c); color: #2a1c10; }
    #poolBar button.on .lab { color: #2a1c10; }
    #poolInfo { padding: 7px 18px; border-radius: 16px; font-size: 14px; letter-spacing: 0.02em; }
    #poolInfo b.turn { color: #ffe2a3; text-shadow: 0 0 8px rgba(255,190,90,0.65); }
    #poolPower .fill { background: linear-gradient(#fff0c4, #ffcf6a 35%, #ff9a3a 75%, #ff5a2a); opacity: 0.95; box-shadow: 0 0 14px rgba(255,170,60,0.6); }
    #poolPower::after { content: ''; position: absolute; inset: 0; pointer-events: none; border-radius: inherit;
      background: repeating-linear-gradient(180deg, transparent 0 25%, rgba(255,226,163,0.18) 25% calc(25% + 1px)); }
    #poolPower .lab { color: #ffe2a3; font-weight: 600; text-shadow: 0 1px 2px #000; }
    #poolShoot { background: radial-gradient(circle at 38% 32%, #fff3cc, #ffcf6a 45%, #e8902a 80%, #b9601a);
      box-shadow: 0 0 18px rgba(255,170,60,0.7), 0 4px 12px rgba(0,0,0,0.5), inset 0 0 0 2px rgba(255,236,190,0.6), inset 0 -3px 6px rgba(120,50,10,0.45);
      text-shadow: 0 1px 0 rgba(255,240,200,0.6); transition: transform 0.1s, box-shadow 0.2s; }
    #poolShoot:hover { box-shadow: 0 0 26px rgba(255,190,80,0.9), 0 4px 12px rgba(0,0,0,0.5), inset 0 0 0 2px rgba(255,236,190,0.8), inset 0 -3px 6px rgba(120,50,10,0.45); }
    #poolSpinWrap { border-radius: 18px; }
    #poolSpin { box-shadow: inset -6px -8px 14px rgba(0,0,0,0.25), 0 0 0 2px rgba(233,201,143,0.55); }
    #poolSpin .dot { background: radial-gradient(circle at 35% 35%, #ff8a7a, #d01a1a 60%); box-shadow: 0 0 8px #ff4040; }
    #poolElev { color: #ffe2a3; }
    #poolElev button { background: rgba(233,201,143,0.14); color: #ffe2a3; box-shadow: inset 0 0 0 1px rgba(233,201,143,0.4); transition: background 0.15s; }
    #poolElev button:hover { background: rgba(233,201,143,0.32); }
    #poolBallCam { border-radius: 12px; box-shadow: 0 0 0 2px #e9c98f, 0 0 0 5px rgba(20,14,9,0.9), 0 0 0 6px rgba(233,201,143,0.5), 0 0 22px rgba(255,190,90,0.35), 0 6px 18px rgba(0,0,0,0.6); }
    #poolPop { color: #fff6dc; font-variant: small-caps; letter-spacing: 0.08em;
      text-shadow: 0 0 6px #ffe2a3, 0 0 16px #ffc24a, 0 0 34px rgba(255,150,30,0.85), 0 0 64px rgba(255,110,10,0.55), 0 3px 0 rgba(90,50,10,0.8); }
    #poolPop.show { animation: popGlow 1.6s ease-in-out infinite alternate 0.35s; }
    @keyframes popGlow { to { text-shadow: 0 0 8px #fff0c4, 0 0 22px #ffd36a, 0 0 44px rgba(255,170,40,0.95), 0 0 80px rgba(255,120,20,0.6), 0 3px 0 rgba(90,50,10,0.8); } }
    #poolPop small { color: #ffe2a3; letter-spacing: 0.06em; font-variant: normal; text-shadow: 0 0 8px rgba(255,170,60,0.8), 0 2px 4px #000; }
    #poolMenu, #poolAsk { background: linear-gradient(180deg, rgba(32,24,16,0.94), rgba(14,10,8,0.92)); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
      border-radius: 20px; box-shadow: 0 16px 44px rgba(0,0,0,0.65), inset 0 0 0 1px rgba(233,201,143,0.6), inset 0 1px 0 rgba(255,236,190,0.2), 0 0 40px rgba(255,190,90,0.12); }
    #poolMenu.up, #poolAsk.up { animation: poolMenuIn 0.25s cubic-bezier(.2,1.3,.4,1); }
    @keyframes poolMenuIn { from { opacity: 0; transform: translate(-50%, -46%) scale(0.94); } }
    #poolMenu h3 { color: #ffe2a3; font-variant: small-caps; letter-spacing: 0.1em; text-shadow: 0 0 12px rgba(255,180,70,0.7); }
    #poolMenu button, #poolAsk button { background: linear-gradient(180deg, #f8e2ae, #e6c07a 48%, #c99a4c); color: #2a1c10; letter-spacing: 0.03em;
      box-shadow: inset 0 1px 0 rgba(255,250,232,0.75), inset 0 -1px 0 rgba(110,70,20,0.35), 0 2px 6px rgba(0,0,0,0.35); transition: filter 0.15s, transform 0.1s, box-shadow 0.2s; }
    #poolMenu button:hover, #poolAsk button:hover { filter: brightness(1.08); box-shadow: inset 0 1px 0 rgba(255,250,232,0.75), 0 2px 6px rgba(0,0,0,0.35), 0 0 16px rgba(255,205,120,0.5); }
    #poolMenu button:active, #poolAsk button:active { transform: translateY(1px) scale(0.98); }
    #poolMenu button.quiet, #poolAsk button.quiet { background: rgba(233,201,143,0.1); color: #f3e6cf; box-shadow: inset 0 0 0 1px rgba(233,201,143,0.35); }
    @media (max-width: 700px) { #poolPop { font-size: 40px; } #poolPower { height: 200px; } }`;
  document.head.appendChild(css);
  const ui = document.createElement('div'); ui.id = 'poolUI';
  ui.innerHTML = `
    <div id="poolBar">
      <button id="poolExit"><span class="ic">🚪</span><span class="lab">Leave Table</span></button>
      <button id="poolEnd"><span class="ic">✕</span><span class="lab">Leave Game</span></button>
      <button id="poolRerack"><span class="ic">↻</span><span class="lab">Rerack</span></button>
      <button data-view="top"><span class="ic">⬆</span><span class="lab">Top View</span></button>
      <button data-view="aim"><span class="ic">🎯</span><span class="lab">Aim</span></button>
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
  const ballFrame = document.createElement('div'); ballFrame.id = 'poolBallCam'; document.body.appendChild(ballFrame);
  const menu = document.createElement('div'); menu.id = 'poolMenu'; document.body.appendChild(menu);
  const askBox = document.createElement('div'); askBox.id = 'poolAsk'; document.body.appendChild(askBox);
  // phones: ◀ ▶ to walk round the table (A D on a keyboard)
  const walkPad = document.createElement('div'); walkPad.id = 'poolWalk';
  walkPad.innerHTML = '<button data-k="a">◀</button><button data-k="d">▶</button>';
  document.body.appendChild(walkPad);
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
  let free = { yaw: Math.PI / 2, h: 1.3, lean: 0.55, ly: 0, lp: 0, zoom: 1 };   // (free cam: walking round the table, a step back from the rails. yaw: where on the walk; h: eye height; lean: how far out from the rails; ly, lp: looking round, from facing the table; zoom: scroll)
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

  function practiceHere(big, small) {   // (practice on the table just as it is: after a win, or someone else's left game)
    if (game.mode === 'online') standOnline();
    game.mode = 'practice';
    game.players = [{ name: myName() || 'You', group: null }];
    Object.assign(game, { turn: 0, over: false, called: -1, open: true, breaking: false, shooting: false, thinking: false });
    if (pool.balls[0].state !== 'rest') { game.inHand = 'table'; respot(0); }
    popUp(big, small, 2);
    drawInfo(); dirty = true;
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
    const S0 = online.seats, mine = mySeat(), q0 = after ? ' class="quiet"' : '';
    let onlineBtn = '';
    if (net) {
      const live = bothSeated() && mine < 0;
      const waiting = !bothSeated() && S0.find(s => s);
      if (mine >= 0) onlineBtn = `<button data-m="online">Back to your online game</button>`;
      else if (live && away(0) && away(1)) onlineBtn = `<button data-m="takeover">Practice on this table</button><span class="note">${esc(S0[0].name)} and ${esc(S0[1].name)} left their game</span>`;
      else if (live && (away(0) || away(1))) {
        const a = away(0) ? 0 : 1;
        onlineBtn = `<button data-m="ask">Finish ${esc(S0[a].name)}'s game</button><button data-m="watch" class="quiet">Watch</button>`;
      }
      else if (live) onlineBtn = `<button data-m="watch" class="quiet">Watch ${esc(S0[0].name)} vs ${esc(S0[1].name)}</button>`;
      else onlineBtn = `<button data-m="online"${q0}>Play online${waiting && waiting.id !== myId() ? ` (with ${esc(waiting.name)})` : ''}</button>`;
    }
    const again = after && game.mode !== 'watch' ? `<button data-m="again">Rack again</button><button data-m="keep">Keep playing</button>` : '';
    const q = after ? ' class="quiet"' : '';
    menu.innerHTML = `<h3>${after || '🎱 Pool'}</h3>${again}<button data-m="practice"${q}>Practice</button><button data-m="cpu"${q}>Play the computer</button>` +
      `<button data-m="two"${q}>Two players (this screen)</button>${onlineBtn}<button data-m="leave" class="quiet">Leave the table</button>`;
    menu.classList.add('up');
  }
  menu.addEventListener('click', e => {
    const m = e.target.dataset && e.target.dataset.m;
    if (!m) return;
    if (m === 'leave') { leave(); return; }
    if (m === 'keep') { menu.classList.remove('up'); practiceHere('KEEP PLAYING', 'sink the rest for fun'); return; }
    if (m === 'takeover') { menu.classList.remove('up'); net.stand(0); net.stand(1); practiceHere('PRACTICE', 'on this table'); return; }
    if (m === 'ask') { menu.classList.remove('up'); askToFinish(); return; }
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
        const breakHit = game.breaking && L.first < 0 && (e.a === 0 || e.b === 0) && e.speed > 2;   // (the cue ball into the rack on the break)
        if ((e.a === 0 || e.b === 0) && L.first < 0) L.first = e.a === 0 ? e.b : e.a;
        L.hit = true;
        if (breakHit) sfx.poolBreak(Math.min(1, e.speed / 6));
        else sfx.poolClack(Math.min(1, e.speed / 3));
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
    streams.cue.hide(); streams.obj.hide();
    dot.visible = false;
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
      if (game.mode !== 'cpu') return;   // (the game was left while it thought)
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
  // a seat whose player isn't in the room is away: their game waits for them (seats don't empty when you go)
  const away = i => { const s = online.seats[i]; return !!s && s.id !== myId() && !(net && net.present(s.id)); };
  const mySeat = () => {   // (my seat: by this tab, or by my name if I was away and came back)
    const byId = online.seats.findIndex(s => s && s.id === myId());
    if (byId >= 0) return byId;
    return online.seats.findIndex((s, i) => s && myName() && s.name === myName() && away(i));
  };
  function namesFromSeats() {
    game.players = [0, 1].map(i => ({ name: online.seats[i] ? online.seats[i].name + (away(i) ? ' (away)' : '') : '(empty seat)', group: game.players[i] ? game.players[i].group : null }));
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
    let seat = mySeat();
    if (seat >= 0) {   // (back to my own game, just as it was)
      net.sit(seat, myName() || 'Player');
      online.seats[seat] = { id: myId(), name: myName() || 'Player' };
      game.mode = 'online'; game.seat = seat; namesFromSeats();
      popUp('WELCOME BACK', 'your game is as you left it', 2);
      drawInfo(); dirty = true;
      return;
    }
    seat = online.seats.findIndex(s => !s);
    if (seat < 0) { startGame('watch'); return; }
    net.sit(seat, myName() || 'Player');
    online.seats[seat] = { id: myId(), name: myName() || 'Player' };
    game.mode = 'online'; game.seat = seat; namesFromSeats();
    if (bothSeated()) rackOnline(0);   // (the second to sit starts it: the first one breaks)
    else { popUp('WAITING', 'for a second player'); pool.rack(); Object.assign(game, { open: true, breaking: true, inHand: 'kitchen', over: false }); }
    drawInfo();
  }
  function standOnline() { if (net && game.seat >= 0) net.stand(game.seat); game.seat = -1; }
  // someone finishing an away player's game: they ask, the player still there says yes or no
  function askToFinish() {
    const a = away(0) ? 0 : 1, here = online.seats[1 - a];
    net.send('ask', { seat: a, id: myId(), name: myName() || 'Player', t: Date.now() });
    popUp('ASKED', `waiting for ${esc(here ? here.name : 'the other player')}`, 2.4);
  }
  function askArrived(msg) {
    askBox.classList.remove('up');
    if (!msg || Date.now() - msg.t > 120000) return;
    const taken = online.seats[msg.seat];
    if (msg.ok === undefined && game.seat === 1 - msg.seat && online.seats[game.seat] && online.seats[game.seat].id === myId()) {   // (I'm the one still here: my say)
      askBox.innerHTML = `${esc(msg.name)} wants to finish ${esc(taken ? taken.name : 'the other')}'s game with you<br><button data-a="yes">OK</button><button data-a="no" class="quiet">No</button>`;
      askBox.classList.add('up');
      askBox.onclick = e => {
        const a = e.target.dataset && e.target.dataset.a;
        if (!a) return;
        askBox.classList.remove('up');
        net.send('ask', { ...msg, ok: a === 'yes' });
      };
    } else if (msg.id === myId() && msg.ok !== undefined) {   // (my answer came)
      net.send('ask', null);
      if (!msg.ok) { popUp('NOT THIS TIME', '', 1.8); return; }
      net.sit(msg.seat, msg.name);
      online.seats[msg.seat] = { id: myId(), name: msg.name };
      game.mode = 'online'; game.seat = msg.seat; namesFromSeats();
      popUp('YOUR SHOT TO FINISH', `taking over for ${esc(taken ? taken.name : 'them')}`, 2.2);
      if (!api.active) api.enter();
      drawInfo(); dirty = true;
    }
  }
  function presenceChanged() {
    if (game.mode === 'online' || game.mode === 'watch') namesFromSeats();
    if (menu.classList.contains('up') && !game.over) showMenu();
    drawInfo();
  }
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
    hitView = null;
    if (!game.mode || game.shooting || game.over || c.state !== 'rest' || !myTurn()) {
      streams.cue.hide(); streams.obj.hide();
      dot.visible = false;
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
    if (ghostAt && objPts.length) {
      hitView = { g: new THREE.Vector3(ghostAt[0], Y0 + ghostAt[1], ghostAt[2]), o: new THREE.Vector3(objPts[0][0], Y0, objPts[0][2]) };
      const n = poolAt.n.copy(hitView.g).sub(hitView.o).normalize();
      poolAt.c.copy(hitView.o).addScaledVector(n, R);
      poolAt.u.set(0, 1, 0).cross(n); if (poolAt.u.lengthSq() < 1e-6) poolAt.u.set(1, 0, 0); poolAt.u.normalize();
      poolAt.v.copy(n).cross(poolAt.u).normalize();
      cuePts[cuePts.length - 1] = [poolAt.c.x, poolAt.c.y - Y0, poolAt.c.z];
      camDot.position.copy(poolAt.c).addScaledVector(n, R * 0.04);
      camDot.lookAt(camDot.position.clone().add(n));   // (lying flat on the ball, facing out)   // (the cue stream runs right into the spot)
    }
    streams.cue.set(cuePts, CUE_GLOW, hitView ? 0.012 : 0.1);
    streams.obj.hide();   // (no stream for the ball you hit: only your own line, into the spot; the ball cam shows the rest)
    void glowOf;
    void afterPts;   // (no stream for where the cue ball goes after: only the ball you hit, to its next cushion or ball)
    dot.visible = !!hitView;
  }
  // drawn by the room after its own picture (pool/billiard.js), into the square top left
  function renderBallCam(renderer) {
    if (!hitView || game.shooting || lunge) dot.visible = false;
    const show = api.active && hitView && myTurn() && !game.shooting && !lunge;
    ballFrame.style.display = show ? 'block' : 'none';
    if (!show) return;
    const { g, o } = hitView, c = pool.balls[0];
    const d = g.clone().sub(new THREE.Vector3(c.x, Y0, c.z)); d.y = 0;
    if (d.lengthSq() < 1e-8) d.set(Math.cos(shot.angle), 0, Math.sin(shot.angle));
    d.normalize();
    ballCam.position.copy(o).addScaledVector(d, -0.16); ballCam.position.y += 0.035;
    ballCam.lookAt(o);
    const size = BALLCAM, x = 16, y = window.innerHeight - 16 - size;
    const cueWas = meshes[0].m.visible, stickWas = stickHolder.visible;
    meshes[0].m.visible = false; stickHolder.visible = false;   // (nothing between the eye and the ball)
    camDot.visible = true;
    { const p = Math.sin(performance.now() / 1000 * 2.8);   // (a slow gold pulse: the pool swells and brightens, then settles)
      camCore.scale.setScalar(1 + 0.18 * p); camCore.material.opacity = 0.85 + 0.15 * p;
      camGlow.scale.setScalar(1 + 0.1 * p); camGlow.material.opacity = 0.75 + 0.25 * p; }
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, size, size); renderer.setViewport(x, y, size, size);
    renderer.render(scene, ballCam);
    camDot.visible = false;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    meshes[0].m.visible = cueWas; stickHolder.visible = stickWas;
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
      // a rounded path just outside the rails, round the table: you can't wander off into the walls
      const c = Math.cos(free.yaw), sn = Math.sin(free.yaw), rp = v => Math.sign(v) * Math.pow(Math.abs(v), 1 / 3);
      const px = (T.OX + free.lean) * rp(c), pz = (T.OZ + free.lean) * rp(sn);
      want.pos.set(px, free.h, pz);
      const to = new THREE.Vector3(px * 0.3 - px, T.BED - free.h, pz * 0.3 - pz);   // (facing the table, then turned by your looking round)
      const yawTo = Math.atan2(to.x, to.z) + free.ly, pitchTo = Math.max(-1.3, Math.min(1.2, Math.atan2(to.y, Math.hypot(to.x, to.z)) + free.lp));
      want.look.set(px + Math.sin(yawTo) * Math.cos(pitchTo), free.h + Math.sin(pitchTo), pz + Math.cos(yawTo) * Math.cos(pitchTo));
    } else {
      const f = new THREE.Vector3(Math.cos(aimDir + aimCam), 0, Math.sin(aimDir + aimCam));   // (held still while the cue follows the pointer)
      const back = (0.5 + shot.elevation * 0.25) * aimZoom, up = (0.15 + shot.elevation * 0.45) * aimZoom;   // (aim view: locked behind the cue, zoomed in)
      want.pos.copy(center).addScaledVector(f, -back); want.pos.y = Y0 + up;
      want.look.copy(center).addScaledVector(f, 0.7); want.look.y = T.BED + 0.01;
    }
    const k = Math.min(1, dt * 6);
    const fov = baseFov * (view === 'free' ? free.zoom : 1);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov += (fov - camera.fov) * k; camera.updateProjectionMatrix(); }
    cam.pos.lerp(want.pos, k); cam.look.lerp(want.look, k); cam.up.lerp(want.up, k).normalize();
    camera.position.copy(cam.pos); camera.up.copy(cam.up); camera.lookAt(cam.look);
  }
  let freeSaved = null;   // (free cam as it was before the overhead view, to go back to)
  function setView(v) {
    const was = view;
    view = v;
    if (was === 'free' && v === 'top') freeSaved = { ...free };
    if (v === 'aim') { aimDir = shot.angle; aimCam = 0; aimX = null; }
    drawInfo();
    if (v === 'free' && was === 'top' && freeSaved) Object.assign(free, freeSaved);   // (back from overhead: where you were)
    else if (v === 'free') {   // (free look picks up from wherever the camera is now)
      free.yaw = Math.atan2(cam.pos.z / (T.OZ + free.lean), cam.pos.x / (T.OX + free.lean));   // (the spot on the walk nearest where the camera is)
      free.ly = 0; free.lp = 0;   // (facing the table)
    }
    for (const b of ui.querySelectorAll('#poolBar button[data-view]')) b.classList.toggle('on', b.dataset.view === v);
    document.body.classList.toggle('poolFree', v === 'free');
  }
  for (const b of ui.querySelectorAll('#poolBar button[data-view]')) b.addEventListener('click', () => { b.blur(); setView(view === b.dataset.view ? 'free' : b.dataset.view); });   // (a toggle: again goes back to free look)
  $('poolExit').addEventListener('click', e => { e.currentTarget.blur(); leave(); });   // (stand up; the game stays, for coming back)
  let endAsk = 0;
  $('poolEnd').addEventListener('click', e => {   // (you leave the game: press twice; the balls stay as they are, online your seat opens; then the start menu)
    e.currentTarget.blur();
    if (game.shooting || !game.mode) return;
    if (game.mode !== 'watch' && performance.now() - endAsk > 3000) { endAsk = performance.now(); popUp('LEAVE GAME?', 'press ✕ again to leave it', 2.4); return; }
    endAsk = 0;
    leaveGame();
  });
  function leaveGame() {
    if (game.mode === 'online') standOnline();
    game.mode = null; game.thinking = false; cpuMove = null;
    streams.cue.hide(); streams.obj.hide(); dot.visible = false;
    for (const ring of rings) ring.visible = false;
    setView('free');
    drawInfo();
    showMenu();
  }
  let rerackAsk = 0;
  $('poolRerack').addEventListener('click', e => {
    e.currentTarget.blur();
    if (game.shooting) return;
    if (game.mode === 'watch' || (game.mode === 'online' && game.seat < 0)) return;
    if (ruled() && !game.over) { showMenu('Start over?'); return; }
    if (performance.now() - rerackAsk > 3000) { rerackAsk = performance.now(); popUp('RE-RACK?', 'press ↻ again to re-rack', 2.4); return; }   // (practice: asks first too)
    rerackAsk = 0;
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
  // with ball in hand, calling the 8. Right-drag: the camera (free: look round, A D walk round the table; aiming: swing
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
      if (aiming() && e.target === canvas && e.pointerType !== 'touch') aimBy(e.clientX, e.shiftKey);
      else aimX = null;
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 5) drag.moved = true;
    if (!drag.moved) return;
    if (drag.kind === 'place') movePlace(e);
    else if (drag.kind === 'orbit' || (drag.kind === 'click' && drag.touch && view === 'free')) { free.ly -= dx * 0.004; free.lp = Math.max(-1.0, Math.min(1.0, free.lp - dy * 0.004)); }   // (look round from where you stand: A D walk you round the table)
    else if (drag.kind === 'swing') { aimDir += dx * 0.004; if (aiming()) { shot.angle += dx * 0.004; dirty = true; } }   // (big turns: the cue and the camera together)
    else if (drag.kind === 'click' && drag.touch && aiming()) { shot.angle += dx * AIM_SPEED / window.innerWidth; dirty = true; }   // (a finger: drag to aim, let go to set)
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
    setView('free');
  });
  // aiming: the mouse turns the cue a little at a time (the whole screen's width: AIM_SPEED radians; Shift a quarter of that)
  const AIM_SPEED = Math.PI / 3;
  let aimX = null;
  function aimBy(x, fine) {
    if (aimX != null) { shot.angle += (x - aimX) * AIM_SPEED / window.innerWidth * (fine ? 0.25 : 1); dirty = true; }
    aimX = x;
  }
  canvas.addEventListener('wheel', e => {
    if (!api.active) return;
    e.preventDefault();
    if (view === 'free') free.zoom = Math.max(0.35, Math.min(1, free.zoom * (1 + e.deltaY * 0.001)));   // (zoom in and out; you stay where you stand)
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
  const held = new Set();
  for (const b of walkPad.querySelectorAll('button')) {
    b.addEventListener('pointerdown', e => { e.preventDefault(); held.add(b.dataset.k); try { b.setPointerCapture(e.pointerId); } catch (err) {} });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => held.delete(b.dataset.k));
  }
  window.addEventListener('keyup', e => held.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());
  window.addEventListener('keydown', e => {
    if (!api.active) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (k === 'escape') { if (document.pointerLockElement) return; leave(); return; }
    if (k === 'a' || k === 'd') { held.add(k); return; }   // (free cam: walk round the table)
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
    camera.fov = baseFov; camera.updateProjectionMatrix();
    canvas.style.cursor = '';
    document.body.classList.remove('pooling');   // (the game stays as it is: online, your seat stays yours)
    menu.classList.remove('up');
    stickHolder.visible = false;
    streams.cue.hide(); streams.obj.hide();
    dot.visible = false;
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
    renderBallCam, presenceChanged,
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
      canvas.style.cursor = aiming() && !drag && !game.inHand ? 'none' : view === 'free' ? 'default' : '';   // (aiming: no cursor over the table, the cue is the pointer; with ball in hand you need it to move the ball)
      if (dirty) predict();
      streams.cue.tick(t); streams.obj.tick(t); tickPool(t);
      if (view === 'free') free.yaw += ((held.has('a') ? 1 : 0) - (held.has('d') ? 1 : 0)) * 1.3 * dt;   // (A D: round the table)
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
    net.listen('ask', askArrived);
  }
  drawBalls(0);
  return api;
}
// >>>>> END OF FILE: Haven/rooms/olympus/game.js <<<<<
