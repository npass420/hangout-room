// =====================================================================================================================
// >>>>> START OF FILE: Studio/games/shooter/ship.js (file 3 of 3, 221 lines) <<<<<
// Star Shooter's ship (Nate, Dec 12: his Kindroid picture refs/ship.png for the look, his round drawing refs/ship_layout.png
// for the shape, refs/ship_barrel.png and refs/ship_thruster.png for the pods), built in code, both sides the same.
// It flies rounded end first (forward is -z).
//   - The hull: a big round egg of black mirror gloss, fuller at the front, a gold seam round its sides, an emerald
//     crystal canopy (shared/crystal.js) in a gold ring on top, the main engine glowing at its narrow back end.
//   - The front barrels: a short black pod on each shoulder, a gold collar, a glowing emerald muzzle ring at its front
//     (the shots fire from these).
//   - The back thrusters: a long pod on each back side, gold bands, a glowing emerald engine ring at its back round a
//     solid glowing face (Nate, Dec 14: no flame, and no seeing into the pod through the ring).
//   - Speed: small crystal wings grow off the thrusters (one speed power up), full wings with gold edges (two).
//   - Shield: emerald bubbles round the whole ship, shimmering: one layer for each hit it can still take (Nate, Dec 12:
//     1, 2 or 3 layers, one inside the next; a layer pops off when it's hit).
//   - The core: a small bright dot in the middle of the hull, where a hit counts (shown while flying slow).
//   PIECES, build(id, state)   for the Workshop: states Base, Speed 1, Speed 2, Shield (T steps them)
//   makeShip({ envMap })       for the game: { group, setWings(n), setShield(layers: 0..3, or true/false), setThrust(k), setCore(on), tick(dt, t) }
//                              meters: about 1 m long, 0.95 m wide; the group's middle is the hit spot
// =====================================================================================================================
import * as THREE from 'three';
import { crystalMaterial, tickCrystal } from '../../shared/crystal.js';

export const PIECES = { ship: { states: ['Base', 'Speed 1 (small wings)', 'Speed 2 (full wings)', 'Shield'] } };

const EMERALD = new THREE.Color(0x2dffa0);
const HL = 0.86, HW = 0.46, HH = 0.25;   // the hull: long, wide, tall

