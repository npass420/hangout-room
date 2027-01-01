// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/physics.js <<<<<
// Real pool physics, written for this table (pieces/pooltable.js) and nothing else: no physics library.
// Units are meters, seconds, kilograms. x runs the table's length, z across it, y up; y = 0 is the cloth.
//   Balls      slide, then roll, on the cloth: sliding friction scrubs the cue ball's draw or follow off until it
//              rolls; rolling friction slows it; side spin wears off on its own. Spin is real (an angular velocity on
//              all three axes), so draw, follow, stun, side and massé curves all come out of the same rules.
//   Ball hits  equal mass, nearly elastic, with friction at the contact: cut shots and side spin "throw" the object
//              ball a little off the line, and spin passes between balls.
//   Cushions   the cushion's nose meets the ball a little above its middle: the bounce loses some speed, and the
//              friction there turns side spin into a changed angle off the rail. Pocket jaws are real angled
//              cushion ends, so balls can rattle in the jaws and stay out.
//   Pockets    a ball drops when its middle passes over the hole: it falls, can knock round the hole's wall, and
//              settles in the pocket.
//   Jumping    a cue struck down into the ball (an elevated cue) drives it into the slate and it bounces up: it flies,
//              lands, bounces and settles; in the air it passes over other balls. Off the table counts too.
//   Steps      the world moves in small fixed steps (1/1000 s), and inside each step every hit is found at its exact
//              moment, so fast balls never pass through each other or a cushion. The same shot always plays out the
//              same way on every screen (no randomness), so an online game only needs to send the shot.
//   new Pool(table)            table: TABLE from pieces/pooltable.js
//   pool.balls                 [{ n, x, y, z, vx, vy, vz, wx, wy, wz, state }] state: 'rest' | 'move' | 'drop' | 'in' | 'off'
//   pool.rack()                the fifteen racked, the cue ball on the head spot
//   pool.strike(shot)          shot: { angle, power (m/s of the cue), elevation (radians), side, height (-1..1 of the
//                              ball's radius: where the tip hits) } returns { miscue }
//   pool.step(dt)              moves the world (in whole 1/1000 s steps); returns the events so far
//   pool.copy()                a separate copy of the table as it is now (for working out the aim lines)
//   pool.moving()              is anything still moving?
//   pool.events                everything that happened since the last clear: { type: 'hit' | 'cushion' | 'pocket'
//                              | 'off' | 'land', a, b, speed, pocket }
// =====================================================================================================================
export const R = 0.028575;                 // a ball's radius
const G = 9.81;
const MU_SLIDE = 0.2, MU_ROLL = 0.0125;    // cloth: sliding and rolling friction
const MU_SPIN = 0.044;                     // cloth: how fast side spin wears off
const E_BALL = 0.95, MU_BALL = 0.06;       // ball on ball: bounce and friction
const MU_CUSH = 0.2;                       // ball on cushion friction
const E_SLATE = 0.5;                       // a ball landing on the slate
const CUE_MASS = 0.54, BALL_MASS = 0.17;
const STEP = 1 / 1000;
const REST = 0.004;                        // under this speed (m/s) a ball is at rest
const I_K = 2 / 5;                         // a solid ball's I = 2/5 m R²

// ---------- The table's edges: cushion noses and jaw faces as segments, worked out from the table's own numbers ----------
export function tableEdges(T) {
  const segs = [];
  const across = (c, f) => c.at + c.inward * c.depth * f;   // (f: 0 at the cushion's back, 1 at its nose)
  for (const c of T.CUSHIONS) {
    const p = (a, f) => c.along === 'x' ? [a, across(c, f)] : [across(c, f), a];
    const nose0 = p(c.a0, 1), nose1 = p(c.a1, 1), back0 = p(c.a0 - c.j0, 0), back1 = p(c.a1 + c.j1, 0);
    segs.push({ a: nose0, b: nose1 }, { a: back0, b: nose0 }, { a: nose1, b: back1 });
  }
  return segs;
}

