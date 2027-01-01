// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/arcade/lightshow.js (file 1 of 3, 349 lines) <<<<<
// The Arcade's light show: the whole room (floor, walls above the black panels, ceiling) covered in an even pattern of
// glowing retro shapes, like a real arcade carpet, a holo lava lamp of a room you play with from the switches on the
// back wall (Nate, Dec 4; rebuilt as an even pattern with layers Dec 11).
//   - The pattern: staggered rows, the same spacing on every surface, each surface's pattern centered so no shape is
//     cut at an edge. The shapes take turns in a fixed order down the rows, and every other row is turned over, so it
//     reads as one designed carpet. All the shapes sway together, never each its own way.
//   - Layers 1, 2, 3: layer 1 the big shapes; layer 2 smaller shapes set in the gaps between them along each row;
//     layer 3 tiny dots and crosses in the gaps between the rows. Each layer a little dimmer than the one before.
//   - The shapes are drawn in code: one sheet of eight glowing white shapes, tinted in the shader.
//   - Switches (arcade.js): Off, Shapes, Color, Size, Pulse, Movement, Speed, Layers, Brightness. Everything here just takes the settings.
//       Off        the shapes stay still, each kind its own hot color, dim, and light up wherever people step
//       Shapes     Retro mix, Stars, Bolts, Rings, Dots, Squiggles
//       Color      set by arcade.js (it also colors the neon rims and the corner lights)
//       Size       small, medium, large
//       Pulse      Lava, Ripple, Chase, Sparkle, Pulse, Rain, Spiral (how the light moves through the shapes; this was
//                  the Movement switch until Dec 14)
//       Movement   how the shapes themselves move (Nate, Dec 14): Still, Drift (each layer sliding its own way, the old
//                  always-on drift), Spin, Orbit (each circling its own spot), Spread (pouring out from the middle of
//                  each surface, growing as they go), Float (a slow wave), Wander (each its own lazy path and back)
//       Speed      slow, medium, fast
//       Layers     1, 2, 3 (Nate, Dec 12: each layer drifts across the walls, floor and ceiling its own way, so they
//                  cross over each other; they hold still while Off; they fade round the back wall's portal and switches)
//       Brightness bright, brighter, glowing (Nate, Dec 12: turned up one; glowing adds a soft halo round each shape)
//   makeLightShow({ HX, HZ, RH, PANEL, keepOut })   keepOut: [{ x, y, w, h }] spots on the back wall to leave clear
//     gives back {
//       group                 add it to the scene
//       set({ off, shape, size, move, motion, speed, layers, bright })   any of them (numbers: which option)
//       color(THREE.Color)    the room's color (every frame is fine: the Arcade color drifts)
//       step(x, z)            someone stepped here (the footsteps, shown while Off)
//       update(t)             every frame
//     }
//   SHAPES, MOVES, MOTIONS, SIZES, SPEEDS, LAYERS, BRIGHTS   the options' names, in order (MOVES: the Pulse switch)
// =====================================================================================================================
import * as THREE from 'three';

