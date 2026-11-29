export type BandBusName = 'clean' | 'jazz' | 'bass' | 'drums';

interface SampleEntry {
  midi: number;
  url: string;
  buffer?: AudioBuffer;
}

const NOTE_OFFSETS: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

export function noteToMidi(note: string): number {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`Invalid note: ${note}`);
  return (Number(m[2]) + 1) * 12 + NOTE_OFFSETS[m[1]];
}

const CLEAN_SAMPLES: SampleEntry[] = [
  { midi: noteToMidi('A2'), url: '/audio/samples/clean_A2.m4a' },
  { midi: noteToMidi('D3'), url: '/audio/samples/clean_D3.m4a' },
  { midi: noteToMidi('G3'), url: '/audio/samples/clean_G3.m4a' },
  { midi: noteToMidi('B3'), url: '/audio/samples/clean_B3.m4a' },
  { midi: noteToMidi('E4'), url: '/audio/samples/clean_E4.m4a' },
  { midi: noteToMidi('G4'), url: '/audio/samples/clean_G4.m4a' },
  { midi: noteToMidi('B4'), url: '/audio/samples/clean_B4.m4a' },
  { midi: noteToMidi('D5'), url: '/audio/samples/clean_D5.m4a' },
];

const JAZZ_SAMPLES: SampleEntry[] = [
  { midi: noteToMidi('E2'), url: '/audio/samples/jazz_E2.m4a' },
  { midi: noteToMidi('A2'), url: '/audio/samples/jazz_A2.m4a' },
  { midi: noteToMidi('D3'), url: '/audio/samples/jazz_D3.m4a' },
  { midi: noteToMidi('G3'), url: '/audio/samples/jazz_G3.m4a' },
  { midi: noteToMidi('B3'), url: '/audio/samples/jazz_B3.m4a' },
  { midi: noteToMidi('E4'), url: '/audio/samples/jazz_E4.m4a' },
];

const BASS_SAMPLES: SampleEntry[] = [
  { midi: noteToMidi('E2'), url: '/audio/samples/bass_E2.m4a' },
  { midi: noteToMidi('Gb2'), url: '/audio/samples/bass_Gb2.m4a' },
  { midi: noteToMidi('A2'), url: '/audio/samples/bass_A2.m4a' },
  { midi: noteToMidi('C3'), url: '/audio/samples/bass_C3.m4a' },
  { midi: noteToMidi('Eb3'), url: '/audio/samples/bass_Eb3.m4a' },
  { midi: noteToMidi('Gb3'), url: '/audio/samples/bass_Gb3.m4a' },
  { midi: noteToMidi('A3'), url: '/audio/samples/bass_A3.m4a' },
];

export type DrumHitName = 'kick' | 'snare' | 'ghost' | 'rim' | 'hat_c' | 'hat_o' | 'tom';

const DRUM_URLS: Record<DrumHitName, string> = {
  kick: '/audio/samples/drum_kick.m4a',
  snare: '/audio/samples/drum_snare.m4a',
  ghost: '/audio/samples/drum_ghost.m4a',
  rim: '/audio/samples/drum_rim.m4a',
  hat_c: '/audio/samples/drum_hat_c.m4a',
  hat_o: '/audio/samples/drum_hat_o.m4a',
  tom: '/audio/samples/drum_tom.m4a',
};

/**
 * Generates a warm stereo Hall / Plate reverb impulse response buffer
 * for authentic dream-pop / shoegaze guitar atmosphere.
 */
function createWarmReverbIR(ctx: AudioContext, durationSec = 2.6, decay = 2.8): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * durationSec);
  const ir = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      const white = Math.random() * 2 - 1;
      // Gentle one-pole low-pass so reverb tail sounds warm and silky, never harsh
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env * 0.45;
    }
  }
  return ir;
}

export class ShoegazeFXRack {
  public readonly ctx: AudioContext;
  public readonly masterGain: GainNode;
  public readonly vanFilter: BiquadFilterNode;

  private readonly busGains: Record<BandBusName, GainNode>;
  private readonly cleanInput: GainNode;
  private readonly jazzInput: GainNode;
  private readonly bassInput: GainNode;
  private readonly drumInput: GainNode;

  private readonly drumBuffers: Partial<Record<DrumHitName, AudioBuffer>> = {};
  public loaded = false;

