import { GRADES, TUNING } from './content';
import { makeRng } from './rng';
import type { CrowdId, GradeId, Obstacle, Slope } from './types';

const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

export function generateSlope(grade: GradeId, seed: number): Slope {
  const g = GRADES[grade];
  const rng = makeRng(seed * 7919 + 17);
  const m = TUNING.margin;
  const cell = TUNING.cell;
  const width = g.width + g.widthVar + g.wander * 2 + m * 2;
  const height = g.length + m * 2;
  const cols = Math.round(width / cell);
  const rows = Math.round(height / cell);

  // Two slow waves bend the centre line; another varies the width. Extremes stay inside the margin.
  const p1 = rng() * 6.28, p2 = rng() * 6.28, p3 = rng() * 6.28;
  const left = new Float32Array(rows), right = new Float32Array(rows), pitch = new Float32Array(rows);
  const mainLeft = new Float32Array(rows), mainRight = new Float32Array(rows);
  const p4 = rng() * 6.28;

  const steepBands: Slope['steepBands'] = [];
  const room = (g.length - 40) / Math.max(1, g.steepBands);
  for (let i = 0; i < g.steepBands; i++) {
    const from = m + 20 + room * i + rng() * Math.max(0, room - g.steepLength);
    steepBands.push({ from, to: from + g.steepLength });
  }
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * cell;
    const t = (y - m) / g.length;
    const centre = width / 2 + g.wander * (0.65 * Math.sin(t * 5 + p1) + 0.35 * Math.sin(t * 9 + p2));
    const half = (g.width + g.widthVar * Math.sin(t * 7 + p3)) / 2;
    left[r] = centre - half;
    right[r] = centre + half;
    // The main run swings from side to side within the piste.
    const run = half * 2 * g.mainRun;
    mainLeft[r] = centre + (half - run / 2 - 2) * 0.9 * Math.sin(t * 5.5 + p4) - run / 2;
    mainRight[r] = mainLeft[r] + run;
    let p = g.pitch;
    for (const b of steepBands) p = Math.max(p, g.pitch + (g.steep - g.pitch) * ease((y - b.from) / 6) * ease((b.to - y) / 6));
    pitch[r] = p;
  }

  // Lift pylons share a line; tree islands go anywhere with room to pass on both sides.
  const obstacles: Obstacle[] = [];
  const pylonAt = 0.25 + rng() * 0.5;
  for (let i = 0; i < g.pylons; i++) {
    const y = m + g.length * ((i + 0.5) / g.pylons);
    const r = Math.floor(y / cell);
    obstacles.push({ kind: 'pylon', x: left[r] + (right[r] - left[r]) * pylonAt, y, r: 0.8 });
  }
  for (let tries = 0, placed = 0; placed < g.trees && tries < 60; tries++) {
    const y = m + 15 + rng() * (g.length - 30);
    const r = Math.floor(y / cell);
    const x = left[r] + 10 + rng() * (right[r] - left[r] - 20);
    if (obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < 14)) continue;
    obstacles.push({ kind: 'tree', x, y, r: 1.2 + rng() * 0.6 });
    placed++;
  }

  const crowds: CrowdId[] = [];
  const pool = [...g.crowdPool] as CrowdId[];
  while (crowds.length < g.crowds && pool.length) {
    const pick = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    if (!crowds.includes(pick)) crowds.push(pick);
  }
  return {
    name: g.names[Math.floor(rng() * g.names.length)], grade, seed, width, height, margin: m, length: g.length,
    cols, rows, left, right, pitch, mainLeft, mainRight, steepBands, obstacles, crowds,
  };
}

export const rowAt = (s: Slope, y: number): number => Math.min(s.rows - 1, Math.max(0, Math.floor(y / TUNING.cell)));

export function onPiste(s: Slope, x: number, y: number): boolean {
  if (y < s.margin || y > s.height - s.margin) return false;
  const r = rowAt(s, y);
  return x > s.left[r] && x < s.right[r];
}
