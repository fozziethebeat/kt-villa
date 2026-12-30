import { GRADES, TUNING } from './content';
import { makeRng } from './rng';
import { onPiste, rowAt } from './slope';
import type { LostItem, Slope } from './types';

/** The slope as a grid of snow cells. */
export interface Snow {
  cols: number; rows: number; cell: number; baseDepth: number;
  /** Packed snow, metres. This is what the blade moves. */
  depth: Float32Array;
  /** Loose new snow lying on top, metres. Tracks and tiller press it down. */
  fresh: Float32Array;
  /** 0 smooth .. 1 churned. */
  rough: Float32Array;
  /** 0 none .. 1 solid ice. */
  ice: Float32Array;
  /** Corduroy quality, 0 none .. 1 perfect. */
  groomed: Float32Array;
  /** Value of the shift's cure clock when this cell was tilled. */
  tilledAt: Float32Array;
  /** Tiller heading, radians, and metres from its centre line, so ribs follow the driven path. */
  angle: Float32Array;
  lane: Float32Array;
  /** Score weight: 0 off piste, 1 on it, 2 on the main run. */
  piste: Uint8Array;
  /** Sum of piste weights. */
  pisteCells: number;
  /** Rows changed since the renderer last looked. */
  dirtyMin: number; dirtyMax: number;
  /** Why this cell last lost its corduroy (see Cause), 0 if it never did. */
  cause: Uint8Array;
  /** 1 if set corduroy here was driven over, restarting its setting time. */
  redone: Uint8Array;
}

export const Cause = { none: 0, rig: 1, spill: 2, snow: 3, wind: 4, sledge: 5 } as const;

/** Smooth value noise, roughly -1..1. */
export function valueNoise(rng: () => number, cols: number, rows: number, stepX: number, stepY = stepX): Float32Array {
  const gw = Math.ceil(cols / stepX) + 2;
  const gh = Math.ceil(rows / stepY) + 2;
  const g = Float32Array.from({ length: gw * gh }, () => rng() * 2 - 1);
  const out = new Float32Array(cols * rows);
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let r = 0; r < rows; r++) {
    const gy = Math.floor(r / stepY);
    const fy = ease(r / stepY - gy);
    for (let c = 0; c < cols; c++) {
      const gx = Math.floor(c / stepX);
      const fx = ease(c / stepX - gx);
      const i = gy * gw + gx;
      const top = g[i] + (g[i + 1] - g[i]) * fx;
      const bottom = g[i + gw] + (g[i + gw + 1] - g[i + gw]) * fx;
      out[r * cols + c] = top + (bottom - top) * fy;
    }
  }
  return out;
}