export const SHAPES = ['Retro', 'Stars', 'Bolts', 'Rings', 'Dots', 'Squiggles'];
export const MOVES = ['Lava', 'Ripple', 'Chase', 'Sparkle', 'Pulse', 'Rain', 'Spiral'];
export const MOTIONS = ['Still', 'Drift', 'Spin', 'Orbit', 'Spread', 'Float', 'Wander'];
export const SIZES = ['Small', 'Medium', 'Large'];
export const SPEEDS = ['Slow', 'Medium', 'Fast'];
export const LAYERS = ['1', '2', '3'];
export const BRIGHTS = ['Bright', 'Brighter', 'Glowing'];
const BRIGHT_K = [1, 1.7, 1.9];       // how strongly the shapes glow
const GLOW_K = [0, 0, 1];             // the soft halo round each shape (only Glowing)
const SIZE_M = [0.23, 0.37, 0.55];     // how big a layer 1 shape's square is (meters across; the shape fills about half of it)
const LAYER_K = [1, 0.72, 0.52];       // each layer's shapes, against layer 1's size (Nate, Dec 12: layer 3 was too tiny)
const LAYER_B = [1, 0.85, 0.75];       // each layer's brightness
// (Nate, Dec 12: the layers move round the walls in their pattern, each its own way, crossing over each other)
const DRIFT = [[0.11, 0.0], [-0.14, 0.045], [0.07, -0.12]];   // each layer's drift across a surface (meters a second at medium speed)
const KEEPS = 4;                        // spots on a surface the shapes fade away in (the back wall's portal and switches)
const SPEED_K = [0.45, 1, 1.9];        // how fast the light moves
const SPACING = 0.62;                  // layer 1's spacing (room for the large size)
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
    for (const [width, alpha] of [[4.5, 1]]) {   // (just the crisp line here: its glow is blurred in code below)
      g.lineWidth = width; g.globalAlpha = alpha;
      g.beginPath(); draw(); g.stroke();
    }
    g.restore();
  };
  const R = 29;   // (small enough in its cell that even the widest glow stays inside it: no bleeding into the next shape)
  cell(0, () => { for (let j = 0; j < 3; j++) { const a = -Math.PI / 2 + j * 2.094; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * R, Math.sin(a) * R + 6); } g.closePath(); });
  cell(1, () => { g.arc(0, 0, R * 0.82, 0, Math.PI * 2); });
  cell(2, () => { g.moveTo(-R, 8); g.bezierCurveTo(-R * 0.5, -R, -R * 0.1, R, R * 0.3, -6); g.bezierCurveTo(R * 0.55, -R * 0.6, R * 0.8, 0, R, -10); });
  cell(3, () => { g.moveTo(-R, -R * 0.3); g.lineTo(-R * 0.35, -R * 0.75); g.lineTo(-R * 0.1, R * 0.1); g.lineTo(R * 0.35, -R * 0.35); g.lineTo(R, R * 0.5); });
  cell(4, () => { for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + j * Math.PI / 5, r = j % 2 ? R * 0.42 : R; g[j ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); });
  cell(5, () => { g.rect(-R * 0.7, -R * 0.7, R * 1.4, R * 1.4); });
  cell(6, () => { g.moveTo(-R * 0.8, 0); g.lineTo(R * 0.8, 0); g.moveTo(0, -R * 0.8); g.lineTo(0, R * 0.8); });
  cell(7, () => { g.arc(0, 0, R * 0.32, 0, Math.PI * 2); g.fill(); });
  // The glow round each line, blurred here in code (Nate, Dec 12: the browser's own canvas blur can come out grainy on
  // some graphics cards, and the light show brightens that grain into speckled squares). Smooth on every machine.
  const W = c.width, H = c.height, px = g.getImageData(0, 0, W, H).data, line = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { const v = px[i * 4] / 255; line[i] = v < 0.03 ? 0 : v; }   // (drop any faint grain)
  const near = blur(line, W, H, 2.2), far = blur(line, W, H, 5.5), wide = blur(line, W, H, 9.5);
  const mask = new Float32Array(W * H), halo = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    mask[i] = Math.min(1, line[i] + near[i] * 1.5 + far[i] * 1.2);   // (a crisp line, a close glow, a soft glow)
    halo[i] = Math.min(1, wide[i] * 3.2 + far[i] * 1.2);             // (Glowing: the wide halo)
  }
  return { sheet: maskTex(mask, W, H), halo: maskTex(halo, W, H) };
}
function blur(src, W, H, sigma) {   // (a smooth gaussian blur, across then down)
  const r = Math.ceil(sigma * 3), k = [];
  let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sigma * sigma)); k.push(v); sum += v; }
  for (let i = 0; i < k.length; i++) k[i] /= sum;
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0; for (let i = -r; i <= r; i++) { const xx = x + i; if (xx >= 0 && xx < W) a += src[y * W + xx] * k[i + r]; }
    tmp[y * W + x] = a;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0; for (let i = -r; i <= r; i++) { const yy = y + i; if (yy >= 0 && yy < H) a += tmp[yy * W + x] * k[i + r]; }
    out[y * W + x] = a;
  }
  return out;
}
function maskTex(f, W, H) {   // (a mask texture, rows turned over so it reads like the canvas did)
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = Math.round(f[(H - 1 - y) * W + x] * 255), o = (y * W + x) * 4;
    d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace;   // (a mask: how bright, not a color)
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

// ---------- The even pattern over a w by h surface (centered on its middle) ----------
// gives back [x, y, layer, kind, turn, seed] for every shape of all three layers
function pattern(w, h, keep = () => true) {
  const n = Math.max(2, Math.round(w / SPACING)), dx = w / n;              // (columns, fitted exactly to the width)
  const m = Math.max(1, Math.round(h / (SPACING * 0.866))), dy = h / m;    // (rows, fitted exactly to the height)
  const L = -w / 2, B = -h / 2, out = [];
  const hash = (a, b, c) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v); };
  const add = (x, y, layer, kind, turn, i, j) => { if (keep(x, y)) out.push([x, y, layer, kind, turn, hash(i, j, layer)]); };
  for (let j = 0; j < m; j++) {
    const y = B + dy * (j + 0.5), odd = j % 2 === 1;
    // layer 1: even rows have n shapes, odd rows n - 1 set in between (staggered)
    const c1 = odd ? n - 1 : n;
    for (let i = 0; i < c1; i++) {
      const x = L + dx * (odd ? i + 1 : i + 0.5);
      add(x, y, 0, (i + 2 * j) % 6, odd ? Math.PI : 0, i, j);
    }
    // layer 2: halfway between each pair of neighbors in the row
    for (let i = 0; i < c1 - 1; i++) {
      const x = L + dx * (odd ? i + 1.5 : i + 1);
      add(x, y, 1, (i + 2 * j + 3) % 6, (i % 2 ? -1 : 1) * Math.PI / 4, i, j);
    }
    // layer 3: between this row and the next, in the gaps between the staggered shapes
    if (j < m - 1) for (let k = 0; k < n - 1; k++) add(L + dx * (k + 1), y + dy / 2, 2, (k + j + 1) % 6, (k % 2 ? 1 : -1) * Math.PI / 6, k, j);
  }
  return out;
}

