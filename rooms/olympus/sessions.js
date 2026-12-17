// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/sessions.js <<<<<
// Game sessions at Olympus's table (Nate, Dec 4): the table is a launch pad. Start a game that's its own scene
// (Solitaire now, Poker next) and you sparkle away into it; the table stays free for everyone else. Every game being
// played lights up one of the four orbs on the gold stands round the table (it glows up, breathing, with gold sparkles
// swirling round it); more games than four float as glowing gold orbs over the pool, here and there. Click one to
// sparkle in and watch. When you leave a game you sparkle back, standing in the room beside the table.
// The database: tables/sessions/<id> = { game, owner, name, t, state } (the game writes its own state; the session
// goes when its owner leaves or drops off).
//   makeSessions({ scene, db, myId, room, stands, glowStand, poolSpot })   room: which room's games these are ('olympus' or
//     'gallery': each room only shows its own; a session with no room is Olympus's); stands: the four stand orbs [{ x, y, z }];
//     glowStand(i, on): make stand orb i glow up; poolSpot(): a random spot floating over the pool
//     gives back {
//       create(game, name)   a new session of yours: its id (it's removed if you drop off)
//       end(id)              remove a session of yours
//       get(id)              a session's { game, owner, name } (or null)
//       burst(x, y, z)       a puff of gold sparkles (someone vanishing into a game, or coming back)
//       flash(atPeak)        the screen fills with soft gold sparkle light, atPeak() runs while it's full, then it clears
//       update(dt, t)        every frame
//     }
//   Every orb's parts carry userData.session: its id.
// =====================================================================================================================
import * as THREE from 'three';
import { ref, push, set, remove, onValue, onDisconnect } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

