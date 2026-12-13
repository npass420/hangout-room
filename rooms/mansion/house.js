// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/mansion/house.js <<<<<
// Builds the Mansion's floor 1 from plan.js: every room's walls, floor, ceiling, woodwork and furniture, the doors,
// the Grand Foyer, and the Stair Hall with its hidden stairs.
//   Walls:      wallpaper above a paneled wainscot (raised panels, a chair rail, a tall baseboard), crown molding
//               round the ceiling, and a carved door casing with a cornice and a gold keystone round every door.
//   Doors:      real double doors that swing open, away from you, as anyone walks up, and close behind.
//   Names:      no room names on the walls (Nate, Dec 12): the list of names is kept, switched off by NAMES_ON_WALLS.
//   Light:      a brass and crystal chandelier in every room, candles everywhere; the few real lights in the house
//               (6 on a computer, 3 on a phone) follow you, lighting the rooms nearest you, fading as they move.
//   The stairs: in the Stair Hall, a grand stair: one wide flight up the middle to a landing, splitting into two
//               flights that turn back up to two landings at floor 2's doors (not built yet: they're locked).
//               Hidden until you first walk into the hall; then they rise out of the floor.
// buildHouse({ envMap, phone }) gives back:
//   { group, solids, doors, rooms, stairs, portalSpot, floor2Doors, tick(dt, t, people), roomAt(x, z), isFloor(mesh),
//     plaques, ready (a promise: every picture loaded) }
//   solids: boxes you can't walk through, { x0, x1, z0, z1, y0, y1, on } (on: false while a door is open, the stairs
//   hidden, ...); people: [{ x, y, z }] (you first), for the doors and the lights.
// =====================================================================================================================
import * as THREE from 'three';
import { PLAN, CELL, WALL, DOOR_W, DOOR_H, cellX, cellZ } from './plan.js';
import { setEnv, makeShared, MAT, Batch, boxW, planeW, at, wallFrame, mul, paperMat, woodMat, furnMat, floorMat, ceilingMat, rugMat,
         velvetMat, flames, loaded, rnd } from './kit.js';
import * as P from './props.js';
import { wallText } from '../../ui/walltext.js';

const W2 = WALL / 2, HALF = CELL / 2, DW = DOOR_W / 2, WAIN = 1.0, PI = Math.PI;
const NAMES_ON_WALLS = false;   // (each room's name in gold on its wall: off)