export class Pool {
  constructor(T) {
    this.T = T;
    this.segs = tableEdges(T);
    this.pockets = T.POCKETS.map(p => ({ ...p }));
    this.cushTop = T.CUSH_H;               // the rails' top above the cloth
    this.noseH = T.NOSE;                   // where the cushion meets a ball, above the cloth
    this.half = { x: T.OX, z: T.OZ };      // the table's outside edge
    this.balls = [];
    for (let n = 0; n < 16; n++) this.balls.push(this.newBall(n, 0, 0));
    this.events = [];
    this.inPocket = this.pockets.map(() => 0);
    this.rack();
  }
  newBall(n, x, z) {
    return { n, x, y: 0, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, state: 'rest', pocket: -1 };
  }
  // the fifteen racked on the foot spot (apex toward the cue ball), the cue ball on the head spot
  rack(order = [[1], [9, 2], [10, 8, 3], [11, 7, 14, 4], [5, 13, 15, 6, 12]]) {
    const foot = this.T.L / 4, gap = R * 2 * 1.0005;
    for (const b of this.balls) Object.assign(b, this.newBall(b.n, 0, 0));
    order.forEach((row, i) => row.forEach((n, j) => {
      const b = this.balls[n];
      b.x = foot + i * gap * Math.cos(Math.PI / 6); b.z = (j - (row.length - 1) / 2) * gap;
    }));
    this.place(0, -this.T.L / 4, 0);
    this.inPocket = this.pockets.map(() => 0);
    this.events = [];
  }
  copy() {
    const c = Object.create(Pool.prototype);
    Object.assign(c, this, { balls: this.balls.map(b => ({ ...b })), events: [], inPocket: [...this.inPocket], acc: 0 });
    return c;
  }
  place(n, x, z) { Object.assign(this.balls[n], this.newBall(n, x, z)); }
  // is this spot free for a ball (on the cloth, clear of the others)?
  freeSpot(x, z, skip = -1) {
    const T = this.T;
    if (Math.abs(x) > T.L / 2 - R || Math.abs(z) > T.W / 2 - R) return false;
    for (const b of this.balls) if (b.n !== skip && (b.state === 'rest' || b.state === 'move') && Math.hypot(b.x - x, b.z - z) < 2 * R + 0.001) return false;
    return true;
  }
  moving() { return this.balls.some(b => b.state === 'move' || b.state === 'drop'); }
  onTable(b) { return b.state === 'rest' || b.state === 'move'; }

  // ---------- The cue hitting the cue ball ----------
  // angle: which way you aim (radians, 0 = +x); power: the cue's speed (m/s); elevation: how far the cue's butt is
  // raised; side, height: where the tip meets the ball, each -1..1 of its radius (side + is right, height + is up)
  strike({ angle, power, elevation = 0, side = 0, height = 0 }) {
    const b = this.balls[0];
    let miscue = false;
    let a = side * R, h = height * R;
    if (Math.hypot(a, h) > 0.55 * R) {   // (too far out: the tip slides off)
      miscue = true;
      const k = 0.55 * R / Math.hypot(a, h); a *= k; h *= k; power *= 0.35;
    }
    const th = Math.max(0, Math.min(1.45, elevation));
    const f = [Math.cos(angle), 0, Math.sin(angle)];           // (forward, flat)
    const u = [0, 1, 0];                                       // (up)
    const s = [-f[2], 0, f[0]];                                // (right of forward, looking down from above with z toward you)
    const d = [f[0] * Math.cos(th), -Math.sin(th), f[2] * Math.cos(th)];   // (the cue's direction: down into the ball when raised)
    const nrm = [f[0] * Math.sin(th), Math.cos(th), f[2] * Math.sin(th)];  // (the ball's "up" across the cue)
    const c = Math.sqrt(Math.max(0, R * R - a * a - h * h));
    const r = [0, 1, 2].map(i => a * s[i] + h * nrm[i] - c * d[i]);      // (where the tip meets the ball, from its middle)
    // the hit's strength (Leckie and Greenspan's cue strike, a light cue tip on a heavy ball)
    const F = 2 * BALL_MASS * power / (1 + BALL_MASS / CUE_MASS + (5 / (2 * R * R)) * (a * a + h * h));
    const J = d.map(x => x * F);
    let vx = J[0] / BALL_MASS, vy = J[1] / BALL_MASS, vz = J[2] / BALL_MASS;
    const I = I_K * BALL_MASS * R * R;
    const w = cross(r, J).map(x => x / I);
    if (vy < 0) {   // (driven down into the slate: it bounces back up, a jump)
      vy = -vy * 0.4;   // (the slate gives back a good part of it)
      if (vy < 0.08) vy = 0;
    }
    Object.assign(b, { vx, vy, vz, wx: w[0], wy: w[1], wz: w[2], state: 'move' });
    this.events.push({ type: 'strike', a: 0, speed: power, miscue });
    return { miscue };
  }

