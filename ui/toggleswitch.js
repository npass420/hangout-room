// =====================================================================================================================
// >>>>> START OF FILE: Haven/ui/toggleswitch.js <<<<<
// The toggle switch: Haven's on/off light switch (Nate, Dec 17: the orb panel is only ever for color). The same black
// glass plate in a thin polished gold frame as the light panel, with a gold toggle lever in the middle that flips up
// (lights up) or down (lights down), easing over when it's flipped.
//   toggleSwitch(up)   the switch against a wall: its back on z = 0, facing +z, centered. up: the lever starts up.
//                      .userData.setUp(bool)   flip the lever (it eases there)
//                      .userData.update(dt)    every frame, while it eases
//                      .userData.solid         the parts a click can land on (tag them for your room)
//   build()            the Workshop's look at it (3x close-up)
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const W = 0.12, H = 0.18;   // the plate's size (meters): a little smaller than the light panel, so the two read apart
const TILT = 0.42;          // how far the lever leans up or down (radians)

let mats = null;
function materials() {
  if (mats) return mats;
  mats = {
    // polished gold with a warm shine of its own, so it reads gold even in a dark room (as the light panel's)
    gold: new THREE.MeshStandardMaterial({ color: 0xf0c25a, metalness: 0.9, roughness: 0.2, emissive: 0x5a3a0c, emissiveIntensity: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x030304, roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03,
      envMapIntensity: 0.45 })
  };
  return mats;
}

export function toggleSwitch(up = true) {
  const { gold, glass } = materials();
  const g = new THREE.Group();
  // the gold frame behind the glass, its edge showing all the way round
  const frame = new THREE.Mesh(new RoundedBoxGeometry(W + 0.014, H + 0.014, 0.016, 3, 0.006), gold);
  frame.position.z = 0.008;
  const face = new THREE.Mesh(new RoundedBoxGeometry(W, H, 0.02, 3, 0.005), glass);
  face.position.z = 0.012;
  // the lever's gold base: a small rounded plate set in the glass, with a slot
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.058, 0.008, 3, 0.003), gold);
  base.position.z = 0.024;
  const slot = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.03, 0.004, 2, 0.002), glass);
  slot.position.z = 0.0285;
  // the lever: a rounded gold bar pivoting at the base's middle, a little round knob on its end
  const pivot = new THREE.Group();
  pivot.position.z = 0.028;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0075, 0.03, 20), gold);
  bar.rotation.x = Math.PI / 2; bar.position.z = 0.015;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 20, 14), gold);
  knob.position.z = 0.031;
  pivot.add(bar, knob);
  g.add(frame, face, base, slot, pivot);

  let target = up ? 1 : -1, now = target;
  pivot.rotation.x = -TILT * now;   // (up: its knob leans up)
  g.userData.setUp = v => { target = v ? 1 : -1; };
  g.userData.update = dt => {
    if (now === target) return;
    const step = dt * 9;
    now = Math.abs(target - now) <= step ? target : now + Math.sign(target - now) * step;
    pivot.rotation.x = -TILT * now;
  };
  g.userData.solid = [frame, face, base, bar, knob];
  return g;
}

export function build() { const g = toggleSwitch(true); g.scale.setScalar(3); g.position.y = 0.5; return g; }
// >>>>> END OF FILE: Haven/ui/toggleswitch.js <<<<<
