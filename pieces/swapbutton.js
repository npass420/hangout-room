// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pieces/swapbutton.js <<<<<
// The billiard button: a little polished brass plate on the wall with a real 8 ball set into it, half sunk, inside a
// brass ring. It's in the same spot in the Doodle Gallery and the billiard room (the left wall, near the back
// corner): press it and the room flashes white and comes back as the other one.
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
  const brass = make('Brass, old');
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.15, 0.014, 3, 0.004), brass);
  plate.position.z = 0.007;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 12, 40), brass);
  ring.position.z = 0.015;
  const b = ball(8);
  b.scale.setScalar(0.9);
  b.position.z = 0.012;
  // (its number already faces out, +z)
  g.add(plate, ring, b);
  g.traverse(o => { if (o.isMesh) o.userData.poolSwap = true; });
  return g;
}

export function build() { const g = swapButton(); g.scale.setScalar(3); g.position.y = 0.5; return g; }
// >>>>> END OF FILE: HangoutRoom/pieces/swapbutton.js <<<<<
