// =====================================================================================================================
// >>>>> START OF FILE: Haven/shared/neon.js <<<<<
// Neon, properly, for every room on the site. A single bright line is not neon: it reads flat, like a drawn stroke.
// Real tubing is three things at once, and all three are built here.
//   The core     the glass itself, almost white rather than colored, and brighter than white so the bloom catches it.
//                A real tube's middle is blown out to your eye; the color lives around it, not in it.
//   The halo     two sleeves around the core, added on top of whatever's behind, wide and faint. This is the falloff
//                that makes it read as light in the air instead of a painted line.
//   The spill    a light at the tube, so the wall behind it is actually lit. Without this the tube floats.
//   neonTube({ color, length, axis, radius, bright, spill })   a straight run of tubing
//   neonRing({ color, radius, tube, bright, spill })           a hoop of it
//   Both give back a group with:
//     userData.setBright(k)   turn it up or down (1 is as built), for breathing and switches
//     userData.setColor(c)    change its color, sleeves and spill with it
//     userData.spill          its light, or null
// Every room should use these rather than its own glowing boxes, so the neon matches everywhere.
// =====================================================================================================================
import * as THREE from 'three';

const CORE_WHITE = 0.72;    // how far the core is washed toward white
const CORE_BRIGHT = 1.75;    // and how far past white it sits, so the bloom has something to take
const SLEEVES = [
  { grow: 2.1, alpha: 0.20 },
  { grow: 4.2, alpha: 0.06 }
];

function coreColor(c) { return new THREE.Color(c).lerp(new THREE.Color(0xffffff), CORE_WHITE).multiplyScalar(CORE_BRIGHT); }

function build(make, color, bright, spill, spillRange) {
  const g = new THREE.Group();
  const base = new THREE.Color(color);
  const core = new THREE.Mesh(make(1), new THREE.MeshBasicMaterial({ color: coreColor(base), toneMapped: false }));
  core.userData.glow = true;
  g.add(core);

  const sleeves = SLEEVES.map(s => {
    const m = new THREE.Mesh(make(s.grow), new THREE.MeshBasicMaterial({
      color: base.clone(), toneMapped: false, transparent: true, opacity: s.alpha * bright,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    }));
    m.userData.glow = true;
    g.add(m);
    return { m, alpha: s.alpha };
  });

  let lamp = null;
  if (spill > 0) {
    lamp = new THREE.PointLight(base.clone(), spill * bright, spillRange, 2);
    g.add(lamp);
  }

  g.userData.setBright = k => {
    core.material.color.copy(coreColor(base)).multiplyScalar(k);
    for (const s of sleeves) s.m.material.opacity = s.alpha * k;
    if (lamp) lamp.intensity = spill * k;
  };
  g.userData.setColor = c => {
    base.set(c);
    core.material.color.copy(coreColor(base));
    for (const s of sleeves) s.m.material.color.copy(base);
    if (lamp) lamp.color.copy(base);
  };
  g.userData.spill = lamp;
  g.userData.setBright(bright);
  return g;
}

// A straight run. axis: 'x', 'y' or 'z'. radius is the glass tube's own radius (1 cm or so reads right).
export function neonTube({ color = 0x9a4cff, length = 1, axis = 'z', radius = 0.009, bright = 1, spill = 1.4, spillRange = 6 } = {}) {
  const g = build(grow => {
    const geo = new THREE.CylinderGeometry(radius * grow, radius * grow, length, 10, 1, true);
    if (axis === 'z') geo.rotateX(Math.PI / 2);
    else if (axis === 'x') geo.rotateZ(Math.PI / 2);
    return geo;
  }, color, bright, spill, spillRange);
  return g;
}

// A hoop of it, standing up the way a tunnel rib does.
export function neonRing({ color = 0x9a4cff, radius = 1, tube = 0.011, bright = 1, spill = 1.4, spillRange = 8 } = {}) {
  return build(grow => new THREE.TorusGeometry(radius, tube * grow, 8, 72), color, bright, spill, spillRange);
}
// >>>>> END OF FILE: Haven/shared/neon.js <<<<<
