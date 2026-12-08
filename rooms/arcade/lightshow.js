// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/arcade/lightshow.js <<<<<
// The Arcade's light show: the whole room (floor, walls above the black panels, ceiling) scattered with glowing retro
// shapes, a holo lava lamp of a room you play with from the switches on the back wall (Nate, Dec 4).
//   - The shapes are spread evenly but at random (never in rows, never clumped), each turned its own way and turning
//     slowly. They're drawn in code: one sheet of eight glowing white shapes, tinted in the shader.
//   - Switches (arcade.js): Off, Shapes, Color, Size, Movement, Speed. Everything here just takes the settings.
//       Off        the shapes stay still, each its own hot color, dim, and light up wherever people step
//       Shapes     Retro mix, Stars, Bolts, Rings, Dots, Squiggles
//       Color      set by arcade.js (it also colors the neon rims and the corner lights)
//       Size       small, medium, large
//       Movement   Lava, Ripple, Chase, Sparkle, Pulse, Rain, Spiral (how the light moves through the shapes)
//       Speed      slow, medium, fast
//   makeLightShow({ HX, HZ, RH, PANEL, keepOut })   keepOut: [{ x, y, w, h }] spots on the back wall to leave clear
//     gives back {
//       group                 add it to the scene
//       set({ off, shape, size, move, speed })   any of them (numbers: which option)
//       color(THREE.Color)    the room's color (every frame is fine: the Arcade color drifts)
//       step(x, z)            someone stepped here (the footsteps, shown while Off)
//       update(t)             every frame
//     }
//   SHAPES, MOVES, SIZES, SPEEDS   the options' names, in order
// =====================================================================================================================
import * as THREE from 'three';

export const SHAPES = ['Retro', 'Stars', 'Bolts', 'Rings', 'Dots', 'Squiggles'];
export const MOVES = ['Lava', 'Ripple', 'Chase', 'Sparkle', 'Pulse', 'Rain', 'Spiral'];
export const SIZES = ['Small', 'Medium', 'Large'];
export const SPEEDS = ['Slow', 'Medium', 'Fast'];
const SIZE_M = [0.17, 0.27, 0.4];      // how big a shape is (meters across)
const SPEED_K = [0.45, 1, 1.9];        // how fast the light moves
const SPACING = 0.62;                  // the closest two shapes may be (room for the large size)
const STEPS = 24;                      // footsteps remembered at once

// ---------- The sheet of shapes: 4 by 2, white glowing lines on black ----------
// 0 triangle, 1 ring, 2 squiggle, 3 zigzag bolt, 4 star, 5 square, 6 plus, 7 dot
function shapeSheet() {
  const C = 128, c = document.createElement('canvas'); c.width = C * 4; c.height = C * 2;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  const cell = (i, draw) => {
    g.save(); g.translate((i % 4) * C + C / 2, Math.floor(i / 4) * C + C / 2);
    for (const [blur, width, alpha] of [[18, 10, 0.55], [6, 7, 0.9], [0, 4.5, 1]]) {   // (a soft glow under a crisp line)
      g.shadowColor = '#fff'; g.shadowBlur = blur; g.lineWidth = width; g.globalAlpha = alpha;
      g.beginPath(); draw(); g.stroke();
    }
    g.restore();
  };
  const R = 40;
  cell(0, () => { for (let j = 0; j < 3; j++) { const a = -Math.PI / 2 + j * 2.094; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R + 6); } g.closePath(); });
  cell(1, () => { g.arc(0, 0, R * 0.82, 0, Math.PI * 2); });
  cell(2, () => { g.moveTo(-R, 8); g.bezierCurveTo(-R * 0.5, -R, -R * 0.1, R, R * 0.3, -6); g.bezierCurveTo(R * 0.55, -R * 0.6, R * 0.8, 0, R, -10); });
  cell(3, () => { g.moveTo(-R, -R * 0.3); g.lineTo(-R * 0.35, -R * 0.75); g.lineTo(-R * 0.1, R * 0.1); g.lineTo(R * 0.35, -R * 0.35); g.lineTo(R, R * 0.5); });
  cell(4, () => { for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? R * 0.42 : R; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); });
  cell(5, () => { g.rect(-R * 0.7, -R * 0.7, R * 1.4, R * 1.4); });
  cell(6, () => { g.moveTo(-R * 0.8, 0); g.lineTo(R * 0.8, 0); g.moveTo(0, -R * 0.8); g.lineTo(0, R * 0.8); });
  cell(7, () => { g.arc(0, 0, R * 0.32, 0, Math.PI * 2); g.fill(); });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;   // (a mask: how bright, not a color)
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  return t;
}

