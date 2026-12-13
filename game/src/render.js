// Drawing only: the world's state and the current screen in, pixels out. The 1280x800
// playfield is scaled to fit the window and centred. Bright daylight throughout: the cover
// shot is live gameplay, never a title modal over the middle of the screen. The ledger lives
// in a docked panel at the right, so the interface stays out of the water.
import { ANGLER, BAITS, FIELD, FONT, PALETTE, PANEL, PHASES, PIER, RODS, ROD_TIP, SPECIES, SPOTS } from './config.js';
import { CAST_BITE, CAST_FIGHT, CAST_FLYING, CAST_IDLE, CAST_WAITING } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_SHOP = 'shop';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_DAYEND = 'dayend';

/** Shop rows, in logical coordinates: main.js hit-tests clicks against these. */
export const SHOP = { x: 320, y: 130, width: 640, height: 540, rowH: 56, listTop: 236 };

const CLOUDS = [
  { x: 180, y: 70, s: 1.0, v: 6 },
  { x: 620, y: 110, s: 1.4, v: 4 },
  { x: 980, y: 60, s: 0.8, v: 8 },
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function clockOf(time) {
    const minutes = 6 * 60 + Math.floor((time / 240) * 12 * 60);
    const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function drawSky(state) {
    const phase = PHASES.find((entry) => state.time >= entry.from && state.time < entry.to) ?? PHASES[PHASES.length - 1];
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.waterY);
    gradient.addColorStop(0, phase.skyTop);
    gradient.addColorStop(1, phase.skyBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.waterY);
    // Sun with a soft glow, drifting across the sky through the day.
    const sunX = 150 + phase.sun * 900;
    const sunY = 92 - phase.sun * 30;
    const glow = context.createRadialGradient(sunX, sunY, 8, sunX, sunY, 90);
    glow.addColorStop(0, 'rgba(255, 244, 190, 0.95)');
    glow.addColorStop(1, 'rgba(255, 244, 190, 0)');
    context.fillStyle = glow;
    context.fillRect(sunX - 90, sunY - 90, 180, 180);
    context.fillStyle = '#fff3b0';
    context.beginPath();
    context.arc(sunX, sunY, 30, 0, Math.PI * 2);
    context.fill();
    // Drifting clouds.
    context.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const cloud of CLOUDS) {
      const cx = (cloud.x + state.time * cloud.v) % (FIELD.width + 240) - 120;
      context.beginPath();
      context.ellipse(cx, cloud.y, 62 * cloud.s, 18 * cloud.s, 0, 0, Math.PI * 2);
      context.ellipse(cx + 34 * cloud.s, cloud.y + 6, 44 * cloud.s, 14 * cloud.s, 0, 0, Math.PI * 2);
      context.fill();
    }
    // Distant treeline along the far shore.
    context.fillStyle = '#3d7a4e';
    context.beginPath();
    context.moveTo(0, FIELD.waterY);
    for (let x = 0; x <= FIELD.width; x += 46) {
      context.arc(x + 23, FIELD.waterY - 8, 26, Math.PI, 0);
    }
    context.lineTo(FIELD.width, FIELD.waterY);
    context.closePath();
    context.fill();
  }

  function drawWater(state) {
    const gradient = context.createLinearGradient(0, FIELD.waterY, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.waterTop);
    gradient.addColorStop(1, PALETTE.waterDeep);
    context.fillStyle = gradient;
    context.fillRect(0, FIELD.waterY, FIELD.width, FIELD.height - FIELD.waterY);
    // Sunlit streaks on the water.
    context.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    context.lineWidth = 2;
    for (let row = 0; row < 5; row += 1) {
      const y = FIELD.waterY + 46 + row * 96;
      context.beginPath();
      for (let x = 380; x <= 1010; x += 26) {
        const yy = y + Math.sin(x * 0.02 + state.time * 1.2 + row * 2.1) * 5;
        if (x === 380) context.moveTo(x, yy);
        else context.lineTo(x, yy);
      }
      context.stroke();
    }
    // Sparkles.
    for (let index = 0; index < 42; index += 1) {
      const x = 400 + ((index * 97) % 600);
      const y = FIELD.waterY + 34 + ((index * 53) % 460);
      const alpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(state.time * 2 + index * 1.7));
      context.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      context.fillRect(x, y, 3, 2);
    }
    // Reeds at the Reed Beds, rocks at Deep Rock.
    context.strokeStyle = '#2f6b3c';
    context.lineWidth = 4;
    for (let index = 0; index < 7; index += 1) {
      const x = 520 + index * 9;
      const lean = Math.sin(state.time + index) * 4;
      context.beginPath();
      context.moveTo(x, FIELD.waterY + 6);
      context.quadraticCurveTo(x + lean, FIELD.waterY - 26, x + lean * 2, FIELD.waterY - 44 - (index % 3) * 8);
      context.stroke();
    }
    context.fillStyle = '#8d9aa5';
    context.beginPath();
    context.ellipse(962, FIELD.waterY + 4, 42, 14, 0, Math.PI, 0);
    context.ellipse(1000, FIELD.waterY + 6, 26, 10, 0, Math.PI, 0);
    context.fill();
  }

  function drawPier() {
    // Posts in the water, then the deck planks and the rail.
    context.fillStyle = PALETTE.pierDark;
    for (const x of [40, 180, 320]) {
      context.fillRect(x, PIER.deckY + 18, 16, FIELD.waterY - PIER.deckY + 26);
    }
    context.fillStyle = PALETTE.pierWood;
    context.fillRect(PIER.x0, PIER.deckY, PIER.x1 - PIER.x0, PIER.deckH);
    context.fillStyle = 'rgba(0, 0, 0, 0.18)';
    for (let x = 24; x < PIER.x1; x += 48) context.fillRect(x, PIER.deckY, 3, PIER.deckH);
    context.fillStyle = PALETTE.pierDark;
    context.fillRect(PIER.x0, PIER.deckY - 8, PIER.x1 - PIER.x0, 8);
  }

  function drawAngler(state) {
    const x = ANGLER.x;
    const y = ANGLER.y;
    // Legs and boots.
    context.fillStyle = '#3a4a5a';
    context.fillRect(x - 12, y - 34, 9, 34);
    context.fillRect(x + 3, y - 34, 9, 34);
    context.fillStyle = '#5a3a22';
    context.fillRect(x - 14, y - 4, 13, 6);
    context.fillRect(x + 3, y - 4, 13, 6);
    // Shirt.
    context.fillStyle = '#2e8b8b';
    roundRect(x - 15, y - 78, 30, 46, 8);
    context.fill();
    // Arm to the rod.
    context.strokeStyle = '#2e8b8b';
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(x + 8, y - 68);
    context.lineTo(x + 34, y - 88);
    context.stroke();
    // Head and straw hat.
    context.fillStyle = '#e8b98a';
    context.beginPath();
    context.arc(x, y - 88, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#e8c96a';
    context.beginPath();
    context.ellipse(x, y - 94, 20, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(x - 9, y - 104, 18, 10);
    // The rod: from the hand out over the water. In a fight it bends toward the fish.
    context.strokeStyle = '#7a4a22';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x + 34, y - 88);
    if (state.cast === CAST_FIGHT && state.hooked !== null) {
      context.quadraticCurveTo(
        (x + 34 + ROD_TIP.x) / 2, (y - 88 + ROD_TIP.y) / 2 + 14,
        ROD_TIP.x, ROD_TIP.y,
      );
    } else {
      context.lineTo(ROD_TIP.x, ROD_TIP.y);
    }
    context.stroke();
  }

  function drawFish(spec, x, y, len, dir, alpha, depth) {
    context.save();
    context.globalAlpha = alpha;
    context.translate(x, y);
    context.scale(dir, 1);
    const h = len * 0.36;
    // Tail.
    context.fillStyle = spec.body;
    context.beginPath();
    context.moveTo(-len / 2 + 4, 0);
    context.lineTo(-len / 2 - 14, -h * 0.8);
    context.lineTo(-len / 2 - 14, h * 0.8);
    context.closePath();
    context.fill();
    // Body.
    context.beginPath();
    context.ellipse(0, 0, len / 2, h, 0, 0, Math.PI * 2);
    context.fill();
    // Belly.
    context.fillStyle = spec.belly;
    context.beginPath();
    context.ellipse(2, h * 0.35, len * 0.36, h * 0.55, 0, 0, Math.PI * 2);
    context.fill();
    // Dorsal fin.
    context.fillStyle = spec.body;
    context.beginPath();
    context.moveTo(-len * 0.1, -h * 0.85);
    context.lineTo(len * 0.18, -h * 0.85);
    context.lineTo(len * 0.04, -h * 1.35);
    context.closePath();
    context.fill();
    // Species marks.
    context.fillStyle = spec.mark;
    if (spec.markKind === 'bars') {
      for (let index = 0; index < 4; index += 1) {
        context.fillRect(-len * 0.28 + index * len * 0.16, -h * 0.8, len * 0.05, h * 1.5);
      }
    } else if (spec.markKind === 'spots') {
      for (let index = 0; index < 5; index += 1) {
        context.beginPath();
        context.arc(-len * 0.3 + index * len * 0.15, -h * 0.3 + (index % 2) * h * 0.4, 2.5, 0, Math.PI * 2);
        context.fill();
      }
    } else if (spec.markKind === 'stripe') {
      context.fillRect(-len * 0.42, -h * 0.12, len * 0.84, h * 0.24);
    } else if (spec.markKind === 'patches') {
      context.beginPath();
      context.ellipse(-len * 0.1, -h * 0.3, len * 0.2, h * 0.45, 0.3, 0, Math.PI * 2);
      context.ellipse(len * 0.24, h * 0.2, len * 0.14, h * 0.35, -0.3, 0, Math.PI * 2);
      context.fill();
    }
    // Whiskers on the catfish.
    if (spec.markKind === 'spots') {
      context.strokeStyle = spec.mark;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(len * 0.42, h * 0.2);
      context.quadraticCurveTo(len * 0.62, h * 0.5, len * 0.72, h * 0.9);
      context.moveTo(len * 0.42, -h * 0.1);
      context.quadraticCurveTo(len * 0.6, -h * 0.5, len * 0.7, -h * 0.9);
      context.stroke();
    }
    // Eye.
    context.fillStyle = '#16222a';
    context.beginPath();
    context.arc(len * 0.32, -h * 0.2, 2.6, 0, Math.PI * 2);
    context.fill();
    context.restore();
    void depth;
  }

  function drawSwimmers(state) {
    for (const fish of state.swimmers) {
      const spec = SPECIES[fish.species];
      const alpha = fish === state.targetFish ? 0.98 : 0.85;
      drawFish(spec, fish.x, fish.y, fish.size, fish.dir, alpha);
    }
  }

  function drawLineAndBobber(state) {
    if (state.cast === 'idle') return;
    const hooked = state.hooked;
    const end = hooked !== null ? { x: hooked.x, y: hooked.y } : state.bobber;
    const fighting = state.cast === CAST_FIGHT;
    const sag = fighting ? 6 : 26;
    context.strokeStyle = 'rgba(245, 245, 240, 0.95)';
    context.lineWidth = fighting ? 2.5 : 2;
    context.beginPath();
    context.moveTo(ROD_TIP.x, ROD_TIP.y);
    const midX = (ROD_TIP.x + end.x) / 2;
    const midY = (ROD_TIP.y + end.y) / 2 + sag;
    context.quadraticCurveTo(midX, midY, end.x, end.y);
    context.stroke();
    if (hooked !== null) {
      const spec = SPECIES[hooked.species];
      // The fish on the line reads bigger than the swimmers around it, so the line's
      // end is unambiguous even when another fish swims close by.
      const len = (30 + hooked.kg * 26) * 1.5;
      const jumping = hooked.surge && hooked.y < FIELD.waterY + 110;
      drawFish(spec, hooked.x, hooked.y - (jumping ? 14 : 0), len, hooked.dir, 1);
      return;
    }
    // Bobber: red over white, riding the water, plunging on a bite.
    const bobY = state.bobber.y + Math.sin(state.time * 3) * 2 + (state.cast === CAST_BITE ? 10 : 0);
    context.fillStyle = '#e23b2e';
    context.beginPath();
    context.arc(state.bobber.x, bobY, 9, Math.PI, 0);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(state.bobber.x, bobY, 9, 0, Math.PI);
    context.fill();
    context.strokeStyle = '#7a4a22';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(state.bobber.x, bobY - 9);
    context.lineTo(state.bobber.x, bobY - 16);
    context.stroke();
  }

  function drawLastCatch(state) {
    const caught = state.lastCatch;
    if (caught === null) return;
    // The fish arcs out of the water and falls back: up fast, then down. The arc is tall
    // enough to clear the waterline, and clamped so the leap never rises into the banner.
    const progress = 1 - caught.t / 0.9;
    const arc = Math.sin(progress * Math.PI) * 150;
    const spec = SPECIES[caught.species];
    drawFish(spec, caught.x, Math.max(caught.y - arc, 200), (30 + caught.kg * 26) * 1.35, 1, 1);
  }

  function drawSplashes(state) {
    for (const splash of state.splashes) {
      const progress = splash.t / splash.max;
      context.strokeStyle = `rgba(255, 255, 255, ${(0.9 * (1 - progress)).toFixed(3)})`;
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(splash.x, splash.y + 4, 12 + progress * 30, 5 + progress * 10, 0, 0, Math.PI * 2);
      context.stroke();
      if (progress < 0.5) {
        context.fillStyle = `rgba(255, 255, 255, ${(0.8 * (1 - progress * 2)).toFixed(3)})`;
        for (let index = 0; index < 4; index += 1) {
          const angle = -Math.PI / 2 + (index - 1.5) * 0.5;
          const dist = 10 + progress * 36;
          context.beginPath();
          context.arc(splash.x + Math.cos(angle) * dist, splash.y - Math.sin(angle) * dist * 0.7, 2.5, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    for (const ripple of state.ripples) {
      const progress = ripple.t / 1.6;
      context.strokeStyle = `rgba(255, 255, 255, ${(0.55 * (1 - progress)).toFixed(3)})`;
      context.lineWidth = 1.5;
      context.beginPath();
      context.ellipse(ripple.x, ripple.y, 10 + progress * 46, 4 + progress * 14, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawHud(state, best) {
    context.fillStyle = 'rgba(16, 48, 62, 0.88)';
    context.fillRect(0, 0, FIELD.width, 54);
    const phase = PHASES.find((entry) => state.time >= entry.from && state.time < entry.to) ?? PHASES[PHASES.length - 1];
    text(`${phase.name} · Day ${state.day} · ${clockOf(state.time)}`, 18, 35, 22, '#ffffff', 'left', '700');
    const spot = SPOTS[state.spotIndex];
    text(`${spot.name} · ${RODS[state.rodIndex].name} · ${BAITS[state.baitIndex].name}`, FIELD.width / 2, 35, 20, '#cfe8ef', 'center');
    text(`Coins ${state.coins}   ·   Caught ${state.catches.length}   ·   Best day ${best}`, FIELD.width - 18, 35, 20, '#ffd766', 'right', '700');
  }

  function drawTension(state) {
    const fish = state.hooked;
    if (fish === null) return;
    const spec = SPECIES[fish.species];
    const x = 400;
    const w = 520;
    const y = 84;
    text(`LINE TENSION — ${spec.name} ${fish.kg.toFixed(1)} kg`, x, y - 8, 16, '#12303e', 'left', '700');
    context.fillStyle = 'rgba(10, 30, 40, 0.7)';
    roundRect(x, y, w, 18, 9);
    context.fill();
    const tension = Math.min(1, fish.tension);
    const fill = context.createLinearGradient(x, 0, x + w, 0);
    fill.addColorStop(0, '#3f9e57');
    fill.addColorStop(0.55, '#e8c91c');
    fill.addColorStop(0.85, '#d84a35');
    context.fillStyle = fill;
    roundRect(x + 2, y + 2, Math.max(4, (w - 4) * tension), 14, 7);
    context.fill();
    context.fillStyle = '#ffffff';
    context.fillRect(x + w * 0.8 - 1, y - 3, 2, 24);
    const stamina = Math.max(0, fish.stamina / SPECIES[fish.species].stamina);
    context.fillStyle = 'rgba(10, 30, 40, 0.7)';
    roundRect(x, y + 24, w, 8, 4);
    context.fill();
    context.fillStyle = '#7fb7ff';
    roundRect(x + 1, y + 25, Math.max(2, (w - 2) * stamina), 6, 3);
    context.fill();
    text('Fish stamina', x, y + 46, 13, '#3d5a66', 'left');
    if (fish.tension > 0.8) text('EASE OFF — the line is about to snap!', x + w + 12, y + 15, 17, '#ffb3a3', 'left', '700');
    else if (fish.tension < 0.12) text('Too slack — reel a little!', x + w + 12, y + 15, 17, '#ffe9a8', 'left', '700');
  }

  function drawBitePrompt(state) {
    if (state.cast !== CAST_BITE) return;
    const blink = Math.floor(state.time * 6) % 2 === 0;
    if (!blink) return;
    text('HOOK!  Space / Click', state.bobber.x, state.bobber.y - 44, 26, '#ffffff', 'center', '800');
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    context.beginPath();
    context.ellipse(state.bobber.x, state.bobber.y, 26, 10, 0, 0, Math.PI * 2);
    context.stroke();
  }

  function drawAim(state, screen) {
    if (screen !== SCREEN_PLAY || state.cast !== CAST_IDLE) return;
    const aim = state.aim;
    const rod = RODS[state.rodIndex];
    const reach = Math.hypot(aim.x - ROD_TIP.x, aim.y - ROD_TIP.y);
    const ok = reach <= rod.castRange;
    context.strokeStyle = ok ? 'rgba(255, 255, 255, 0.85)' : 'rgba(216, 74, 53, 0.9)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(aim.x, aim.y, 16, 7, 0, 0, Math.PI * 2);
    context.stroke();
    if (!ok) text('Too far for this rod', aim.x, aim.y - 22, 15, '#ffb3a3', 'center', '700');
  }

  function drawBanner(state) {
    const banner = state.banner;
    if (banner === null) return;
    const pop = Math.min(1, (2.6 - banner.t) * 4);
    context.save();
    context.globalAlpha = Math.min(1, banner.t * 2);
    // High in the sky band, clear of the HUD and of the leaping fish below it.
    context.translate(FIELD.width / 2, 120);
    context.scale(pop, pop);
    context.fillStyle = 'rgba(16, 48, 62, 0.9)';
    roundRect(-260, -46, 520, 92, 14);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 3;
    roundRect(-260, -46, 520, 92, 14);
    context.stroke();
    text(banner.title, 0, 2, 34, '#ffd766', 'center', '800');
    text(banner.sub, 0, 34, 22, '#ffffff', 'center');
    context.restore();
  }

  function drawLedger(state) {
    const x = PANEL.x;
    const y = PANEL.y;
    const w = PANEL.width;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, PANEL.height, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, PANEL.height, 12);
    context.stroke();
    text("DAY'S LEDGER", x + 16, y + 32, 19, PALETTE.ink, 'left', '800');
    text(`Day's worth: ${state.dayCoins} coins`, x + 16, y + 62, 20, '#a87400', 'left', '700');
    text(`Creel: ${state.catches.length} fish`, x + 16, y + 88, 16, PALETTE.muted, 'left');
    context.strokeStyle = '#d8c9a3';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x + 16, y + 100);
    context.lineTo(x + w - 16, y + 100);
    context.stroke();
    if (state.catches.length === 0) {
      text('No catches yet.', x + 16, y + 128, 16, PALETTE.muted, 'left');
      text('Cast where the fish are —', x + 16, y + 152, 16, PALETTE.muted, 'left');
      text('watch the bobber, hook it.', x + 16, y + 176, 16, PALETTE.muted, 'left');
    } else {
      const rows = state.catches.slice(-7);
      rows.forEach((entry, index) => {
        const spec = SPECIES[entry.species];
        const rowY = y + 128 + index * 26;
        text(`${spec.name}`, x + 16, rowY, 15, PALETTE.ink, 'left');
        text(`${entry.kg.toFixed(1)} kg  +${entry.coins}`, x + w - 16, rowY, 15, PALETTE.ink, 'right');
      });
    }
    const baseY = y + 330;
    context.strokeStyle = '#d8c9a3';
    context.beginPath();
    context.moveTo(x + 16, baseY);
    context.lineTo(x + w - 16, baseY);
    context.stroke();
    text('TACKLE', x + 16, baseY + 28, 16, PALETTE.ink, 'left', '800');
    text(`Rod: ${RODS[state.rodIndex].name}`, x + 16, baseY + 54, 15, PALETTE.ink, 'left');
    text(`Bait: ${BAITS[state.baitIndex].name}`, x + 16, baseY + 78, 15, PALETTE.ink, 'left');
    text('Shop [B] — better rods & bait', x + 16, baseY + 106, 15, '#a87400', 'left', '700');
    text('SPOTS', x + 16, baseY + 142, 16, PALETTE.ink, 'left', '800');
    SPOTS.forEach((spot, index) => {
      const rowY = baseY + 160 + index * 24;
      const current = index === state.spotIndex;
      text(`${spot.key} ${spot.name}${current ? '  ●' : ''}`, x + 16, rowY, 15, current ? '#a87400' : PALETTE.ink, 'left', current ? '700' : '');
    });
  }

  function drawMessage(state) {
    if (state.messageT <= 0) return;
    context.fillStyle = 'rgba(16, 48, 62, 0.75)';
    const width = context.measureText(state.message).width + 28;
    roundRect((FIELD.width - width) / 2, FIELD.height - 44, width, 30, 15);
    context.fill();
    text(state.message, FIELD.width / 2, FIELD.height - 23, 16, '#ffffff', 'center');
  }

  function drawShop(state) {
    context.fillStyle = 'rgba(10, 30, 40, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const { x, y, width, height } = SHOP;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    context.stroke();
    text('TACKLE SHOP', x + 28, y + 44, 30, PALETTE.ink, 'left', '800');
    text(`Coins: ${state.coins}`, x + width - 28, y + 44, 22, '#a87400', 'right', '700');
    text('A longer rod reaches the Deep Rock. Better bait tempts rarer fish.', x + 28, y + 76, 16, PALETTE.muted, 'left');
    text('RODS', x + 28, y + 116, 18, PALETTE.ink, 'left', '800');
    RODS.forEach((rod, index) => {
      const rowY = SHOP.listTop + index * SHOP.rowH;
      const owned = state.ownedRods[index];
      const equipped = state.rodIndex === index;
      context.fillStyle = equipped ? '#f2e3b6' : '#ffffff';
      roundRect(x + 20, rowY, width - 40, 48, 8);
      context.fill();
      text(rod.name, x + 34, rowY + 22, 18, PALETTE.ink, 'left', '700');
      text(`Cast ${rod.castRange} · Line ${rod.maxTension.toFixed(2)}× · Reel ${rod.reel}`, x + 34, rowY + 42, 13, PALETTE.muted, 'left');
      const label = equipped ? 'EQUIPPED' : owned ? 'OWNED — click to equip' : `${rod.price} coins`;
      text(label, x + width - 34, rowY + 30, 15, equipped ? '#3f9e57' : '#a87400', 'right', '700');
    });
    const baitTop = SHOP.listTop + 3 * SHOP.rowH + 24;
    text('BAITS', x + 28, baitTop - 8, 18, PALETTE.ink, 'left', '800');
    BAITS.forEach((bait, index) => {
      const rowY = baitTop + 16 + index * SHOP.rowH;
      const owned = state.ownedBaits[index];
      const equipped = state.baitIndex === index;
      context.fillStyle = equipped ? '#f2e3b6' : '#ffffff';
      roundRect(x + 20, rowY, width - 40, 48, 8);
      context.fill();
      const effect = index === 0 ? 'Steady bites, every species' : index === 1 ? 'Perch & bass bite sooner' : 'Bass & Golden Koi can\'t resist';
      text(bait.name, x + 34, rowY + 22, 18, PALETTE.ink, 'left', '700');
      text(effect, x + 34, rowY + 42, 13, PALETTE.muted, 'left');
      const label = equipped ? 'EQUIPPED' : owned ? 'OWNED — click to equip' : `${bait.price} coins`;
      text(label, x + width - 34, rowY + 30, 15, equipped ? '#3f9e57' : '#a87400', 'right', '700');
    });
    text('Click a row to buy or equip  ·  B or Esc to close', x + width / 2, y + height - 22, 16, PALETTE.muted, 'center');
  }

  /** Which shop row (if any) sits under logical point (x, y). */
  function shopRowAt(px, py) {
    const { x, y, width } = SHOP;
    if (px < x + 20 || px > x + width - 20) return null;
    for (let index = 0; index < RODS.length; index += 1) {
      const rowY = SHOP.listTop + index * SHOP.rowH;
      if (py >= rowY && py < rowY + 48) return { kind: 'rod', index };
    }
    const baitTop = SHOP.listTop + 3 * SHOP.rowH + 24;
    for (let index = 0; index < BAITS.length; index += 1) {
      const rowY = baitTop + 16 + index * SHOP.rowH;
      if (py >= rowY && py < rowY + 48) return { kind: 'bait', index };
    }
    void y;
    return null;
  }

  function drawDayEnd(state, best) {
    context.fillStyle = 'rgba(10, 30, 40, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const x = (FIELD.width - 620) / 2;
    const y = 130;
    const w = 620;
    const h = 520;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 14);
    context.stroke();
    text(`Day ${state.day} is done — the sun is down`, x + 32, y + 52, 26, PALETTE.ink, 'left', '800');
    text(`Day's worth: ${state.dayCoins} coins`, x + 32, y + 92, 24, '#a87400', 'left', '700');
    text(`Best day: ${best} coins   ·   Coins kept: ${state.coins}`, x + 32, y + 122, 17, PALETTE.muted, 'left');
    context.strokeStyle = '#d8c9a3';
    context.beginPath();
    context.moveTo(x + 32, y + 140);
    context.lineTo(x + w - 32, y + 140);
    context.stroke();
    if (state.catches.length === 0) {
      text('No fish today. The lake keeps its secrets.', x + 32, y + 176, 17, PALETTE.muted, 'left');
    } else {
      const best = state.catches.reduce((top, entry) => (entry.coins > top.coins ? entry : top), state.catches[0]);
      text(`Best catch: ${SPECIES[best.species].name}, ${best.kg.toFixed(1)} kg (+${best.coins})`, x + 32, y + 176, 17, PALETTE.ink, 'left', '700');
      state.catches.slice(-8).forEach((entry, index) => {
        const rowY = y + 208 + index * 26;
        text(`${SPECIES[entry.species].name} — ${entry.phase}`, x + 32, rowY, 16, PALETTE.ink, 'left');
        text(`${entry.kg.toFixed(1)} kg  +${entry.coins}`, x + w - 32, rowY, 16, PALETTE.ink, 'right');
      });
    }
    text('Press Space or click for another day', x + w / 2, y + h - 30, 20, '#a87400', 'center', '700');
  }

  function drawTitle(state, best) {
    text('SUNLIT PIER', 44, 128, 66, '#12303e', 'left', '800');
    text("Dawn-to-dusk fishing: spots, tackle & the day's ledger", 46, 164, 22, '#12303e', 'left');
    text('Click the water to cast  ·  Space hooks & reels  ·  1 / 2 / 3 spots  ·  B shop', 46, FIELD.height - 24, 18, '#ffffff', 'left', '700');
    if (best > 0) text(`Best day: ${best} coins`, 46, 196, 18, '#12303e', 'left', '700');
    text('Press Space or click to start', FIELD.width / 2, 96, 22, '#12303e', 'center', '700');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(10, 30, 40, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRect((FIELD.width - 420) / 2, 300, 420, 170, 14);
    context.fill();
    text('Paused', FIELD.width / 2, 360, 36, PALETTE.ink, 'center', '800');
    text('The fish will wait for you.', FIELD.width / 2, 400, 18, PALETTE.muted, 'center');
    text('Press P to resume', FIELD.width / 2, 440, 18, '#a87400', 'center', '700');
  }

  /** Paint one frame: sky, water, pier, fish and line, then the HUD and the screen's panels. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0e2a3a';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state);
    drawWater(state);
    drawPier();
    drawAngler(state);
    drawSwimmers(state);
    drawLineAndBobber(state);
    drawSplashes(state);
    drawHud(state, best);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    drawTension(state);
    drawBitePrompt(state);
    drawAim(state, screen);
    // The banner is a play-screen moment: never over the day-end panel.
    if (screen === SCREEN_PLAY || screen === SCREEN_SHOP) drawBanner(state);
    // The leaping fish draws last, so it is never hidden behind the banner.
    drawLastCatch(state);
    drawLedger(state);
    drawMessage(state);
    if (screen === SCREEN_SHOP) drawShop(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_DAYEND) drawDayEnd(state, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, shopRowAt };
}
