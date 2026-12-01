// Checks for Chop Shop Nights' rules and map generator.
// Run with: node tests/chopshop.test.js
const assert = require('assert');
require('../chopshop/logic.js');
const CS = globalThis.CS;

for (const seed of [1, 42, 12345, 987654321]) {
  const map = CS.genMap(seed);
  assert.strictEqual(map.tiles.length, CS.SIZE * CS.SIZE);
  // Same seed, same city.
  assert.deepStrictEqual(Array.from(CS.genMap(seed).tiles), Array.from(map.tiles));

  // Every drivable tile is reachable from home (flood fill over non-building tiles).
  const seen = new Uint8Array(map.tiles.length);
  const start = [Math.floor((map.hideout.x0 + map.hideout.x1) / 2 / CS.TILE), Math.floor((map.hideout.y0 + map.hideout.y1) / 2 / CS.TILE)];
  const stack = [start];
  seen[start[1] * CS.SIZE + start[0]] = 1;
  while (stack.length) {
    const [x, y] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (CS.tileAt(map, nx, ny) === CS.T.BUILD) continue;
      const k = ny * CS.SIZE + nx;
      if (!seen[k]) { seen[k] = 1; stack.push([nx, ny]); }
    }
  }
  for (let k = 0; k < map.tiles.length; k++) if (map.tiles[k] !== CS.T.BUILD) assert(seen[k], 'tile ' + k + ' unreachable');
  const chopC = [Math.floor((map.chop.x0 + map.chop.x1) / 2 / CS.TILE), Math.floor((map.chop.y0 + map.chop.y1) / 2 / CS.TILE)];
  assert.strictEqual(CS.tileAt(map, chopC[0], chopC[1]), CS.T.LOT, 'chop shop is a lot');
  assert.notDeepStrictEqual(map.chop, map.hideout);

  // Parking spots and intersections sit on road.
  for (const s of map.spots) assert.strictEqual(CS.tileAtPx(map, s.x, s.y), CS.T.ROAD, 'spot on road');
  for (let i = 0; i < CS.NODES; i++) for (let j = 0; j < CS.NODES; j++) {
    const n = CS.nodePos(i, j);
    assert.strictEqual(CS.tileAtPx(map, n.x, n.y), CS.T.ROAD);
    assert.deepStrictEqual(CS.nearestNode(n.x + 20, n.y - 20), { i, j });
  }

  // Parked cars: no overlaps, at least one luxury car each night.
  for (let night = 1; night <= CS.NIGHTS; night++) {
    const cars = CS.spawnParked(map, seed, night);
    assert(cars.length > 40, 'enough cars parked');
    assert(cars.some((c) => c.model.lock >= 4), 'a luxury car is out');
    for (let a = 0; a < cars.length; a++) for (let b = a + 1; b < cars.length; b++) {
      assert(Math.hypot(cars[a].x - cars[b].x, cars[a].y - cars[b].y) > 55, 'parked cars overlap');
    }
  }
}

// Walking from one node to another by stepToward always arrives.
for (let k = 0; k < 200; k++) {
  let a = { i: k % CS.NODES, j: (k * 3) % CS.NODES };
  const b = { i: (k * 5) % CS.NODES, j: (k * 7) % CS.NODES };
  let steps = 0;
  while ((a.i !== b.i || a.j !== b.j) && steps < 50) { a = CS.stepToward(a, b); steps++; }
  assert.deepStrictEqual(a, b);
}

// Economy.
const s = CS.newSave(7);
assert.strictEqual(s.debt, CS.START_DEBT);
assert(!CS.buyTool(s, 'picks').ok, 'cannot buy without cash');
s.cash = 1000;
assert(CS.buyTool(s, 'picks').ok);
assert.strictEqual(s.tools.picks, 1);
assert.strictEqual(s.cash, 300);
assert(CS.buyTip(s).ok);
assert.strictEqual(s.cash, 0);
assert(!CS.buyTip(s).ok, 'only one tip a night');

s.cash = 2000;
assert(CS.pay(s, 5000).ok);
assert.strictEqual(s.cash, 0);
assert.strictEqual(s.debt, CS.START_DEBT - 2000);
const debtBefore = s.debt;
const r = CS.endNight(s, { earned: 3000, sold: 2, stolen: 2, busted: true });
assert.strictEqual(r.bailToDebt, CS.BAIL, 'bail goes on the debt when broke');
assert.strictEqual(s.debt, debtBefore + CS.BAIL + r.interest);
assert.strictEqual(r.interest, Math.round((debtBefore + CS.BAIL) * CS.INTEREST));
assert.strictEqual(s.night, 2);
assert.strictEqual(s.tip, false);
assert.strictEqual(s.stats.busts, 1);

s.cash = s.debt + 10;
CS.pay(s, s.cash);
assert.strictEqual(s.over, 'win');
assert.strictEqual(s.debt, 0);
assert.strictEqual(s.cash, 10);

const late = CS.newSave(9);
late.night = late.nights + 1;
assert(CS.isFinalDay(late));
late.cash = 100;
assert.strictEqual(CS.settle(late), 'lose');

// Lockpicking and prices.
for (let lock = 1; lock <= 5; lock++) for (let tier = 0; tier <= 2; tier++) {
  const p = CS.pickParams(lock, tier);
  assert(p.width > 0.05 && p.width < 0.5);
  assert.strictEqual(p.pins, lock);
}
assert(CS.pickParams(5, 2).width > CS.pickParams(5, 0).width);
const halcyon = CS.MODELS.find((m) => m.id === 'halcyon');
assert(!CS.canHotwire(halcyon, 1) && CS.canHotwire(halcyon, 2));
assert(CS.openAlarmChance(halcyon, 2) < CS.openAlarmChance(halcyon, 0));
const car = { value: 10000, condition: 0.9, damage: 0.1, reported: false };
assert.strictEqual(CS.sellPrice(car), 8100);
assert.strictEqual(CS.sellPrice(Object.assign({}, car, { reported: true })), 6890);
assert.strictEqual(CS.clockText(0), '21:00');
assert.strictEqual(CS.clockText(CS.NIGHT_MINUTES), '05:00');

console.log('chopshop tests passed');