export function buildHouse({ envMap, phone }) {
  setEnv(envMap);
  makeShared();
  const group = new THREE.Group();
  const B = new Batch();
  const solids = [];
  const solid = (x0, x1, z0, z1, y0, y1) => { const s = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, on: true }; solids.push(s); return s; };
  const { rooms, segs } = PLAN;
  const floorMats = new Set();
  const anchors = [];     // where the real lights can go: { x, y, z, color, power, flicker }
  const plaques = [];     // { room, text }

  // which room owns each grid square
  const ownerOf = new Map();
  for (const rm of rooms) for (const [c, r] of rm.cells) ownerOf.set(c + ',' + r, rm.id);
  function roomAt(x, z) {
    const c = Math.floor((x + CELL * 3.5) / CELL), r = Math.floor((CELL * 2.5 - z) / CELL);
    const id = ownerOf.get(c + ',' + r);
    return id === undefined ? -1 : id;
  }

  // ---------- The faces of every wall, each room's side its own ----------
  for (const rm of rooms) rm.faces = [];
  for (const s of segs) {
    const sides = s.axis === 'z' ? [[s.a, -1, 0], [s.b, 1, 0]] : [[s.a, 0, 1], [s.b, 0, -1]];
    for (const [id, nx, nz] of sides) if (id >= 0) rooms[id].faces.push({ seg: s, nx, nz, F: wallFrame(s.x, s.z, nx, nz) });
  }
  function face(rm, f) {
    const th = rm.theme, h = rm.h, s = f.seg, F = f.F;
    const paper = paperMat(th), wood = woodMat(th.wood);
    const spans = s.door ? [[-HALF, -DW], [DW, HALF]] : [[-HALF, HALF]];
    const trim = (len, mid) => {
      B.add(boxW(len, 0.16, 0.1, 1.2), wood, mul(F, at(mid, h - 0.08, W2 + 0.05)));
      B.add(boxW(len, 0.05, 0.18, 1.2), wood, mul(F, at(mid, h - 0.025, W2 + 0.09)));
      B.add(boxW(len, 0.03, 0.05, 1.2), MAT.gold, mul(F, at(mid, h - 0.175, W2 + 0.025)));
      if (h > 5) B.add(boxW(len, 0.1, 0.07, 1.2), wood, mul(F, at(mid, 4.25, W2 + 0.035)));
    };
    for (const [u0, u1] of spans) {
      const len = u1 - u0, mid = (u0 + u1) / 2;
      B.add(planeW(len, h - WAIN, paper.tile), paper.mat, mul(F, at(mid, WAIN + (h - WAIN) / 2, W2)));
      B.add(planeW(len, WAIN, 1.2), wood, mul(F, at(mid, WAIN / 2, W2 + 0.001)));
      const n = Math.max(1, Math.round(len / 1.0)), pw = len / n;
      for (let i = 0; i < n; i++) B.add(boxW(pw - 0.2, WAIN - 0.44, 0.024, 1.2), wood, mul(F, at(u0 + pw * (i + 0.5), 0.22 + (WAIN - 0.44) / 2 + 0.03, W2 + 0.012)));
      B.add(boxW(len, 0.2, 0.05, 1.2), wood, mul(F, at(mid, 0.1, W2 + 0.025)));
      B.add(boxW(len, 0.07, 0.06, 1.2), wood, mul(F, at(mid, WAIN, W2 + 0.03)));
      trim(len, mid);
    }
    if (s.door) {
      B.add(planeW(DOOR_W, h - DOOR_H, paper.tile), paper.mat, mul(F, at(0, (DOOR_H + h) / 2, W2)));
      trim(DOOR_W, 0);
      for (const sx of [-1, 1]) {
        B.add(boxW(0.16, DOOR_H + 0.08, 0.07), wood, mul(F, at(sx * (DW + 0.08), (DOOR_H + 0.08) / 2, W2 + 0.035)));
        B.add(boxW(0.21, 0.26, 0.09), wood, mul(F, at(sx * (DW + 0.08), 0.13, W2 + 0.045)));
      }
      B.add(boxW(DOOR_W + 0.42, 0.16, 0.09), wood, mul(F, at(0, DOOR_H + 0.16, W2 + 0.045)));
      B.add(boxW(DOOR_W + 0.62, 0.07, 0.16), wood, mul(F, at(0, DOOR_H + 0.275, W2 + 0.08)));
      B.add(boxW(0.14, 0.2, 0.05), MAT.gold, mul(F, at(0, DOOR_H + 0.14, W2 + 0.115)));
    }
  }
  for (const rm of rooms) for (const f of rm.faces) face(rm, f);

  // ---------- Wall solids, door jambs and the doors themselves ----------
  const doors = [];
  const leafParts = (() => {   // one leaf, hinged at x 0, reaching +x (the right-hand leaf is this, mirrored)
    const LW = DW - 0.012, LH = DOOR_H - 0.015;
    const wood = [], brass = [];
    const add = (list, g, x, y, z) => { g = g.toNonIndexed(); g.translate(x, y, z); list.push(g); };
    add(wood, new THREE.BoxGeometry(LW, LH, 0.055), LW / 2, LH / 2, 0);
    for (const z of [-0.034, 0.034]) {
      add(wood, new THREE.BoxGeometry(LW - 0.2, LH * 0.44, 0.016), LW / 2, LH * 0.69, z);
      add(wood, new THREE.BoxGeometry(LW - 0.2, LH * 0.26, 0.016), LW / 2, LH * 0.23, z);
      add(brass, new THREE.BoxGeometry(LW - 0.24, 0.012, 0.012), LW / 2, LH * 0.69 + LH * 0.22 + 0.02, z * 1.25);
      add(brass, new THREE.BoxGeometry(0.05, 0.2, 0.01), LW - 0.08, 1.0, z * 0.95);
      add(brass, new THREE.SphereGeometry(0.034, 14, 10), LW - 0.08, 1.0, z * 2);
    }
    for (const y of [0.3, LH - 0.3]) add(brass, new THREE.BoxGeometry(0.02, 0.12, 0.07), 0.01, y, 0);
    const merge = list => { const g = list[0].clone(); const all = list; return all.length === 1 ? g : (() => { const pos = [], nor = [], uv = []; for (const x of all) { pos.push(...x.attributes.position.array); nor.push(...x.attributes.normal.array); uv.push(...x.attributes.uv.array); } const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return m; })(); };
    return { wood: merge(wood), brass: merge(brass) };
  })();
  function makeLeaves(F, y = 0) {   // two leaves in a doorway, closed; gives back their hinges
    const g = new THREE.Group();
    g.matrixAutoUpdate = false; g.matrix.copy(mul(F, at(0, y, 0)));
    const hinges = [];
    for (const sx of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(sx * DW, 0, 0);
      const holder = new THREE.Group();
      holder.scale.x = -sx;   // (the left leaf reaches +x from its hinge, the right one -x)
      holder.add(new THREE.Mesh(leafParts.wood, MAT.door), new THREE.Mesh(leafParts.brass, MAT.brass));
      hinge.add(holder);
      g.add(hinge);
      hinges.push(hinge);
    }
    group.add(g);
    return hinges;
  }
  for (const s of segs) {
    const hA = s.a >= 0 ? rooms[s.a].h : 0, hB = s.b >= 0 ? rooms[s.b].h : 0, H = Math.max(hA, hB);
    const along = s.axis === 'x';
    const box = (a0, a1, w0, w1, y0, y1) => along ? solid(s.x + a0, s.x + a1, s.z + w0, s.z + w1, y0, y1) : solid(s.x + w0, s.x + w1, s.z + a0, s.z + a1, y0, y1);
    if (!s.door) { box(-HALF - W2, HALF + W2, -W2, W2, 0, H); continue; }
    box(-HALF - W2, -DW, -W2, W2, 0, H);
    box(DW, HALF + W2, -W2, W2, 0, H);
    box(-DW, DW, -W2, W2, DOOR_H, H);
    const nx = s.axis === 'z' ? 1 : 0, nz = s.axis === 'z' ? 0 : 1;
    const F = wallFrame(s.x, s.z, nx, nz);
    for (const sx of [-1, 1]) B.add(boxW(0.05, DOOR_H, WALL + 0.012), MAT.mahogany, mul(F, at(sx * (DW - 0.025), DOOR_H / 2, 0)));
    B.add(boxW(DOOR_W, 0.05, WALL + 0.012), MAT.mahogany, mul(F, at(0, DOOR_H - 0.025, 0)));
    B.add(boxW(DOOR_W + 0.02, 0.02, WALL + 0.04), MAT.marble, mul(F, at(0, 0.01, 0)));
    const hinges = makeLeaves(F);
    doors.push({ x: s.x, z: s.z, nx, nz, hinges, k: 0, side: 1, solid: box(-DW, DW, -0.06, 0.06, 0, DOOR_H) });
  }

  // ---------- Floors, ceilings, chandeliers, rugs ----------
  for (const rm of rooms) {
    const th = rm.theme, x0 = rm.x0 + W2, x1 = rm.x1 - W2, z0 = rm.z0 + W2, z1 = rm.z1 - W2, w = x1 - x0, d = z1 - z0;
    const fm = floorMat(th);
    floorMats.add(fm.mat);
    const fg = planeW(w, d, fm.tile); fg.rotateX(-PI / 2);
    B.add(fg, fm.mat, at(rm.cx, 0, rm.cz));
    const cm = ceilingMat(th);
    const cg = planeW(w, d, cm.tile); cg.rotateX(PI / 2);
    B.add(cg, cm.mat, at(rm.cx, rm.h, rm.cz));
    const big = rm.id === PLAN.foyer || rm.id === PLAN.hall;
    const ch = big ? [rm.cx, rm.id === PLAN.foyer ? 9 : rm.cz] : [rm.cx, rm.cz];
    const sc = rm.id === PLAN.foyer ? 1.9 : rm.id === PLAN.hall ? 2.1 : 1, drop = big ? 2.2 : 1.25;
    B.add(new THREE.CylinderGeometry(0.5 * sc, 0.56 * sc, 0.05, 40), MAT.cream, at(ch[0], rm.h - 0.025, ch[1]));
    B.add(new THREE.TorusGeometry(0.42 * sc, 0.025, 8, 40).rotateX(PI / 2), MAT.gold, at(ch[0], rm.h - 0.05, ch[1]));
    P.chandelier(B, at(ch[0], rm.h - drop, ch[1], 0, sc), { rod: (drop - 0.2 * sc) / sc });
    const col = new THREE.Color(th.light);
    if (rm.id === PLAN.foyer) for (const z of [12, 6]) anchors.push({ x: 0, y: 4.9, z, color: col, power: 34, room: rm.id });
    else if (rm.id === PLAN.hall) for (const x of [-4.5, 4.5]) anchors.push({ x, y: 6.4, z: rm.cz, color: col, power: 40, room: rm.id });
    else anchors.push({ x: rm.cx, y: rm.h - 1.5, z: rm.cz, color: col, power: 15, room: rm.id });
  }

  // ---------- Furnishing the themed rooms ----------
  const doorZones = segs.filter(s => s.door).map(s => s.axis === 'x'
    ? { x0: s.x - DW - 0.35, x1: s.x + DW + 0.35, z0: s.z - 1.45, z1: s.z + 1.45 }
    : { x0: s.x - 1.45, x1: s.x + 1.45, z0: s.z - DW - 0.35, z1: s.z + DW + 0.35 });
  function worldBox(m, fp) {
    const b = new THREE.Box3();
    for (const x of [fp.x0, fp.x1]) for (const z of [fp.z0, fp.z1]) b.expandByPoint(new THREE.Vector3(x, 0, z).applyMatrix4(m));
    return { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z };
  }
  const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
  const clearOfDoors = wb => !doorZones.some(z => hits(z, wb));
  function place(build, m, opts, { block = true, check = true } = {}) {   // build it there, unless it would stand in a doorway
    const probe = new Batch(), had = flames.length;
    const fp = build(probe, m, opts);
    const wb = worldBox(m, fp);
    if (check && !clearOfDoors(wb)) { flames.length = had; return null; }
    for (const [mat, list] of probe.lists) for (const g of list) B.add(g, mat);
    if (block) solid(wb.x0, wb.x1, wb.z0, wb.z1, 0, fp.h);
    if (fp.live) { group.add(fp.live); lives.push(fp.tick); }   // (the parts that move, like a clock's hands)
    return { fp, wb };
  }
  const fires = [];
  const lives = [];
  function furnish(rm) {
    const th = rm.theme, wood = furnMat(th.wood), velvet = velvetMat(th.rug ? th.rug[0] : th.wall[0]);
    const felt = velvetMat('#14502e');
    const entry = rm.parentSeg ? rm.faces.find(f => f.seg === rm.parentSeg) : null;
    const en = entry ? [entry.nx, entry.nz] : [0, -1];   // (the way you face as you come in)
    const far = rm.faces.find(f => f.nx === -en[0] && f.nz === -en[1]);
    // the wall spans left free (u along each face), for pieces against the walls and for paintings
    for (const f of rm.faces) {
      f.wallSpans = f.seg.door ? [[-1.95, -1.15], [1.15, 1.95]] : [[-1.95, 1.95]];
      f.artSpans = f.seg.door ? [[-2.55, -1.15], [1.15, 2.55]] : [[-2.55, 2.55]];
    }
    const takeSpan = (min, prefer) => {
      let best = null;
      for (const f of rm.faces) for (const s of f.wallSpans) {
        const len = s[1] - s[0];
        if (len < min) continue;
        const score = len + (prefer && f === prefer ? 10 : 0) + (f === entry ? -5 : 0);
        if (!best || score > best.score) best = { f, s, score };
      }
      if (!best) return null;
      best.f.wallSpans = best.f.wallSpans.filter(x => x !== best.s);
      return best;
    };
    const blockArt = (f, u0, u1) => { f.artSpans = f.artSpans.flatMap(([a, b]) => (u1 <= a || u0 >= b) ? [[a, b]] : [[a, Math.max(a, u0)], [Math.min(b, u1), b]].filter(([p, q]) => q - p > 0.6)); };
    const onWall = (f, u) => mul(f.F, at(u, 0, W2));
    const C = (ox, oz, ry) => at(rm.cx + ox, 0, rm.cz + oz, ry);
    const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * 2.3, b * 2.3]);
    let center = false, rug = false;
    const ax = en[0] !== 0 ? 'z' : 'x';   // (center pieces run across the way you came in)
    for (const kind of th.props) {
      if (kind === 'books') {
        for (let k = 0; k < 2; k++) {
          const sp = takeSpan(0.7, far); if (!sp) break;
          const len = sp.s[1] - sp.s[0], n = Math.max(1, Math.floor(len / 1.05)), uw = len / n;
          for (let i = 0; i < n; i++) place(P.bookcase, onWall(sp.f, sp.s[0] + uw * (i + 0.5)), { w: uw - 0.02, wood });
          blockArt(sp.f, sp.s[0], sp.s[1]);
        }
      } else if (kind === 'fire') {
        const sp = takeSpan(2.6, far); if (!sp) continue;
        const u = (sp.s[0] + sp.s[1]) / 2, r = place(P.fireplace, onWall(sp.f, u), { wood });
        if (r) {
          fires.push(r.fp.fire);
          anchors.push({ x: r.fp.fire.x, y: 0.7, z: r.fp.fire.z, color: new THREE.Color('#ff8a3a'), power: 5, flicker: true, room: rm.id });
          P.painting(B, onWall(sp.f, u), { w: 1.1, h: 0.8, y: 2.55, i: rm.id, light: false });
          for (const du of [-1.35, 1.35]) P.sconce(B, mul(onWall(sp.f, u + du), at(0, 2.0, 0)));
          blockArt(sp.f, sp.s[0], sp.s[1]);
          const keep = sp.s;   // (the rest of that wall stays free for something else)
          if (keep[0] < u - 1.3) sp.f.wallSpans.push([keep[0], u - 1.3]);
          if (keep[1] > u + 1.3) sp.f.wallSpans.push([u + 1.3, keep[1]]);
        }
      } else if (kind === 'piano') {
        const sp = takeSpan(1.6); if (!sp) continue;
        const u = (sp.s[0] + sp.s[1]) / 2;
        if (place(P.piano, onWall(sp.f, u), { velvet })) blockArt(sp.f, u - 0.8, u + 0.8);
      } else if (kind === 'clocks') {
        const sp = takeSpan(0.7); if (!sp) continue;
        const len = sp.s[1] - sp.s[0], n = Math.min(3, Math.max(1, Math.floor(len / 0.9)));
        for (let i = 0; i < n; i++) place(P.clock, onWall(sp.f, sp.s[0] + len / n * (i + 0.5)), { wood, phase: rm.id + i * 2.1 });
        blockArt(sp.f, sp.s[0], sp.s[1]);
      } else if (kind === 'statues') {
        let n = 0;
        for (const c of corners) if (!c.used && n < 4) { if (place(P.pedestal, C(c[0], c[1], 0), { kind: rm.id + n })) { c.used = true; n++; } }
      } else if (kind === 'plants') {
        for (const c of corners) if (!c.used) { if (place(P.plant, C(c[0], c[1], rnd() * 6), { big: rnd() < 0.4 })) c.used = true; }
        if (!center && place(P.planter, C(0, 0, 0), { wood })) center = true;
      } else if (kind === 'globe') {
        const c = corners.find(c => !c.used);
        if (c && place(P.globe, C(c[0] * 0.92, c[1] * 0.92, 0), { wood })) c.used = true;
      } else if (center) continue;
      else if (kind === 'sofa') {
        for (const axis of [ax, ax === 'x' ? 'z' : 'x']) {   // two sofas facing over a low table, across the room or along it
          const o = axis === 'x' ? [[0, 1.08, PI], [0, -1.08, 0]] : [[1.08, 0, -PI / 2], [-1.08, 0, PI / 2]];
          const probe = new Batch();
          const boxes = o.map(([x, z, ry]) => worldBox(C(x, z, ry), P.sofa(probe, C(x, z, ry), { velvet, wood })));
          if (!boxes.every(clearOfDoors)) continue;
          for (const [x, z, ry] of o) place(P.sofa, C(x, z, ry), { velvet, wood });
          place(P.coffeeTable, C(0, 0, axis === 'x' ? 0 : PI / 2), { wood, w: 1.0, d: 0.5 });
          center = rug = true;
          break;
        }
      } else if (kind === 'dining') {
        for (const long of [true, false]) {
          for (const ry of [ax === 'x' ? 0 : PI / 2, ax === 'x' ? PI / 2 : 0]) if (!center && place(P.diningSet, C(0, 0, ry), { velvet, wood, long })) center = rug = true;
          if (center) break;
        }
      } else if (kind === 'cards') {
        if (place(P.cardTable, C(0, 0, 0.3), { velvet, wood, felt })) center = rug = true;
      } else if (kind === 'desk') {
        const ry = Math.atan2(en[0], en[1]) + PI;   // (whoever sits at it faces the door you came in by)
        if (place(P.desk, C(en[0] * 0.3, en[1] * 0.3, ry), { velvet, wood })) center = rug = true;
      } else if (kind === 'pews') {
        const ry = Math.atan2(en[0], en[1]);   // (facing away from the door you came in by, toward the altar)
        if (far && !far.seg.door) { place(P.altar, onWall(far, 0), { wood }); blockArt(far, -1.2, 1.2); far.wallSpans = []; }
        for (const d of [-1.2, -0.35, 0.5, 1.35]) for (const sx of [-1, 1]) {   // (rows either side of a middle aisle)
          const ox = en[0] * d - en[1] * sx * 1.3, oz = en[1] * d + en[0] * sx * 1.3;
          place(P.pew, C(ox, oz, ry), { wood, velvet, L: 1.5 });
        }
        center = true;
      }
    }
    // paintings on the walls left bare: every one in a gallery-ish room, up to three anywhere else
    const many = th.props.includes('paintings');
    let left = many ? 99 : 3, pi = rm.id * 3;
    const spans = rm.faces.flatMap(f => f.artSpans.map(s => ({ f, s, len: s[1] - s[0] }))).sort((a, b) => b.len - a.len);
    for (const { f, s, len } of spans) {
      if (left <= 0 || len < 1.1) continue;
      const u = (s[0] + s[1]) / 2, w = Math.min(many ? 1.7 : 1.4, len - 0.4);
      P.painting(B, onWall(f, u), { w, h: Math.min(1.1, w * 0.72), y: 2.15, i: pi++ });
      left--;
    }
    if (th.rug && (rug || !center)) {
      const g = planeW(3.4, 3.0, 1); g.rotateX(-PI / 2);
      const m = rugMat(th); m.map.repeat.set(1 / 3.4, 1 / 3.0);
      B.add(g, m, at(rm.cx, 0.006, rm.cz, en[0] !== 0 ? PI / 2 : 0));
    }
    // its name in engraved gold, high on the wall facing you as you come in
    const pf = far || rm.faces[0];
    plaques.push({ room: rm.id, face: pf, text: rm.name, glow: th.wall[1] });
  }
  for (const rm of rooms) if (rm.id !== PLAN.foyer && rm.id !== PLAN.hall) furnish(rm);

  // ---------- The Grand Foyer ----------
  const foyer = rooms[PLAN.foyer];
  {
    const wood = furnMat(foyer.theme.wood);
    const BEAM = 0.42;   // (the ceiling beams' depth: the columns stop right under them, holding them up)
    for (const sx of [-1, 1]) for (const z of [14.0, 9.0, 4.0]) place(P.column, at(sx * 7.0, 0, z), { h: foyer.h - BEAM + 0.07 }, { check: false });
    place(P.roundTable, at(0, 0, 8.2), { wood });
    // the runner from the way in to the table, and a gold ringed medallion under the table
    const rg = planeW(2.2, 4.4, 1); rg.rotateX(-PI / 2);
    const runner = rugMat({ name: 'Foyer runner', rug: ['#5a0e16', '#c9a24a'] }); runner.map.repeat.set(1 / 2.2, 1 / 4.4);
    B.add(rg, runner, at(0, 0.006, 12.1));
    B.add(new THREE.TorusGeometry(1.9, 0.03, 6, 64).rotateX(PI / 2), MAT.gold, at(0, 0.0, 8.2));
    B.add(new THREE.TorusGeometry(2.05, 0.015, 6, 64).rotateX(PI / 2), MAT.gold, at(0, 0.0, 8.2));
    // the coffered ceiling: deep beams laid out on the columns (a beam over each row of columns, one down the middle,
    // and one across over each pair), so every column holds up a crossing
    const h = foyer.h, zs = [4.0, 9.0, 14.0], xs = [-7, -3.5, 0, 3.5, 7];
    for (const x of xs) {
      B.add(boxW(0.36, BEAM, 11.7, 1), MAT.cream, at(x, h - BEAM / 2, 9));
      B.add(boxW(0.06, 0.012, 11.7, 1), MAT.gold, at(x, h - BEAM - 0.006, 9));
    }
    for (const z of zs) {
      B.add(boxW(17.7, BEAM - 0.02, 0.36, 1), MAT.cream, at(0, h - (BEAM - 0.02) / 2, z));   // (a hair shallower, so the crossings never fight)
      for (let i = 0; i < xs.length - 1; i++) {   // the gold line under it, stopping at each crossing
        const x0 = xs[i] + 0.18, x1 = xs[i + 1] - 0.18;
        B.add(boxW(x1 - x0, 0.012, 0.06, 1), MAT.gold, at((x0 + x1) / 2, h - BEAM + 0.014, z));
      }
    }
    // paintings and sconces round the walls, but not the middle of the front wall (the way home hangs there)
    for (const f of foyer.faces) {
      const front = f.nz === -1 && Math.abs(f.seg.x) < 1;
      if (front) { for (const du of [-1.7, 1.7]) P.sconce(B, mul(f.F, at(du, 2.4, W2))); continue; }
      const spans = f.seg.door ? [[-2.55, -1.15], [1.15, 2.55]] : [[-2.55, 2.55]];
      for (const s of spans) {
        const len = s[1] - s[0], u = (s[0] + s[1]) / 2;
        if (len > 3) { P.painting(B, mul(f.F, at(u, 0, W2)), { w: 2.0, h: 1.45, y: 2.75, i: 7 + Math.round(f.seg.x + f.seg.z) }); }
        else P.sconce(B, mul(f.F, at(u, 2.5, W2)));
      }
    }
    plaques.push({ room: foyer.id, face: foyer.faces.find(f => f.nz === 1 && Math.abs(f.seg.x) < 1), text: 'Grand Foyer', glow: '#ffd27a', y: 3.75 });
  }
  const portalSpot = { x: 0, y: 1.75, z: foyer.z1 - W2 };   // the way home: the middle of the foyer's front wall

  // ---------- The Stair Hall, and its stairs (built hidden) ----------
  const hall = rooms[PLAN.hall];
  const stairs = new THREE.Group();
  stairs.visible = false;
  const SB = new Batch();
  const stairSolids = [];
  const sSolid = (...a) => { const s = solid(...a); s.on = false; stairSolids.push(s); return s; };
  const floor2Doors = [];
  {
    const zF = -10.9, RUN = 0.2, RISE = 0.175, N = 12, backZ = hall.z0 + W2;
    const step = (cx, w, zA, zB, top) => {   // a step from the floor up to `top`, between zA and zB
      const zc = (zA + zB) / 2, d = Math.abs(zB - zA);
      SB.add(boxW(w, top - 0.035, d, 1), MAT.blackwood, at(cx, (top - 0.035) / 2, zc));   // (the body stops under its marble cap)
      SB.add(boxW(w + 0.04, 0.035, d + 0.04, 1.4), MAT.marble, at(cx, top - 0.0175, zc));
      SB.add(boxW(Math.min(w * 0.55, 1.7), 0.012, d + 0.042, 1), MAT.runner, at(cx, top + 0.006, zc));
      SB.add(boxW(Math.min(w * 0.55, 1.7) + 0.08, 0.008, 0.02, 1), MAT.gold, at(cx, top + 0.01, zB > zA ? zA + 0.01 : zA - 0.01));
      sSolid(cx - w / 2, cx + w / 2, zA, zB, 0, top);
    };
    // the middle flight, straight back to the half landing
    for (let i = 0; i < N; i++) step(0, 3.2, zF - RUN * i, zF - RUN * (i + 1), RISE * (i + 1));
    const zL = zF - RUN * N, hL = RISE * N;   // (-13.3, 2.1)
    const LX = hall.x1 - W2;   // (the half landing runs the hall's whole width)
    SB.add(boxW(LX * 2, hL - 0.04, zL - backZ, 1.2), MAT.blackwood, at(0, (hL - 0.04) / 2, (zL + backZ) / 2));
    SB.add(boxW(LX * 2 + 0.04, 0.04, zL - backZ + 0.04, 1.6), MAT.marble, at(0, hL - 0.02, (zL + backZ) / 2));
    SB.add(boxW(3.2, 0.012, zL - backZ - 0.2, 1), MAT.runner, at(0, hL + 0.006, (zL + backZ) / 2));
    sSolid(-LX, LX, zL, backZ, 0, hL);
    for (const x of [-7.2, -2.6, 2.6, 7.2]) {   // raised panels on its front, either side of the middle flight
      SB.add(boxW(x * x > 20 ? 2.6 : 1.6, hL - 0.6, 0.03, 1.2), MAT.blackwood, at(x, hL / 2, zL + 0.02));
      SB.add(boxW(x * x > 20 ? 2.7 : 1.7, 0.04, 0.05, 1), MAT.gold, at(x, hL - 0.25, zL + 0.03));
    }
    // the two side flights, turning back toward the front up to floor 2
    for (const sx of [-1, 1]) {
      for (let i = 0; i < N; i++) step(sx * 4.7, 1.8, zL + RUN * i, zL + RUN * (i + 1), hL + RISE * (i + 1));
      // the landing at the top (a slab on two columns: you can walk under it)
      const x0 = sx * 3.2, x1 = sx * (hall.x1 - W2), zA = zF, zB = hall.z1 - W2, top = hL * 2;
      SB.add(boxW(Math.abs(x1 - x0), 0.26, zB - zA, 1.2), MAT.blackwood, at((x0 + x1) / 2, top - 0.17, (zA + zB) / 2));
      SB.add(boxW(Math.abs(x1 - x0) + 0.04, 0.04, zB - zA + 0.04, 1.6), MAT.marble, at((x0 + x1) / 2, top - 0.02, (zA + zB) / 2));
      SB.add(boxW(Math.abs(x1 - x0), 0.06, 0.08, 1), MAT.gold, at((x0 + x1) / 2, top - 0.27, zA - 0.02));
      sSolid(x0, x1, zA, zB, top - 0.3, top);
      for (const x of [sx * 3.35]) {
        P.column(SB, at(x, 0, zA + 0.15, 0, new THREE.Vector3(0.5, 1, 0.5)), { h: top - 0.3 });
        sSolid(x - 0.25, x + 0.25, zA - 0.1, zA + 0.4, 0, top - 0.3);
      }
      // floor 2's door up there (locked for now)
      const f = hall.faces.find(f => f.nz === -1 && Math.abs(f.seg.x - sx * 6) < 1);
      if (f) {
        const th = hall.theme, wood = woodMat(th.wood);
        for (const ex of [-1, 1]) SB.add(boxW(0.16, DOOR_H + 0.08, 0.07), wood, mul(f.F, at(ex * (DW + 0.08), top + (DOOR_H + 0.08) / 2, W2 + 0.035)));
        SB.add(boxW(DOOR_W + 0.42, 0.16, 0.09), wood, mul(f.F, at(0, top + DOOR_H + 0.16, W2 + 0.045)));
        SB.add(boxW(DOOR_W + 0.62, 0.07, 0.16), wood, mul(f.F, at(0, top + DOOR_H + 0.275, W2 + 0.08)));
        SB.add(boxW(0.14, 0.2, 0.05), MAT.gold, mul(f.F, at(0, top + DOOR_H + 0.14, W2 + 0.115)));
        SB.add(boxW(DOOR_W, DOOR_H, 0.04), MAT.soot, mul(f.F, at(0, top + DOOR_H / 2, W2 - 0.01)));
        const leaves = new THREE.Group();
        leaves.matrixAutoUpdate = false; leaves.matrix.copy(mul(f.F, at(0, top, W2 + 0.03)));
        for (const ex of [-1, 1]) {
          const hinge = new THREE.Group(); hinge.position.set(ex * DW, 0, 0);
          const holder = new THREE.Group(); holder.scale.x = -ex;
          const a = new THREE.Mesh(leafParts.wood, MAT.door), b = new THREE.Mesh(leafParts.brass, MAT.brass);
          a.userData.floor2 = b.userData.floor2 = true;
          holder.add(a, b); hinge.add(holder); leaves.add(hinge);
        }
        stairs.add(leaves);
        floor2Doors.push(leaves);
        sSolid(sx * 6 - DW, sx * 6 + DW, f.seg.z - 0.2, f.seg.z, top, top + DOOR_H);
        plaques.push({ room: hall.id, face: f, text: 'Floor 2', glow: '#ffd27a', y: top + DOOR_H + 0.62, height: 0.2, stairs: true });
      }
    }
    // the railings: a brass topped mahogany rail on cream balusters, up every open edge
    const rail = (xA, yA, zA, xB, yB, zB, every = 0.2) => {
      const a = new THREE.Vector3(xA, yA, zA), b = new THREE.Vector3(xB, yB, zB), len = a.distanceTo(b);
      const mid = a.clone().add(b).multiplyScalar(0.5), dir = b.clone().sub(a).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      SB.add(new THREE.CylinderGeometry(0.035, 0.035, len, 10), MAT.mahogany, new THREE.Matrix4().compose(mid.clone().add(new THREE.Vector3(0, 0.92, 0)), q, new THREE.Vector3(1, 1, 1)));
      const n = Math.max(1, Math.round(len / every));
      for (let i = 0; i <= n; i++) {
        const p = a.clone().lerp(b, i / n);
        SB.add(new THREE.CylinderGeometry(0.018, 0.026, 0.9, 8), MAT.cream, at(p.x, p.y + 0.45, p.z));
      }
      for (const p of [a, b]) {   // newel posts at the ends
        SB.add(boxW(0.14, 1.05, 0.14, 1), MAT.mahogany, at(p.x, p.y + 0.525, p.z));
        SB.add(new THREE.SphereGeometry(0.07, 14, 10), MAT.brass, at(p.x, p.y + 1.12, p.z));
      }
    };
    for (const sx of [-1, 1]) {
      rail(sx * 1.55, RISE, zF - 0.1, sx * 1.55, hL, zL);                    // up the middle flight
      rail(sx * 1.6, hL, zL, sx * 3.8, hL, zL, 0.16);                        // the landing's front edge, between the flights
      rail(sx * 5.6, hL, zL, sx * 8.7, hL, zL, 0.16);                        // and outside the side flights
      rail(sx * 3.8, hL + RISE, zL + 0.1, sx * 3.8, hL * 2, zF);             // up the inside of the side flight
      rail(sx * 3.2, hL * 2, zF, sx * 3.2, hL * 2, hall.z1 - W2 - 0.1, 0.16); // the top landing's inside edge
      rail(sx * 3.2, hL * 2, zF, sx * 3.8, hL * 2, zF, 0.16);
      rail(sx * 5.6, hL * 2, zF, sx * 8.7, hL * 2, zF, 0.16);
      sSolid(sx * 3.15, sx * 3.25, zF, hall.z1 - W2, hL * 2, hL * 2 + 1.0);
      sSolid(sx * 5.6, sx * 8.85, zF - 0.05, zF + 0.05, hL * 2, hL * 2 + 1.0);
      sSolid(sx * 3.2, sx * 3.8, zF - 0.05, zF + 0.05, hL * 2, hL * 2 + 1.0);
    }
    SB.build(stairs);
  }
  // the hall's walls: paintings where there's room, and its name
  {
    for (const f of hall.faces) {
      if (f.nz === -1) continue;   // (the front wall: the landings run along it)
      const spans = f.seg.door ? [[-2.55, -1.15], [1.15, 2.55]] : [[-2.55, 2.55]];
      for (const s of spans) {
        const len = s[1] - s[0], u = (s[0] + s[1]) / 2;
        if (len > 3 && f.nz !== 1) P.painting(B, mul(f.F, at(u, 0, W2)), { w: 2.1, h: 1.5, y: 5.6, i: 3 + Math.round(f.seg.x) });
        else if (len > 3) P.painting(B, mul(f.F, at(u, 0, W2)), { w: 1.8, h: 1.3, y: f.nx ? 2.4 : 5.6, i: 5 });
      }
      if (f.nx) for (const du of [-1.6, 1.6]) P.sconce(B, mul(f.F, at(du, 2.3, W2)));
    }
    plaques.push({ room: hall.id, face: hall.faces.find(f => f.nz === 1 && Math.abs(f.seg.x) < 1), text: 'Stair Hall', glow: '#ffd27a', y: 7.3, height: 0.32 });
  }

  // ---------- The plaques: each room's name in engraved gold ----------
  const plaqueMeshes = [];
  for (const p of NAMES_ON_WALLS ? plaques : []) {   // (off: Nate didn't want room names on the walls, Dec 12)
    if (!p.face) continue;
    const t = wallText(p.text, { height: p.height || 0.24, glow: p.glow });
    t.matrixAutoUpdate = false;
    const y = p.y || (p.face.seg.door ? 3.45 : 3.3);
    t.matrix.copy(mul(p.face.F, at(0, y, W2 + 0.004)));
    (p.stairs ? stairs : group).add(t);
    const wc = new THREE.Color(p.pale === undefined ? (rooms[p.room].theme.wall[0]) : '#000'), lum = wc.r * 0.3 + wc.g * 0.59 + wc.b * 0.11;
    plaqueMeshes.push({ room: p.room, t, glow: 0, max: lum > 0.45 ? 0.12 : 0.35 });   // (a soft glow while you're in the room; on pale walls a strong one washes the letters out)
  }

  B.build(group);
  for (const m of group.children) if (m.isMesh && floorMats.has(m.material)) m.userData.floor = true;
  group.add(stairs);

  // ---------- The candle flames: one set of glowing points, and a softer halo round each ----------
  const dot = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), grd = g.createRadialGradient(32, 36, 0, 32, 36, 32);
    grd.addColorStop(0, 'rgba(255,255,240,1)'); grd.addColorStop(0.2, 'rgba(255,214,130,0.95)'); grd.addColorStop(0.5, 'rgba(255,140,40,0.35)'); grd.addColorStop(1, 'rgba(255,100,20,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const flameSets = [];
  for (const [big, size, op] of [[false, 0.17, 1], [false, 0.7, 0.28], [true, 0.55, 0.9], [true, 1.7, 0.28]]) {
    const pts = flames.filter(f => (f[3] > 1.5) === big);
    if (!pts.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(f => [f[0], f[1], f[2]]), 3));
    const mat = new THREE.PointsMaterial({ map: dot, size, color: 0xffffff, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const pt = new THREE.Points(geo, mat);
    pt.userData.flame = true; pt.frustumCulled = false;
    group.add(pt);
    flameSets.push({ mat, op, big });
  }

  // ---------- The lights that follow you ----------
  const slots = [];
  const SLOTS = phone ? 3 : 6;
  for (let i = 0; i < SLOTS; i++) {
    const l = new THREE.PointLight(0xffffff, 0, 13, 1.6);
    group.add(l);
    slots.push({ l, a: null, k: 0 });
  }
  group.add(new THREE.HemisphereLight(0xfff0dc, 0x1a1210, 0.55));

  // ---------- Each frame ----------
  let stairState = 0, stairT = 0, stairsOn = false;   // 0 hidden, 1 rising, 2 up
  const stairsAPI = {
    get on() { return stairsOn; },
    show(instant) {
      if (stairsOn) return;
      stairsOn = true; stairs.visible = true;
      for (const s of stairSolids) s.on = true;
      stairState = instant ? 2 : 1; stairT = instant ? 1 : 0;
      stairs.scale.y = instant ? 1 : 0.001;
    },
    hide() { stairsOn = false; stairs.visible = false; stairState = 0; for (const s of stairSolids) s.on = false; }
  };
  const glowLight = new THREE.PointLight(0xffd27a, 0, 16, 1.5);
  glowLight.position.set(0, 3, -12);
  group.add(glowLight);

  function tick(dt, t, people, myRoom) {
    const d = new Date(), now = { h: d.getHours(), m: d.getMinutes(), s: d.getSeconds() + d.getMilliseconds() / 1000 };
    for (const f of lives) f(t, now);
    // doors: open as anyone comes near (away from whoever opened it), close once nobody's near
    for (const d of doors) {
      let near = null;
      for (const p of people) if (p.y < 2 && Math.hypot(p.x - d.x, p.z - d.z) < 1.9) { near = p; break; }
      if (near && d.k < 0.02) d.side = ((near.x - d.x) * d.nx + (near.z - d.z) * d.nz) > 0 ? -1 : 1;
      const want = near ? 1 : 0;
      d.k += Math.sign(want - d.k) * Math.min(Math.abs(want - d.k), dt * 1.8);
      const e = d.k * d.k * (3 - 2 * d.k), a = e * PI * 0.5;
      d.hinges[0].rotation.y = -d.side * a;
      d.hinges[1].rotation.y = d.side * a;
      d.solid.on = d.k < 0.25;
    }
    // the lights: the nearest few anchors, each fading out before it moves on
    const me = people[0];
    const want = anchors.map(a => ({ a, d: Math.hypot(a.x - me.x, (a.y - me.y - 1.5) * 0.5, a.z - me.z) - (a.room === myRoom ? 6 : 0) }))
      .sort((p, q) => p.d - q.d).slice(0, SLOTS).map(p => p.a);
    for (const s of slots) {
      if (s.a && want.includes(s.a)) s.k = Math.min(1, s.k + dt * 2.5);
      else s.k = Math.max(0, s.k - dt * 3);
      if (s.k <= 0) {
        const free = want.find(a => !slots.some(o => o.a === a));
        s.a = free || null;
        if (s.a) { s.l.position.set(s.a.x, s.a.y, s.a.z); s.l.color.copy(s.a.color); }
      }
      const fl = s.a && s.a.flicker ? 0.75 + 0.25 * Math.sin(t * 13 + s.a.x) * Math.sin(t * 7.3) : 1;
      s.l.intensity = s.a ? s.a.power * s.k * fl : 0;
    }
    for (const f of flameSets) f.mat.opacity = f.op * (f.big ? 0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 6.1) : 0.93 + 0.07 * Math.sin(t * 9));
    // the stairs rising
    if (stairState === 1) {
      stairT = Math.min(1, stairT + dt / 1.8);
      const k = 1 - Math.pow(1 - stairT, 3);
      stairs.scale.y = Math.max(0.001, k);
      glowLight.intensity = 60 * Math.sin(stairT * PI);
      if (stairT >= 1) { stairState = 2; glowLight.intensity = 0; }
    }
    // the plaque of the room you're in glows
    for (const p of plaqueMeshes) {
      p.glow += ((p.room === myRoom ? 1 : 0) - p.glow) * Math.min(1, dt * 3);
      p.t.userData.setGlow(p.glow * p.max);
    }
  }

  return {
    group, solids, doors, rooms, stairs: stairsAPI, portalSpot, floor2Doors, tick, roomAt,
    isFloor: m => !!(m && m.userData.floor), ready: loaded(), length: PLAN.length
  };
}
// >>>>> END OF FILE: Haven/rooms/mansion/house.js <<<<<
