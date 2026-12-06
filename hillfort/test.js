// Headless check: run the AI world for a few game weeks and look for broken state.
// Run with: node hillfort/test.js
const HF = require('./engine.js');
const assert = require('assert');

function bad(n) { return typeof n !== 'number' || !isFinite(n) || n < -1e-6; }

for (const diff of ['easy', 'normal', 'hard']) {
  const s = HF.newGame({ diff, tribes: 6 });
  s.over = null;
  assert.strictEqual(s.villages.filter(v => v.owner === 'p').length, 1);
  // the player builds a little so the home village is not a free conquest
  const home = s.villages[0];
  home.units.pike = 400; home.units.shield = 300; home.b.wall = 8;
  const days = 20;
  for (let h = 0; h < days * 24; h++) {
    HF.tick(s, 3600);
    if (s.over === 'lost') break;
    for (const v of s.villages) {
      for (const r of HF.RES) assert(!bad(v.res[r]), `resource ${r} broken in ${v.name}: ${v.res[r]}`);
      for (const k of HF.UNIT_KEYS) assert(!bad(v.units[k]) && Number.isInteger(v.units[k]), `unit ${k} broken in ${v.name}: ${v.units[k]}`);
      for (const k of HF.BUILD_KEYS) assert(v.b[k] >= 0 && v.b[k] <= HF.BUILD[k].max, `building ${k} out of range`);
    }
  }
  const rank = HF.ranking(s);
  const news = s.reports.filter(r => r.kind === 'news').length;
  const moves = s.moves.length;
  console.log(`${diff}: day ${Math.floor(s.time / 86400)}, over=${s.over}, conquests=${news}, moves=${moves}, player reports=${s.reports.length - news}`);
  console.log('  ' + rank.map(r => `${r.name}: ${r.villages}v/${r.points}p`).join(' | '));
  const maxHall = Math.max(...s.villages.filter(v => v.owner && v.owner !== 'p').map(v => v.b.hall));
  assert(maxHall >= 8, 'AI should grow its Great Hall, got ' + maxHall);
}

// battle sanity
const atk = HF.emptyUnits(); atk.axe = 100;
const def = HF.emptyUnits(); def.pike = 10;
assert(HF.fight(atk, def, 0, 0).win, '100 raiders beat 10 pikemen');
const def2 = HF.emptyUnits(); def2.shield = 300;
assert(!HF.fight(atk, def2, 5, 0).win, '100 raiders lose to 300 shieldbearers behind a wall');

// player actions
const s = HF.newGame({});
const v = s.villages[0];
assert(HF.build(s, 0, 'wood').ok);
assert(!HF.build(s, 0, 'barracks').ok, 'barracks needs hall 3');
HF.tick(s, 3600 * 3);
assert(v.b.wood >= 2, 'woodcutters upgraded');
v.b.barracks = 1; v.res = { wood: 5000, clay: 5000, iron: 5000 }; v.b.store = 10;
assert(HF.recruit(s, 0, 'pike', 10).ok);
HF.tick(s, 3600);
assert.strictEqual(v.units.pike, 10);
const barb = s.villages.find(x => !x.owner);
const r = HF.send(s, 0, barb.id, { pike: 10 }, 'attack');
assert(r.ok);
HF.tick(s, 3600 * 24);
assert(s.reports.some(x => x.data && x.data.to === barb.id), 'attack report exists');
console.log('all checks passed');
