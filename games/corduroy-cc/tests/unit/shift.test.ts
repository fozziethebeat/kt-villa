import { describe, expect, it } from 'vitest';
import { makeLawnmower } from '../../src/sim/bot';
import { TUNING } from '../../src/sim/content';
import { clockText, finishEarly, scoreShift, stepShift } from '../../src/sim/shift';
import { snowVolume } from '../../src/sim/snow';
import { GO, make, play, run } from './helpers';

describe('snow and rig', () => {
  it('starts with no corduroy and at most a star', () => {
    for (const grade of ['green', 'blue', 'black'] as const) {
      const sc = scoreShift(make(1, grade));
      expect(sc.corduroy).toBe(0);
      expect(sc.stars).toBeLessThanOrEqual(1);
    }
  });

  it('conserves snow on a calm night, counting what is on the blade', () => {
    const s = make(3);
    const before = snowVolume(s.snow);
    const bot = makeLawnmower(s);
    for (let i = 0; i < 60 * 120; i++) stepShift(s, i % 1500 > 1400 ? { ...bot(), blade: false } : bot());
    expect(Math.abs(snowVolume(s.snow) + s.rig.load - before) / before).toBeLessThan(0.001);
  });

  it('rewards using the blade before the tiller', () => {
    const a = make(), b = make();
    expect(play(a, makeLawnmower(a)).corduroy).toBeGreaterThan(play(b, makeLawnmower(b), { blade: false }).corduroy + 12);
  });

  it('tracks ruin corduroy when the tiller is up', () => {
    const s = make();
    run(s, GO, 12);
    const laid = scoreShift(s).corduroy;
    run(s, { throttle: -1, turn: 0, blade: false, tiller: false }, 8);
    expect(scoreShift(s).corduroy).toBeLessThan(laid * 0.85);
  });

  it('struggles up steep pitches, less so with the tools up', () => {
    const climb = (tools: boolean) => {
      const s = make(2, 'black');
      s.items.length = 0;
      s.rig.y = s.slope.steepBands[0].to - 8;
      const from = s.rig.y;
      run(s, { ...GO, blade: tools, tiller: tools }, 2);
      return from - s.rig.y;
    };
    expect(climb(true)).toBeGreaterThan(2);
    expect(climb(false)).toBeGreaterThan(climb(true) * 1.4);
  });

  it('cannot drive through a pylon', () => {
    const s = make();
    const o = s.slope.obstacles[0];
    s.rig.x = o.x; s.rig.y = o.y + 12;
    for (let i = 0; i < 60 * 20; i++) {
      stepShift(s, GO);
      expect(Math.hypot(s.rig.x - o.x, s.rig.y - o.y)).toBeGreaterThan(o.r + 1.7);
    }
  });

  it('is deterministic for a seed', () => {
    const a = make(9), b = make(9);
    expect(play(a, makeLawnmower(a))).toEqual(play(b, makeLawnmower(b)));
  });

  it('runs the clock from 22:00 to 07:00', () => {
    expect(clockText(0)).toBe('22:00');
    expect(clockText(TUNING.shiftSeconds)).toBe('07:00');
  });
});

describe('setting', () => {
  it('counts fresh corduroy at half until it sets', () => {
    const s = make();
    run(s, GO, 15);
    const early = scoreShift(s);
    expect(early.unset).toBeGreaterThan(2);
    expect(early.corduroy).toBeCloseTo(early.unset / 2, 1);
    finishEarly(s);
    const late = scoreShift(s);
    expect(late.unset).toBe(0);
    expect(late.corduroy).toBeCloseTo(early.unset, 1);
    expect(s.time).toBeGreaterThanOrEqual(TUNING.shiftSeconds);
  });
});

describe('lost items', () => {
  const approach = (throttle: number) => {
    const s = make();
    s.items = [{ kind: 'glove', x: s.rig.x, y: s.rig.y - 25, state: 'lying' }];
    run(s, { ...GO, throttle }, 7);
    return s;
  };
  it('are picked up slowly and jam the tiller at speed', () => {
    expect(approach(0.45).items[0].state).toBe('found');
    expect(approach(1).items[0].state).toBe('crushed');
  });
});
