// =====================================================================================================================
// >>>>> START OF FILE: Haven/snowworker.js <<<<<
// The loading cover's snow, on its own thread: start.js hands it the cover's canvas, and it keeps the snow falling
// smoothly however busy the page is building the room (snowdraw.js does the drawing).
// Messages in: { canvas, width, height } to start, { width, height } on a resize, { stop: true } at the end.
// =====================================================================================================================
import { startSnow } from './snowdraw.js';
let snow = null;
self.onmessage = e => {
  const m = e.data || {};
  if (m.stop) { if (snow) snow.stop(); self.close(); return; }
  if (m.canvas) snow = startSnow(m.canvas, m.width, m.height);
  else if (snow) snow.size(m.width, m.height);
};
// >>>>> END OF FILE: Haven/snowworker.js <<<<<
