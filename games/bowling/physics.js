// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/bowling/physics.js <<<<<
// Real bowling physics for this lane (games/bowling/lane.js) and nothing else: no physics library.
// Meters, seconds, kilograms. z runs down the lane (the pins are at -z), x across it, y up; y = 0 is the boards.
//   The hook   this is the whole game, and it is not a curve that's faked on: the ball is thrown with its spin axis
//              tilted, so the patch where it touches the boards is sliding sideways. Friction there pushes the ball
//              across, and keeps pushing until the sliding stops. Once it stops the ball is truly rolling and goes
//              dead straight to whatever it's pointed at. So a roll is three parts, as a real one is: skid, hook, roll.
//   The oil    the front of the lane is oiled and slippery, the back end is dry, and there's more oil down the middle
//              than out by the gutters. The hook mostly happens where the oil runs out, which is why a ball sent out
//              toward the gutter comes back, and one kept in the middle slides on and doesn't.
//   Weight     a heavier ball can't be thrown as fast (the game works that out when you let go) and drives through
//              the pins instead of bouncing off them; on the boards itself, weight makes no difference to the path.
//   The pins   ten of them, each one a weight that slides and a lean that grows. A hit both shoves a pin along and
//              tips it, because the ball strikes low on it; once it's past leaning back it goes over on its own.
//              Pins knock pins, bounce off the kickboards either side, and drop into the pit off the back. That
//              second-hand knocking is most of a strike, so it has to be real or the pocket wouldn't work.
//   The pit    past the deck the ball drops in, bounces off the floor and the padded back wall, and settles.
//   Gutters    the middle of the ball crossing the lane's edge drops it in; after that it just runs down to the pit.
//   Steps      the world moves in fixed 1/1000 s steps, so the same roll plays out the same way on every screen and
//              an online game only needs to send the throw.
//   new Alley()                  the lane, pins standing
//   alley.ball                   { x, y, z, vx, vy, vz, wx, wy, wz, state } 'rest' | 'roll' | 'gutter' | 'pit' | 'done'
//   alley.pins                   ten of { n, x, z, y, tilt, tiltDir, down, gone, ... } in pin order, 1 to 10
//   alley.rack(standing)         set the pins up (all ten, or an array of the numbers still standing)
//   alley.throwBall({...})       let one go from behind the foul line
//   alley.step(dt)               moves it all on; fills alley.events
//   alley.moving()               is anything still going?
//   alley.standing()             the numbers of the pins still up
//   alley.events                 [{ type: 'roll'|'gutter'|'pit'|'hit'|'pinfall'|'kickback'|'end' }] since last read
// =====================================================================================================================
import { LANE } from './lane.js';

const G = 9.81;
const R = LANE.BALL_R;
const MU_DRY = 0.30;        // boards with no oil on them: the dry back end, where the ball bites
const OIL_CUT = 0.96;       // how much of that friction the oil takes away where it is thickest (the heads are very slick)
const MU_ROLL = 0.013;      // a truly rolling ball slowing down
const MU_SPIN = 0.09;       // spin about the upright axis wearing off (it doesn't move the ball, it just dies away)
const STEP = 1 / 1000;
const SLIP_REST = 0.02;     // under this (m/s) the contact patch counts as gripped: the ball is rolling
const REST = 0.05;          // under this (m/s) the ball has stopped
const GUT_SPEED_LOSS = 0.25;// dropping into the gutter knocks this much speed off

// ---------- A pin as an actual body ----------
// A pin is a rod with a weight low in it: a line from its base to its head, a middle of mass about 14 cm up, and it
// turns freely about that middle. That's what lets a pin leave the deck, spin in the air, come over another one and
// land somewhere a flat disc never could. The ball meets it below its middle, which is why pins fly rather than
// just topple, and why a pin can be driven out sideways while another sails over it.
const PIN_M = 1.53;              // a pin, 3 lb 6 oz
const PIN_I = 0.016;             // how hard it is to set turning
const PIN_RAD = 0.05;            // how fat the rod is, for anything meeting it
const PIN_BASE = -0.14;          // its foot, measured from its middle of mass
const PIN_TOP = LANE.PIN_H - 0.14;
const E_FLOOR = 0.18, MU_FLOOR = 0.46;
const E_BALL = 0.36;             // how much bounce there is in a ball hitting a pin
const E_PIN = 0.32;               // and in a pin hitting a pin
const E_WALL = 0.42;
const DOWN_TILT = Math.PI / 4;   // leaned more than this and it's down
const DOWN_MOVED = 0.09;         // or shoved this far off its spot
const SLEEP_V = 0.03, SLEEP_W = 0.25;
const PIT_FLOOR = -0.35;         // the pit's floor, below the boards
const KICK_X = LANE.HALF + 0.04; // the kickboards either side of the deck