// ---------- Spread evenly but at random: each new spot at least SPACING from every other ----------
function scatter(w, h, seed, keep = () => true) {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const cs = SPACING / Math.SQRT2, gw = Math.ceil(w / cs), gh = Math.ceil(h / cs), grid = new Array(gw * gh).fill(-1), pts = [];
  const tries = Math.ceil(w * h / (SPACING * SPACING)) * 30;
  for (let k = 0; k < tries; k++) {
    const x = r() * w, y = r() * h;
    if (!keep(x - w / 2, y - h / 2)) continue;
    const gx = Math.floor(x / cs), gy = Math.floor(y / cs);
    let ok = true;
    for (let j = Math.max(0, gy - 2); ok && j <= Math.min(gh - 1, gy + 2); j++)
      for (let i = Math.max(0, gx - 2); i <= Math.min(gw - 1, gx + 2); i++) {
        const p = grid[j * gw + i];
        if (p >= 0 && Math.hypot(pts[p][0] - x, pts[p][1] - y) < SPACING) { ok = false; break; }
      }
    if (!ok) continue;
    grid[gy * gw + gx] = pts.length;
    pts.push([x, y, r(), r()]);   // (where, and two random numbers of its own)
  }
  return pts.map(([x, y, a, b]) => [x - w / 2, y - h / 2, a, b]);   // (centered on the surface's middle)
}

const VERT = `
  attribute vec2 aAt; attribute float aSeed; attribute float aKind;
  uniform float uTime, uSize, uOff;
  varying vec2 vUv; varying vec3 vCenter; varying float vSeed; varying float vKind;
  void main() {
    float spin = (aSeed - 0.5) * 0.9 * (1.0 - uOff) * uTime + aSeed * 6.2832;   // (each its own way; still while Off)
    float c = cos(spin), s = sin(spin);
    vec2 p = mat2(c, s, -s, c) * position.xy * uSize;
    vUv = uv; vSeed = aSeed; vKind = aKind;
    vCenter = (modelMatrix * vec4(aAt, 0.0, 1.0)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(aAt + p, 0.0, 1.0);
  }`;
const FRAG = `
  uniform sampler2D uSheet; uniform vec3 uColor; uniform float uTime, uOff, uShape, uMove, uFloor, uRH, uHX, uHZ;
  uniform vec4 uSteps[${STEPS}];
  varying vec2 vUv; varying vec3 vCenter; varying float vSeed; varying float vKind;
  float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
  vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
  float lava(vec3 p, float t) {   // (soft blobs drifting through the room, merging and splitting)
    float f = 0.0;
    for (int i = 0; i < 6; i++) {
      float k = float(i);
      vec3 b = vec3(sin(t * (0.13 + k * 0.031) + k * 1.7) * uHX * 0.85,
                    uRH * (0.5 + 0.45 * sin(t * (0.11 + k * 0.023) + k * 2.9)),
                    cos(t * (0.12 + k * 0.027) + k * 0.8) * uHZ * 0.85);
      vec3 d = p - b; d.y *= 0.55;
      f += 2.2 / (dot(d, d) + 2.2);
    }
    return smoothstep(0.55, 1.6, f);
  }
  float field(vec3 p, float t) {
    int m = int(uMove + 0.5);
    if (m == 0) return lava(p, t);
    if (m == 1) { float d = length(p - vec3(0.0, uRH * 0.5, 0.0)); return pow(0.5 + 0.5 * sin(d * 2.6 - t * 3.0), 3.0); }
    if (m == 2) return smoothstep(0.75, 1.0, 1.0 - abs(fract(p.x * 0.22 - t * 0.45) * 2.0 - 1.0));
    if (m == 3) { float slot = floor(t * 2.4 + vSeed * 13.0); return step(0.82, hash(vSeed * 100.0 + slot)) * (1.0 - fract(t * 2.4 + vSeed * 13.0)); }
    if (m == 4) return pow(0.5 + 0.5 * sin(t * 2.2), 2.0);
    if (m == 5) return pow(fract(-p.y * 0.42 - t * 0.6 + p.x * 0.07 + p.z * 0.05), 6.0);
    float a = atan(p.z, p.x) / 6.2832;
    return smoothstep(0.7, 1.0, fract(a + p.y * 0.12 + length(p.xz) * 0.06 - t * 0.22));
  }
  void main() {
    // which shape: Retro mixes six, the others are one each
    int set = int(uShape + 0.5);
    float cell = set == 0 ? (vKind < 1.0 ? 0.0 : vKind < 2.0 ? 1.0 : vKind < 3.0 ? 2.0 : vKind < 4.0 ? 3.0 : vKind < 5.0 ? 5.0 : 6.0)
               : set == 1 ? 4.0 : set == 2 ? 3.0 : set == 3 ? 1.0 : set == 4 ? 7.0 : 2.0;
    vec2 at = vec2(mod(cell, 4.0), 1.0 - floor(cell / 4.0)) * vec2(0.25, 0.5);
    float mask = texture2D(uSheet, at + vUv * vec2(0.25, 0.5)).r;
    if (mask < 0.01) discard;
    vec3 c;
    if (uOff > 0.5) {
      // Off: each shape its own hot color, dim and still, lit up where people step (on the floor)
      vec3 own = hue(fract(vSeed * 7.0)) * 0.85 + 0.15;
      float lit = 0.0;
      for (int i = 0; i < ${STEPS}; i++) {
        vec4 s = uSteps[i];
        if (s.w < 0.0) continue;
        float age = uTime - s.w;
        vec2 d = vCenter.xz - s.xy;
        lit += exp(-dot(d, d) / 0.35) * exp(-age * 0.9);
      }
      c = own * (0.22 + 1.6 * min(lit, 1.0) * uFloor);
    } else {
      float t = uTime;
      float twinkle = 0.85 + 0.15 * sin(t * 3.0 + vSeed * 40.0);
      c = uColor * (0.1 + 1.15 * field(vCenter, t)) * twinkle;
    }
    gl_FragColor = vec4(c * mask, 1.0);
  }`;

