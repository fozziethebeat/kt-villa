# Corduroy: Roguelike Snow-Grooming Game Design Doc (v0.2)

> **Pitch.** You own one small, second-hand snowcat and the loan that came with
> it. Every evening you bid on a mountain. Every night you have until first
> chair to turn a wrecked ski slope into perfect corduroy, while the weather
> changes its mind and the guests leave surprises in the snow. Survive the
> winter, pick a strange way to spend the off-season, and come back with a
> bigger (or faster, or sillier) machine for the mountain nobody would let you
> touch in week one.

**Status:** accepted as a trial on 2026-12-21. M0 passed its feel test.
M1 is built and waiting for your verdict ([BUILD_LOG.md](BUILD_LOG.md)). Open decisions are
marked **⚖️** with the recommendation marked ★, and are collected in
[§13](#13-decisions-for-you).
All numbers are starting guesses until the balance bot (§10.4) has run.

"Corduroy" is the ribbed texture a groomer leaves behind. It's a working title:
a quick search found no snow game using it, but that isn't a trademark check.

## Contents
1. [From your idea to this design](#1-from-your-idea-to-this-design)
2. [Pillars](#2-pillars)
3. [Structure of a run](#3-structure-of-a-run)
4. [The night shift (core gameplay)](#4-the-night-shift-core-gameplay)
5. [Weather and guests](#5-weather-and-guests)
6. [Bidding and reputation](#6-bidding-and-reputation)
7. [The rig](#7-the-rig)
8. [Off-season](#8-off-season)
9. [Economy, failure and meta-progression](#9-economy-failure-and-meta-progression)
10. [Technology and verification](#10-technology-and-verification)
11. [Look, sound and tone](#11-look-sound-and-tone)
12. [Milestones](#12-milestones)
13. [Decisions for you](#13-decisions-for-you)
14. [Risks](#14-risks)
15. [Sources](#15-sources)

---

## 1. From your idea to this design

| Your note | Where it lands |
|---|---|
| One small snow cleaning machine, overnight, through the season | One rig, one contract a night, seven nights a winter (§3) |
| Make bids on which mountain | A short sealed-bid round each evening (§6) |
| Prove yourself on simple mountains first | Reputation decides which clients read your bid (§6.2) |
| Runs change with weather and guest mess | Weather fronts within a night; guest mess that depends on your own past work (§5) |
| Build out the rig to be easier or cooler | Parts with real trade-offs, plus "cool" parts that earn style (§7) |
| Fast and nimble, or big and beefy | One weight budget drives the whole build system (§7.1) |
| Off-season: farmer | A summer act that reuses the same grid and rig (§8.1) |
| Off-season: Australia, everything upside down | A second winter with three rules flipped (§8.2) |

"Snow cleaning" means **piste grooming** (decided, D4): smoothing, moving and
compacting snow rather than removing it.

**Where it sits.** The grooming games I found, such as Snowcat Simulator and
Ski Region Simulator, are straight simulators [1][2]. The gap is an arcade game
with a build and a run structure. The feel to borrow is *PowerWash Simulator*
(satisfying coverage), *Dome Keeper* (a clock that forces triage) and *FTL*
(one fragile vehicle you improve under pressure).

## 2. Pillars

1. **The stripe feels good.** Laying clean corduroy under headlights must be
   fun with no systems attached. If it isn't, the rest doesn't matter.
2. **You can't do it all.** The night is too short. Choosing what to leave is
   the skill.
3. **When matters as much as where.** Groom too early and snow buries it; too
   late and it never sets.
4. **Your rig is your run.** Two players at the same mountain should drive
   different lines because of what they bolted on.
5. **Deadpan, warm and a bit daft.** Serious machine, silly job.

## 3. Structure of a run

**A run is one trip through Winter 1 → off-season → Winter 2.** You keep the
same rig throughout.

| Scale | What happens | Length |
|---|---|---|
| **Night** | Bid → prep the rig → groom → dawn inspection → shop | ~7 min (5 driving) |
| **Winter 1** | 7 nights, greens to blues; loan payments after nights 3 and 7 | ~50 min |
| **Off-season** | Choose farm or Australia; 3 jobs | ~20 min |
| **Winter 2** | 7 nights, blues to blacks; night 7 is the finale | ~50 min |
| **Full run** | 17 jobs | ~2 hours, saved between nights |

Early runs should usually end in Winter 1, so a typical first loss costs under
an hour.

**Finale: Race Eve.** A championship is held on the hardest mountain in the
morning. The course is steep, a storm arrives mid-shift, and the TV crew has
parked on it. Pass inspection and the run is won.

> **⚖️ D1: What is a run?**
> ★ **A. Two winters and an off-season.** The off-season becomes the turning
> point and the rig has time to grow.
> **B. One winter (~50 min)**, with the off-season as a bonus between runs.
> Tighter, but upgrades reset just as the build gets interesting.
> **C. Endless seasons, no permadeath.** Closer to a cosy sim than a roguelike.

## 4. The night shift (core gameplay)

### 4.1 The view and controls
Top-down, drawn at a slight tilt, with the summit at the top of the screen.
Real time. Steer with WASD or arrows. **Space** lowers or lifts the blade,
**Shift** toggles the tiller, **E** uses the equipped gadget, **Tab** opens the
slope map, which pauses the clock so you can plan.

> **Decided (D2): real time with a pausing map.** The pleasure is tactile.
> Turn-based route planning (draw a path, watch it play) stays as the fallback
> if the M0 test in §12 fails.

### 4.2 The snow model
The slope is a grid of 0.5 m cells. Each cell stores four things:

| Field | Meaning | Changed by |
|---|---|---|
| **Depth** | How much snow is there | Snowfall, wind, blade |
| **Roughness** | Moguls, ruts, footprints | Guests; smoothed by the tiller |
| **Hardness** | Powder → packed → ice | Track weight, temperature |
| **Set timer** | Time since it was last tilled | Resets if disturbed |

Four verbs act on it:
- **Blade** pushes snow from high cells to low ones. It fills bare patches and
  cuts moguls, but a full blade slows you down.
- **Tiller** turns rough snow into corduroy. It can't bite into ice or flatten
  a big mogul without blading first.
- **Tracks** compact what you drive over and leave marks, so the tiller trails
  behind you and you need an exit route.
- **Gadget**: winch, blower, lights and so on (§7.2).

**Slope matters.** Pitch costs speed uphill and causes sideways slip when you
cross it. Too steep for your grip, and you need a run-up, a winch, or a route
from above.

### 4.3 The clock
A shift runs from 22:00 to 07:00 in five real minutes. Real tilled snow needs
hours to firm up; resorts quote roughly two to six [3]. In the game, corduroy
needs **two in-game hours** to set, about 67 seconds:

- **Set** corduroy scores full marks and resists light snow.
- **Unset** corduroy at dawn scores half.
- **Buried** corduroy, under fresh snow, must be tilled again.

So a storm due at 02:00 poses a real question: groom the base now and lose it,
or do the steep, sheltered parts first and race the clock afterwards?

### 4.4 Coverage: the central balance number
```
coverage ratio = (net width × speed × shift seconds) / slope area
```
Net width is tiller width minus 0.5 m of overlap. Above 1 you can groom
everything on paper; turns and re-dos eat roughly 15–20% of that.

| Slope | Area | Expected rig | Ratio | Feel |
|---|---|---|---|---|
| Green | 40 × 160 m | Starter, 31.5 m²/s | 1.48 | Finish with time to spare |
| Blue | 60 × 180 m | 40 m²/s | 1.11 | Just possible if tidy |
| Black | 70 × 240 m | 50 m²/s | 0.89 | Must choose what to skip |
| Race Eve | 80 × 300 m | 65 m²/s | 0.81 | Race line first, rest if you can |

Speeds are arcade speeds, far faster than a real groomer.

### 4.5 The main run (added in M1)
Blues and blacks have a busy **main run**, marked with yellow flags, that counts
double at inspection. Without it every patch was worth the same, so a planner
did no better than neat rows. It's the everyday version of Race Eve's race line.

### 4.6 Dawn inspection
The first chair glides over the slope and shows your work, then scores it:

| Part | Weight |
|---|---|
| Corduroy coverage (set = full, unset = half) | 50% |
| No bare patches, ice or big bumps | 25% |
| Promises made in the bid (§6.1) | 25% |

Until bidding exists (M2), corduroy counts 70% and surface 30%. Star thresholds
depend on the grade, since a black can't be finished.

This gives 0–5 stars, which set pay and reputation. Skiers then arrive and carve
it up, and that is tomorrow's mess.

### 4.7 Teaching (added after the first M1 playtest)
Playing M1 cold was too hard: every rule arrived at once, and nothing said why
points were lost. So:
- **Four lessons** add one idea each: stripes, setting, snow, and choosing what
  to skip. New players start there, and any lesson can be skipped.
- **A stripe guide** (G) marks the next stripe to lay.
- **Warnings** name a mistake once a night, as it happens.
- **The dawn screen** splits every lost point by cause and gives one tip.

A run's first nights (M2) should keep to calm greens for the same reason.

## 5. Weather and guests

### 5.1 Weather
Each night has three weather slots, drawn from a seeded front that also carries
over between nights. You see a forecast with a confidence level before bidding.

| Weather | Effect | Good answer |
|---|---|---|
| **Clear and cold** | Corduroy sets faster | Go for a perfect score |
| **Snowfall** | Buries work above the snow line, about halfway down | Do the bottom first, the top after |
| **Wind** | Piles drifts on the side it blows toward | Leave that side until last |
| **Thaw, then freeze** | Rough snow on the lower half turns to ice | Till the bottom before the freeze |
| **Fog** | Short view range | Lights, map, memory |

### 5.2 Guests
Each resort has a crowd that leaves its own mess:

| Crowd | Leaves behind |
|---|---|
| Beginners | Scraped ice at the base; lost gloves and poles |
| Experts | Mogul fields on the steeps |
| Park kids | Home-made kickers, sometimes worth keeping |
| Après crowd | Sledging at midnight, on your fresh corduroy |
| Influencers | Trampled ridgelines, a drone, one ring light |

Lost items can be collected and returned for tips, or jam the tiller if run over.

**The feedback loop:** a well-groomed resort draws a bigger crowd, so returning
there pays more and is messier. Slopes persist within a winter, so a corner you
skipped is worse next time.

### 5.3 Midnight events
About one a night, always with two reasonable responses. Examples: a stuck rival
asks for a tow (lose time, gain a favour); the snow gun is left running (free
snow, growing ice); a tanuki is asleep on your line.

## 6. Bidding and reputation

### 6.1 The bid
Three or four contracts are posted each evening. Each shows the slope, its
current mess, the forecast and the client's budget. For one of them you set:
1. **A price**, on a slider.
2. **Up to two promises**, such as "open by 06:00", "keep the terrain park" or
   "zero ice". Promises strengthen a bid and are scored at dawn.

Rivals bid too. You see your odds as *long shot / even / likely*, which depend
on price, promises and reputation. Three rivals recur, each with a readable
habit: one undercuts, one overpromises, and one only wants prestige jobs.

If you lose, you may bid once more on what's left. Lose again and you clear the
**hotel car park**: small, dull, always available, never enough to cover the
loan. The round should take under 45 seconds.

### 6.2 Proving yourself

| Reputation | Who reads your bid |
|---|---|
| 0 | Village nursery slopes (green) |
| 10 | Family resorts (blue) |
| 25 | Big mountains (black) |
| 40 | The championship committee (Race Eve) |

A job pays 0–5 reputation, one per star; a broken promise costs 2. Clients also
remember you: two good nights at one resort makes you their regular, with better
odds there. Reputation resets each run, so every run climbs from the nursery
slopes, but §9.3 lets experienced players climb faster.

If Race Eve is out of reach by the last night, you get an ordinary black slope.
You survive the run without winning it.

## 7. The rig

### 7.1 Weight is the build
Every part has weight, and weight pulls in both directions:

| | **Nimble** | **Starter** | **Beefy** |
|---|---|---|---|
| Tiller width | 3 m | 4 m | 6.5 m |
| Speed | 13 m/s | 9 m/s | 6 m/s |
| Net coverage | 32.5 m²/s | 31.5 m²/s | 36 m²/s |
| Good at | Tight runs, late storms, detours | Nothing yet | Deep snow, moguls, breaking ice |
| Bad at | Big drifts, ice | — | Turning, steep pitches, fuel |

The totals are close on purpose: a build should change *how* you drive more than
how much you cover. At either extreme you gain a trait:
- **Featherweight:** your tracks no longer spoil set corduroy.
- **Steamroller:** driving over ice breaks it.

Staying in the middle keeps an extra gadget slot, so a balanced build is a real
choice too.

### 7.2 Slots and parts
Six slots: **engine, tracks, blade, tiller, cab, gadget** (two gadget slots for
middleweights). The first full version has about 24 parts. A sample:

| Part | Slot | Effect | Catch |
|---|---|---|---|
| Kei-truck engine | Engine | Light, quick to accelerate | Stalls with a full blade |
| Marine diesel | Engine | Pushes anything | Heavy and thirsty |
| Wide tracks | Tracks | Float on powder, compact evenly | Slow turns |
| Studded tracks | Tracks | Grip on ice and steeps | Scar finished corduroy |
| U-blade | Blade | Carries twice the snow | Blocks some of the view |
| Folding wing tiller | Tiller | Extra 2 m on demand | Snags on trees |
| Winch | Gadget | Climb any pitch from an anchor | Cable limits your route |
| Snow blower | Gadget | Throws snow onto bare patches | Slow |
| Second-hand robot mower | Gadget | Grooms a small area alone | Easily confused |
| Disco lights | Cab | Style bonus; attracts the après crowd | Attracts the après crowd |
| Karaoke radio | Cab | A clean streak builds a speed boost | Breaks on a bump |

**Cool parts matter.** Style is a small tip multiplier earned from lights,
paint, patterns and clean streaks. It's a viable but risky money build.

### 7.3 Getting parts
After each job the garage offers three parts; buy any you can afford, or pay to
reroll. Black slopes and events offer rarer parts. Replaced parts sell for half.
Building toward something takes about 4–5 parts per winter.

## 8. Off-season

Survive Winter 1 and two envelopes arrive. Both acts reuse the snow grid, the
rig and the weather system, which keeps them affordable to build.

### 8.1 Stay and farm (steady)
The snow is gone, and there's a farm under the piste. The tiller tills, the
blade shifts soil, and hot weather replaces storms.

- **Three jobs:** plough and sow; irrigate through a heatwave; harvest before a
  thunderstorm.
- **How it differs:** it's daytime, and crops are obstacles you *mustn't* drive
  over. Beefy rigs plough well; nimble ones work between the rows.
- **Reward:** reliable money and one **harvest perk** for Winter 2, such as
  canola biodiesel (cheaper fuel) or pickles for every client (better odds).

### 8.2 Go down under (risky)
It's winter in Australia. Your regular Aussie guests insist you'll love it.
Three rules flip:

1. **The mountain is upside down.** The map is drawn summit-at-the-bottom.
   Steering stays relative to the screen, so it disorients without fighting you.
2. **Snow is scarce.** At home there's too much; here you hoard it, catching
   drifts and moving every scrap onto one thin white ribbon.
3. **Bidding is backwards.** Clients pitch to you, and *you* pick from their
   promises.

**You can't understand anyone.** Contracts arrive in dense slang, with key terms
unexplained. Each job teaches a few words, which stay in your phrasebook across
runs, so repeat visits get easier. The joke is on your bewildered groomer, never
on the locals, and a wrong guess is funny rather than run-ending.

- **Hazards:** wombat burrows, kangaroos at dusk, sudden rain.
- **Reward:** rare parts found nowhere else, but poor scores can leave you
  starting Winter 2 broke.

## 9. Economy, failure and meta-progression

### 9.1 Money (first-pass numbers)

| | Winter 1, nights 1–3 | Winter 1, nights 4–7 |
|---|---|---|
| Typical contract | ¥40k | ¥75k |
| Pay after average grade (85%) | ¥34k | ¥64k |
| Fuel and repairs | ¥8k | ¥14k |
| **Net per night** | **¥26k** | **¥50k** |
| Loan payment at the end | ¥40k | ¥90k |

You start with ¥30k and parts cost ¥30–80k. That leaves about ¥68k after night 3
(two cheap parts) and around ¥118k after night 7 (two or three more). Winter 2
raises contracts, payments and part prices together.

### 9.2 How a run ends
- **Missed payment:** the bank gives one warning and adds the shortfall to the
  next bill. Miss again and the rig is repossessed.
- **Breakdown:** hitting rocks, trees and buried junk damages the rig. At zero
  the shift ends early and you're graded on what's done. You pay for repairs,
  so damage kills through the wallet, not instantly.
- **Bad nights don't end a run by themselves.** They cost pay and reputation.

### 9.3 What carries over
Unlocks add **options, not raw power**, so a win is always earned in the run:
- **Logbook:** goals such as "finish a black with no blade" unlock new parts.
- **Starting rigs:** a tiny ex-farm crawler, a retired resort giant, and others.
- **Letter of introduction:** after your first win, start with 10 reputation and
  a higher loan.
- **Phrasebook** (§8.2) and paint jobs.
- **Ice levels:** stacking difficulty modifiers after a win.

## 10. Technology and verification

### 10.1 Stack
**Phaser 4 + TypeScript + Vite**, with Vitest and Playwright, as in
[cozy-hakuba-cc](../cozy-hakuba-cc/DESIGN_DOC.md). It's a proven loop here:
Claude can play it in a browser, and it drops into the portfolio as a static
build.

> **Decided (D3): 2D in Phaser,** with lighting computed from snow depth. The
> simulation is kept separate from rendering all the same.

### 10.2 Everything stays in this directory
```
games/corduroy-cc/
  DESIGN_DOC.md        # this file
  BUILD_LOG.md         # prompts, decisions and outcomes, from M0
  content/             # JSON: tuning, slopes, parts, weather, clients, events, slang
  src/sim/             # Pure TypeScript rules, no Phaser
    snow/              #   grid, blade, tiller, setting, weather effects
    rig/  bidding/  run/  offseason/
    bots/              #   headless players for balance
  src/scenes/          # Phaser: Bid, Garage, Shift, Dawn, OffSeason, Title
  src/render/          # Snow surface, headlights, particles
  src/debug/api.ts     # window.__corduroy
  tests/unit/  tests/e2e/
```
It's its own npm package and imports nothing from its siblings. Small helpers
such as the seeded RNG get copied in. The dev server uses port **5174**, since
cozy-hakuba uses 5173. The `-cc` suffix matches the portfolio's build-system
naming, so a later release is `--game corduroy --system cc`.

### 10.3 Simulation rules
- **Fixed 60 Hz step, seeded RNG.** The same seed and inputs give the same dawn
  score, so any night can be replayed as a test.
- **Typed arrays for the grid.** Race Eve is 160 × 600 = 96,000 cells. Only cells
  near the rig update every step; weather sweeps the rest in slices.
- **The renderer only reads** simulation state. Only changed tiles are redrawn.
- **Saves** happen between nights: run state, seed and slope grids, in browser
  storage.

### 10.4 How Claude checks it before you play
1. **Unit tests:** blading conserves snow, setting and burying work, bids
   resolve correctly, and every generated slope is reachable.
2. **Driver bots:** a *lawnmower* bot drives neat rows; a *triage* bot heads for
   the most valuable reachable patch. Triage should clearly win on blacks. If it
   doesn't, pillar 2 has failed.
3. **Run bots:** hundreds of headless runs each for nimble, middle and beefy
   builds. Target: win rates within 10 points of each other, and no part in more
   than 60% of wins.
4. **Real play:** driving in the browser, with screenshots of every screen and
   weather type, and a frame-rate check on the largest slope.

Bots can measure balance, not fun. **You're the judge of feel.**

## 11. Look, sound and tone

- **Look:** deep blue night, warm headlight cones, crisp ribbed snow that catches
  the light. Finished corduroy should be readable at a glance. The colour shifts
  toward pink as dawn approaches, doubling as a clock.
- **Readability:** snow states differ by texture as well as colour. Headlights
  limit detail, never the slope's outline.
- **Setting:** a fictional valley in the Japanese Alps, so it can share a world
  with Cozy Hakuba without depending on it.
- **Sound:** engine note tied to load, tiller hum that turns smooth when the
  line is clean, muffled snow.
- **Music:** a late-night radio station in the cab, with a sleepy DJ who also
  reads the forecast. I'd carry over your Cozy Hakuba rules: original,
  hand-composed, no AI-generated music.
- **Comfort options:** adjustable shift length, screen-shake off, remappable
  keys, and an unflipped map for Australia.

## 12. Milestones

Each milestone is playable and only needs to be good enough to prove its idea.

| Milestone | Scope | Done when |
|---|---|---|
| **M0 The stripe** ✅ | One green slope, starter rig, blade, tiller, coverage score, five-minute clock. Grey-box art | **You want to do a second slope** with nothing to unlock. If not, rework the feel or switch to turn-based (D2) before going on |
| **M1 The night** (built, awaiting verdict) | Full snow model, setting, all weather, guest mess, slope generator, dawn inspection, driver bots | Triage bot beats lawnmower on blacks; a forecast changes your route |
| **M2 The winter** | Bidding, rivals, reputation, loan, garage, 12 parts, saves, win and loss | A complete 7-night run; nimble and beefy feel different to you |
| **M3 The off-season** | Farm and Australia, three jobs each | Both are finishable, and the choice isn't obvious |
| **M4 The full run** | Winter 2, Race Eve, 24 parts, events, logbook, ice levels | Run-bot targets in §10.4 are met |
| **M5 Polish** | Art pass, radio, sound, comfort options, portfolio release | Playable from the portfolio site |

**If scope has to shrink:** M0–M2 is already a complete small game. In M3, build
Australia first. It reuses grooming directly and is the more distinctive joke;
farming needs crops and new rules.

## 13. Decisions for you

| # | Question | Recommendation | Needed by |
|---|---|---|---|
| D1 | What is a run? (§3) | Two winters and an off-season | M2 |
| D2 | Real time or turn-based? (§4.1) | ✅ **Real time** with a pausing map | Decided 2026-12-21 |
| D3 | 2D or 3D? (§10.1) | ✅ **2D** in Phaser | Decided 2026-12-21 |
| D4 | Is "snow cleaning" piste grooming? (§1) | ✅ **Yes** | Decided 2026-12-21 |
| D5 | Setting (§11) | Fictional Japanese Alps valley | M1 |
| D6 | Title and directory name | *Corduroy*, `corduroy-cc` | Before release |

## 14. Risks

| Risk | Response |
|---|---|
| Grooming becomes a chore by night 10 | M0 tests the feel first; each night has a different problem; shift length is tunable |
| Weight has one best answer | Run bots compare builds from M2 on; slopes favour different shapes |
| Setting, burying and ice are too much at once | Introduce them one at a time over the first three nights |
| Bidding feels like paperwork | 45-second target, one slider, two promises |
| The off-season is two extra games | Same grid, rig and weather; built after the winter works; can be cut |
| Snow is slow to simulate or draw | Test a Race Eve-sized grid in M0, before content depends on it |

## 15. Sources

Checked through search summaries on 2026-12-21, not read in full. Comparisons to
other games in §1 come from general knowledge.

1. [Snowcat Simulator](https://store.steampowered.com/app/273860/Snowcat_Simulator/) (Steam)
2. [Ski Region Simulator Gold Edition](https://store.steampowered.com/app/270950/Ski_Region_Simulator__Gold_Edition) (Steam)
3. Grooming practice and set-up times, from a search across several pages; the
   summary didn't say which one gave the two-to-six-hour figure. Useful starting
   points: [WSL piste preparation guide](https://www.wsl.ch/fileadmin/user_upload/WSL/Publikationen/Sonderformate/pdf/Pistenpaeperation_EN_web_index.pdf),
   [The science of ski grooming](https://www.popsci.com/environment/the-science-of-ski-grooming/)
