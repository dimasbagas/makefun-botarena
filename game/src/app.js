// BotArena UI: arena, replay, leaderboard, version comparison, developer page.
import { runDuel, roundRobin, compareVersions } from './engine.js';
import { BOTS, VERSION_X, VERSION_Y, botByName } from './bots.js';

const app = document.getElementById('app');
const tabsEl = document.getElementById('tabs');
const params = new URLSearchParams(location.search);
const SCREENS = ['Arena', 'Replay', 'Leaderboard', 'Compare', 'Developer'];
let screen = params.get('shot') === 'replay' ? 'Replay'
  : params.get('shot') === 'leaderboard' ? 'Leaderboard'
  : params.get('shot') === 'compare' ? 'Compare' : 'Arena';

const state = {
  a: 'Taktik', b: 'Sprint', seed: 42,
  duel: null, step: 0, playing: false, timer: null,
  replaySeed: 42, replayA: 'Marge', replayB: 'Zufall-fix', replayStep: 17,
};
state.duel = runDuel(botByName(state.a), botByName(state.b), state.seed);
if (params.get('shot') === 'arena') state.step = 14;

function flatLog(duel) {
  return duel.legs.flatMap((leg, li) => leg.map(e => ({ ...e, leg: li + 1,
    nameA: li === 0 ? duel.botA : duel.botB, nameB: li === 0 ? duel.botB : duel.botA })));
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function renderTabs() {
  tabsEl.innerHTML = SCREENS.map(s =>
    `<button data-s="${s}" class="${s === screen ? 'on' : ''}">${s}</button>`).join('');
  tabsEl.querySelectorAll('button').forEach(b => b.onclick = () => { screen = b.dataset.s; stopPlay(); render(); });
}
function stopPlay() { state.playing = false; clearInterval(state.timer); }

function duelTable(duel, upto) {
  const rows = flatLog(duel).slice(0, upto).map((e, i) => `<tr class="${i === upto - 1 ? 'cur' : ''}">
    <td>L${e.leg} #${e.i + 1}</td><td>${e.size} units · ceiling ${e.ceiling}</td>
    <td>${e.nameA}: ${e.bidA ?? 'pass'}</td><td>${e.nameB}: ${e.bidB ?? 'pass'}</td>
    <td class="win">${e.winner ? (e.winner === 'A' ? e.nameA : e.nameB) + ' +' + e.profit : '—'}</td>
    <td>cap ${e.capA}/${e.capB}</td><td>score ${e.scoreA}–${e.scoreB}</td>
    <td>${esc(e.why)}</td></tr>`).join('');
  return `<table><tr><th>Order</th><th>Size / ceiling</th><th>Bid A</th><th>Bid B</th>
    <th>Winner</th><th>Capacity left</th><th>Running score</th><th>Why</th></tr>${rows}</table>`;
}

function botOptions(sel) {
  return BOTS.map(b => `<option ${b.name === sel ? 'selected' : ''}>${b.name}</option>`).join('');
}

function renderArena() {
  const d = state.duel, total = flatLog(d).length;
  app.innerHTML = `<div class="card">
    <label>Bot A <select id="a">${botOptions(state.a)}</select></label>
    <label>Bot B <select id="b">${botOptions(state.b)}</select></label>
    <label>Seed <input id="seed" type="number" value="${state.seed}" style="width:90px"></label>
    <button class="btn" id="new">⚔️ New duel</button>
    <button class="btn" id="play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="back">◀ Step back</button>
    <button class="btn" id="fwd">Step forward ▶</button>
    <p class="big">Seed <b class="mono">${d.seed}</b> · log hash <b class="mono">${d.hash}</b> ·
    order ${Math.min(state.step, total)}/${total} (30 orders × 2 legs, seats swapped)</p>
    <p>${BOTS.map(b => `${b.icon} <b>${b.name}</b> — ${b.style}`).join('<br>')}</p></div>
    <div class="card">${duelTable(d, state.step) || '<p>Press Play or Step forward.</p>'}
    ${state.step >= total ? `<p class="big">🏆 ${d.winner === 'draw' ? 'Draw' : d.winner + ' wins'} — ${d.botA} ${d.totalA} vs ${d.botB} ${d.totalB}</p>` : ''}</div>`;
  const restart = () => {
    state.a = document.getElementById('a').value; state.b = document.getElementById('b').value;
    state.seed = Number(document.getElementById('seed').value) || 0;
    state.duel = runDuel(botByName(state.a), botByName(state.b), state.seed);
    state.step = 0; stopPlay(); render();
  };
  document.getElementById('new').onclick = restart;
  document.getElementById('a').onchange = restart;
  document.getElementById('b').onchange = restart;
  document.getElementById('fwd').onclick = () => { state.step = Math.min(total, state.step + 1); render(); };
  document.getElementById('back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById('play').onclick = () => {
    if (state.playing) { stopPlay(); return render(); }
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= total) { stopPlay(); return render(); }
      state.step++; render();
    }, 450);
    render();
  };
}

