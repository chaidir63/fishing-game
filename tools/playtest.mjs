// Sunlit Pier headless playtest: runs the real world simulation in Node (no browser, no
// canvas) through the same autopilot the screenshot scenes use. Checks that a full day can
// be fished end to end — casts land, bites come, fights can be won, the ledger fills, the
// day ends — and that the staged scenes are deterministic for a fixed seed.
//
//   node tools/playtest.mjs
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_CAUGHT, EVENT_DAYEND } from '../game/src/world.js';
import { drive, stageShot } from '../game/src/shots.js';

const failures = [];

function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

function summarize(world) {
  const state = world.state;
  return {
    cast: state.cast,
    time: Math.round(state.time),
    coins: state.coins,
    dayCoins: state.dayCoins,
    catches: state.catches.length,
    species: state.catches.map((entry) => entry.species).join(','),
    hooked: state.hooked === null ? null : state.hooked.species,
  };
}

// 1. A full day fishes through to dusk with real catches.
{
  const world = createWorld(createRandom(7));
  const result = drive(world, 300);
  const summary = summarize(world);
  check('full day ends at dusk', world.state.dayOver === true, `time=${summary.time}`);
  check('full day catches fish', summary.catches >= 3, `catches=${summary.catches} (${summary.species})`);
  check('full day earns coins', summary.dayCoins > 0, `dayCoins=${summary.dayCoins}`);
  check('full day drive saw a catch event', (result.events & EVENT_CAUGHT) !== 0);
  check('full day drive saw the day-end event', (result.events & EVENT_DAYEND) !== 0);
}

// 2. A second day keeps the coins and the gear, and fishes again.
{
  const world = createWorld(createRandom(11));
  drive(world, 300);
  const coinsAfterDay1 = world.state.coins;
  world.newDay();
  drive(world, 300);
  const summary = summarize(world);
  check('day 2 keeps day 1 coins', world.state.coins >= coinsAfterDay1, `coins=${world.state.coins} after ${coinsAfterDay1}`);
  check('day 2 catches fish too', summary.catches >= 1, `catches=${summary.catches}`);
}

// 3. The shop: a poor angler cannot buy, a rich one can, and gear changes the cast.
{
  const world = createWorld(createRandom(3));
  check('carbon rod costs more than an empty purse', world.tryBuy('rod', 2) === 'poor');
  world.state.coins = 200;
  check('buying the carbon rod works', world.tryBuy('rod', 2) === 'bought');
  check('equipping the owned rod works', world.tryBuy('rod', 2) === 'equipped');
  check('carbon rod reaches further', world.rod().castRange === 820);
  check('buying the shiny lure works', world.tryBuy('bait', 2) === 'bought');
}

// 4. Spots: switching works only between casts, and each spot has its own fish.
{
  const world = createWorld(createRandom(5));
  check('spot switches to Reed Beds', world.setSpot(1) === true);
  check('spot switches to Deep Rock', world.setSpot(2) === true);
  world.tryCast(700, 400);
  check('spot cannot switch mid-cast', world.setSpot(0) === false);
}

// 5. Every staged scene is deterministic: same seed, same frame.
for (const name of ['cast', 'fight', 'catch', 'ledger']) {
  const first = createWorld(createRandom(7));
  stageShot(name, first);
  const a = JSON.stringify(summarize(first));
  const second = createWorld(createRandom(7));
  stageShot(name, second);
  const b = JSON.stringify(summarize(second));
  check(`shot ${name} is deterministic`, a === b, a);
  console.log(`  ${name}: ${a}`);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} FAILURES: ${failures.join(', ')}`);
  process.exitCode = 1;
} else {
  console.log('\nAll playtest checks passed.');
}
