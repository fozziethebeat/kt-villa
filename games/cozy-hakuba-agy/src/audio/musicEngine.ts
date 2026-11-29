import { ShoegazeFXRack } from './fxRack';
import { GREEN_SUITE, IndieSuite, MusicEvent, WINTER_SUITE } from './suites';
import { Season } from '../state/types';

export interface MusicStatus {
  playing: boolean;
  loading: boolean;
  muted: boolean;
  suiteTitle: string;
  awakenedMode: boolean;
}

class HakubaMusicEngine {
  private rack: ShoegazeFXRack | null = null;
  private suite: IndieSuite = WINTER_SUITE;
  private isPlaying = false;
  private isLoading = false;
  private isMuted = false;
  private awakened = false;
  private insideVan = false;

  private currentStep = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;
  private listeners: Set<(s: MusicStatus) => void> = new Set();

  public getStatus(): MusicStatus {
    return {
      playing: this.isPlaying,
      loading: this.isLoading,
      muted: this.isMuted,
      suiteTitle: this.suite.title,
      awakenedMode: this.awakened,
    };
  }

  public subscribe(fn: (s: MusicStatus) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const status = this.getStatus();
    for (const fn of this.listeners) fn(status);
  }

  public async start(): Promise<void> {
    if (this.isPlaying || this.isLoading) return;
    this.isLoading = true;
    this.emit();

    try {
      if (!this.rack) {
        this.rack = new ShoegazeFXRack();
      }
      if (this.rack.ctx.state === 'suspended') {
        await this.rack.ctx.resume();
      }
      await this.rack.loadAllSamples();

      this.rack.setLayerPresence(this.awakened);
      this.rack.setInsideVanMuffle(this.insideVan);
      this.rack.setMasterVolume(this.isMuted ? 0 : 0.72);

      this.isPlaying = true;
      this.isLoading = false;
      this.currentStep = 0;
      this.nextNoteTime = this.rack.ctx.currentTime + 0.08;
      this.scheduleLoop();
      this.emit();
    } catch (err) {
      this.isLoading = false;
      this.emit();
      console.warn('Cozy Hakuba music engine could not start:', err);
    }
  }

  public async togglePlayMute(): Promise<void> {
    if (!this.isPlaying && !this.isLoading) {
      this.isMuted = false;
      await this.start();
      return;
    }
    this.isMuted = !this.isMuted;
    if (this.rack) {
      if (!this.isMuted && this.rack.ctx.state === 'suspended') {
        await this.rack.ctx.resume();
      }
      this.rack.setMasterVolume(this.isMuted ? 0 : 0.72);
    }
    this.emit();
  }

  public syncGameState(season: Season, regionAwakened: boolean, insideVan: boolean): void {
    const targetSuite = season === 'winter' ? WINTER_SUITE : GREEN_SUITE;
    const suiteChanged = this.suite.id !== targetSuite.id;
    if (suiteChanged) {
      this.suite = targetSuite;
      this.currentStep = this.currentStep % this.suite.totalSteps;
    }
    this.awakened = regionAwakened;
    this.insideVan = insideVan;

    if (this.rack && this.rack.loaded) {
      this.rack.setLayerPresence(regionAwakened);
      this.rack.setInsideVanMuffle(insideVan);
    }
    if (suiteChanged) {
      this.emit();
    }
  }

  private scheduleLoop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
    }
    this.timerId = window.setInterval(() => {
      if (!this.rack || !this.isPlaying) return;
      const lookaheadSec = 0.14;
      const stepDurationSec = 60 / this.suite.bpm / 4; // 16th note duration

      while (this.nextNoteTime < this.rack.ctx.currentTime + lookaheadSec) {
        this.scheduleStep(this.currentStep, this.nextNoteTime, stepDurationSec);
        this.nextNoteTime += stepDurationSec;
        this.currentStep = (this.currentStep + 1) % this.suite.totalSteps;
      }
    }, 35);
  }

  private scheduleStep(step: number, time: number, stepSec: number): void {
    if (!this.rack) return;

    const triggerMelodic = (list: MusicEvent[], inst: 'jazz' | 'clean' | 'bass') => {
      for (const ev of list) {
        if (ev.step !== step || !ev.notes) continue;
        const durSec = (ev.durSteps ?? 2) * stepSec;
        const strumSec = (ev.strumMs ?? 0) / 1000;
        ev.notes.forEach((note, idx) => {
          // Subtle humanization (±6ms) + rolled chord strum
          const jitter = (Math.random() - 0.5) * 0.012;
          const noteTime = Math.max(this.rack!.ctx.currentTime, time + idx * strumSec + jitter);
          this.rack!.triggerNote(inst, note, noteTime, durSec, ev.velocity);
        });
      }
    };

    triggerMelodic(this.suite.jazz, 'jazz');
    triggerMelodic(this.suite.clean, 'clean');
    triggerMelodic(this.suite.bass, 'bass');

    for (const ev of this.suite.drums) {
      if (ev.step !== step || !ev.drum) continue;
      const jitter = (Math.random() - 0.5) * 0.008;
      this.rack.triggerDrum(ev.drum, Math.max(this.rack.ctx.currentTime, time + jitter), ev.velocity);
    }
  }
}

export const musicEngine = new HakubaMusicEngine();
