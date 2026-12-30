import { KINDS, TUNING, WEATHER } from './content';
import { isSet, snowShare, type Shift } from './shift';
import { rowAt } from './slope';
import { slotIndex } from './weather';
import type { ShiftInput, WeatherSlot } from './types';

export type Bot = () => ShiftInput;
const PARK: ShiftInput = { throttle: 0, turn: 0, blade: true, tiller: true };
const OVERLAP = 0.5;
/** Metres of travel worth leaving the piste for. */
const LONG = 25;

const laneCount = ({ slope, rigCfg: k }: Shift) =>
  Math.ceil((Math.max(...slope.right.map((r, i) => r - slope.left[i])) - k.tillerWidth) / (k.tillerWidth - OVERLAP)) + 1;

/** Lanes follow the left edge of the piste, so they curve with it. */
function laneX({ slope, rigCfg: k }: Shift, lane: number, y: number): number {
  const r = rowAt(slope, Math.min(slope.height - slope.margin, Math.max(slope.margin, y)));
  return Math.min(slope.right[r] - k.tillerWidth / 2, slope.left[r] + k.tillerWidth / 2 + lane * (k.tillerWidth - OVERLAP));
}

/** Steer toward a point, swinging around obstacles and slowing for lost items. */
function steerTo(shift: Shift, tx: number, ty: number): ShiftInput {
  const { rig, slope, items, rigCfg: k } = shift;
  const dist = Math.hypot(tx - rig.x, ty - rig.y) || 1;
  const ux = (tx - rig.x) / dist;
  const uy = (ty - rig.y) / dist;
  for (const o of slope.obstacles) {
    const along = (o.x - rig.x) * ux + (o.y - rig.y) * uy;
    const side = (o.x - rig.x) * -uy + (o.y - rig.y) * ux;
    const clear = o.r + 2.4;
    if (along > -1 && along < 9 && Math.abs(side) < clear) {
      const push = (side > 0 ? -1 : 1) * (clear - Math.abs(side) + 0.6);
      tx += -uy * push * 1.6;
      ty += ux * push * 1.6;
    }
  }
  const err0 = Math.atan2(ty - rig.y, tx - rig.x) - rig.heading;
  const err = Math.atan2(Math.sin(err0), Math.cos(err0));
  const slow = items.some((it) => {
    const dx = it.x - rig.x;
    const dy = it.y - rig.y;
    const along = dx * Math.cos(rig.heading) + dy * Math.sin(rig.heading);
    const side = Math.abs(dy * Math.cos(rig.heading) - dx * Math.sin(rig.heading));
    return it.state === 'lying' && along > 0 && along < 8 && side < k.bladeWidth / 2 + 0.5;
  });
  return { throttle: Math.abs(err) > 0.9 ? 0.25 : slow ? 0.4 : 1, turn: Math.max(-1, Math.min(1, err * 4)), blade: true, tiller: true };
}

/** Neat rows, left to right, up and down. Ignores weather, ice and steepness: the baseline to beat. */
export function makeLawnmower(shift: Shift): Bot {
  const { slope } = shift;
  const lanes = laneCount(shift);
  let lane = 0;
  return () => {
    const { rig } = shift;
    if (lane % 2 === 0 ? rig.y < slope.margin - 3 : rig.y > slope.height - slope.margin + 3) lane++;
    if (lane >= lanes) return PARK;
    const y = rig.y + (lane % 2 === 0 ? -6 : 6);
    return steerTo(shift, laneX(shift, lane, y), y);
  };
}

/**
 * Splits the slope into lane segments and always heads for the run that earns the most lasting
 * corduroy per second. With useForecast it discounts snow it expects to be buried, frozen or unset.
 */
