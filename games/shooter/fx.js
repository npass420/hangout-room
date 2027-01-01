// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/fx.js <<<<<
// Star Shooter's effects: everything that glows and flies in numbers, drawn in a few batches so hundreds of bullets
// stay smooth.
//   Glows        a pool of flat glowing shapes lying on the play field, all in one draw: orbs (bullets), needles
//                (long bullets, your shots), rings (shockwaves), sparks (explosion bits). Each has where, how fast,
//                how big, its color and its life; they fade and shrink as they die if asked.
//   makeSpace    the backdrop, everything streaming toward you as you fly so you feel the trip: nebula clouds far
//                below, three layers of stars (the nearer the faster), speed streaks rushing past under the field,
//                big meteors drifting slowly by far off, the stage's planets coming up over the horizon and sliding past once
//                each stage, and in the last stage the Queen's crystal citadel rising ahead near its end.
//                flash(): a lightning flash through the clouds (the storm).
//   snd          small sounds made on the spot (no files): shots, hits, booms, power ups, the boss warning. Quiet
//                when Haven's sound is off.
// =====================================================================================================================
import * as THREE from 'three';

export const FW = 10, FH = 15;   // the play field: 10 wide (x -5 .. 5), 15 tall (z -7.5 top .. 7.5 bottom)
export const SHAPE = { orb: 0, needle: 1, ring: 2, spark: 3, goldOrb: 4 };   // (goldOrb: a big bullet you can shoot down)

// ---------- Glows: one instanced batch of flat glowing shapes ----------
const VERT = `
  attribute vec3 aCol; attribute float aShape;
  varying vec2 vUv; varying vec3 vCol; varying float vShape;
  void main() {
    vUv = uv; vCol = aCol; vShape = aShape;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }`;
const FRAG = `
  varying vec2 vUv; varying vec3 vCol; varying float vShape;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a;
    vec3 c;
    if (vShape < 1.5) {                       // orb and needle: a white hot core in a colored halo
      float core = smoothstep(0.5, 0.18, d), halo = smoothstep(1.0, 0.25, d);
      c = vCol * halo * 1.2 + vec3(1.0) * core * 1.1;
      a = halo;
    } else if (vShape > 3.5) {                // gold orb: a core in its color with a bright gold ring round it (shoot it!)
      float core = smoothstep(0.55, 0.2, d), halo = smoothstep(0.8, 0.3, d), rim = smoothstep(0.1, 0.0, abs(d - 0.8));
      c = vCol * halo + vec3(1.0) * core * 0.8 + vec3(1.0, 0.75, 0.3) * rim * 1.8;
      a = max(halo, rim);
    } else if (vShape < 2.5) {                // ring: a bright thin band
      float band = smoothstep(0.16, 0.0, abs(d - 0.82));
      c = vCol * band * 1.6; a = band;
    } else {                                  // spark: a soft dot
      float s = smoothstep(1.0, 0.0, d);
      c = vCol * s * s * 1.5; a = s;
    }
    if (a < 0.01) discard;
    gl_FragColor = vec4(c, 1.0);
  }`;
