import Phaser from 'phaser';
import { RigAudio } from '../audio';
import { PPM, SnowView } from '../render/SnowView';
import { makeLawnmower, makeTriage } from '../sim/bot';
import { breakdown, LESSONS, mainLesson, nextStripe, planFor, snowLineY, stepDone, Watcher, type Guide, type Lesson } from '../sim/coach';
import { CROWDS, GRADES, KINDS, TUNING } from '../sim/content';
import { clockText, createShift, currentWeather, finishEarly, scoreShift, STEP, stepShift, type Shift } from '../sim/shift';
import { rowAt } from '../sim/slope';
import type { GradeId, ShiftInput, WeatherKind, WeatherSlot } from '../sim/types';
import { fixedWeather, slotIndex } from '../sim/weather';

type Mode = 'intro' | 'drive' | 'map' | 'inspect' | 'results';
const VIEW_W = 896;
const FONT = 'ui-rounded, "Avenir Next", "Segoe UI", system-ui, sans-serif';
const INK = '#e8eefc';
const DIM = '#93a3c9';
const WARM = '#ffcf87';
const KEYS = Phaser.Input.Keyboard.KeyCodes;
const TREE = 0x1d3b38;

interface StartData { grade?: GradeId; seed?: number; skipIntro?: boolean; lesson?: number }

/** How many lessons are finished. Storage can be blocked, so failure just means starting over. */
const progress = {
  get(): number { try { return Number(localStorage.getItem('corduroy.lessons')) || 0; } catch { return 0; } },
  set(n: number): void { try { localStorage.setItem('corduroy.lessons', String(n)); } catch { /* fine */ } },
};

const SLOT_TIMES = ['22-01', '01-04', '04-07'];
/** "Wind, drifts right" and so on. */
const describe = (w: WeatherSlot): string => {
  const tip = w.kind === 'wind' ? `drifts ${w.dir > 0 ? 'right' : 'left'}` : KINDS[w.kind].tip;
  return KINDS[w.kind].label + (tip ? `, ${tip}` : '');
};

export class ShiftScene extends Phaser.Scene {
  shift!: Shift;
  mode: Mode = 'intro';
  /** When set, the bot drives instead of the player (debug). */
  bot: (() => ShiftInput) | null = null;

  private audio = new RigAudio();
  private view!: SnowView;
  private world!: Phaser.GameObjects.Layer;
  private ui!: Phaser.GameObjects.Layer;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private rig!: Phaser.GameObjects.Container;
  private bladeG!: Phaser.GameObjects.Graphics;
  private tillerG!: Phaser.GameObjects.Graphics;
  private beacon!: Phaser.GameObjects.Arc;
  private spray!: Phaser.GameObjects.Particles.ParticleEmitter;
  private map!: Phaser.GameObjects.Image;
  private mapDot!: Phaser.GameObjects.Triangle;
  private shade!: Phaser.GameObjects.Rectangle;
  private panel!: Phaser.GameObjects.Text;
  private panelTitle!: Phaser.GameObjects.Text;
  private bars!: Phaser.GameObjects.Graphics;
  private texts: Record<string, Phaser.GameObjects.Text> = {};
  private blade = true;
  private tiller = true;
  private acc = 0;
  private hudIn = 0;
  /** Index into LESSONS, or -1 on an ordinary night. */
  lesson = -1;
  private step = 0;
  private stepAt = 0;
  private guide: Guide | null = null;
  private guideOn = false;
  private guideIn = 0;
  private watcher!: Watcher;
  private coach!: Phaser.GameObjects.Text;
  private extras!: Phaser.GameObjects.Graphics;
  private snowfall!: Phaser.GameObjects.Particles.ParticleEmitter;
  private gusts!: Phaser.GameObjects.Particles.ParticleEmitter;
  private cover!: Phaser.GameObjects.Rectangle;
  private side!: Phaser.GameObjects.Text;
  private toast!: Phaser.GameObjects.Text;
  private newsSeen = 0;
  private toastFor = 0;
  private slot = 0;
  private skier: Phaser.GameObjects.Container | null = null;
  private trail: Phaser.GameObjects.Graphics | null = null;
  private skierT = 0;

  constructor() { super('Shift'); }

