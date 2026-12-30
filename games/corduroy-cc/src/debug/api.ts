import type Phaser from 'phaser';
import type { ShiftScene } from '../scenes/ShiftScene';
import { scoreShift } from '../sim/shift';

/** window.__corduroy: lets tests and Claude read and fast-forward a shift. */
export function installDebugApi(game: Phaser.Game): void {
  const scene = () => game.scene.getScene('Shift') as ShiftScene;
  const api = {
    summary() {
      const { shift, mode } = scene();
      const { x, y, heading, speed, load, bladeDown, tillerDown } = shift.rig;
      return { mode, lesson: scene().lesson, coach: scene().coachText(), grade: shift.slope.grade, seed: shift.seed, weather: shift.weather.slots.map((w) => w.kind), time: shift.time, x, y, heading, speed, load, bladeDown, tillerDown, streak: shift.streak, score: scoreShift(shift) };
    },
    fps: () => game.loop.actualFps,
    /** Let a bot take the wheel: 'rows', 'plan', or null to give it back. */
    bot(kind: 'rows' | 'plan' | null = 'plan') { scene().useBot(kind); if (kind) scene().setMode('drive'); },
    /** Skip ahead, running the real simulation. */
    forward(seconds: number) {
      const s = scene();
      for (let i = 0; i < seconds * 60 && !s.shift.done; i++) s.advance();
      s.refreshSoon();
      return api.summary();
    },
  };
  (window as unknown as { __corduroy: typeof api }).__corduroy = api;
}
