# How Corduroy was built

## Design (2026-12-21)

**Prompt:** read the Rogue Like Mountain Snow Cleaning idea in `other_game_ideas.md` and draft an end-to-end design, with
all work in a new dedicated sub-directory.

**Outcome:** `DESIGN_DOC.md` v0.1.

**Prompt:** "1. Yes snow cleaning means grooming ski runs 2. Real time 3. 2D. Everything else looks pretty good as a trial"

**Outcome:** decisions D2, D3 and D4 recorded.

## M0: The stripe (2026-12-21)

One green slope, the starter rig, blade, tiller, five-minute clock, inspection score, pausing map, synthesised engine and
tiller sound.

What changed along the way:
- **The blade was pointless at first.** With gentle moguls, tilling alone beat blading, because the blade filled up and
  slowed the rig. Moguls are now bigger, the tiller is fussier about level snow, and a loaded blade feathers snow out as it
  goes. The bot scores about 91% corduroy with the blade and 54% without. A test guards this.
- **Ribs follow the driven path.** Computing them from heading alone made swirls whenever the rig steered. Each cell now
  stores its position across the tiller.

Measured:
- Lawnmower bot, six seeds: 88–91 out of 100, 4 stars each, using the whole shift. Five stars needs 92.
- 60 fps on an Apple M4 for both the nursery slope and a Race Eve-sized one.

Not in M0, by design: setting time, weather, guests, bidding and upgrades. Not known: whether it's fun. That's the
question M0 exists to answer.

**Verdict:** "Yes, start M1".

## M1: The night (2026-12-24)

Setting time, seven kinds of weather with a fallible forecast, five guest crowds, lost property, midnight sledging, a slope
generator in three grades, steep pitches, and a planning bot. Bigger slopes come with a borrowed bigger cat until the
garage exists (M2).

What changed along the way:
- **Weather was a tax, not a decision.** In the first version the planning bot did no better than neat rows (37.7 against
  37.1 on blacks). Snow now falls only above a snow line, and blues and blacks have a main run that counts double.
- **Steep climbs were a dead stop.** They're now slow with the tools down and tolerable with them up.
- **Stars depend on the grade**, because a black can't be finished in one night.

Measured with bots:
- Blacks, ten seeds: planning 53.3, neat rows 46.3.
- Storm forecast for 01:00: the planner's share of early work above the snow line drops from 37% to 2%, and its score rises
  from 48.6 to 53.2.
- Greens and blues: planning is no better than neat rows (12 seeds: greens 76.7 against 78.5, blues 67.8 against 66.5).
- 60 fps on an Apple M4 for every grade, with snow falling and in fog.

Known gaps:
- Snow arriving after 04:00 can't be planned around: the top half is lost whatever you do.
- Slopes don't yet persist between nights, and a better slope doesn't yet draw a bigger crowd. Both need the winter (M2).
- Lost property is worth one inspection point each until there's money.

**Verdict:** "this working well but i honestly completely suck at this game, what is the trick to doing well?"

## Teaching the game (2026-12-24)

**Prompt:** "Yes, teach it"

**Outcome:** four lessons, a stripe guide, live warnings, a forecast tip before each night, a visible snow line, and a dawn
screen that says where every point went.

Checked by making bots follow the advice:
- Obeying the stripe guide earns 5 stars in lesson 1 and 4 in lesson 2. The first version led straight into a pylon, so
  the line now bows around obstacles.
- Planning beats neat rows on the slopes used in lesson 3 (73.6 against 65.2) and lesson 4 (77.3 against 73.4). Lesson 4
  uses a slope picked because the advice pays off there; on an average blue it gains only about a point.