/** Yesterday's guests decide what state the slope is in. */
export function createSnow(slope: Slope): { snow: Snow; items: LostItem[] } {
  const g = GRADES[slope.grade];
  const rng = makeRng(slope.seed);
  const { cols, rows, crowds } = slope;
  const cell = TUNING.cell;
  const n = cols * rows;
  const f = () => new Float32Array(n);
  const snow: Snow = {
    cols, rows, cell, baseDepth: TUNING.baseDepth,
    depth: f(), fresh: f(), rough: f(), ice: f(), groomed: f(), tilledAt: f(), angle: f(), lane: f(),
    cause: new Uint8Array(n), redone: new Uint8Array(n),
    piste: new Uint8Array(n), pisteCells: 0, dirtyMin: 0, dirtyMax: rows - 1,
  };
  const has = (c: string) => (crowds as string[]).includes(c);
  const bumps = valueNoise(rng, cols, rows, TUNING.mogulSize / 2 / cell);
  const patches = valueNoise(rng, cols, rows, 24 / cell);
  const scrape = valueNoise(rng, cols, rows, 7 / cell);

  const spot = (from: number, to: number, inset: number) => {
    const y = slope.margin + slope.length * (from + rng() * (to - from));
    const r = rowAt(slope, y);
    return { x: slope.left[r] + inset + rng() * (slope.right[r] - slope.left[r] - inset * 2), y };
  };
  const bare = Array.from({ length: g.bareSpots }, () => ({ ...spot(0.05, 0.95, 2), r: 2 + rng() * 2 }));
  const kickers = has('parkKids') ? Array.from({ length: 3 }, () => ({ ...spot(0.2, 0.85, 5), r: 2.4 })) : [];
  const stomped = has('influencers') ? Array.from({ length: 2 }, () => ({ ...spot(0.05, 0.6, 5), r: 6 })) : [];

  let sum = 0;
  let counted = 0;
  for (let r = 0; r < rows; r++) {
    const y = (r + 0.5) * cell;
    const t = (y - slope.margin) / slope.length;
    const steepness = g.steep > g.pitch ? (slope.pitch[r] - g.pitch) / (g.steep - g.pitch) : 0;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = (c + 0.5) * cell;
      const inside = onPiste(slope, x, y);
      const wear = 0.65 + 0.35 * patches[i];
      let d = snow.baseDepth + bumps[i] * g.moguls * wear;
      let rough = inside ? Math.min(1, 0.35 + 0.4 * wear + rng() * 0.25) : 0.15;
      if (inside && has('experts') && steepness > 0.3) {
        d += 0.3 * steepness * Math.sin(x * 1.5 + Math.sin(y * 0.7)) * Math.sin(y * 1.25);
        rough = 1;
      }
      if (inside && has('beginners') && t > 0.62) snow.ice[i] = Math.min(1, Math.max(0, (scrape[i] - 0.12) * 5));
      for (const b of bare) {
        const k = Math.hypot(x - b.x, y - b.y) / b.r;
        if (k < 1) d *= 0.15 + 0.85 * k * k;
      }
      for (const b of kickers) {
        const k = Math.hypot((x - b.x) / b.r, (y - b.y) / (b.r * 1.4));
        if (k < 1) d += 0.75 * (1 - k * k);
      }
      for (const b of stomped) {
        if (Math.hypot(x - b.x, y - b.y) < b.r) { d += (rng() - 0.6) * 0.3; rough = 1; }
      }
      snow.depth[i] = Math.max(0, d);
      snow.rough[i] = rough;
      if (inside && !slope.obstacles.some((o) => Math.hypot(x - o.x, y - o.y) < o.r + 0.6)) {
        snow.piste[i] = x > slope.mainLeft[r] && x < slope.mainRight[r] ? TUNING.mainRunWeight : 1;
        snow.pisteCells += snow.piste[i];
        counted++;
        sum += snow.depth[i];
      }
    }
  }
  // A touch more snow than needed, so a tidy driver can fill every hole.
  const lift = snow.baseDepth * 1.005 - sum / counted;
  for (let i = 0; i < n; i++) if (snow.piste[i]) snow.depth[i] = Math.max(0, snow.depth[i] + lift);

  const lost = has('beginners') ? ['glove', 'pole', 'goggles'] : has('influencers') ? ['ring light', 'drone'] : ['phone'];
  const items: LostItem[] = lost.map((kind) => ({ kind, ...spot(0.15, 0.9, 4), state: 'lying' }));
  return { snow, items };
}

/** Visit every cell whose centre is inside a rectangle centred on (x, y) and aligned to heading. */
export function forRect(
  s: Snow, x: number, y: number, heading: number, along: number, across: number, fn: (i: number, lateral: number) => void,
): void {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const hx = (Math.abs(cos) * along + Math.abs(sin) * across) / 2;
  const hy = (Math.abs(sin) * along + Math.abs(cos) * across) / 2;
  const c0 = Math.max(0, Math.floor((x - hx) / s.cell));
  const c1 = Math.min(s.cols - 1, Math.floor((x + hx) / s.cell));
  const r0 = Math.max(0, Math.floor((y - hy) / s.cell));
  const r1 = Math.min(s.rows - 1, Math.floor((y + hy) / s.cell));
  if (r0 > r1 || c0 > c1) return;
  s.dirtyMin = Math.min(s.dirtyMin, r0);
  s.dirtyMax = Math.max(s.dirtyMax, r1);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const dx = (c + 0.5) * s.cell - x;
      const dy = (r + 0.5) * s.cell - y;
      const lateral = dy * cos - dx * sin;
      if (Math.abs(dx * cos + dy * sin) <= along / 2 && Math.abs(lateral) <= across / 2) fn(r * s.cols + c, lateral);
    }
  }
}

/** Total packed snow in cubic metres. */
export function snowVolume(s: Snow): number {
  let v = 0;
  for (let i = 0; i < s.depth.length; i++) v += s.depth[i];
  return v * s.cell * s.cell;
}
