import { describe, expect, it } from 'vitest';
import { GRADES, TUNING } from '../../src/sim/content';
import { finishEarly, scoreShift } from '../../src/sim/shift';
import { generateSlope, rowAt } from '../../src/sim/slope';
import type { GradeId } from '../../src/sim/types';
import { fixedWeather, generateWeather } from '../../src/sim/weather';
import { GO, make, run } from './helpers';

/** Rig-sized flood fill from the start; returns the share of the piste it can reach. */
function reachable(grade: GradeId, seed: number): number {
  const s = generateSlope(grade, seed);
  const free = (x: number, y: number) => {
    const r = rowAt(s, y);
    return y > 3 && y < s.height - 3 && x > s.left[r] - TUNING.shoulder && x < s.right[r] + TUNING.shoulder
      && s.obstacles.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + 1.8);
  };
  const seen = new Set<string>();
  const queue: [number, number][] = [[Math.round(s.left[s.rows - 30] + 3), Math.round(s.height - 5)]];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    const key = `${x},${y}`;
    if (seen.has(key) || !free(x, y)) continue;
    seen.add(key);
    queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  let all = 0, got = 0;
  for (let y = s.margin + 1; y < s.height - s.margin; y++) {
    const r = rowAt(s, y);
    for (let x = Math.ceil(s.left[r]); x < s.right[r]; x++) { all++; if (seen.has(`${x},${Math.round(y)}`)) got++; }
  }
  return got / all;
}

describe('slope generator', () => {
  it('makes slopes that fit the grid and can be driven everywhere', () => {
    for (const grade of Object.keys(GRADES) as GradeId[]) {
      for (let seed = 1; seed <= 25; seed++) {
        const s = generateSlope(grade, seed);
        expect(Math.min(...s.left)).toBeGreaterThan(TUNING.shoulder + 2);
        expect(Math.max(...s.right)).toBeLessThan(s.width - TUNING.shoulder - 2);
        expect(s.crowds.length).toBe(GRADES[grade].crowds);
        for (let r = 0; r < s.rows; r++) {
          expect(s.mainLeft[r]).toBeGreaterThanOrEqual(s.left[r] - 0.01);
          expect(s.mainRight[r]).toBeLessThanOrEqual(s.right[r] + 0.01);
        }
        expect(reachable(grade, seed)).toBeGreaterThan(0.96);
      }
    }
  });
});

describe('weather', () => {
  /** Groom one stripe up the slope's `side`, wait, and see what is left in each half. */
  const stripe = (kinds: Parameters<typeof fixedWeather>[0], dir: -1 | 1 = 1, fromRight = false) => {
    const s = make(1, 'green', fixedWeather(kinds, dir));
    s.items.length = 0;
    s.slope.obstacles.length = 0;
    s.snow.ice.fill(0);
    const r = rowAt(s.slope, s.slope.height / 2);
    if (fromRight) s.rig.x = s.slope.right[r] - 3;
    else s.rig.x = s.slope.left[r] + 3;
    run(s, GO, 24);
    finishEarly(s);
    let top = 0, bottom = 0;
    for (let i = 0; i < s.snow.groomed.length; i++) {
      if (Math.floor(i / s.snow.cols) < s.snow.rows / 2) top += s.snow.groomed[i]; else bottom += s.snow.groomed[i];
    }
    return { top, bottom, s };
  };

  it('snow buries the top and spares the bottom', () => {
    const { top, bottom } = stripe(['cloud', 'snow', 'cloud']);
    const calm = stripe(['cloud', 'cloud', 'cloud']);
    expect(top).toBeLessThan(calm.top * 0.4);
    expect(bottom).toBeGreaterThan(calm.bottom * 0.95);
  });

  it('wind drifts onto the side it blows toward', () => {
    const lee = stripe(['cloud', 'wind', 'cloud'], 1, true);
    const windward = stripe(['cloud', 'wind', 'cloud'], 1, false);
    expect(lee.top + lee.bottom).toBeLessThan((windward.top + windward.bottom) * 0.6);
  });

  it('a freeze after a thaw ices rough snow low down, not corduroy', () => {
    const { s } = stripe(['thaw', 'freeze', 'clear']);
    let roughIce = 0, cordIce = 0;
    for (let i = 0; i < s.snow.ice.length; i++) {
      if (!s.snow.piste[i] || Math.floor(i / s.snow.cols) < s.snow.rows * 0.6) continue;
      if (s.snow.groomed[i] > 0.5) cordIce = Math.max(cordIce, s.snow.ice[i]);
      else roughIce = Math.max(roughIce, s.snow.ice[i]);
    }
    expect(roughIce).toBeGreaterThan(0.6);
    expect(cordIce).toBeLessThan(0.2);
  });

  it('cold air sets corduroy sooner', () => {
    const at = (kind: 'clear' | 'thaw') => {
      const s = make(1, 'green', fixedWeather([kind, kind, kind]));
      run(s, GO, 12);
      run(s, { ...GO, throttle: 0 }, 50);
      return scoreShift(s).unset;
    };
    expect(at('clear')).toBe(0);
    expect(at('thaw')).toBeGreaterThan(2);
  });

  it('forecasts are right about as often as they claim', () => {
    const right = [0, 0, 0];
    const n = 2000;
    let claim: number[] = [];
    for (let seed = 1; seed <= n; seed++) {
      const w = generateWeather(seed);
      claim = w.forecast.map((f) => f.confidence);
      w.slots.forEach((s, i) => { if (s.kind === w.forecast[i].kind) right[i]++; });
    }
    right.forEach((r, i) => expect(Math.abs(r / n - claim[i])).toBeLessThan(0.04));
  });
});

describe('guests', () => {
  it('the après crowd warns you, then sledges through your work', () => {
    let seed = 1;
    while (!generateSlope('blue', seed).crowds.includes('apres')) seed++;
    const s = make(seed, 'blue');
    s.snow.groomed.fill(1);
    run(s, { ...GO, throttle: 0 }, s.sledgeTime - 5);
    expect(s.news.at(-1)?.text).toContain('sledges');
    const before = scoreShift(s).unset + scoreShift(s).corduroy;
    run(s, { ...GO, throttle: 0 }, 30);
    expect(scoreShift(s).unset + scoreShift(s).corduroy).not.toBe(before);
    expect(s.snow.groomed.filter((g) => g === 0).length).toBeGreaterThan(1000);
  });
});
