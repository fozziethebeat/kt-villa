# Development Log: *Cozy Hakuba — Van Life & Village Restoration*

This document records the complete chronological sequence of prompts, design proposals, architectural decisions, and implementation milestones that shaped **Cozy Hakuba**.

---

## Milestone 1: Initial Concept, Genre Investigation & Game Design Proposal

### User Prompt 1
> Pivot from an exploratory turn-based jRPG about moving to Hakuba into a **Cozy game** modeled after *Spiritfarer* and *Cozy Grove: Camp Spirit*. Modern-day setting: moving from Tokyo to Hakuba to restore the village to thriving year-round status while building a **Van Life mobile business**.
> - Core mechanics: step-by-step regional expansion, modular Van Life business progression, playful Tokyo personality selection (default female protagonist with gender selection), zero-combat challenges (fetch, creation, puzzle mini-games), and cycling **Winter (easy)** ↔ **Green (harder test)** seasons.
> - Map onto **10 Hakuba sub-regions** (Train Station, Snow Peak Land Station, Happo-One Bus Terminal, Echoland, Hakuba 47, Goryu, Iwatake, Tsugaike, Oide, Lake Aokiko).
> - Recommend the best engine for autonomous implementation + visual playtesting, and propose a progressive asset strategy where test assets visually explain their purpose.

### Proposal Made ([`game_design_proposal.md`](file:///Users/fozziethebeat/.gemini/antigravity/brain/4d097d3a-9c8b-4105-8c0a-c648af17d488/game_design_proposal.md))
- **Genre Benchmark Analysis:** Synthesized mechanics from *Cozy Grove: Camp Spirit* (radial color-wake restoration), *Spiritfarer* (cutaway interior grid + tactile crafting), *Fruitbus* / *Outbound* (dual-role camper van as home & storefront), *A Short Hike* (alpine connectivity), and *Dave the Diver* / *Moonlighter* (explore-then-serve daily loop).
- **10-Region Hakuba Valley Progression Map:** Mapped Stewards, winter hooks, Green Season pivots, and signature puzzles across all 10 sub-regions in a 3-phase roadmap:
  - **Phase 1:** Regions 1–3 (Hakuba Train Station, Snow Peak Land Station, Happo-One Bus Terminal)
  - **Phase 2:** Regions 4–7 (Echoland Street, Hakuba Iwatake, Hakuba Goryu, Hakuba 47) + Tier 2 4WD Van
  - **Phase 3:** Regions 8–10 (Tsugaike Kogen, Oide Suspension Bridge, Lake Aokiko) + Tier 3 Solar Van & Four-Season Harmony endgame
- **Open Decisions Presented:**
  1. **Engine Choice:** Option A (**TypeScript + Vite + Phaser 3 / HTML5 Canvas + UI Overlay**) vs. Option B (Godot 4.7 via MCP).
  2. **Van Business Focus:** Mix-and-Match Modular Grid vs. single locked business class.
  3. **Season Cycle Pacing:** 5–7 days per season with a 1-day Shoulder Prep Day.

---

## Milestone 2: Design Approval & Phase 1 Vertical Slice

### User Prompt 2
> Approved all three decisions:
> 1. Adopt **Option A** (TypeScript + Vite + Phaser 3).
> 2. Adopt the **Mix-and-Match Modular Van Grid**.
> 3. Test a **5-to-7 day cycle per season** (implemented as 5 active days + Day 6 Shoulder Prep Day).
> Update the design and begin **Phase 1**.

### Implementation & Verification
- Scaffolded the TypeScript + Vite + Phaser 3 project (`src/state/types.ts`, `src/state/content.ts`, `src/state/store.ts`, `src/scenes/OverworldScene.ts`, `src/ui/uiController.ts`).
- Built Character/Personality creation (4 Tokyo archetypes), the radial *Cozy Grove*-style color-wake overworld for Regions 1–3, the Tier 1 Kei Van `4×3` cutaway grid, initial service mini-game, and Winter ↔ Green seasonality cycling.
- Verified with an automated Playwright visual playtest (`scripts/playtest.mjs`) capturing 8 verification screenshots.

---

## Milestone 3: Complete Visual & UI Revamp ("Shinshu Travel Zine & Gouache Diorama")

### User Prompt 3
> Revamp the demo UI—the dark interface felt ugly and cluttered with too much text, distracting from gameplay. Design a creative new visual style that matches Hakuba and appeals to a **mid-20s Japanese woman**.

