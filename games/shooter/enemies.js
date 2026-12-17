// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/enemies.js <<<<<
// Star Shooter's enemies, built in code in the cabinet's look: black gloss hulls, gold trim, amethyst crystal (shared/
// crystal.js) and glowing cores. Forward for an enemy is +z (toward you, down the screen).
// Ten ships (Nate, Dec 12: real ships, about three in stage 1, more each stage):
//   dart      a slim black needle with small swept crystal wings: fast scout, comes in lines      (stage 1)
//   hornet    a round black pod on four crystal fins with a gold stinger: fires 3 shot bursts    (stage 1)
//   moth      a small body on wide rounded crystal wings that beat slowly: slow fans of bullets   (stage 1)
//   raptor    sharp swept black wings edged in gold, hot engines: quick, fires fast needles      (stage 2)
//   lancer    a long gold lance on a black hull, crystal blades either side: paired needles       (stage 2)
//   scarab    a rounded black beetle shell split by a gold seam: tough, fires wide fans          (stage 2)
//   mantis    a body with two curved crystal blade arms: curling needles from the blade tips     (stage 2)
//   spinner   a spinning gold ring on spokes round a black hub: small rings of bullets           (stage 3)
//   carrier   a big wide hull with side pods and a glowing bay: launches darts                   (stage 3)
//   sentinel  a heavy gunship in a turning crystal ring: fans and rings, stays a while           (stage 3)
// Specials: orb (a crystal ball in gold cages that hangs and sprays rings), warden (unused midboss), queen (the boss).
//   makeKit({ envMap })  the shared materials; kit.make(type) gives a model: { group, spin(dt, t), r (hit radius) }
//   TYPES   each type's hit points, hit radius, score, burst color, flying speed and how it fires (see shooter.js)
// =====================================================================================================================
import * as THREE from 'three';
import { crystalMaterial } from '../../shared/crystal.js';

//   fire: 'one' aimed shot · 'burst' 3 aimed needles in a row · 'fan3' slow fan of 3 · 'pair' two fast needles side by
//   side · 'fan5' wide fan of 5 · 'needle' one fast needle · 'curl' two curling needles from the blade tips ·
//   'ring' a small ring · 'launch' sends out darts and fires once · 'heavy' fans and rings
export const TYPES = {
  dart:     { hp: 20,   r: 0.3,  score: 10,   color: 'violet', speed: 7.0, fire: 'one',    dive: true },
  hornet:   { hp: 40,   r: 0.34, score: 15,   color: 'pink',   speed: 6.2, fire: 'burst',  dive: true },
  moth:     { hp: 50,   r: 0.4,  score: 20,   color: 'violet', speed: 4.8, fire: 'fan3' },
  raptor:   { hp: 50,   r: 0.36, score: 25,   color: 'red',    speed: 8.0, fire: 'needle', dive: true },
  lancer:   { hp: 70,   r: 0.36, score: 25,   color: 'gold',   speed: 6.0, fire: 'pair' },
  scarab:   { hp: 120,  r: 0.42, score: 40,   color: 'gold',   speed: 4.6, fire: 'fan5' },
  mantis:   { hp: 80,   r: 0.42, score: 30,   color: 'pink',   speed: 5.6, fire: 'curl' },
  spinner:  { hp: 70,   r: 0.38, score: 30,   color: 'gold',   speed: 5.2, fire: 'ring' },
  carrier:  { hp: 300,  r: 0.72, score: 120,  color: 'violet', speed: 3.2, fire: 'launch', big: 1.5 },
  sentinel: { hp: 420,  r: 0.72, score: 200,  color: 'pink',   speed: 3.6, fire: 'heavy',  big: 1.6 },
  orb:      { hp: 220,  r: 0.52, score: 100,  color: 'violet', big: 1.5 },
  warden:   { hp: 5200, r: 1.25, score: 1500, color: 'violet', big: 2.4 },
  queen:    { hp: 26000, r: 1.5,  score: 5000, color: 'pink',   big: 3.2 }
};