// ---------- Just enough quaternion to turn a pin ----------
const qmul = (a, b) => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w
});
function qnorm(q) {
  const d = Math.hypot(q.w, q.x, q.y, q.z) || 1;
  q.w /= d; q.x /= d; q.y /= d; q.z /= d;
  return q;
}
function qrot(q, v) {   // turn a vector by a quaternion
  const ix = q.w * v.x + q.y * v.z - q.z * v.y;
  const iy = q.w * v.y + q.z * v.x - q.x * v.z;
  const iz = q.w * v.z + q.x * v.y - q.y * v.x;
  const iw = -q.x * v.x - q.y * v.y - q.z * v.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x
  };
}
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = a => Math.hypot(a.x, a.y, a.z);

// the two ends of a pin's rod, in the world
function ends(p) {
  const up = qrot(p.q, { x: 0, y: 1, z: 0 });
  return {
    up,
    base: { x: p.x + up.x * PIN_BASE, y: p.y + up.y * PIN_BASE, z: p.z + up.z * PIN_BASE },
    top: { x: p.x + up.x * PIN_TOP, y: p.y + up.y * PIN_TOP, z: p.z + up.z * PIN_TOP }
  };
}
// the nearest point on a rod to a point in the air
function nearestOnRod(p, pt) {
  const e = ends(p);
  const ax = { x: e.top.x - e.base.x, y: e.top.y - e.base.y, z: e.top.z - e.base.z };
  const L2 = dot(ax, ax) || 1;
  let t = ((pt.x - e.base.x) * ax.x + (pt.y - e.base.y) * ax.y + (pt.z - e.base.z) * ax.z) / L2;
  t = Math.max(0, Math.min(1, t));
  return { x: e.base.x + ax.x * t, y: e.base.y + ax.y * t, z: e.base.z + ax.z * t };
}
// the nearest points on two rods to each other
function nearestRods(a, b) {
  const ea = ends(a), eb = ends(b);
  const d1 = { x: ea.top.x - ea.base.x, y: ea.top.y - ea.base.y, z: ea.top.z - ea.base.z };
  const d2 = { x: eb.top.x - eb.base.x, y: eb.top.y - eb.base.y, z: eb.top.z - eb.base.z };
  const r = { x: ea.base.x - eb.base.x, y: ea.base.y - eb.base.y, z: ea.base.z - eb.base.z };
  const A = dot(d1, d1), B = dot(d1, d2), C = dot(d2, d2), D = dot(d1, r), E = dot(d2, r);
  const den = A * C - B * B;
  let s = den > 1e-9 ? (B * E - C * D) / den : 0;
  s = Math.max(0, Math.min(1, s));
  let t = (B * s + E) / (C || 1);
  t = Math.max(0, Math.min(1, t));
  s = Math.max(0, Math.min(1, (B * t - D) / (A || 1)));
  return [
    { x: ea.base.x + d1.x * s, y: ea.base.y + d1.y * s, z: ea.base.z + d1.z * s },
    { x: eb.base.x + d2.x * t, y: eb.base.y + d2.y * t, z: eb.base.z + d2.z * t }
  ];
}
// the speed of one spot on a pin
const spotVel = (p, at) => {
  const r = { x: at.x - p.x, y: at.y - p.y, z: at.z - p.z };
  const w = cross({ x: p.wx, y: p.wy, z: p.wz }, r);
  return { v: { x: p.vx + w.x, y: p.vy + w.y, z: p.vz + w.z }, r };
};
// shove a pin at a spot
function applyImpulse(p, at, j) {
  p.vx += j.x / PIN_M; p.vy += j.y / PIN_M; p.vz += j.z / PIN_M;
  const r = { x: at.x - p.x, y: at.y - p.y, z: at.z - p.z };
  const t = cross(r, j);
  p.wx += t.x / PIN_I; p.wy += t.y / PIN_I; p.wz += t.z / PIN_I;
  p.asleep = false;
}

