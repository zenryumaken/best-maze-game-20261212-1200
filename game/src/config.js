// EMBERWICK — the maze that burns behind you.
// config.js: every tuned number in one place, so the game can be balanced without
// hunting through the world, the renderer or the maze generator.

export const STEP = 1 / 60;
export const BEST_KEY = 'emberwick-best';

// Canvas layout (the game is drawn at 1280x720 and scales to the window).
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const HUD_H = 64;
export const SIDE_W = 300;
export const MAZE_X = 24;
export const MAZE_Y = HUD_H + 16;

// Movement: one cell per step, tweened so the lantern glides instead of jumping.
export const MOVE_SECONDS = 0.13;
export const TURN_SECONDS = 0.0;

// Lantern: the light radius (in cells) and how fast oil burns.
export const LANTERN_RADIUS = 5;
export const OIL_MAX = 100;
export const OIL_DRAIN_PER_SECOND = 0.25;
export const OIL_PER_MOVE = 0.05;
export const OIL_DEAD_END = 6;
export const OIL_WISP_STEAL = 10;
export const OIL_EMBER = 30;
export const OIL_LEVEL_BONUS = 30;

// Wisps patrol on a slow tick so the player can outrun them.
export const WISP_TICK_SECONDS = 0.85;

// Crumbling floor: steps before a cracked tile gives way.
export const CRUMBLE_STEPS = 2;

// Levels: each one is harder for a reason — a new mechanic, not just a bigger grid.
export const LEVELS = [
  {
    name: 'The Cellar Door',
    cols: 15, rows: 11, keys: 0, wisps: 2, embers: 4, gates: 0, crumble: 0,
    intro: 'Learn the dark. Your lantern is your map — and your timer.',
  },
  {
    name: 'The Brass Key',
    cols: 19, rows: 13, keys: 1, wisps: 3, embers: 5, gates: 2, crumble: 0,
    intro: 'A locked door bars the beacon. Find the brass key first.',
  },
  {
    name: 'The Hollow Deep',
    cols: 23, rows: 15, keys: 2, wisps: 4, embers: 6, gates: 3, crumble: 6,
    intro: 'Two keys, two doors, cracked floors that give way. Do not dawdle.',
  },
];

// Scoring: faster, fewer moves, more oil left.
export const SCORE_TIME_WEIGHT = 12;
export const SCORE_MOVE_WEIGHT = 4;
export const SCORE_OIL_WEIGHT = 6;
export const SCORE_LEVEL_BONUS = 1500;
