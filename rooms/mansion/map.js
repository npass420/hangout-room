// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/mansion/map.js (file 3 of 5, 97 lines) <<<<<
// The Mansion's map: M opens it (M again, or a right-click, closes it). Gold lines on black glass, matching Haven's
// interface: every room, every doorway, everyone in the house as a dot in their own color, and you as a gold arrow
// pointing the way you're looking. Live while it's open. The front of the house (where you come in) is at the bottom.
// makeMap(PLAN, { WALL, DOOR_W, CELL }) gives back { toggle(), close(), open, draw(me, others) }
//   me: { x, z, yaw }; others: [{ x, z, color }]
// =====================================================================================================================
export function makeMap(PLAN, { WALL, DOOR_W, CELL }) {
  const css = document.createElement('style');
  css.textContent = `
    #mansionMap { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(0.96); z-index: 14;
      padding: 18px; border-radius: 18px; background: rgba(10,9,8,0.9); opacity: 0; pointer-events: none;
      transition: opacity 0.18s, transform 0.18s;
      box-shadow: 0 6px 30px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(233,190,100,0.75), inset 0 0 22px rgba(255,200,110,0.12); }
    #mansionMap.up { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    #mansionMap canvas { display: block; }
    #mansionMap .mapFoot { margin-top: 10px; text-align: center; font-size: 13px; letter-spacing: 0.08em; color: #e9c98f; opacity: 0.75; }`;
  document.head.appendChild(css);
  const box = document.createElement('div'); box.id = 'mansionMap';
  const cv = document.createElement('canvas');
  const foot = document.createElement('div'); foot.className = 'mapFoot'; foot.textContent = 'M to close';
  box.append(cv, foot);
  document.body.appendChild(box);
  const g = cv.getContext('2d');
  let open = false, scale = 8, dpr = 1;
  const W = PLAN.width, D = PLAN.depth;

  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    scale = Math.min((window.innerWidth * 0.78) / W, (window.innerHeight * 0.72) / D);
    cv.style.width = Math.round(W * scale) + 'px'; cv.style.height = Math.round(D * scale) + 'px';
    cv.width = Math.round(W * scale * dpr); cv.height = Math.round(D * scale * dpr);
  }
  window.addEventListener('resize', () => { if (open) size(); });
  const sx = x => (x + W / 2) * scale, sy = z => (z + D / 2) * scale;   // (the front, at +z, comes out at the bottom)

  function draw(me, others) {
    if (!open) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    // the rooms, the entry hall a little brighter
    for (const rm of PLAN.rooms) {
      g.fillStyle = rm.id === PLAN.entry ? 'rgba(255,210,130,0.10)' : 'rgba(255,210,130,0.04)';
      g.fillRect(sx(rm.x0), sy(rm.z0), (rm.x1 - rm.x0) * scale, (rm.z1 - rm.z0) * scale);
    }
    // the walls, with a gap for every doorway
    g.strokeStyle = '#e9be64'; g.lineCap = 'butt';
    g.shadowColor = 'rgba(255,200,100,0.55)'; g.shadowBlur = 6;
    for (const s of PLAN.segs) {
      g.lineWidth = Math.max(1.5, WALL * scale * (s.a < 0 || s.b < 0 ? 1.6 : 1));
      const half = CELL / 2, gap = s.door ? DOOR_W / 2 : 0;
      const pts = s.door ? [[-half - WALL / 2, -gap], [gap, half + WALL / 2]] : [[-half - WALL / 2, half + WALL / 2]];
      for (const [a, b] of pts) {
        g.beginPath();
        if (s.axis === 'x') { g.moveTo(sx(s.x + a), sy(s.z)); g.lineTo(sx(s.x + b), sy(s.z)); }
        else { g.moveTo(sx(s.x), sy(s.z + a)); g.lineTo(sx(s.x), sy(s.z + b)); }
        g.stroke();
      }
      if (s.locked) {   // (nothing locks yet: a locked door will show as a red bar)
        g.strokeStyle = '#ff5a4a'; g.lineWidth = 2; g.beginPath();
        if (s.axis === 'x') { g.moveTo(sx(s.x - gap), sy(s.z)); g.lineTo(sx(s.x + gap), sy(s.z)); }
        else { g.moveTo(sx(s.x), sy(s.z - gap)); g.lineTo(sx(s.x), sy(s.z + gap)); }
        g.stroke(); g.strokeStyle = '#e9be64';
      }
    }
    g.shadowBlur = 0;
    // the way home: a small gold ring on the entry hall's front wall
    const entry = PLAN.rooms[PLAN.entry];
    g.strokeStyle = '#ffd36a'; g.lineWidth = 2;
    g.beginPath(); g.arc(sx(entry.cx), sy(entry.z1) - 7, 4, 0, Math.PI * 2); g.stroke();
    // everyone else
    for (const o of others) {
      g.fillStyle = o.color || '#ffffff';
      g.beginPath(); g.arc(sx(o.x), sy(o.z), 5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1.5; g.stroke();
    }
    // you: a gold arrow pointing the way you look
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), px = sx(me.x), py = sy(me.z);
    const rx = -fz, rz = fx;   // (sideways)
    g.fillStyle = '#ffd36a'; g.shadowColor = 'rgba(255,210,110,0.9)'; g.shadowBlur = 10;
    g.beginPath();
    g.moveTo(px + fx * 11, py + fz * 11);
    g.lineTo(px - fx * 6 + rx * 7, py - fz * 6 + rz * 7);
    g.lineTo(px - fx * 2, py - fz * 2);
    g.lineTo(px - fx * 6 - rx * 7, py - fz * 6 - rz * 7);
    g.closePath(); g.fill();
    g.shadowBlur = 0;
  }
  return {
    get open() { return open; },
    toggle() { open = !open; if (open) size(); box.classList.toggle('up', open); },
    close() { open = false; box.classList.remove('up'); },
    draw
  };
}
// >>>>> END OF FILE: Studio/rooms/mansion/map.js (file 3 of 5, 97 lines) <<<<<