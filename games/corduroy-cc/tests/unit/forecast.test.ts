import { describe, expect, it } from 'vitest';
import { makeTriage } from '../../src/sim/bot';
import { stepShift } from '../../src/sim/shift';
import { fixedWeather } from '../../src/sim/weather';
import { make, mean, play } from './helpers';

const SEEDS = [1, 2, 3, 4, 5];

describe('forecast', () => {
  it('a forecast changes the route and pays off when snow is coming', () => {
    const storm = fixedWeather(['cloud', 'snow', 'clear']);
    const topShare = (use: boolean) => mean(SEEDS.map((seed) => {
      const s = make(seed, 'black', storm);
      const bot = makeTriage(s, use);
      while (s.time < 90) stepShift(s, bot());
      let top = 0, all = 0;
      s.snow.groomed.forEach((g, i) => { all += g; if (i < s.snow.groomed.length * 0.45) top += g; });
      return top / all;
    }));
    const [blind, aware] = [topShare(false), topShare(true)];
    const score = (use: boolean) => mean(SEEDS.map((seed) => { const s = make(seed, 'black', storm); return play(s, makeTriage(s, use)).total; }));
    const [b, a] = [score(false), score(true)];
    console.log(`storm at 01:00: share groomed up top by 00:42 ${blind.toFixed(2)} -> ${aware.toFixed(2)}, score ${b.toFixed(1)} -> ${a.toFixed(1)}`);
    expect(aware).toBeLessThan(blind - 0.15);
    expect(a).toBeGreaterThan(b + 2);
  });
});