export class Glows {
  constructor(scene, max, y = 0.3) {
    this.max = max; this.y = y; this.list = []; this.stretch = 1;   // (stretch: round things are drawn this much longer up the screen, so they read round from a tipped camera)
    const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
    this.col = new Float32Array(max * 3); this.shp = new Float32Array(max);
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(this.col, 3));
    geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(this.shp, 1));
    const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  // o: { x, z, vx, vz, ax, az, w, h (size), r (hit radius), color [r,g,b], shape, life, fade, grow, spin, turn, ... }
  spawn(o) {
    if (this.list.length >= this.max) return null;
    const b = Object.assign({ vx: 0, vz: 0, ax: 0, az: 0, w: 0.3, h: 0.3, r: 0.1, color: [1, 0.3, 0.9], shape: 0, life: 99, age: 0, fade: false, grow: 0, turn: 0, dead: false }, o);
    b.life0 = b.life;
    this.list.push(b);
    return b;
  }
  clear(test = () => true) { this.list = this.list.filter(b => !test(b)); }
  update(dt, each) {
    const L = this.list, out = [];
    for (const b of L) {
      b.age += dt; b.life -= dt;
      if (b.turn) { const a = Math.atan2(b.vz, b.vx) + b.turn * dt, sp = Math.hypot(b.vx, b.vz); b.vx = Math.cos(a) * sp; b.vz = Math.sin(a) * sp; }
      b.vx += b.ax * dt; b.vz += b.az * dt;
      b.x += b.vx * dt; b.z += b.vz * dt;
      if (b.grow) { b.w += b.grow * dt; b.h += b.grow * dt; }
      if (each) each(b, dt);
      if (b.dead || b.life <= 0 || Math.abs(b.x) > 10 || b.z < -12 || b.z > 11) continue;   // (gone once well off the field)
      out.push(b);
    }
    this.list = out;
    const n = Math.min(out.length, this.max);
    for (let i = 0; i < n; i++) {
      const b = out[i], k = b.fade ? Math.max(0, b.life / b.life0) : 1;
      const ang = b.shape === SHAPE.needle ? Math.atan2(b.vx, -b.vz) : 0;
      this.e.set(0, -ang, 0); this.q.setFromEuler(this.e);
      const shrink = b.fade && b.shape === SHAPE.spark ? 0.4 + 0.6 * k : 1;
      this.p.set(b.x, this.y + (b.yOff || 0), b.z); this.s.set(b.w * shrink, 1, b.h * shrink * (b.shape === SHAPE.needle ? 1 : this.stretch));
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
      this.col[i * 3] = b.color[0] * k; this.col[i * 3 + 1] = b.color[1] * k; this.col[i * 3 + 2] = b.color[2] * k;
      this.shp[i] = b.shape;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.geometry.attributes.aCol.needsUpdate = true;
    this.mesh.geometry.attributes.aShape.needsUpdate = true;
  }
}

