// =====================================================================================================================
// >>>>> START OF FILE: Haven/snowdraw.js <<<<<
// The falling snow on the loading cover: shaded flakes at every depth (far specks, mid flakes, close soft blurred
// ones, and a few crystals turning), drifting on a gentle wind over a deep night sky, darker toward the edges.
// It runs on its own thread (snowworker.js) wherever the browser allows, so it keeps falling smoothly while the room
// loads; where it can't, start.js runs it right on the page instead.
//   startSnow(canvas, width, height)   start drawing on that canvas (sizes in real pixels)
//     gives back { size(width, height), stop() }
// =====================================================================================================================
const makeCanvas = n => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(n, n);
  const c = document.createElement('canvas'); c.width = c.height = n; return c;
};
const nextFrame = typeof requestAnimationFrame === 'function' ? f => requestAnimationFrame(f) : f => setTimeout(() => f(performance.now()), 16);

function sprite(r, blur, crystal) {   // (one flake, drawn once: shaded soft round, or a six-armed crystal)
  const n = Math.ceil(r * 2 + blur * 4 + 4), c = makeCanvas(n);
  const g = c.getContext('2d'), m = n / 2;
  if (crystal) {
    g.strokeStyle = 'rgba(235,246,255,0.95)'; g.lineWidth = Math.max(1, r * 0.09); g.lineCap = 'round';
    g.shadowColor = 'rgba(170,215,255,0.9)'; g.shadowBlur = r * 0.5;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, ex = m + Math.cos(a) * r, ey = m + Math.sin(a) * r;
      g.beginPath(); g.moveTo(m, m); g.lineTo(ex, ey); g.stroke();
      for (const f of [0.5, 0.75]) {   // (the little branches)
        const bx = m + Math.cos(a) * r * f, by = m + Math.sin(a) * r * f, bl = r * 0.28 * (1.1 - f);
        for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + Math.cos(a + s2 * 0.7) * bl, by + Math.sin(a + s2 * 0.7) * bl); g.stroke(); }
      }
    }
  } else {
    const grd = g.createRadialGradient(m - r * 0.25, m - r * 0.25, 0, m, m, r + blur);   // (lit a little from the top left)
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.45, 'rgba(225,240,255,0.85)');
    grd.addColorStop(0.8, 'rgba(170,205,240,0.35)'); grd.addColorStop(1, 'rgba(150,190,235,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(m, m, r + blur, 0, Math.PI * 2); g.fill();
  }
  return { img: c, w: n };
}

export function startSnow(canvas, width, height) {
  const sg = canvas.getContext('2d');
  const SPRITES = { far: sprite(1.2, 0.6), mid: sprite(2.4, 1.2), near: sprite(5, 6), crystal: sprite(9, 0, true) };
  let flakes = [], W = 0, H = 0, sky = null, edge = null, running = true, last = performance.now();
  function size(w, h) {
    W = canvas.width = Math.max(1, Math.round(w)); H = canvas.height = Math.max(1, Math.round(h));
    const scale = Math.min(2, Math.max(1, H / 900)), area = (W * H) / (1280 * 720) / (scale * scale);
    flakes = [];
    const add = (kind, n, speed, alpha) => { for (let i = 0; i < n * area; i++) flakes.push({ kind, x: Math.random() * W, y: Math.random() * H,
      v: speed * (0.7 + Math.random() * 0.6) * scale, s: (0.7 + Math.random() * 0.6) * scale, a: alpha * (0.6 + Math.random() * 0.4),
      ph: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.8, rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 0.8 }); };
    add('far', 260, 18, 0.55); add('mid', 120, 42, 0.75); add('near', 26, 95, 0.5); add('crystal', 10, 60, 0.9);
    sky = sg.createLinearGradient(0, 0, 0, H);   // (a deep night sky, a faint cold glow low down)
    sky.addColorStop(0, '#020308'); sky.addColorStop(0.65, '#060a16'); sky.addColorStop(1, '#0d1526');
    edge = sg.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);   // (darker toward the edges)
    edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.55)');
  }
  function draw(now) {
    if (!running) return;
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    const wind = Math.sin(now * 0.00023) * 0.6 + Math.sin(now * 0.00061) * 0.3;
    sg.globalAlpha = 1; sg.fillStyle = sky; sg.fillRect(0, 0, W, H);
    for (const f of flakes) {
      const depth = f.kind === 'far' ? 0.3 : f.kind === 'mid' ? 0.6 : 1;
      f.y += f.v * dt; f.ph += dt * f.sw; f.rot += f.spin * dt;
      f.x += (Math.sin(f.ph) * 14 + wind * 40) * depth * dt * f.s;
      if (f.y > H + 30) { f.y = -30; f.x = Math.random() * W; }
      if (f.x > W + 30) f.x = -30; else if (f.x < -30) f.x = W + 30;
      const sp = SPRITES[f.kind], w = sp.w * f.s;
      sg.globalAlpha = f.a;
      if (f.kind === 'crystal') { sg.save(); sg.translate(f.x, f.y); sg.rotate(f.rot); sg.drawImage(sp.img, -w / 2, -w / 2, w, w); sg.restore(); }
      else sg.drawImage(sp.img, f.x - w / 2, f.y - w / 2, w, w);
    }
    sg.globalAlpha = 1; sg.fillStyle = edge; sg.fillRect(0, 0, W, H);
    nextFrame(draw);
  }
  size(width, height);
  nextFrame(draw);
  return { size, stop() { running = false; } };
}
// >>>>> END OF FILE: Haven/snowdraw.js <<<<<
