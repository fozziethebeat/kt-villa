import { describe, expect, it } from 'vitest';
import { makeLawnmower, makeTriage } from '../../src/sim/bot';
import { createShift } from '../../src/sim/shift';
import { mean, play } from './helpers';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const natural = (grade: 'green' | 'black', seed: number) => createShift({ grade, seed });

describe('balance', () => {
  it('planning beats neat rows on blacks (design pillar 2)', () => {
    const rows = SEEDS.map((seed) => { const s = natural('black', seed); return play(s, makeLawnmower(s)).total; });
    const plan = SEEDS.map((seed) => { const s = natural('black', seed); return play(s, makeTriage(s)).total; });
    console.log(`black: rows ${mean(rows).toFixed(1)}, plan ${mean(plan).toFixed(1)}`);
    expect(mean(plan)).toBeGreaterThan(mean(rows) + 4);
    expect(plan.filter((p, i) => p > rows[i]).length).toBeGreaterThanOrEqual(8);
  });

  it('greens are kind to beginners', () => {
    const stars = SEEDS.slice(0, 6).map((seed) => { const s = natural('green', seed); return play(s, makeLawnmower(s)).stars; });
    console.log(`green stars: ${stars.join(' ')}`);
    expect(mean(stars)).toBeGreaterThanOrEqual(3);
  });
});
