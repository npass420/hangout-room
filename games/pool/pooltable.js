// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/pooltable.js <<<<<
// The pool table for the billiard room: a full size 9 foot table, modern and sleek, black and red.
//   Bed:      deep red cloth (your cloth tile, dyed red) over the slate, real holes cut for the six pockets (so balls
//             can drop in later)
//   Cushions: red cloth rubber cushions between the pockets, their noses at ball height, their ends angled into the
//             pocket jaws the way real ones are
//   Rails:    wide piano black lacquer rails with a fine gold stitch line round the outer edge, round mother of pearl
//             sights set in the top, brushed brass caps wrapping the four outer corners
//   Pockets:  black leather drop pockets hanging under each hole (your leather tile)
//   Body:     glossy black, its sides sloping in from the rails, a thin red lacquer line round it; standing on two
//             black pedestal blocks with red lacquer edges and brushed brass shoes at their feet (from your table picture)
// Everything is sized for play: the numbers are exported so the game can use the same table.
//   TABLE      { L, W, BED, NOSE, CUSH, CUSH_H, OX, OZ, CUSHIONS, POCKETS: [{ x, z, r }] }   the playing field (cushion
//              nose to cushion nose), the cloth's height, the cushion noses' height above it, the cushions' depth and
//              top, the table's outside half sizes, each cushion's layout (for the physics), each pocket hole
//   table()    the table, standing on y = 0, centered, long way along x (meters)
//   build()    the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { make } from '../../shared/materials.js';

const L = 2.54, W = 1.27;          // the playing field, cushion nose to cushion nose (a 9 foot table)
const BED = 0.76;                  // the cloth's height off the floor
const CUSH = 0.05;                 // the cushions' depth, nose to back
const CUSH_H = 0.045;              // the cushions' top above the cloth (the rails' top is level with it)
const NOSE = 0.036;                // the cushion noses above the cloth (about two thirds of a ball up)
const RAIL = 0.17;                 // the wood rail's width on top
const RAIL_DEEP = 0.11;            // the rail's thickness
const X = L / 2 + CUSH, Z = W / 2 + CUSH;   // the cloth's edge (the back of the cushions)
const OX = X + RAIL, OZ = Z + RAIL;         // the table's outside edge
const CORNER_R = 0.062, CORNER_IN = 0.026;  // corner pocket holes: their size, and how far in from the cloth's corner
const SIDE_R = 0.064, SIDE_IN = -0.012;     // side pocket holes (set back behind the cushion line, so the cloth's edge runs straight across the mouth)

// the six cushions: which way each runs, its back's line, which way its nose faces, where its nose ends, and how far its
// back runs on past each end (the jaw faces into the pockets)
const CJ = 0.05, SJ = 0.006;    // (jaws: each cushion's back runs on a little past its nose toward the pocket, so the mouth narrows into the throat)
const cm = 0.082, sm = 0.07;    // (where the noses stop: from the corners, and from the side pockets' middles)
const CUSHIONS = [
  ['x', -Z, 1, -L / 2 + cm, -sm, CJ, SJ], ['x', -Z, 1, sm, L / 2 - cm, SJ, CJ],
  ['x', Z, -1, -L / 2 + cm, -sm, CJ, SJ], ['x', Z, -1, sm, L / 2 - cm, SJ, CJ],
  ['z', -X, 1, -W / 2 + cm, W / 2 - cm, CJ, CJ], ['z', X, -1, -W / 2 + cm, W / 2 - cm, CJ, CJ]
].map(([along, at, inward, a0, a1, j0, j1]) => ({ along, at, inward, a0, a1, j0, j1, depth: CUSH }));

export const TABLE = {
  L, W, BED, NOSE, CUSH, CUSH_H, OX, OZ, CUSHIONS,
  POCKETS: [
    ...[-1, 1].flatMap(sx => [-1, 1].map(sz => ({ x: sx * (X - CORNER_IN), z: sz * (Z - CORNER_IN), r: CORNER_R, corner: true }))),
    ...[-1, 1].map(sz => ({ x: 0, z: sz * (Z - SIDE_IN), r: SIDE_R, corner: false }))
  ]
};

