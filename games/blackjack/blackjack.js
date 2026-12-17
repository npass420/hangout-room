// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/blackjack/blackjack.js <<<<<
// Blackjack at the gallery's card table (Nate, Dec 14): its own scene (tablegame.js), one dealer across the table and
// four places along your side, computer players in every place nobody's sitting in. Everyone starts with 2,000 chips.
//   The rules: six decks in the shoe (shuffled again when it runs low). Bets 10 to 1,000. The dealer stands on every 17.
//   Blackjack (an ace and a ten card as your first two) pays 3 to 2. Double on any first two cards (one more card, the
//   bet doubled). Split a pair into two hands (up to four hands; split aces get one card each). The dealer checks for
//   blackjack when showing an ace or a ten card. No insurance (it's a losing bet; left out to keep the table quick).
//   Each round: everyone sets a bet and presses Deal (Ready, for friends); then each place plays in turn, left to
//   right; then the dealer turns the hidden card and draws to 17; then the bets are paid.
//   Computer players play the book (basic strategy) and bet a little differently each round.
//   Playing together, like Poker: whoever starts it runs it; a watcher can take a computer player's place, dealt in
//   from the next round. Someone not ready 25 seconds after the others sits that round out; a minute on a turn stands.
// startBlackjack({ renderer, canvas, sid, watching, onLeave, banner })   gives back { scene, camera, update, resize, stop }
// =====================================================================================================================
import { makeCardRoom } from '../cards/tablegame.js';
import { SUITS, RANKS } from '../cards/cards.js';

const START = 2000, MIN = 10, MAX = 1000, DECKS = 6, TURN_SECS = 60, READY_SECS = 25;
const CPU_NAMES = ['Vesper', 'Rook', 'Marlowe', 'Ivy', 'Cassius', 'Juno', 'Silas', 'Wren'];
const val = c => c[0] === 'A' ? 11 : 'TJQK'.includes(c[0]) ? 10 : +c[0];
export function total(cards) {   // { n, soft }
  let n = 0, aces = 0;
  for (const c of cards) { n += val(c); if (c[0] === 'A') aces++; }
  while (n > 21 && aces) { n -= 10; aces--; }
  return { n, soft: aces > 0 };
}
const isBJ = h => h.cards.length === 2 && total(h.cards).n === 21 && !h.split;
const fmt = n => Math.round(n).toLocaleString('en-US');

// ---------- the book: what a computer player does ----------
export function basic(cards, up, { canDouble, canSplit }) {
  const d = val(up) === 11 ? 11 : val(up);
  const t = total(cards);
  if (canSplit && cards.length === 2 && val(cards[0]) === val(cards[1])) {
    const p = val(cards[0]);
    if (p === 11 || p === 8) return 'split';
    if (p === 9 && d !== 7 && d < 10) return 'split';
    if (p === 7 && d <= 7) return 'split';
    if (p === 6 && d <= 6) return 'split';
    if (p === 4 && (d === 5 || d === 6)) return 'split';
    if ((p === 2 || p === 3) && d <= 7) return 'split';
  }
  if (t.soft && t.n <= 21) {
    if (t.n >= 19) return 'stand';
    if (t.n === 18) { if (d >= 3 && d <= 6) return canDouble ? 'double' : 'stand'; return d >= 9 ? 'hit' : 'stand'; }
    if (t.n === 17) return canDouble && d >= 3 && d <= 6 ? 'double' : 'hit';
    if (t.n >= 15) return canDouble && d >= 4 && d <= 6 ? 'double' : 'hit';
    return canDouble && d >= 5 && d <= 6 ? 'double' : 'hit';
  }
  const n = t.n;
  if (n >= 17) return 'stand';
  if (n >= 13) return d <= 6 ? 'stand' : 'hit';
  if (n === 12) return d >= 4 && d <= 6 ? 'stand' : 'hit';
  if (n === 11) return canDouble ? 'double' : 'hit';
  if (n === 10) return canDouble && d <= 9 ? 'double' : 'hit';
  if (n === 9) return canDouble && d >= 3 && d <= 6 ? 'double' : 'hit';
  return 'hit';
}

