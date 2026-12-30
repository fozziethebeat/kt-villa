import { GRADES, KINDS, RIGS, TUNING, WEATHER } from './content';
import { makeRng } from './rng';
import { generateSlope, rowAt } from './slope';
import { Cause, createSnow, forRect, valueNoise, type Snow } from './snow';
import { generateWeather, slotIndex } from './weather';
import type { GradeId, LostItem, RigConfig, RigState, Score, ShiftInput, Slope, Weather } from './types';

export const STEP = 1 / 60;
/** Weather sweeps the whole grid once every this many steps, a slice at a time. */
const SWEEP = 30;

export interface Sledge { x: number; y: number; delay: number }

export interface Shift {
  slope: Slope; rigCfg: RigConfig; seed: number; rules: Rules;
  snow: Snow; items: LostItem[]; rig: RigState;
  weather: Weather;
  /** Runs faster in cold, slower in a thaw. Corduroy is set once this passes tilledAt + setSeconds. */
  cureClock: number;
  /** How wet the lower slope is, 0..1. */
  wet: number;
  /** Real seconds since the shift began. */
  time: number;
  done: boolean;
  /** Metres of unbroken clean corduroy. */
  streak: number; bestStreak: number;
  /** Mean quality being laid right now, 0..1. */
  laying: number;
  /** Impact speed of a collision this step, else 0. */
  bump: number;
  sledges: Sledge[]; sledgeTime: number; sledgeSide: string;
  /** Newest last; the scene shows these. */
  news: { time: number; text: string }[];
  driftNoise: Float32Array;
  sweptAt: Float32Array;
  tick: number;
}

/** Lessons switch rules on one at a time. */
export interface Rules { setting: boolean; items: boolean }
export interface ShiftOptions { grade: GradeId; seed: number; weather?: Weather; rig?: RigConfig; rules?: Rules }

export function createShift({ grade, seed, weather, rig, rules = { setting: true, items: true } }: ShiftOptions): Shift {
  const slope = generateSlope(grade, seed);
  const rigCfg = rig ?? RIGS[GRADES[grade].rig];
  const { snow, items } = createSnow(slope);
  const rng = makeRng(seed * 31 + 3);
  const bottom = slope.rows - 1;
  const side = rng() < 0.5 ? 0.3 : 0.7;
  const [from, to] = TUNING.sledgeAt;
  return {
    slope, rigCfg, seed, rules, snow, items: rules.items ? items : [], weather: weather ?? generateWeather(seed),
    rig: {
      x: slope.left[bottom - Math.round(slope.margin / snow.cell)] + rigCfg.tillerWidth / 2, y: slope.height - 4,
      heading: -Math.PI / 2, speed: 0, bladeDown: true, tillerDown: true, load: 0, jam: 0,
    },
    cureClock: 0, wet: 0, time: 0, done: false, streak: 0, bestStreak: 0, laying: 0, bump: 0,
    sledges: [], sledgeTime: slope.crowds.includes('apres') ? from + rng() * (to - from) : Infinity,
    sledgeSide: side < 0.5 ? 'left' : 'right',
    news: [], driftNoise: valueNoise(rng, slope.cols, slope.rows, 16, 40),
    sweptAt: new Float32Array(slope.rows), tick: 0,
  };
}

export const currentWeather = (s: Shift) => s.weather.slots[slotIndex(s.time)];
const tell = (s: Shift, text: string) => { s.news.push({ time: s.time, text }); };

