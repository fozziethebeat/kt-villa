export type GradeId = 'practice' | 'green' | 'blue' | 'black' | 'race';
export type WeatherKind = 'clear' | 'cloud' | 'snow' | 'wind' | 'thaw' | 'freeze' | 'fog';
export type CrowdId = 'beginners' | 'experts' | 'parkKids' | 'apres' | 'influencers';

export interface GradeConfig {
  label: string; names: string[]; rig: string;
  width: number; length: number; wander: number; widthVar: number;
  pitch: number; steep: number; steepBands: number; steepLength: number;
  moguls: number; bareSpots: number; pylons: number; trees: number;
  /** Share of the width that is the busy main run; 0 for none. */
  mainRun: number;
  /** Inspection totals that earn 1 to 5 stars. */
  stars: number[];
  crowds: number; crowdPool: string[];
}

export interface Obstacle { kind: 'pylon' | 'tree'; x: number; y: number; r: number }
export interface LostItem { kind: string; x: number; y: number; state: 'lying' | 'found' | 'crushed' }

/** A generated slope. World origin is the top-left of the grid; y grows downhill; metres throughout. */
export interface Slope {
  name: string; grade: GradeId; seed: number;
  width: number; height: number; margin: number; length: number;
  cols: number; rows: number;
  /** Per grid row. */
  left: Float32Array; right: Float32Array; pitch: Float32Array;
  /** Edges of the main run, which counts double. Equal when there is none. */
  mainLeft: Float32Array; mainRight: Float32Array;
  steepBands: { from: number; to: number }[];
  obstacles: Obstacle[];
  crowds: CrowdId[];
}

/** dir: -1 drifts pile on the left edge, 1 on the right, 0 when it doesn't matter. */
export interface WeatherSlot { kind: WeatherKind; dir: -1 | 0 | 1 }
export interface ForecastSlot extends WeatherSlot { confidence: number }
export interface Weather { slots: WeatherSlot[]; forecast: ForecastSlot[] }

export interface RigConfig {
  name: string;
  length: number; trackGauge: number; trackWidth: number;
  bladeWidth: number; bladeOffset: number; bladeCapacity: number;
  tillerWidth: number; tillerOffset: number;
  maxSpeed: number; reverseSpeed: number; accel: number; brake: number; turnRate: number;
  bladeDrag: number; tillerDrag: number; loadDrag: number;
  /** Steepest pitch it climbs without struggling. */
  grip: number;
}

/** throttle and turn are -1..1. Positive turn is clockwise on screen. */
export interface ShiftInput { throttle: number; turn: number; blade: boolean; tiller: boolean }

export interface RigState {
  x: number; y: number;
  /** Radians; 0 points right, PI/2 points down the slope. */
  heading: number;
  speed: number;
  bladeDown: boolean; tillerDown: boolean;
  /** Snow on the blade, in cubic metres. */
  load: number;
  /** Seconds until a jammed tiller works again. */
  jam: number;
}

export interface Score {
  /** Percent of the piste (main run counted double) under good corduroy, counting unset corduroy at half. */
  corduroy: number;
  /** Percent under corduroy that has not set yet. */
  unset: number;
  surface: number; found: number; total: number; stars: number;
}
