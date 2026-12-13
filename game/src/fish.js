// Fish behaviour: which species bites, how heavy it runs, and how a hooked fish fights.
// No drawing and no browser here: the fight is pure numbers (tension, stamina, line length),
// so the same code drives the game, the screenshot autopilot and the Node playtest.
import { BAITS, FIELD, FIGHT, PANEL, SPECIES, SPOTS } from './config.js';

/** Weight for a species in this spot, phase and bait: rarity, phase fit and bait boost. */
export function speciesWeight(key, spotIndex, phaseName, baitIndex) {
  const spec = SPECIES[key];
  if (!spec.spots.includes(spotIndex)) return 0;
  if (!spec.phases.includes(phaseName)) return 0;
  const bait = BAITS[baitIndex];
  let weight = spec.rarity;
  if (bait.boost[key] !== undefined) weight *= bait.boost[key];
  if (bait.calm[key] !== undefined) weight *= bait.calm[key];
  return weight;
}

/** Pick the species that takes the bait, from the spot's table. */
export function pickSpecies(spotIndex, phaseName, baitIndex, random) {
  const spot = SPOTS[spotIndex];
  let total = 0;
  const table = [];
  for (const key of spot.species) {
    const weight = speciesWeight(key, spotIndex, phaseName, baitIndex);
    if (weight > 0) {
      total += weight;
      table.push([key, total]);
    }
  }
  if (table.length === 0) return 'bluegill';
  let roll = random() * total;
  for (const [key, edge] of table) if (roll <= edge) return key;
  return table[table.length - 1][0];
}

/** The lake's ambient mix: every species, weighted by rarity, whatever the spot. */
export function pickAmbientSpecies(random) {
  const keys = Object.keys(SPECIES);
  let total = 0;
  for (const key of keys) total += SPECIES[key].rarity;
  let roll = random() * total;
  for (const key of keys) {
    roll -= SPECIES[key].rarity;
    if (roll <= 0) return key;
  }
  return keys[keys.length - 1];
}

/** A free-swimming fish for the water: species, spot and depth picked from the table. */
export function makeSwimmer(spotIndex, phaseName, baitIndex, random) {
  // Ambient fish show the whole lake, not just what this spot's table would bite:
  // the bite itself still comes from pickSpecies, so the catch logic is untouched.
  const key = pickAmbientSpecies(random);
  const spec = SPECIES[key];
  const spot = SPOTS[spotIndex];
  const x = spot.x0 + random() * (spot.x1 - spot.x0);
  const y = spot.depth0 + random() * (spot.depth1 - spot.depth0);
  return {
    species: key,
    x, y,
    dir: random() < 0.5 ? -1 : 1,
    speed: 14 + random() * 26,
    size: 26 + (spec.minKg + spec.maxKg) * 11,
    wobble: random() * Math.PI * 2,
    approach: false,
  };
}

/** The hooked fish: weight, worth, stamina and where it starts the fight. */
export function makeHooked(key, x, y, random) {
  const spec = SPECIES[key];
  const kg = spec.minKg + random() * (spec.maxKg - spec.minKg);
  return {
    species: key,
    kg: Math.round(kg * 10) / 10,
    coins: Math.max(1, Math.round(kg * spec.coinsPerKg)),
    stamina: spec.stamina,
    x, y,
    dir: random() < 0.5 ? -1 : 1,
    surge: false,
    surgeT: 0.8 + random() * 1.2,
    // Set by the caller: the distance from the rod tip to the fish when hooked.
    line: 0,
    tension: 0.35,
    pull: 0,
  };
}

/**
 * One fight step. `reel` is whether the player is reeling. Returns 'snap', 'escape', 'caught'
 * or '' (still fighting). Tension rises while reeling and while the fish surges; it falls when
 * the fish swims toward the angler. Stamina drains fastest in the sweet zone, so the catch is
 * won by reading the fish, not by holding the button down.
 */
export function stepFight(fish, dt, reel, rod, random) {
  const spec = SPECIES[fish.species];
  fish.surgeT -= dt;
  if (fish.surgeT <= 0) {
    fish.surge = !fish.surge;
    fish.surgeT = fish.surge ? 1.0 + random() * 1.4 : 0.9 + random() * 1.1;
  }

  // The fish runs: away from the pier on a surge, toward it when it pauses.
  const run = fish.surge ? spec.runSpeed : -spec.runSpeed * 0.45;
  fish.x += fish.dir * run * dt;
  fish.y += Math.sin(fish.x * 0.02) * 14 * dt;
  if (fish.x < 400) { fish.x = 400; fish.dir = 1; }
  if (fish.x > PANEL.x - 30) { fish.x = PANEL.x - 30; fish.dir = -1; }
  if (fish.y < FIELD.waterY + 40) fish.y = FIELD.waterY + 40;
  if (fish.y > FIELD.height - 60) fish.y = FIELD.height - 60;
  if (random() < dt * 0.25) fish.dir = -fish.dir;

  // Tension: reeling and surging tighten the line; a pausing fish gives slack.
  fish.pull = fish.surge ? spec.pull : -0.14;
  let tension = fish.tension + (reel ? 0.34 : -0.30) * dt + fish.pull * dt;
  tension = Math.max(0, Math.min(1.25, tension));
  fish.tension = tension;

  // Line: reeling in the sweet zone shortens it; a surging fish pays it out.
  if (reel && tension >= FIGHT.sweetLow && tension <= FIGHT.sweetHigh) fish.line -= rod.reel * dt;
  else if (fish.surge) fish.line += spec.runSpeed * 0.55 * dt;
  else if (reel) fish.line -= rod.reel * 0.35 * dt;
  if (fish.line < 0) fish.line = 0;

  // Stamina drains fastest when the line is tight but not about to snap.
  if (tension >= FIGHT.sweetLow && tension <= FIGHT.sweetHigh) {
    fish.stamina -= FIGHT.staminaDrain * (0.6 + tension * 0.7) * dt;
  } else if (tension > FIGHT.sweetHigh) {
    fish.stamina -= FIGHT.staminaDrain * 0.35 * dt;
  }
  if (fish.stamina <= 0) {
    // A tired fish stops surging: reel it in.
    fish.surge = false;
    fish.pull = -0.2;
    if (reel) fish.line -= rod.reel * 0.8 * dt;
    if (fish.line < 0) fish.line = 0;
  }

  if (tension >= FIGHT.snapAt) return 'snap';
  if (fish.line <= 60) return 'caught';
  return '';
}

/** The autopilot's reel rule: reel while the line is safe, ease off when it bites back. */
export function autopilotReel(fish) {
  if (fish === null) return false;
  if (fish.tension > 0.72) return false;
  if (fish.surge && fish.tension > 0.5) return false;
  return fish.tension < 0.66;
}