  create(data: StartData): void {
    const q = new URLSearchParams(location.search);
    const urlLesson = q.has('lesson') ? Number(q.get('lesson')) - 1 : undefined;
    // New players start in the lessons; a link to a particular slope skips them.
    const fresh = !q.has('seed') && !q.has('grade') && !q.has('weather') && progress.get() < LESSONS.length;
    this.lesson = data.grade ? -1 : data.lesson ?? urlLesson ?? (fresh ? progress.get() : -1);
    const lesson: Lesson | undefined = LESSONS[this.lesson];
    if (!lesson) this.lesson = -1;
    const asked = lesson?.grade ?? data.grade ?? (q.get('grade') as GradeId);
    const grade: GradeId = GRADES[asked] ? asked : 'green';
    const seed = lesson?.seed ?? data.seed ?? (Number(q.get('seed')) || 1 + Math.floor(Math.random() * 99999));
    const kinds = lesson?.weather ?? (q.get('weather')?.split(',') as WeatherKind[] | undefined); // e.g. ?weather=cloud,snow,clear
    this.shift = createShift({ grade, seed, rules: lesson?.rules, weather: kinds?.length === 3 && kinds.every((k) => KINDS[k]) ? fixedWeather(kinds) : undefined });
    this.bot = null;
    this.watcher = new Watcher(this.shift);
    this.step = this.stepAt = this.guideIn = 0;
    this.guide = null;
    this.guideOn = lesson?.guide ?? false;
    this.blade = this.tiller = true;
    this.acc = this.hudIn = this.skierT = this.newsSeen = this.toastFor = this.slot = 0;
    this.skier = this.trail = null;
    this.texts = {};

    this.world = this.add.layer();
    this.ui = this.add.layer();
    this.view = new SnowView(this, this.shift);
    this.world.add(this.view.shader);
    this.drawPiste();
    this.drawRig();
    this.drawWeather();
    this.drawUi();

    const { slope } = this.shift;
    const cam = this.cameras.main;
    cam.setViewport(0, 0, VIEW_W, 720).setBounds(Math.min(0, (slope.width * PPM - VIEW_W) / 2), 0, Math.max(VIEW_W, slope.width * PPM), slope.height * PPM);
    cam.startFollow(this.rig, false, 0.12, 0.12);
    cam.ignore(this.ui);
    this.cameras.add(0, 0, 1280, 720).ignore(this.world);

    const kb = this.input.keyboard!;
    kb.addCapture([KEYS.TAB, KEYS.SPACE, KEYS.SHIFT, KEYS.UP, KEYS.DOWN, KEYS.LEFT, KEYS.RIGHT]);
    this.keys = kb.addKeys({
      up: KEYS.W, down: KEYS.S, left: KEYS.A, right: KEYS.D,
      up2: KEYS.UP, down2: KEYS.DOWN, left2: KEYS.LEFT, right2: KEYS.RIGHT,
    }) as Record<string, Phaser.Input.Keyboard.Key>;
    kb.on('keydown', this.onKey, this);
    const pause = () => { if (this.mode === 'drive' && !this.bot) this.setMode('map'); };
    this.game.events.on(Phaser.Core.Events.BLUR, pause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb.off('keydown', this.onKey, this);
      this.game.events.off(Phaser.Core.Events.BLUR, pause);
    });
    this.setMode(data.skipIntro ? 'drive' : 'intro');
  }

  // ---------- input and modes ----------

  private onKey(e: KeyboardEvent): void {
    if (e.repeat) return;
    this.audio.start();
    if (e.code === 'KeyM') { this.audio.toggleMute(); this.refreshHud(); return; }
    if (this.mode === 'intro') {
      const pick = ({ Digit1: 'green', Digit2: 'blue', Digit3: 'black' } as Record<string, GradeId>)[e.code];
      if (pick) this.scene.restart({ grade: pick } satisfies StartData);
      else if (e.code === 'KeyL') this.scene.restart({ lesson: (this.lesson + 1) % LESSONS.length } satisfies StartData);
      else if (e.code === 'KeyN' && this.lesson < 0) this.scene.restart({ grade: this.shift.slope.grade } satisfies StartData);
      else if (e.code === 'Enter' || e.code === 'Space') this.setMode('drive');
      return;
    }
    if (this.mode === 'inspect') { this.setMode('results'); return; }
    if (this.mode === 'results') {
      if (e.code === 'KeyR') this.restart(this.shift.seed);
      if (e.code === 'KeyL') this.scene.restart({ lesson: Math.max(0, this.lesson) } satisfies StartData);
      if (e.code === 'KeyN' || (e.code === 'Enter' && this.lesson >= 0)) this.next();
      return;
    }
    if (e.code === 'Tab' || (this.mode === 'map' && e.code === 'Escape')) this.setMode(this.mode === 'map' ? 'drive' : 'map');
    else if (this.mode === 'map') {
      if (e.code === 'KeyR') this.restart(this.shift.seed);
      if (e.code === 'Enter') { finishEarly(this.shift); this.setMode('inspect'); }
    } else if (e.code === 'Escape') this.setMode('map');
    else if (e.code === 'KeyG') { this.guideOn = !this.guideOn; this.guide = null; this.guideIn = 0; }
    else if (e.code === 'Space') this.blade = !this.blade;
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.tiller = !this.tiller;
  }

  private restart(seed: number): void {
    if (this.lesson >= 0) this.scene.restart({ lesson: this.lesson, skipIntro: true } satisfies StartData);
    else this.scene.restart({ grade: this.shift.slope.grade, seed, skipIntro: true } satisfies StartData);
  }

  /** The next lesson, or an ordinary night once they're done. */
  private next(): void {
    const { grade } = this.shift.slope;
    if (this.lesson >= 0 && this.lesson + 1 < LESSONS.length) this.scene.restart({ lesson: this.lesson + 1 } satisfies StartData);
    else this.scene.restart({ grade: this.lesson >= 0 ? 'green' : grade } satisfies StartData);
  }

  setMode(mode: Mode): void {
    this.mode = mode;
    const over = mode === 'intro' || mode === 'map' || mode === 'results';
    this.shade.setVisible(over);
    this.panel.setVisible(over);
    this.panelTitle.setVisible(over);
    this.side.setVisible(mode === 'intro');
    this.cover.setVisible(mode === 'intro');
    this.panel.setLineSpacing(mode === 'map' ? 9 : 5);
    this.view.updateSlow();
    this.placeMap(mode === 'map');
    if (mode === 'intro') {
      const { slope, weather, rigCfg } = this.shift;
      const lesson = LESSONS[this.lesson];
      const main = GRADES[slope.grade].mainRun > 0;
      this.side.setText([
        'W S / ↑ ↓   drive, reverse', 'A D / ← →   steer', 'Space       blade', 'Shift       tiller',
        'G           stripe guide', 'Tab         map, pauses the clock', 'M           mute',
        ...(lesson ? [] : ['', 'Long stripes, slightly overlapping.', 'Turn beyond the end flags.', 'Stay off finished snow.', '', 'Slow down for lost property.', 'Lift both tools to climb steeps.']),
      ].join('\n'));
      if (lesson) {
        this.panelTitle.setText(lesson.title);
        this.panel.setText([
          `Lesson ${this.lesson + 1} of ${LESSONS.length}`, '', ...lesson.intro, '', '',
          'Enter   start', 'L       next lesson', '1 2 3   skip to a green, blue or black night',
        ]);
        this.refreshHud();
        return;
      }
      this.panelTitle.setText(slope.name);
      this.panel.setText([
        `${GRADES[slope.grade].label}, ${slope.length} m, ${rigCfg.name.toLowerCase()}`, '',
        'Yesterday\'s guests',
        ...slope.crowds.map((c) => `  ${CROWDS[c].label}: ${CROWDS[c].leaves}`), '',
        'Forecast',
        ...weather.forecast.map((f, n) => `  ${SLOT_TIMES[n]}  ${String(Math.round(f.confidence * 100)).padStart(2)}%  ${describe(f)}`),
        `  ${planFor(weather.forecast, main)}`, '',
        ...(main ? ['The main run, between yellow flags, counts double.', ''] : []),
        'Enter   start the shift',
        '1 2 3   green, blue or black',
        'N       a different slope        L   lessons',
      ]);
    } else if (mode === 'map') {
      this.panelTitle.setText('Clock paused');
      this.panel.setText(['White    finished and set', 'Green    still setting', 'Dark     rough', 'Blue     ice', 'Brown    bare ground', '',
        ...(GRADES[this.shift.slope.grade].mainRun ? ['The lighter band is the main run.', 'It counts double.', ''] : []), 'Tab      keep driving', 'Enter    finish early', 'R        start this slope again']);
    } else if (mode === 'inspect') this.startInspection();
    else if (mode === 'results') {
      const s = scoreShift(this.shift);
      const losses = breakdown(this.shift);
      const fix = mainLesson(this.shift, losses);
      if (this.lesson >= 0) progress.set(Math.max(progress.get(), this.lesson + 1));
      this.view.dawn = 1;
      this.panelTitle.setText('★'.repeat(s.stars) + '☆'.repeat(5 - s.stars));
      const row = (label: string, value: string) => `  ${label.padEnd(30)}${value.padStart(4)}`;
      const more = this.lesson >= 0 && this.lesson + 1 < LESSONS.length;
      this.panel.setText([
        `${['Turned away at the lift', 'Skiable, just about', 'A decent night', 'Good work', 'Lovely stuff', 'Perfect corduroy'][s.stars]}: ${Math.floor(s.total)} / 100`, '',
        'Where the other points went',
        ...losses.filter((l) => l.points >= 1).slice(0, 5).map((l) => row(l.label, `-${Math.round(l.points)}`)), '',
        ...(s.stars < 5 ? ['Try this next time', ...(fix.tip.match(/.{1,52}(?:\s|$)/g) ?? []).map((t) => `  ${t.trim()}`), ''] : []),
        ...(this.shift.items.length ? [`Lost property ${s.found} of ${this.shift.items.length}`, ''] : []),
        ...(this.lesson >= 0 ? [`Enter   ${more ? 'next lesson' : 'your first real night'}`, 'R       this lesson again'] : ['R       same slope again', 'N       a new slope']),
      ]);
    }
    this.refreshHud();
  }

  // ---------- frame ----------

  update(_t: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.1);
    const { shift } = this;
    if (this.mode === 'drive') {
      this.acc += dt;
      while (this.acc >= STEP && !shift.done) {
        this.acc -= STEP;
        this.advance();
        this.readNews();
        const warning = this.bot ? null : this.watcher.check(STEP);
        if (warning) this.say(warning, 8);
        if (shift.bump > 1.5) { this.audio.thump(shift.bump); this.cameras.main.shake(120, 0.004); }
      }
      this.view.dawn = Phaser.Math.Clamp((shift.time / TUNING.shiftSeconds - 0.72) / 0.28, 0, 1) * 0.75;
      if (shift.done) this.setMode('inspect');
    }
    if (this.mode === 'inspect') this.updateInspection(dt);
    this.view.update();
    this.showWeather(dt);
    this.teach(dt);
    this.drawExtras();
    this.poseRig();
    this.hudIn -= dt;
    if (this.hudIn <= 0) { this.hudIn = 0.2; this.view.updateSlow(); this.refreshHud(); }
  }

  /** One simulation step. Also used by the debug API to fast-forward. */
  advance(): void {
    stepShift(this.shift, this.bot ? this.bot() : this.readInput());
  }

  coachText(): string { return this.lesson >= 0 ? this.coach.text : ''; }

  refreshSoon(): void { this.hudIn = 0; }

  useBot(kind: 'rows' | 'plan' | null): void {
    this.bot = kind === 'rows' ? makeLawnmower(this.shift) : kind === 'plan' ? makeTriage(this.shift) : null;
  }

  private say(text: string, seconds = 5): void {
    this.toast.setText(text);
    this.toastFor = seconds;
  }

  /** Lesson prompts and the dashed stripe guide. */
  private teach(dt: number): void {
    const { shift } = this;
    const steps = LESSONS[this.lesson]?.steps;
    this.coach.setVisible(this.mode === 'drive' && !!steps);
    if (this.mode !== 'drive') return;
    this.guideIn -= dt;
    if (this.guideOn && this.guideIn <= 0) { this.guideIn = 0.2; this.guide = nextStripe(shift, this.guide); }
    if (!this.guideOn) this.guide = null;
    if (!steps) return;
    if (this.step < steps.length - 1 && stepDone(shift, steps[this.step].until, shift.time - this.stepAt, this.guide)) {
      this.step++;
      this.stepAt = shift.time;
      this.audio.chime();
    }
    if (this.coach.text !== steps[this.step].text) this.coach.setText(steps[this.step].text);
  }

  private readNews(): void {
    const { news } = this.shift;
    while (this.newsSeen < news.length) {
      const { text } = news[this.newsSeen++];
      this.say(text);
      if (text.startsWith('Found')) this.audio.chime();
    }
  }

  private showWeather(dt: number): void {
    const { shift } = this;
    const driving = this.mode === 'drive';
    const now = currentWeather(shift);
    const slot = slotIndex(shift.time);
    if (slot !== this.slot) {
      this.slot = slot;
      const missed = shift.weather.forecast[slot].kind !== now.kind;
      this.say(`${missed ? 'The forecast was wrong. ' : ''}Now: ${describe(now)}`);
    }
    this.toastFor -= dt;
    this.toast.setVisible(this.toastFor > 0 && (driving || this.mode === 'inspect'));
    this.view.fog += ((now.kind === 'fog' && this.mode !== 'results' ? 1 : 0) - this.view.fog) * Math.min(1, dt * 0.6);
    this.snowfall.emitting = driving && now.kind === 'snow';
    this.gusts.emitting = driving && now.kind === 'wind';
    this.gusts.setParticleSpeed((now.dir || 1) * 620, 30);
    this.audio.setWind(driving ? { wind: 1, snow: 0.35, freeze: 0.2 }[now.kind as string] ?? 0.08 : 0);
  }

  /** Lost property and sledges. */
  private drawExtras(): void {
    const g = this.extras.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 220);
    const { slope, rig } = this.shift;
    const line = snowLineY(this.shift);
    if (line !== null && this.mode === 'drive') {
      const r = rowAt(slope, line);
      g.lineStyle(3, 0x8fd0ff, 0.8);
      for (let x = slope.left[r]; x < slope.right[r]; x += 2) g.lineBetween(x * PPM, line * PPM, (x + 1.2) * PPM, line * PPM);
    }
    if (this.guide && this.mode === 'drive') {
      const { x, up } = this.guide;
      const shift = (this.time.now / 400) % 3; // the dashes march the way you should drive
      for (let y = slope.margin - 6; y < slope.height - slope.margin + 6; y += 3) {
        const at = up ? y - shift : y + shift;
        const ahead = up ? rig.y - at : at - rig.y;
        if (ahead > 32 || ahead < 4) continue;
        const tip = up ? -0.7 : 0.7;
        g.lineStyle(3, 0xffe08a, 0.9);
        g.lineBetween((x(at) - 0.6) * PPM, at * PPM, x(at) * PPM, (at + tip) * PPM);
        g.lineBetween((x(at) + 0.6) * PPM, at * PPM, x(at) * PPM, (at + tip) * PPM);
      }
    }
    for (const it of this.shift.items) {
      if (it.state !== 'lying') continue;
      g.lineStyle(2, 0xffd166, 0.35 + 0.5 * pulse).strokeCircle(it.x * PPM, it.y * PPM, 13 + pulse * 4);
      g.fillStyle(0xff5d8f).fillRoundedRect(it.x * PPM - 5, it.y * PPM - 5, 10, 10, 3);
    }
    for (const s of this.shift.sledges) {
      if (s.delay > 0) continue;
      g.fillStyle(0x070b18, 0.35).fillEllipse(s.x * PPM + 5, s.y * PPM + 6, 20, 28);
      g.fillStyle(0xb5703c).fillRoundedRect(s.x * PPM - 7, s.y * PPM - 13, 14, 26, 5);
      g.fillStyle(0x7de2d1).fillCircle(s.x * PPM, s.y * PPM - 2, 6);
    }
  }

  private readInput(): ShiftInput {
    const k = this.keys;
    const on = (a: string) => (k[a].isDown || k[a + '2'].isDown ? 1 : 0);
    return { throttle: on('up') - on('down'), turn: on('right') - on('left'), blade: this.blade, tiller: this.tiller };
  }

  private startInspection(): void {
    this.cameras.main.stopFollow();
    this.trail = this.add.graphics();
    this.skier = this.add.container(0, 0, [
      this.add.rectangle(-4, 0, 3, 24, 0x2b2f45), this.add.rectangle(4, 0, 3, 24, 0x2b2f45),
      this.add.circle(0, 0, 7, 0xff5d5d), this.add.circle(0, 1, 4, 0xffe3c2),
    ]);
    this.world.add([this.trail, this.skier]);
    this.skierT = 0;
  }

  /** The first guest of the morning skis down and shows off your work. */
  private updateInspection(dt: number): void {
    const { slope } = this.shift;
    this.skierT += dt;
    this.view.dawn = Math.min(1, this.view.dawn + dt * 0.5);
    const at = (t: number) => {
      const y = slope.margin + 2 + t * (slope.length / 8);
      const r = rowAt(slope, y);
      const span = slope.right[r] - slope.left[r];
      return { x: (slope.left[r] + span * (0.5 + Math.sin(t * 1.9) * 0.2)) * PPM, y: y * PPM };
    };
    const p = at(this.skierT);
    const prev = at(Math.max(0, this.skierT - dt));
    this.skier!.setPosition(p.x, p.y).setRotation(Math.atan2(p.y - prev.y, p.x - prev.x) - Math.PI / 2);
    this.trail!.lineStyle(3, 0x7f8fc0, 0.5).lineBetween(prev.x, prev.y, p.x, p.y);
    this.cameras.main.centerOn(p.x, p.y + 90);
    if (this.skierT > 8) this.setMode('results');
  }

  // ---------- drawing ----------

  private drawPiste(): void {
    const { slope } = this.shift;
    const g = this.add.graphics();
    this.world.add(g);
    const flag = (x: number, y: number, colour: number, size: number) => {
      g.fillStyle(0x0b1020, 0.35).fillEllipse(x * PPM + 5, y * PPM + 4, size * 2.8, size * 1.2);
      g.fillStyle(colour).fillCircle(x * PPM, y * PPM, size);
    };
    for (let y = slope.margin; y <= slope.height - slope.margin; y += 10) {
      const r = rowAt(slope, y);
      flag(slope.left[r] - 0.5, y, 0xff7a4d, 5);
      flag(slope.right[r] + 0.5, y, 0x59d98c, 5);
    }
    if (GRADES[slope.grade].mainRun) {
      for (let y = slope.margin + 3; y < slope.height - slope.margin; y += 7) {
        const r = rowAt(slope, y);
        flag(slope.mainLeft[r], y, 0xffd166, 3);
        flag(slope.mainRight[r], y, 0xffd166, 3);
      }
    }
    const tree = (x: number, y: number, r: number) => {
      g.fillStyle(0x070b18, 0.4).fillCircle((x + 0.5) * PPM, (y + 0.6) * PPM, r * PPM);
      for (let i = 0; i < 3; i++) {
        const c = Phaser.Display.Color.IntegerToColor(TREE).brighten(i * 9).color;
        g.fillStyle(c).fillCircle(x * PPM, y * PPM, r * PPM * (1 - i * 0.3));
      }
      g.fillStyle(0xdfe8ff, 0.75).fillCircle((x - r * 0.2) * PPM, (y - r * 0.2) * PPM, r * PPM * 0.22);
    };
    // Forest beyond the shoulder the rig can drive on, placed from the seed.
    const rnd = new Phaser.Math.RandomDataGenerator([String(this.shift.seed)]);
    const clear = TUNING.shoulder + 3.4;
    for (let y = 1; y < slope.height; y += 2.6) {
      const r = rowAt(slope, y);
      for (let x = slope.left[r] - clear; x > 0; x -= rnd.realInRange(2.6, 4.2)) tree(x - rnd.realInRange(0, 0.8), y, rnd.realInRange(1, 1.7));
      for (let x = slope.right[r] + clear; x < slope.width; x += rnd.realInRange(2.6, 4.2)) tree(x + rnd.realInRange(0, 0.8), y, rnd.realInRange(1, 1.7));
    }
    for (const o of slope.obstacles) {
      if (o.kind === 'tree') { tree(o.x, o.y, o.r); continue; }
      const x = o.x * PPM;
      const y = o.y * PPM;
      g.fillStyle(0x070b18, 0.4).fillRect(x - 6, y - 4, 70, 9);
      g.fillStyle(0x59658a).fillCircle(x, y, o.r * PPM);
      g.fillStyle(0xaab6d8).fillCircle(x, y, o.r * PPM * 0.55);
      g.fillStyle(0xffd166).fillRect(x - 40, y - 3, 80, 6);
    }
  }

  private drawWeather(): void {
    const area = { x: { min: -60, max: VIEW_W + 60 }, y: { min: -20, max: 700 } };
    this.snowfall = this.add.particles(0, 0, 'flake', {
      ...area, lifespan: 2600, speedY: { min: 40, max: 90 }, speedX: { min: -25, max: 25 },
      scale: { min: 0.25, max: 0.6 }, alpha: { start: 0.8, end: 0 }, frequency: 12, quantity: 2, emitting: false,
    }).setScrollFactor(0);
    this.gusts = this.add.particles(0, 0, 'flake', {
      ...area, lifespan: 700, scaleX: { min: 2, max: 5 }, scaleY: 0.14, alpha: { start: 0.5, end: 0 }, frequency: 16, quantity: 2, emitting: false,
    }).setScrollFactor(0);
    this.extras = this.add.graphics();
    this.world.addAt(this.extras, 2);
    this.world.add([this.snowfall, this.gusts]);
  }

  private drawRig(): void {
    const k = this.shift.rigCfg;
    const L = k.length * PPM;
    const gauge = (k.trackGauge / 2) * PPM;
    const tw = k.trackWidth * PPM;
    this.bladeG = this.add.graphics();
    this.tillerG = this.add.graphics();
    const body = this.add.graphics();
    body.fillStyle(0x070b18, 0.35).fillRoundedRect(-L / 2 + 5, -gauge - tw / 2 + 6, L, gauge * 2 + tw, 8);
    for (const d of [-1, 1]) {
      body.fillStyle(0x20253a).fillRoundedRect(-L / 2, d * gauge - tw / 2, L, tw, 5);
      body.lineStyle(2, 0x3d4666);
      for (let x = -L / 2 + 6; x < L / 2 - 3; x += 7) body.lineBetween(x, d * gauge - tw / 2 + 2, x, d * gauge + tw / 2 - 2);
    }
    body.fillStyle(0xe4572e).fillRoundedRect(-L / 2 + 6, -15, L - 10, 30, 6);
    body.fillStyle(0xf27a4f).fillRoundedRect(-2, -17, 30, 34, 7);
    body.fillStyle(0x9fd3ff).fillRoundedRect(17, -13, 8, 26, 3);
    body.fillStyle(0x8f3018).fillRect(-L / 2 + 11, -9, 18, 18);
    body.fillStyle(0xfff2c4).fillCircle(L / 2 - 5, -11, 3).fillCircle(L / 2 - 5, 11, 3);
    this.beacon = this.add.circle(4, 0, 4, 0xffb020);
    this.rig = this.add.container(0, 0, [this.bladeG, this.tillerG, body, this.beacon]);

    if (!this.textures.exists('flake')) {
      const f = this.make.graphics({}, false);
      f.fillStyle(0xffffff).fillCircle(4, 4, 4);
      f.generateTexture('flake', 8, 8);
      f.destroy();
    }
    this.spray = this.add.particles(0, 0, 'flake', {
      lifespan: 420, speed: { min: 12, max: 55 }, scale: { start: 0.55, end: 0 }, alpha: { start: 0.6, end: 0 },
      frequency: 22, quantity: 2, emitting: false,
    });
    this.world.add([this.spray, this.rig]);
    this.poseRig();
  }

  private poseRig(): void {
    const { rig, rigCfg: k } = this.shift;
    this.rig.setPosition(rig.x * PPM, rig.y * PPM).setRotation(rig.heading);
    this.beacon.setAlpha(0.35 + 0.65 * Math.abs(Math.sin(this.time.now / 260)));

    const bw = k.bladeWidth * PPM;
    const bx = k.bladeOffset * PPM - (rig.bladeDown ? 0 : 7);
    const load = Math.min(1, rig.load / k.bladeCapacity);
    this.bladeG.clear().fillStyle(0x59658a).fillRect(34, -14, bx - 34, 4).fillRect(34, 10, bx - 34, 4);
    if (load > 0.02) this.bladeG.fillStyle(0xf4f8ff).fillEllipse(bx + 7 + load * 4, 0, 10 + load * 22, bw * (0.4 + 0.55 * load));
    this.bladeG.fillStyle(rig.bladeDown ? 0xffd166 : 0x8a7a4d).fillRoundedRect(bx - 4, -bw / 2, 8, bw, 3);

    const tw = k.tillerWidth * PPM;
    const tx = k.tillerOffset * PPM + (rig.tillerDown ? 0 : 7);
    this.tillerG.clear().fillStyle(0x59658a).fillRect(tx, -4, -36 - tx, 8);
    this.tillerG.fillStyle(rig.tillerDown ? 0x6fd3c7 : 0x426b69).fillRoundedRect(tx - 6, -tw / 2, 12, tw, 4);

    const running = this.mode === 'drive';
    const tilling = running && rig.tillerDown && rig.speed > 0.5;
    this.spray.emitting = tilling;
    if (tilling) {
      const off = (Math.random() - 0.5) * k.tillerWidth;
      this.spray.setPosition(
        (rig.x + Math.cos(rig.heading) * (k.tillerOffset - 0.4) - Math.sin(rig.heading) * off) * PPM,
        (rig.y + Math.sin(rig.heading) * (k.tillerOffset - 0.4) + Math.cos(rig.heading) * off) * PPM,
      );
    }
    this.audio.update(running, Math.min(1, Math.abs(rig.speed) / k.maxSpeed), load, tilling, this.shift.laying);
  }

  private label(name: string, x: number, y: number, size: number, colour = INK): void {
    const t = this.add.text(x, y, '', { fontFamily: FONT, fontSize: `${size}px`, color: colour });
    this.texts[name] = t;
    this.ui.add(t);
  }

  private drawUi(): void {
    this.ui.add(this.add.rectangle(VIEW_W, 0, 1280 - VIEW_W, 720, 0x111830).setOrigin(0));
    this.label('slope', 920, 22, 17, DIM);
    this.label('clock', 918, 42, 52);
    this.label('stars', 920, 122, 26, WARM);
    this.label('cord', 920, 168, 17);
    this.label('surface', 920, 214, 17);
    this.label('streak', 920, 262, 17);
    this.label('blade', 920, 306, 17);
    this.label('load', 920, 332, 15, DIM);
    this.label('tiller', 920, 374, 17);
    this.label('fcTitle', 920, 424, 15, DIM);
    for (let i = 0; i < 3; i++) this.label(`fc${i}`, 920, 446 + i * 66, 15);
    this.label('help', 920, 646, 15, DIM);
    this.bars = this.add.graphics();
    this.ui.add(this.bars);
    this.shade = this.add.rectangle(0, 0, 1280, 720, 0x070b18, 0.8).setOrigin(0);
    this.map = this.add.image(0, 0, this.view.mapKey).setOrigin(0);
    this.mapDot = this.add.triangle(0, 0, 0, 0, 0, 10, 14, 5, 0xe4572e);
    this.panelTitle = this.add.text(120, 110, '', { fontFamily: FONT, fontSize: '52px', color: WARM });
    this.panel = this.add.text(120, 196, '', { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '19px', color: INK, lineSpacing: 9 });
    this.cover = this.add.rectangle(VIEW_W, 0, 1280 - VIEW_W, 720, 0x070b18).setOrigin(0);
    this.side = this.add.text(745, 196, '', { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: '16px', color: DIM, lineSpacing: 8 });
    this.toast = this.add.text(VIEW_W / 2, 684, '', {
      fontFamily: FONT, fontSize: '19px', color: INK, backgroundColor: '#111830', padding: { x: 16, y: 8 }, align: 'center', wordWrap: { width: 720 },
    }).setOrigin(0.5, 1).setVisible(false);
    this.coach = this.add.text(VIEW_W / 2, 24, '', {
      fontFamily: FONT, fontSize: '20px', color: '#111830', backgroundColor: '#ffcf87', padding: { x: 18, y: 10 },
      align: 'center', wordWrap: { width: 720 },
    }).setOrigin(0.5, 0).setVisible(false);
    this.ui.add([this.coach, this.toast, this.shade, this.cover, this.map, this.mapDot, this.panelTitle, this.panel, this.side]);
    this.placeMap(false);
    this.texts.slope.setText(`${this.shift.slope.name}  ·  ${GRADES[this.shift.slope.grade].label}`);
  }

  /** Beside the HUD while driving; large when paused. */
  private placeMap(big: boolean): void {
    const { cols, rows } = this.shift.snow;
    const scale = big ? Math.min(680 / rows, 560 / cols) : Math.min(560 / rows, 150 / cols);
    this.map.setScale(scale);
    if (big) this.map.setPosition(700 - (cols * scale) / 2, 360 - (rows * scale) / 2);
    else this.map.setPosition(1258 - cols * scale, 130);
  }

  private refreshHud(): void {
    const { shift } = this;
    const { rig, rigCfg: k, snow } = shift;
    const s = scoreShift(shift);
    const t = this.texts;
    t.clock.setText(clockText(shift.time)).setColor(shift.time > TUNING.shiftSeconds * 0.85 && !shift.done ? '#ff8f6b' : INK);
    t.stars.setText('★'.repeat(s.stars) + '☆'.repeat(5 - s.stars));
    t.cord.setText(`Corduroy  ${s.corduroy.toFixed(0)}%`);
    for (let i = 0; i < 3; i++) {
      const past = i <= slotIndex(shift.time);
      const w = past ? shift.weather.slots[i] : shift.weather.forecast[i];
      const odds = past ? '' : `  ${Math.round(shift.weather.forecast[i].confidence * 100)}%`;
      t[`fc${i}`].setText(`${SLOT_TIMES[i]}${odds}\n${describe(w).replace(', ', '\n')}`)
        .setColor(i === slotIndex(shift.time) ? WARM : past ? '#5d6a8f' : INK);
    }
    t.fcTitle.setText('Weather');
    t.surface.setText(`Level  ${s.surface.toFixed(0)}%`);
    t.streak.setText(`Stripe  ${shift.streak.toFixed(0)} m`).setColor(shift.streak > 40 ? WARM : INK);
    t.blade.setText(`Blade ${rig.bladeDown ? 'down' : 'up'}`).setColor(rig.bladeDown ? '#ffd166' : DIM);
    t.load.setText(rig.load >= k.bladeCapacity * 0.97 ? 'Full: spilling' : 'Snow on blade');
    t.tiller.setText(rig.jam > 0 ? `Tiller jammed  ${rig.jam.toFixed(0)}s` : `Tiller ${rig.tillerDown ? 'down' : 'up'}`).setColor(rig.tillerDown ? '#6fd3c7' : DIM);
    t.help.setText(`Tab  map and pause\nG  guide ${this.guideOn ? 'on' : 'off'}\nM  sound ${this.audio.muted ? 'off' : 'on'}`);
    const bar = (y: number, v: number, c: number) => {
      this.bars.fillStyle(0x26304f).fillRoundedRect(920, y, 160, 7, 3);
      if (v > 0.02) this.bars.fillStyle(c).fillRoundedRect(920, y, 160 * Math.min(1, v), 7, 3);
    };
    this.bars.clear();
    bar(106, shift.time / TUNING.shiftSeconds, 0xff9f6b);
    bar(194, (s.corduroy + s.unset / 2) / 100, 0x6ecdaa); // still setting
    if (s.corduroy - s.unset / 2 > 1) this.bars.fillStyle(0xe8eefc).fillRoundedRect(920, 194, 1.6 * (s.corduroy - s.unset / 2), 7, 3);
    bar(240, s.surface / 100, 0x93a3c9);
    bar(355, rig.load / k.bladeCapacity, 0xffd166);
    this.mapDot
      .setPosition(this.map.x + (rig.x / snow.cell) * this.map.scaleX, this.map.y + (rig.y / snow.cell) * this.map.scaleY)
      .setRotation(rig.heading);
  }
}
