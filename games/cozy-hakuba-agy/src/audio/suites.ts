import { DrumHitName } from './fxRack';

export interface MusicEvent {
  step: number; // 16th-note index within the 16-bar (256-step) loop (0..255)
  notes?: string[]; // Single note or chord notes (strummed for jazz/clean!)
  durSteps?: number;
  velocity: number;
  drum?: DrumHitName;
  strumMs?: number;
}

export interface IndieSuite {
  id: 'winter' | 'green';
  title: string;
  subtitle: string;
  bpm: number;
  totalSteps: number; // 128 steps = 8 rich bars (seamless loop)
  jazz: MusicEvent[];
  clean: MusicEvent[];
  bass: MusicEvent[];
  drums: MusicEvent[];
}

/**
 * Helper to build an 8-bar (128 sixteenth-note steps) Japanese Indie Rock / Dream-Pop Suite
 * inspired by Hitsujibungaku, Kinoko Teikoku, Flower Flower, Tiny Yawn, Gestalt Girl, and
 * Mass of the Fermenting Dregs.
 */
function buildWinterSuite(): IndieSuite {
  // Key of D Major / B Minor (96 BPM) — Bittersweet shimmering winter warmth
  // 8-bar progression:
  // Bar 0: Gmaj7  | Bar 1: Aadd9 | Bar 2: Bm7    | Bar 3: F#m7
  // Bar 4: Em9    | Bar 5: F#m7  | Bar 6: Gmaj7  | Bar 7: A6sus4
  const chords = [
    { bar: 0, jazz: ['G2', 'D3', 'F#3', 'B3', 'D4'], arp: ['B3', 'D4', 'F#4', 'A4', 'B4', 'A4', 'F#4', 'D4'], bass: ['G2', 'G2', 'D3', 'B2'] },
    { bar: 1, jazz: ['A2', 'E3', 'A3', 'B3', 'C#4'], arp: ['C#4', 'E4', 'A4', 'B4', 'A4', 'E4', 'C#4', 'B3'], bass: ['A2', 'A2', 'E3', 'C#3'] },
    { bar: 2, jazz: ['B2', 'F#3', 'A3', 'D4', 'F#4'], arp: ['D4', 'F#4', 'A4', 'D5', 'B4', 'A4', 'F#4', 'D4'], bass: ['B2', 'B2', 'F#3', 'A2'] },
    { bar: 3, jazz: ['F#2', 'C#3', 'E3', 'A3', 'C#4'], arp: ['C#4', 'E4', 'A4', 'B4', 'A4', 'E4', 'F#4', 'E4'], bass: ['Gb2', 'Gb2', 'C#3', 'E3'] },
    { bar: 4, jazz: ['E2', 'B2', 'F#3', 'G3', 'D4'], arp: ['G3', 'B3', 'D4', 'F#4', 'G4', 'F#4', 'D4', 'B3'], bass: ['E2', 'E2', 'B2', 'D3'] },
    { bar: 5, jazz: ['F#2', 'C#3', 'E3', 'A3', 'C#4'], arp: ['A3', 'C#4', 'E4', 'A4', 'B4', 'A4', 'E4', 'C#4'], bass: ['Gb2', 'Gb2', 'A2', 'C#3'] },
    { bar: 6, jazz: ['G2', 'D3', 'F#3', 'B3', 'D4'], arp: ['B3', 'D4', 'F#4', 'B4', 'D5', 'B4', 'A4', 'F#4'], bass: ['G2', 'G2', 'D3', 'G3'] },
    { bar: 7, jazz: ['A2', 'E3', 'F#3', 'B3', 'D4'], arp: ['D4', 'E4', 'A4', 'B4', 'A4', 'F#4', 'E4', 'D4'], bass: ['A2', 'A2', 'E3', 'D3'] },
  ];

  const jazz: MusicEvent[] = [];
  const clean: MusicEvent[] = [];
  const bass: MusicEvent[] = [];
  const drums: MusicEvent[] = [];

  for (const c of chords) {
    const base = c.bar * 16;

    // Lush rolled shoegaze Jazz Guitar chords (downbeat + gentle syncopated swell on beat 3.5)
    jazz.push({ step: base + 0, notes: c.jazz, durSteps: 10, velocity: 0.56, strumMs: 22 });
    jazz.push({ step: base + 10, notes: c.jazz.slice(1), durSteps: 6, velocity: 0.42, strumMs: 16 });

    // Sparkling Hitsujibungaku / Tiny Yawn clean single-coil 8th-note arpeggios
    c.arp.forEach((n, i) => {
      const accent = i === 0 || i === 3 || i === 4 ? 0.62 : 0.46;
      clean.push({ step: base + i * 2, notes: [n], durSteps: 3, velocity: accent });
    });

    // Expressive melodic J-rock bass (driving 8th-note feel with octave pops)
    bass.push({ step: base + 0, notes: [c.bass[0]], durSteps: 4, velocity: 0.78 });
    bass.push({ step: base + 4, notes: [c.bass[1]], durSteps: 2, velocity: 0.62 });
    bass.push({ step: base + 6, notes: [c.bass[2]], durSteps: 4, velocity: 0.72 });
    bass.push({ step: base + 10, notes: [c.bass[1]], durSteps: 2, velocity: 0.6 });
    bass.push({ step: base + 12, notes: [c.bass[3]], durSteps: 4, velocity: 0.7 });

    // Tight cozy Japanese indie drum groove
    drums.push({ step: base + 0, drum: 'kick', velocity: 0.78 });
    drums.push({ step: base + 4, drum: 'snare', velocity: 0.64 });
    drums.push({ step: base + 6, drum: 'kick', velocity: 0.56 });
    drums.push({ step: base + 10, drum: 'kick', velocity: 0.68 });
    drums.push({ step: base + 12, drum: 'snare', velocity: 0.68 });
    drums.push({ step: base + 15, drum: 'ghost', velocity: 0.34 });

    // 8th-note hi-hats with gentle open-hat shimmer at end of bars 3 and 7
    for (let h = 0; h < 16; h += 2) {
      const isOpen = (c.bar === 3 || c.bar === 7) && h === 14;
      drums.push({
        step: base + h,
        drum: isOpen ? 'hat_o' : 'hat_c',
        velocity: h % 4 === 0 ? 0.46 : 0.32,
      });
    }
  }

  return {
    id: 'winter',
    title: 'Shirouma Snowfall',
    subtitle: 'Winter Indie Dream-Pop · 96 BPM',
    bpm: 96,
    totalSteps: 128,
    jazz,
    clean,
    bass,
    drums,
  };
}