export function makeKit({ envMap = null } = {}) {
  const black = new THREE.MeshPhysicalMaterial({ color: 0x050308, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMap, envMapIntensity: 0.8 });
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xe0ab48, metalness: 1, roughness: 0.22, envMap, envMapIntensity: 1.2, emissive: 0x3a2306, emissiveIntensity: 0.7 });
  const crystal = crystalMaterial({ look: 'amethyst', base: { color: 0x0d0418, clearcoat: 1, envMapIntensity: 0.9 }, all: true, envMap, scale: 2.4 });
  const satin = new THREE.MeshPhysicalMaterial({ color: 0x07040b, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3, envMap, envMapIntensity: 0.45 });   // (wide flat black parts: no mirror flash)
  const core = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.7, 2.6), toneMapped: false });
  const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.6), toneMapped: false });
  const geos = {
    oct: new THREE.OctahedronGeometry(1, 0), oct2: new THREE.OctahedronGeometry(1, 1), sph: new THREE.SphereGeometry(1, 32, 16),
    tor: new THREE.TorusGeometry(1, 0.08, 10, 48), cone: new THREE.ConeGeometry(1, 1, 16), tet: new THREE.TetrahedronGeometry(1, 0),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 12), cap: new THREE.CapsuleGeometry(1, 1, 8, 16)
  };
  const made = [];   // (geometries made per ship, freed with the kit)
  const mesh = (g, m, s, p, r) => { const o = new THREE.Mesh(g, m); if (s) o.scale.set(...s); if (p) o.position.set(...p); if (r) o.rotation.set(...r); return o; };
  // a flat bevelled plate from an outline seen from above: pts [[x, z], ...] (z +: toward the nose), lying flat
  const plateCache = {};
  function plate(key, pts, thick = 0.04) {
    if (!plateCache[key]) {
      const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
      const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: thick * 0.5, bevelSegments: 2, curveSegments: 12 });
      g.rotateX(-Math.PI / 2); g.translate(0, -thick / 2, 0); g.computeVertexNormals();
      plateCache[key] = g; made.push(g);
    }
    return plateCache[key];
  }
  const mirrorX = pts => pts.map(([x, z]) => [-x, z]).reverse();
  // a smooth body turned round its length (z), from a side profile [[radius, z], ...] tail to nose
  const bodyCache = {};
  function body(key, prof) {
    if (!bodyCache[key]) {
      const g = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 24);
      g.rotateX(Math.PI / 2); g.computeVertexNormals();   // (lathe runs along y: turn it to lie along z, nose toward +z)
      bodyCache[key] = g; made.push(g);
    }
    return bodyCache[key];
  }
  const prof = pts => pts;   // (profiles list [radius, z] from the tail up to the nose; the lathe's height becomes z)
  // a thin gold rod from one point to another
  const up = new THREE.Vector3(0, 1, 0);
  function rod(a, b, r, m) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), o = new THREE.Mesh(geos.cyl, m);
    o.scale.set(r, d.length(), r); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(up, d.normalize()); return o;
  }

  const builders = {
    dart() {
      const g = new THREE.Group();
      g.add(mesh(body('dart', prof([[0.001, -0.32], [0.07, -0.28], [0.09, -0.1], [0.07, 0.15], [0.03, 0.34], [0.001, 0.42]])), black));
      const wing = [[0.05, 0.05], [0.34, -0.2], [0.36, -0.27], [0.06, -0.2]];
      g.add(mesh(plate('dartW', wing, 0.025), crystal), mesh(plate('dartW2', mirrorX(wing), 0.025), crystal));
      g.add(mesh(geos.tor, gold, [0.085, 0.085, 0.085], [0, 0, -0.27]));
      const eng = mesh(geos.sph, hot, [0.05, 0.05, 0.05], [0, 0, -0.33]); g.add(eng);
      g.add(mesh(geos.sph, core, [0.04, 0.04, 0.06], [0, 0.07, 0.08]));
      return { group: g, spin: (dt, t) => { eng.scale.setScalar(0.045 + 0.015 * Math.sin(t * 30)); } };
    },
    hornet() {
      const g = new THREE.Group();
      g.add(mesh(geos.sph, black, [0.2, 0.17, 0.26]));
      g.add(mesh(geos.tor, gold, [0.2, 0.2, 0.2], [0, 0, 0.02]));
      g.add(mesh(geos.cone, gold, [0.06, 0.26, 0.06], [0, 0, 0.34], [Math.PI / 2, 0, 0]));   // (the stinger)
      const fins = new THREE.Group(); g.add(fins);
      for (let k = 0; k < 4; k++) {
        const f = mesh(plate('hornetF', [[0, 0.05], [0.3, -0.12], [0.32, -0.22], [0, -0.14]], 0.02), crystal);
        const a = Math.PI / 4 + k * Math.PI / 2; f.rotation.z = a; f.position.z = -0.08; fins.add(f);
      }
      for (const s of [-1, 1]) g.add(mesh(geos.sph, hot, [0.04, 0.04, 0.04], [s * 0.08, 0, -0.27]));
      g.add(mesh(geos.sph, core, [0.06, 0.06, 0.06], [0, 0.15, 0.06]));
      return { group: g, spin: (dt, t) => { fins.rotation.z = Math.sin(t * 2.4) * 0.2; } };
    },
    moth() {
      const g = new THREE.Group();
      g.add(mesh(geos.cap, black, [0.07, 0.12, 0.07], [0, 0, 0], [Math.PI / 2, 0, 0]));
      g.add(mesh(geos.sph, gold, [0.06, 0.06, 0.06], [0, 0, 0.2]));
      const wings = [];
      for (const s of [-1, 1]) {
        const piv = new THREE.Group(); piv.position.x = s * 0.05; g.add(piv); wings.push(piv);
        const fore = [[0, 0.12], [0.22, 0.24], [0.44, 0.2], [0.52, 0.06], [0.42, -0.04], [0, -0.02]];
        const hind = [[0, -0.02], [0.34, -0.06], [0.38, -0.2], [0.26, -0.3], [0, -0.16]];
        piv.add(mesh(plate('mothF' + s, s > 0 ? fore : mirrorX(fore), 0.02), crystal));
        piv.add(mesh(plate('mothH' + s, s > 0 ? hind : mirrorX(hind), 0.02), crystal));
        piv.add(mesh(geos.sph, core, [0.035, 0.02, 0.035], [s * 0.36, 0.02, 0.1]));
        const rim = mesh(geos.tor, gold, [0.05, 0.05, 0.05], [s * 0.36, 0.02, 0.1], [Math.PI / 2, 0, 0]); piv.add(rim);
      }
      return { group: g, spin: (dt, t) => { const a = Math.sin(t * 4) * 0.24; wings[0].rotation.z = -a; wings[1].rotation.z = a; } };
    },
    raptor() {
      const g = new THREE.Group();
      g.add(mesh(body('raptor', prof([[0.001, -0.3], [0.08, -0.26], [0.1, -0.05], [0.06, 0.22], [0.001, 0.36]])), black));
      const wing = [[0.04, 0.18], [0.46, -0.24], [0.42, -0.3], [0.2, -0.2], [0.06, -0.26]];
      g.add(mesh(plate('raptW', wing, 0.03), satin), mesh(plate('raptW2', mirrorX(wing), 0.03), satin));
      for (const s of [-1, 1]) {   // (gold leading edges)
        g.add(rod([s * 0.04, 0.025, 0.18], [s * 0.46, 0.025, -0.24], 0.014, gold));
        g.add(mesh(geos.sph, hot, [0.045, 0.045, 0.045], [s * 0.06, 0, -0.3]));
        g.add(mesh(geos.oct, crystal, [0.04, 0.02, 0.09], [s * 0.38, 0.03, -0.2]));
      }
      g.add(mesh(geos.sph, core, [0.04, 0.035, 0.08], [0, 0.07, 0.06]));
      return { group: g, spin: () => {} };
    },
    lancer() {
      const g = new THREE.Group();
      g.add(mesh(body('lancer', prof([[0.001, -0.34], [0.1, -0.3], [0.12, -0.1], [0.08, 0.1], [0.04, 0.18]])), black));
      g.add(mesh(geos.cone, gold, [0.035, 0.4, 0.035], [0, 0, 0.36], [Math.PI / 2, 0, 0]));   // (the lance)
      g.add(mesh(geos.tor, gold, [0.07, 0.07, 0.07], [0, 0, 0.17]));
      const blades = [];
      for (const s of [-1, 1]) {
        const b = mesh(geos.oct, crystal, [0.05, 0.03, 0.3], [s * 0.2, 0, 0.02]); g.add(b); blades.push(b);
        g.add(rod([s * 0.06, 0, -0.04], [s * 0.2, 0, -0.04], 0.012, gold));
        g.add(mesh(geos.sph, hot, [0.04, 0.04, 0.04], [s * 0.05, 0, -0.33]));
      }
      g.add(mesh(geos.sph, core, [0.05, 0.05, 0.05], [0, 0.1, -0.08]));
      return { group: g, spin: (dt, t) => { for (const [i, b] of blades.entries()) b.position.z = 0.02 + Math.sin(t * 3 + i) * 0.03; } };
    },
    scarab() {
      const g = new THREE.Group();
      for (const s of [-1, 1]) {   // (the two halves of the shell, a gold seam between)
        const half = mesh(new THREE.SphereGeometry(1, 24, 12, s > 0 ? 0 : Math.PI, Math.PI, 0, Math.PI / 2), black, [0.3, 0.2, 0.38], [s * 0.012, 0, 0]);
        made.push(half.geometry); g.add(half);
      }
      g.add(rod([0, 0.19, -0.36], [0, 0.19, 0.36], 0.016, gold));
      g.add(mesh(new THREE.TorusGeometry(1, 0.03, 8, 48), gold, [0.3, 0.38, 0.3], null, [Math.PI / 2, 0, 0]));
      g.add(mesh(geos.sph, crystal, [0.26, 0.06, 0.34], [0, -0.02, 0]));   // (glowing belly)
      g.add(mesh(geos.sph, gold, [0.1, 0.08, 0.08], [0, 0.02, 0.36]));     // (head)
      for (const s of [-1, 1]) {
        g.add(mesh(geos.cone, gold, [0.025, 0.14, 0.025], [s * 0.06, 0.02, 0.46], [Math.PI / 2, 0, -s * 0.3]));
        g.add(mesh(geos.sph, core, [0.03, 0.03, 0.03], [s * 0.05, 0.08, 0.4]));
      }
      const glow = mesh(geos.sph, hot, [0.07, 0.04, 0.04], [0, 0, -0.38]); g.add(glow);
      return { group: g, spin: (dt, t) => { glow.scale.x = 0.06 + 0.02 * Math.sin(t * 10); } };
    },
    mantis() {
      const g = new THREE.Group();
      g.add(mesh(body('mantis', prof([[0.001, -0.36], [0.07, -0.3], [0.09, -0.08], [0.06, 0.14], [0.001, 0.24]])), black));
      g.add(mesh(geos.sph, gold, [0.08, 0.07, 0.08], [0, 0.02, 0.2]));
      const arms = [];
      for (const s of [-1, 1]) {
        const piv = new THREE.Group(); piv.position.set(s * 0.07, 0, 0.08); g.add(piv); arms.push(piv);
        piv.add(mesh(geos.sph, gold, [0.04, 0.04, 0.04]));
        const blade = [[0, 0], [0.18 * s, 0.08], [0.3 * s, 0.26], [0.24 * s, 0.42], [0.22 * s, 0.24], [0.1 * s, 0.1]];
        piv.add(mesh(plate('mantisB' + s, s > 0 ? blade : blade.slice().reverse(), 0.025), crystal));
        piv.add(mesh(geos.sph, core, [0.03, 0.03, 0.03], [0.24 * s, 0.02, 0.4]));
      }
      for (const s of [-1, 1]) g.add(mesh(plate('mantisT' + s, s > 0 ? [[0.03, -0.1], [0.2, -0.3], [0.04, -0.3]] : mirrorX([[0.03, -0.1], [0.2, -0.3], [0.04, -0.3]]), 0.02), gold));
      g.add(mesh(geos.sph, hot, [0.04, 0.04, 0.04], [0, 0, -0.37]));
      return { group: g, arms, spin: (dt, t) => { const a = Math.sin(t * 2.2) * 0.25; arms[0].rotation.y = a; arms[1].rotation.y = -a; } };
    },
    spinner() {
      const g = new THREE.Group(), turn = new THREE.Group(); g.add(turn);
      turn.add(mesh(geos.tor, crystal, [0.36, 0.36, 0.5], null, [Math.PI / 2, 0, 0]));
      turn.add(mesh(geos.tor, gold, [0.3, 0.3, 0.2], null, [Math.PI / 2, 0, 0]));
      for (let k = 0; k < 4; k++) {   // (a pinwheel of crystal blades)
        const a = k / 4 * Math.PI * 2, b = new THREE.Group(); b.rotation.y = -a; turn.add(b);
        b.add(mesh(plate('spinB', [[0.1, 0.02], [0.24, 0.1], [0.4, 0.04], [0.3, -0.04], [0.12, -0.04]], 0.025), crystal));
      }
      g.add(mesh(geos.sph, black, [0.14, 0.1, 0.14]));
      g.add(mesh(geos.sph, crystal, [0.08, 0.07, 0.08], [0, 0.08, 0]));
      const eye = mesh(geos.sph, core, [0.04, 0.04, 0.04], [0, 0.14, 0]); g.add(eye);
      return { group: g, spin: (dt) => { turn.rotation.y += dt * 5; } };
    },
    carrier() {
      const g = new THREE.Group();
      g.add(mesh(body('carrier', prof([[0.001, -0.62], [0.2, -0.58], [0.26, -0.3], [0.24, 0.2], [0.16, 0.46], [0.001, 0.56]])), black, [1.35, 0.7, 1]));
      for (const z of [-0.3, 0.05, 0.32]) g.add(mesh(new THREE.TorusGeometry(1, 0.025, 8, 48), gold, [0.36 - Math.abs(z) * 0.2, 0.18, 1], [0, 0, z]));
      const bay = mesh(geos.sph, crystal, [0.2, 0.1, 0.32], [0, 0.12, -0.1]); g.add(bay);
      const pods = [];
      for (const s of [-1, 1]) {
        g.add(rod([s * 0.2, 0, 0], [s * 0.5, 0, 0], 0.02, gold));
        const pod = mesh(geos.cap, black, [0.08, 0.2, 0.08], [s * 0.56, 0, -0.04], [Math.PI / 2, 0, 0]); g.add(pod); pods.push(pod);
        g.add(mesh(geos.tor, gold, [0.09, 0.09, 0.09], [s * 0.56, 0, 0.12]));
        g.add(mesh(geos.sph, hot, [0.06, 0.06, 0.06], [s * 0.56, 0, -0.3]));
        g.add(mesh(geos.sph, core, [0.04, 0.04, 0.04], [s * 0.56, 0.07, 0.06]));
      }
      g.add(mesh(geos.sph, hot, [0.12, 0.07, 0.07], [0, 0, -0.6]));
      return { group: g, spin: (dt, t) => { bay.scale.y = 0.1 + 0.02 * Math.sin(t * 3); } };
    },
    sentinel() {
      const g = new THREE.Group(), turn = new THREE.Group(); g.add(turn);
      turn.add(mesh(new THREE.TorusGeometry(0.66, 0.07, 12, 64), crystal, null, null, [Math.PI / 2, 0, 0]));
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; turn.add(mesh(geos.oct, gold, [0.06, 0.06, 0.06], [Math.cos(a) * 0.66, 0.06, Math.sin(a) * 0.66])); }
      g.add(mesh(body('sentinel', prof([[0.001, -0.42], [0.22, -0.36], [0.3, -0.08], [0.24, 0.24], [0.12, 0.38], [0.001, 0.42]])), black, [1, 0.62, 1]));
      g.add(mesh(new THREE.TorusGeometry(1, 0.03, 8, 48), gold, [0.3, 0.3, 0.3], null, [Math.PI / 2, 0, 0]));
      for (const s of [-1, 1]) {   // (twin cannons)
        g.add(rod([s * 0.18, 0.02, 0.18], [s * 0.18, 0.02, 0.54], 0.035, gold));
        g.add(mesh(geos.sph, core, [0.04, 0.04, 0.04], [s * 0.18, 0.02, 0.55]));
        g.add(mesh(geos.sph, hot, [0.06, 0.06, 0.06], [s * 0.14, 0, -0.42]));
      }
      const eye = mesh(geos.sph, core, [0.09, 0.09, 0.09], [0, 0.16, 0.02]); g.add(eye);
      g.add(mesh(geos.sph, crystal, [0.14, 0.08, 0.18], [0, 0.12, -0.1]));
      return { group: g, spin: (dt, t) => { turn.rotation.y += dt * 1.1; eye.scale.setScalar(0.08 + 0.02 * Math.sin(t * 6)); } };
    },
    orb() {
      const g = new THREE.Group();
      g.add(mesh(geos.sph, crystal, [0.38, 0.38, 0.38]));
      const c1 = mesh(geos.tor, gold, [0.47, 0.47, 0.47]), c2 = mesh(geos.tor, gold, [0.47, 0.47, 0.47], null, [Math.PI / 2, 0, 0]);
      g.add(c1, c2);
      g.add(mesh(geos.sph, core, [0.12, 0.12, 0.12], [0, 0.3, 0]));
      return { group: g, spin: (dt) => { c1.rotation.x += dt * 1.3; c2.rotation.y += dt * 1.7; } };
    },
    warden() {
      const g = new THREE.Group(), turn = new THREE.Group(); g.add(turn);
      const ringG = new THREE.TorusGeometry(1.1, 0.2, 16, 72); made.push(ringG);
      turn.add(mesh(ringG, crystal, null, null, [Math.PI / 2, 0, 0]));
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2;
        turn.add(mesh(geos.cyl, gold, [0.05, 1.0, 0.05], [Math.cos(a) * 0.62, 0, Math.sin(a) * 0.62], [Math.PI / 2, 0, -a + Math.PI / 2]));
        turn.add(mesh(geos.oct, crystal, [0.16, 0.16, 0.16], [Math.cos(a) * 1.1, 0.18, Math.sin(a) * 1.1]));
      }
      g.add(mesh(geos.sph, black, [0.45, 0.36, 0.45]));
      g.add(mesh(geos.tor, gold, [0.47, 0.47, 0.47 * 0.5], null, [Math.PI / 2, 0, 0]));
      const eye = mesh(geos.sph, core, [0.17, 0.17, 0.17], [0, 0.3, 0]); g.add(eye);
      return { group: g, turn, spin: (dt, t) => { turn.rotation.y += dt * 0.9; eye.scale.setScalar(0.15 + 0.03 * Math.sin(t * 6)); } };
    },
    queen() {
      const g = new THREE.Group();
      g.add(mesh(geos.oct2, crystal, [0.7, 0.55, 1.15]));                       // the tall crystal heart
      g.add(mesh(geos.cyl, black, [1.05, 0.12, 0.8], [0, -0.3, 0]));            // the black hull under it
      const crown = new THREE.Group(); crown.position.set(0, 0.25, -0.55); g.add(crown);
      crown.add(mesh(geos.tor, gold, [0.55, 0.55, 0.55 * 0.75], null, [Math.PI / 2, 0, 0]));
      for (let k = 0; k < 7; k++) {
        const a = Math.PI + (k / 6) * Math.PI;   // (a half circle of spikes at the back)
        crown.add(mesh(geos.cone, gold, [0.07, 0.42, 0.07], [Math.cos(a) * 0.55, 0.15, Math.sin(a) * 0.55], [-Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6]));
      }
      const blades = [];
      for (const s of [-1, 1]) {
        const b = mesh(geos.oct, crystal, [0.85, 0.12, 0.32], [s * 1.25, 0, 0.1], [0, s * 0.35, 0]); g.add(b); blades.push(b);
        g.add(mesh(geos.tor, gold, [0.2, 0.2, 0.2], [s * 1.95, 0.05, 0.25], [Math.PI / 2, 0, 0]));
        g.add(mesh(geos.sph, hot, [0.07, 0.07, 0.07], [s * 1.95, 0.1, 0.25]));
      }
      const heart = mesh(geos.sph, core, [0.22, 0.22, 0.22], [0, 0.5, 0.1]); g.add(heart);
      return { group: g, blades, spin: (dt, t) => { heart.scale.setScalar(0.2 + 0.05 * Math.sin(t * 5)); for (const [i, b] of blades.entries()) b.rotation.y = (i ? 1 : -1) * (0.35 + 0.12 * Math.sin(t * 2)); } };
    }
  };
  return {
    make(type) { const m = builders[type](); m.r = TYPES[type].r; return m; },
    dispose() {
      for (const g of [...Object.values(geos), ...made]) g.dispose();
      for (const m of [black, satin, gold, crystal, core, hot]) m.dispose();
    }
  };
}
// >>>>> END OF FILE: Haven/games/shooter/enemies.js <<<<<