// Where each pin stands, 1 to 10, on 12 inch centers. Pin 1 is the head pin; from where you stand, 2 is left of 3.
export const PIN_SPOTS = (() => {
  const s = LANE.PIN_SPACE, rowZ = s * Math.sin(Math.PI / 3);   // (rows are 10.4 in apart, which makes the triangle even)
  const rows = [[0], [-1, 1], [-2, 0, 2], [-3, -1, 1, 3]];
  const out = [];
  let n = 1;
  rows.forEach((row, i) => row.forEach(half => out.push({ n: n++, x: half * s / 2, z: LANE.HEAD - i * rowZ })));
  return out;
})();

// How much oil is on the boards at a spot: 1 thickest, 0 bare. A house pattern: laid down the middle, short of the
// pins, and thinner out by the gutters so a ball sent out there finds its grip and comes back.
export function oilAt(x, z) {
  const down = -z;
  if (down < 0 || down > LANE.OIL_LEN) return 0;
  const head = LANE.OIL_LEN * 0.55;
  const along = down <= head ? 1 : 1 - (down - head) / (LANE.OIL_LEN - head);
  const out = Math.min(1, Math.abs(x) / LANE.HALF);
  return along * (1 - 0.62 * Math.pow(out, 1.6));
}

// Where a pin's model goes: its foot, and which way it's facing. The model is built standing on its base, so the
// base point is its position and the turn is the body's own.
export function pinPose(p) {
  const up = qrot(p.q, { x: 0, y: 1, z: 0 });
  return { x: p.x + up.x * PIN_BASE, y: p.y + up.y * PIN_BASE, z: p.z + up.z * PIN_BASE, q: p.q };
}

export class Alley {
  constructor() {
    this.ball = { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, state: 'rest' };
    this.mass = 6.35;                 // the ball's weight in kg (14 lb), until a throw says otherwise
    this.pins = [];
    this.events = [];
    this.carry = 0;
    this.rolled = false;
    this.rack();
  }

  // ---------- Setting them up ----------
  // standing: leave it out for a fresh rack, or pass the numbers still up (for the second ball of a frame).
  rack(standing = null) {
    this.pins = PIN_SPOTS.map(s => ({
      n: s.n, home: { x: s.x, z: s.z },
      x: s.x + (Math.random() - 0.5) * 0.004,    // (set by hand, near enough: a couple of millimetres either way)
      y: -PIN_BASE, z: s.z + (Math.random() - 0.5) * 0.004,
      vx: 0, vy: 0, vz: 0,
      wx: 0, wy: 0, wz: 0,
      q: { w: 1, x: 0, y: 0, z: 0 },
      gone: false, asleep: true, fell: false,
      up: !standing || standing.includes(s.n)
    })).filter(p => p.up);
    this.events.length = 0;
  }

  leanOf(p) {   // how far off upright it is, in radians
    const up = qrot(p.q, { x: 0, y: 1, z: 0 });
    return Math.acos(Math.max(-1, Math.min(1, up.y)));
  }
  isDown(p) {
    return p.gone || this.leanOf(p) > DOWN_TILT || Math.hypot(p.x - p.home.x, p.z - p.home.z) > DOWN_MOVED;
  }
  standing() { return this.pins.filter(p => !this.isDown(p)).map(p => p.n); }
  knockedDown() { return 10 - this.standing().length; }

  // ---------- Letting one go ----------
  // x      where it lands across the lane (meters from the middle)
  // angle  the way it's sent, radians; positive swings it toward +x
  // speed  how fast it leaves your hand (m/s)
  // side   the spin axis tilted, -1 to 1: positive hooks it toward -x, and the bigger it is the harder
  // rev    how fast it's turning for a full tilt (rad/s)
  // lbs    the ball's weight, which only matters once it reaches the pins
  // exact  true for working a line out on paper; a real throw is never twice the same, so one left off gets the
  //        small wobble a hand puts on it. Without that, the same button press repeats the same roll forever and a
  //        pocket line becomes a guaranteed strike instead of a good chance of one.
  throwBall({ x = 0, angle = 0, speed = 8, side = 0, rev = 20, skid = 0.4, lbs = 14, exact = false }) {
    const b = this.ball;
    this.mass = lbs * 0.4536;
    if (!exact) {
      const wob = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;   // (bunched about the middle, not flat)
      x += wob() * 0.007;            // (where it lands, about a quarter of a board)
      angle += wob() * 0.0038;       // (a fifth of a degree)
      speed *= 1 + wob() * 0.014;
      side *= 1 + wob() * 0.07;
      skid *= 1 + wob() * 0.05;
    }
    b.x = Math.max(-LANE.HALF + R, Math.min(LANE.HALF - R, x));
    b.y = R; b.z = 0;
    b.vx = Math.sin(angle) * speed;
    b.vz = -Math.cos(angle) * speed;
    b.vy = 0;
    // the spin it leaves with: rolling forward, a touch slower than true roll so it skids at first, and tilted over
    // by however much side you put on it
    b.wx = (b.vz / R) * (1 - skid);
    b.wz = (-b.vx / R) * (1 - skid) + side * rev;
    b.wy = side * rev * 0.35;
    b.state = 'roll';
    this.rolled = false;
    this.events.length = 0;
    this.carry = 0;
  }