const VERT = `
  attribute vec2 aAt; attribute float aSeed; attribute float aKind; attribute float aLayer; attribute float aTurn;
  uniform float uTime, uSize, uOff, uLayers, uDrift, uMotion; uniform vec2 uWH; uniform vec4 uKeep[${KEEPS}];
  varying vec2 vUv; varying vec3 vCenter; varying float vSeed; varying float vKind; varying float vLayer; varying float vFade;
  void main() {
    vUv = uv; vSeed = aSeed; vKind = aKind; vLayer = aLayer;
    // how the shapes move (the Movement switch; uDrift is the show's own clock, held while Off)
    int mo = int(uMotion + 0.5);
    float dk = uDrift, sd = aSeed * 6.2832, grow = 1.0, born = 1.0;
    vec2 at = aAt;
    if (mo == 1) {   // Drift: each layer slides across the surface its own way, wrapping round at the edges
      vec2 v = aLayer < 0.5 ? vec2(${DRIFT[0].join(', ')}) : aLayer < 1.5 ? vec2(${DRIFT[1].join(', ')}) : vec2(${DRIFT[2].join(', ')});
      at = mod(aAt + uWH * 0.5 + v * dk, uWH) - uWH * 0.5;
    } else if (mo == 3) {   // Orbit: each circles its own spot, neighbors the other way round
      float od = aSeed < 0.5 ? 1.0 : -1.0;
      at += 0.14 * vec2(cos(dk * 0.9 * od + sd), sin(dk * 0.9 * od + sd));
    } else if (mo == 4) {   // Spread: pouring out from the middle of the surface, growing as they go, new ones from the middle
      float far = length(uWH * 0.5), r0 = length(aAt);
      vec2 dirv = r0 > 0.001 ? aAt / r0 : vec2(cos(sd), sin(sd));
      float r = mod(r0 + dk * 0.22, far);
      at = dirv * r;
      grow = 0.45 + 0.9 * r / far;
      born = smoothstep(0.0, 0.5, r);   // (new ones fade in at the middle)
    } else if (mo == 5) {   // Float: a slow wave rolling across the surface
      at.y += 0.13 * sin(dk * 1.3 - aAt.x * 0.8 + aLayer * 1.7);
    } else if (mo == 6) {   // Wander: each its own lazy path, coming back round
      at += vec2(0.2 * sin(dk * 0.37 + sd * 3.1) + 0.08 * sin(dk * 0.91 + sd * 7.3), 0.17 * cos(dk * 0.29 + sd * 5.7) + 0.07 * cos(dk * 0.83 + sd * 2.3));
    }
    vec2 edge = uWH * 0.5 - abs(at);
    vFade = smoothstep(0.0, 0.3, min(edge.x, edge.y)) * born;
    for (int i = 0; i < ${KEEPS}; i++) {   // (and away round the spots left clear)
      vec4 k = uKeep[i];
      if (k.z <= 0.0) continue;
      vec2 d = abs(at - k.xy) - k.zw;
      vFade *= smoothstep(0.0, 0.25, max(d.x, d.y));
    }
    vCenter = (modelMatrix * vec4(at, 0.0, 1.0)).xyz;
    if (aLayer > uLayers - 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // (a layer that's switched off)
    // turning: Spin spins each one in place (neighbors the other way); Drift and Float sway every shape of a layer
    // together (each layer the other way); the rest hold their turn
    float dir = mod(aLayer, 2.0) < 0.5 ? 1.0 : -1.0;
    float spin = aTurn;
    if (mo == 2) spin += (aSeed < 0.5 ? 1.0 : -1.0) * dk * (0.8 + 0.5 * aSeed);
    else if (mo == 1 || mo == 5) spin += (1.0 - uOff) * dir * 0.3 * sin(dk * 0.7 + aLayer * 2.094);
    float c = cos(spin), s = sin(spin);
    float k = aLayer < 0.5 ? ${LAYER_K[0].toFixed(2)} : aLayer < 1.5 ? ${LAYER_K[1].toFixed(2)} : ${LAYER_K[2].toFixed(2)};
    vec2 p = mat2(c, s, -s, c) * position.xy * uSize * k * grow;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at + p, 0.0, 1.0);
  }`;
