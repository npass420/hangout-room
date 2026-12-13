// hud.js — the rooms' on-screen bits stay out of the way until you want them:
//   three small buttons in the corners, each opening its panel and leaving it open until it's clicked again:
//     💬 bottom left: the chat (a red dot on it when a message comes in while it's closed)
//     ☰  bottom right: the menu (connection, sound, and the room's buttons)
//     👥 top right: who's here, in every room (world.js keeps the count on the button)
//   the room's title and its instructions at the top show when they change (entering, sitting down, standing up),
//   then fade away after a few seconds.
//   Right-click anywhere closes whatever's open: the chat, the menu, who's here, and (through the 'close-panels' event)
//   each room's own cards: the ⌨ instructions, the 🌌 holodeck window, saved builds, an "are you sure?" (as a no).
//   (The right-click menu itself never shows: index.html blocks it on every page.)
// setupHud() once per room.

const TITLE_TIME = 4000;  // how long the title and instructions show before fading (ms)
let started = false;

export function setupHud() {
  if (started) return;
  started = true;
  const css = document.createElement('style');
  css.textContent = `#ui { transition: opacity 0.8s; } #ui.faded { opacity: 0; }`;
  document.head.appendChild(css);

  // the corner buttons: each one opens and closes its own panel
  const toggle = (btnId, cls, opened) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const open = document.body.classList.toggle(cls);
      btn.blur();
      if (open && opened) opened();
    });
  };
  toggle('chatBtn', 'chatOpen', () => {
    const dot = document.getElementById('newDot'), msgs = document.getElementById('msgs'), input = document.getElementById('chatInput');
    if (dot) dot.style.display = 'none';
    if (msgs) msgs.scrollTop = msgs.scrollHeight;
    if (input && !window.matchMedia('(max-width: 700px)').matches) input.focus();   // (ready to type; not on phones, where it pops the keyboard)
  });
  toggle('menuBtn', 'menuOpen');
  toggle('whoBtn', 'whoOpen');

  // right-click: close everything that's open (each room closes its own cards when it hears 'close-panels').
  // Only a right-click that stays put: a right-drag is turning the view, and closes nothing.
  const closeAll = () => {
    document.body.classList.remove('chatOpen', 'menuOpen', 'whoOpen');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    window.dispatchEvent(new Event('close-panels'));
  };
  let rDown = null, rAt = 0;
  document.addEventListener('pointerdown', e => { if (e.button === 2) { rDown = { x: e.clientX, y: e.clientY }; rAt = performance.now(); } }, true);
  document.addEventListener('pointerup', e => {
    if (e.button !== 2 || !rDown) return;
    const still = Math.hypot(e.clientX - rDown.x, e.clientY - rDown.y) < 6;
    rDown = null;
    if (still) closeAll();
  }, true);
  document.addEventListener('contextmenu', e => {
    e.preventDefault();   // (no browser menu, anywhere)
    if (performance.now() - rAt > 1500) closeAll();   // (a long press on a phone: no right button seen, so close here)
  });

  // the title and instructions: shown when their words change, then faded
  const ui = document.getElementById('ui');
  if (ui) {
    let words = '', timer = 0;
    const show = () => {
      const now = ui.textContent;
      if (now === words) return;   // (set again with the same words: nothing new to show)
      words = now;
      ui.classList.remove('faded');
      clearTimeout(timer);
      timer = setTimeout(() => ui.classList.add('faded'), TITLE_TIME);
    };
    new MutationObserver(show).observe(ui, { childList: true, characterData: true, subtree: true });
    window.addEventListener('room-show', () => { words = ''; show(); });
    show();
  }
}
