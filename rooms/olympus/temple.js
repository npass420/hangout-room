// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/temple.js <<<<<
// The Olympus garden's temple: a big white and gold marble hall standing in water, high above the clouds.
//   - 24 m square, 7 m up to a coffered marble ceiling with gold ribs and a round opening to the sky (an oculus) right
//     over the game table, its rim gold, with the sun shining down through it.
//   - The whole floor is one shallow pool you can wade into (deep teal, rich purple petals drifting on it, teal crystal
//     lights set into its bottom), except the raised marble platform in the middle (the table and thrones) and the
//     marble path from where you come in (the back wall) to the platform. A submerged step runs round both.
//   - Three sides are open arcades: five tall round arches each, marble columns with gold capitals, and a marble
//     balustrade across every arch with a teal crystal jewel at its middle. Beyond: open sky and a sea of clouds below.
//     (Later, paths lead out over the water to balconies with the views, one by one.)
//   - The back wall is solid marble with gold bands, a gold arch framing the path's end, the 8 ball button and the light
//     switch.
//   - Four tall gold stands with glowing teal crystal orbs at the platform's corners.
// Nate's Kindroid tiles (textures/, see ASSETS.md): marble a (the polished floor: platform, path, pool bottom, laid as
// 1.6 m tiles, each turned and flipped its own way, gold seams between), marble b (columns, arcades, balustrades),
// marble c (the back wall and ceiling), the teal crystal (the orbs, jewels and pool lights). Their gold veins are real
// gold (the _mr pictures: green how rough, blue where the gold is).
//   buildTemple()  gives back {
//     group      everything (add it to the scene)
//     HALF, INNER, TOP  half the room's width (12), the walls' inner faces (11.2), the ceiling height (7)
//     ready      a promise: the floor pictures are in
//     depthAt(x, z)   how far down your feet are standing there (0 on the platform and path, in the pool 0.45)
//     waterY     the water's surface height
//     blockers   [{ x, z, r }] columns and stands to walk round
//     fx         the moving things (water, petals, ripples), hidden while reflections are taken
//     floorMats  the materials that take the room's reflections
//     snap()     take the room's reflections (call after the pictures land)
//     update(dt, t, walkers)   every frame: water, petals, the orbs' flicker, and ripples round anyone wading
//                ({ id, x, z, run, air })
//     land(x, z) someone landed a jump there: a big splash if it's water
//     PATH, PLAT the path's half width and the platform's half size
//     SKY        the sky's color (the background while the room is up)
//   }
// =====================================================================================================================
import * as THREE from 'three';
import { renderer, scene, PHONE } from '../../shared/core.js';
import { make } from '../../shared/materials.js';

// ---------- Sizes (meters) ----------
const HALF = 12;                 // half the room's width and depth
const TOP = 7;                   // the ceiling's underside
const POOL_Y = -0.45;            // the pool's bottom
const WATER_Y = -0.12;           // the water's surface
const STEP_Y = -0.22;            // the submerged step round the platform and path (under the water)
const STEP_W = 0.38;             // how far the step reaches out
const PLAT = 3.2;                // the platform's half size (6.4 m square)
const PATH = 1.6;                // the path's half width (3.2 m)
const WALL_T = 0.8;              // the walls' thickness
const INNER = HALF - WALL_T;     // the walls' inner faces (the hall inside is 22.4 m square)
const BAYS = 5;                  // arches per open side (an odd number: one straight ahead)
const BAY = INNER * 2 / BAYS;    // 4.16 m from column to column
const COL_R = 0.38;              // the columns' radius
const ARCH_SPRING = 3.9;         // where the arches start curving
const OPEN_W = BAY - 0.9;        // each arch's opening
const OCULUS = 2.8;              // the ceiling's round opening, its radius
const RAIL_H = 0.95;             // the balustrade's height
const TILE_SPAN = 6.4;           // one copy of the floor picture (4 by 4 tiles of 1.6 m)
const MARBLE_SPAN = 3.2;         // one copy of the marble picture on walls and columns
const TEAL = 0x12b5ad;           // rich deep teal (never turquoise)
const PURPLE = 0x5b1a9e;         // rich deep amethyst

// ---------- Pictures ----------
const loader = new THREE.TextureLoader();
function picture(file, color = true) {
  const t = loader.load(new URL(file, import.meta.url).href);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;   // (mirrored where it repeats, so no seams)
  t.anisotropy = 8;
  return t;
}
function image(file) {
  return new Promise(res => {
    const i = new Image();
    i.onload = () => res(i); i.onerror = () => res(null);
    i.src = new URL(file, import.meta.url).href;
  });
}

// ---------- Marble with real gold veins ----------
function marble(name, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    map: picture(`textures/olympus_marble_${name}.jpg`),
    roughnessMap: picture(`textures/olympus_marble_${name}_mr.jpg`, false), roughness: 1,
    metalnessMap: picture(`textures/olympus_marble_${name}_mr.jpg`, false), metalness: 1,
    clearcoat: 0.7, clearcoatRoughness: 0.05,
    color: new THREE.Color(0.98, 0.99, 1.02), ...extra
  });
}
const wallMarble = marble('c');                 // the back wall and the ceiling (the web of gold veins)
const colMarble = marble('b');                  // columns, arcades, balustrades (blue grey clouds, one bold vein)
const gold = make('Gold, polished');
const goldSoft = new THREE.MeshPhysicalMaterial({ color: 0xe0ad48, metalness: 1, roughness: 0.3 });   // (the ribs, a little softer)