function buildGreenSuite(): IndieSuite {
  // Key of E Major / C# Minor (108 BPM) — Buoyant Flower Flower / Gestalt Girl / Tiny Yawn breeze
  // 8-bar progression:
  // Bar 0: Amaj7 | Bar 1: B6   | Bar 2: G#m7  | Bar 3: C#m9
  // Bar 4: F#m9  | Bar 5: G#m7 | Bar 6: Amaj7 | Bar 7: Badd11
  const chords = [
    { bar: 0, jazz: ['A2', 'E3', 'G#3', 'C#4', 'E4'], arp: ['E4', 'G#4', 'B4', 'C#5', 'B4', 'G#4', 'E4', 'C#4'], bass: ['A2', 'E3', 'A2', 'G#2'] },
    { bar: 1, jazz: ['B2', 'F#3', 'G#3', 'D#4', 'F#4'], arp: ['F#4', 'G#4', 'B4', 'D#5', 'B4', 'G#4', 'F#4', 'E4'], bass: ['B2', 'F#3', 'B2', 'A2'] },
    { bar: 2, jazz: ['G#2', 'D#3', 'F#3', 'B3', 'D#4'], arp: ['D#4', 'F#4', 'B4', 'C#5', 'B4', 'F#4', 'D#4', 'B3'], bass: ['Ab2', 'Eb3', 'Ab2', 'B2'] },
    { bar: 3, jazz: ['C#3', 'G#3', 'B3', 'D#4', 'E4'], arp: ['E4', 'G#4', 'B4', 'E5', 'D#5', 'B4', 'G#4', 'E4'], bass: ['C#3', 'G#3', 'B2', 'C#3'] },
    { bar: 4, jazz: ['F#2', 'C#3', 'E3', 'G#3', 'A3'], arp: ['C#4', 'E4', 'G#4', 'B4', 'A4', 'G#4', 'E4', 'C#4'], bass: ['Gb2', 'C#3', 'E3', 'Gb2'] },
    { bar: 5, jazz: ['G#2', 'D#3', 'F#3', 'B3', 'D#4'], arp: ['D#4', 'F#4', 'B4', 'D#5', 'C#5', 'B4', 'F#4', 'D#4'], bass: ['Ab2', 'Eb3', 'Gb3', 'Ab2'] },
    { bar: 6, jazz: ['A2', 'E3', 'G#3', 'C#4', 'E4'], arp: ['E4', 'G#4', 'C#5', 'E5', 'D#5', 'C#5', 'B4', 'G#4'], bass: ['A2', 'E3', 'G#3', 'E3'] },
    { bar: 7, jazz: ['B2', 'F#3', 'A3', 'D#4', 'E4'], arp: ['F#4', 'B4', 'D#5', 'E5', 'D#5', 'B4', 'F#4', 'E4'], bass: ['B2', 'F#3', 'A3', 'F#3'] },
  ];

  const jazz: MusicEvent[] = [];
  const clean: MusicEvent[] = [];
  const bass: MusicEvent[] = [];
  const drums: MusicEvent[] = [];

  for (const c of chords) {
    const base = c.bar * 16;

    // Brighter syncopated indie chord strums
    jazz.push({ step: base + 0, notes: c.jazz, durSteps: 6, velocity: 0.52, strumMs: 16 });
    jazz.push({ step: base + 6, notes: c.jazz.slice(1), durSteps: 6, velocity: 0.44, strumMs: 14 });
    jazz.push({ step: base + 12, notes: c.jazz.slice(1), durSteps: 4, velocity: 0.48, strumMs: 12 });

    // Twinkly math-pop clean guitar arpeggios
    c.arp.forEach((n, i) => {
      const accent = i === 0 || i === 3 || i === 6 ? 0.64 : 0.48;
      clean.push({ step: base + i * 2, notes: [n], durSteps: 2.5, velocity: accent });
    });

    // Bouncy melodic bassline
    bass.push({ step: base + 0, notes: [c.bass[0]], durSteps: 3, velocity: 0.78 });
    bass.push({ step: base + 3, notes: [c.bass[0]], durSteps: 3, velocity: 0.64 });
    bass.push({ step: base + 6, notes: [c.bass[1]], durSteps: 4, velocity: 0.74 });
    bass.push({ step: base + 10, notes: [c.bass[2]], durSteps: 2, velocity: 0.62 });
    bass.push({ step: base + 12, notes: [c.bass[3]], durSteps: 4, velocity: 0.72 });

    // Upbeat Flower Flower / Gestalt Girl drum groove
    drums.push({ step: base + 0, drum: 'kick', velocity: 0.8 });
    drums.push({ step: base + 4, drum: 'snare', velocity: 0.66 });
    drums.push({ step: base + 7, drum: 'kick', velocity: 0.6 });
    drums.push({ step: base + 10, drum: 'kick', velocity: 0.72 });
    drums.push({ step: base + 12, drum: 'snare', velocity: 0.7 });
    if (c.bar === 3 || c.bar === 7) {
      drums.push({ step: base + 14, drum: 'tom', velocity: 0.56 });
      drums.push({ step: base + 15, drum: 'snare', velocity: 0.52 });
    }

    for (let h = 0; h < 16; h += 2) {
      const isOpen = h === 14 && c.bar % 2 === 1;
      drums.push({
        step: base + h,
        drum: isOpen ? 'hat_o' : 'hat_c',
        velocity: h % 4 === 0 ? 0.48 : 0.34,
      });
    }
  }

  return {
    id: 'green',
    title: 'Hakuba Breeze',
    subtitle: 'Green Season Indie Pop · 108 BPM',
    bpm: 108,
    totalSteps: 128,
    jazz,
    clean,
    bass,
    drums,
  };
}

export const WINTER_SUITE = buildWinterSuite();
export const GREEN_SUITE = buildGreenSuite();