  moving() {
    if (this.ball.state === 'roll' || this.ball.state === 'gutter' || this.ball.state === 'pit') return true;
    return this.pins.some(p => !p.gone && !p.asleep);
  }

  // ---------- The world moving on ----------
  step(dt) {
    this.carry += dt;
    let guard = 4000;
    while (this.carry >= STEP && guard-- > 0) { this.carry -= STEP; this.substep(STEP); }
    return this.events;
  }

  substep(h) {
    this.moveBall(h);
    this.movePins(h);
    this.collide();
  }

  // ---------- The ball ----------
  moveBall(h) {
    const b = this.ball;
    if (b.state === 'rest' || b.state === 'done') return;

    if (b.state === 'pit') {   // off the back of the deck: falling in, bouncing about, settling
      b.vy -= G * h;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      const floor = PIT_FLOOR + R;
      if (b.y <= floor) {
        b.y = floor;
        if (b.vy < -0.4) { b.vy = -b.vy * 0.22; this.events.push({ type: 'thud', hard: Math.min(1, -b.vy / 3) }); }
        else b.vy = 0;
        b.vx *= 1 - 2.2 * h; b.vz *= 1 - 2.2 * h;
      }
      const backWall = LANE.END - LANE.PIT + 0.12 + R;
      if (b.z < backWall) { b.z = backWall; b.vz = -b.vz * 0.3; this.events.push({ type: 'thud', hard: 0.5 }); }
      for (const side of [-1, 1]) {
        const lim = side * (KICK_X - R);
        if (side > 0 ? b.x > lim : b.x < lim) { b.x = lim; b.vx = -b.vx * 0.3; }
      }
      if (b.y <= floor + 0.001 && Math.hypot(b.vx, b.vz) < 0.15) { b.state = 'done'; this.events.push({ type: 'end' }); }
      return;
    }

    if (b.state === 'gutter') {   // down the channel: no hook, no spin worth keeping, just running out
      b.z += b.vz * h;
      b.vz *= 1 - 0.12 * h;
      b.wx = b.vz / R;
      b.wz = 0;
      if (b.z <= LANE.END) { b.state = 'pit'; b.vy = 0; this.events.push({ type: 'pit', gutter: true }); }
      else if (Math.abs(b.vz) < REST) { b.state = 'done'; this.events.push({ type: 'end', gutter: true }); }
      return;
    }

    // where the contact patch is sliding: the ball's own speed, plus how fast its surface is turning under it
    const ux = b.vx + b.wz * R;
    const uz = b.vz - b.wx * R;
    const slip = Math.hypot(ux, uz);

    const mu = MU_DRY * (1 - OIL_CUT * oilAt(b.x, b.z));
    let ax = 0, az = 0;
    if (slip > SLIP_REST) {
      // sliding: friction pushes back along the sliding, and turns the ball as it goes. This is the hook.
      const f = mu * G / slip;
      ax = -f * ux;
      az = -f * uz;
      b.wx += (-2.5 * az / R) * h;
      b.wz += (2.5 * ax / R) * h;
    } else {
      // gripped: rolling now, so it only slows down, and it holds its line from here on
      if (!this.rolled) { this.rolled = true; this.events.push({ type: 'roll', x: b.x, z: b.z }); }
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > 1e-5) {
        const f = MU_ROLL * G / sp;
        ax = -f * b.vx;
        az = -f * b.vz;
      }
      b.wx = b.vz / R;
      b.wz = -b.vx / R;
    }
    b.vx += ax * h;
    b.vz += az * h;
    b.wy -= b.wy * MU_SPIN * h * 10;

    const before = b.z;
    b.x += b.vx * h;
    b.z += b.vz * h;

