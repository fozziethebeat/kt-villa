import { TUNING, WEATHER } from './content';
import { makeRng } from './rng';
import type { Weather, WeatherKind, WeatherSlot } from './types';

const DECOYS: WeatherKind[] = ['cloud', 'clear', 'snow', 'wind'];

export function generateWeather(seed: number): Weather {
  const rng = makeRng(seed * 104729 + 5);
  const total = WEATHER.fronts.reduce((n, f) => n + f.weight, 0);
  let roll = rng() * total;
  const front = WEATHER.fronts.find((f) => (roll -= f.weight) < 0) ?? WEATHER.fronts[0];
  const dir = rng() < 0.5 ? -1 : 1;
  const slot = (kind: WeatherKind): WeatherSlot => ({ kind, dir: kind === 'wind' ? dir : 0 });
  const slots = (front.slots as WeatherKind[]).map(slot);
  const forecast = slots.map((real, i) => {
    const confidence = WEATHER.confidence[i];
    const wrong = rng() > confidence;
    const others = DECOYS.filter((k) => k !== real.kind);
    const decoy = others[Math.floor(rng() * others.length)];
    return { ...(wrong ? slot(decoy) : real), confidence };
  });
  return { slots, forecast };
}

export function fixedWeather(kinds: WeatherKind[], dir: -1 | 1 = 1): Weather {
  const slots = kinds.map((kind) => ({ kind, dir: kind === 'wind' ? dir : 0 }) as WeatherSlot);
  return { slots, forecast: slots.map((s) => ({ ...s, confidence: 1 })) };
}

export const slotIndex = (time: number): number => Math.min(2, Math.floor(time / TUNING.slotSeconds));
