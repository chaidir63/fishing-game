// The screenshot scenes behind ?shot=cast|fight|catch|ledger. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot (cast where the fish are, hook the
// bite, reel in the safe zone and ease off when the line bites back), so every frame is what
// real play looks like and the same seed always gives the same frame.
import { FIELD, PANEL, STEP } from './config.js';
import { autopilotReel } from './fish.js';
import { CAST_BITE, CAST_FIGHT, CAST_IDLE, CAST_WAITING, EVENT_CAUGHT, EVENT_DAYEND } from './world.js';
import { SCREEN_PLAY } from './render.js';

/** Aim the cast at the nearest fish, clamped to this rod's reach. */
function pickAim(state) {
  let best = null;
  let bestDist = Infinity;
  for (const fish of state.swimmers) {
    const dist = Math.hypot(fish.x - 560, fish.y - 380);
    if (dist < bestDist) {
      bestDist = dist;
      best = fish;
    }
  }
  if (best === null) return { x: 560, y: 380 };
  return { x: Math.min(PANEL.x - 40, best.x), y: Math.min(FIELD.height - 60, Math.max(FIELD.waterY + 60, best.y)) };
}

/**
 * Drive the world forward for up to `seconds`, one fixed step at a time. `stop` is called
 * after every step with the world and the seconds driven; returning true ends the drive.
 * Returns the events seen and how long was driven.
 */
export function drive(world, seconds, stop) {
  const state = world.state;
  let driven = 0;
  let events = 0;
  const limit = Math.ceil(seconds / STEP);
  for (let index = 0; index < limit; index += 1) {
    let reel = false;
    if (state.cast === CAST_IDLE && !state.dayOver && state.banner === null) {
      // Play like a curious angler: spend winnings on tackle, and move spots every
      // few catches so the day samples the whole lake.
      if (state.coins >= 160 && !state.ownedRods[2]) world.tryBuy('rod', 2);
      else if (state.coins >= 60 && !state.ownedRods[1]) world.tryBuy('rod', 1);
      else if (state.coins >= 70 && !state.ownedBaits[2]) world.tryBuy('bait', 2);
      else if (state.coins >= 25 && !state.ownedBaits[1]) world.tryBuy('bait', 1);
      const wantSpot = Math.floor(state.catches.length / 3) % 3;
      if (wantSpot !== state.spotIndex) world.setSpot(wantSpot);
      const aim = pickAim(state);
      world.tryCast(aim.x, aim.y);
    } else if (state.cast === CAST_WAITING) {
      // Wait for the bite; the world calls it.
    } else if (state.cast === CAST_BITE) {
      world.tryHook();
    } else if (state.cast === CAST_FIGHT) {
      reel = autopilotReel(state.hooked);
    }
    events |= world.step(STEP, reel);
    driven += STEP;
    if (stop !== undefined && stop(world, driven, events)) break;
    if (state.dayOver) break;
  }
  return { events, driven };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best day's
 * worth to show. Every scene is real play: the cast scene waits on a live bobber with a fish
 * coming in, the fight scene is mid-fight, the catch scene is the banner moment, and the
 * ledger scene is a whole day fished through to dusk.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'fight') {
    let hookedAt = 0;
    drive(world, 150, (w, driven) => {
      const s = w.state;
      if (s.cast === CAST_FIGHT) {
        if (hookedAt === 0) hookedAt = driven;
        const fish = s.hooked;
        return driven - hookedAt > 3.5 && fish !== null && fish.tension > 0.42 && fish.tension < 0.78;
      }
      hookedAt = 0;
      return false;
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'catch') {
    let caughtAt = -1;
    drive(world, 150, (w, driven, events) => {
      if ((events & EVENT_CAUGHT) && caughtAt < 0) caughtAt = driven;
      // Freeze at the top of the leap, when the fish is clear of the water.
      return caughtAt >= 0 && driven - caughtAt > 0.45;
    });
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'ledger') {
    // Stop in the last seconds of dusk, ledger full, before the day-end panel covers
    // the water: the frame shows the day's worth and the lake at once.
    drive(world, 260, (w) => w.state.time >= 238);
    return { screen: SCREEN_PLAY, best: state.dayCoins };
  }
  // Default: the cast scene — a live bobber, a fish closing in, the ledger open. Stop once
  // the bobber has settled and the fish are visibly in the water around it.
  let landedAt = -1;
  drive(world, 60, (w, driven) => {
    const s = w.state;
    if (s.cast === CAST_WAITING) {
      if (landedAt < 0) landedAt = driven;
      return driven - landedAt > 1.5;
    }
    landedAt = -1;
    return false;
  });
  return { screen: SCREEN_PLAY, best: 0 };
}