/** Top speed forward right now, given tools, load, new snow and pitch. */
export function topSpeed(shift: Shift): number {
  const { rig, rigCfg: k, slope, snow } = shift;
  const pitch = slope.pitch[rowAt(slope, rig.y)];
  const tools = (rig.bladeDown ? 0.5 : 0) + (rig.tillerDown ? 0.5 : 0);
  let v = k.maxSpeed;
  v *= 1 - (rig.bladeDown ? k.bladeDrag : 0) - (rig.tillerDown ? k.tillerDrag : 0);
  v *= 1 - k.loadDrag * Math.min(1, rig.load / k.bladeCapacity);
  const c = Math.min(snow.cols - 1, Math.max(0, Math.floor((rig.x + Math.cos(rig.heading) * 3) / snow.cell)));
  v *= 1 - Math.min(0.3, snow.fresh[rowAt(slope, rig.y + Math.sin(rig.heading) * 3) * snow.cols + c] * 2);
  const climb = -Math.sin(rig.heading); // 1 straight up, -1 straight down
  v *= 1 - climb * pitch * 0.6;
  // Past its grip the rig scrabbles; lifting the tools helps.
  if (climb > 0) v *= Math.max(0.16, 1 - climb * Math.max(0, pitch - k.grip) * (1.2 + tools * 2.4));
  return v;
}

const approach = (v: number, target: number, by: number) => (v < target ? Math.min(target, v + by) : Math.max(target, v - by));

function drive(shift: Shift, input: ShiftInput): void {
  const { rig, rigCfg: k, slope } = shift;
  const row = rowAt(slope, rig.y);
  const target = input.throttle >= 0 ? input.throttle * topSpeed(shift) : input.throttle * k.reverseSpeed;
  const slowing = Math.abs(target) < Math.abs(rig.speed) || target * rig.speed < 0;
  rig.speed = approach(rig.speed, target, (slowing ? k.brake : k.accel) * STEP);

  // Tracked: pivots on the spot, turns wider at speed.
  const pace = Math.min(1, Math.abs(rig.speed) / k.maxSpeed);
  rig.heading += input.turn * k.turnRate * (1 - 0.35 * pace) * STEP;
  rig.x += Math.cos(rig.heading) * rig.speed * STEP;
  rig.y += Math.sin(rig.heading) * rig.speed * STEP;
  // Crossing the fall line makes the rig slip downhill.
  rig.y += Math.abs(Math.cos(rig.heading)) * pace * slope.pitch[row] * 2.5 * STEP;

  shift.bump = 0;
  const half = k.length / 2;
  const x = Math.min(slope.right[row] + TUNING.shoulder, Math.max(slope.left[row] - TUNING.shoulder, rig.x));
  const y = Math.min(slope.height - half, Math.max(half, rig.y));
  if (x !== rig.x || y !== rig.y) {
    const shove = Math.abs(rig.x - x);
    rig.x = x; rig.y = y;
    if (shove > 0.02)    rig.speed = approach(rig.speed, 0, 30 * STEP);
  }
  for (const o of slope.obstacles) {
    const dx = rig.x - o.x;
    const dy = rig.y - o.y;
    const gap = Math.hypot(dx, dy) || 1e-6;
    const reach = o.r + 1.8;
    if (gap < reach) {
      rig.x = o.x + (dx / gap) * reach;
      rig.y = o.y + (dy / gap) * reach;
      const into = -(Math.cos(rig.heading) * dx + Math.sin(rig.heading) * dy) / gap * Math.sign(rig.speed);
      if (into > 0.3) {
        shift.bump = Math.abs(rig.speed);
        rig.speed *= 1 - into;
        shift.streak = 0;
      }
    }
  }
}

function spoil(snow: Snow, i: number, rough: number, cause: number): void {
  if (snow.groomed[i] > 0.05) snow.cause[i] = cause;
  snow.groomed[i] = 0;
  snow.rough[i] = Math.max(snow.rough[i], rough);
}

/** Press loose snow into the packed layer. */
function pack(snow: Snow, i: number): void {
  snow.depth[i] += snow.fresh[i] * TUNING.freshDensity;
  snow.fresh[i] = 0;
}

/** Drop up to `volume` m³ evenly over a patch. Returns what was actually placed. */
function deposit(snow: Snow, x: number, y: number, heading: number, along: number, across: number, volume: number): number {
  const cells: number[] = [];
  forRect(snow, x, y, heading, along, across, (i) => cells.push(i));
  if (!cells.length) return 0;
  const add = volume / (cells.length * snow.cell * snow.cell);
  for (const i of cells) {
    snow.depth[i] += add;
    if (Math.abs(snow.depth[i] - snow.baseDepth) > TUNING.spoilDepth) spoil(snow, i, 0.5, Cause.spill);
  }
  return volume;
}

