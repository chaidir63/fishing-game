// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between five screens: title, play, shop, paused and day end.
//
// ?seed=N fixes the fish and the weather. ?shot=cast|fight|catch|ledger (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot, with window.__shotInfo carrying what the frame shows.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import {
  createWorld,
  EVENT_BITE,
  EVENT_BOUGHT,
  EVENT_CAST,
  EVENT_CAUGHT,
  EVENT_DAYEND,
  EVENT_ESCAPED,
  EVENT_HOOKED,
  EVENT_NIBBLE,
  EVENT_SNAPPED,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_SHOP,
  ACTION_SPOT1,
  ACTION_SPOT2,
  ACTION_SPOT3,
  createInput,
} from './input.js';
import {
  createRenderer,
  SCREEN_DAYEND,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_SHOP,
  SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best day then lasts this visit only.
  }
}

function shotInfo(scene) {
  const state = world.state;
  return {
    shot,
    seed,
    screen: scene.screen,
    cast: state.cast,
    time: Math.round(state.time * 10) / 10,
    coins: state.coins,
    dayCoins: state.dayCoins,
    catches: state.catches.length,
    hooked: state.hooked === null ? null : state.hooked.species,
    tension: state.hooked === null ? null : Math.round(state.hooked.tension * 100) / 100,
    banner: state.banner === null ? null : state.banner.title,
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = shotInfo(scene);
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each catch.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Click the water to cast.');
  }

  function endDay() {
    screen = SCREEN_DAYEND;
    if (world.state.dayCoins > best) {
      best = world.state.dayCoins;
      saveBest(best);
    }
    announce(`Day ${world.state.day} done. The day was worth ${world.state.dayCoins} coins.`);
  }

  function handleEvents(events) {
    if (events & EVENT_NIBBLE) audio.nibble();
    if (events & EVENT_BITE) {
      audio.bite();
      announce('A bite! Press Space or click to hook it.');
    }
    if (events & EVENT_HOOKED) announce('Hooked! Hold Space to reel, ease off when the line strains.');
    if (events & EVENT_CAST) audio.splash(false);
    if (events & EVENT_CAUGHT) {
      audio.caught();
      const last = world.state.catches[world.state.catches.length - 1];
      announce(`Caught ${last.kg.toFixed(1)} kilograms, ${last.coins} coins.`);
    }
    if (events & EVENT_SNAPPED) {
      audio.snap();
      announce('The line snapped.');
    }
    if (events & EVENT_ESCAPED) announce('The fish got away.');
    if (events & EVENT_DAYEND) endDay();
    void EVENT_BOUGHT;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        startGame();
      }
      return;
    }
    if (screen === SCREEN_DAYEND) {
      if (actions & ACTION_CONFIRM) {
        world.newDay();
        screen = SCREEN_PLAY;
        announce(`Day ${world.state.day}. Click the water to cast.`);
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_SHOP) {
      if (actions & (ACTION_SHOP | ACTION_PAUSE)) {
        screen = SCREEN_PLAY;
        return;
      }
      if (actions & ACTION_CONFIRM) {
        const aim = input.getAim();
        const row = renderer.shopRowAt(aim.x, aim.y);
        if (row !== null) {
          const result = world.tryBuy(row.kind, row.index);
          if (result === 'bought') audio.buy();
          else if (result === 'poor') audio.denied();
          else if (result === 'equipped') audio.buy();
        }
      }
      return;
    }
    // SCREEN_PLAY
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_SHOP) {
      screen = SCREEN_SHOP;
      return;
    }
    if (actions & ACTION_SPOT1) world.setSpot(0);
    else if (actions & ACTION_SPOT2) world.setSpot(1);
    else if (actions & ACTION_SPOT3) world.setSpot(2);
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      const state = world.state;
      if (state.cast === 'idle') {
        const aim = input.getAim();
        world.tryCast(aim.x, aim.y);
      } else {
        world.tryHook();
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, false);
      return;
    }
    const events = world.step(STEP, input.reeling());
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the day run on unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunlit Pier. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