export function makeLightShow({ HX, HZ, RH, PANEL, keepOut = [] }) {
  const group = new THREE.Group();
  const sheet = shapeSheet();
  const steps = Array.from({ length: STEPS }, () => new THREE.Vector4(0, 0, 0, -1));
  let stepAt = 0;
  const shared = {
    uSheet: { value: sheet }, uColor: { value: new THREE.Color(0xff2fa8) }, uTime: { value: 0 }, uOff: { value: 0 },
    uShape: { value: 0 }, uMove: { value: 0 }, uSize: { value: SIZE_M[1] }, uRH: { value: RH }, uHX: { value: HX }, uHZ: { value: HZ },
    uSteps: { value: steps }
  };
  let speed = SPEED_K[1], clock = 0, lastT = null;
  const mats = [];
  // one surface: shapes scattered over a w by h rectangle, its mesh turned and placed in the room
  function surface(w, h, seed, place, isFloor, keep, thin = false) {
    const pts = scatter(w, h, seed, keep).filter((p, i) => !thin || i % 2 === 0);
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    geo.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(pts.flatMap(p => [p[0], p[1]])), 2));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(pts.map(p => p[2])), 1));
    geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(pts.map(p => Math.floor(p[3] * 6))), 1));
    geo.instanceCount = pts.length;
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uFloor: { value: isFloor ? 1 : 0 } }, vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    mats.push(mat);
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.raycast = () => {};   // (clicks pass through to the floor under it)
    place(m);
    group.add(m);
  }
  const UP = 0.006;   // (a hair off each surface)
  // the floor
  surface(HX * 2 - 0.3, HZ * 2 - 0.3, 101, m => { m.rotation.x = -Math.PI / 2; m.position.y = UP; }, true);
  // the ceiling (sparser: every other shape left out, like a night sky)
  surface(HX * 2 - 0.3, HZ * 2 - 0.3, 202, m => { m.rotation.x = Math.PI / 2; m.position.y = RH - UP; }, false, undefined, true);
  // the four walls, above the black panels and below the top neon
  const wallH = RH - PANEL - 0.35, wallY = PANEL + 0.12 + wallH / 2;
  const WALLS = [
    { x: 0, z: -HZ, ry: 0, len: HX * 2, seed: 303 },
    { x: 0, z: HZ, ry: Math.PI, len: HX * 2, seed: 404, back: true },
    { x: -HX, z: 0, ry: Math.PI / 2, len: HZ * 2, seed: 505 },
    { x: HX, z: 0, ry: -Math.PI / 2, len: HZ * 2, seed: 606 }
  ];
  for (const w of WALLS) {
    // (on the back wall, the portal home, its name and the switches are left clear: keepOut is in that wall's own
    // left-right, facing it from inside the room)
    const keep = w.back ? (u, v) => !keepOut.some(k => Math.abs(-u - k.x) < k.w / 2 && Math.abs(v + wallY - k.y) < k.h / 2) : undefined;
    surface(w.len - 0.3, wallH, w.seed, m => {
      m.rotation.y = w.ry;
      const inward = new THREE.Vector3(Math.sin(w.ry), 0, Math.cos(w.ry));
      m.position.set(w.x, wallY, w.z).addScaledVector(inward, UP + 0.004);
    }, false, keep);
  }

  return {
    group,
    set({ off, shape, size, move, speed: sp } = {}) {
      if (off != null) shared.uOff.value = off ? 1 : 0;
      if (shape != null) shared.uShape.value = shape;
      if (size != null) shared.uSize.value = SIZE_M[size] || SIZE_M[1];
      if (move != null) shared.uMove.value = move;
      if (sp != null) speed = SPEED_K[sp] || SPEED_K[1];
    },
    color(c) { shared.uColor.value.copy(c); },
    step(x, z) { steps[stepAt].set(x, z, 0, shared.uTime.value); stepAt = (stepAt + 1) % STEPS; },
    update(t) {
      // (the show's own clock runs at the chosen speed, so changing speed never makes it jump)
      if (lastT == null) lastT = t;
      clock += (t - lastT) * speed; lastT = t;
      shared.uTime.value = clock;
    }
  };
}
// >>>>> END OF FILE: Haven/rooms/arcade/lightshow.js <<<<<
