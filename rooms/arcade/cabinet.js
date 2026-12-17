// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/arcade/cabinet.js (file 1 of 3, 62 lines) <<<<<
// The Arcade's centerpiece: the Star Shooter ship itself is the way into the game (Nate, Dec 14: the console's gone;
// the ship moved to the far left corner as you come in, and you click it to play).
//   - The ship: Star Shooter's own ship (games/shooter/ship.js), built big (about 2.6 m long), full gold edged wings
//     out, its engine rings glowing. It hovers over the floor in the far left corner, nose turned out toward the room
//     and off to your right, tipped up a little as if about to lift off, bobbing gently. Under it, little specks
//     drift up toward the ship (Nate, Dec 14: no rings, glow or light on the floor).
//   - Playing: click the ship and Star Shooter fades in (arcade.js).
//   build({ envMap })   the whole piece in room meters (put the group at the room's middle, y = 0): the ship at
//                       LAYOUT.ship
//     .userData.tick(dt, t)        every frame (the ship and the pad)
//     every part carries userData.cabinet = true (for clicks)
//   LAYOUT  { ship: { x, z, keep } }   (where it stands, and how close you can walk to it)
// =====================================================================================================================
import * as THREE from 'three';
import { makeShip } from '../../games/shooter/ship.js';

const SHIP_S = 3.0;                                // the ship's size here (it's about 1 m long in the game)
const SHIP_AT = { x: -2.85, z: -1.95, y: 1.45 };   // where it hovers in the room (Nate, Dec 14: the far left corner)
const SHIP_TURN = Math.PI + 0.8;                   // its nose out toward the room and off to your right (the showroom angle)
export const LAYOUT = {
  ship: { x: SHIP_AT.x, z: SHIP_AT.z, keep: 1.7 }
};

export function build({ envMap = null } = {}) {
  const group = new THREE.Group();
  const add = (parent, geo, mat, setup) => { const m = new THREE.Mesh(geo, mat); if (setup) setup(m); parent.add(m); return m; };
  const noClick = m => { m.raycast = () => {}; };

  // ===== The ship, hovering at the showroom angle =====
  const ship = makeShip({ envMap });
  ship.setWings(2); ship.setThrust(0.75);
  const lean = new THREE.Group(); lean.position.set(SHIP_AT.x, SHIP_AT.y, SHIP_AT.z); lean.rotation.x = 0.38; group.add(lean);   // (its top tipped toward you, so the canopy and both wings show)
  const turn = new THREE.Group(); turn.rotation.y = SHIP_TURN; lean.add(turn);
  const tilt = new THREE.Group(); tilt.rotation.set(0.1, 0, -0.08); turn.add(tilt);   // (nose up a little, a touch of bank)
  ship.group.scale.setScalar(SHIP_S); tilt.add(ship.group);
  // under it, only little specks drifting up toward the ship (Nate, Dec 14: no rings, no glow, no light on the floor)
  const pad = new THREE.Group(); pad.position.set(SHIP_AT.x, 0, SHIP_AT.z); group.add(pad);
  const sparks = [];   // (little specks drifting up under the ship)
  const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 1.5), toneMapped: false });
  const sparkGeo = new THREE.SphereGeometry(0.012, 6, 4);
  for (let i = 0; i < 26; i++) { const s = add(pad, sparkGeo, sparkMat, noClick); s.userData = { a: Math.random() * 6.28, r: 0.3 + Math.random() * 0.8, y: Math.random(), sp: 0.12 + Math.random() * 0.15 }; sparks.push(s); }

  group.traverse(o => { o.userData.cabinet = true; });
  group.userData.tick = (dt, t) => {
    // the ship hovers: a slow bob and sway, the engines breathing
    lean.position.y = SHIP_AT.y + Math.sin(t * 1.1) * 0.06;
    tilt.rotation.z = -0.08 + Math.sin(t * 0.8) * 0.03; tilt.rotation.x = 0.1 + Math.sin(t * 0.95 + 1) * 0.015;
    ship.setThrust(0.7 + 0.15 * Math.sin(t * 2.3));
    ship.tick(dt, t);
    for (const s of sparks) {
      const u = s.userData; u.y = (u.y + dt * u.sp) % 1; u.a += dt * 0.3;
      const r = u.r * (1 - u.y * 0.35);
      s.position.set(Math.cos(u.a) * r, u.y * (SHIP_AT.y - 0.3), Math.sin(u.a) * r);
      s.scale.setScalar(Math.sin(u.y * Math.PI));
    }
  };
  group.userData.tick(0, 0);
  return group;
}
// >>>>> END OF FILE: Studio/rooms/arcade/cabinet.js (file 1 of 3, 62 lines) <<<<<