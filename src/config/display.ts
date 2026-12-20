/**
 * Canonical Modern-Retro Display, Safe-Zone, and Depth Constants (v3.0).
 *
 * Internal canvas: 480x360 (4:3, exact 1.5x scale over legacy 320x240).
 *  - Desktop 2x integer scale: 960x720
 *  - Fullscreen 3x integer scale: 1440x1080
 *  - Raspberry Pi Zero 2 W / GamePi: cleanly downscales via Scale.FIT to 320x240
 */

export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 360;
export const CENTER_X = GAME_WIDTH / 2; // 240
export const CENTER_Y = GAME_HEIGHT / 2; // 180
export const RES_SCALE = 1.5;

export const HUD_HEIGHT = 56;
export const WALK_MIN_Y = 222;
export const WALK_MAX_Y = 338;
export const ARENA_WALK_MIN_Y = 218;
export const ARENA_WALK_MAX_Y = 342;

export const FONT_SMALL = 'arcade';
export const FONT_MED = 'arcade12';

export const PORTRAIT_SIZE = 96;
export const HUD_ICON_SIZE = 36;

export const GAME_VERSION_LABEL = 'V3.0: BIRTHDAY EDITION';

/**
 * Unified z-depth bands across StageScene (480x360).
 * Playable entities sort dynamically by `depth = groundY` inside [218..342].
 */
export const STAGE_DEPTHS = {
  SKY: -50,
  SKY_FX: -45,
  FAR_LANDMARK: -35,
  MID_DYNAMIC: -28,
  MIDGROUND: -20,
  MID_ACCENTS: -15,
  ROAD: -10,
  ROAD_FX: -5,
  SEAGULL: 395,
  POPUP: 400,
  FOREGROUND: 420,
  WEATHER: 430,
  BANNER: 460,
  OVERLAY: 500
} as const;