### Proposal & Redesign Executed
- **New Art Direction:** *"Shinshu Travel Zine & Gouache Diorama"* inspired by *Yuru Camp*, *OZ magazine* / *BRUTUS* travel booklets, and *Unpacking*.
- **Palette & Typography:** Replaced the dark navy UI with warm *washi* cream (`#FAF5EB`), linen (`#F2EAD9`), espresso ink (`#2E2723`), terracotta (`#D86442`), matcha sage (`#4D7C5B`), and Hakuba powder blue (`#5A8FB8`).
- **De-Cluttered World (`src/art/hakubaArt.ts`, `src/scenes/OverworldScene.ts`):** Removed all floating multi-line text rectangles on the canvas and replaced them with custom Canvas2D gouache sprites (Yuki with seasonal winter beanie / summer straw hat, Stewards with compact icon thought bubbles, sparkling forage bundles, wooden signposts, steaming *Ashiyu* footbath, crackling *Takibi* campfire, and retro cream-and-sage Kei Camper Van).
- **Editorial Modals:** Redesigned Character Creation into an **Oito Line Boarding Pass (`東京 → 白馬`)** with live SVG portrait, and framed the **Camper Van Studio** inside a retro camper cabin cross-section with fairy lights and custom SVG module illustrations.
- **Minimal HUD:** Slim top ribbon (6-dot season indicator, region stamp, vitality pill, yen, stamina) + single-row bottom dock (3 clickable quest stamp chips + 4 pill buttons).

---

## Milestone 4: Live Playtest Check

### User Prompt 4
> *"lets test the game again"*

### Action & Outcome
- Reinstalled arm64 Rollup dependencies cleanly, started the Vite dev server on `http://127.0.0.1:5173/`, and ran a live browser playtest verifying character selection, overworld rendering, Van Studio module installation, service shift payout, and Valley Map guidebook.

---

## Milestone 5: Upgrading Mini-Puzzles Beyond Trivial Stubs

### User Prompt 5
> *"okay this is a much more playable demo game. Lets first work on making the individual mini puzzles more enjoyable. Right now pretty much all of them are too trivial and boring so we want to prototype more realistic puzzles that have a small spark of joy. Build out new candidate mini puzzles replacing the rudimentary examples setup so far."*

### Proposal & Implementation (`src/puzzles/miniPuzzles.ts`)
Replaced all 3 regional puzzles and the service mini-game with tactile, interactive prototypes:
1. **Hakuba Train Station — 4×4 Thermal Hot-Spring Conduit Flow (`mountOnsenPipePuzzle`):** Rotating ceramic pipe grid around river stones with real-time BFS turquoise water propagation and an optional golden **✨ Mineral Valve** bonus (`+¥80`).
2. **Snow Peak Land Station — *Takibi* Wood-Stacking & Bamboo Blowpipe (`mountTakibiFirepitPuzzle`):** 2-stage campfire craft: stack 4 firewood layers in proper airy *igeta* order on an SVG firepit, then press-and-hold the *fuki-dake* blowpipe to hold ember heat inside the warm amber flame zone (`45%–78%`).
3. **Happo-One Bus Terminal — Alpine Shuttle Dispatch Logic Board (`mountShuttleLogicPuzzle`):** 4 sticky-note deduction clues paired with wooden flip-board departure tiles (`08:00`, `09:30`, `11:00` + 3 Hakuba routes) that dynamically turn matcha green with `✓` as clues are satisfied.
4. **Pop-Up Window Service Counter (`mountPopUpServiceMiniGame`):** Upgraded to seasonal travelers stepping up with speech-bubble cravings and a hold-and-release craft fill gauge.

---

## Milestone 6: Explicit Camper Van Studio Build Mechanics & Shelf Scroll Fix

### User Prompt 6
> *"I don't understand the mechanics of the camper van studio. I see the various gear and cozy shelf stuff but what's the purpose of buying them and putting them in the van? Are they meant to improve the performance of the service window? Lets make this more explicit such that each item has some obvious impact on how the service window works such as improving the number of customers, the payment from each customer, the ease of the serving minigame, or other creative twists as this is meant to be a core part of the build mechanic."*

### Proposal & Implementation (`src/state/store.ts`, `src/state/content.ts`, `src/puzzles/miniPuzzles.ts`, `src/ui/uiController.ts`)
- Built `computeVanBuildSummary()` and wired **every single van module** directly into the Service Window:
  - **Live 4-Stat Build Bar:** `👥 Guests / shift`, `🎯 Perfect Zone %`, `🐢 Pour Speed %`, and `💰 Est. Shift`, plus an **Active Perks** pill strip and live **Menu**.
  - **Explicit Effect Badges on Every Shelf Item:** Business stations unlock actual orders; **Futon** widens the Perfect Zone `+8%`; **Wood Stove** adds `+2 Winter Guests` and slows the gauge `-15%`; **Herb Rack** slows the gauge `-20%`; **Woodblock Press** adds `+¥90 / Every Guest`; **Espresso + Oyaki** triggers the `☕+🥟 Morning Combo (+¥100/guest)`; **Mochi the Shiba Inu** grants `+25% Perfect Tips` and **1 Free Perfect** auto-forgiveness twist!

### User Prompt 7
> *"great, now another small fix to picking items in the shelf. When i click something towards the bottom the scroll even scrolls back to the top and makes it hard to see which item i've selected. Fix this, we want it to work more intuitively."*

### Fix Applied
- Changed shelf selection to toggle `.selected` in-place without rebuilding the modal DOM, added a pinned **"Selected: ... — tap any + slot"** banner above the shelf, and preserved `scrollTop` across install/remove re-renders.

---

## Milestone 7: Phase 2 — Mid-Valley Expansion (Regions 4–7 & Tier 2 4WD Van)