// ---------- The backdrop ----------
export function makeSpace(scene, look) {
  // (everything here moves toward you (+z) as you fly: far things slowly, near things fast, so you feel the trip)
  const group = new THREE.Group(); scene.add(group);
  const disposables = [];
  // the nebula: drifting clouds far below, streaming toward you
  const neb = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uA: { value: new THREE.Color(...look.neb1) }, uB: { value: new THREE.Color(...look.neb2) }, uScroll: { value: 0 }, uFlash: { value: 0 }, uStorm: { value: look.storm ? 1 : 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime, uScroll, uFlash, uStorm; uniform vec3 uA, uB; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p *= 2.02; a *= 0.5; } return s; }
      void main() {
        vec2 p = vUv * 18.0 + vec2(0.0, uScroll);
        float a = fbm(p + fbm(p * 0.6 + uTime * 0.02) * 1.5);
        float b = fbm(p * 1.7 - 3.1);
        vec3 c = (uA * pow(a, 2.8) * 1.1 + uB * pow(b, 3.2) * 0.7) * 0.34;   // (kept dark, so every bullet stands out)
        c *= 1.0 - uStorm * 0.35;
        c += (uA + vec3(0.3)) * uFlash * (0.2 + a * 1.1);   // (a lightning flash lights the clouds)
        float fade = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
        gl_FragColor = vec4(c * fade, 1.0);
      }`,
    depthWrite: false, toneMapped: false
  }));
  neb.rotation.x = -Math.PI / 2; neb.position.set(0, -26, -60); group.add(neb); disposables.push(neb);
  // the stars: three layers, the nearer the faster
  const layers = [];
  for (const [n, size, speed, y, spread] of [[900, 0.07, 1.2, -20, 90], [450, 0.09, 3.2, -11, 60], [160, 0.12, 7.0, -4, 40]]) {
    const pos = new Float32Array(n * 3), tw = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = y + (Math.random() - 0.5) * 4; pos[i * 3 + 2] = -70 + Math.random() * 90; tw[i] = Math.random() * 6.28; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aTw', new THREE.BufferAttribute(tw, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSize: { value: size * 260 }, uTint: { value: new THREE.Color(...look.star) } },
      vertexShader: `attribute float aTw; uniform float uTime, uSize; varying float vA;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          vA = 0.55 + 0.45 * sin(uTime * 2.0 + aTw); gl_PointSize = uSize / -mv.z; }`,
      fragmentShader: `uniform vec3 uTint; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float s = smoothstep(1.0, 0.0, d); gl_FragColor = vec4(mix(uTint, vec3(1.0), 0.6) * s * s * vA, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; group.add(pts); disposables.push(pts);
    layers.push({ pts, speed, pos, n });
  }
  // speed streaks: thin lines of light rushing past just under the field
  const STREAKS = 46;
  const streakMat = new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Color(...look.star) } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uTint; varying vec2 vUv; void main() {
      float x = smoothstep(1.0, 0.0, abs(vUv.x - 0.5) * 2.0), y = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
      gl_FragColor = vec4(mix(uTint, vec3(1.0), 0.5) * x * y * 0.32, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
  });
  const streaks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), streakMat, STREAKS);
  streaks.frustumCulled = false; group.add(streaks); disposables.push(streaks);
  const sk = Array.from({ length: STREAKS }, () => ({ x: (Math.random() - 0.5) * 26, y: -2 - Math.random() * 4, z: -60 + Math.random() * 75, len: 1.5 + Math.random() * 3, sp: 26 + Math.random() * 20 }));
  // meteors far off in the distance, drifting slowly by (instanced: dark stone with a crystal point). Nate: the trip
  // builds: nothing at first, then a small one now and then, a few more, then medium ones, then big ones.
  const ROCKS = 18;
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x110d18, roughness: 0.8, metalness: 0.1, flatShading: true });
  const shardMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.neb1).multiplyScalar(1.4), toneMapped: false, fog: true });
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, ROCKS);
  const tips = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), shardMat, ROCKS);
  rocks.frustumCulled = tips.frustumCulled = false; group.add(rocks, tips); disposables.push(rocks, tips);
  const rk = Array.from({ length: ROCKS }, () => ({ on: false }));
  // how often one comes (seconds) and how big, by how far through the stage you are (0 .. 1)
  const METEOR = [   // [from, gap, smallest, biggest]
    [0.0,  0,  0,   0],     // (open space)
    [0.1,  14, 1.8, 3.2],   // (a small one now and then)
    [0.3,  7,  2.2, 4],     // (a few more)
    [0.5,  5.5, 4,  8],     // (medium)
    [0.7,  4.5, 7,  16]     // (big)
  ];
  let rockT = 0;
  function newRock(size) {
    const side = Math.random() < 0.5 ? -1 : 1;
    return { on: true, x: side * (70 + Math.random() * 90), y: -210 - Math.random() * 80, z: -280 - Math.random() * 60, s: size,   // (Nate, Dec 13: further out to the sides, never under the fight)
        // (truly far: deep below and ahead; they drift slowly and slide out of view at the bottom)
      rx: Math.random() * 6, ry: Math.random() * 6, sx: (Math.random() - 0.5) * 0.08, sy: (Math.random() - 0.5) * 0.1, sp: 4 + Math.random() * 3 };
  }
  // planets: big worlds far below, passing once each stage (placed by how far through the stage you are)
  const planets = [];
  for (const pl of look.planets || []) {
    const g = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: new THREE.Color(...pl.a) }, uB: { value: new THREE.Color(...pl.b) }, uRim: { value: new THREE.Color(...pl.rim) }, uSeed: { value: Math.random() * 10 } },
      vertexShader: `varying vec3 vN; varying vec3 vP; varying vec3 vV;
        void main() { vN = normalize(mat3(modelMatrix) * normal); vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uA, uB, uRim; uniform float uSeed; varying vec3 vN; varying vec3 vP; varying vec3 vV;
        float h(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
        void main() {
          vec3 p = normalize(vP);
          float bands = 0.5 + 0.5 * sin(p.y * 14.0 + n(p * 3.0 + uSeed) * 4.0);
          vec3 c = mix(uA, uB, bands * 0.8 + n(p * 9.0 + uSeed) * 0.2);
          float light = clamp(dot(vN, normalize(vec3(-0.5, 0.7, 0.4))), 0.0, 1.0);
          c *= (0.08 + light * 0.9) * 0.6;   // (Nate, Dec 13: dimmer, so they stay backdrop)
          float rim = pow(1.0 - max(dot(vN, vV), 0.0), 3.0);
          c += uRim * rim * 0.8;
          gl_FragColor = vec4(c, 1.0);
        }`,
      toneMapped: false
    });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(pl.r, 64, 32), mat));
    if (pl.ring) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(pl.r * 1.4, pl.r * 2.2, 128), new THREE.ShaderMaterial({
        uniforms: { uC: { value: new THREE.Color(...pl.rim) }, uIn: { value: pl.r * 1.4 }, uOut: { value: pl.r * 2.2 } },
        vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 uC; uniform float uIn, uOut; varying vec3 vP; void main() {
          float r = (length(vP.xy) - uIn) / (uOut - uIn);
          float b = 0.5 + 0.5 * sin(r * 40.0) * sin(r * 13.0 + 1.0);
          float a = smoothstep(0.0, 0.08, r) * smoothstep(1.0, 0.85, r) * (0.35 + 0.65 * b);
          gl_FragColor = vec4(uC * a * 0.8, 1.0); }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
      }));
      ring.rotation.x = -Math.PI / 2 + 0.35; ring.rotation.y = 0.3; g.add(ring);
    }
    g.position.set(pl.x, pl.y, -200);
    group.add(g); disposables.push(g);
    planets.push({ g, pl });
  }
  // the Queen's citadel: crystal spires rising ahead as the last stage nears its end
  let citadel = null;
  if (look.citadel) {
    citadel = new THREE.Group();
    const cm = new THREE.MeshBasicMaterial({ color: new THREE.Color(...look.neb2).multiplyScalar(1.8), toneMapped: false });
    const dm = new THREE.MeshStandardMaterial({ color: 0x0c0814, roughness: 0.35, metalness: 0.6, flatShading: true });
    const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.4, 0.5), toneMapped: false });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = i === 0 ? 0 : 5 + Math.random() * 4, h = i === 0 ? 26 : 9 + Math.random() * 10;
      const sp = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), i % 3 === 0 ? cm : dm);
      sp.scale.set(i === 0 ? 3.2 : 1.4, h, i === 0 ? 3.2 : 1.4); sp.position.set(Math.cos(a) * r, h * 0.35, Math.sin(a) * r); citadel.add(sp);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(i === 0 ? 4.2 : 1.9, 0.12, 8, 48), gm); ring.rotation.x = Math.PI / 2; ring.position.set(Math.cos(a) * r, h * 0.45, Math.sin(a) * r); citadel.add(ring);
    }
    citadel.position.set(0, -22, -200); group.add(citadel); disposables.push(citadel);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    group,
    flash() { neb.material.uniforms.uFlash.value = 1; },
    // speed: how fast you're flying (1 = cruising); progress: how far through the stage (0 .. 1)
    update(dt, t, speed = 1, progress = 0) {
      const U = neb.material.uniforms;
      U.uFlash.value *= Math.pow(0.004, dt); U.uTime.value = t; U.uScroll.value -= dt * 0.05 * speed;
      for (const L of layers) {
        L.pts.material.uniforms.uTime.value = t;
        for (let i = 0; i < L.n; i++) { let z = L.pos[i * 3 + 2] + L.speed * speed * dt; if (z > 20) z -= 90; L.pos[i * 3 + 2] = z; }
        L.pts.geometry.attributes.position.needsUpdate = true;
      }
      for (let i = 0; i < STREAKS; i++) {
        const k = sk[i]; k.z += k.sp * speed * dt;
        if (k.z > 16) { k.z = -60 - Math.random() * 20; k.x = (Math.random() - 0.5) * 26; }
        q.identity(); v.set(k.x, k.y, k.z); s.set(0.05, 1, k.len * (0.6 + speed * 0.5));
        m4.compose(v, q, s); streaks.setMatrixAt(i, m4);
      }
      streaks.instanceMatrix.needsUpdate = true;
      const M = METEOR.filter(m => progress >= m[0]).pop();
      if (M[1] && dt > 0) {
        rockT -= dt * (look.rocks ? 1.3 : 1);
        if (rockT <= 0) {
          rockT = M[1] * (0.7 + Math.random() * 0.6);
          const free = rk.findIndex(r => !r.on);
          if (free >= 0) rk[free] = newRock(M[2] + Math.random() * (M[3] - M[2]));
        }
      }
      for (let i = 0; i < ROCKS; i++) {
        const R = rk[i];
        if (!R.on) { m4.makeScale(0, 0, 0); rocks.setMatrixAt(i, m4); tips.setMatrixAt(i, m4); continue; }
        R.z += R.sp * speed * dt; R.rx += R.sx * dt; R.ry += R.sy * dt;
        if (R.z > -20) R.on = false;
        e.set(R.rx, R.ry, 0); q.setFromEuler(e); v.set(R.x, R.y, R.z); s.set(R.s, R.s * 0.8, R.s);
        m4.compose(v, q, s); rocks.setMatrixAt(i, m4);
        s.set(R.s * 0.32, R.s * 0.9, R.s * 0.32); v.y += R.s * 0.7; m4.compose(v, q, s); tips.setMatrixAt(i, m4);
      }
      rocks.instanceMatrix.needsUpdate = true; tips.instanceMatrix.needsUpdate = true;
      for (const P of planets) {   // (each comes up over the horizon at its moment in the stage and slides past below)
        const k = (progress - P.pl.at) / P.pl.span;
        P.g.position.z = THREE.MathUtils.lerp(-230, 90, k);
        P.g.visible = k > -0.1 && k < 1.1;
        P.g.rotation.y += dt * 0.02;
      }
      if (citadel) {
        const k = THREE.MathUtils.clamp((progress - 0.72) / 0.28, 0, 1);
        citadel.visible = k > 0;
        citadel.position.z = THREE.MathUtils.lerp(-230, -55, k * k * (3 - 2 * k));
        citadel.rotation.y += dt * 0.03;
      }
    },
    dispose() { for (const o of disposables) o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) x.material.dispose(); }); rockMat.dispose(); shardMat.dispose(); scene.remove(group); }
  };
}