// ---------- The cloth's outline with the pockets cut in (inner: notches into the cloth; outer: bulges into the rail) ----------
// Worked in the shape's flat space (u = x, v = z), going round counterclockwise.
function pocketOutline(path, out) {
  const P = TABLE.POCKETS;
  const at = (sx, sz) => P.find(p => p.corner && Math.sign(p.x) === sx && Math.sign(p.z) === sz);
  const side = sz => P.find(p => !p.corner && Math.sign(p.z) === sz);
  const half = (p, edge, alongIsX) => Math.sqrt(Math.max(0, p.r * p.r - (alongIsX ? (edge - p.z) : (edge - p.x)) ** 2));
  const arc = (p, ax, az, bx, bz) => {
    const a0 = Math.atan2(az - p.z, ax - p.x), a1 = Math.atan2(bz - p.z, bx - p.x);
    path.absarc(p.x, p.z, p.r, a0, a1, !out);   // (into the cloth: the short way round through the table; out: round the far side)
  };
  const bl = at(-1, -1), br = at(1, -1), tr = at(1, 1), tl = at(-1, 1), sb = side(-1), st = side(1);
  const dbx = half(bl, -Z, true);
  path.moveTo(bl.x + dbx, -Z);
  const hs = half(sb, -Z, true);
  path.lineTo(sb.x - hs, -Z); arc(sb, sb.x - hs, -Z, sb.x + hs, -Z);
  const dbr = half(br, -Z, true), dbrS = half(br, X, false);
  path.lineTo(br.x - dbr, -Z); arc(br, br.x - dbr, -Z, X, br.z + dbrS);
  const dtrS = half(tr, X, false), dtr = half(tr, Z, true);
  path.lineTo(X, tr.z - dtrS); arc(tr, X, tr.z - dtrS, tr.x - dtr, Z);
  const ht = half(st, Z, true);
  path.lineTo(st.x + ht, Z); arc(st, st.x + ht, Z, st.x - ht, Z);
  const dtl = half(tl, Z, true), dtlS = half(tl, -X, false);
  path.lineTo(tl.x + dtl, Z); arc(tl, tl.x + dtl, Z, -X, tl.z - dtlS);
  const dblS = half(bl, -X, false);
  path.lineTo(-X, bl.z + dblS); arc(bl, -X, bl.z + dblS, bl.x + dbx, -Z);
  return path;
}
const flat = g => { g.rotateX(-Math.PI / 2); return g; };   // (lying flat, facing up; the table's the same both ways round, so v's sign doesn't matter)

// ---------- A cushion: a green cloth rubber strip from one pocket to the next, its ends angled into the jaws ----------
// along: which way it runs ('x' or 'z'); at: its back's line; inward: which way the nose points (+1 / -1);
// a0, a1: where its nose ends along that way; j0, j1: how much further (+) or shorter (-) its back runs at each end.
const PROFILE = (() => {   // (depth from the back, 0 .. 1 at the nose; height above the cloth)
  const pts = [[0, 0], [0, CUSH_H], [0.82, CUSH_H], [0.93, CUSH_H - 0.003]];
  for (let i = 0; i <= 6; i++) { const a = Math.PI / 2 - (i / 6) * Math.PI * 0.75; pts.push([1 - 0.07 * (1 - Math.cos(a)), NOSE + 0.009 * Math.sin(a) - 0.001]); }
  pts.push([0.86, 0.016], [0.6, 0.004], [0.3, 0]);
  return pts;
})();
function cushion(along, at, inward, a0, a1, j0, j1) {
  const n = PROFILE.length, pos = [], idx = [];
  const point = (f, h, end) => {   // (one corner of the strip: f how far toward the nose, end 0 or 1)
    const a = end ? a1 + j1 * (1 - f) : a0 - j0 * (1 - f);
    const across = at + inward * f * CUSH;
    return along === 'x' ? [a, BED + h, across] : [across, BED + h, a];
  };
  for (const end of [0, 1]) for (const [f, h] of PROFILE) pos.push(...point(f, h, end));
  for (let i = 0; i < n; i++) { const k = (i + 1) % n; idx.push(i, k, n + i, k, n + k, n + i); }
  for (let i = 1; i < n - 1; i++) { idx.push(0, i + 1, i); idx.push(n, n + i, n + i + 1); }   // (the two end caps)
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const ng = g.toNonIndexed();   // (sharp creases; the cloth is drawn both sides, so its winding doesn't matter)
  ng.computeVertexNormals();
  const p = ng.attributes.position;
  const uv = [];   // (the cloth's weave, laid along the strip)
  for (let i = 0; i < p.count; i++) uv.push((along === 'x' ? p.getX(i) : p.getZ(i)) * 3, p.getY(i) * 30);
  ng.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return ng;
}