function runBlade(shift: Shift): void {
  const { rig, rigCfg: k, snow } = shift;
  const area = snow.cell * snow.cell;
  const bx = rig.x + Math.cos(rig.heading) * k.bladeOffset;
  const by = rig.y + Math.sin(rig.heading) * k.bladeOffset;
  if (!rig.bladeDown || rig.speed < 0) {
    if (rig.load > 0) rig.load -= deposit(snow, bx, by, rig.heading, 1.5, k.bladeWidth, rig.load);
    return;
  }
  if (rig.speed < 0.05) return;
  forRect(snow, bx, by, rig.heading, 0.7, k.bladeWidth, (i) => {
    // A full blade rides slightly high, so it feathers its load out as it goes.
    const over = snow.depth[i] - snow.baseDepth - TUNING.feather * Math.min(1, rig.load / k.bladeCapacity);
    const moved = over > 0 ? over : -Math.min(-over, rig.load / area);
    snow.depth[i] -= moved;
    rig.load += moved * area;
    if (Math.abs(moved) > TUNING.spoilDepth && snow.groomed[i] > 0) spoil(snow, i, 0, Cause.rig);
    snow.rough[i] = Math.min(snow.rough[i], 0.45);
    // Scraping takes contact time, so going slowly clears more ice.
    if (snow.ice[i] > 0) snow.ice[i] = Math.max(0, snow.ice[i] - TUNING.iceScrape * STEP);
  });
  // An overfull blade spills a ridge off both ends.
  const extra = rig.load - k.bladeCapacity;
  if (extra > 0) {
    const side = k.bladeWidth / 2 + 0.6;
    for (const dir of [-1, 1]) {
      rig.load -= deposit(
        snow, bx - Math.sin(rig.heading) * side * dir, by + Math.cos(rig.heading) * side * dir,
        rig.heading, 1.2, 1, extra / 2,
      );
    }
  }
}

function runTracks(shift: Shift): void {
  const { rig, rigCfg: k, snow } = shift;
  for (const dir of [-1, 1]) {
    const off = (k.trackGauge / 2) * dir;
    forRect(
      snow, rig.x - Math.sin(rig.heading) * off, rig.y + Math.cos(rig.heading) * off,
      rig.heading, k.length - 0.6, k.trackWidth, (i) => {
        if (snow.groomed[i] > 0.5 && isSet(shift, i)) snow.redone[i] = 1;
        pack(snow, i);
        spoil(snow, i, 0.4, Cause.rig);
      },
    );
  }
}

function runTiller(shift: Shift): void {
  const { rig, rigCfg: k, snow } = shift;
  shift.laying = 0;
  if (!rig.tillerDown || rig.speed < 0.3 || rig.jam > 0) return;
  const tx = rig.x + Math.cos(rig.heading) * k.tillerOffset;
  const ty = rig.y + Math.sin(rig.heading) * k.tillerOffset;
  let sum = 0;
  let n = 0;
  forRect(snow, tx, ty, rig.heading, 0.8, k.tillerWidth, (i, lateral) => {
    pack(snow, i);
    const off = Math.abs(snow.depth[i] - snow.baseDepth);
    const q = Math.min(1, Math.max(0, 1 - (off - TUNING.tillTolerance) / TUNING.tillFalloff)) * (1 - 0.8 * snow.ice[i]);
    snow.groomed[i] = q;
    snow.cause[i] = Cause.none;
    snow.rough[i] = (1 - q) * 0.6;
    snow.angle[i] = rig.heading;
    snow.lane[i] = lateral;
    snow.tilledAt[i] = shift.cureClock;
    if (snow.piste[i]) { sum += q; n++; }
  });
  shift.laying = n ? sum / n : 0;
}

