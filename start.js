// =====================================================================
// start.js — the front door. There's no lobby any more: the page opens straight into the Gallery.
// A cover of falling snow (snowdraw.js: shaded flakes at every depth, drifting on a gentle wind over a deep night sky)
// hides the room while it loads, every time, whichever room; then the cover fades and the room shows,
// with the name box over it. Type your name (or keep the saved one) and press Enter or ✓ to step in.
// ?room=game opens Blocks instead, ?room=maker the Maker and ?room=scene the Scene Room (the editors, the top row of
// the gallery's portal wall), ?room=pool Pool and ?room=olympus the Olympus garden (the bottom row), and ?room=arcade
// the Arcade, ?room=mansion the Mansion. Your name is asked once per visit: once you've come in, every
// room after that (through any portal) takes you straight in, still under the snow, but no name box.
// =====================================================================
const ROOMS = {
  gallery: { name: 'The Gallery', file: './rooms/gallery/studio.js' },
  game:    { name: 'Blocks', file: './rooms/blocks/games.js' },
  maker:   { name: 'Maker', file: './rooms/maker/maker.js' },
  scene:   { name: 'Scene Room', file: './rooms/maker/scene.js' },
  pool:    { name: 'Pool', file: './rooms/pool/billiard.js' },
  olympus: { name: 'Olympus Garden', file: './rooms/olympus/olympus.js' },
  arcade:  { name: 'Arcade', file: './rooms/arcade/arcade.js' },
  mansion: { name: 'Mansion', file: './rooms/mansion/mansion.js' }
};
const asked = new URLSearchParams(location.search).get('room');
const room = ROOMS[asked] ? asked : 'gallery';
import { peekSwap } from './swap.js';
import { startSnow } from './snowdraw.js';
let inside = false;   // (already came in once this visit: straight in, the name kept)
try { inside = sessionStorage.getItem('havenIn') === '1'; } catch (e) {}
const swapping = peekSwap(room) || inside;

const cover = document.getElementById('cover');
const loadFlake = document.getElementById('loadFlake');
const nameBox = document.getElementById('nameBox');
const nameInput = document.getElementById('nameInput');
const nameTitle = document.getElementById('nameTitle');

// ---------- The name box: a saved name is filled in, so it's one press to come in ----------
let saved = '';
try { saved = (localStorage.getItem('hangoutName') || '').trim().slice(0, 20); } catch (e) {}
if (saved) { nameInput.value = saved; nameTitle.textContent = `Welcome back, ${saved}!`; }
document.getElementById('nameOk').addEventListener('click', () => document.getElementById('enter').click());   // the room's own way in
document.getElementById('enter').addEventListener('click', () => {   // (once you're in with a name, the rest of the visit skips the box)
  if (nameInput.value.trim()) try { sessionStorage.setItem('havenIn', '1'); } catch (e) {}
});

// ---------- The snow on the cover (snowdraw.js), on its own thread where the browser allows (snowworker.js), so it
// keeps falling smoothly while the room loads; otherwise right here on the page ----------
const snow = document.createElement('canvas');
snow.style.cssText = 'position:absolute; inset:0; width:100%; height:100%;';
cover.appendChild(snow);
let stopSnow = () => {};
{
  const px = () => { const dpr = Math.min(window.devicePixelRatio || 1, 2); return [Math.round(innerWidth * dpr), Math.round(innerHeight * dpr)]; };
  let onSize = null;
  if (snow.transferControlToOffscreen && typeof Worker !== 'undefined') {
    const worker = new Worker(new URL('./snowworker.js', import.meta.url), { type: 'module' });
    const off = snow.transferControlToOffscreen(), [w, h] = px();
    worker.postMessage({ canvas: off, width: w, height: h }, [off]);
    onSize = () => { const [w, h] = px(); worker.postMessage({ width: w, height: h }); };
    stopSnow = () => worker.postMessage({ stop: true });
  } else {
    const [w, h] = px(), here = startSnow(snow, w, h);
    onSize = () => { const [w, h] = px(); here.size(w, h); };
    stopSnow = () => here.stop();
  }
  addEventListener('resize', onSize);
  const stop = stopSnow;
  stopSnow = () => { removeEventListener('resize', onSize); stop(); };
}

// ---------- Load the room behind the cover, then fade the cover away ----------
window.addEventListener('room-ready', () => {
  window.dispatchEvent(new Event('room-show'));
  loadFlake.classList.remove('on');
  cover.classList.add('gone');
  setTimeout(() => { cover.style.display = 'none'; stopSnow(); }, 1400);   // (the snow stops once it's faded)
  if (swapping && saved) { document.getElementById('enter').click(); return; }   // (swapped in: straight in, no name box)
  nameBox.classList.add('show');
  if (!('ontouchstart' in window)) { nameInput.focus(); nameInput.select(); }   // (no pop-up keyboard on phones until they tap it)
}, { once: true });
import(ROOMS[room].file).catch(e => {
  console.warn('Room load', e);
  loadFlake.textContent = `${ROOMS[room].name} couldn't load · tap to try again`;
  loadFlake.classList.add('oops');
  loadFlake.addEventListener('click', () => location.reload());
});
