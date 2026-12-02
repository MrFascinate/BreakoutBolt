import { ObstacleType } from '../config/Constants';
import { BOLT_CAST, CharacterSpec, SCIFLY_CAST } from './CharacterModels';
import { Hero, createBoltHero } from './Hero';
import { createSciFlyHero, loadSciFly } from './SciFlyHero';
import { MOUNTAIN_SET, SetLook } from './World';

/**
 * Everything that differs between the games sharing this engine. The page
 * picks one with <html data-game="...">; the rules, scoring and controls are
 * the same for all of them.
 */
export interface Theme {
  /** Prefix for saved data, so each game has its own high score and hints. */
  storage: string;
  /** First-run hint, e.g. "JUMP" / "SLIDE" wording and the warning line. */
  hint: { up: string; down: string; warning: string };
  cast: Record<ObstacleType, CharacterSpec>;
  set: SetLook;
  /** Load anything the hero needs before `createHero` is called. */
  loadHero(): Promise<void>;
  createHero(): Hero;
}

const bolt: Theme = {
  storage: 'breakout-bolt',
  hint: { up: 'JUMP', down: 'SLIDE', warning: 'SIGN HOLDERS CAN’T BE JUMPED!' },
  cast: BOLT_CAST,
  set: MOUNTAIN_SET,
  loadHero: async () => {},
  createHero: createBoltHero,
};

/** Sci-Fly Skedaddle: the drone from the Hood Science comic, on a city street at sunset. */
const scifly: Theme = {
  storage: 'scifly-skedaddle',
  hint: { up: 'FLY UP', down: 'DIVE', warning: 'YOU CAN’T FLY OVER A NET!' },
  cast: SCIFLY_CAST,
  set: {
    backdrop: 'scifly/Backdrop.jpg', sky: 0x7c8ac4, haze: 0x8f9058, horizon: 0.1, height: 105, fill: 0xd9d4ff, key: 0xffcf9c,
  },
  loadHero: loadSciFly,
  createHero: createSciFlyHero,
};

const THEMES: Record<string, Theme> = { bolt, scifly };

export function currentTheme(): Theme {
  return THEMES[document.documentElement.dataset.game ?? 'bolt'] ?? bolt;
}