  // ---------- Moving the world ----------
  step(dt) {   // (whole fixed steps only, the rest carried to next time: the same shot plays the same on any screen)
    this.acc = (this.acc || 0) + dt;
    while (this.acc >= STEP) { this.substep(STEP); this.acc -= STEP; }
    return this.events;
  }
  substep(h) {
    const live = this.balls.filter(b => b.state === 'move' || b.state === 'drop');
    if (!live.length) return;
    for (const b of live) this.friction(b, h);
    // move to each hit in turn, at its exact moment
    let t = 0, guard = 0;
    while (t < h && guard++ < 40) {
      const hit = this.firstHit(h - t);
      const go = hit ? hit.t : h - t;
      for (const b of this.balls) if (b.state === 'move' || b.state === 'drop') { b.x += b.vx * go; b.y += b.vy * go; b.z += b.vz * go; }
      t += go;
      if (!hit) break;
      this.resolve(hit);
    }
    for (const b of live) this.settle(b);
  }

  // cloth friction, gravity, and spin wearing off, over one small step
  friction(b, h) {
    if (b.state === 'drop') { b.vy -= G * h; b.vx *= 0.995; b.vz *= 0.995; return; }
    if (b.y > 1e-5 || b.vy > 0) { b.vy -= G * h; return; }   // (in the air: just gravity)
    b.y = 0; b.vy = 0;
    // the contact point's slip: the ball's speed plus its spin's speed at the bottom
    const ux = b.vx + R * b.wz, uz = b.vz - R * b.wx, u = Math.hypot(ux, uz);
    if (u > 0.002) {   // sliding: friction against the slip slows the ball and turns it, until it rolls true
      const ex = ux / u, ez = uz / u;
      const k = Math.min(1, u / (3.5 * MU_SLIDE * G * h));   // (the slip closes at 7/2 μg: never past rolling)
      const dv = MU_SLIDE * G * h * k, dw = 2.5 * MU_SLIDE * G * h * k / R;
      b.vx -= ex * dv; b.vz -= ez * dv;
      b.wx += ez * dw; b.wz -= ex * dw;
    } else {           // rolling: slows gently, the spin stays matched to the roll
      const v = Math.hypot(b.vx, b.vz);
      if (v > 0) {
        const nv = Math.max(0, v - MU_ROLL * G * h);
        b.vx *= nv / v; b.vz *= nv / v;
      }
      b.wz = -b.vx / R; b.wx = b.vz / R;
    }
    // side spin (about the up axis) wears off by itself
    const dws = (5 * MU_SPIN * G / (2 * R)) * h;
    b.wy = Math.abs(b.wy) <= dws ? 0 : b.wy - Math.sign(b.wy) * dws;
  }
  settle(b) {
    if (b.state === 'drop') {
      if (b.y < -0.09) this.pocketed(b);
      return;
    }
    if (b.state !== 'move') return;
    if (b.y < 0 && b.vy < 0) {   // (landing on the cloth)
      const hit = -b.vy;
      b.y = 0;
      b.vy = hit * E_SLATE;
      if (b.vy < 0.12) b.vy = 0;
      if (hit > 0.3) this.events.push({ type: 'land', a: b.n, speed: hit });
    }
    // over a pocket's hole: it drops
    if (b.y < 0.02) for (let i = 0; i < this.pockets.length; i++) {
      const p = this.pockets[i];
      if (Math.hypot(b.x - p.x, b.z - p.z) < p.r) { b.state = 'drop'; b.pocket = i; b.vy = Math.min(b.vy, 0); return; }
    }
    // off the table altogether (a jump over the rail)
    if (Math.abs(b.x) > this.half.x + R || Math.abs(b.z) > this.half.z + R) {
      b.state = 'off'; b.vx = b.vz = b.vy = 0;
      this.events.push({ type: 'off', a: b.n });
      return;
    }
    // on top of a rail (landed there after a jump): rests on it and rolls off
    if (b.y < this.cushTop && (Math.abs(b.x) > this.T.L / 2 + this.T.CUSH - 0.002 || Math.abs(b.z) > this.T.W / 2 + this.T.CUSH - 0.002)) {
      if (b.vy < 0 || b.y < this.cushTop) { b.y = this.cushTop; b.vy = Math.abs(b.vy) * E_SLATE; if (b.vy < 0.12) b.vy = 0; }
    }
    const still = Math.hypot(b.vx, b.vz) < REST && Math.abs(b.vy) < 1e-4 && b.y <= 1e-5 && Math.abs(b.wx) * R < REST && Math.abs(b.wz) * R < REST;
    if (still) { b.vx = b.vz = b.vy = 0; b.wx = b.wz = 0; b.wy = 0; b.state = 'rest'; }
  }
  pocketed(b) {
    const i = b.pocket;
    b.state = 'in'; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0;
    const k = this.inPocket[i]++, p = this.pockets[i];
    const out = Math.atan2(p.z, p.x), off = (k % 3 - 1) * 0.02;
    b.x = p.x + Math.cos(out) * 0.012 + Math.cos(out + Math.PI / 2) * off;   // (resting in the pocket's leather, piling up)
    b.z = p.z + Math.sin(out) * 0.012 + Math.sin(out + Math.PI / 2) * off;
    b.y = -0.13 + Math.floor(k / 3) * 0.04;
    this.events.push({ type: 'pocket', a: b.n, pocket: i });
  }

