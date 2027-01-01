// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/poker/poker.js <<<<<
// Poker, five card draw, at the gallery's card table (Nate, Dec 14): its own scene (tablegame.js), four seats round a
// black velvet table, computer players in every seat nobody's sitting in. Everyone starts with 2,000 chips.
//   A hand: blinds 10 and 20; five cards each; a round of betting; everyone still in throws away up to three cards (four
//   if they keep an ace) and gets new ones; a second round of betting; the best hand left wins the pot (side pots when
//   someone's all in). Normal betting: fold, check, call, bet or raise (a raise at least the size of the last one), all in.
//   Your cards are face up in front of you; everyone else's stay face down until the showdown.
//   Computer players play by their hand's strength and the price to call, with a little bluffing, each a touch different.
//   Playing together: whoever starts it runs it; anyone who comes in to watch can take a computer player's seat and is
//   dealt in next hand. Out of chips: a computer player is replaced by a fresh one; a person can buy back in for 2,000.
//   Someone taking more than a minute on their turn checks (or folds, if there's a bet to call).
// startPoker({ renderer, canvas, sid, watching, onLeave, banner })   gives back { scene, camera, update, resize, stop }
// The rules part (hand ranking, the computer players) is exported at the end for testing.
// =====================================================================================================================
import * as THREE from 'three';
import { makeCardRoom } from '../cards/tablegame.js';
import { SUITS, RANKS } from '../cards/cards.js';

const START = 2000, SB = 10, BB = 20, TURN_SECS = 60;
const CPU_NAMES = ['Vesper', 'Rook', 'Marlowe', 'Ivy', 'Cassius', 'Juno', 'Silas', 'Wren'];
const R = c => '23456789TJQKA'.indexOf(c[0]) + 2;   // (2..14, aces high)
const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const RANK_WORD = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };

// ---------- hand ranking: a bigger number is a better hand ----------
export function evaluate(cards) {
  const rs = cards.map(R).sort((a, b) => b - a);
  const flush = cards.every(c => c[1] === cards[0][1]);
  const uniq = [...new Set(rs)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (rs[0] - rs[4] === 4) straightHigh = rs[0];
    else if (rs[0] === 14 && rs[1] === 5) straightHigh = 5;   // (A 2 3 4 5)
  }
  const counts = {}; rs.forEach(r => { counts[r] = (counts[r] || 0) + 1; });
  const groups = Object.entries(counts).map(([r, n]) => [n, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let cat, ks;
  if (straightHigh && flush) { cat = 8; ks = [straightHigh]; }
  else if (groups[0][0] === 4) { cat = 7; ks = groups.map(g => g[1]); }
  else if (groups[0][0] === 3 && groups[1][0] === 2) { cat = 6; ks = groups.map(g => g[1]); }
  else if (flush) { cat = 5; ks = rs; }
  else if (straightHigh) { cat = 4; ks = [straightHigh]; }
  else if (groups[0][0] === 3) { cat = 3; ks = groups.map(g => g[1]); }
  else if (groups[0][0] === 2 && groups[1][0] === 2) { cat = 2; ks = groups.map(g => g[1]); }
  else if (groups[0][0] === 2) { cat = 1; ks = groups.map(g => g[1]); }
  else { cat = 0; ks = rs; }
  let score = cat;
  for (let i = 0; i < 5; i++) score = score * 15 + (ks[i] || 0);
  return { cat, score, ks };
}
export function handName(cards) {
  const e = evaluate(cards);
  if (e.cat === 8 && e.ks[0] === 14) return 'Royal flush';
  if (e.cat === 1) return 'Pair of ' + RANK_WORD[e.ks[0]];
  if (e.cat === 2) return 'Two pair, ' + RANK_WORD[e.ks[0]] + ' and ' + RANK_WORD[e.ks[1]];
  if (e.cat === 3) return 'Three ' + RANK_WORD[e.ks[0]];
  if (e.cat === 7) return 'Four ' + RANK_WORD[e.ks[0]];
  if (e.cat === 6) return 'Full house, ' + RANK_WORD[e.ks[0]] + ' over ' + RANK_WORD[e.ks[1]];
  return HAND_NAMES[e.cat];
}

// ---------- the computer players ----------
function drawInfo(cards) {   // (four to a flush, or four in a row)
  const bySuit = {}; cards.forEach((c, i) => { (bySuit[c[1]] = bySuit[c[1]] || []).push(i); });
  const flush4 = Object.values(bySuit).find(v => v.length === 4) || null;
  let straight4 = null;
  for (let lo = 1; lo <= 10 && !straight4; lo++) {   // (any four cards inside a run of five: lo..lo+4; ace counts low at lo = 1)
    const want = new Set([lo, lo + 1, lo + 2, lo + 3, lo + 4].map(r => r === 1 ? 14 : r)), got = [], used = new Set();
    cards.forEach((c, i) => { const r = R(c); if (want.has(r) && !used.has(r)) { used.add(r); got.push(i); } });
    if (got.length === 4) straight4 = got;
  }
  return { flush4, straight4 };
}
export function strength(cards, beforeDraw) {   // (0 to 1)
  const e = evaluate(cards);
  let s = [0.08 + e.ks[0] / 14 * 0.12, 0.3 + e.ks[0] / 14 * 0.18, 0.58 + e.ks[0] / 14 * 0.08, 0.72, 0.82, 0.86, 0.92, 0.97, 1][e.cat];
  if (beforeDraw && e.cat < 4) {
    const d = drawInfo(cards);
    if (d.flush4) s = Math.max(s, 0.45); else if (d.straight4) s = Math.max(s, 0.38);
  }
  return s;
}
export function cpuDiscards(cards) {   // which cards a computer player throws away (indexes)
  const e = evaluate(cards), rs = cards.map(R);
  const keepRanks = r => cards.map((c, i) => i).filter(i => !r.includes(rs[i]));
  if (e.cat >= 4 && e.cat !== 7) return [];                         // (straight, flush, full house, straight flush: stand pat)
  if (e.cat === 7) return keepRanks([e.ks[0]]).length === 1 && e.ks[1] < 10 ? keepRanks([e.ks[0]]) : [];
  if (e.cat === 3) return keepRanks([e.ks[0]]);                     // (three of a kind: draw two)
  if (e.cat === 2) return keepRanks([e.ks[0], e.ks[1]]);            // (two pair: draw one)
  const d = drawInfo(cards);
  if (d.flush4) return cards.map((c, i) => i).filter(i => !d.flush4.includes(i));
  if (d.straight4 && e.cat === 0) return cards.map((c, i) => i).filter(i => !d.straight4.includes(i));
  if (e.cat === 1) return keepRanks([e.ks[0]]);                     // (a pair: draw three)
  const order = cards.map((c, i) => i).sort((a, b) => rs[b] - rs[a]);
  if (rs[order[0]] === 14) return order.slice(1);                   // (an ace: keep it, draw four)
  return order.slice(2);                                            // (keep the two highest, draw three)
}
export function cpuAct(cards, { toCall, pot, chips, bet, cur, minRaise, raises, beforeDraw, nerve }) {
  const s = strength(cards, beforeDraw) + (Math.random() - 0.5) * 0.16 + nerve;
  const price = toCall / Math.max(1, pot + toCall);
  const canRaise = chips > toCall && raises < 3;
  const raiseTo = amt => ({ a: 'raise', to: Math.min(bet + chips, Math.max(cur + minRaise, Math.round(amt / 5) * 5)) });
  if (canRaise && s > 0.68 && Math.random() < 0.75) return raiseTo(cur + Math.max(minRaise, pot * (0.4 + Math.random() * 0.6)));
  if (toCall === 0) {
    if (canRaise && (s > 0.5 ? Math.random() < 0.45 : Math.random() < 0.08)) return raiseTo(cur + Math.max(minRaise, pot * 0.5));   // (a bet, or now and then a bluff)
    return { a: 'check' };
  }
  if (s > price + 0.16 || (toCall <= BB && s > 0.12)) return { a: 'call' };
  return { a: 'fold' };
}

// ---------- the game ----------
const HELP = `
  <h3>The goal</h3>
  <ul><li>Win chips by having the best five-card hand at the end, or by betting so everyone else folds.</li></ul>
  <h3>A hand</h3>
  <ol><li>The two players after the dealer put in the blinds: 10 and 20.</li>
    <li>Everyone gets five cards. Yours are face up in front of you.</li>
    <li>First betting round, starting after the big blind.</li>
    <li>The draw: click up to 3 of your cards to throw away (4 if you keep an ace), then press Draw. Press Stand pat to keep them all.</li>
    <li>Second betting round, starting after the dealer.</li>
    <li>Showdown: the best hand still in wins the pot.</li></ol>
  <h3>Betting</h3>
  <ul><li><b>Check</b>: pass when there's nothing to call. <b>Call</b>: match the bet.</li>
    <li><b>Bet / Raise</b>: put in more. Use − and + to pick the amount. A raise must be at least as big as the last one.</li>
    <li><b>Fold</b>: give up this hand. <b>All in</b>: bet every chip you have.</li>
    <li>If someone is all in, the chips they can't match go into a side pot they can't win.</li></ul>
  <h3>Hands, best first</h3>
  <ul><li>Straight flush (the best is the royal flush: 10 J Q K A of one suit)</li>
    <li>Four of a kind · Full house (three and a pair) · Flush (five of one suit)</li>
    <li>Straight (five in a row; an ace can be high or low) · Three of a kind</li>
    <li>Two pair · Pair · High card</li></ul>
  <h3>Chips</h3>
  <ul><li>Everyone starts with 2,000. Out of chips? Press Rebuy for another 2,000.</li>
    <li>Computer players sit in every empty seat. Friends watching can press Take a seat to play.</li></ul>`;

function newDeck() { const d = []; for (const s of SUITS) for (const r of RANKS) d.push(r + s); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d; }
const fmt = n => Math.round(n).toLocaleString('en-US');

export function startPoker({ renderer, canvas, sid, watching = false, onLeave = () => {}, banner = () => {} }) {
  const T = makeCardRoom({ renderer, canvas, sid, watching, onLeave, banner, title: 'Five Card Draw', helpHtml: HELP });
  const { scene, camera } = T;
  let st = null;

  // ---------- the host runs the game ----------
  let cpuNamesUsed = new Set();
  function cpuSeat() {
    const name = CPU_NAMES.find(n => !cpuNamesUsed.has(n)) || 'Dealer';
    cpuNamesUsed.add(name);
    return { id: null, name, cpu: true, chips: START, nerve: (Math.random() - 0.5) * 0.08 };
  }
  let wantSeats = {};   // id -> name: people asking to sit in (and those sitting)
  if (T.host) {
    st = { seats: [{ id: T.myId, name: T.myName, cpu: false, chips: START }, cpuSeat(), cpuSeat(), cpuSeat()], dealer: 3, phase: 'wait', pot: 0, hand: 0, msg: '' };
    T.onSeats(m => { wantSeats = m; });
    T.onAct((id, a) => { const i = st.seats.findIndex(s => s.id === id); if (i >= 0) play(i, a); });
  }
  let timer = 1.0, turnClock = 0;   // (host: the wait before the next thing happens; how long the player to act has had)
  const save = () => { if (T.host) T.save(st); };
  const live = s => s.inHand && !s.folded;
  const canBet = s => live(s) && !s.allIn;
  const nextFrom = (i, ok) => { for (let k = 1; k <= 4; k++) { const j = (i + k) % 4; if (ok(st.seats[j])) return j; } return -1; };

  function newHand() {
    // seats: people who left go back to computer players; people asking get a computer player's seat
    st.seats.forEach((s, i) => { if (i > 0 && !s.cpu && !wantSeats[s.id]) { cpuNamesUsed.delete(s.name); st.seats[i] = cpuSeat(); } });
    for (const [id, name] of Object.entries(wantSeats)) {
      if (st.seats.some(s => s.id === id)) continue;
      const i = st.seats.findIndex((s, k) => k > 0 && s.cpu);
      if (i < 0) break;
      cpuNamesUsed.delete(st.seats[i].name);
      st.seats[i] = { id, name: String(name).slice(0, 20), cpu: false, chips: START };
    }
    st.seats.forEach((s, i) => { if (s.cpu && s.chips <= 0) { cpuNamesUsed.delete(s.name); st.seats[i] = cpuSeat(); } });   // (a broke computer player leaves; a fresh one sits down)
    st.seats.forEach(s => Object.assign(s, { inHand: s.chips > 0, folded: false, allIn: false, bet: 0, put: 0, cards: [], say: '', show: false, acted: false, drew: null, win: 0 }));
    const players = st.seats.filter(s => s.inHand).length;
    if (players < 2) { st.phase = 'wait'; st.msg = 'Waiting for players with chips'; timer = 2; save(); return; }
    st.hand++; st.deck = newDeck(); st.pot = 0; st.winners = null; st.raises = 0;
    st.dealer = nextFrom(st.dealer, s => s.inHand);
    const sb = nextFrom(st.dealer, s => s.inHand), bb = nextFrom(sb, s => s.inHand);
    for (let r = 0; r < 5; r++) for (let k = 1; k <= 4; k++) { const s = st.seats[(st.dealer + k) % 4]; if (s.inHand) s.cards.push(st.deck.pop()); }
    post(sb, SB, 'Small blind'); post(bb, BB, 'Big blind');
    st.cur = BB; st.minRaise = BB;
    st.phase = 'bet1';
    st.toAct = nextFrom(bb, canBet);
    st.msg = `Hand ${st.hand}`;
    turnClock = 0; timer = 2.2;   // (time for the deal)
    checkRoundOver();
    save();
  }
  function post(i, amt, say) {
    const s = st.seats[i], a = Math.min(amt, s.chips);
    s.chips -= a; s.bet += a; s.put += a; s.say = say;
    if (!s.chips) s.allIn = true;
  }
  function play(i, a) {   // (a move: from the host's buttons, a seated friend, or a computer player)
    if (!st || !a) return;
    const s = st.seats[i];
    if (a.a === 'rebuy') { if (!s.cpu && s.chips <= 0 && !live(s)) { s.chips = START; s.say = 'Bought in'; save(); } return; }
    if (st.toAct !== i) return;
    if (st.phase === 'draw') {
      if (!live(s) || s.drew != null) return;
      const ix = [...new Set((a.d || []).filter(n => Number.isInteger(n) && n >= 0 && n < 5))];
      const limit = s.cards.some((c, k) => c[0] === 'A' && !ix.includes(k)) ? 4 : 3;
      if (ix.length > limit) return;
      if (st.deck.length < ix.length) st.deck = st.deck.concat(newDeck().filter(c => !st.seats.some(p => p.cards.includes(c))));
      for (const k of ix) s.cards[k] = st.deck.pop();
      s.drew = ix.length; s.say = ix.length ? `Draws ${ix.length}` : 'Stands pat';
      st.toAct = nextFrom(i, p => live(p) && p.drew == null);
      if (st.toAct < 0) startBet2();
      turnClock = 0; timer = 0.9; save(); return;
    }
    if (st.phase !== 'bet1' && st.phase !== 'bet2') return;
    if (!canBet(s)) return;
    const toCall = st.cur - s.bet;
    if (a.a === 'fold') { s.folded = true; s.say = 'Fold'; }
    else if (a.a === 'check') { if (toCall > 0) return; s.say = 'Check'; }
    else if (a.a === 'call') { if (toCall <= 0) { s.say = 'Check'; } else { const c = Math.min(toCall, s.chips); s.chips -= c; s.bet += c; s.put += c; s.say = s.chips ? `Call ${fmt(c)}` : 'All in'; if (!s.chips) s.allIn = true; } }
    else if (a.a === 'raise' || a.a === 'allin') {
      const most = s.bet + s.chips;
      let to = a.a === 'allin' ? most : Math.min(most, Math.round(+a.to || 0));
      if (to <= st.cur) { if (a.a === 'allin') { play(i, { a: 'call' }); return; } return; }   // (all in for less than the bet is just a call)
      const full = to - st.cur >= st.minRaise;
      if (!full && to < most) return;   // (too small a raise, unless it's all in)
      const add = to - s.bet; s.chips -= add; s.bet = to; s.put += add;
      if (full) { st.minRaise = to - st.cur; st.raises++; st.seats.forEach(p => { if (p !== s) p.acted = false; }); }
      s.say = !s.chips ? `All in ${fmt(to)}` : st.cur === 0 ? `Bet ${fmt(to)}` : `Raise to ${fmt(to)}`;
      st.cur = to;
      if (!s.chips) s.allIn = true;
    } else return;
    s.acted = true;
    turnClock = 0; timer = 0.9;
    if (st.seats.filter(live).length === 1) { finish(); save(); return; }
    st.toAct = nextFrom(i, p => canBet(p) && (!p.acted || p.bet < st.cur));
    checkRoundOver();
    save();
  }
  function checkRoundOver() {
    if (st.phase !== 'bet1' && st.phase !== 'bet2') return;
    const waiting = st.seats.some(p => canBet(p) && (!p.acted || p.bet < st.cur));
    const bettors = st.seats.filter(canBet).length;
    if (waiting && !(bettors <= 1 && st.seats.every(p => !canBet(p) || p.bet >= st.cur))) { if (st.toAct < 0) st.toAct = nextFrom(st.dealer, p => canBet(p) && (!p.acted || p.bet < st.cur)); return; }
    st.seats.forEach(p => { st.pot += p.bet; p.bet = 0; p.acted = false; });   // (the bets go into the pot)
    if (st.phase === 'bet1') {
      st.phase = 'draw'; st.msg = 'The draw';
      st.toAct = nextFrom(st.dealer, live);
    } else showdown();
  }
  function startBet2() {
    st.phase = 'bet2'; st.cur = 0; st.minRaise = BB; st.raises = 0; st.msg = 'Second round';
    st.seats.forEach(p => { if (live(p)) p.say = ''; });
    st.toAct = nextFrom(st.dealer, canBet);
    checkRoundOver();
  }
  function payOut(pots) {   // pots: [{ amount, who: [seat indexes] }]
    const won = {};
    for (const p of pots) {
      if (!p.who.length || !p.amount) continue;
      const best = Math.max(...p.who.map(i => evaluate(st.seats[i].cards).score));
      const ws = p.who.filter(i => evaluate(st.seats[i].cards).score === best);
      const each = Math.floor(p.amount / ws.length); let odd = p.amount - each * ws.length;
      const order = [1, 2, 3, 4].map(k => (st.dealer + k) % 4).filter(i => ws.includes(i));   // (the odd chip to the first after the dealer)
      for (const i of order) { won[i] = (won[i] || 0) + each + (odd-- > 0 ? 1 : 0); }
    }
    return won;
  }
  function showdown() {
    // side pots: each level of what people put in, shared by those who are still in and put in that much
    const levels = [...new Set(st.seats.filter(p => p.put > 0).map(p => p.put))].sort((a, b) => a - b);
    const pots = []; let prev = 0;
    for (const L of levels) {
      const amount = st.seats.reduce((t, p) => t + Math.max(0, Math.min(p.put, L) - prev), 0);
      pots.push({ amount, who: st.seats.map((p, i) => i).filter(i => live(st.seats[i]) && st.seats[i].put >= L) });
      prev = L;
    }
    // (chips put in that nobody still in can win, like a folded player's overbet, go to the best hand still in)
    const stranded = pots.filter(p => !p.who.length).reduce((t, p) => t + p.amount, 0);
    const real = pots.filter(p => p.who.length);
    if (stranded && real.length) real[real.length - 1].amount += stranded;
    const won = payOut(real);
    st.seats.forEach(p => { if (live(p)) p.show = true; });
    award(won, true);
  }
  function finish() {   // (everyone else folded)
    st.seats.forEach(p => { st.pot += p.bet; p.bet = 0; });
    const i = st.seats.findIndex(live);
    award({ [i]: st.pot }, false);
  }
  function award(won, shown) {
    st.winners = [];
    for (const [i, amt] of Object.entries(won)) {
      const s = st.seats[i]; s.chips += amt; s.win = amt;
      st.winners.push({ i: +i, amt, hand: shown ? handName(s.cards) : '' });
    }
    st.pot = 0; st.phase = 'show'; st.toAct = -1;
    const w = st.winners.map(x => `${st.seats[x.i].name} wins ${fmt(x.amt)}${x.hand ? ' · ' + x.hand : ''}`);
    st.msg = w.join('   ');
    timer = shown ? 6.5 : 3.5;
  }
  function hostTick(dt) {
    if (!st) return;
    if (st.phase === 'wait') { if ((timer -= dt) <= 0) newHand(); return; }
    if (st.phase === 'show') { if ((timer -= dt) <= 0) newHand(); return; }
    if (st.toAct < 0) return;
    const s = st.seats[st.toAct];
    if (s.cpu) {
      if ((timer -= dt) > 0) return;
      timer = 0.8 + Math.random() * 0.9;
      if (st.phase === 'draw') play(st.toAct, { d: cpuDiscards(s.cards) });
      else play(st.toAct, cpuAct(s.cards, { toCall: st.cur - s.bet, pot: st.pot + st.seats.reduce((t, p) => t + p.bet, 0), chips: s.chips, bet: s.bet,
        cur: st.cur, minRaise: st.minRaise, raises: st.raises, beforeDraw: st.phase === 'bet1', nerve: s.nerve || 0 }));
      return;
    }
    turnClock += dt;
    const gone = s.id !== T.myId && !wantSeats[s.id];   // (they left the game mid hand)
    if (turnClock > TURN_SECS || gone) {
      if (st.phase === 'draw') play(st.toAct, { d: [] });
      else play(st.toAct, { a: st.cur - s.bet > 0 ? 'fold' : 'check' });
    }
  }
  if (!T.host) T.onState(v => { st = v; });

  // ---------- drawing it: you're always at the bottom ----------
  const SPOTS = [{ x: 0, z: 2.75, s: 1 }, { x: -5.5, z: 0.05, s: 0.62 }, { x: 0, z: -2.5, s: 0.62 }, { x: 5.5, z: 0.05, s: 0.62 }];
  const ANG = [0, -Math.PI / 2, -Math.PI, Math.PI / 2];   // (each seat's cards turned to face its player)
  const mySeat = () => st ? st.seats.findIndex(s => s.id === T.myId) : -1;
  const rel = i => { const m = Math.max(0, mySeat()); return (i - m + 4) % 4; };
  const dealerBtn = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#c9a24a'; g.lineWidth = 8; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke();
    g.fillStyle = '#141018'; g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('D', 64, 68);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 40), [new THREE.MeshStandardMaterial({ color: 0xe8e2d4 }), new THREE.MeshStandardMaterial({ map: t }), new THREE.MeshStandardMaterial({ color: 0xe8e2d4 })]);
    m.position.y = 0.03; scene.add(m); return m;
  })();
  T.deckAt(-1.9, -0.6);
  let sel = new Set(), raiseTo = 0, raiseKey = '', lastWinKey = '';
  function layout() {
    if (!st || !st.seats) return;
    const keys = [], chipKeys = [], labelKeys = [];
    const me = mySeat();
    st.seats.forEach((s, i) => {
      const r = rel(i), sp = SPOTS[r], a = ANG[r], ax = Math.cos(a), az = -Math.sin(a);   // (along the hand)
      if (!s.folded) (s.cards || []).forEach((c, k) => {   // (folded: their cards go back to the deck)
        const lift = i === me && st.phase === 'draw' && sel.has(k) ? 1 : 0;
        const off = (k - 2) * 1.12 * sp.s;
        const inX = -Math.sin(a) * 0.35 * lift, inZ = -Math.cos(a) * 0.35 * lift;   // (a card picked to throw away slides forward)
        const key = `h${i}_${k}_${c}`; keys.push(key);
        T.card(key, c, { x: sp.x + ax * off + inX, z: sp.z + az * off + inZ, y: lift * 0.12, ry: a, s: sp.s, up: i === me || s.show, delay: st.phase === 'bet1' ? (k * 4 + r) * 0.07 : 0 });
      });
      // the player's chips (beside their cards), their bet (toward the middle), their name
      const side = r === 0 ? { x: 4.4, z: 2.85 } : r === 2 ? { x: sp.x - 2.6, z: sp.z } : { x: sp.x + (r === 1 ? -1.25 : 1.25), z: sp.z + 0.4 };
      T.chips('bank' + i, s.chips, side.x, side.z); chipKeys.push('bank' + i);
      const toward = 0.5;
      T.chips('bet' + i, s.bet, sp.x * toward, sp.z * toward + (r === 0 ? -0.5 : 0)); chipKeys.push('bet' + i);
      const turn = st.toAct === i && st.phase !== 'show';
      const nameAt = r === 0 ? { x: -4.6, z: 2.85, y: 0.6 } : r === 2 ? { x: sp.x + 2.6, z: sp.z, y: 0.9 } : { x: sp.x, z: sp.z - 1.9, y: 0.9 };
      const who = (s.name || '?') + (s.cpu ? ' 🤖' : '') + '  ·  ' + fmt(s.chips);
      T.label('name' + i, who, nameAt.x, nameAt.z, { y: nameAt.y, glow: turn, color: s.folded ? '#8a7a5a' : '#ffe6a0' }); labelKeys.push('name' + i);
      const say = st.phase === 'show' && s.show && live(s) ? handName(s.cards) : s.say;
      if (say) { T.label('say' + i, say, sp.x * 0.62, r === 2 ? -1.0 : sp.z * 0.62 + (r === 0 ? 0.2 : 0) + (r === 1 || r === 3 ? -0.9 : 0), { y: 0.75, size: 0.8, color: s.win ? '#fff2b0' : '#e8d8b0', glow: !!s.win }); labelKeys.push('say' + i); }
      if (turn) T.glowAt(sp.x, sp.z);
      if (i === st.dealer) { const dx = sp.x + (r === 0 ? -3.1 : r === 2 ? 2.0 : 1.3), dz = sp.z + (r === 1 || r === 3 ? -1.4 : r === 0 ? -0.2 : 0.5); dealerBtn.position.x += (dx - dealerBtn.position.x) * 0.15; dealerBtn.position.z += (dz - dealerBtn.position.z) * 0.15; }
    });
    if (st.toAct < 0 || st.phase === 'show' || st.phase === 'wait') T.glowAt(0, 0, false);
    // the pot in the middle (at the showdown, sliding over to whoever won it)
    const total = st.pot + st.seats.reduce((t, p) => t + (p.bet || 0), 0);
    T.chips('pot', st.pot, 0.6, -0.55); chipKeys.push('pot');
    if (total) { T.label('pot', 'Pot ' + fmt(total), 0.6, -0.55, { y: 0.85, size: 0.85 }); labelKeys.push('pot'); }
    keys.push('deck');
    T.card('deck', 'AS', { x: -1.9, z: -0.6, y: 0.02, s: 0.7, up: false });
    T.cards.keep(keys); T.chipsKeep(chipKeys); T.labelsKeep(labelKeys);
    // the winner's sparkles, once
    const wk = st.phase === 'show' && st.winners ? st.hand + ':' + st.winners.map(w => w.i).join(',') : '';
    if (wk && wk !== lastWinKey) { for (const w of st.winners) { const sp = SPOTS[rel(w.i)]; T.sparkle(sp.x, 0.3, sp.z, 90); } }
    lastWinKey = wk;
  }

  // ---------- your buttons ----------
  function controls() {
    if (!st || !st.seats) { T.bar([]); T.info(''); return; }
    const me = mySeat();
    const s = me >= 0 ? st.seats[me] : null;
    const free = st.seats.some((p, i) => i > 0 && p.cpu);
    if (!s) {   // (watching)
      T.info(st.msg || '');
      T.bar(seatAsked ? [{ text: '⏳ You\'ll be dealt in next hand', fn: () => {}, on: false }] : free ? [{ text: '🪑 Take a seat', hot: true, fn: () => { seatAsked = true; T.askSeat(); } }] : []);
      return;
    }
    if (!live(s) && s.chips <= 0 && st.phase !== 'show') { T.info('Out of chips'); T.bar([{ text: 'Rebuy 2,000', hot: true, fn: () => T.act({ a: 'rebuy' }) }]); return; }
    const mine = s.cards && s.cards.length === 5 ? handName(s.cards) : '';
    const myTurn = st.toAct === me && live(s);
    if (myTurn && st.phase === 'draw') {
      const limit = s.cards.some((c, k) => c[0] === 'A' && !sel.has(k)) ? 4 : 3;
      T.info(`Click cards to throw away (up to ${limit})  ·  ${mine}`);
      T.bar([{ text: sel.size ? `Draw ${sel.size}` : 'Stand pat', hot: true, on: sel.size <= limit, fn: () => { T.act({ d: [...sel] }); sel = new Set(); } }]);
      return;
    }
    if (myTurn && (st.phase === 'bet1' || st.phase === 'bet2')) {
      const toCall = st.cur - s.bet, most = s.bet + s.chips;
      const lo = Math.min(most, st.cur + st.minRaise);
      const k = st.hand + ':' + st.phase + ':' + st.cur;
      if (k !== raiseKey) { raiseKey = k; raiseTo = lo; }
      raiseTo = Math.max(lo, Math.min(most, raiseTo));
      const pot = st.pot + st.seats.reduce((t, p) => t + p.bet, 0);
      T.info(`${toCall > 0 ? fmt(toCall) + ' to call' : 'Your turn'}  ·  Pot ${fmt(pot)}  ·  ${mine}`);
      const list = [];
      if (toCall > 0) list.push({ text: 'Fold', fn: () => T.act({ a: 'fold' }) });
      list.push(toCall > 0 ? { text: s.chips <= toCall ? `All in ${fmt(s.bet + s.chips)}` : `Call ${fmt(toCall)}`, hot: true, fn: () => T.act({ a: 'call' }) }
        : { text: 'Check', hot: true, fn: () => T.act({ a: 'check' }) });
      if (s.chips > toCall) {
        const step = Math.max(BB, Math.round(pot / 10 / 10) * 10);
        list.push({ text: '−', on: raiseTo > lo, fn: () => { raiseTo = Math.max(lo, raiseTo - step); } });
        list.push({ text: (st.cur ? 'Raise to ' : 'Bet ') + fmt(raiseTo), fn: () => T.act(raiseTo >= most ? { a: 'allin' } : { a: 'raise', to: raiseTo }) });
        list.push({ text: '+', on: raiseTo < most, fn: () => { raiseTo = Math.min(most, raiseTo + step); } });
        list.push({ text: 'All in', fn: () => T.act({ a: 'allin' }) });
      }
      T.bar(list);
      return;
    }
    const waitingOn = st.toAct >= 0 && st.seats[st.toAct] ? st.seats[st.toAct].name : '';
    T.info(st.phase === 'show' || st.phase === 'wait' ? st.msg : `${mine ? mine + '  ·  ' : ''}${s.folded ? 'You folded  ·  ' : ''}${waitingOn ? waitingOn + ' to play' : ''}`);
    T.bar([]);
  }
  let seatAsked = false;

  // ---------- clicking your cards (the draw) ----------
  function onDown(e) {
    if (e.button !== 0 || !st) return;
    const me = mySeat();
    if (me < 0 || st.phase !== 'draw' || st.toAct !== me) return;
    const k = T.cardUnder(e);
    const m = k && /^h(\d)_(\d)_/.exec(k);
    if (!m || +m[1] !== me) return;
    const n = +m[2];
    if (sel.has(n)) sel.delete(n); else sel.add(n);
  }
  function onMove(e) {
    if (!st) return;
    const me = mySeat(), k = st.phase === 'draw' && st.toAct === me ? T.cardUnder(e) : null;
    canvas.style.cursor = k && k.startsWith('h' + me + '_') ? 'pointer' : 'default';
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  let lastPhase = '';
  function update(dt, t) {
    T.update(dt, t, dt2 => {
      if (T.host) hostTick(dt2);
      if (st && st.phase + st.hand !== lastPhase) { lastPhase = st.phase + st.hand; if (st.phase !== 'draw') sel = new Set(); }
      layout(); controls();
    });
  }
  function stop() { canvas.removeEventListener('pointerdown', onDown); canvas.removeEventListener('pointermove', onMove); T.stop(); }
  if (T.host) save();
  return { scene, camera, update, resize: T.resize, stop };
}
// >>>>> END OF FILE: Haven/games/poker/poker.js <<<<<