const HELP = `
  <h3>The goal</h3>
  <ul><li>Beat the dealer: get closer to 21 than the dealer without going over.</li></ul>
  <h3>Card values</h3>
  <ul><li>2 to 10 count their number. Jack, Queen, King count 10. An ace counts 11, or 1 if 11 would take you over 21 (a "soft" hand has an ace counting 11).</li></ul>
  <h3>A round</h3>
  <ol><li>Set your bet with the chip buttons (10 to 1,000), then press Deal.</li>
    <li>Everyone gets two cards face up. The dealer gets one up and one hidden.</li>
    <li>On your turn: <b>Hit</b> to take a card, <b>Stand</b> to stop.
      <b>Double</b>: double your bet, take exactly one more card (first two cards only).
      <b>Split</b>: two cards of the same value become two hands, each with its own bet (up to four hands; split aces get one card each).</li>
    <li>Over 21 is a bust: you lose that bet.</li>
    <li>The dealer turns the hidden card and must hit until 17 or more, and stands on every 17.</li></ol>
  <h3>Pay</h3>
  <ul><li>Win: paid 1 to 1. Blackjack (ace and a ten card, first two cards): paid 3 to 2.</li>
    <li>Tie: a push, your bet comes back. A blackjack after a split counts as 21, not blackjack.</li>
    <li>If the dealer shows an ace or a ten card, they check for blackjack first.</li></ul>
  <h3>Chips</h3>
  <ul><li>Everyone starts with 2,000. Out of chips? Press Rebuy for another 2,000.</li>
    <li>Computer players fill the empty places. Friends watching can press Take a seat.</li></ul>`;