  constructor() {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    // Master chain: Van Cozy Filter -> Glue Compressor -> Master Gain -> Speakers
    this.vanFilter = this.ctx.createBiquadFilter();
    this.vanFilter.type = 'lowpass';
    this.vanFilter.frequency.value = 18500;
    this.vanFilter.Q.value = 0.7;

    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.012;
    compressor.release.value = 0.18;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.72;

    this.vanFilter.connect(compressor);
    compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // Shared Warm Shoegaze Hall Reverb
    const reverb = this.ctx.createConvolver();
    reverb.buffer = createWarmReverbIR(this.ctx, 2.7, 2.6);
    const reverbReturn = this.ctx.createGain();
    reverbReturn.gain.value = 0.48;
    reverb.connect(reverbReturn);
    reverbReturn.connect(this.vanFilter);

    // Stereo Chorus LFO (classic Japanese indie / dream-pop shimmer)
    const chorusLfo = this.ctx.createOscillator();
    chorusLfo.type = 'sine';
    chorusLfo.frequency.value = 0.42;
    const chorusDepth = this.ctx.createGain();
    chorusDepth.gain.value = 0.0045;
    chorusLfo.connect(chorusDepth);
    chorusLfo.start();

    // 1. CLEAN GUITAR BUS (HPF -> Chorus -> Dotted-8th Tape Delay -> Reverb)
    this.cleanInput = this.ctx.createGain();
    const cleanBusGain = this.ctx.createGain();
    cleanBusGain.gain.value = 0.62;
    const cleanHPF = this.ctx.createBiquadFilter();
    cleanHPF.type = 'highpass';
    cleanHPF.frequency.value = 150;

    const cleanChorus = this.ctx.createDelay(0.05);
    cleanChorus.delayTime.value = 0.016;
    chorusDepth.connect(cleanChorus.delayTime);

    // Warm Tape Delay (dotted eighth feel)
    const delayNode = this.ctx.createDelay(1.0);
    delayNode.delayTime.value = 0.312;
    const delayLP = this.ctx.createBiquadFilter();
    delayLP.type = 'lowpass';
    delayLP.frequency.value = 2100;
    const delayFeedback = this.ctx.createGain();
    delayFeedback.gain.value = 0.34;
    const delayWet = this.ctx.createGain();
    delayWet.gain.value = 0.28;

    delayNode.connect(delayLP);
    delayLP.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayLP.connect(delayWet);

    const cleanReverbSend = this.ctx.createGain();
    cleanReverbSend.gain.value = 0.55;

    this.cleanInput.connect(cleanHPF);
    cleanHPF.connect(cleanBusGain);
    cleanHPF.connect(cleanChorus);
    cleanChorus.connect(cleanBusGain);
    cleanBusGain.connect(this.vanFilter);
    cleanBusGain.connect(delayNode);
    delayWet.connect(this.vanFilter);
    cleanBusGain.connect(cleanReverbSend);
    cleanReverbSend.connect(reverb);

    // 2. JAZZ SHOEGAZE GUITAR BUS (Warm Wash + Lush Reverb)
    this.jazzInput = this.ctx.createGain();
    const jazzBusGain = this.ctx.createGain();
    jazzBusGain.gain.value = 0.65;
    const jazzChorus = this.ctx.createDelay(0.05);
    jazzChorus.delayTime.value = 0.022;
    chorusDepth.connect(jazzChorus.delayTime);
    const jazzReverbSend = this.ctx.createGain();
    jazzReverbSend.gain.value = 0.78;

    this.jazzInput.connect(jazzBusGain);
    this.jazzInput.connect(jazzChorus);
    jazzChorus.connect(jazzBusGain);
    jazzBusGain.connect(this.vanFilter);
    jazzBusGain.connect(jazzReverbSend);
    jazzReverbSend.connect(reverb);

    // 3. MELODIC INDIE BASS BUS (Warm Low-Pass + Punch Shelf)
    this.bassInput = this.ctx.createGain();
    const bassBusGain = this.ctx.createGain();
    bassBusGain.gain.value = 0.72;
    const bassLP = this.ctx.createBiquadFilter();
    bassLP.type = 'lowpass';
    bassLP.frequency.value = 1650;
    this.bassInput.connect(bassLP);
    bassLP.connect(bassBusGain);
    bassBusGain.connect(this.vanFilter);

    // 4. GOGODZE ACOUSTIC DRUMS BUS
    this.drumInput = this.ctx.createGain();
    const drumBusGain = this.ctx.createGain();
    drumBusGain.gain.value = 0.68;
    const drumReverbSend = this.ctx.createGain();
    drumReverbSend.gain.value = 0.22;
    this.drumInput.connect(drumBusGain);
    drumBusGain.connect(this.vanFilter);
    drumBusGain.connect(drumReverbSend);
    drumReverbSend.connect(reverb);

    this.busGains = {
      clean: cleanBusGain,
      jazz: jazzBusGain,
      bass: bassBusGain,
      drums: drumBusGain,
    };
  }

