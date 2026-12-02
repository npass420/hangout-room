// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/swap.js <<<<<
// Swapping rooms in place (the billiard button): the room you leave writes down where you were standing and which
// way you faced; the next page (start.js and the room) reads it back, so you come in on the same spot, through a white
// flash instead of the snow, and straight in without the name box.
//   swapTo(room, spot)   leave for that room: spot { x, z, yaw, pitch }. (The caller flashes white and takes itself off
//                        its room's list first.)
//   peekSwap(room)       is a swap into this room waiting? (start.js uses it to pick the white cover)
//   takeSwap(room)       the spot to start on, once (null if you didn't swap in)
// =====================================================================================================================
const KEY = 'hangoutSwap', FRESH = 20000;   // (a swap more than 20 seconds old is forgotten)
function read(room) {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return v && v.to === room && Date.now() - v.t < FRESH ? v : null;
  } catch (e) { return null; }
}
export function swapTo(room, spot) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ to: room, t: Date.now(), ...spot })); } catch (e) {}
  location.href = location.pathname + (room === 'gallery' ? '' : '?room=' + room);
}
export function peekSwap(room) { return !!read(room); }
export function takeSwap(room) {
  const v = read(room);
  try { sessionStorage.removeItem(KEY); } catch (e) {}
  return v;
}
// >>>>> END OF FILE: HangoutRoom/swap.js <<<<<
