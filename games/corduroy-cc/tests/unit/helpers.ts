import type { Bot } from '../../src/sim/bot';
import { createShift, scoreShift, STEP, stepShift, type Shift } from '../../src/sim/shift';
import type { GradeId, ShiftInput, Weather } from '../../src/sim/types';
import { fixedWeather } from '../../src/sim/weather';

export const CALM = fixedWeather(['cloud', 'cloud', 'cloud']);
export const GO: ShiftInput = { throttle: 1, turn: 0, blade: true, tiller: true };
export const make = (seed = 1, grade: GradeId = 'green', weather: Weather = CALM) => createShift({ grade, seed, weather });
export function run(s: Shift, input: ShiftInput, seconds: number): void {
  for (let t = 0; t < seconds; t += STEP) stepShift(s, input);
}
export function play(s: Shift, bot: Bot, change: Partial<ShiftInput> = {}) {
  while (!s.done) stepShift(s, { ...bot(), ...change });
  return scoreShift(s);
}
export const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