  public async loadAllSamples(): Promise<void> {
    if (this.loaded) return;

    const loadBuffer = async (url: string): Promise<AudioBuffer> => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to fetch sample: ${url}`);
      const arr = await res.arrayBuffer();
      return this.ctx.decodeAudioData(arr);
    };

    await Promise.all([
      ...CLEAN_SAMPLES.map(async (s) => {
        s.buffer = await loadBuffer(s.url);
      }),
      ...JAZZ_SAMPLES.map(async (s) => {
        s.buffer = await loadBuffer(s.url);
      }),
      ...BASS_SAMPLES.map(async (s) => {
        s.buffer = await loadBuffer(s.url);
      }),
      ...(Object.keys(DRUM_URLS) as DrumHitName[]).map(async (k) => {
        this.drumBuffers[k] = await loadBuffer(DRUM_URLS[k]);
      }),
    ]);

    this.loaded = true;
  }

  public setLayerPresence(awakened: boolean): void {
    const now = this.ctx.currentTime;
    // Sleepy: airy Jazz & Clean guitars only; Awakened: full 4-piece Japanese indie band!
    this.busGains.jazz.gain.setTargetAtTime(awakened ? 0.56 : 0.68, now, 0.6);
    this.busGains.clean.gain.setTargetAtTime(awakened ? 0.64 : 0.48, now, 0.6);
    this.busGains.bass.gain.setTargetAtTime(awakened ? 0.72 : 0.0, now, 0.7);
    this.busGains.drums.gain.setTargetAtTime(awakened ? 0.64 : 0.0, now, 0.7);
  }

  public setInsideVanMuffle(insideVan: boolean): void {
    const now = this.ctx.currentTime;
    this.vanFilter.frequency.setTargetAtTime(insideVan ? 1450 : 18500, now, 0.35);
  }

  public setMasterVolume(vol: number): void {
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, vol)), now, 0.08);
  }

  private findClosest(bank: SampleEntry[], targetMidi: number): SampleEntry | null {
    let best: SampleEntry | null = null;
    let bestDiff = Infinity;
    for (const s of bank) {
      if (!s.buffer) continue;
      const diff = Math.abs(s.midi - targetMidi);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = s;
      }
    }
    return best;
  }

  public triggerNote(
    instrument: 'clean' | 'jazz' | 'bass',
    note: string,
    time: number,
    durationSec: number,
    velocity = 0.75
  ): void {
    const bank = instrument === 'clean' ? CLEAN_SAMPLES : instrument === 'jazz' ? JAZZ_SAMPLES : BASS_SAMPLES;
    const targetMidi = noteToMidi(note);
    const sample = this.findClosest(bank, targetMidi);
    if (!sample || !sample.buffer) return;

    const src = this.ctx.createBufferSource();
    src.buffer = sample.buffer;
    src.playbackRate.value = Math.pow(2, (targetMidi - sample.midi) / 12);

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.012);
    env.gain.setValueAtTime(velocity, time + Math.max(0.04, durationSec - 0.14));
    env.gain.exponentialRampToValueAtTime(0.0001, time + durationSec + 0.12);

    const dest = instrument === 'clean' ? this.cleanInput : instrument === 'jazz' ? this.jazzInput : this.bassInput;
    src.connect(env);
    env.connect(dest);

    src.start(time);
    src.stop(time + durationSec + 0.16);
  }

  public triggerDrum(hit: DrumHitName, time: number, velocity = 0.7): void {
    const buf = this.drumBuffers[hit];
    if (!buf) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(velocity, time);

    src.connect(gain);
    gain.connect(this.drumInput);
    src.start(time);
  }
}