  // ---------- Finding the next hit inside this step ----------
  firstHit(span) {
    let best = null;
    const live = this.balls;
    for (let i = 0; i < live.length; i++) {
      const A = live[i];
      if (A.state !== 'move' && A.state !== 'rest' && A.state !== 'drop') continue;
      // ball on ball
      for (let j = i + 1; j < live.length; j++) {
        const B = live[j];
        if (B.state !== 'move' && B.state !== 'rest' && B.state !== 'drop') continue;
        if (A.state !== 'move' && B.state !== 'move' && A.state !== 'drop' && B.state !== 'drop') continue;
        if ((A.state === 'drop') !== (B.state === 'drop')) continue;   // (one in the hole, one on the cloth: they don't meet)
        const t = sphereTime(A, B, span);
        if (t != null && (!best || t < best.t)) best = { t, kind: 'ball', A, B };
      }
      if (A.state === 'move' && A.y < this.cushTop - R + 0.012) {   // ball on cushion (unless it's flying over)
        for (const s of this.segs) {
          const t = segTime(A, s, span);
          if (t != null && (!best || t < best.t)) best = { t, kind: 'cush', A, s };
        }
      }
      if (A.state === 'drop') {   // the hole's wall
        const p = this.pockets[A.pocket], lim = p.r - R * 0.9;
        const t = wallTime(A, p, lim, span);
        if (t != null && (!best || t < best.t)) best = { t, kind: 'wall', A, p, lim };
      }
    }
    return best;
  }
  resolve(hit) {
    if (hit.kind === 'ball') this.ballHit(hit.A, hit.B);
    else if (hit.kind === 'cush') this.cushionHit(hit.A, hit.s);
    else if (hit.kind === 'wall') {
      const A = hit.A, p = hit.p;
      const nx = (A.x - p.x), nz = (A.z - p.z), d = Math.hypot(nx, nz) || 1;
      const vn = (A.vx * nx + A.vz * nz) / d;
      if (vn > 0) { A.vx -= 1.6 * vn * nx / d; A.vz -= 1.6 * vn * nz / d; }
      this.events.push({ type: 'rattle', a: A.n, speed: Math.abs(vn) });
    }
  }
  ballHit(A, B) {
    if (A.state === 'rest') A.state = 'move';
    if (B.state === 'rest') B.state = 'move';
    let nx = B.x - A.x, ny = B.y - A.y, nz = B.z - A.z;
    const d = Math.hypot(nx, ny, nz) || 1; nx /= d; ny /= d; nz /= d;
    const rvx = A.vx - B.vx, rvy = A.vy - B.vy, rvz = A.vz - B.vz;
    const vn = rvx * nx + rvy * ny + rvz * nz;
    if (vn <= 0) return;
    const J = (1 + E_BALL) / 2 * vn;   // (per unit mass: equal balls)
    A.vx -= J * nx; A.vy -= J * ny; A.vz -= J * nz;
    B.vx += J * nx; B.vy += J * ny; B.vz += J * nz;
    // friction at the contact: throw, and spin passed across
    const ra = [nx * R, ny * R, nz * R], rb = [-nx * R, -ny * R, -nz * R];
    const wa = [A.wx, A.wy, A.wz], wb = [B.wx, B.wy, B.wz];
    const sa = cross(wa, ra), sb = cross(wb, rb);
    let ux = rvx + sa[0] - sb[0], uy = rvy + sa[1] - sb[1], uz = rvz + sa[2] - sb[2];
    const un = ux * nx + uy * ny + uz * nz;
    ux -= un * nx; uy -= un * ny; uz -= un * nz;
    const u = Math.hypot(ux, uy, uz);
    if (u > 1e-6) {
      const jt = Math.min(MU_BALL * J, u / 7);   // (per unit mass; never more than stops the slip)
      const tx = ux / u, ty = uy / u, tz = uz / u;
      A.vx -= jt * tx; A.vy -= jt * ty; A.vz -= jt * tz;
      B.vx += jt * tx; B.vy += jt * ty; B.vz += jt * tz;
      const k = 1 / (I_K * R * R);
      const ta = cross(ra, [-jt * tx, -jt * ty, -jt * tz]), tb = cross(rb, [jt * tx, jt * ty, jt * tz]);
      A.wx += ta[0] * k; A.wy += ta[1] * k; A.wz += ta[2] * k;
      B.wx += tb[0] * k; B.wy += tb[1] * k; B.wz += tb[2] * k;
    }
    if (B.y <= 1e-5 && B.vy < 0) B.vy = 0;
    if (A.y <= 1e-5 && A.vy < 0) A.vy = 0;
    this.events.push({ type: 'hit', a: A.n, b: B.n, speed: vn, ax: A.x, ay: A.y, az: A.z, bx: B.x, bz: B.z });
  }
  cushionHit(A, s) {
    const [px, pz] = closest(A.x, A.z, s);
    let nx = A.x - px, nz = A.z - pz;
    const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;   // (out of the cushion, toward the ball)
    const vn = A.vx * nx + A.vz * nz;
    if (vn >= 0) return;
    const speed = -vn;
    const e = Math.max(0.6, Math.min(0.9, 0.92 - 0.035 * speed));   // (harder hits lose a bit more)
    // the nose meets the ball a little above its middle
    const sinA = Math.max(-0.9, Math.min(0.9, (this.noseH - R - A.y) / R)), cosA = Math.sqrt(1 - sinA * sinA);
    const r = [-nx * R * cosA, R * sinA, -nz * R * cosA];
    const J = (1 + e) * speed;   // (per unit mass, along the normal)
    A.vx += J * nx; A.vz += J * nz;
    // friction where it touches: side spin changes the angle, the ball's roll gets turned
    const w = [A.wx, A.wy, A.wz], sw = cross(w, r);
    let ux = A.vx + sw[0], uy = sw[1], uz = A.vz + sw[2];
    const un = ux * nx + uz * nz;
    ux -= un * nx; uz -= un * nz;
    const u = Math.hypot(ux, uy, uz);
    if (u > 1e-6) {
      const jt = Math.min(MU_CUSH * J, u / (1 + 1 / I_K));
      const tx = ux / u, ty = uy / u, tz = uz / u;
      A.vx -= jt * tx; A.vz -= jt * tz;
      if (A.y > 1e-5) A.vy -= jt * ty;
      const k = 1 / (I_K * R * R), tq = cross(r, [-jt * tx, -jt * ty, -jt * tz]);
      A.wx += tq[0] * k; A.wy += tq[1] * k; A.wz += tq[2] * k;
    }
    this.events.push({ type: 'cushion', a: A.n, speed, x: A.x, y: A.y, z: A.z });
  }
}