export function table() {
  const g = new THREE.Group();
  const cloth = make('Billiard cloth, red'), wood = make('Lacquer, piano black'), red = make('Lacquer, red'), gold = make('Brass, old'), hide = make('Leather, black'), nacre = make('Mother of pearl');
  const clothBoth = cloth.clone(); clothBoth.side = THREE.DoubleSide;
  hide.side = THREE.DoubleSide;

  // the bed: the cloth, cut for the pockets, over the slate
  const bedShape = pocketOutline(new THREE.Shape(), false);
  const bed = new THREE.Mesh(flat(new THREE.ShapeGeometry(bedShape, 24)), cloth);
  {   // (the cloth's weave coordinates: meters across the table)
    const p = bed.geometry.attributes.position, uv = [];
    for (let i = 0; i < p.count; i++) uv.push(p.getX(i) * 3, p.getZ(i) * 3);
    bed.geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  bed.position.y = BED;
  bed.receiveShadow = true;
  bed.userData.poolBed = true;
  g.add(bed);
  // the slate under the cloth (seen down the pocket holes): dark, a little under the cloth
  const slate = new THREE.Mesh(new THREE.ExtrudeGeometry(pocketOutline(new THREE.Shape(), false), { depth: 0.035, bevelEnabled: false, curveSegments: 24 }),
    new THREE.MeshStandardMaterial({ color: 0x0b0d0c, roughness: 0.9 }));
  slate.geometry.rotateX(-Math.PI / 2);
  slate.position.y = BED - 0.036;
  g.add(slate);

  // the cushions
  const strips = CUSHIONS.map(c => cushion(c.along, c.at, c.inward, c.a0, c.a1, c.j0, c.j1));
  for (const s of strips) { const m = new THREE.Mesh(s, clothBoth); m.castShadow = m.receiveShadow = true; m.userData.poolCushion = true; g.add(m); }

  // the rails: one piece of mahogany all round, the pockets cut through it, a rounded edge on top
  const railShape = new THREE.Shape();
  railShape.moveTo(-OX, -OZ); railShape.lineTo(OX, -OZ); railShape.lineTo(OX, OZ); railShape.lineTo(-OX, OZ); railShape.lineTo(-OX, -OZ);
  railShape.holes.push(pocketOutline(new THREE.Path(), true));
  const railGeo = new THREE.ExtrudeGeometry(railShape, { depth: RAIL_DEEP - 0.006, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 3, curveSegments: 24 });
  railGeo.rotateX(-Math.PI / 2);
  {   // (the grain runs along each rail)
    const p = railGeo.attributes.position, uv = [];
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); uv.push(Math.abs(x) / OX > Math.abs(z) / OZ ? z * 2 + y : x * 0.8 + y, Math.abs(x) / OX > Math.abs(z) / OZ ? x * 0.4 : z * 2); }
    railGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  }
  railGeo.computeVertexNormals();
  const rail = new THREE.Mesh(railGeo, wood);
  rail.position.y = BED + CUSH_H - RAIL_DEEP;   // (its top, rounded edge and all, level with the cushions' tops)
  rail.castShadow = rail.receiveShadow = true;
  g.add(rail);

  // the sights: round mother of pearl dots set in the rails (three between each pair of pockets)
  const diamondGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.002, 24);   // (round sights, set flush)
  const railMid = RAIL / 2 + 0.002;
  const sights = [];
  for (const k of [-3, -2, -1, 1, 2, 3]) for (const s of [-1, 1]) sights.push([k * L / 8, s * (Z + railMid), 0]);
  for (const k of [-1, 0, 1]) for (const s of [-1, 1]) sights.push([s * (X + railMid), k * W / 4, Math.PI / 2]);
  for (const [x, z, r] of sights) {
    const d = new THREE.Mesh(diamondGeo, nacre);
    d.position.set(x, BED + CUSH_H + 0.0005, z); d.rotation.y = r;
    g.add(d);
  }

  // a leather pocket cup under each hole
  for (const p of TABLE.POCKETS) {
    // the leather pocket: a deep cup hanging under the hole, with a rolled lip
    const cup = new THREE.LatheGeometry([[0, -0.16], [0.03, -0.158], [0.052, -0.145], [p.r - 0.004, -0.11], [p.r + 0.002, -0.05], [p.r + 0.006, -0.01], [p.r + 0.006, 0]]
      .map(([r, y]) => new THREE.Vector2(r, y)), 32);
    const pk = new THREE.Mesh(cup, hide);
    pk.position.set(p.x, BED, p.z);
    g.add(pk);
  }

  // brushed brass caps wrapping the four outer corners of the rails, and a fine gold stitch line round the top edge
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cap = new THREE.Group();
    const top = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.008, 0.11, 2, 0.003), gold);
    top.position.set(-0.05, 0.004, -0.05);
    const sideA = new THREE.Mesh(new RoundedBoxGeometry(0.11, RAIL_DEEP * 0.75, 0.008, 2, 0.003), gold);
    sideA.position.set(-0.05, -RAIL_DEEP * 0.375, 0.004);
    const sideB = new THREE.Mesh(new RoundedBoxGeometry(0.008, RAIL_DEEP * 0.75, 0.11, 2, 0.003), gold);
    sideB.position.set(0.004, -RAIL_DEEP * 0.375, -0.05);
    cap.add(top, sideA, sideB);
    cap.position.set(sx * OX, BED + CUSH_H, sz * OZ);
    cap.scale.set(sx, 1, sz);
    g.add(cap);
  }
  {
    const stitch = new THREE.MeshPhysicalMaterial({ color: 0xc89a52, metalness: 0.6, roughness: 0.45 });
    const lx = OX - 0.012, lz = OZ - 0.012, y = BED + CUSH_H + 0.0006;
    for (const [w, d, x, z] of [[lx * 2 - 0.22, 0.0025, 0, lz], [lx * 2 - 0.22, 0.0025, 0, -lz], [0.0025, lz * 2 - 0.22, lx, 0], [0.0025, lz * 2 - 0.22, -lx, 0]]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(w, 0.001, d), stitch);
      st.position.set(x, y, z);
      g.add(st);
    }
  }

  // the body: glossy black, its sides sloping in under the rails, a thin red line round it
  const bodyTop = BED + CUSH_H - RAIL_DEEP, bodyH = 0.2;
  const taper = (geo, h, k) => {   // (narrower toward the bottom by k)
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const f = 1 - k * (h / 2 - p.getY(i)) / h; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); }
    geo.computeVertexNormals();
    return geo;
  };
  const body = new THREE.Mesh(taper(new RoundedBoxGeometry(OX * 2 - 0.01, bodyH, OZ * 2 - 0.01, 4, 0.04), bodyH, 0.07), wood);
  body.position.y = bodyTop - bodyH / 2;
  body.castShadow = body.receiveShadow = true;
  g.add(body);
  const line = new THREE.Mesh(taper(new RoundedBoxGeometry(OX * 2 - 0.004, 0.01, OZ * 2 - 0.004, 2, 0.004), bodyH, 0), red);
  line.scale.set(1 - 0.07 * 0.2, 1, 1 - 0.07 * 0.2);
  line.position.y = bodyTop - bodyH * 0.2;
  g.add(line);

  // two black pedestal blocks under the ends, red lacquer down their four edges, brushed brass shoes at their feet
  const legH = bodyTop - bodyH;
  const legX = OX * 0.62, legT = 0.34, legD = OZ * 1.15;
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(legT, legH + 0.02, legD, 2, 0.008), wood);
    leg.position.set(s * legX, (legH + 0.02) / 2, 0);
    leg.castShadow = leg.receiveShadow = true;
    g.add(leg);
    for (const ex of [-1, 1]) for (const ez of [-1, 1]) {
      const edge = new THREE.Mesh(new RoundedBoxGeometry(0.014, legH - 0.06, 0.014, 2, 0.004), red);
      edge.position.set(s * legX + ex * (legT / 2 - 0.004), (legH - 0.06) / 2 + 0.05, ez * (legD / 2 - 0.004));
      g.add(edge);
    }
    for (const ez of [-1, 1]) {
      const shoe = new THREE.Mesh(new RoundedBoxGeometry(legT + 0.05, 0.035, 0.17, 3, 0.012), gold);
      shoe.position.set(s * legX, 0.0175, ez * (legD / 2 - 0.03));
      shoe.castShadow = true;
      g.add(shoe);
    }
  }
  return g;
}

export function build() { return table(); }
// >>>>> END OF FILE: Haven/rooms/olympus/pooltable.js <<<<<