const ORB_R = 0.13;   // a pool orb's size

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeSessions({ scene, db, myId, room = 'olympus', stands = [], glowStand = () => {}, poolSpot = () => ({ x: 0, y: 1.5, z: 6 }) }) {
  const dot = dotTexture();
  const group = new THREE.Group();
  scene.add(group);
  const sessions = {};   // id -> { game, owner, name, orb, stand (0..3, or -1 over the pool), spot }
  const standUsed = [];
  // a stand orb in use: an easy target round it (the orb itself is temple.js's, glowing up)
  function standTarget(i, id) {
    const g = new THREE.Group();
    const hitBall = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    g.add(hitBall); g.position.set(stands[i].x, stands[i].y, stands[i].z);
    g.traverse(o => { o.userData.session = id; });
    group.add(g);
    return g;
  }
  // an orb: a glowing gold core in a glassy shell with a soft halo, a game going on inside it
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.15, 0.5), toneMapped: false });
  function makeOrb(id) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(ORB_R * 0.45, 16, 12), coreMat);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(ORB_R, 28, 18), new THREE.MeshPhysicalMaterial({ color: 0xffd98a, roughness: 0.05,
      transmission: 0, transparent: true, opacity: 0.35, clearcoat: 1, emissive: 0x6a4410, emissiveIntensity: 0.6, depthWrite: false }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffc860, transparent: true, opacity: 0.6, depthWrite: false,
      blending: THREE.AdditiveBlending, toneMapped: false }));
    halo.scale.setScalar(ORB_R * 5); halo.raycast = () => {};
    const hitBall = new THREE.Mesh(new THREE.SphereGeometry(ORB_R * 1.8, 10, 8), new THREE.MeshBasicMaterial({ visible: false }));   // (an easy target)
    g.add(core, shell, halo, hitBall);
    g.traverse(o => { o.userData.session = id; });
    group.add(g);
    return g;
  }
  onValue(ref(db, 'tables/sessions'), s => {
    const all = s.val() || {};
    for (const id of Object.keys(sessions)) if (!all[id] || (all[id].room || 'olympus') !== room) {
      const v = sessions[id];
      burst(...worldOf(v.orb));
      group.remove(v.orb);
      if (v.stand >= 0) { standUsed[v.stand] = false; glowStand(v.stand, false); }
      delete sessions[id];
    }
    // (oldest games first, so everyone puts the same game on the same stand)
    for (const [id, v] of Object.entries(all).sort((a, b) => ((a[1] && a[1].t) || 0) - ((b[1] && b[1].t) || 0))) {
      if (!v || !v.game || (v.room || 'olympus') !== room) continue;
      if (!sessions[id]) {
        const i = stands.findIndex((_, k) => !standUsed[k]);
        if (i >= 0) { standUsed[i] = true; glowStand(i, true); sessions[id] = { stand: i, orb: standTarget(i, id) }; }
        else { const spot = poolSpot(); sessions[id] = { stand: -1, spot, orb: makeOrb(id) }; sessions[id].orb.position.set(spot.x, spot.y, spot.z); }
        burst(...worldOf(sessions[id].orb));
      }
      Object.assign(sessions[id], { game: v.game, owner: v.owner, name: v.name || 'Someone' });
    }
  });
  function worldOf(o) { const w = new THREE.Vector3(); o.getWorldPosition(w); return [w.x, w.y, w.z]; }

  function create(game, name) {
    const r = push(ref(db, 'tables/sessions'));
    onDisconnect(r).remove();
    set(r, { game, owner: myId, name, room, t: Date.now() }).catch(e => console.warn('Session', e));
    return r.key;
  }
  function end(id) { remove(ref(db, 'tables/sessions/' + id)).catch(() => {}); }
  function get(id) { const s = sessions[id]; return s ? { game: s.game, owner: s.owner, name: s.name } : null; }

  // ---------- Sparkles: someone vanishing into a game, or coming back ----------
  const N = 700, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  for (let i = 0; i < N; i++) pos[i * 3 + 1] = -50;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: dot, color: 0xffd27a, size: 0.09, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false }));
  pts.frustumCulled = false; pts.raycast = () => {};
  scene.add(pts);
  let at = 0;
  function burst(x, y, z) {   // (a column of sparkles where a person stands, swirling up and out)
    for (let n = 0; n < 160; n++) {
      const i = at; at = (at + 1) % N;
      const a = Math.random() * Math.PI * 2, r = Math.random() * 0.3, h = Math.random() * 1.5;
      pos[i * 3] = x + Math.cos(a) * r; pos[i * 3 + 1] = y + h; pos[i * 3 + 2] = z + Math.sin(a) * r;
      vel[i * 3] = Math.cos(a) * (0.3 + Math.random() * 0.6); vel[i * 3 + 1] = 0.6 + Math.random() * 1.4; vel[i * 3 + 2] = Math.sin(a) * (0.3 + Math.random() * 0.6);
      life[i] = 0.8 + Math.random() * 0.7;
    }
  }

  // ---------- The screen's gold sparkle flash ----------
  const veil = document.createElement('div');
  veil.style.cssText = 'position:fixed; inset:0; pointer-events:none; opacity:0; transition:opacity 0.4s; z-index:40;' +
    'background: radial-gradient(circle at 30% 40%, rgba(255,246,214,0.95) 0 2px, transparent 3px) 0 0 / 47px 53px,' +
    'radial-gradient(circle at 70% 60%, rgba(255,226,150,0.9) 0 1.5px, transparent 3px) 0 0 / 61px 41px,' +
    'radial-gradient(ellipse at center, #fff6dc 0%, #ffdc8a 45%, #d8a040 100%);';
  document.body.appendChild(veil);
  let busy = false;
  function flash(atPeak) {
    if (busy) return; busy = true;
    veil.style.opacity = '1';
    setTimeout(() => { try { atPeak(); } catch (e) { console.warn(e); } setTimeout(() => { veil.style.opacity = '0'; busy = false; }, 150); }, 430);
  }

  let swirlT = 0;
  function update(dt, t) {
    swirlT += dt;
    Object.values(sessions).forEach((v, i) => {
      if (v.stand < 0) {   // (over the pool: bobbing gently where it floats)
        v.orb.position.y = v.spot.y + Math.sin(t * 1.1 + i * 1.9) * 0.08;
      } else if (swirlT > 0.05) {   // (on a stand: gold sparkles swirling up round the glowing orb)
        const s = stands[v.stand], a = t * 3 + Math.random() * 6.28;
        for (let k = 0; k < 2; k++) {
          const i2 = at; at = (at + 1) % N;
          pos[i2 * 3] = s.x + Math.cos(a + k * 3.14) * 0.22; pos[i2 * 3 + 1] = s.y - 0.1 + Math.random() * 0.1; pos[i2 * 3 + 2] = s.z + Math.sin(a + k * 3.14) * 0.22;
          vel[i2 * 3] = -Math.sin(a) * 0.25; vel[i2 * 3 + 1] = 0.35 + Math.random() * 0.3; vel[i2 * 3 + 2] = Math.cos(a) * 0.25; life[i2] = 0.9;
        }
      }
    });
    if (swirlT > 0.05) swirlT = 0;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      vel[i * 3] *= 0.97; vel[i * 3 + 2] *= 0.97;
      if (life[i] <= 0) pos[i * 3 + 1] = -50;
    }
    geo.attributes.position.needsUpdate = true;
  }
  return { create, end, get, burst, flash, update, group };
}
// >>>>> END OF FILE: Haven/rooms/olympus/sessions.js <<<<<