// an egg along z: u = -1 front .. 1 back, fuller toward the front
const eggR = u => Math.sqrt(Math.max(0, 1 - u * u)) * (1 - 0.16 * u);
function eggGeo(len, rad, u0 = -1, u1 = 1, n = 64, seg = 72) {   // (lathed round z; u0/u1 cut the ends open for rings)
  const pts = [];
  for (let i = 0; i <= n; i++) { const u = u1 - (u1 - u0) * i / n; pts.push(new THREE.Vector2(Math.max(rad * eggR(u), 1e-4), -u * len / 2)); }   // (bottom to top, so its faces point outward)
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateX(-Math.PI / 2);   // (the lathe's up becomes forward: -z)
  return g;
}
function glowTex(inner, outer) {   // a soft round glow, for engine and muzzle cores and the floor light
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.35, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeShip({ envMap = null } = {}) {
  const group = new THREE.Group();
  const black = new THREE.MeshPhysicalMaterial({ color: 0x050308, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMap, envMapIntensity: 0.8 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xe0ab48, metalness: 1, roughness: 0.2, envMap, envMapIntensity: 1.2, emissive: 0x3a2306, emissiveIntensity: 0.6 });
  const crystal = crystalMaterial({ look: 'emerald', base: { color: 0x02140c, clearcoat: 1, envMapIntensity: 0.9 }, all: true, envMap, scale: 2.2 });
  const glow = new THREE.MeshBasicMaterial({ color: EMERALD, toneMapped: false });
  const coreTex = glowTex('rgba(235,255,245,1)', 'rgba(45,255,160,0.85)');
  const capMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x0b6a45), toneMapped: false });   // (the solid glowing face inside each ring)
  const add = (parent, geo, mat, setup) => { const m = new THREE.Mesh(geo, mat); if (setup) setup(m); parent.add(m); return m; };
  const tube = (parent, pts, r, closed = true) => add(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), pts.length * 2, r, 8, closed), gold);
  const ring = (parent, r, tr, z, mat = gold) => add(parent, new THREE.TorusGeometry(r, tr, 12, 48), mat, m => { m.position.z = z; });
  const engines = [];   // { flame, light disc } for the flicker and the thrust

  // ----- the hull -----
  const hull = new THREE.Group(); group.add(hull);
  add(hull, eggGeo(HL, HW / 2, -1, 0.9), black, m => { m.scale.y = HH / HW; });
  const hullR = z => (HW / 2) * eggR(z / (HL / 2));   // (its half width at z: u = z / half length, front is -z)
  { // the gold seam round its sides, just under the middle
    const pts = [];
    for (let k = 0; k < 64; k++) {
      const u = Math.cos(k / 64 * Math.PI * 2) * 0.985, side = k < 32 ? 1 : -1, z = -u * HL / 2;
      pts.push(new THREE.Vector3(side * hullR(z) * 1.004, -0.012, z));
    }
    tube(hull, pts, 0.0045);
  }
  { // the canopy: an emerald crystal dome on top, a gold ring round it
    const cz = -0.07, top = hullR(cz) * (HH / HW);
    add(hull, new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), crystal, m => { m.scale.set(0.13, 0.07, 0.19); m.position.set(0, top - 0.035, cz); });
    const pts = [];
    for (let k = 0; k < 48; k++) { const a = k / 48 * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * 0.135, top - 0.03, cz + Math.sin(a) * 0.195)); }
    tube(hull, pts, 0.008);
  }
  // the main engine at the narrow back end
  const tailZ = 0.9 * HL / 2, tailR = (HW / 2) * eggR(0.9);
  function engine(into, z, r) {   // a glowing ring round a solid glowing face, facing back (+z); no flame (Nate, Dec 14)
    const parent = new THREE.Group(); into.add(parent);
    ring(parent, r, r * 0.16, z, gold);
    ring(parent, r * 0.78, r * 0.1, z + 0.004, glow);
    add(parent, new THREE.CircleGeometry(r * 0.8, 40), capMat, m => { m.position.z = z + 0.002; });   // (a solid face: you never see into the pod)
    const coreM = new THREE.MeshBasicMaterial({ map: coreTex, transparent: true, depthWrite: false, toneMapped: false });
    add(parent, new THREE.CircleGeometry(r * 0.75, 32), coreM, m => { m.position.z = z + 0.006; });
    engines.push({ coreM });
    return parent;
  }
  engine(hull, tailZ, tailR * 0.92).scale.y = HH / HW;   // (flattened like the hull's tail)

  // ----- a pod: a black egg on a pylon, gold rings round it -----
  function pod({ x, z, len, rad, front }) {
    const g = new THREE.Group(); g.position.set(x, -0.005, z); group.add(g);
    const u0 = front ? -0.82 : -1, u1 = front ? 1 : 0.84;
    add(g, eggGeo(len, rad, u0, u1), black);
    const rAt = u => rad * eggR(u), zAt = u => u * len / 2;   // (u = -1 front (-z) .. 1 back)
    const band = (ua, ub) => add(g, eggGeo(len, rad * 1.018, ua, ub, 8, 72), gold);   // (a gold band hugging the pod's curve)
    // the pylon joining it to the hull
    const reach = Math.abs(x) - hullR(z) * 0.8;
    add(g, new THREE.CapsuleGeometry(rad * 0.32, reach, 6, 16).rotateZ(Math.PI / 2), black, m => { m.scale.y = 0.7; m.position.x = -Math.sign(x) * reach / 2; });
    if (front) {   // a gold collar, and the muzzle ring at its front
      band(-0.56, -0.44);
      const mz = zAt(u0), mr = rAt(u0);
      ring(g, mr, mr * 0.17, mz, gold);
      ring(g, mr * 0.7, mr * 0.12, mz - 0.004, glow);
      add(g, new THREE.CircleGeometry(mr * 0.74, 40), capMat, m => { m.position.z = mz - 0.003; m.rotation.y = Math.PI; });   // (a solid face behind the glow)
      add(g, new THREE.CircleGeometry(mr * 0.68, 32), new THREE.MeshBasicMaterial({ map: coreTex, transparent: true, depthWrite: false, toneMapped: false }), m => { m.position.z = mz - 0.006; m.rotation.y = Math.PI; });
    } else {       // gold bands, and the engine at its back
      band(-0.3, -0.2);
      band(0.36, 0.46);
      engine(g, zAt(u1), rAt(u1));
      // a row of emerald lights in gold rims along its top
      for (const u of [-0.6, -0.45]) {
        const p = new THREE.Vector3(0, rAt(u) * 0.98, zAt(u));
        add(g, new THREE.SphereGeometry(0.012, 16, 8), glow, m => m.position.copy(p));
        add(g, new THREE.TorusGeometry(0.014, 0.003, 8, 24), gold, m => { m.position.copy(p); m.rotation.x = Math.PI / 2; });
      }
    }
    return g;
  }
  const muzzles = [];
  for (const s of [-1, 1]) {
    const fp = pod({ x: s * 0.265, z: -0.2, len: 0.3, rad: 0.082, front: true });
    muzzles.push(new THREE.Vector3(s * 0.265, -0.005, -0.2 - 0.3 / 2 * 0.82));
    pod({ x: s * 0.33, z: 0.19, len: 0.56, rad: 0.112, front: false });
  }

  // ----- the wings: crystal fins growing off the thrusters, small then full with gold edges -----
  function wing(span, sweep, chord, edge) {
    const w = new THREE.Group();
    for (const s of [-1, 1]) {   // (each side drawn as its own shape, mirrored point by point, so both face up)
      const sh = new THREE.Shape(), X = v => s * v;
      const cw = s > 0;   // (keep the outline's winding the same way round on both sides)
      const P = [[0, -chord * 0.5], [span * 0.55, -chord * 0.35 + sweep * 0.4, span, sweep], [span * 0.9, sweep + chord * 0.25, span * 0.55, chord * 0.55], [span * 0.2, chord * 0.62, 0, chord * 0.5]];
      sh.moveTo(X(P[0][0]), P[0][1]);
      for (let k = 1; k < 4; k++) sh.quadraticCurveTo(X(P[k][0]), P[k][1], X(P[k][2]), P[k][3]);
      if (!cw) { const pts = sh.getPoints(24).reverse(); sh.curves = []; sh.moveTo(pts[0].x, pts[0].y); for (const q of pts.slice(1)) sh.lineTo(q.x, q.y); }
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 3, curveSegments: 24 });
      geo.rotateX(Math.PI / 2); geo.translate(0, 0.006, 0);
      const m = new THREE.Mesh(geo, crystal); m.position.set(s * 0.43, 0, 0.2); w.add(m);
      if (edge) {
        const pts = sh.getPoints(30).map(p => new THREE.Vector3(s * 0.43 + p.x, 0.006, 0.2 + p.y));
        const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 90, 0.005, 6, true), gold); w.add(t);
      }
    }
    w.visible = false; group.add(w);
    return w;
  }
  const wings = [wing(0.2, 0.08, 0.2, false), wing(0.42, 0.2, 0.28, true)];
  let wingN = 0, wingGrow = [0, 0];

  // ----- the shield: emerald bubbles, one layer for each hit it can still take -----
  const shieldGeo = new THREE.SphereGeometry(0.7, 48, 24);
  const shields = [0, 1, 2].map(i => add(group, shieldGeo, new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uTint: { value: new THREE.Color(...[[0.18, 1.0, 0.63], [0.3, 0.95, 1.0], [0.85, 1.0, 0.55]][i]) }, uSeed: { value: i * 1.7 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vP = position;
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uOn, uSeed; uniform vec3 uTint; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main() {
        float f = pow(1.0 - abs(dot(vN, vV)), 2.5);
        float bands = 0.5 + 0.5 * sin(vP.y * 40.0 + uTime * (3.0 + uSeed) + uSeed) * sin(atan(vP.z, vP.x) * 12.0 - uTime * 1.5 * (1.0 - uSeed * 0.4));
        float a = (f * 0.8 + 0.03 + bands * f * 0.35) * uOn;
        gl_FragColor = vec4(uTint * a * 1.4, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
  }), m => { const k = 1 + i * 0.24; m.scale.set(k, 0.42 * k, k); m.visible = false; m.raycast = () => {}; }));
  const shield = shields[0];
  let shieldN = 0; const shieldK = [0, 0, 0];

  // ----- the core: where a hit counts -----
  const core = add(group, new THREE.SphereGeometry(0.028, 16, 12), new THREE.MeshBasicMaterial({ color: 0xeafff4, toneMapped: false }), m => { m.position.y = HH / 2 + 0.01; m.visible = false; });
  add(core, new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshBasicMaterial({ map: coreTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), m => { m.rotation.x = -Math.PI / 2; });

  // a little emerald light under it, so it glows on what's below
  const light = new THREE.PointLight(0x2dffa0, 0.5, 1.4, 2); light.position.set(0, -0.15, 0.3); group.add(light);

  let thrust = 0.6;
  const api = {
    group, muzzles,
    setWings(n) { wingN = Math.max(0, Math.min(2, n | 0)); },
    setShield(n) { shieldN = n === true ? 1 : n === false ? 0 : Math.max(0, Math.min(3, n | 0)); for (let i = 0; i < shieldN; i++) shields[i].visible = true; },
    setThrust(k) { thrust = Math.max(0, Math.min(1.5, k)); },
    setCore(on) { core.visible = !!on; },
    tick(dt, t) {
      tickCrystal(t);
      for (const [i, e] of engines.entries())   // (the engines' glow breathes a little, brighter with more thrust)
        e.coreM.opacity = Math.min(1, 0.6 + 0.3 * thrust + 0.08 * Math.sin(t * 9 + i * 2.1));
      // the wings grow in (and shrink away) smoothly
      for (let i = 0; i < 2; i++) {
        const want = wingN === i + 1 ? 1 : 0;
        wingGrow[i] += (want - wingGrow[i]) * Math.min(1, dt * 6);
        wings[i].visible = wingGrow[i] > 0.01;
        wings[i].scale.set(wingGrow[i], 1, 0.4 + 0.6 * wingGrow[i]);
      }
      for (let i = 0; i < 3; i++) {   // (each layer fades in, or pops away, on its own)
        const sh = shields[i], u = sh.material.uniforms;
        shieldK[i] += ((i < shieldN ? 1 : 0) - shieldK[i]) * Math.min(1, dt * (i < shieldN ? 5 : 9));
        u.uOn.value = shieldK[i] * (0.85 + 0.15 * Math.sin(t * 4 + i * 2)) * [0.75, 0.5, 0.4][i];
        u.uTime.value = t;
        if (i >= shieldN && shieldK[i] < 0.01) sh.visible = false;
      }
      core.scale.setScalar(1 + 0.15 * Math.sin(t * 8));
    }
  };
  return api;
}

// ---------- For the Workshop ----------
export function build(id = 'ship', state = 0) {
  const s = makeShip();
  const holder = new THREE.Group();
  s.group.position.y = 0.32;   // (hovering above the disc)
  holder.add(s.group);
  s.setWings(state === 1 ? 1 : state === 2 ? 2 : 0);
  s.setShield(state === 3);
  s.tick(1, 0); s.tick(1, 0);   // (settle the wings and shield straight away)
  holder.userData.tick = (dt, t) => { s.group.position.y = 0.32 + Math.sin(t * 1.6) * 0.02; s.group.rotation.z = Math.sin(t * 1.1) * 0.04; s.tick(dt, t); };
  return holder;
}
// >>>>> END OF FILE: Studio/games/shooter/ship.js (file 3 of 3, 221 lines) <<<<<