function renderReplay() {
  const duel = runDuel(botByName(state.replayA), botByName(state.replayB), state.replaySeed);
  const total = flatLog(duel).length;
  app.innerHTML = `<div class="card"><h2>⏪ Replay from seed</h2>
    <label>Bot A <select id="ra">${botOptions(state.replayA)}</select></label>
    <label>Bot B <select id="rb">${botOptions(state.replayB)}</select></label>
    <label>Seed <input id="rseed" type="number" value="${state.replaySeed}" style="width:90px"></label>
    <button class="btn" id="rback">◀</button>
    <input id="rstep" type="range" min="0" max="${total}" value="${state.replayStep}" style="width:280px">
    <button class="btn" id="rfwd">▶</button>
    <p class="big">Seed <b class="mono">${duel.seed}</b> · log hash <b class="mono">${duel.hash}</b> ·
    stepped to order ${state.replayStep}/${total}</p>
    <p>Same seed + same bots always reproduce this exact log — that is the hash above.</p></div>
    <div class="card">${duelTable(duel, state.replayStep)}</div>`;
  const upd = () => {
    state.replayA = document.getElementById('ra').value;
    state.replayB = document.getElementById('rb').value;
    state.replaySeed = Number(document.getElementById('rseed').value) || 0;
    render();
  };
  document.getElementById('ra').onchange = upd;
  document.getElementById('rb').onchange = upd;
  document.getElementById('rseed').onchange = upd;
  document.getElementById('rstep').oninput = e => { state.replayStep = Number(e.target.value); render(); };
  document.getElementById('rback').onclick = () => { state.replayStep = Math.max(0, state.replayStep - 1); render(); };
  document.getElementById('rfwd').onclick = () => { state.replayStep = Math.min(total, state.replayStep + 1); render(); };
}

function renderLeaderboard() {
  const table = roundRobin(BOTS);
  app.innerHTML = `<div class="card"><h2>🏆 Leaderboard — round-robin, every pair, both seat orders, seeds 11/42/77</h2>
    <table><tr><th>#</th><th>Bot</th><th>W</th><th>D</th><th>L</th><th>League points (3/1)</th><th>Average score</th></tr>
    ${table.map((r, i) => `<tr><td>${i + 1}</td><td>${BOTS.find(b => b.name === r.name).icon} <b>${r.name}</b></td>
      <td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td class="win">${r.pts}</td>
      <td>${(r.score / r.games).toFixed(1)}</td></tr>`).join('')}</table></div>`;
}

