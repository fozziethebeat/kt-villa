import { GRADES, KINDS, TUNING, WEATHER } from './content';
import { currentWeather, isSet, scoreShift, type Rules, type Shift } from './shift';
import { onPiste, rowAt } from './slope';
import { Cause } from './snow';
import { slotIndex } from './weather';
import type { GradeId, WeatherKind, WeatherSlot } from './types';
import lessons from '../../content/lessons.json';

export interface LessonStep { until: string; text: string }
export interface Lesson {
  title: string; intro: string[]; grade: GradeId; seed: number;
  weather: WeatherKind[]; rules: Rules; guide: boolean; steps: LessonStep[];
}
export const LESSONS = lessons as Lesson[];

// ---------- where the points went ----------

export type LossKind = 'missed' | 'rig' | 'spill' | 'snow' | 'wind' | 'sledge' | 'unset' | 'redone' | 'ice' | 'uneven' | 'surface';
export interface Loss { kind: LossKind; points: number; label: string; tip: string }

const LOSSES: Record<LossKind, { label: string; tip: string }> = {
  missed: { label: 'Never groomed', tip: 'Keep W held down and turn only at the ends. Long stripes beat fiddly ones.' },
  rig: { label: 'Spoiled by your own tracks', tip: 'Turn beyond the end flags, and work away from finished stripes.' },
  spill: { label: 'Buried by blade spill', tip: 'When the blade bar is full, raise it past the end flags to dump the load.' },
  snow: { label: 'Buried by snowfall', tip: 'If snow is due, groom the bottom half first and the top after it stops.' },
  wind: { label: 'Buried by drifts', tip: 'Leave the side the wind drifts toward until last.' },
  sledge: { label: 'Sledged by the après crowd', tip: 'They warn you which side. Groom that side after they pass.' },
  unset: { label: 'Not set by dawn', tip: 'Stripes laid in the last two hours count half. Do the important snow early.' },
  redone: { label: 'Set, then driven over again', tip: 'Going back over finished snow restarts its setting time. Leave small gaps alone.' },
  ice: { label: 'Tilled over ice', tip: 'Slow down on ice so the blade can scrape it, or go over it twice.' },
  uneven: { label: 'Tilled over bumps', tip: 'Keep the blade down so the tiller gets level snow.' },
  surface: { label: 'Bumps, holes and ice left', tip: 'Anything the blade passes over gets level, so cover more ground.' },
};

/** Splits every lost inspection point by cause, biggest first. */
export function breakdown(shift: Shift): Loss[] {
  const { snow } = shift;
  const lost: Partial<Record<LossKind, number>> = {};
  const add = (k: LossKind, v: number) => { lost[k] = (lost[k] ?? 0) + v; };
  const byCause: Record<number, LossKind> = {
    [Cause.none]: 'missed', [Cause.rig]: 'rig', [Cause.spill]: 'spill', [Cause.snow]: 'snow', [Cause.wind]: 'wind', [Cause.sledge]: 'sledge',
  };
  const point = (100 * TUNING.score.corduroy) / snow.pisteCells;
  for (let i = 0; i < snow.piste.length; i++) {
    const w = snow.piste[i] * point;
    if (!w) continue;
    const q = snow.groomed[i];
    if (q <= 0) { add(byCause[snow.cause[i]], w); continue; }
    if (q < 1) add(snow.cause[i] ? byCause[snow.cause[i]] : snow.ice[i] > 0.1 ? 'ice' : 'uneven', w * (1 - q));
    if (!isSet(shift, i)) add(snow.redone[i] ? 'redone' : 'unset', w * q * (1 - TUNING.unsetValue));
  }
  add('surface', (100 - scoreShift(shift).surface) * TUNING.score.surface);
  return (Object.entries(lost) as [LossKind, number][])
    .map(([kind, points]) => ({ kind, points, ...LOSSES[kind] }))
    .sort((a, b) => b.points - a.points);
}

/** The loss most worth fixing. Big slopes can't be finished, so missed ground counts for less there. */
export function mainLesson(shift: Shift, losses = breakdown(shift)): Loss {
  const { grade } = shift.slope;
  const discount = grade === 'practice' || grade === 'green' ? 0.8 : grade === 'blue' ? 0.4 : 0.25;
  const weigh = (l: Loss) => l.points * (l.kind === 'missed' ? discount : l.kind === 'surface' ? 0.3 : 1);
  const best = losses.reduce((a, b) => (weigh(b) > weigh(a) ? b : a));
  if (best.kind !== 'missed' || !GRADES[grade].mainRun) return best;
  return { ...best, tip: 'You can\'t cover it all. Do the main run first: it counts double.' };
}

/** One line of strategy for a forecast. */
export function planFor(slots: WeatherSlot[], hasMainRun: boolean): string {
  const at = (k: WeatherKind) => slots.findIndex((s) => s.kind === k);
  if (at('thaw') >= 0 && at('freeze') > at('thaw')) return 'Do the bottom half before the freeze.';
  if (at('snow') === 2) return 'Do the bottom half first. The top will be buried anyway.';
  if (at('snow') >= 0) return 'Do the bottom half first, and the top after the snow stops.';
  if (at('wind') >= 0) return `Start on the ${slots[at('wind')].dir > 0 ? 'left' : 'right'}. Drifts will bury the other side.`;
  return hasMainRun ? 'No trouble due. Do the main run first.' : 'No trouble due. Long stripes from one edge to the other.';
}

// ---------- the stripe guide ----------

export interface Guide { lane: number; up: boolean; done: number; x: (y: number) => number }