### User Prompt 8
> *"Much cleaner, lets now go onto the next milestone"*

### Implementation (`src/puzzles/phase2Puzzles.ts`, `src/state/content.ts`, `src/scenes/OverworldScene.ts`)
- Added **4 new playable sub-regions** with custom gouache landmarks, Stewards, forage items, Green Pivots, and **4 new mini-puzzles**:
  - **#4 Echoland Street (`mountEcholandLanternPuzzle`):** 5-lantern neighbor-toggle circuit.
  - **#5 Hakuba Iwatake (`mountIwatakeTrailPuzzle`):** 4-segment Mountain Flow Trail grading puzzle.
  - **#6 Hakuba Goryu (`mountGoryuBotanicalPuzzle`):** 3×4 Alpine Flora & Starlight pair-matching board.
  - **#7 Hakuba 47 (`mountHakuba47PizzaPuzzle`):** 2-stage wood-fired Shinshu pizza toppings + stone-oven crispness pull.
- Gated steeper mountain resorts (#5–#7) behind upgrading to the **Tier 2 Retro 4WD Overland Van (`6×3` grid + pop-up roof tent)**, and added 3 new Phase 2 modules (**🥐 Summit Croissant Case**, **🍕 Wood-Fired Pizza Oven**, **🎵 Acoustic Vinyl Lounge**).

---

## Milestone 8: Phase 3 — High Alpine Sanctuary & Four-Season Harmony (Regions 8–10)

### User Prompt 9
> *"Begin phase 3"*

### Implementation (`src/puzzles/phase3Puzzles.ts`, `src/state/store.ts`, `index.html`) — Commit `7acf5fa7`
- Added the final **3 playable sub-regions** completing all 10 Hakuba regions:
  - **#8 Tsugaike Kogen (`mountTsugaikeBoardwalkPuzzle`):** 4-span Mizubasho Boardwalk cedar joinery puzzle.
  - **#9 Oide Suspension Bridge & Jump Stadium (`mountOideSobaFramePuzzle`):** 2-stage Shinshu soba slicing rhythm + postcard viewfinder framing puzzle.
  - **#10 Lake Aokiko (`mountAokikoFireflyPuzzle`):** 4-buoy Firefly Lantern Reflection guidance puzzle, gated behind the **Tier 3 Silent Solar Overland Coach (`6×4` grid + rooftop solar array)**.
- Added 2 endgame modules (**🍵 Silent Solar Matcha & Tea Bar**, **🛶 Crystal Kayak & Firefly Rack**) and the **🏆 Four-Season Harmony Celebration** endgame modal (`dialog-harmony`).

---

## Milestone 9: Original Multi-Sampled Japanese Indie Rock / Dream-Pop Soundtrack

### User Prompt 10
> Add background music in the genre of **Flower Flower**, **Hitsujibungaku**, **Kinoko Teikoku**, **Tiny Yawn**, **Gestalt Girl**, and **Mass of the Fermenting Dregs**—**no AI-generated music**, built by directly operating a synthesizer, MIDI, or sampling, utilizing existing instrument sample libraries in sibling directory `../sample-sources`. Come up with a plan first.

### Proposal Made ([`music_design_plan.md`](file:///Users/fozziethebeat/.gemini/antigravity/brain/4d097d3a-9c8b-4105-8c0a-c648af17d488/music_design_plan.md))
- Inspected the 4 SFZ libraries in `../sample-sources/` (`EGuitarFSBS-clean`, `EGuitarFSBS-jazz`, `Growlybass`, `Gogodze_Phu_vol_II`).
- Proposed **Option A (Live Multi-Sampled Web Audio Band Engine + Shoegaze FX Rack)** using ~28 curated `.m4a` samples converted via macOS `afconvert`, driven by a lookahead TypeScript MIDI sequencer with dynamic **Sleepy → Awakened** layer blooming and **Winter ↔ Green** suites, vs. Option B (offline pre-rendered static loops).

### User Prompt 11
> 1. Approved **Option A** (Live Multi-Sampled Web Audio Band Engine).
> 2. Approved bundling curated `.m4a` samples + license attribution.
> 3. Start with background music only (leave room for more compositions later).

### Implementation (`scripts/prepare-samples.mjs`, `src/audio/fxRack.ts`, `src/audio/suites.ts`, `src/audio/musicEngine.ts`) — Commit `904085a3`
- Converted **28 real recorded studio samples** (`3.90 MB`) into `public/audio/samples/` with licenses in `public/audio/LICENSES.txt`.
- Built `ShoegazeFXRack` with stereo chorus LFO, dotted-eighth warm tape delay, 2.7s generated hall reverb (`ConvolverNode`), Van Interior low-pass muffle filter, and master bus glue compression.
- Composed two original 8-bar adaptive indie suites:
  - **❄️ *Shirouma Snowfall*** (D Major / B Minor · 96 BPM)
  - **🌱 *Hakuba Breeze*** (E Major / C# Minor · 108 BPM)
- Added a minimal `🎵` Music toggle & active track indicator pill in the top-right HUD and verified all 28 samples return HTTP 200 and decode cleanly live in the browser.