function newShoe() {
  const d = [];
  for (let k = 0; k < DECKS; k++) for (const s of SUITS) for (const r of RANKS) d.push(r + s);
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

export function startBlackjack({ renderer, canvas, sid, watching = false, onLeave = () => {}, banner = () => {} }) {
  const T = makeCardRoom({ renderer, canvas, sid, watching, onLeave, banner, title: 'Blackjack', helpHtml: HELP });
  const { scene, camera } = T;
  let st = null;
  const names = new Set();
  const cpuSeat = () => { const name = CPU_NAMES.find(n => !names.has(n)) || 'Guest'; names.add(name); return { id: null, name, cpu: true, chips: START, bet: 0, ready: false, hands: [] }; };
  let wantSeats = {}, timer = 0.6, turnClock = 0, readyClock = 0;
  if (T.host) {
    st = { seats: [cpuSeat(), { id: T.myId, name: T.myName, cpu: false, chips: START, bet: 25, ready: false, hands: [] }, cpuSeat(), cpuSeat()],
      dealer: { cards: [], hide: true }, phase: 'bet', turn: null, shoe: newShoe(), round: 0, msg: 'Place your bets' };
    T.onSeats(m => { wantSeats = m; });
    T.onAct((id, a) => { const i = st.seats.findIndex(s => s.id === id); if (i >= 0) play(i, a); });
  }
  const save = () => { if (T.host) T.save(st); };
  const draw = () => { if (st.shoe.length < 20) st.shoe = newShoe(); return st.shoe.pop(); };
  const inRound = s => s.hands && s.hands.length > 0;

  function seatPeople() {   // (between rounds: people who left go back to computer players; people asking get a place)
    st.seats.forEach((s, i) => { if (!s.cpu && s.id !== T.myId && !wantSeats[s.id]) { names.delete(s.name); st.seats[i] = cpuSeat(); } });
    for (const [id, name] of Object.entries(wantSeats)) {
      if (st.seats.some(s => s.id === id)) continue;
      const i = st.seats.findIndex(s => s.cpu); if (i < 0) break;
      names.delete(st.seats[i].name);
      st.seats[i] = { id, name: String(name).slice(0, 20), cpu: false, chips: START, bet: 25, ready: false, hands: [] };
    }
    st.seats.forEach((s, i) => { if (s.cpu && s.chips < MIN) { names.delete(s.name); st.seats[i] = cpuSeat(); } });
  }
  function startBetting() {
    seatPeople();
    st.seats.forEach(s => { s.hands = []; s.ready = false; s.cur = 0; s.bet = Math.min(s.bet || 25, s.chips); if (s.cpu) { s.bet = Math.min(s.chips, [10, 25, 25, 50, 50, 100, 150, 200][Math.floor(Math.random() * 8)]); s.ready = true; } });
    st.dealer = { cards: [], hide: true }; st.turn = null; st.phase = 'bet'; st.msg = 'Place your bets'; readyClock = 0;
    save();
  }
  function deal() {
    st.round++;
    st.seats.forEach(s => {
      if (s.ready && s.bet >= MIN && s.bet <= s.chips) { s.chips -= s.bet; s.hands = [{ cards: [], bet: s.bet }]; }
      else s.hands = [];
    });
    if (!st.seats.some(inRound)) { startBetting(); return; }
    for (let r = 0; r < 2; r++) { st.seats.forEach(s => { if (inRound(s)) s.hands[0].cards.push(draw()); }); st.dealer.cards.push(draw()); }
    st.dealer.hide = true; st.phase = 'deal'; st.msg = ''; timer = 2.0;
    save();
  }
  function afterDeal() {
    const up = st.dealer.cards[0];
    if ((val(up) === 10 || val(up) === 11) && total(st.dealer.cards).n === 21) {   // (the dealer peeks: blackjack, the round's over)
      st.dealer.hide = false; st.msg = 'Dealer has blackjack'; settle(); return;
    }
    st.phase = 'play'; st.turn = null; nextTurn();
  }
  function nextTurn() {   // (the next hand that still has to play, left to right; blackjacks don't play)
    let i = st.turn ? st.turn.seat : 0, h = st.turn ? st.turn.hand + 1 : 0;
    for (; i < 4; i++, h = 0) {
      const s = st.seats[i];
      for (; s.hands && h < s.hands.length; h++) {
        const hd = s.hands[h];
        if (!hd.done && !isBJ(hd) && total(hd.cards).n < 21) { st.turn = { seat: i, hand: h }; turnClock = 0; timer = 0.9; save(); return; }
        hd.done = true;
      }
    }
    st.turn = null; dealerPlays();
  }
  function play(i, a) {
    if (!st || !a) return;
    const s = st.seats[i];
    if (a.a === 'rebuy') { if (!s.cpu && s.chips < MIN && !inRound(s)) { s.chips += START; save(); } return; }
    if (a.a === 'bet' && st.phase === 'bet' && !s.ready) { s.bet = Math.max(0, Math.min(MAX, s.chips, Math.round(+a.v || 0))); save(); return; }
    if (a.a === 'ready' && st.phase === 'bet') { if (s.bet >= MIN && s.bet <= s.chips) { s.ready = true; save(); } return; }
    if (a.a === 'unready' && st.phase === 'bet') { s.ready = false; save(); return; }
    if (st.phase !== 'play' || !st.turn || st.turn.seat !== i) return;
    const hd = s.hands[st.turn.hand], two = hd.cards.length === 2;
    if (a.a === 'hit') {
      hd.cards.push(draw());
      if (total(hd.cards).n >= 21 || hd.aces) hd.done = true;
    } else if (a.a === 'stand') hd.done = true;
    else if (a.a === 'double') {
      if (!two || s.chips < hd.bet || hd.aces) return;
      s.chips -= hd.bet; hd.bet *= 2; hd.doubled = true; hd.cards.push(draw()); hd.done = true;
    } else if (a.a === 'split') {
      if (!two || val(hd.cards[0]) !== val(hd.cards[1]) || s.hands.length >= 4 || s.chips < hd.bet || hd.aces) return;
      s.chips -= hd.bet;
      const aces = hd.cards[0][0] === 'A';
      const other = { cards: [hd.cards.pop()], bet: hd.bet, split: true, aces };
      hd.split = true; hd.aces = aces;
      hd.cards.push(draw()); other.cards.push(draw());
      s.hands.splice(st.turn.hand + 1, 0, other);
      if (aces) { hd.done = true; other.done = true; }   // (split aces: one card each)
    } else return;
    turnClock = 0; timer = 0.75;
    if (hd.done || total(hd.cards).n >= 21) { hd.done = true; nextTurn(); return; }
    save();
  }
  function dealerPlays() {
    st.phase = 'dealer'; st.dealer.hide = false; st.msg = ''; timer = 1.1;
    const anyLive = st.seats.some(s => (s.hands || []).some(h => total(h.cards).n <= 21 && !isBJ(h)));
    st.dealerDone = !anyLive;   // (everyone bust or blackjack: the dealer doesn't need to draw)
    save();
  }
  function dealerStep() {
    const t = total(st.dealer.cards);
    if (!st.dealerDone && t.n < 17) { st.dealer.cards.push(draw()); timer = 0.9; save(); return; }
    settle();
  }
  function settle() {
    const d = total(st.dealer.cards).n, dBJ = st.dealer.cards.length === 2 && d === 21;
    st.seats.forEach(s => (s.hands || []).forEach(h => {
      const n = total(h.cards).n;
      let pay = 0, res;
      if (isBJ(h)) { if (dBJ) { pay = h.bet; res = 'Push'; } else { pay = h.bet * 2.5; res = 'Blackjack!'; } }
      else if (n > 21) { res = 'Bust'; }
      else if (dBJ) { res = 'Dealer blackjack'; }
      else if (d > 21 || n > d) { pay = h.bet * 2; res = 'Win'; }
      else if (n === d) { pay = h.bet; res = 'Push'; }
      else res = 'Lose';
      pay = Math.floor(pay); s.chips += pay; h.res = res; h.net = pay - h.bet; h.done = true;
    }));
    st.dealer.hide = false; st.phase = 'settle'; st.turn = null;
    st.msg = d > 21 ? 'Dealer busts' : dBJ ? 'Dealer has blackjack' : `Dealer has ${d}`;
    timer = 4.5; save();
  }
  function hostTick(dt) {
    if (!st) return;
    if (st.phase === 'bet') {
      const people = st.seats.filter(s => !s.cpu);
      const ready = people.filter(s => s.ready);
      if (people.length && ready.length === people.length) { deal(); return; }
      if (ready.length) { readyClock += dt; if (readyClock > READY_SECS) deal(); } else readyClock = 0;
      return;
    }
    if (st.phase === 'deal') { if ((timer -= dt) <= 0) afterDeal(); return; }
    if (st.phase === 'dealer') { if ((timer -= dt) <= 0) dealerStep(); return; }
    if (st.phase === 'settle') { if ((timer -= dt) <= 0) startBetting(); return; }
    if (st.phase !== 'play' || !st.turn) return;
    const s = st.seats[st.turn.seat], hd = s.hands[st.turn.hand];
    if (s.cpu) {
      if ((timer -= dt) > 0) return;
      const two = hd.cards.length === 2;
      let m = basic(hd.cards, st.dealer.cards[0], { canDouble: two && s.chips >= hd.bet && !hd.aces, canSplit: two && s.hands.length < 4 && s.chips >= hd.bet && !hd.aces });
      play(st.turn.seat, { a: m });
      return;
    }
    turnClock += dt;
    if (turnClock > TURN_SECS || (s.id !== T.myId && !wantSeats[s.id])) play(st.turn.seat, { a: 'stand' });
  }
  if (!T.host) T.onState(v => { st = v; });

  // ---------- drawing it ----------
  const SPOT = [{ x: -5.2, z: 0.2, a: 0.42 }, { x: -1.85, z: 1.05, a: 0.13 }, { x: 1.85, z: 1.05, a: -0.13 }, { x: 5.2, z: 0.2, a: -0.42 }];
  const S = 0.8;
  T.deckAt(4.6, -2.9);
  const mySeat = () => st ? st.seats.findIndex(s => s.id === T.myId) : -1;
  let lastRes = '';
  function layout() {
    if (!st || !st.seats) return;
    const keys = [], chipKeys = [], labelKeys = [];
    // the dealer
    st.dealer.cards.forEach((c, k) => { const key = `d_${k}_${c}`; keys.push(key);
      T.card(key, c, { x: (k - (st.dealer.cards.length - 1) / 2) * 1.0, z: -2.55, s: 0.85, up: !(k === 1 && st.dealer.hide), delay: st.phase === 'deal' ? (k * 5 + 4) * 0.16 : 0 }); });
    if (st.dealer.cards.length) {
      const t = total(st.dealer.hide ? [st.dealer.cards[0]] : st.dealer.cards);
      T.label('dealer', 'Dealer  ·  ' + (t.n > 21 ? 'Bust' : t.n), 0, -3.95, { y: 0.6, size: 0.9 }); labelKeys.push('dealer');
    }
    keys.push('shoe'); T.card('shoe', 'AS', { x: 4.6, z: -2.9, y: 0.05, s: 0.85, ry: 0.4, up: false });
    const me = mySeat();
    st.seats.forEach((s, i) => {
      const sp = SPOT[i], n = (s.hands || []).length;
      const turnHere = st.turn && st.turn.seat === i;
      (s.hands || []).forEach((h, hi) => {
        const hx = sp.x + (hi - (n - 1) / 2) * 1.55 * (n > 2 ? 0.8 : 1), hz = sp.z - Math.abs(hi - (n - 1) / 2) * 0.1;
        h.cards.forEach((c, k) => { const key = `s${i}_${hi}_${k}_${c}`; keys.push(key);
          T.card(key, c, { x: hx + k * 0.3 * S - (h.cards.length - 1) * 0.15 * S, z: hz - k * 0.36 * S, y: k * 0.004, ry: sp.a, s: S * (n > 2 ? 0.85 : 1), up: true,
            delay: st.phase === 'deal' ? (k * 5 + i) * 0.16 : 0 }); });
        T.chips(`b${i}_${hi}`, h.bet, hx, hz + 1.0); chipKeys.push(`b${i}_${hi}`);
        const t = total(h.cards), active = turnHere && st.turn.hand === hi;
        const txt = h.res ? `${h.res}${h.net > 0 ? '  +' + fmt(h.net) : h.net < 0 ? '  −' + fmt(-h.net) : ''}` : isBJ(h) ? 'Blackjack!' : t.n > 21 ? 'Bust' : (t.soft && t.n < 21 ? 'Soft ' : '') + t.n;
        T.label(`v${i}_${hi}`, txt, hx, hz - 1.15, { y: 0.8, size: 0.62, glow: active || (h.net > 0), color: h.net < 0 || t.n > 21 ? '#c9a98a' : '#ffe6a0' }); labelKeys.push(`v${i}_${hi}`);
        if (active) T.glowAt(hx, hz);
      });
      if (st.phase === 'bet' && s.bet > 0) { T.chips(`b${i}_0`, s.bet, sp.x, sp.z + 1.0); chipKeys.push(`b${i}_0`); }
      T.chips('bank' + i, s.chips, sp.x + (i === 0 ? -1.1 : i === 3 ? 1.1 : i === 1 ? -1.45 : 1.45), sp.z + 1.0); chipKeys.push('bank' + i);
      const tag = (s.name || '?') + (s.cpu ? ' 🤖' : '') + '  ·  ' + fmt(s.chips) + (st.phase === 'bet' && !s.cpu ? (s.ready ? '  ✓' : '  …') : '');
      T.label('n' + i, tag, sp.x, sp.z + 1.8, { y: 0.45, size: 0.8, glow: i === me, color: i === me ? '#fff2c4' : '#e8d8b0' }); labelKeys.push('n' + i);
    });
    if (!st.turn) T.glowAt(0, 0, false);
    T.cards.keep(keys); T.chipsKeep(chipKeys); T.labelsKeep(labelKeys);
    const rk = st.phase === 'settle' ? 'r' + st.round : '';
    if (rk && rk !== lastRes) st.seats.forEach((s, i) => (s.hands || []).forEach(h => { if (h.net > 0) T.sparkle(SPOT[i].x, 0.3, SPOT[i].z, isBJ(h) ? 140 : 70); }));
    lastRes = rk;
  }
  let seatAsked = false;
  function controls() {
    if (!st || !st.seats) { T.bar([]); T.info(''); return; }
    const me = mySeat(), s = me >= 0 ? st.seats[me] : null;
    if (!s) {
      T.info(st.msg || '');
      T.bar(seatAsked ? [{ text: '⏳ You\'ll be dealt in next round', fn: () => {}, on: false }] : st.seats.some(p => p.cpu) ? [{ text: '🪑 Take a seat', hot: true, fn: () => { seatAsked = true; T.askSeat(); } }] : []);
      return;
    }
    if (st.phase === 'bet') {
      if (s.chips < MIN) { T.info('Out of chips'); T.bar([{ text: 'Rebuy 2,000', hot: true, fn: () => T.act({ a: 'rebuy' }) }]); return; }
      if (s.ready) { T.info(`Bet ${fmt(s.bet)}  ·  waiting for the others`); T.bar([{ text: 'Change bet', fn: () => T.act({ a: 'unready' }) }]); return; }
      const most = Math.min(MAX, s.chips), add = v => () => T.act({ a: 'bet', v: Math.min(most, s.bet + v) });
      T.info(`Your bet ${fmt(s.bet)}  ·  10 to 1,000`);
      T.bar([5, 25, 100, 500].map(v => ({ text: '+' + v, on: s.bet + v <= most, fn: add(v) }))
        .concat([{ text: 'Clear', on: s.bet > 0, fn: () => T.act({ a: 'bet', v: 0 }) },
          { text: T.host ? 'Deal' : 'Ready', hot: true, on: s.bet >= MIN, fn: () => T.act({ a: 'ready' }) }]));
      return;
    }
    if (st.phase === 'play' && st.turn && st.turn.seat === me) {
      const hd = s.hands[st.turn.hand], two = hd.cards.length === 2, t = total(hd.cards);
      T.info(`${s.hands.length > 1 ? 'Hand ' + (st.turn.hand + 1) + '  ·  ' : ''}${t.soft ? 'Soft ' : ''}${t.n}  ·  Dealer shows ${val(st.dealer.cards[0]) === 11 ? 'an ace' : val(st.dealer.cards[0])}`);
      T.bar([{ text: 'Hit', hot: true, fn: () => T.act({ a: 'hit' }) }, { text: 'Stand', hot: true, fn: () => T.act({ a: 'stand' }) },
        { text: 'Double', on: two && s.chips >= hd.bet && !hd.aces, fn: () => T.act({ a: 'double' }) },
        { text: 'Split', on: two && val(hd.cards[0]) === val(hd.cards[1]) && s.hands.length < 4 && s.chips >= hd.bet && !hd.aces, fn: () => T.act({ a: 'split' }) }]);
      return;
    }
    const who = st.turn ? st.seats[st.turn.seat].name + ' to play' : '';
    T.info(st.msg || who);
    T.bar([]);
  }
  function update(dt, t) { T.update(dt, t, dt2 => { if (T.host) hostTick(dt2); layout(); controls(); }); }
  if (T.host) startBetting();
  return { scene, camera, update, resize: T.resize, stop: T.stop };
}
// >>>>> END OF FILE: Haven/games/blackjack/blackjack.js <<<<<