function renderCompare() {
  const opponents = BOTS.filter(b => b.name !== 'Taktik').slice(0, 3);
  const { rows, changed } = compareVersions(VERSION_X, VERSION_Y, opponents);
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  app.innerHTML = `<div class="card"><h2>🔬 Version comparison — ${VERSION_X.name} vs ${VERSION_Y.name}</h2>
    <p>Same three opponents (${opponents.map(o => o.name).join(', ')}), same seeds 5/42/99.
    Total score: <b>${VERSION_X.name} ${sum('x')}</b> vs <b>${VERSION_Y.name} ${sum('y')}</b>
    (${sum('y') - sum('x') >= 0 ? '+' : ''}${sum('y') - sum('x')} for v2).</p>
    <table><tr><th>Opponent</th><th>Seed</th><th>v1 score</th><th>v2 score</th><th>Opponent vs v1</th><th>Opponent vs v2</th></tr>
    ${rows.map(r => `<tr><td>${r.opponent}</td><td>${r.seed}</td><td>${r.x}</td><td class="win">${r.y}</td><td>${r.oppX}</td><td>${r.oppY}</td></tr>`).join('')}
    </table></div>
    <div class="card"><h3>Orders where the result changed (${changed.length})</h3>
    <table><tr><th>Opponent</th><th>Seed</th><th>Leg/order</th><th>Size/ceiling</th><th>v1 bid</th><th>v2 bid</th><th>Won</th></tr>
    ${changed.slice(0, 18).map(c => `<tr><td>${c.opponent}</td><td>${c.seed}</td><td>L${c.leg} #${c.order}</td>
      <td>${c.size} / ${c.ceiling}</td><td>${c.xBid ?? 'pass'}</td><td>${c.yBid ?? 'pass'}</td>
      <td>${c.xWon ? 'v1' : ''}${c.yWon ? 'v2' : ''}${!c.xWon && !c.yWon ? '—' : ''}</td></tr>`).join('')}
    </table></div>`;
}

function renderDeveloper() {
  const duel = runDuel(botByName(state.a), botByName(state.b), state.seed);
  app.innerHTML = `<div class="grid">
    <div class="card"><h2>🧑‍💻 Bot interface</h2>
    <p>A bot is a JavaScript object with a <code>bid(state)</code> function. It receives the visible
    state and returns an integer bid, or <code>null</code> to pass. A bid is valid only above cost
    (3 points per capacity unit), at or below the ceiling, with enough capacity left.</p>
    <pre class="mono">const MyBot = {
  name: 'MyBot',
  bid(state) {
    const cost = state.order.size * 3;
    if (state.capacity &lt; state.order.size) return null;
    return Math.min(state.order.ceiling, cost + 4);
  }
};</pre>
    <p><code>state</code>: <code>{ order:{size,ceiling}, ordersLeft, capacity,
    opponentCapacity, score, opponentScore, seed, index }</code>.
    Add your bot to <code>game/src/bots.js</code> and it joins the arena and leaderboard.
    Keep it deterministic: same state, same bid.</p></div>
    <div class="card"><h2>📦 Duel log export / import</h2>
    <p>Full log of ${duel.botA} vs ${duel.botB}, seed ${duel.seed}, hash <span class="mono">${duel.hash}</span>:</p>
    <textarea id="log">${esc(JSON.stringify(duel))}</textarea>
    <button class="btn" id="import">Import &amp; verify hash</button>
    <p id="verdict"></p></div></div>`;
  document.getElementById('import').onclick = () => {
    try {
      const d = JSON.parse(document.getElementById('log').value);
      const again = runDuel(botByName(d.botA), botByName(d.botB), d.seed);
      document.getElementById('verdict').textContent =
        again.hash === d.hash ? `✅ Verified: replaying seed ${d.seed} reproduces hash ${d.hash}.`
          : `⚠️ Hash mismatch: log says ${d.hash}, replay gives ${again.hash}.`;
    } catch (e) {
      document.getElementById('verdict').textContent = '⚠️ Not valid duel JSON: ' + e.message;
    }
  };
}

function render() {
  renderTabs();
  ({ Arena: renderArena, Replay: renderReplay, Leaderboard: renderLeaderboard,
     Compare: renderCompare, Developer: renderDeveloper })[screen]();
}
render();
window.__botarena = { runDuel, roundRobin, compareVersions, BOTS };