const FRAG = `
  uniform sampler2D uSheet, uHalo; uniform vec3 uColor; uniform float uBright, uGlow; uniform float uTime, uOff, uShape, uMove, uFloor, uRH, uHX, uHZ;
  uniform vec4 uSteps[${STEPS}];
  varying vec2 vUv; varying vec3 vCenter; varying float vSeed; varying float vKind; varying float vLayer; varying float vFade;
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
    // (how fast the picture changes across this pixel, held small: at a slant, the floor and ceiling would otherwise
    // smear each shape sideways into its neighbors on the sheet)
    vec2 gx = dFdx(vUv) * vec2(0.25, 0.5), gy = dFdy(vUv) * vec2(0.25, 0.5);
    float lx = length(gx), ly = length(gy);
    gx *= min(1.0, 0.005 / max(lx, 1e-6)); gy *= min(1.0, 0.005 / max(ly, 1e-6));
    // which shape: Retro mixes six, the others are one each (every layer)
    if (vFade < 0.01) discard;
    // (the kind is rounded first: passed from corner to corner across the shape, a whole number like 3 can arrive as
    //  2.9999 on some pixels and 3.0001 on others, and those pixels would show bits of the wrong shape: the speckles)
    int set = int(uShape + 0.5);
    float kind = floor(vKind + 0.5);
    float cell = set == 0 ? (kind < 0.5 ? 0.0 : kind < 1.5 ? 1.0 : kind < 2.5 ? 2.0 : kind < 3.5 ? 3.0 : kind < 4.5 ? 5.0 : 6.0)
               : set == 1 ? 4.0 : set == 2 ? 3.0 : set == 3 ? 1.0 : set == 4 ? 7.0 : 2.0;
    vec2 at = vec2(mod(cell, 4.0), 1.0 - floor(cell / 4.0)) * vec2(0.25, 0.5);
    vec2 suv = at + vUv * vec2(0.25, 0.5);
    float mask = textureGrad(uSheet, suv, gx, gy).r + textureGrad(uHalo, suv, gx, gy).r * uGlow * 1.4;   // (Glowing: a soft halo spreads round the line)
    mask = max(mask - 0.012, 0.0);   // (the faintest edge of the glow falls cleanly to black)
    if (mask < 0.01) discard;
    vec3 c;
    if (uOff > 0.5) {
      // Off: each shape its own hot color, dim and still, lit up where people step (on the floor)
      vec3 own = hue(fract(vKind / 6.0 + vLayer * 0.37)) * 0.85 + 0.15;   // (each kind its own hot color, in the pattern)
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
      c = uColor * (0.1 + 1.15 * field(vCenter, t));
    }
    float lb = vLayer < 0.5 ? ${LAYER_B[0].toFixed(2)} : vLayer < 1.5 ? ${LAYER_B[1].toFixed(2)} : ${LAYER_B[2].toFixed(2)};
    gl_FragColor = vec4(c * mask * lb * uBright * vFade, 1.0);
  }`;