    // the middle of the ball crossing the lane's edge: it's in the gutter
    if (Math.abs(b.x) > LANE.HALF) {
      b.state = 'gutter';
      b.x = Math.sign(b.x) * (LANE.HALF + LANE.GUT / 2);
      b.vz *= 1 - GUT_SPEED_LOSS;
      b.vx = 0;
      this.events.push({ type: 'gutter', z: b.z });
      return;
    }
    if (b.z <= LANE.END && before > LANE.END) { b.state = 'pit'; b.vy = 0; this.events.push({ type: 'pit' }); }
    else if (Math.hypot(b.vx, b.vz) < REST) { b.state = 'done'; this.events.push({ type: 'end', x: b.x, z: b.z }); }
  }

  // ---------- The pins ----------
  movePins(h) {
    for (const p of this.pins) {
      if (p.gone || p.asleep) continue;

      p.vy -= G * h;
      p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;

      // turning: the spin carried straight into how it's facing
      const dq = qmul({ w: 0, x: p.wx, y: p.wy, z: p.wz }, p.q);
      p.q.w += 0.5 * dq.w * h; p.q.x += 0.5 * dq.x * h;
      p.q.y += 0.5 * dq.y * h; p.q.z += 0.5 * dq.z * h;
      qnorm(p.q);

      // the deck under it. Either end can be the one touching, which is the whole of falling over: once it leans,
      // its foot is no longer under its weight, so the push from the floor turns it the rest of the way.
      const e = ends(p);
      let touching = false;
      for (const at of [e.base, e.top]) {
        if (at.y >= PIN_RAD) continue;
        touching = true;
        p.y += (PIN_RAD - at.y) * 0.7;
        const { v: u, r } = spotVel(p, at);
        if (u.y < 0) {
          const rxn = cross(r, { x: 0, y: 1, z: 0 });
          const jn = -(1 + E_FLOOR) * u.y / (1 / PIN_M + dot(rxn, rxn) / PIN_I);
          applyImpulse(p, at, { x: 0, y: jn, z: 0 });
          if (!p.fell && -u.y > 0.9) { p.fell = true; this.events.push({ type: 'pinfall', n: p.n, hard: Math.min(1, -u.y / 4) }); }
          // and the drag of it along the boards
          const after = spotVel(p, at).v;
          const ts = Math.hypot(after.x, after.z);
          if (ts > 1e-4) {
            const t = { x: -after.x / ts, y: 0, z: -after.z / ts };
            const rxt = cross(r, t);
            const jt = Math.min(ts / (1 / PIN_M + dot(rxt, rxt) / PIN_I), MU_FLOOR * jn);
            applyImpulse(p, at, { x: t.x * jt, y: 0, z: t.z * jt });
          }
        }
      }

      // the kickboards either side of the deck, which is what sends pins back across
      for (const at of [e.base, e.top]) {
        for (const side of [-1, 1]) {
          const over = side > 0 ? at.x - (KICK_X - PIN_RAD) : (-KICK_X + PIN_RAD) - at.x;
          if (over <= 0) continue;
          const n = { x: -side, y: 0, z: 0 };
          p.x += n.x * over * 0.7;
          const { v: u, r } = spotVel(p, at);
          const vn = dot(u, n);
          if (vn < 0) {
            const rxn = cross(r, n);
            const j = -(1 + E_WALL) * vn / (1 / PIN_M + dot(rxn, rxn) / PIN_I);
            applyImpulse(p, at, { x: n.x * j, y: n.y * j, z: n.z * j });
            this.events.push({ type: 'kickback', n: p.n });
          }
        }
      }

      if (p.z < LANE.END - 0.05 || p.y < PIT_FLOOR) {   // off the back of the deck and into the pit
        p.gone = true;
        this.events.push({ type: 'pitpin', n: p.n });
        continue;
      }
      if (touching && Math.hypot(p.vx, p.vy, p.vz) < SLEEP_V && Math.hypot(p.wx, p.wy, p.wz) < SLEEP_W) {
        p.asleep = true;
        p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0;
      }
    }
  }

  // ---------- Things meeting things ----------
  collide() {
    const b = this.ball;
    const live = b.state === 'roll' || b.state === 'pit';
    const bc = { x: b.x, y: b.y, z: b.z };

    for (let i = 0; i < this.pins.length; i++) {
      const p = this.pins[i];
      if (p.gone) continue;

      // the ball into a pin. It meets the rod low down, below the pin's middle of mass, which is why a pin leaves
      // the deck instead of just tipping: its foot is knocked out from under it.
      if (live && Math.abs(b.z - p.z) < 0.6) {
        const at = nearestOnRod(p, bc);
        const d = Math.hypot(at.x - b.x, at.y - b.y, at.z - b.z);
        if (d < R + PIN_RAD && d > 1e-6) {
          const n = { x: (at.x - b.x) / d, y: (at.y - b.y) / d, z: (at.z - b.z) / d };
          const { v: pv, r } = spotVel(p, at);
          const rb = { x: at.x - b.x, y: at.y - b.y, z: at.z - b.z };
          const bw = cross({ x: b.wx, y: b.wy, z: b.wz }, rb);
          const bv = { x: b.vx + bw.x, y: b.vy + bw.y, z: b.vz + bw.z };
          const rel = dot({ x: bv.x - pv.x, y: bv.y - pv.y, z: bv.z - pv.z }, n);
          if (rel > 0) {
            const mb = this.mass;
            const rxn = cross(r, n);
            const j = (1 + E_BALL) * rel / (1 / mb + 1 / PIN_M + dot(rxn, rxn) / PIN_I);
            b.vx -= j * n.x / mb; b.vz -= j * n.z / mb;
            applyImpulse(p, at, { x: n.x * j, y: n.y * j, z: n.z * j });
            const sep = (R + PIN_RAD - d) * 0.8;
            p.x += n.x * sep; p.y += n.y * sep; p.z += n.z * sep;
            this.events.push({ type: 'hit', n: p.n, hard: Math.min(1, j / 9) });
          }
        }
      }

      // pins into each other, rod against rod, so one can sail over another instead of ploughing it
      for (let k = i + 1; k < this.pins.length; k++) {
        const q = this.pins[k];
        if (q.gone || (p.asleep && q.asleep)) continue;
        const [ap, aq] = nearestRods(p, q);
        const dx = aq.x - ap.x, dy = aq.y - ap.y, dz = aq.z - ap.z;
        const d = Math.hypot(dx, dy, dz);
        if (d >= PIN_RAD * 2 || d < 1e-6) continue;
        const n = { x: dx / d, y: dy / d, z: dz / d };
        const sep = (PIN_RAD * 2 - d) * 0.4;
        p.x -= n.x * sep; p.y -= n.y * sep; p.z -= n.z * sep;
        q.x += n.x * sep; q.y += n.y * sep; q.z += n.z * sep;
        const a1 = spotVel(p, ap), a2 = spotVel(q, aq);
        const rel = dot({ x: a1.v.x - a2.v.x, y: a1.v.y - a2.v.y, z: a1.v.z - a2.v.z }, n);
        if (rel <= 0) continue;
        const r1 = cross(a1.r, n), r2 = cross(a2.r, n);
        const j = (1 + E_PIN) * rel / (2 / PIN_M + dot(r1, r1) / PIN_I + dot(r2, r2) / PIN_I);
        applyImpulse(p, ap, { x: -n.x * j, y: -n.y * j, z: -n.z * j });
        applyImpulse(q, aq, { x: n.x * j, y: n.y * j, z: n.z * j });
        this.events.push({ type: 'click', hard: Math.min(1, j / 4) });
      }
    }
  }

  // ---------- Where this throw would end up, run ahead on a copy (for the aim line) ----------
  // Gives back the path as a list of points down the lane, so the game can draw it. The pins are left out of the
  // run ahead on purpose: the line shows you where the ball goes, not what it would do when it gets there.
  predict(throwArgs, stepEvery = 0.04) {
    const copy = new Alley();
    copy.pins = [];
    copy.throwBall({ ...throwArgs, exact: true });
    const path = [{ x: copy.ball.x, z: copy.ball.z }];
    let t = 0, since = 0;
    while ((copy.ball.state === 'roll' || copy.ball.state === 'gutter') && t < 12) {
      copy.step(STEP * 20);
      t += STEP * 20;
      since += STEP * 20;
      if (since >= stepEvery) { since = 0; path.push({ x: copy.ball.x, z: copy.ball.z }); }
    }
    path.push({ x: copy.ball.x, z: copy.ball.z });
    return { path, gutter: copy.ball.state === 'gutter' || copy.events.some(e => e.type === 'gutter') };
  }
}
// >>>>> END OF FILE: Haven/games/bowling/physics.js <<<<<
