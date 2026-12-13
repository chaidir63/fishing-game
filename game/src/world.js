// The game's rules and state, with no drawing and no browser in it: the day clock, the spots,
// the cast, the wait, the bite and the fight, the ledger and the shop. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react (and play sounds)
// without the world knowing about screens or sound. Nothing here allocates after createWorld
// returns, except the ledger rows and the splash lists, which stay tiny.
import { BAITS, DAY_SECONDS, FIELD, FIGHT, PANEL, PHASES, PIER, RODS, ROD_TIP, SPECIES, SPOTS, WAITING } from './config.js';
import { makeHooked, makeSwimmer, pickSpecies, stepFight } from './fish.js';

export const CAST_IDLE = 'idle';
export const CAST_FLYING = 'flying';
export const CAST_WAITING = 'waiting';
export const CAST_BITE = 'bite';
export const CAST_FIGHT = 'fight';

export const EVENT_NIBBLE = 1;
export const EVENT_BITE = 2;
export const EVENT_HOOKED = 4;
export const EVENT_CAUGHT = 8;
export const EVENT_SNAPPED = 16;
export const EVENT_ESCAPED = 32;
export const EVENT_DAYEND = 64;
export const EVENT_BOUGHT = 128;
export const EVENT_CAST = 256;

const SWIMMERS = 7;
const FLIGHT_SECONDS = 0.55;

function distance(x0, y0, x1, y1) {
  return Math.hypot(x1 - x0, y1 - y0);
}