/** Slow down and you pick a lost item up; drive over it and it goes through the tiller. */
function checkItems(shift: Shift): void {
  const { rig, rigCfg: k } = shift;
  for (const it of shift.items) {
    if (it.state !== 'lying') continue;
    const dx = it.x - rig.x;
    const dy = it.y - rig.y;
    const along = dx * Math.cos(rig.heading) + dy * Math.sin(rig.heading);
    const side = Math.abs(dy * Math.cos(rig.heading) - dx * Math.sin(rig.heading));
    if (side > k.bladeWidth / 2 + 0.3 || Math.abs(along) > k.bladeOffset + 1) continue;
    if (Math.abs(rig.speed) <= TUNING.itemSpeed) {
      it.state = 'found';
      tell(shift, `Found a lost ${it.kind}`);
    } else if (Math.abs(along) < k.bladeOffset) {
      it.state = 'crushed';
      rig.jam = TUNING.jamSeconds;
      shift.bump = 6;
      tell(shift, `Ran over a ${it.kind}: tiller jammed`);
    }
  }
}

/** Snow falls above the snow line only, heaviest at the top. down: 0 top .. 1 bottom. */
export const snowShare = (down: number): number => Math.max(0, 1 - down / WEATHER.snowLine);

function sweepWeather(shift: Shift): void {
  const { snow, slope } = shift;
  const { kind, dir } = currentWeather(shift);
  shift.cureClock += STEP * KINDS[kind].cure;
  if (kind === 'thaw') shift.wet = Math.min(1, shift.wet + STEP / 40);
  const active = kind === 'snow' || kind === 'wind' || (kind === 'freeze' && shift.wet > 0);
  const first = shift.tick % SWEEP;
  for (let r = first; r < snow.rows; r += SWEEP) {
    const dt = shift.time - shift.sweptAt[r];
    shift.sweptAt[r] = shift.time;
    if (!active) continue;
    const down = Math.min(1, Math.max(0, (r * snow.cell - slope.margin) / slope.length));
    const span = slope.right[r] - slope.left[r];
    const fall = (snowShare(down) * WEATHER.snowTop * dt) / TUNING.slotSeconds;
    for (let c = 0; c < snow.cols; c++) {
      const i = r * snow.cols + c;
      let landed = 0;
      if (kind === 'snow') {
        snow.fresh[i] += fall;
        landed = fall;
      } else if (kind === 'wind') {
        // Streaky drifts, deepest against the edge the wind blows toward.
        const across = ((c + 0.5) * snow.cell - slope.left[r]) / span;
        const lee = Math.max(0, 1 - Math.abs((dir > 0 ? 1 : 0) - across) / WEATHER.driftReach);
        landed = (Math.max(0, lee * (0.75 + shift.driftNoise[i])) * WEATHER.drift * dt) / TUNING.slotSeconds;
        snow.depth[i] += landed;
        snow.fresh[i] *= 1 - 0.01 * dt;
      } else if (down > WEATHER.thawLine && snow.groomed[i] < 0.5 && snow.piste[i]) {
        snow.ice[i] = Math.min(1, snow.ice[i] + (2 * shift.wet * dt) / WEATHER.freezeSeconds);
      }
      if (landed > 0 && snow.groomed[i] > 0) {
        const set = shift.cureClock - snow.tilledAt[i] >= TUNING.setSeconds;
        snow.groomed[i] = Math.max(0, snow.groomed[i] - landed / (set ? TUNING.burySet : TUNING.buryUnset));
        if (snow.groomed[i] < 0.5) snow.cause[i] = kind === 'snow' ? Cause.snow : Cause.wind;
      }
    }
  }
  if (active) { snow.dirtyMin = 0; snow.dirtyMax = snow.rows - 1; }
  if (kind === 'freeze') shift.wet = Math.max(0, shift.wet - STEP / WEATHER.freezeSeconds);
}

