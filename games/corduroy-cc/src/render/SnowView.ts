import Phaser from 'phaser';
import { GRADES, TUNING } from '../sim/content';
import type { Shift } from '../sim/shift';
import { SNOW_FRAG } from './snowShader';

export const PPM = 16; // pixels per metre
const KEYS = ['snow-a', 'snow-b', 'snow-c', 'snow-d'];

/** Copies the snow grid to textures and draws it. Only reads the simulation. */
export class SnowView {
  readonly shader: Phaser.GameObjects.Shader;
  readonly mapKey = 'snow-map';
  dawn = 0;
  fog = 0;
  private tex: Phaser.Textures.CanvasTexture[];
  private data: ImageData[];
  private map: Phaser.Textures.CanvasTexture;
  private dataMap: ImageData;

  constructor(scene: Phaser.Scene, private shift: Shift) {
    const { slope, snow } = shift;
    const { cols, rows, width, height } = slope;
    const make = (key: string) => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
      return scene.textures.createCanvas(key, cols, rows)!;
    };
    const blank = () => { const d = new ImageData(cols, rows); d.data.fill(255); return d; };
    this.tex = KEYS.map(make);
    this.data = KEYS.map(blank);
    this.map = make(this.mapKey);
    this.map.setFilter(Phaser.Textures.FilterMode.NEAREST);
    this.dataMap = blank();

    // The piste outline and steepness never change, so they upload once.
    const g = GRADES[slope.grade];
    for (let i = 0; i < snow.piste.length; i++) {
      const pitch = slope.pitch[Math.floor(i / cols)];
      this.data[3].data[i * 4] = snow.piste[i] ? 255 : 0;
      this.data[3].data[i * 4 + 1] = g.steep ? ((pitch - g.pitch) / (g.steep - g.pitch)) * 255 : 0;
    }
    this.upload(3);

    this.shader = scene.add.shader({
      name: 'SnowSurface',
      fragmentSource: SNOW_FRAG,
      setupUniforms: (set: (name: string, value: unknown) => void) => {
        const { rig } = this.shift;
        ['uSnowA', 'uSnowB', 'uSnowC', 'uSnowD'].forEach((u, i) => set(u, i));
        set('uSize', [width, height]);
        set('uRig', [rig.x, rig.y, rig.heading]);
        set('uDawn', this.dawn);
        set('uFog', this.fog);
      },
    } as Phaser.Types.GameObjects.Shader.ShaderQuadConfig, 0, 0, width * PPM, height * PPM, KEYS).setOrigin(0, 0);
    this.update();
    this.updateSlow();
  }

  private upload(i: number): void {
    this.tex[i].putData(this.data[i], 0, 0);
    this.tex[i].refresh();
  }

  /** Every frame: rows the simulation has touched. */
  update(): void {
    const s = this.shift.snow;
    if (s.dirtyMax < s.dirtyMin) return;
    const A = this.data[0].data;
    const B = this.data[1].data;
    for (let i = s.dirtyMin * s.cols; i < (s.dirtyMax + 1) * s.cols; i++) {
      const o = i * 4;
      A[o] = ((s.depth[i] + s.fresh[i]) / 2) * 255;
      A[o + 1] = s.rough[i] * 255;
      A[o + 2] = s.groomed[i] * 255;
      B[o] = (Math.cos(s.angle[i]) * 0.5 + 0.5) * 255;
      B[o + 1] = (Math.sin(s.angle[i]) * 0.5 + 0.5) * 255;
      B[o + 2] = (s.lane[i] / 8 + 0.5) * 255;
    }
    s.dirtyMin = s.rows;
    s.dirtyMax = -1;
    this.upload(0);
    this.upload(1);
  }

  /** A few times a second: ice, setting progress and the overview map. */
  updateSlow(): void {
    const { snow: s, cureClock } = this.shift;
    const C = this.data[2].data;
    const M = this.dataMap.data;
    for (let i = 0; i < s.depth.length; i++) {
      const o = i * 4;
      const cure = !this.shift.rules.setting ? 1 : Math.min(1, (cureClock - s.tilledAt[i]) / TUNING.setSeconds);
      C[o] = s.ice[i] * 255;
      C[o + 1] = cure * 255;
      const q = s.groomed[i];
      const main = s.piste[i] === TUNING.mainRunWeight ? 26 : 0;
      let r = 62 + main, g = 78 + main, b = 118 + main;
      if (s.ice[i] > 0.4) { r = 70; g = 150; b = 240; }
      if (s.depth[i] < TUNING.bareDepth) { r = 128; g = 92; b = 64; }
      // Finished snow is near white; still setting is green.
      const [fr, fg, fb] = cure >= 1 ? [246, 249, 255] : [110, 205, 170];
      const k = s.piste[i] ? 1 : 0.4;
      M[o] = (r + (fr - r) * q) * k;
      M[o + 1] = (g + (fg - g) * q) * k;
      M[o + 2] = (b + (fb - b) * q) * k;
    }
    this.upload(2);
    this.map.putData(this.dataMap, 0, 0);
    this.map.refresh();
  }
}