// The floor: the floor tile laid 4 by 4, each tile turned and flipped its own way, thin gold seams between, so its
// veins never line up into a pattern. Drawn once the pictures land (white stone until then).
const floorMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f2ee, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.04 });
const ready = Promise.all([image('textures/olympus_marble_a.jpg'), image('textures/olympus_marble_a_mr.jpg')]).then(([img, mr]) => {
  if (!img || !mr) { floorMat.roughness = 0.15; floorMat.metalness = 0; return; }
  const SZ = PHONE ? 1024 : 2048, N = 4, T = SZ / N;
  const cm = document.createElement('canvas'), cr = document.createElement('canvas');
  cm.width = cm.height = cr.width = cr.height = SZ;
  const gm = cm.getContext('2d'), gr = cr.getContext('2d');
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const turn = Math.floor(rand() * 4), flip = rand() < 0.5;
    for (const [g, src] of [[gm, img], [gr, mr]]) {
      g.save();
      g.translate(i * T + T / 2, j * T + T / 2);
      g.rotate(turn * Math.PI / 2);
      if (flip) g.scale(-1, 1);
      g.drawImage(src, -T / 2, -T / 2, T, T);
      g.restore();
    }
  }
  const lw = Math.max(3, SZ / 400);
  for (let i = 0; i <= N; i++) {   // the seams: a soft groove with a thin gold line in it (real gold in the mr picture)
    const p = Math.round(i * T);
    gm.fillStyle = 'rgba(60,45,20,0.35)';
    gm.fillRect(p - lw, 0, lw * 2, SZ); gm.fillRect(0, p - lw, SZ, lw * 2);
    gm.fillStyle = 'rgb(214,170,78)';
    gm.fillRect(p - lw / 2, 0, lw, SZ); gm.fillRect(0, p - lw / 2, SZ, lw);
    gr.fillStyle = 'rgb(0,70,255)';
    gr.fillRect(p - lw / 2, 0, lw, SZ); gr.fillRect(0, p - lw / 2, SZ, lw);
  }
  const tex = (c, color) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const mrTex = tex(cr, false);
  floorMat.map = tex(cm, true); floorMat.roughnessMap = mrTex; floorMat.metalnessMap = mrTex;
  floorMat.color.setRGB(0.98, 0.99, 1.02);
  floorMat.needsUpdate = true;
});

// ---------- Laying the pictures on by place ----------
// Every vertex gets its picture position from where it is in the room, flat on whichever way its face points, so the
// stone runs on from piece to piece at one size instead of being squashed onto each part.
function byPlace(geo, span) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / span; uv[i * 2 + 1] = v / span;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
// A piece's shape moved into its place in the room (baked in, so byPlace sees where it really is)
function placed(geo, x, y, z, ry = 0) {
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z);
  return geo;
}
function mesh(geo, mat, group, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = true;
  group.add(m);
  return m;
}
function boxAt(w, h, d, x, y, z, mat, group, span = MARBLE_SPAN, cast = true) {
  const g = placed(new THREE.BoxGeometry(w, h, d), x, y, z);
  return mesh(mat === gold || mat === goldSoft ? g : byPlace(g, span), mat, group, cast);
}

// ---------- The tileable ripple picture for the water (gentle waves, drawn in code) ----------
function waterNormals() {
  const S = PHONE ? 128 : 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const waves = [[1, 2, 0.3], [3, -1, 1.7], [2, 5, 4.1], [-4, 3, 2.2], [6, 1, 5.3], [1, -7, 0.9], [8, 6, 3.3]];
  const h = (x, y) => { let s = 0; for (const [a, b, ph] of waves) s += Math.sin((a * x + b * y) / S * Math.PI * 2 + ph) / Math.hypot(a, b); return s; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1);
    const i = (y * S + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9);
  return t;
}