export function makeTriage(shift: Shift, useForecast = true): Bot {
  const { slope, snow, rigCfg: k } = shift;
  const step = k.tillerWidth - OVERLAP;
  const hasRun = slope.mainRight[0] > slope.mainLeft[0];
  const before = hasRun ? Math.ceil(Math.max(...slope.mainLeft.map((m, i) => m - slope.left[i])) / step) : 0;
  const lanes = hasRun ? before + Math.ceil(Math.max(...slope.right.map((r, i) => r - slope.mainLeft[i])) / step) : laneCount(shift);
  /** Lanes line up with the main run where there is one. */
  const runX = (lane: number, y: number): number => {
    if (!hasRun) return laneX(shift, lane, y);
    const r = rowAt(slope, Math.min(slope.height - slope.margin, Math.max(slope.margin, y)));
    const x = slope.mainLeft[r] + k.tillerWidth / 2 + (lane - before) * step;
    return Math.min(slope.right[r] - k.tillerWidth / 2, Math.max(slope.left[r] + k.tillerWidth / 2, x));
  };
  const segs = Math.max(3, Math.round(slope.length / 45));
  const segLen = slope.length / segs;
  const yOf = (s: number) => slope.margin + s * segLen;
  const cruise = k.maxSpeed * (1 - k.bladeDrag - k.tillerDrag) * 0.88;
  let plan: { lane: number; from: number; to: number; begun: boolean } | null = null;

  const slotsAhead = (): (WeatherSlot & { confidence: number })[] => {
    const now = slotIndex(shift.time);
    return shift.weather.forecast.map((f, i) => (i <= now ? { ...shift.weather.slots[i], confidence: 1 } : f));
  };

  /** The nearer shoulder: driving there spoils nothing. */
  const sideX = (y: number): number => {
    const r = rowAt(slope, y);
    return shift.rig.x - slope.left[r] < slope.right[r] - shift.rig.x ? slope.left[r] - 3 : slope.right[r] + 3;
  };

  /** Share of corduroy laid at `t` that should still count at dawn. */
  function lasts(slots: ReturnType<typeof slotsAhead>, x: number, y: number, t: number): number {
    if (!useForecast) return 1;
    const down = (y - slope.margin) / slope.length;
    const r = rowAt(slope, y);
    const across = (x - slope.left[r]) / (slope.right[r] - slope.left[r]);
    let cure = 0;
    let keep = 1;
    for (let i = slotIndex(t); i < 3; i++) {
      const start = Math.max(t, i * TUNING.slotSeconds);
      const share = ((i + 1) * TUNING.slotSeconds - start) / TUNING.slotSeconds;
      const w = slots[i];
      let lands = 0;
      if (w.kind === 'snow') lands = WEATHER.snowTop * snowShare(down) * share;
      if (w.kind === 'wind') lands = Math.max(0, 1 - Math.abs((w.dir > 0 ? 1 : 0) - across) / WEATHER.driftReach) * 0.75 * WEATHER.drift * share;
      const limit = cure >= TUNING.setSeconds ? TUNING.burySet : TUNING.buryUnset;
      keep *= 1 - w.confidence * Math.min(1, lands / limit);
      cure += KINDS[w.kind].cure * share * TUNING.slotSeconds;
    }
    return keep * (cure >= TUNING.setSeconds ? 1 : TUNING.unsetValue);
  }

  /** Lasting corduroy to be gained from one lane segment if reached at time t. */
  function gain(slots: ReturnType<typeof slotsAhead>, lane: number, seg: number, t: number): number {
    let sum = 0;
    const thaws = slots.some((w) => w.kind === 'thaw');
    const freezeAt = useForecast && thaws ? slots.findIndex((w) => w.kind === 'freeze') * TUNING.slotSeconds : -1;
    for (let y = yOf(seg) + 1; y < yOf(seg + 1); y += 2.5) {
      const cx = runX(lane, y);
      const keep = lasts(slots, cx, y, t);
      // Wet snow left rough will freeze solid, so it can't wait.
      const rush = freezeAt > t && (y - slope.margin) / slope.length > WEATHER.thawLine ? 1.5 : 1;
      for (let s = -2; s <= 2; s++) {
        const i = rowAt(slope, y) * snow.cols + Math.floor((cx + (s * k.tillerWidth) / 5) / snow.cell);
        if (!snow.piste[i]) continue;
        // Going over finished snow restarts its setting time, so this can be a loss.
        const have = snow.groomed[i] * (isSet(shift, i) ? 1 : keep);
        sum += snow.piste[i] * ((1 - 0.6 * snow.ice[i]) * keep - have) * rush;
      }
    }
    return sum;
  }

  function secondsFor(seg: number, up: boolean): number {
    const p = slope.pitch[rowAt(slope, yOf(seg + 0.5))];
    const climb = up ? 1 : -1;
    let v = cruise * (1 - climb * p * 0.6);
    if (up) v *= Math.max(0.16, 1 - Math.max(0, p - k.grip) * 3.6);
    return segLen / v;
  }

  function choose(): typeof plan {
    const slots = slotsAhead();
    const { rig } = shift;
    let best = 0;
    let pick: typeof plan = null;
    for (let lane = 0; lane < lanes; lane++) {
      for (const up of [true, false]) {
        for (let from = 0; from < segs; from++) {
          const y0 = up ? yOf(from + 1) + 3 : yOf(from) - 3;
          const x0 = runX(lane, y0);
          const want = up ? -Math.PI / 2 : Math.PI / 2;
          const go = Math.hypot(x0 - rig.x, y0 - rig.y);
          const bearing = go < 4 ? want : Math.atan2(y0 - rig.y, x0 - rig.x);
          const turn = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
          let t = go / cruise + (turn(bearing, rig.heading) + turn(want, bearing)) * 0.8 + 0.3;
          if (Math.abs(y0 - rig.y) > LONG) t += (Math.abs(sideX(rig.y) - rig.x) + Math.abs(sideX(y0) - x0)) * 0.6 / cruise;
          let sum = 0;
          for (let s = from; s >= 0 && s < segs; s += up ? -1 : 1) {
            const arrive = shift.time + t;
            if (arrive > TUNING.shiftSeconds - 3) break;
            sum += gain(slots, lane, s, arrive);
            t += secondsFor(s, up);
            if (sum / t > best) { best = sum / t; pick = { lane, from: up ? s : from, to: up ? from + 1 : s + 1, begun: false }; dirUp = up; }
          }
        }
      }
    }
    return pick;
  }
  let dirUp = true;
  let up = true;
  let rest = 0;

  return () => {
    const { rig } = shift;
    if (!plan) {
      if (rest-- > 0) return PARK;
      plan = choose();
      up = dirUp;
      if (!plan) { rest = 60; return PARK; }
    }
    const enter = up ? yOf(plan.to) + 3 : yOf(plan.from) - 3;
    const leave = up ? yOf(plan.from) - 3 : yOf(plan.to) + 3;
    if (!plan.begun) {
      const x = runX(plan.lane, enter);
      if (Math.hypot(x - rig.x, enter - rig.y) < 2.6) plan.begun = true;
      else if (Math.abs(enter - rig.y) > LONG) {
        // Long hauls go along the edge with the tools up.
        const dir = Math.sign(enter - rig.y);
        const y = rig.y + dir * 6;
        const r = rowAt(slope, rig.y);
        const outside = rig.x < slope.left[r] - 1 || rig.x > slope.right[r] + 1;
        return { ...steerTo(shift, sideX(y), y), blade: !outside, tiller: !outside };
      } else return steerTo(shift, x, enter);
    }
    if (up ? rig.y <= leave : rig.y >= leave) { plan = null; return { ...PARK, throttle: 0.5 }; }
    const y = rig.y + (up ? -6 : 6);
    const drive = steerTo(shift, runX(plan.lane, y), y);
    const ahead = rowAt(slope, rig.y + (up ? -4 : 4)) * snow.cols + Math.floor(rig.x / snow.cell);
    if (snow.ice[ahead] > 0.4) drive.throttle = Math.min(drive.throttle, 0.55);
    return drive;
  };
}
