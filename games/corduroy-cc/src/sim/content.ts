import crowds from '../../content/crowds.json';
import grades from '../../content/grades.json';
import rigs from '../../content/rigs.json';
import tuning from '../../content/tuning.json';
import weather from '../../content/weather.json';
import type { CrowdId, GradeConfig, GradeId, RigConfig, WeatherKind } from './types';

export const TUNING = tuning;
export const WEATHER = weather;
export const KINDS: Record<WeatherKind, { label: string; cure: number; tip: string }> = weather.kinds;
export const CROWDS: Record<CrowdId, { label: string; leaves: string }> = crowds;
export const GRADES: Record<GradeId, GradeConfig> = grades;
export const RIGS: Record<string, RigConfig> = rigs;