// ---------- Sounds, made on the spot ----------
let ctx = null, master = null, noiseBuf = null, lastShot = 0, lastHit = 0, lastGem = 0;
const muted = () => { try { return localStorage.getItem('hangoutMuted') === '1'; } catch (e) { return false; } };
function init() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.32; master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ctx = null; }
  return ctx;
}
function tone(type, f0, f1, dur, vol, at = 0) {
  if (!init() || muted()) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol, f0, f1) {
  if (!init() || muted()) return;
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur);
}
export const snd = {
  wake() { if (init() && ctx.state === 'suspended') ctx.resume(); },
  shot() { const n = performance.now(); if (n - lastShot < 70) return; lastShot = n; tone('triangle', 1400, 700, 0.05, 0.05); },
  laser() { const n = performance.now(); if (n - lastShot < 110) return; lastShot = n; tone('sawtooth', 220, 210, 0.12, 0.025); },
  rocket() { noise(0.25, 0.08, 2400, 400); },
  hit() { const n = performance.now(); if (n - lastHit < 45) return; lastHit = n; tone('square', 1100, 520, 0.035, 0.03); },
  gem() { const n = performance.now(); if (n - lastGem < 40) return; lastGem = n; tone('sine', 1760 + Math.random() * 400, 2400, 0.06, 0.035); },
  pop() { noise(0.18, 0.18, 3000, 300); tone('triangle', 500, 120, 0.15, 0.08); },
  boom() { noise(0.6, 0.45, 2500, 80); tone('sine', 140, 40, 0.6, 0.35); },
  power() { [660, 880, 1320].forEach((f, i) => tone('triangle', f, f * 1.01, 0.12, 0.12, i * 0.06)); },
  shieldBreak() { noise(0.3, 0.2, 6000, 800); tone('sine', 1800, 300, 0.3, 0.08); },
  die() { noise(0.9, 0.5, 1800, 60); tone('sawtooth', 400, 50, 0.9, 0.15); },
  warn() { for (let i = 0; i < 3; i++) tone('square', 440, 440, 0.25, 0.07, i * 0.5); },
  oneUp() { [523, 659, 784, 1046].forEach((f, i) => tone('square', f, f, 0.1, 0.07, i * 0.08)); },
  clear() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone('triangle', f, f, 0.25, 0.12, i * 0.12)); }
};
// >>>>> END OF FILE: Haven/games/shooter/fx.js <<<<<
