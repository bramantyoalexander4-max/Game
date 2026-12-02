// Headless smoke test for Nightshift Syndicate: a simple bot plays many nights and checks invariants.
// Run with: node syndicate/tests/play.test.js [seed] [nights]
const assert = require('assert');
const E = require('../engine.js');

const seed = +(process.argv[2] || 777);
const nights = +(process.argv[3] || 120);
const store = { data: {}, getItem(k) { return this.data[k] || null; }, setItem(k, v) { this.data[k] = v; }, removeItem(k) { delete this.data[k]; } };

E.newGame('Tester', 'locksmith', seed);
const S = () => E.state;
let ops = 0;

function check() {
  const s = S();
  assert(Number.isFinite(s.cash), 'cash is a number');
  assert(Number.isFinite(s.rep) && s.rep >= 0, 'rep is valid');
  s.crew.forEach((c) => {
    assert(['ok', 'hurt', 'jail'].includes(c.status), 'crew status valid');
    E.SKILLS.forEach((k) => assert(c.skills[k] >= 1 && c.skills[k] <= 10, 'skill in range'));
  });
  Object.values(s.cities).forEach((c) => {
    assert(c.heat >= 0 && c.heat <= 100, 'heat in range');
    assert(c.garage.length <= c.slots, 'garage within capacity');
    c.garage.forEach((car) => assert(car.cond >= 10 && car.cond <= 100, 'car condition valid'));
  });
}

function runOp() {
  let guard = 0;
  while (S().op && S().op.status === 'active') {
    const opts = E.options().filter((o) => !o.disabled);
    assert(opts.length, 'an option is always available');
    let o = opts.slice().sort((a, b) => b.chance - a.chance)[0];
    const grab = opts.find((x) => x.k === 'grab');
    if (grab && S().op.alert < 60) o = grab;
    else if (opts.find((x) => x.k === 'leave')) o = opts.find((x) => x.k === 'leave');
    assert(E.choose(o.k).ok, 'choice accepted');
    assert(++guard < 200, 'operation terminates');
  }
  E.closeOp();
  ops++;
}

for (let n = 0; n < nights && !S().over; n++) {
  const s = S();
  // sell everything that is cool, chop tracked cars
  E.city().garage.slice().forEach((car) => {
    const k = s.contracts.find((x) => E.contractFits(x, car));
    if (k) assert(E.deliver(k.id, car.id).ok);
    else if (car.tracked) E.sellCar(car.id, 'chop');
    else if (car.hot === 0 || E.city().garage.length >= E.city().slots) E.sellCar(car.id, 'fence');
  });
  if (s.debt.amount > 0 && s.cash > s.debt.amount + 500) E.repay(s.debt.amount);
  ['picks', 'wirekit', 'scanner', 'radio', 'looper', 'drill'].forEach((t) => { if (s.cash > E.TOOLS[t].price * 3) E.buyTool(t); });
  if (s.crew.length < 4 && s.recruits.length && s.cash > s.recruits[0].fee * 2) E.hire(s.recruits[0].id);
  s.crew.filter((c) => c.status === 'jail' && s.cash > E.bailCost(c) * 2).forEach((c) => E.bail(c.id));
  // jobs: a heist if possible, then cars
  const free = () => s.crew.filter(E.available);
  for (const d of E.city().districts) {
    const h = E.HEISTS[d.heist.type];
    if (!d.heist.done && s.rep >= h.rep && free().length >= h.crew && !h.steps.includes('h_ambush')) {
      assert(E.startOp(d.heist.id, free().slice(0, Math.max(h.crew, 2)).map((c) => c.id)).ok, 'heist starts');
      runOp();
    }
    for (const t of d.cars) {
      if (!free().length || t.done || E.city().garage.length >= E.city().slots) break;
      const r = E.startOp(t.id, free().slice(0, 2).map((c) => c.id));
      assert(r.ok, r.msg);
      runOp();
    }
  }
  if (free().length) {
    const car = E.city().garage[0];
    if (car && s.cash > 600) E.race('club', car.id, free()[0].id);
  }
  check();
  const next = E.CITIES.find((c) => E.canTravel(c.id) && E.cityIdx(c.id) > E.cityIdx(s.city));
  if (next && s.cash > E.travelCost() * 4 && n % 15 === 14) assert(E.travel(next.id).ok);
  else E.endNight();
  check();
}

E.save(store);
const snapshot = JSON.stringify(E.state);
assert(E.load(store), 'save loads');
assert.strictEqual(JSON.stringify(E.state), snapshot, 'save round-trips');

const s = S();
console.log(`night ${s.night}, ${E.cityDef(s.city).name}, cash ${E.money(s.cash)}, rep ${Math.floor(s.rep)}, strikes ${s.strikes}, crew ${s.crew.length}, ops ${ops}`);
console.log(`stats: ${JSON.stringify(s.stats)}${s.won ? ' WON' : ''}${s.over ? ' GAME OVER' : ''}`);
console.log('ok');
