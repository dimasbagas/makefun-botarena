// Built-in deterministic bots. Interface: bid(state) -> integer bid or null (pass).
// state: { order:{size,ceiling}, ordersLeft, capacity, opponentCapacity,
//          score, opponentScore, seed, index }
import { mulberry32, COST_PER_UNIT } from './engine.js';

const cost = s => s.order.size * COST_PER_UNIT;
const clampBid = (s, bid) => {
  if (s.capacity < s.order.size) return null;
  const b = Math.round(bid);
  return b > cost(s) && b <= s.order.ceiling ? b : (cost(s) + 1 <= s.order.ceiling ? cost(s) + 1 : null);
};

export const BOTS = [
  {
    name: 'Sprint', icon: '🏃', style: 'Bids just above cost to win volume.',
    bid: s => clampBid(s, cost(s) + 1 + (s.order.size >= 4 ? 1 : 0)),
  },
  {
    name: 'Marge', icon: '💰', style: 'Bids for margin, near the ceiling.',
    bid: s => (s.order.ceiling - cost(s) >= 6 ? clampBid(s, s.order.ceiling - 2) : null),
  },
  {
    name: 'Taktik', icon: '♟️', style: 'Adapts to remaining capacity and orders left.',
    bid: s => {
      const pressure = s.capacity / Math.max(1, s.ordersLeft); // capacity per order left
      const margin = pressure > 1.2 ? 2 : pressure > 0.7 ? 4 : 7;
      if (s.capacity <= 6 && s.order.ceiling - cost(s) < 8) return null; // save capacity
      return clampBid(s, cost(s) + margin);
    },
  },
  {
    name: 'Zufall-fix', icon: '🎲', style: 'Seeded pseudo-random, fully deterministic.',
    bid: s => {
      const rnd = mulberry32(s.seed * 1000 + s.index * 17 + s.capacity);
      if (rnd() < 0.18) return null;
      return clampBid(s, cost(s) + 1 + Math.floor(rnd() * Math.max(1, s.order.ceiling - cost(s))));
    },
  },
  {
    name: 'Sniper', icon: '🎯', style: 'Waits for fat orders, strikes hard.',
    bid: s => (s.order.ceiling - cost(s) >= 10 ? clampBid(s, cost(s) + 3) : null),
  },
];

// Two versions of one bot for the comparison screen.
export const VERSION_X = {
  name: 'Taktik v1', icon: '♟️', style: 'Original adaptive margins.',
  bid: BOTS[2].bid,
};
export const VERSION_Y = {
  name: 'Taktik v2', icon: '♟️', style: 'Wider margins: profit per win beats win count.',
  bid: s => {
    const pressure = s.capacity / Math.max(1, s.ordersLeft);
    const margin = pressure > 1.2 ? 5 : pressure > 0.7 ? 7 : 9;
    if (s.capacity <= 4 && s.order.ceiling - cost(s) < 6) return null;
    return clampBid(s, cost(s) + margin);
  },
};
export const botByName = name => BOTS.find(b => b.name === name) || BOTS[0];
