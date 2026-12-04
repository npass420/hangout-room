// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pieces/swapbutton.js <<<<<
// The billiard button: a polished gold plate on the wall with a real 8 ball set into it, half sunk, inside a gold ring,
// a soft gold glow round it so it's easy to find. In the Doodle Gallery it's on the left wall near the back corner; in
// the billiard room it's in the middle of the back wall: press it and the room flashes white and comes back as the other one.
//   swapButton()   the button against a wall: its back on z = 0, facing +z, centered. Every part carries
//                  userData.poolSwap, so a click on any of it counts
//   SWAP_SPOT      where it hangs in a 12 m room: { x, y, z, ry } (x the left wall, a step in from the back corner)
//   build()        the Workshop's look at it (3x close-up)
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { make } from './materials.js';
import { ball } from './poolset.js';

export const SWAP_SPOT = { x: -6 + 0.015, y: 1.16, z: 6 - 0.45, ry: Math.PI / 2 };   // (mirrors the gallery's light switch on the right wall)

export function swapButton() {
  const g = new THREE.Group();
  const gold = make('Gold, polished');
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.2, 0.016, 3, 0.005), gold);
  plate.position.z = 0.008;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.006, 12, 40), gold);
  ring.position.z = 0.017;
  // a soft warm gold glow on the wall round the plate
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,205,110,0.5)'); gr.addColorStop(0.45, 'rgba(255,185,80,0.2)'); gr.addColorStop(1, 'rgba(255,170,60,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.48), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.position.z = 0.002;
  glow.userData.glow = true;   // (kept out of reflections)
  const b = ball(8);
  b.position.z = 0.014;
  // (its number already faces out, +z)
  g.add(glow, plate, ring, b);
  g.traverse(o => { if (o.isMesh && o !== glow) o.userData.poolSwap = true; });
  return g;
}

export function build() { const g = swapButton(); g.scale.setScalar(3); g.position.y = 0.5; return g; }
// >>>>> END OF FILE: HangoutRoom/pieces/swapbutton.js <<<<<
