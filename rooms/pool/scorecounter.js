// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/scorecounter.js <<<<<
// A billiard score counter for the wall, after Nate's Kindroid one: a long glossy black frame with a thin dark wood
// inner border, two gold rods across it with gold ball ends, each strung with a row of red beads and a few ivory ones
// pushed to the sides (a game's score kept the old way).
//   scoreCounter()   against a wall: its back on z = 0, facing +z, its middle at y = 0
//   build()          the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { make } from '../../shared/materials.js';

const W = 0.9, H = 0.3, D = 0.05;

export function scoreCounter() {
  const g = new THREE.Group();
  const black = make('Wood, black lacquer'), gold = make('Gold, polished'), wood = make('Mahogany, polished');
  const add = (m, x, y, z) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  // the frame: a black box, a thin wood border on its face, a black inset panel
  add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 3, 0.012), black), 0, 0, D / 2);
  add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.05, H - 0.05, 0.004), wood), 0, 0, D + 0.001);
  add(new THREE.Mesh(new THREE.BoxGeometry(W - 0.075, H - 0.075, 0.006), black), 0, 0, D + 0.003);
  // two rods, gold, ball ended, each strung with beads
  const red = new THREE.MeshPhysicalMaterial({ color: 0xa3141c, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  const ivory = new THREE.MeshPhysicalMaterial({ color: 0xf0e6d0, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  const bead = new THREE.SphereGeometry(0.0115, 16, 12);
  const rodLen = W - 0.13, z = D + 0.03;
  [[0.05, 7, 3], [-0.06, 4, 6]].forEach(([y, left, right], row) => {   // (each row: some ivory pushed left, the red, some ivory pushed right)
    const rod = add(new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, rodLen, 12), gold), 0, y, z);
    rod.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 12), gold), s * rodLen / 2, y, z);
      const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, z - D, 10), gold), s * rodLen / 2, y, D + (z - D) / 2);
      post.rotation.x = Math.PI / 2;
    }
    const step = 0.0215;
    let x = -rodLen / 2 + 0.02;
    for (let i = 0; i < left; i++, x += step) add(new THREE.Mesh(bead, ivory), x, y, z).scale.set(0.85, 1, 1);
    x += 0.06 + row * 0.05;
    for (let i = 0; i < 15; i++, x += step) add(new THREE.Mesh(bead, red), x, y, z).scale.set(0.85, 1, 1);
    x = rodLen / 2 - 0.02 - (right - 1) * step;
    for (let i = 0; i < right; i++, x += step) add(new THREE.Mesh(bead, ivory), x, y, z).scale.set(0.85, 1, 1);
  });
  return g;
}

export function build() { const g = scoreCounter(); g.position.y = 1.4; return g; }
// >>>>> END OF FILE: Haven/rooms/olympus/scorecounter.js <<<<<