/** The next stripe to lay, working across from the left edge. Pass the last guide back in to keep its direction. */
export function nextStripe(shift: Shift, last: Guide | null): Guide | null {
  const { slope, snow, rigCfg: k, rig } = shift;
  const step = k.tillerWidth - 0.5;
  const span = Math.max(...slope.right.map((r, i) => r - slope.left[i]));
  const lanes = Math.ceil((span - k.tillerWidth) / step) + 1;
  for (let lane = last?.lane ?? 0; lane < lanes; lane++) {
    const x = (y: number) => {
      const r = rowAt(slope, y);
      let at = Math.min(slope.right[r] - k.tillerWidth / 2, slope.left[r] + k.tillerWidth / 2 + lane * step);
      // Bow around anything standing in the stripe.
      for (const o of slope.obstacles) {
        const clear = o.r + 2.6;
        const near = Math.abs(y - o.y);
        if (near > 12 || Math.abs(at - o.x) > clear) continue;
        const ease = near < 4 ? 1 : 0.5 + 0.5 * Math.cos(((near - 4) / 8) * Math.PI);
        at += ((at < o.x ? o.x - clear : o.x + clear) - at) * ease;
      }
      return at;
    };
    let hit = 0, all = 0;
    for (let y = slope.margin + 1; y < slope.height - slope.margin; y += 2) {
      all++;
      if (snow.groomed[rowAt(slope, y) * snow.cols + Math.floor(x(y) / snow.cell)] > 0.4) hit++;
    }
    // Moving on only once the rig has left the piste stops the guide jumping sideways mid-stripe.
    const leaving = !onPiste(slope, rig.x, rig.y);
    if (hit / all > 0.75 && (leaving || lane !== last?.lane)) continue;
    const up = last?.lane === lane ? last.up : rig.y > slope.height / 2;
    return { lane, up, done: hit / all, x };
  }
  return null;
}

// ---------- lesson steps ----------

/** True once the player has done what a lesson step asks. */
export function stepDone(shift: Shift, until: string, stepTime: number, guide: Guide | null): boolean {
  const { rig, slope } = shift;
  if (until.startsWith('wait:')) return stepTime >= Number(until.slice(5));
  if (until.startsWith('slot:')) return slotIndex(shift.time) >= Number(until.slice(5));
  if (until.startsWith('lane:')) return !guide || guide.lane >= Number(until.slice(5));
  if (until.startsWith('corduroy:')) { const s = scoreShift(shift); return s.corduroy + s.unset / 2 >= Number(until.slice(9)); }
  if (until === 'top') return rig.y < slope.margin - 1;
  if (until === 'halfway') return rig.y < slope.height * 0.55;
  if (until === 'turned') return rig.y < slope.height * 0.5 && Math.sin(rig.heading) > 0.8;
  if (until === 'items') return shift.items.every((i) => i.state !== 'lying');
  return false; // 'end'
}

// ---------- live warnings ----------

/** Watches the player's driving and speaks up, at most once per mistake per night. */
export class Watcher {
  private said = new Set<string>();
  private full = 0;
  private idleTiller = 0;
  private spoiled = 0;
  private lastCheck = -1;

  constructor(private shift: Shift) {}

  /** Call every step; returns a warning when there's a new one. */
  check(dt: number): string | null {
    const { shift } = this;
    const { rig, rigCfg: k, slope, snow } = shift;
    const on = onPiste(slope, rig.x, rig.y);
    this.full = rig.bladeDown && rig.load > k.bladeCapacity * 0.97 ? this.full + dt : 0;
    if (this.full > 1.5 && this.once('full')) return 'Blade full, and spilling on the next stripe. Past the end flags, tap Space to dump it';
    const gentle = slope.pitch[rowAt(slope, rig.y)] <= k.grip;
    this.idleTiller = on && gentle && !rig.tillerDown && Math.abs(rig.speed) > 2 ? this.idleTiller + dt : 0;
    if (this.idleTiller > 4 && this.once('tiller')) return 'The tiller is up. Press Shift to lay corduroy';

    if (shift.time - this.lastCheck < 1) return null;
    this.lastCheck = shift.time;
    let spoiled = 0;
    for (let i = 0; i < snow.cause.length; i++) if (snow.piste[i] && (snow.redone[i] || (snow.cause[i] === Cause.rig && snow.groomed[i] < 0.1))) spoiled++;
    const share = spoiled / (snow.piste.length || 1);
    if (share - this.spoiled > 0.012 && this.once('tracks')) return 'You\'re driving over finished snow. Turn beyond the end flags instead';
    if (shift.rules.setting && shift.time < TUNING.shiftSeconds - 20 && this.cureLeft() < TUNING.setSeconds && this.once('late')) {
      return 'Too late for new corduroy to set: it counts half now. Don\'t go back over finished stripes';
    }
    return null;
  }

  private once(key: string): boolean {
    if (this.said.has(key)) return false;
    this.said.add(key);
    return true;
  }

  private cureLeft(): number {
    const { shift } = this;
    const now = slotIndex(shift.time);
    let left = 0;
    for (let i = now; i < 3; i++) {
      const w = i === now ? currentWeather(shift) : shift.weather.forecast[i];
      const from = Math.max(shift.time, i * TUNING.slotSeconds);
      left += KINDS[w.kind].cure * ((i + 1) * TUNING.slotSeconds - from);
    }
    return left;
  }
}

/** World y of the snow line, or null when no snow is due or falling. */
export function snowLineY(shift: Shift): number | null {
  const now = slotIndex(shift.time);
  const due = shift.weather.forecast.some((f, i) => (i > now && f.kind === 'snow') || (i === now && currentWeather(shift).kind === 'snow'));
  return due ? shift.slope.margin + shift.slope.length * WEATHER.snowLine : null;
}