// ---------- Small helpers ----------
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function closest(x, z, s) {
  const [ax, az] = s.a, [bx, bz] = s.b, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
  return [ax + dx * t, az + dz * t];
}
// when (within span) two balls first touch, moving in straight lines; null if they don't
function sphereTime(A, B, span) {
  const px = B.x - A.x, py = B.y - A.y, pz = B.z - A.z;
  const vx = B.vx - A.vx, vy = B.vy - A.vy, vz = B.vz - A.vz;
  const rr = 2 * R;
  const c = px * px + py * py + pz * pz - rr * rr;
  const b = px * vx + py * vy + pz * vz;
  if (b >= 0) return null;                    // (moving apart)
  if (c <= 0) return 0;                       // (already touching and closing)
  const a = vx * vx + vy * vy + vz * vz;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= span ? t : null;
}
// when a ball's middle first comes within R of a segment (the cushion's edge), moving straight; null if not
function segTime(A, s, span) {
  const ex = A.x + A.vx * span, ez = A.z + A.vz * span;
  const [cx0, cz0] = closest(A.x, A.z, s);
  const d0 = Math.hypot(A.x - cx0, A.z - cz0);
  const [cx1, cz1] = closest(ex, ez, s);
  const d1 = Math.hypot(ex - cx1, ez - cz1);
  if (d0 <= R) {   // (touching: only a hit if it's moving in)
    const nx = A.x - cx0, nz = A.z - cz0;
    return (A.vx * nx + A.vz * nz) < 0 ? 0 : null;
  }
  if (d1 > R && Math.hypot(ex - A.x, ez - A.z) < d0 - R) return null;   // (nowhere near)
  // narrow it down: the distance along a straight path is smooth, so halve to the moment it reaches R
  let lo = 0, hi = span, found = d1 <= R;
  if (!found) {   // (it may dip in and out within the step: check a few points along it)
    for (let k = 1; k < 8; k++) {
      const tt = span * k / 8, x = A.x + A.vx * tt, z = A.z + A.vz * tt, [qx, qz] = closest(x, z, s);
      if (Math.hypot(x - qx, z - qz) <= R) { hi = tt; found = true; break; }
    }
    if (!found) return null;
  }
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2, x = A.x + A.vx * mid, z = A.z + A.vz * mid, [qx, qz] = closest(x, z, s);
    if (Math.hypot(x - qx, z - qz) <= R) hi = mid; else lo = mid;
  }
  return lo;
}
// when a falling ball first reaches the hole's wall
function wallTime(A, p, lim, span) {
  const x = A.x - p.x, z = A.z - p.z;
  const a = A.vx * A.vx + A.vz * A.vz, b = x * A.vx + z * A.vz, c = x * x + z * z - lim * lim;
  if (c >= 0) return b > 0 ? 0 : null;
  if (a < 1e-12) return null;
  const t = (-b + Math.sqrt(b * b - a * c)) / a;
  return t >= 0 && t <= span ? t : null;
}
// >>>>> END OF FILE: Haven/rooms/olympus/physics.js <<<<<
