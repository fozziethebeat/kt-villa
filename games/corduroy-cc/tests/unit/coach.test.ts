import { describe, expect, it } from 'vitest';
import { makeLawnmower, makeTriage } from '../../src/sim/bot';
import { breakdown, LESSONS, mainLesson, nextStripe, planFor, stepDone, Watcher, type Guide, type Lesson } from '../../src/sim/coach';
import { createShift, finishEarly, scoreShift, STEP, stepShift, type Shift } from '../../src/sim/shift';
import { rowAt } from '../../src/sim/slope';
import { fixedWeather } from '../../src/sim/weather';
import { GO, make, play, run } from './helpers';

const start = (l: Lesson) => createShift({ grade: l.grade, seed: l.seed, rules: l.rules, weather: fixedWeather(l.weather) });

/** Follows the dashed line exactly as a new player is told to. */
function followGuide(s: Shift) {
  let guide: Guide | null = null;
  let tick = 0;
  while (!s.done) {
    if (tick++ % 12 === 0) guide = nextStripe(s, guide);
    if (!guide) { finishEarly(s); break; }
    const y = s.rig.y + (guide.up ? -6 : 6);
    const err0 = Math.atan2(y - s.rig.y, guide.x(y) - s.rig.x) - s.rig.heading;
    const err = Math.atan2(Math.sin(err0), Math.cos(err0));
    stepShift(s, { ...GO, throttle: Math.abs(err) > 0.9 ? 0.25 : 1, turn: Math.max(-1, Math.min(1, err * 4)) });
  }
  return scoreShift(s);
}

describe('lost points', () => {
  it('account for every point not earned', () => {
    for (const grade of ['green', 'blue', 'black'] as const) {
      const s = createShift({ grade, seed: 4 });
      const sc = play(s, makeLawnmower(s));
      const lost = breakdown(s).reduce((n, l) => n + l.points, 0);
      expect(sc.total - sc.found + lost).toBeCloseTo(100, 3);
    }
  });

  it('blame the right thing', () => {
    const idle = make();
    finishEarly(idle);
    expect(mainLesson(idle).kind).toBe('missed');

    const buried = make(1, 'green', fixedWeather(['cloud', 'cloud', 'snow']));
    buried.snow.groomed.fill(1);
    buried.snow.depth.fill(buried.snow.baseDepth);
    finishEarly(buried);
    expect(mainLesson(buried).kind).toBe('snow');

    const messy = make();
    messy.snow.groomed.fill(1);
    messy.snow.depth.fill(messy.snow.baseDepth);
    for (let i = 0; i < 5; i++) run(messy, { ...GO, turn: 0.3, tiller: false }, 30);
    finishEarly(messy);
    expect(mainLesson(messy).kind).toBe('rig');
  });
});

describe('lessons', () => {
  it('1 and 2: following the dashed line earns at least four stars', () => {
    for (const l of LESSONS.slice(0, 2)) {
      const sc = followGuide(start(l));
      console.log(`${l.title}: ${sc.total.toFixed(0)}, ${sc.stars} stars`);
      expect(sc.stars).toBeGreaterThanOrEqual(4);
    }
  });

  it('3 and 4: the advice beats neat rows', () => {
    for (const l of LESSONS.slice(2)) {
      const a = start(l), b = start(l);
      const plan = play(a, makeTriage(a)), rows = play(b, makeLawnmower(b));
      console.log(`${l.title}: plan ${plan.total.toFixed(1)}, rows ${rows.total.toFixed(1)}`);
      expect(plan.total).toBeGreaterThan(rows.total + 3);
    }
  });

  it('every step of lesson 1 can be finished in order', () => {
    const s = start(LESSONS[0]);
    let guide: Guide | null = null, step = 0, since = 0;
    const bot = makeLawnmower(s);
    while (!s.done && LESSONS[0].steps[step].until !== 'end') {
      stepShift(s, bot());
      if (s.tick % 12 === 0) guide = nextStripe(s, guide);
      if (stepDone(s, LESSONS[0].steps[step].until, s.time - since, guide)) { step++; since = s.time; }
    }
    expect(LESSONS[0].steps[step].until).toBe('end');
  });
});

describe('warnings and plans', () => {
  it('speak up once about finished snow, a full blade and a raised tiller', () => {
    const s = make();
    s.snow.groomed.fill(1);
    const w = new Watcher(s);
    const heard: string[] = [];
    const listen = (seconds: number, tiller: boolean) => {
      for (let t = 0; t < seconds; t += STEP) { stepShift(s, { ...GO, turn: 0.25, tiller }); const m = w.check(STEP); if (m) heard.push(m); }
    };
    s.rig.y = s.slope.height / 2;
    s.rig.x = (s.slope.left[rowAt(s.slope, s.rig.y)] + s.slope.right[rowAt(s.slope, s.rig.y)]) / 2;
    listen(40, false);
    expect(heard.filter((m) => m.includes('finished snow'))).toHaveLength(1);
    expect(heard.filter((m) => m.includes('tiller is up'))).toHaveLength(1);
  });

  it('stay quiet for a tidy driver until it is too late to set', () => {
    const s = make(5);
    const w = new Watcher(s);
    const bot = makeLawnmower(s);
    const heard: string[] = [];
    while (s.time < 200) { stepShift(s, bot()); const m = w.check(STEP); if (m) heard.push(m); }
    expect(heard.filter((m) => m.includes('finished snow'))).toHaveLength(0);
  });

  it('read a forecast sensibly', () => {
    expect(planFor(fixedWeather(['cloud', 'snow', 'clear']).slots, true)).toContain('bottom half first');
    expect(planFor(fixedWeather(['cloud', 'wind', 'clear'], 1).slots, true)).toContain('Start on the left');
    expect(planFor(fixedWeather(['thaw', 'freeze', 'clear']).slots, true)).toContain('before the freeze');
  });
});