// ---------- The sky: deep blue overhead, bright at the horizon, the sun's glow, and a sea of clouds far below ----------
const SUN_DIR = new THREE.Vector3(0.16, 1, -0.24).normalize();   // (high: the sun shines down through the oculus onto the table)
function makeSky(group) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(84, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR } },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; uniform vec3 uSun;
      void main() {
        float h = vDir.y;
        vec3 top = vec3(0.13, 0.36, 0.78), mid = vec3(0.45, 0.68, 0.93), hor = vec3(0.9, 0.95, 1.0), low = vec3(0.82, 0.86, 0.93);
        vec3 c = h > 0.0 ? mix(hor, mix(mid, top, smoothstep(0.25, 0.9, h)), smoothstep(0.0, 0.25, h)) : mix(hor, low, smoothstep(0.0, -0.3, h));
        float s = max(dot(vDir, uSun), 0.0);
        c += vec3(1.0, 0.92, 0.75) * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(c, 1.0);
      }`
  }));
  sky.renderOrder = -10;
  group.add(sky);
  // The clouds: soft billows drawn in code on a wide disc far below, fading into the haze at its edge
  const S = PHONE ? 512 : 1024, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const R = 64, grid = Array.from({ length: R * R }, (_, i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); });
  const val = (x, y) => {   // (smooth noise that wraps round, so the picture tiles)
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => grid[((b % R + R) % R) * R + ((a % R + R) % R)];
    return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let n = 0, amp = 0.5, f = 4 / S * 1;
    for (let o = 0; o < 5; o++) { n += val(x * f * (R / 4) / 4 * (1 << o), y * f * (R / 4) / 4 * (1 << o)) * amp; amp *= 0.5; }
    const puff = Math.min(1, Math.max(0, (n - 0.32) * 2.4));
    const shade = 0.78 + 0.22 * Math.min(1, Math.max(0, (n - 0.45) * 3));
    const i = (y * S + x) * 4;
    d[i] = 205 * shade + 50 * puff; d[i + 1] = 215 * shade + 40 * puff; d[i + 2] = 232 * shade + 23 * puff; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const cloudTex = new THREE.CanvasTexture(c);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
  cloudTex.repeat.set(3, 3);
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTex: { value: cloudTex }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying float vR; void main() { vUv = uv; vR = length(position.xy) / 78.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying float vR; uniform sampler2D uTex; uniform float uT;
      void main() {
        vec3 c = texture2D(uTex, vUv * 3.0 + vec2(uT * 0.004, uT * 0.0015)).rgb;
        vec3 haze = vec3(0.9, 0.95, 1.0);
        gl_FragColor = vec4(mix(c, haze, smoothstep(0.35, 1.0, vR)), 1.0 - smoothstep(0.9, 1.0, vR));
        #include <colorspace_fragment>
      }`
  });
  const clouds = new THREE.Mesh(new THREE.CircleGeometry(78, 64), cloudMat);
  clouds.rotation.x = -Math.PI / 2; clouds.position.y = -16;
  clouds.renderOrder = -9;
  group.add(clouds);
  return cloudMat;
}

// ---------- Glowing teal crystal orbs (the corner stands, the balustrade jewels): lit from inside like a candle ----------
// Each orb: a bright core, the teal crystal shell around it glowing with the crystal's own cracks and sparkles, and a
// soft halo of light round it. They flicker softly like candles, each its own way (its own speeds and moments).
const crystalTex = picture('textures/olympus_crystal_teal.jpg');
const padMat = new THREE.MeshPhysicalMaterial({ map: crystalTex, color: 0x9fe6e0, emissive: TEAL, emissiveMap: crystalTex, emissiveIntensity: 3.2,
  roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 });   // (the pool's lights, set in its bottom)
const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 1.6, 1.5), toneMapped: false });
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 0.9], [0.18, 0.55], [0.4, 0.2], [0.7, 0.05], [1, 0]]) grd.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const flames = [];   // every orb's flicker: { shell, halo, light, base, a, b, c }
function orb(r, light = null) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 20, 14), coreMat);
  const shellMat = new THREE.MeshPhysicalMaterial({ map: crystalTex, color: 0x8fe0da, emissive: TEAL, emissiveMap: crystalTex, emissiveIntensity: 2.6,
    roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.78, depthWrite: false });
  const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), shellMat);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: TEAL, transparent: true, opacity: 0.8, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false }));
  halo.scale.setScalar(r * 7);
  g.add(core, shell, halo);
  if (light) g.add(light);
  flames.push({ shell: shellMat, halo: halo.material, light, base: light ? light.intensity : 0,
    a: 5 + Math.random() * 4, b: 11 + Math.random() * 6, c: 19 + Math.random() * 9, ph: Math.random() * 100 });
  return g;
}
function flicker(t) {   // (soft, uneven, never all together: three wobbles at odd speeds, plus a rare little dip)
  for (const f of flames) {
    const u = t + f.ph;
    let k = 0.86 + 0.07 * Math.sin(u * f.a) + 0.045 * Math.sin(u * f.b + 1.3) + 0.03 * Math.sin(u * f.c + 2.1);
    k -= 0.08 * Math.max(0, Math.sin(u * 0.37) - 0.93) * 14;   // (now and then, a gentle dip, like a draft)
    f.shell.emissiveIntensity = 2.6 * k;
    f.halo.opacity = 0.8 * k * k;
    if (f.light) f.light.intensity = f.base * k * k;
  }
}