export function makeLightShow({ HX, HZ, RH, PANEL, keepOut = [] }) {
  const group = new THREE.Group();
  const { sheet, halo } = shapeSheet();   // (the shapes with their glow, and the wide halo for Glowing)
  const steps = Array.from({ length: STEPS }, () => new THREE.Vector4(0, 0, 0, -1));
  let stepAt = 0;
  const shared = {
    uSheet: { value: sheet }, uColor: { value: new THREE.Color(0xff2fa8) }, uTime: { value: 0 }, uOff: { value: 0 },
    uShape: { value: 0 }, uMove: { value: 0 }, uSize: { value: SIZE_M[1] }, uLayers: { value: 2 }, uBright: { value: BRIGHT_K[1] }, uHalo: { value: halo }, uGlow: { value: GLOW_K[1] }, uRH: { value: RH }, uHX: { value: HX }, uHZ: { value: HZ },
    uSteps: { value: steps }, uDrift: { value: 0 }, uMotion: { value: 1 }
  };
  let speed = SPEED_K[1], clock = 0, drift = 0, lastT = null;
  const mats = [];
  // one surface: the even pattern over a w by h rectangle, its mesh turned and placed in the room
  function surface(w, h, place, isFloor, keeps = []) {
    const pts = pattern(w, h);
    const kv = Array.from({ length: KEEPS }, (_, i) => keeps[i] ? new THREE.Vector4(...keeps[i]) : new THREE.Vector4(0, 0, 0, 0));
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    const attr = (k, size) => new THREE.InstancedBufferAttribute(new Float32Array(size === 2 ? pts.flatMap(p => [p[0], p[1]]) : pts.map(p => p[k])), size);
    geo.setAttribute('aAt', attr(0, 2));
    geo.setAttribute('aLayer', attr(2, 1));
    geo.setAttribute('aKind', attr(3, 1));
    geo.setAttribute('aTurn', attr(4, 1));
    geo.setAttribute('aSeed', attr(5, 1));
    geo.instanceCount = pts.length;
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uFloor: { value: isFloor ? 1 : 0 }, uWH: { value: new THREE.Vector2(w, h) }, uKeep: { value: kv } }, vertexShader: VERT, fragmentShader: FRAG,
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
  surface(HX * 2 - 0.3, HZ * 2 - 0.3, m => { m.rotation.x = -Math.PI / 2; m.position.y = UP; }, true);
  // the ceiling (the same pattern, so the room is one piece)
  surface(HX * 2 - 0.3, HZ * 2 - 0.3, m => { m.rotation.x = Math.PI / 2; m.position.y = RH - UP; }, false);
  // the four walls, above the black panels and below the top neon
  const wallH = RH - PANEL - 0.35, wallY = PANEL + 0.12 + wallH / 2;
  const WALLS = [
    { x: 0, z: -HZ, ry: 0, len: HX * 2 },
    { x: 0, z: HZ, ry: Math.PI, len: HX * 2, back: true },
    { x: -HX, z: 0, ry: Math.PI / 2, len: HZ * 2 },
    { x: HX, z: 0, ry: -Math.PI / 2, len: HZ * 2 }
  ];
  for (const w of WALLS) {
    // (on the back wall, the portal home, its name and the switches are left clear: keepOut is in that wall's own
    // left-right, facing it from inside the room)
    const keep = w.back ? keepOut.map(k => [-k.x, k.y - wallY, k.w / 2 + 0.12, k.h / 2 + 0.12]) : [];   // ([x, y, half width, half height] on the wall)
    surface(w.len - 0.3, wallH, m => {
      m.rotation.y = w.ry;
      const inward = new THREE.Vector3(Math.sin(w.ry), 0, Math.cos(w.ry));
      m.position.set(w.x, wallY, w.z).addScaledVector(inward, UP + 0.004);
    }, false, keep);
  }

  return {
    group,
    set({ off, shape, size, move, motion, speed: sp, layers, bright } = {}) {
      if (motion != null) shared.uMotion.value = motion;
      if (bright != null) { shared.uBright.value = BRIGHT_K[bright] ?? BRIGHT_K[1]; shared.uGlow.value = GLOW_K[bright] ?? 0; }
      if (layers != null) shared.uLayers.value = (layers | 0) + 1;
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
      const dt = Math.min(0.1, t - lastT);
      clock += dt * speed; lastT = t;
      if (!shared.uOff.value) drift += dt * speed;   // (the layers hold still while Off)
      shared.uTime.value = clock; shared.uDrift.value = drift;
    }
  };
}
// >>>>> END OF FILE: Studio/rooms/arcade/lightshow.js (file 1 of 3, 349 lines) <<<<<