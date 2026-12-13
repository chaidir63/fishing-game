// Every tuning number, species, spot, gear and colour in one place. The playfield is a fixed
// 1280x800 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. Water starts at waterY; the sky, the pier and the HUD live above it.

export const FIELD = { width: 1280, height: 800, waterY: 250 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One fishing day, in seconds: dawn, morning, noon and dusk, 60 seconds each. */
export const DAY_SECONDS = 240;
export const PHASES = [
  { name: 'Dawn', from: 0, to: 60, skyTop: '#ffe9b8', skyBottom: '#bfe3f2', sun: 0.25 },
  { name: 'Morning', from: 60, to: 120, skyTop: '#aee3ff', skyBottom: '#e8f7ff', sun: 0.45 },
  { name: 'Noon', from: 120, to: 180, skyTop: '#8fd4ff', skyBottom: '#eaf9ff', sun: 0.62 },
  { name: 'Dusk', from: 180, to: 240, skyTop: '#ffb37a', skyBottom: '#ffe3c2', sun: 0.85 },
];

/** The angler stands at the end of the pier; the rod tip is where every cast starts. */
export const ANGLER = { x: 296, y: 212 };
export const ROD_TIP = { x: 372, y: 138 };
export const PIER = { x0: 0, x1: 372, deckY: 212, deckH: 40 };

/** The ledger panel docked at the right: the interface stays out of the water. */
export const PANEL = { x: 1022, y: 66, width: 246, height: 560 };

/** Fishing spots: where the fish live, how far out, and which species haunt them. */
export const SPOTS = [
  { name: 'Sunny Pier', key: '1', x0: 400, x1: 690, depth0: 300, depth1: 470, species: ['bluegill', 'perch'] },
  { name: 'Reed Beds', key: '2', x0: 500, x1: 830, depth0: 340, depth1: 620, species: ['perch', 'catfish', 'bass'] },
  { name: 'Deep Rock', key: '3', x0: 700, x1: 1000, depth0: 380, depth1: 700, species: ['bass', 'koi', 'catfish'] },
];

/**
 * Fish species: how heavy they run, what a kilo is worth, how hard they fight, when they
 * feed and how common they are. A fish's look (shape and colours) lives in render.js.
 */
export const SPECIES = {
  bluegill: {
    name: 'Bluegill', plural: 'Bluegill', minKg: 0.1, maxKg: 0.4, coinsPerKg: 12,
    stamina: 42, runSpeed: 90, pull: 0.30, rarity: 3,
    phases: ['morning', 'noon'], spots: [0, 1],
    body: '#7fae62', belly: '#d8e6a0', mark: '#2f5d3a', markKind: 'bars',
  },
  perch: {
    name: 'Yellow Perch', plural: 'Yellow Perch', minKg: 0.2, maxKg: 0.7, coinsPerKg: 18,
    stamina: 58, runSpeed: 120, pull: 0.38, rarity: 3,
    phases: ['dawn', 'morning', 'noon', 'dusk'], spots: [0, 1],
    body: '#d8c94a', belly: '#f2e9a0', mark: '#3d4a1e', markKind: 'bars',
  },
  catfish: {
    name: 'Channel Catfish', plural: 'Channel Catfish', minKg: 0.8, maxKg: 2.5, coinsPerKg: 15,
    stamina: 95, runSpeed: 110, pull: 0.5, rarity: 2,
    phases: ['dawn', 'dusk'], spots: [1, 2],
    body: '#7d8aa0', belly: '#dfe6ee', mark: '#46536a', markKind: 'spots',
  },
  bass: {
    name: 'Largemouth Bass', plural: 'Largemouth Bass', minKg: 0.5, maxKg: 2.0, coinsPerKg: 25,
    stamina: 105, runSpeed: 165, pull: 0.55, rarity: 2,
    phases: ['morning', 'dusk'], spots: [1, 2],
    body: '#5d8a4a', belly: '#e8f0d0', mark: '#2c4a22', markKind: 'stripe',
  },
  koi: {
    name: 'Golden Koi', plural: 'Golden Koi', minKg: 0.6, maxKg: 1.8, coinsPerKg: 60,
    stamina: 85, runSpeed: 140, pull: 0.45, rarity: 1,
    phases: ['dawn', 'dusk'], spots: [1, 2],
    body: '#f28c2e', belly: '#fff2d8', mark: '#ffffff', markKind: 'patches',
  },
};

/** Rods: longer casts, a stronger line and a faster reel as you spend coins. */
export const RODS = [
  { name: 'Cane Rod', price: 0, castRange: 430, maxTension: 1.0, reel: 46 },
  { name: 'Fiberglass Rod', price: 60, castRange: 640, maxTension: 1.15, reel: 58 },
  { name: 'Carbon Pro Rod', price: 160, castRange: 820, maxTension: 1.3, reel: 72 },
];

/** Baits: what bites, how fast, and which species they tempt. */
export const BAITS = [
  { name: 'Worm', price: 0, bite: 1.0, boost: {}, calm: {} },
  { name: 'Cricket', price: 25, bite: 1.15, boost: { perch: 1.6, bass: 1.5 }, calm: { bluegill: 0.7 } },
  { name: 'Shiny Lure', price: 70, bite: 1.25, boost: { bass: 1.7, koi: 2.2 }, calm: { bluegill: 0.5, catfish: 0.7 } },
];

/** The fight: tension 0..1, the line snaps at 1, slack over 2.5 s lets the fish off. */
export const FIGHT = {
  snapAt: 1.0,
  slackBelow: 0.08,
  slackSeconds: 2.5,
  reelGain: 0.16,
  surgeGain: 0.22,
  sweetLow: 0.45,
  sweetHigh: 0.8,
  staminaDrain: 26,
  biteWindow: 1.1,
  nibbleMin: 2,
  nibbleMax: 4,
};

/** Waiting for a bite: how long before the first nibble, between nibbles, and the bite itself. */
export const WAITING = { firstBiteMin: 3.5, firstBiteMax: 8.5, nibbleGapMin: 0.7, nibbleGapMax: 1.6 };

export const PALETTE = {
  waterTop: '#3fa7c4',
  waterDeep: '#14608a',
  waterLine: '#bfeef7',
  sky: '#aee3ff',
  pierWood: '#8a5a34',
  pierDark: '#6e4525',
  panel: '#fdf6e3',
  panelEdge: '#8a5a34',
  ink: '#22303a',
  muted: '#5d6f7a',
  gold: '#e8a91c',
  red: '#d84a35',
  green: '#3f9e57',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best day's worth is kept between visits (this browser only). */
export const BEST_KEY = 'sunlit-pier.best-day';