/** The apres crowd borrows some sledges. */
function runSledges(shift: Shift): void {
  const { slope, snow } = shift;
  if (shift.time >= shift.sledgeTime - 15 && shift.time - STEP < shift.sledgeTime - 15) {
    tell(shift, `The après crowd found the sledges. Heading for the ${shift.sledgeSide} side`);
  }
  if (shift.time >= shift.sledgeTime && shift.time - STEP < shift.sledgeTime) {
    for (let i = 0; i < 4; i++) shift.sledges.push({ x: 0, y: slope.margin, delay: i * 1.3 });
  }
  for (const s of shift.sledges) {
    if ((s.delay -= STEP) > 0) continue;
    s.y += 15 * STEP;
    const r = rowAt(slope, s.y);
    const lane = shift.sledgeSide === 'left' ? 0.3 : 0.7;
    s.x = slope.left[r] + (slope.right[r] - slope.left[r]) * lane + Math.sin(s.y * 0.09) * 3;
    forRect(snow, s.x, s.y, Math.PI / 2, 0.8, 1.6, (i) => spoil(snow, i, 0.6, Cause.sledge));
  }
  shift.sledges = shift.sledges.filter((s) => s.y < slope.height - slope.margin);
}

export function stepShift(shift: Shift, input: ShiftInput): void {
  if (shift.done) return;
  const { rig } = shift;
  rig.bladeDown = input.blade;
  rig.tillerDown = input.tiller;
  rig.jam = Math.max(0, rig.jam - STEP);
  drive(shift, input);
  checkItems(shift);
  if (Math.abs(rig.speed) > 0.05 || Math.abs(input.turn) > 0.05 || (!rig.bladeDown && rig.load > 0)) {
    runBlade(shift);
    runTracks(shift);
    runTiller(shift);
  } else shift.laying = 0;
  sweepWeather(shift);
  if (shift.sledgeTime < Infinity) runSledges(shift);

  if (shift.laying > 0.85) {
    shift.streak += rig.speed * STEP;
    shift.bestStreak = Math.max(shift.bestStreak, shift.streak);
  } else if (rig.speed > 1 && rig.tillerDown && shift.laying > 0) shift.streak = 0;

  shift.time += STEP;
  shift.tick++;
  if (shift.time >= TUNING.shiftSeconds) endShift(shift);
}

function endShift(shift: Shift): void {
  shift.done = true;
}

/** Park up and let the rest of the night happen, so early finishers still get their setting time. */
export function finishEarly(shift: Shift): void {
  const { bladeDown: blade, tillerDown: tiller } = shift.rig;
  shift.rig.speed = 0;
  while (!shift.done) stepShift(shift, { throttle: 0, turn: 0, blade, tiller });
}

export function isSet(shift: Shift, i: number): boolean {
  return !shift.rules.setting || shift.cureClock - shift.snow.tilledAt[i] >= TUNING.setSeconds;
}

export function scoreShift(shift: Shift): Score {
  const { snow } = shift;
  let cord = 0;
  let unset = 0;
  let ok = 0;
  for (let i = 0; i < snow.depth.length; i++) {
    const weight = snow.piste[i];
    if (!weight) continue;
    const q = snow.groomed[i];
    if (q > 0) {
      const set = isSet(shift, i);
      cord += weight * (set ? q : q * TUNING.unsetValue);
      if (!set) unset += weight * q;
    }
    if (snow.depth[i] > TUNING.bareDepth && Math.abs(snow.depth[i] - snow.baseDepth) < TUNING.bumpDepth && snow.ice[i] < 0.4) ok += weight;
  }
  const corduroy = (100 * cord) / snow.pisteCells;
  const surface = (100 * ok) / snow.pisteCells;
  const found = shift.items.filter((i) => i.state === 'found').length;
  const total = Math.min(100, corduroy * TUNING.score.corduroy + surface * TUNING.score.surface + found * TUNING.itemBonus);
  return {
    corduroy, unset: (100 * unset) / snow.pisteCells, surface, found, total,
    stars: GRADES[shift.slope.grade].stars.filter((t) => total >= t).length,
  };
}

/** In-game clock as "HH:MM". */
export function clockText(time: number): string {
  const mins = Math.floor((time / TUNING.shiftSeconds) * TUNING.shiftHours * 60) + TUNING.startHour * 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${pad(Math.floor(mins / 60) % 24)}:${pad(mins % 60)}`;
}
