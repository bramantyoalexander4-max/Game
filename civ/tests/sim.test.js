// Headless smoke test: every civ (yours included) is played by the AI for many turns.
// Run with: node civ/tests/sim.test.js [seed] [turns] [size]
const assert = require('assert');
require('../js/data.js');
require('../js/engine.js');
const C = globalThis.Civ;
const seed = +(process.argv[2] || 4242);
const turns = +(process.argv[3] || 250);
C.newGame({ seed, size: process.argv[4] || 'medium', ais: 4, difficulty: 'normal' });
const S = () => C.state;
const t0 = Date.now();
for (let t = 0; t < turns && !S().gameOver; t++) {
  const p = C.player();
  if (p.alive) C._aiTurn(p);
  C.endTurn();
  // invariants
  const s = S();
  s.units.forEach((u) => {
    assert(u.idx >= 0 && u.idx < s.tiles.length, 'unit on map');
    assert(u.hp > 0 && u.hp <= 100, 'unit hp ' + u.hp);
    assert(C.civ(u.owner).alive, 'unit of dead civ');
    const t = C.terr(u.idx);
    assert(!t.impassable, 'unit on mountain');
    if (C.isNaval(u)) { const ct = C.cityAt(u.idx); assert(C.isWater(u.idx) || (ct && ct.owner === u.owner), 'ship on land'); }
    else if (!C.isCivilian(u) && C.isWater(u.idx)) assert(C.hasTech(C.civ(u.owner), 'sailing'), 'embarked without sailing');
  });
  const seen = new Set();
  s.cities.forEach((c) => {
    assert(!seen.has(c.idx), 'two cities on one tile'); seen.add(c.idx);
    assert(c.pop >= 1, 'pop');
    assert(s.tiles[c.idx].cityHere === c.id);
    assert(s.tiles[c.idx].owner === c.owner, 'city tile owner');
  });
  // one military + one civilian per tile per owner
  const byTile = {};
  s.units.forEach((u) => { const k = u.idx + ':' + C.layer(u) + ':' + u.owner; byTile[k] = (byTile[k] || 0) + 1; });
  Object.keys(byTile).forEach((k) => assert(byTile[k] <= 1, 'stacked units on ' + k));
}
const s = S();
const ms = Date.now() - t0;
console.log(`turn ${s.turn} in ${ms}ms (${(ms / s.turn).toFixed(1)} ms/turn) gameOver=${s.gameOver ? s.gameOver.type + ' win=' + s.gameOver.win : 'no'}`);
s.civs.filter((c) => !c.isBarb).forEach((c) => {
  const cities = C.citiesOf(c.id);
  console.log(`${c.name.padEnd(20)} alive=${c.alive} cities=${cities.length} pop=${cities.reduce((a, x) => a + x.pop, 0)} techs=${Object.keys(c.techs).length} units=${C.unitsOf(c.id).length} gold=${Math.round(c.gold)} score=${C.score(c.id)} wars=${Object.keys(c.war).join(',')}`);
});
const ships = {}; s.units.filter(C.isNaval).forEach((u) => { ships[u.type] = (ships[u.type] || 0) + 1; });
console.log('ships', JSON.stringify(ships));
console.log('barbarians', C.unitsOf(s.barb).length, 'camps', s.tiles.filter((t) => t.camp).length, 'wonders', Object.keys(s.wonders).length);
// save / load round trip
const json = C.serialize();
C.load(json);
assert.strictEqual(C.serialize(), json, 'save round trip');
console.log('save size', (json.length / 1024).toFixed(0), 'KB');
console.log('OK');
// ships stay on water or in their owner's cities
C.state.units.filter(C.isNaval).forEach((u) => {
  const city = C.cityAt(u.idx);
  assert(C.isWater(u.idx) || (city && city.owner === u.owner), 'ship on land');
});
