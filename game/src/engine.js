// BotArena engine: deterministic sealed-bid delivery duels.
// 30 orders, capacity 24 each, cost 3/unit, lowest valid bid wins,
// every sequence played twice with seats swapped.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersForSeed(seed) {
  const rnd = mulberry32(seed);
  return Array.from({ length: 30 }, (_, i) => {
    const size = 1 + Math.floor(rnd() * 5);            // 1..5 capacity units
    const ceiling = Math.max(size * 3 + 1, 8 + Math.floor(rnd() * 21)); // pays at most 8..28
    return { i, size, ceiling: Math.min(28, ceiling) };
  });
}

export const COST_PER_UNIT = 3;
export const START_CAPACITY = 24;

function playLeg(orders, botA, botB, seatPriority, seed) {
  const cap = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const log = [];
  orders.forEach((order, idx) => {
    const view = side => ({
      order, ordersLeft: orders.length - idx, capacity: cap[side],
      opponentCapacity: cap[side === 'A' ? 'B' : 'A'],
      score: score[side], opponentScore: score[side === 'A' ? 'B' : 'A'],
      seed, index: idx,
    });
    const rawA = botA.bid(view('A')), rawB = botB.bid(view('B'));
    const valid = (bid, side) => Number.isInteger(bid) && bid > order.size * COST_PER_UNIT
      && bid <= order.ceiling && cap[side] >= order.size;
    const bidA = valid(rawA, 'A') ? rawA : null;
    const bidB = valid(rawB, 'B') ? rawB : null;
    let winner = null, why = '';
    if (bidA !== null && bidB !== null) {
      if (bidA < bidB) { winner = 'A'; why = `${botA.name} bid lower (${bidA} < ${bidB})`; }
      else if (bidB < bidA) { winner = 'B'; why = `${botB.name} bid lower (${bidB} < ${bidA})`; }
      else { winner = seatPriority; why = `equal bids ${bidA} — seat priority to ${winner === 'A' ? botA.name : botB.name}`; }
    } else if (bidA !== null) { winner = 'A'; why = `${botB.name} passed or bid invalid`; }
    else if (bidB !== null) { winner = 'B'; why = `${botA.name} passed or bid invalid`; }
    else why = 'both passed / no valid bid';
    let profit = 0;
    if (winner) {
      const bid = winner === 'A' ? bidA : bidB;
      profit = bid - order.size * COST_PER_UNIT;
      cap[winner] -= order.size; score[winner] += profit;
    }
    log.push({ ...order, bidA, bidB, winner, profit, why,
      capA: cap.A, capB: cap.B, scoreA: score.A, scoreB: score.B });
  });
  return { log, score, cap };
}

export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const leg1 = playLeg(orders, botA, botB, 'A', seed);
  const leg2 = playLeg(orders, botB, botA, 'A', seed); // seats swapped, names follow bots
  const totalA = leg1.score.A + leg2.score.B;
  const totalB = leg1.score.B + leg2.score.A;
  const duel = {
    seed, botA: botA.name, botB: botB.name, orders,
    legs: [leg1.log, leg2.log], totalA, totalB,
    winner: totalA > totalB ? botA.name : totalB > totalA ? botB.name : 'draw',
  };
  duel.hash = hashLog(duel);
  return duel;
}

export function hashLog(duel) {
  const text = JSON.stringify([duel.seed, duel.botA, duel.botB, duel.legs, duel.totalA, duel.totalB]);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
}

export function roundRobin(bots, seeds = [11, 42, 77]) {
  const table = bots.map(b => ({ name: b.name, w: 0, d: 0, l: 0, pts: 0, score: 0, games: 0 }));
  const byName = Object.fromEntries(table.map(r => [r.name, r]));
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++)
    for (const seed of seeds) {
      const d = runDuel(bots[i], bots[j], seed);
      const A = byName[d.botA], B = byName[d.botB];
      A.games++; B.games++; A.score += d.totalA; B.score += d.totalB;
      if (d.winner === 'draw') { A.d++; B.d++; A.pts++; B.pts++; }
      else if (d.winner === d.botA) { A.w++; B.l++; A.pts += 3; }
      else { B.w++; A.l++; B.pts += 3; }
    }
  return table.sort((a, b) => b.pts - a.pts || b.score - a.score);
}

export function compareVersions(botX, botY, opponents, seeds = [5, 42, 99]) {
  const rows = [], changed = [];
  for (const opp of opponents) for (const seed of seeds) {
    const dx = runDuel(botX, opp, seed), dy = runDuel(botY, opp, seed);
    rows.push({ opponent: opp.name, seed, x: dx.totalA, y: dy.totalA, oppX: dx.totalB, oppY: dy.totalB });
    dx.legs.forEach((leg, li) => leg.forEach((entry, oi) => {
      const other = dy.legs[li][oi];
      if (entry.winner !== other.winner || entry.bidA !== other.bidA)
        changed.push({ opponent: opp.name, seed, leg: li + 1, order: oi + 1,
          size: entry.size, ceiling: entry.ceiling,
          xBid: entry.bidA, yBid: other.bidA,
          xWon: entry.winner === 'A', yWon: other.winner === 'A' });
    }));
  }
  return { rows, changed };
}
