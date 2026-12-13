# BRIEF — Make the best fishing game (best-fishing-game-20261213-1200)

- Prize: $100 FREE (entryFeePayers 0, entryFeeUsd null), 50 paid places, 1st $20.
- Window: opens Sun 13 Dec 19:00 WIB, closes Mon 14 Dec 19:00 WIB (24 h).
- Mode: LAST submission counts. Day cap 10/day, 20 total. Blind rounds: 4 rounds
  (01:00, 07:00, 13:00, 19:00 WIB); nothing judged on submit, no live rank until
  a round publishes. Submit early to be judged in round 1 (cutoff 01:00 WIB).
- Judge: AI pairwise, z-ai/glm-5.3-flash, screenshots contact sheet + source outline.
  The judge sees the game mostly through the screenshots.
- Gate: main.ts runs twice, same bytes; game/ ≤993 files, 48 MiB; 3–4 screenshots
  ≤256 KiB, long side ≤1280, short side ≥480; dossier byte-identical to buildDossier.

## Judge criteria (most important first)

1. A complete fishing game, shown in screenshots of the game itself: water, a line,
   a fish on the end of it, a catch that is counted, and a log or a shop that shows
   what the day was worth. An entry that is not a playable game loses to one that is.
2. Fun and depth: spots and times that matter, gear that changes the cast, and a
   catch that needs reading rather than mashing.
3. Feel and polish: a bite that reads in the frame, tension in the line, and a catch
   that lands with a weight you can see.
4. Look and originality: water and sky that carry the mood, fish that look like their
   species, and an interface that stays out of the water. Original, not a copy.
5. Structure: the outline shows the game's own source split into files with one
   clear job each, named for what they do.

## Entry: Sunlit Pier — Dawn-to-Dusk Fishing

- Bright daylight lake: sky + water + pier + angler, fish visible swimming.
- 3 spots (Sunny Pier, Reed Beds, Deep Rock) × 4 day phases (dawn/morning/noon/dusk),
  5 species (Bluegill, Yellow Perch, Channel Catfish, Largemouth Bass, Golden Koi).
- Cast where the fish are (mouse aim, rod reach), nibbles then a real bite (bobber
  plunge, 1.1 s window), fight with a tension meter (reel in the green, ease off in
  the red; slack lets the fish off; snap at full tension), fish stamina, catch arcs
  out with weight + coins.
- Day's Ledger panel (right): every catch counted (species, kg, coins), day's worth,
  creel count; tackle shop (B) with 3 rods + 3 baits; day ends at dusk with a full
  summary; coins and tackle carry to the next day.
- Screenshots: 1-cast (live bobber + fish + ledger), 2-fight (tension meter, hooked
  perch), 3-catch (banner + leaping fish + ledger entry), 4-ledger (dusk gameplay at 17:54,
  ledger full: 13 catches, 139 coins).

## Lessons applied

- Soccer (12 Dec): subject readable first — the cover is live gameplay, bright, the
  line + bobber + fish visible at once, no title modal.
- Maze audit (13 Dec 05:36): no structural darkness hiding the subject; no generic
  theme — distinct daylight pier identity + descriptive title.
- Mock judge is optimistic (maze 4.0/5 → 36.83%): treat the mock score as a defect
  check, not proof of prize zone.

## Screenshot fixes after mock judging (13 Dec ~20:40 WIB)

Hermes/OpenRouter Ember mock judge (5/5 scored, mean 3.2, no FATAL) flagged two concrete,
screenshot-visible defects, both confirmed by viewing the frames:
- Catch banner occluded: the leaping fish crossed the banner text ("+6 coins" unreadable).
  Fix: banner moved up into the sky band (y 120), leap arc 200 -> 150 px and clamped so
  the fish never rises above y 200.
- Cloned fish: at Sunny Pier at dawn only perch could spawn as swimmers, so shots 1-3
  showed identical yellow perch. Fix: ambient swimmers now use a lake-wide rarity mix
  (pickAmbientSpecies); the bite species still comes from the spot table, so catch logic
  is untouched and the seeded RNG stream stays in sync (playtest numbers unchanged).
- Fight frame: hooked fish drawn 1.5x so the line's end is unambiguous; the rod now bends
  toward the fish during a fight.
- Ledger frame: the day-end modal covered most of the water. The shot now stops in the
  last seconds of dusk (t >= 238) with the ledger full, so the frame shows the day's worth
  and the lake at once. The day-end panel itself is unchanged in the game.