// =====================================================================================================================
export function buildTemple() {
  const group = new THREE.Group(), fx = new THREE.Group();
  group.add(fx);
  const blockers = [];
  const floors = [];   // (what you can click to walk to)

  // ----- The platform and the path, with the submerged step round them -----
  const platTop = boxAt(PLAT * 2, -POOL_Y, PLAT * 2, 0, POOL_Y / 2, 0, floorMat, group, TILE_SPAN, false);
  const pathLen = INNER - PLAT;
  const pathTop = boxAt(PATH * 2, -POOL_Y, pathLen, 0, POOL_Y / 2, PLAT + pathLen / 2, floorMat, group, TILE_SPAN, false);
  floors.push(platTop, pathTop);
  boxAt((PLAT + STEP_W) * 2, STEP_Y - POOL_Y, (PLAT + STEP_W) * 2, 0, (POOL_Y + STEP_Y) / 2, 0, floorMat, group, TILE_SPAN, false);
  boxAt((PATH + STEP_W) * 2, STEP_Y - POOL_Y, pathLen, 0, (POOL_Y + STEP_Y) / 2, PLAT + pathLen / 2, floorMat, group, TILE_SPAN, false);
  // a gold edge round the platform's top and along the path, flush with the stone
  const E = 0.05;
  for (const [w, d, x, z] of [[PLAT * 2 + E, E, 0, -PLAT], [E, PLAT * 2 + E, -PLAT, 0], [E, PLAT * 2 + E, PLAT, 0],
                              [PLAT - PATH, E, -(PLAT + PATH) / 2, PLAT], [PLAT - PATH, E, (PLAT + PATH) / 2, PLAT],
                              [E, pathLen, -PATH, PLAT + pathLen / 2], [E, pathLen, PATH, PLAT + pathLen / 2]]) {
    boxAt(w, 0.03, d, x, -0.012, z, gold, group, 1, false);
  }

  // ----- The pool: its bottom (the same polished floor, seen through the water), and the water -----
  const bottom = new THREE.Mesh(byPlace(placed(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), 0, POOL_Y, 0), TILE_SPAN), floorMat);
  bottom.receiveShadow = true;
  group.add(bottom);
  const normals = waterNormals();
  // (rich deep teal: thick enough that the sky's reflection doesn't wash it pale)
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x07625f, emissive: 0x045a56, emissiveIntensity: 0.8,
    transparent: true, opacity: 0.82, roughness: 0.05, metalness: 0, normalMap: normals, normalScale: new THREE.Vector2(0.2, 0.2),
    envMapIntensity: 0.55, depthWrite: false });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), waterMat);
  water.position.y = WATER_Y;
  water.receiveShadow = true;
  fx.add(water);
  floors.push(water);
  // the teal crystal lights set into the pool's bottom, in rows between the columns
  const lightSpots = [];
  for (let x = -9.6; x <= 9.61; x += 4.8) for (let z = -9.6; z <= 9.61; z += 4.8) {
    if (Math.abs(x) < PLAT + 1 && Math.abs(z) < PLAT + 1) continue;          // (not under the platform)
    if (Math.abs(x) < PATH + 1 && z > 0) continue;                          // (or the path)
    lightSpots.push([x, z]);
  }
  const padGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.04, 40);
  const rimGeo = new THREE.TorusGeometry(0.31, 0.025, 10, 48).rotateX(Math.PI / 2);
  for (const [x, z] of lightSpots) {
    const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(x, POOL_Y + 0.02, z); group.add(pad);
    const rim = new THREE.Mesh(rimGeo, gold); rim.position.set(x, POOL_Y + 0.03, z); group.add(rim);
  }
  const poolLights = PHONE ? [[-9.6, -9.6], [9.6, -9.6]] : [[-9.6, -9.6], [9.6, -9.6], [-9.6, 4.8], [9.6, 4.8]];
  for (const [x, z] of poolLights) {
    const l = new THREE.PointLight(TEAL, 22, 9, 1.6);
    l.position.set(x, POOL_Y + 0.25, z);
    group.add(l);
  }

  // ----- The three open arcades: a marble wall with five tall round arches, on the far, left and right sides -----
  const archShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-HALF, POOL_Y); s.lineTo(HALF, POOL_Y); s.lineTo(HALF, TOP); s.lineTo(-HALF, TOP); s.lineTo(-HALF, POOL_Y);
    for (let k = 0; k < BAYS; k++) {
      const cx = -INNER + BAY * (k + 0.5), r = OPEN_W / 2;
      const h = new THREE.Path();
      h.moveTo(cx - r, 0); h.lineTo(cx + r, 0); h.lineTo(cx + r, ARCH_SPRING);
      h.absarc(cx, ARCH_SPRING, r, 0, Math.PI, false);
      h.lineTo(cx - r, 0);
      s.holes.push(h);
    }
    return s;
  };
  // each side: [turn, where the outer face is]
  const SIDES = [[0, 'far'], [Math.PI / 2, 'left'], [-Math.PI / 2, 'right']];
  for (const [turn] of SIDES) {
    const geo = new THREE.ExtrudeGeometry(archShape(), { depth: WALL_T, bevelEnabled: false, curveSegments: 28 });
    geo.translate(0, 0, -HALF);      // (its outer face on the room's edge, its inner face 0.8 m in)
    geo.rotateY(turn);
    mesh(byPlace(geo, MARBLE_SPAN), colMarble, group);
  }
  // the back wall: solid marble
  boxAt(HALF * 2, TOP - POOL_Y, WALL_T, 0, (TOP + POOL_Y) / 2, HALF - WALL_T / 2, wallMarble, group);

  // ----- Columns in front of every pier, gold capitals and bases; one in each corner, standing in the water -----
  const colH = ARCH_SPRING + OPEN_W / 2 + 0.2;    // (up to the top of the arches)
  const IN = INNER - COL_R - 0.05;                // (the columns' middles, just in from the walls)
  const column = (x, z, from) => {
    const h = colH - from;
    const shaft = new THREE.CylinderGeometry(COL_R * 0.92, COL_R, h, 40, 1, true);
    { const uv = shaft.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (Math.PI * 2 * COL_R) / MARBLE_SPAN, uv.getY(i) * h / MARBLE_SPAN + x * 0.13); }
    const s = mesh(placed(shaft, x, from + h / 2, z), colMarble, group);
    s.userData.column = true;
    // the base: a square marble plinth and two gold rings
    boxAt(COL_R * 2.5, 0.26, COL_R * 2.5, x, from + 0.13, z, colMarble, group);
    for (const [y, r] of [[0.3, COL_R + 0.06], [0.4, COL_R + 0.02]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 12, 48).rotateX(Math.PI / 2), gold);
      ring.position.set(x, from + y, z); ring.castShadow = true; group.add(ring);
    }
    // the capital: a gold bell flaring out under a marble block
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(COL_R * 1.35, COL_R * 0.92, 0.34, 40), gold);
    bell.position.set(x, colH - 0.36, z); bell.castShadow = true; group.add(bell);
    const neck = new THREE.Mesh(new THREE.TorusGeometry(COL_R * 0.95, 0.04, 10, 40).rotateX(Math.PI / 2), gold);
    neck.position.set(x, colH - 0.55, z); group.add(neck);
    boxAt(COL_R * 3.2, 0.2, COL_R * 3.2, x, colH - 0.1, z, colMarble, group);
    blockers.push({ x, z, r: COL_R + 0.35 });
  };
  for (let k = 1; k < BAYS; k++) {
    const a = -INNER + BAY * k;
    column(a, -IN, POOL_Y);        // far side
    column(-IN, a, POOL_Y);        // left side
    column(IN, a, POOL_Y);         // right side
  }
  for (const [x, z] of [[-IN, -IN], [IN, -IN], [-IN, IN], [IN, IN]]) column(x, z, POOL_Y);   // the four corners

  // ----- A balustrade across every arch: a marble plinth, vase-turned balusters, a rail with a gold cap, and a teal
  // crystal jewel at its middle -----
  const balProfile = [[0.06, 0], [0.06, 0.05], [0.045, 0.08], [0.05, 0.16], [0.075, 0.3], [0.07, 0.42], [0.04, 0.55], [0.035, 0.6], [0.055, 0.63], [0.055, 0.68]];
  const balGeo = new THREE.LatheGeometry(balProfile.map(([r, y]) => new THREE.Vector2(r, y)), 20);
  const spots = [];
  const railAt = (turn) => {
    for (let k = 0; k < BAYS; k++) {
      const cx = -INNER + BAY * (k + 0.5), z = -HALF + WALL_T / 2;
      const put = (gx, gz) => { const v = new THREE.Vector3(gx, 0, gz).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); return v; };
      const mid = put(cx, z);
      const L = OPEN_W;
      const plinth = placed(new THREE.BoxGeometry(L, 0.14, 0.36), 0, 0.07, 0, turn); plinth.translate(mid.x, 0, mid.z);
      mesh(byPlace(plinth, MARBLE_SPAN), colMarble, group);
      const rail = placed(new THREE.BoxGeometry(L, 0.12, 0.34), 0, RAIL_H - 0.1, 0, turn); rail.translate(mid.x, 0, mid.z);
      mesh(byPlace(rail, MARBLE_SPAN), colMarble, group);
      const cap = placed(new THREE.BoxGeometry(L, 0.035, 0.36), 0, RAIL_H - 0.025, 0, turn); cap.translate(mid.x, 0, mid.z);
      mesh(cap, gold, group);
      const n = Math.floor(L / 0.27);
      for (let i = 0; i < n; i++) {
        if (Math.abs(i - (n - 1) / 2) < 0.6) continue;   // (the middle one makes room for the jewel's post)
        spots.push(put(cx - L / 2 + (i + 0.5) * (L / n), z));
      }
      // the jewel: a teal crystal orb in a gold cup on a marble post at the rail's middle
      const post = placed(new THREE.BoxGeometry(0.2, RAIL_H - 0.14, 0.24), mid.x, 0.14 + (RAIL_H - 0.14) / 2, mid.z);
      mesh(byPlace(post, MARBLE_SPAN), colMarble, group);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.08, 24), gold);
      cup.position.set(mid.x, RAIL_H + 0.04, mid.z); group.add(cup);
      const o = orb(0.085); o.position.set(mid.x, RAIL_H + 0.13, mid.z); group.add(o);   // (its halo lights the gold cap round it)
    }
  };
  for (const [turn] of SIDES) railAt(turn);
  const bal = new THREE.InstancedMesh(balGeo, colMarble, spots.length);
  { const m = new THREE.Matrix4(); spots.forEach((p, i) => { m.makeTranslation(p.x, 0.14, p.z); bal.setMatrixAt(i, m); }); }
  bal.castShadow = true; bal.receiveShadow = true;
  group.add(bal);
  // (balusters get cylinder-ish picture positions from their own shape: fine at this size)

  // ----- The ceiling: marble with a round opening to the sky over the table, gold ribs in a grid, gold bands -----
  const ceil = new THREE.Shape();
  ceil.moveTo(-HALF - WALL_T, -HALF - WALL_T); ceil.lineTo(HALF + WALL_T, -HALF - WALL_T); ceil.lineTo(HALF + WALL_T, HALF + WALL_T); ceil.lineTo(-HALF - WALL_T, HALF + WALL_T);
  const hole = new THREE.Path(); hole.absarc(0, 0, OCULUS, 0, Math.PI * 2, true); ceil.holes.push(hole);
  const ceilGeo = new THREE.ExtrudeGeometry(ceil, { depth: 0.45, bevelEnabled: false, curveSegments: 64 });
  ceilGeo.rotateX(Math.PI / 2); ceilGeo.translate(0, TOP + 0.45, 0);   // (its underside at the ceiling height)
  mesh(byPlace(ceilGeo, MARBLE_SPAN * 1.5), wallMarble, group);
  const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(OCULUS, 0.1, 16, 96).rotateX(Math.PI / 2), gold);
  oculusRim.position.y = TOP - 0.02; group.add(oculusRim);
  const oculusRim2 = new THREE.Mesh(new THREE.TorusGeometry(OCULUS + 0.35, 0.05, 12, 96).rotateX(Math.PI / 2), gold);
  oculusRim2.position.y = TOP - 0.01; group.add(oculusRim2);
  for (let k = 1; k < BAYS; k++) {   // the ribs, lined up with the columns; the inner ones stop at the opening
    const a = -INNER + BAY * k;
    if (Math.abs(a) > OCULUS) {
      boxAt(0.2, 0.24, INNER * 2, a, TOP - 0.12, 0, goldSoft, group, 1, false);
      boxAt(INNER * 2, 0.24, 0.2, 0, TOP - 0.12, a, goldSoft, group, 1, false);
    } else {
      const from = Math.sqrt(Math.max(0, (OCULUS + 0.3) ** 2 - a * a)), len = INNER - from;
      for (const sd of [-1, 1]) {
        boxAt(0.2, 0.24, len, a, TOP - 0.12, sd * (from + len / 2), goldSoft, group, 1, false);
        boxAt(len, 0.24, 0.2, sd * (from + len / 2), TOP - 0.12, a, goldSoft, group, 1, false);
      }
    }
  }
  // a gold band right round the hall just above the arches, and one along the back wall's foot
  const bandY = colH + 0.12;
  for (const [w, d, x, z] of [[INNER * 2, 0.06, 0, -INNER + 0.03], [0.06, INNER * 2, -INNER + 0.03, 0], [0.06, INNER * 2, INNER - 0.03, 0], [INNER * 2, 0.06, 0, INNER - 0.03]]) {
    boxAt(w, 0.14, d, x, bandY, z, gold, group, 1, false);
  }
  boxAt(INNER * 2, 0.1, 0.05, 0, 0.05, INNER - 0.025, gold, group, 1, false);

  // ----- The back wall: tall gold pilaster strips lined up with the columns, and a gold arch over the path's end -----
  for (let k = 1; k < BAYS; k++) boxAt(0.1, colH - 0.2, 0.05, -INNER + BAY * k, colH / 2, INNER - 0.025, gold, group, 1, false);
  {
    const ARCH_W = PATH + 0.15, ARCH_H = 3.4;
    for (const s of [-1, 1]) boxAt(0.16, ARCH_H, 0.08, s * ARCH_W, ARCH_H / 2, INNER - 0.04, gold, group, 1, false);
    const top = new THREE.Mesh(new THREE.TorusGeometry(ARCH_W, 0.08, 14, 64, Math.PI), gold);
    top.position.set(0, ARCH_H, INNER - 0.04); top.castShadow = false; group.add(top);
    // the panel inside the arch: the marble a step darker, like a door that's resting closed
    const panel = new THREE.Shape();
    panel.moveTo(-ARCH_W + 0.08, 0); panel.lineTo(ARCH_W - 0.08, 0); panel.lineTo(ARCH_W - 0.08, ARCH_H);
    panel.absarc(0, ARCH_H, ARCH_W - 0.08, 0, Math.PI, false); panel.lineTo(-ARCH_W + 0.08, 0);
    const pg = new THREE.ShapeGeometry(panel, 32); pg.rotateY(Math.PI); pg.translate(0, 0, INNER - 0.012);
    const pm = new THREE.Mesh(byPlace(pg, MARBLE_SPAN), new THREE.MeshPhysicalMaterial({ map: wallMarble.map, color: 0xb9b4ac, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }));
    group.add(pm);
  }

  // ----- Four tall gold stands at the platform's corners, each holding a glowing teal crystal orb -----
  const standProfile = [[0.26, 0], [0.26, 0.06], [0.2, 0.1], [0.08, 0.2], [0.05, 0.5], [0.07, 0.9], [0.045, 1.2], [0.05, 1.32], [0.16, 1.42], [0.18, 1.46]];
  const standGeo = new THREE.LatheGeometry(standProfile.map(([r, y]) => new THREE.Vector2(r, y)), 40);
  const SC = PLAT - 0.45;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const st = new THREE.Mesh(standGeo, gold); st.position.set(sx * SC, 0, sz * SC); st.castShadow = true; group.add(st);
    const o = orb(0.2, PHONE ? null : new THREE.PointLight(TEAL, 6, 4.5, 2));   // (its light on the gold stand and the floor round it)
    o.position.set(sx * SC, 1.62, sz * SC); group.add(o);
    blockers.push({ x: sx * SC, z: sz * SC, r: 0.5 });
  }

  // ----- Light: soft daylight everywhere, and the sun, high, shining down through the oculus -----
  // (these two belong to the scene itself, so the board still has light while the room steps away in a game)
  const hemi = new THREE.HemisphereLight(0xe4f0ff, 0xcab89a, 1.15);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
  sun.position.copy(SUN_DIR).multiplyScalar(40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(PHONE ? 1024 : 2048, PHONE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 10, far: 80 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);

  const cloudMat = makeSky(group);
  scene.background = new THREE.Color(0xdbe9f7);

  // ----- Petals: rich purple, drifting slowly on the water, bobbing a little -----
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, -0.04);
  petalShape.bezierCurveTo(0.034, -0.03, 0.04, 0.02, 0, 0.045);
  petalShape.bezierCurveTo(-0.04, 0.02, -0.034, -0.03, 0, -0.04);
  const petalGeo = new THREE.ShapeGeometry(petalShape, 8);
  petalGeo.rotateX(-Math.PI / 2);
  petalGeo.scale(1.9, 1, 1.9);   // (about 16 cm long: big enough to read from standing height)
  { const p = petalGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, (x * x * 3 + z * z * 1.2)); } petalGeo.computeVertexNormals(); }
  const petalMat = new THREE.MeshPhysicalMaterial({ color: PURPLE, roughness: 0.42, sheen: 0.8, sheenColor: new THREE.Color(0xb46cff), sheenRoughness: 0.4,
    emissive: 0x24063f, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const NP = PHONE ? 140 : 320;
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, NP);
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pState = [];
  let ps = 5;
  const prand = () => { ps = (ps * 16807) % 2147483647; return ps / 2147483647; };
  const inStone = (x, z, m = 0) => (Math.abs(x) < PLAT + STEP_W + m && Math.abs(z) < PLAT + STEP_W + m) || (Math.abs(x) < PATH + STEP_W + m && z > 0);
  const LIM = INNER - 0.15;
  for (let i = 0; i < NP; i++) {
    let x, z;
    do { x = (prand() * 2 - 1) * LIM; z = (prand() * 2 - 1) * LIM; } while (inStone(x, z, 0.1));
    const a = prand() * Math.PI * 2, sp = 0.02 + prand() * 0.04;
    pState.push({ x, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, kx: 0, kz: 0, rot: prand() * 6.28, spin: (prand() - 0.5) * 0.3, ph: prand() * 6.28, s: 0.75 + prand() * 0.6 });
  }
  fx.add(petals);

  // ----- Ripples and splashes round anyone wading -----
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xd8fffb, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const ripples = [];
  for (let i = 0; i < 28; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), rippleMat.clone());
    r.visible = false; r.position.y = WATER_Y + 0.004;
    fx.add(r); ripples.push({ m: r, t: 1 });
  }
  let rippleAt = 0;
  function ripple(x, z, size = 1) {
    const r = ripples[rippleAt]; rippleAt = (rippleAt + 1) % ripples.length;
    r.m.position.x = x; r.m.position.z = z; r.t = 0; r.size = size; r.m.visible = true;
  }
  const ND = PHONE ? 160 : 320, dropPos = new Float32Array(ND * 3), dropVel = new Float32Array(ND * 3), dropLife = new Float32Array(ND);
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0xe6fffc, size: 0.035, transparent: true, opacity: 0.85, depthWrite: false }));
  drops.frustumCulled = false;
  drops.raycast = () => {};   // (clicks pass through the drops)
  fx.add(drops);
  for (let i = 0; i < ND; i++) dropPos[i * 3 + 1] = -50;
  let dropAt = 0;
  function splash(x, z, n, power = 1) {
    for (let k = 0; k < n; k++) {
      const i = dropAt; dropAt = (dropAt + 1) % ND;
      const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random() * 0.6) * power;
      dropPos[i * 3] = x + Math.cos(a) * 0.12 * power; dropPos[i * 3 + 1] = WATER_Y + 0.02; dropPos[i * 3 + 2] = z + Math.sin(a) * 0.12 * power;
      dropVel[i * 3] = Math.cos(a) * s; dropVel[i * 3 + 1] = (1.2 + Math.random() * 1.1) * (0.6 + power * 0.4); dropVel[i * 3 + 2] = Math.sin(a) * s;
      dropLife[i] = 1;
    }
  }
  // Landing a jump in the water: a big splash, two rings, and the petals round it pushed away
  function land(x, z) {
    if (depthAt(x, z) <= 0) return;
    ripple(x, z, 2.6); ripple(x, z, 1.5); splash(x, z, PHONE ? 30 : 55, 2);
    for (const p of pState) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d < 2.2 && d > 0.01) { const k = (2.2 - d) * 0.55; p.kx += dx / d * k; p.kz += dz / d * k; }
    }
  }
  const lastSpot = {};

  // ----- Where you're standing -----
  function depthAt(x, z) {
    if (Math.abs(x) <= PLAT && Math.abs(z) <= PLAT) return 0;
    if (Math.abs(x) <= PATH && z >= 0) return 0;
    return -POOL_Y;
  }

  // ----- The room's reflections: a snapshot from above the path, of the hall and the sky -----
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(PHONE ? 128 : 256, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 150, cubeRT);
  cubeCam.position.set(0, 3.4, 7.5);
  scene.add(cubeCam);
  let env = null;
  function snap(hide = []) {
    const all = [fx, ...hide], was = all.map(o => o.visible);
    all.forEach(o => { o.visible = false; });
    const envWas = scene.environment; scene.environment = null;
    cubeCam.update(renderer, scene);
    scene.environment = envWas;
    all.forEach((o, i) => { o.visible = was[i]; });
    const next = pmrem.fromCubemap(cubeRT.texture);
    if (env) env.dispose();
    env = next;
    scene.environment = env.texture;
  }

  // ----- Every frame -----
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function update(dt, t, walkers = []) {
    normals.offset.set(t * 0.012, t * 0.007);
    flicker(t);
    cloudMat.uniforms.uT.value = t;
    // petals
    for (let i = 0; i < NP; i++) {
      const p = pState[i];
      p.x += (p.vx + p.kx) * dt; p.z += (p.vz + p.kz) * dt; p.rot += p.spin * dt;
      const fade = Math.exp(-dt * 1.4); p.kx *= fade; p.kz *= fade;   // (a push from a splash slows back down to the drift)
      if (Math.abs(p.x) > LIM) { p.vx = -p.vx; p.x = Math.sign(p.x) * LIM; }
      if (Math.abs(p.z) > LIM) { p.vz = -p.vz; p.z = Math.sign(p.z) * LIM; }
      if (inStone(p.x, p.z)) { p.x -= p.vx * dt * 2; p.z -= p.vz * dt * 2; p.vx = -p.vx; p.vz = -p.vz; }
      for (const w of walkers) {   // (people wading push the petals gently aside)
        const dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz);
        if (d < 0.45 && d > 0.001 && depthAt(w.x, w.z) > 0) { p.x += dx / d * (0.45 - d) * 0.5; p.z += dz / d * (0.45 - d) * 0.5; }
      }
      const bob = Math.sin(t * 1.3 + p.ph) * 0.004;
      e.set(Math.sin(t * 1.1 + p.ph) * 0.12, p.rot, Math.cos(t * 0.9 + p.ph) * 0.12);
      q.setFromEuler(e);
      v.set(p.x, WATER_Y + 0.006 + bob, p.z);
      sc.setScalar(p.s);
      m4.compose(v, q, sc);
      petals.setMatrixAt(i, m4);
    }
    petals.instanceMatrix.needsUpdate = true;
    // ripples where people wade: small for walking, spray and a wake for running (in the air: nothing till they land)
    for (const w of walkers) {
      const d = depthAt(w.x, w.z), last = lastSpot[w.id];
      if (d <= 0) { lastSpot[w.id] = null; continue; }
      if (w.air) continue;
      if (!last) { lastSpot[w.id] = { x: w.x, z: w.z }; ripple(w.x, w.z, 1.3); splash(w.x, w.z, 18); continue; }   // (stepping in: a splash)
      const stride = w.run ? 0.55 : 0.32;
      if (Math.hypot(w.x - last.x, w.z - last.z) > stride) {
        last.x = w.x; last.z = w.z;
        if (w.run) { ripple(w.x, w.z, 1.25); splash(w.x, w.z, PHONE ? 8 : 14, 1.4); }
        else { ripple(w.x, w.z, 0.9); splash(w.x, w.z, 5); }
      }
    }
    for (const r of ripples) {
      if (!r.m.visible) continue;
      r.t += dt / 1.6;
      if (r.t >= 1) { r.m.visible = false; continue; }
      const s = (0.12 + r.t * 0.85) * r.size;
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = (1 - r.t) * 0.5;
    }
    for (let i = 0; i < ND; i++) {
      if (dropLife[i] <= 0) continue;
      dropVel[i * 3 + 1] -= 9.8 * dt;
      dropPos[i * 3] += dropVel[i * 3] * dt; dropPos[i * 3 + 1] += dropVel[i * 3 + 1] * dt; dropPos[i * 3 + 2] += dropVel[i * 3 + 2] * dt;
      if (dropPos[i * 3 + 1] < WATER_Y) { dropLife[i] = 0; dropPos[i * 3 + 1] = -50; }
    }
    dropGeo.attributes.position.needsUpdate = true;
  }

  for (const f of [...floors, petals]) f.userData.floor = true;   // (a click on the water or a petal walks you there)
  return { group, fx, HALF, INNER, TOP, ready, depthAt, waterY: WATER_Y, blockers, snap, update, land, PATH, PLAT, SKY: 0xdbe9f7 };
}
// >>>>> END OF FILE: Haven/rooms/olympus/temple.js <<<<<