export function createWorld(random) {
  const swimmers = [];
  for (let index = 0; index < SWIMMERS; index += 1) {
    swimmers.push({ species: 'bluegill', x: 0, y: 0, dir: 1, speed: 20, size: 30, wobble: 0, approach: false });
  }
  const splashes = [];
  const ripples = [];
  const state = {
    day: 1,
    time: 0,
    coins: 0,
    dayCoins: 0,
    catches: [],
    rodIndex: 0,
    baitIndex: 0,
    spotIndex: 0,
    ownedRods: [true, false, false],
    ownedBaits: [true, false, false],
    cast: CAST_IDLE,
    aim: { x: 560, y: 380 },
    bobber: { x: 0, y: 0 },
    flightT: 0,
    flightFrom: { x: ROD_TIP.x, y: ROD_TIP.y },
    flightTo: { x: 0, y: 0 },
    biteAt: 0,
    nextNibbleAt: 0,
    nibblesLeft: 0,
    biteWindow: 0,
    targetFish: null,
    hooked: null,
    slackTime: 0,
    banner: null,
    // The fish just landed, arcing above the water for a beat so the catch reads.
    lastCatch: null,
    message: 'Click the water to cast.',
    messageT: 0,
    dayOver: false,
    swimmers,
    splashes,
    ripples,
  };

  function spawnSwimmers() {
    const phase = phaseName();
    for (const fish of swimmers) {
      const fresh = makeSwimmer(state.spotIndex, phase, state.baitIndex, random);
      fish.species = fresh.species;
      fish.x = fresh.x;
      fish.y = fresh.y;
      fish.dir = fresh.dir;
      fish.speed = fresh.speed;
      fish.size = fresh.size;
      fish.wobble = fresh.wobble;
      fish.approach = false;
    }
    state.targetFish = null;
  }

  function reset() {
    state.day = 1;
    state.time = 0;
    state.coins = 0;
    state.dayCoins = 0;
    state.catches.length = 0;
    state.rodIndex = 0;
    state.baitIndex = 0;
    state.spotIndex = 0;
    state.ownedRods = [true, false, false];
    state.ownedBaits = [true, false, false];
    state.cast = CAST_IDLE;
    state.aim.x = 560;
    state.aim.y = 380;
    state.bobber.x = 0;
    state.bobber.y = 0;
    state.targetFish = null;
    state.hooked = null;
    state.slackTime = 0;
    state.banner = null;
    state.lastCatch = null;
    state.message = 'Click the water to cast.';
    state.messageT = 0;
    state.dayOver = false;
    splashes.length = 0;
    ripples.length = 0;
    spawnSwimmers();
  }

  function newDay() {
    state.day += 1;
    state.time = 0;
    state.dayCoins = 0;
    state.catches.length = 0;
    state.cast = CAST_IDLE;
    state.targetFish = null;
    state.hooked = null;
    state.slackTime = 0;
    state.banner = null;
    state.lastCatch = null;
    state.dayOver = false;
    state.message = `Day ${state.day} — the fish are waiting.`;
    state.messageT = 3;
    spawnSwimmers();
  }

  function phase() {
    for (const entry of PHASES) if (state.time >= entry.from && state.time < entry.to) return entry;
    return PHASES[PHASES.length - 1];
  }

  function phaseName() {
    return phase().name.toLowerCase();
  }

  function rod() {
    return RODS[state.rodIndex];
  }

  function setMessage(text, seconds) {
    state.message = text;
    state.messageT = seconds;
  }

  function addSplash(x, y, big) {
    splashes.push({ x, y, t: 0, max: big ? 0.9 : 0.5 });
    ripples.push({ x, y, t: 0 });
  }

  /** Cast at (x, y): clamped to the water and to this rod's reach. */
  function tryCast(x, y) {
    if (state.cast !== CAST_IDLE || state.dayOver) return 0;
    const clampedX = Math.min(PANEL.x - 30, Math.max(PIER.x1 + 20, x));
    const clampedY = Math.min(FIELD.height - 40, Math.max(FIELD.waterY + 40, y));
    let dx = clampedX - ROD_TIP.x;
    let dy = clampedY - ROD_TIP.y;
    const reach = distance(ROD_TIP.x, ROD_TIP.y, clampedX, clampedY);
    if (reach > rod().castRange) {
      const scale = rod().castRange / reach;
      dx *= scale;
      dy *= scale;
    }
    state.aim.x = ROD_TIP.x + dx;
    state.aim.y = ROD_TIP.y + dy;
    state.flightFrom.x = ROD_TIP.x;
    state.flightFrom.y = ROD_TIP.y;
    state.flightTo.x = state.aim.x;
    state.flightTo.y = state.aim.y;
    state.flightT = 0;
    state.cast = CAST_FLYING;
    return EVENT_CAST;
  }

  /** Hook the bite, or reel a waiting line back in. Returns what happened. */
  function tryHook() {
    if (state.cast === CAST_BITE) {
      const key = pickSpecies(state.spotIndex, phaseName(), state.baitIndex, random);
      const hooked = makeHooked(key, state.bobber.x, state.bobber.y, random);
      hooked.line = distance(ROD_TIP.x, ROD_TIP.y, state.bobber.x, state.bobber.y);
      state.hooked = hooked;
      state.cast = CAST_FIGHT;
      state.slackTime = 0;
      if (state.targetFish !== null) {
        const index = swimmers.indexOf(state.targetFish);
        if (index >= 0) swimmers.splice(index, 1);
        state.targetFish = null;
      }
      addSplash(state.bobber.x, state.bobber.y, true);
      return EVENT_HOOKED;
    }
    if (state.cast === CAST_WAITING) {
      state.cast = CAST_IDLE;
      setMessage('Reeled in. Cast again where the fish are.', 2.5);
      return 0;
    }
    return 0;
  }

  function setSpot(index) {
    if (index === state.spotIndex || state.cast !== CAST_IDLE) return false;
    state.spotIndex = index;
    spawnSwimmers();
    setMessage(`${SPOTS[index].name} — ${SPOTS[index].species.map((key) => SPECIES[key].name).join(', ')} live here.`, 3);
    return true;
  }

  /** Buy or equip a rod or a bait: 'bought', 'equipped' or 'poor'. */
  function tryBuy(kind, index) {
    const table = kind === 'rod' ? RODS : BAITS;
    const owned = kind === 'rod' ? state.ownedRods : state.ownedBaits;
    if (index < 0 || index >= table.length) return 'poor';
    if (owned[index]) {
      if (kind === 'rod') state.rodIndex = index;
      else state.baitIndex = index;
      return 'equipped';
    }
    if (state.coins < table[index].price) return 'poor';
    state.coins -= table[index].price;
    owned[index] = true;
    if (kind === 'rod') state.rodIndex = index;
    else state.baitIndex = index;
    return 'bought';
  }

  function stepSwimmers(dt) {
    for (const fish of swimmers) {
      if (fish === state.targetFish) {
        const dx = state.bobber.x - fish.x;
        const dy = state.bobber.y - fish.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 8) {
          const speed = fish.speed * 2.4;
          fish.x += (dx / dist) * speed * dt;
          fish.y += (dy / dist) * speed * dt;
          fish.dir = dx >= 0 ? 1 : -1;
        }
        continue;
      }
      fish.x += fish.dir * fish.speed * dt;
      fish.y += Math.sin(state.time * 0.7 + fish.wobble) * 6 * dt;
      if (fish.x < 390) { fish.x = 390; fish.dir = 1; }
      if (fish.x > PANEL.x - 40) { fish.x = PANEL.x - 40; fish.dir = -1; }
      if (fish.y < FIELD.waterY + 30) fish.y = FIELD.waterY + 30;
      if (fish.y > FIELD.height - 50) fish.y = FIELD.height - 50;
    }
  }

  /** One fixed step. `reel` is whether the player is holding the reel. */
  function step(dt, reel) {
    let events = 0;
    if (!state.dayOver) {
      state.time += dt;
      if (state.time >= DAY_SECONDS) {
        state.time = DAY_SECONDS;
        state.dayOver = true;
        state.cast = CAST_IDLE;
        state.hooked = null;
        events |= EVENT_DAYEND;
      }
    }
    if (state.messageT > 0) state.messageT = Math.max(0, state.messageT - dt);
    if (state.banner !== null) {
      state.banner.t -= dt;
      if (state.banner.t <= 0) state.banner = null;
    }
    if (state.lastCatch !== null) {
      state.lastCatch.t -= dt;
      if (state.lastCatch.t <= 0) state.lastCatch = null;
    }
    for (let index = splashes.length - 1; index >= 0; index -= 1) {
      splashes[index].t += dt;
      if (splashes[index].t > splashes[index].max) splashes.splice(index, 1);
    }
    for (let index = ripples.length - 1; index >= 0; index -= 1) {
      ripples[index].t += dt;
      if (ripples[index].t > 1.6) ripples.splice(index, 1);
    }

    stepSwimmers(dt);

    if (state.cast === CAST_FLYING) {
      state.flightT += dt / FLIGHT_SECONDS;
      const t = Math.min(1, state.flightT);
      // The bobber arcs out and drops: a high arc, then a plop.
      state.bobber.x = state.flightFrom.x + (state.flightTo.x - state.flightFrom.x) * t;
      state.bobber.y = state.flightFrom.y + (state.flightTo.y - state.flightFrom.y) * t - Math.sin(t * Math.PI) * 90;
      if (t >= 1) {
        state.cast = CAST_WAITING;
        addSplash(state.bobber.x, state.bobber.y, false);
        const bait = BAITS[state.baitIndex];
        const wait = (WAITING.firstBiteMin + random() * (WAITING.firstBiteMax - WAITING.firstBiteMin)) / bait.bite;
        state.biteAt = wait;
        state.nibblesLeft = FIGHT.nibbleMin + Math.floor(random() * (FIGHT.nibbleMax - FIGHT.nibbleMin + 1));
        state.nextNibbleAt = wait * 0.45;
        // The nearest fish comes to look at the bait.
        let nearest = null;
        let nearestDist = Infinity;
        for (const fish of swimmers) {
          const dist = distance(fish.x, fish.y, state.bobber.x, state.bobber.y);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearest = fish;
          }
        }
        if (nearest !== null) nearest.approach = true;
        state.targetFish = nearest;
      }
    } else if (state.cast === CAST_WAITING) {
      state.biteAt -= dt;
      if (state.nibblesLeft > 0) {
        state.nextNibbleAt -= dt;
        if (state.nextNibbleAt <= 0) {
          state.nibblesLeft -= 1;
          state.nextNibbleAt = WAITING.nibbleGapMin + random() * (WAITING.nibbleGapMax - WAITING.nibbleGapMin);
          addSplash(state.bobber.x, state.bobber.y, false);
          events |= EVENT_NIBBLE;
        }
      }
      if (state.biteAt <= 0) {
        state.cast = CAST_BITE;
        state.biteWindow = FIGHT.biteWindow;
        addSplash(state.bobber.x, state.bobber.y, true);
        events |= EVENT_BITE;
      }
    } else if (state.cast === CAST_BITE) {
      state.biteWindow -= dt;
      if (state.biteWindow <= 0) {
        state.cast = CAST_IDLE;
        state.targetFish = null;
        setMessage('Too slow — the fish took your bait!', 3);
      }
    } else if (state.cast === CAST_FIGHT && state.hooked !== null) {
      const fish = state.hooked;
      const result = stepFight(fish, dt, reel, rod(), random);
      if (fish.surge && fish.y < FIELD.waterY + 90 && random() < dt * 6) {
        addSplash(fish.x, fish.y - 10, false);
      }
      if (fish.tension < FIGHT.slackBelow) state.slackTime += dt;
      else state.slackTime = 0;
      if (state.slackTime > FIGHT.slackSeconds) {
        state.hooked = null;
        state.cast = CAST_IDLE;
        setMessage('Slack line — the fish shook the hook!', 3);
        events |= EVENT_ESCAPED;
      } else if (result === 'snap') {
        state.hooked = null;
        state.cast = CAST_IDLE;
        setMessage('SNAP! The line broke — too much tension.', 3);
        events |= EVENT_SNAPPED;
      } else if (result === 'caught') {
        const spec = SPECIES[fish.species];
        const entry = { species: fish.species, kg: fish.kg, coins: fish.coins, phase: phase().name };
        state.catches.push(entry);
        state.coins += fish.coins;
        state.dayCoins += fish.coins;
        state.banner = {
          title: `Caught a ${spec.name}!`,
          sub: `${fish.kg.toFixed(1)} kg  ·  +${fish.coins} coins`,
          t: 2.6,
        };
        state.lastCatch = { species: fish.species, kg: fish.kg, x: fish.x, y: fish.y, t: 0.9 };
        addSplash(fish.x, fish.y, true);
        state.hooked = null;
        state.cast = CAST_IDLE;
        // A fresh fish moves in to take its place.
        const fresh = makeSwimmer(state.spotIndex, phaseName(), state.baitIndex, random);
        swimmers.push(fresh);
        events |= EVENT_CAUGHT;
      }
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    newDay,
    step,
    tryCast,
    tryHook,
    tryBuy,
    setSpot,
    phase,
    phaseName,
    rod,
  };
}
