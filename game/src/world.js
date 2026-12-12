// world.js: the rules of Emberwick — one run across three levels, and everything a
// wrong turn costs. The player carries a lantern; oil is the timer, the map and the
// health bar in one. Embers refill it, dead ends drink it, wisps steal it, and when
// it hits zero the dark wins.

import {
  CRUMBLE_STEPS, LANTERN_RADIUS, LEVELS, MOVE_SECONDS, OIL_DEAD_END, OIL_DRAIN_PER_SECOND,
  OIL_EMBER, OIL_LEVEL_BONUS, OIL_MAX, OIL_PER_MOVE, OIL_WISP_STEAL, SCORE_LEVEL_BONUS, SCORE_MOVE_WEIGHT,
  SCORE_OIL_WEIGHT, SCORE_TIME_WEIGHT, STEP, WISP_TICK_SECONDS,
} from './config.js';
import { createRandom } from './random.js';
import { cellKey, generateMaze } from './maze.js';
import { canStep, findRouteTo, isDeadEnd, walkableNeighbours } from './pathfind.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_KEY = 2;
export const EVENT_DOOR = 4;
export const EVENT_DEAD_END = 8;
export const EVENT_WISP = 16;
export const EVENT_LEVEL = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;
export const EVENT_CRUMBLE = 256;
export const EVENT_GATE = 512;
export const EVENT_LOCKED = 1024;

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

function dirFromKey(dx, dy) {
  for (const d of DIRS) if (d.dx === dx && d.dy === dy) return d;
  return null;
}

/** A fresh run: level one, full oil, the entrance, nothing explored yet. */
export function createWorld(seed) {
  const world = {
    seed,
    random: createRandom(seed),
    levelIndex: 0,
    level: LEVELS[0],
    maze: null,
    player: { x: 0, y: 0, fx: 0, fy: 0, tx: 0, ty: 0, moving: false },
    oil: OIL_MAX,
    time: 0,
    levelTime: 0,
    moves: 0,
    levelMoves: 0,
    keysHeld: 0,
    embers: 0,
    score: 0,
    explored: new Set(),
    visited: new Set(),
    wisps: [],
    route: [],
    toast: '',
    toastUntil: 0,
    wispTimer: 0,
    over: false,
    won: false,
    levelDone: false,
    levelDoneTimer: 0,
    deadEndCharged: new Set(),
    started: false,
  };
  loadLevel(world, 0);
  return world;
}

function loadLevel(world, index) {
  world.levelIndex = index;
  world.level = LEVELS[index];
  world.maze = generateMaze(world.random, world.level);
  world.player.x = world.maze.start.x;
  world.player.y = world.maze.start.y;
  world.player.fx = world.maze.start.x;
  world.player.fy = world.maze.start.y;
  world.player.tx = world.maze.start.x;
  world.player.ty = world.maze.start.y;
  world.player.moving = false;
  world.explored = new Set();
  world.visited = new Set();
  world.wisps = world.maze.wispSpawns.map((s) => ({ x: s.x, y: s.y, home: s }));
  world.route = [];
  world.levelTime = 0;
  world.levelMoves = 0;
  world.deadEndCharged = new Set();
  world.levelDone = false;
  world.levelDoneTimer = 0;
  markExplored(world);
}

function markExplored(world) {
  const r = Math.ceil(LANTERN_RADIUS);
  for (let dy = -r; dy <= r; dy += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      if (dx * dx + dy * dy > LANTERN_RADIUS * LANTERN_RADIUS) continue;
      const x = world.player.x + dx;
      const y = world.player.y + dy;
      if (x < 0 || y < 0 || x >= world.maze.cols || y >= world.maze.rows) continue;
      world.explored.add(cellKey(x, y));
    }
  }
  world.visited.add(cellKey(world.player.x, world.player.y));
}

function say(world, text, seconds = 2.2) {
  world.toast = text;
  world.toastUntil = world.time + seconds;
}

function levelScore(world) {
  const timePart = Math.max(0, 600 - Math.round(world.levelTime) * SCORE_TIME_WEIGHT);
  const movePart = Math.max(0, 300 - world.levelMoves * SCORE_MOVE_WEIGHT);
  const oilPart = Math.round(world.oil) * SCORE_OIL_WEIGHT;
  return SCORE_LEVEL_BONUS + timePart + movePart + oilPart;
}

/** Step the player toward a neighbour cell, if the maze allows it. */
function tryStep(world, dx, dy) {
  const p = world.player;
  if (p.moving) return EVENT_NONE;
  const d = dirFromKey(dx, dy);
  if (!d) return EVENT_NONE;
  const maze = world.maze;
  const nx = p.x + dx;
  const ny = p.y + dy;
  // A wall stops you silently; a locked door, a one-way gate and a pit tell you why.
  if (maze.walls[p.y * maze.cols + p.x] & ({ '0,-1': 1, '1,0': 2, '0,1': 4, '-1,0': 8 }[`${dx},${dy}`])) return EVENT_NONE;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return EVENT_NONE;
  const door = maze.doors.get(cellKey(nx, ny));
  if (door && !door.open) {
    if (world.keysHeld <= 0) {
      say(world, 'LOCKED — the brass gate needs its key.');
      return EVENT_LOCKED;
    }
    door.open = true;
    world.keysHeld -= 1;
    say(world, 'The brass gate swings open.');
    p.tx = nx;
    p.ty = ny;
    p.moving = true;
    world.moves += 1;
    world.levelMoves += 1;
    world.oil = Math.max(0, world.oil - OIL_PER_MOVE);
    return EVENT_DOOR;
  }
  const pit = maze.crumble.get(cellKey(nx, ny));
  if (pit && pit.gone) return EVENT_NONE;
  const gate = maze.gates.get(cellKey(nx, ny));
  if (gate && (gate.dx !== dx || gate.dy !== dy)) {
    say(world, 'ONE-WAY GATE — the arrows only let you through one way.');
    return EVENT_GATE;
  }
  if (!canStep(world, p.x, p.y, { dx, dy, wall: 0 })) return EVENT_NONE;
  p.tx = nx;
  p.ty = ny;
  p.moving = true;
  world.moves += 1;
  world.levelMoves += 1;
  world.oil = Math.max(0, world.oil - OIL_PER_MOVE);
  return EVENT_NONE;
}

/** What the cell the player just arrived on does to them. */
function arrive(world) {
  const p = world.player;
  const maze = world.maze;
  const key = cellKey(p.x, p.y);
  let events = EVENT_NONE;

  // The floor you leave behind gives way: a cracked tile collapses once stepped off.
  for (const [ck, tile] of maze.crumble) {
    if (!tile.gone && tile.cracks > 0 && ck !== key) {
      tile.gone = true;
      events |= EVENT_CRUMBLE;
    }
  }
  const tile = maze.crumble.get(key);
  if (tile && !tile.gone) tile.cracks += 1;

  const ember = maze.embers.get(key);
  if (ember && !ember.taken) {
    ember.taken = true;
    world.embers += 1;
    world.oil = Math.min(OIL_MAX, world.oil + OIL_EMBER);
    say(world, `Ember caught — oil +${OIL_EMBER}.`);
    events |= EVENT_PICKUP;
  }
  const k = maze.keys.get(key);
  if (k && !k.taken) {
    k.taken = true;
    world.keysHeld += 1;
    say(world, 'Brass key — the locked gate can open now.');
    events |= EVENT_KEY;
  }
  markExplored(world);

  // A dead end drinks your oil. Charged once per dead end, so backtracking is free.
  // (The entrance and the beacon are not dead ends, even when they have one exit.)
  const atStart = p.x === maze.start.x && p.y === maze.start.y;
  const atExit = p.x === maze.exit.x && p.y === maze.exit.y;
  if (!atStart && !atExit && isDeadEnd(world, p.x, p.y) && !world.deadEndCharged.has(key)) {
    world.deadEndCharged.add(key);
    world.oil = Math.max(0, world.oil - OIL_DEAD_END);
    say(world, `DEAD END — the dark drinks your oil (−${OIL_DEAD_END}).`, 2.6);
    events |= EVENT_DEAD_END;
  }

  if (p.x === maze.exit.x && p.y === maze.exit.y) {
    const gained = levelScore(world);
    world.score += gained;
    if (world.levelIndex >= LEVELS.length - 1) {
      world.won = true;
      events |= EVENT_WIN;
    } else {
      world.levelDone = true;
      world.levelDoneTimer = 0;
      events |= EVENT_LEVEL;
    }
  }
  return events;
}

/** Wisps drift along the corridors; one that catches you steals oil and vanishes. */
function stepWisps(world) {
  let events = EVENT_NONE;
  for (const wisp of world.wisps) {
    const options = walkableNeighbours(world, wisp.x, wisp.y);
    if (options.length === 0) continue;
    const here = { x: world.player.x, y: world.player.y };
    const dist = Math.abs(wisp.x - here.x) + Math.abs(wisp.y - here.y);
    let pick = options[world.random.int(options.length)];
    if (dist <= 5) {
      let best = Infinity;
      for (const o of options) {
        const d = Math.abs(o.x - here.x) + Math.abs(o.y - here.y);
        if (d < best) {
          best = d;
          pick = o;
        }
      }
    }
    wisp.x = pick.x;
    wisp.y = pick.y;
    if (wisp.x === world.player.x && wisp.y === world.player.y) {
      world.oil = Math.max(0, world.oil - OIL_WISP_STEAL);
      say(world, `A wisp brushes past — oil −${OIL_WISP_STEAL}!`, 2.6);
      wisp.x = wisp.home.x;
      wisp.y = wisp.home.y;
      events |= EVENT_WISP;
    }
  }
  return events;
}

/**
 * Advance the world by `dt` seconds. `dir` is the held direction ({dx, dy} or null)
 * and `route` a queued click-to-move path. Returns an event bitmask for sounds and
 * announcements. The game only runs while `running` is true (not title/pause/over).
 */
export function stepWorld(world, dt, dir, running) {
  if (!running || world.over || world.won) return EVENT_NONE;
  let events = EVENT_NONE;
  world.time += dt;
  world.levelTime += dt;
  world.started = true;

  // Oil burns with time, not just with steps — standing still still costs you.
  world.oil = Math.max(0, world.oil - OIL_DRAIN_PER_SECOND * dt);
  if (world.oil <= 0) {
    world.over = true;
    return EVENT_OVER;
  }

  if (world.levelDone) {
    world.levelDoneTimer += dt;
    if (world.levelDoneTimer > 1.6) {
      world.oil = Math.min(OIL_MAX, world.oil + OIL_LEVEL_BONUS);
      loadLevel(world, world.levelIndex + 1);
      say(world, `${world.level.name} — ${world.level.intro}`, 3.5);
    }
    return events;
  }

  const p = world.player;
  if (p.moving) {
    const speed = 1 / MOVE_SECONDS;
    const dx = p.tx - p.fx;
    const dy = p.ty - p.fy;
    const dist = Math.abs(dx) + Math.abs(dy);
    const stepSize = speed * dt;
    if (stepSize >= dist) {
      p.fx = p.tx;
      p.fy = p.ty;
      p.x = p.tx;
      p.y = p.ty;
      p.moving = false;
      events |= arrive(world);
      if (world.won || world.levelDone) return events;
    } else {
      p.fx += Math.sign(dx) * stepSize;
      p.fy += Math.sign(dy) * stepSize;
    }
  } else {
    let next = null;
    if (world.route.length > 0) {
      next = world.route[0];
      const ev = tryStep(world, next.dx, next.dy);
      events |= ev;
      if (p.moving) world.route.shift();
      else world.route = [];
    } else if (dir) {
      events |= tryStep(world, dir.dx, dir.dy);
    }
  }

  world.wispTimer += dt;
  if (world.wispTimer >= WISP_TICK_SECONDS) {
    world.wispTimer -= WISP_TICK_SECONDS;
    events |= stepWisps(world);
  }
  if (world.oil <= 0) {
    world.over = true;
    events |= EVENT_OVER;
  }
  return events;
}

/** Queue a click-to-move route; a new click replaces the old one. */
export function queueRoute(world, tx, ty) {
  const route = findRouteTo(world, world.player.x, world.player.y, tx, ty);
  world.route = route ?? [];
  return world.route.length > 0;
}

/** Start a fresh run with a new seed. */
export function resetWorld(world, seed) {
  world.seed = seed;
  world.random = createRandom(seed);
  world.score = 0;
  world.time = 0;
  world.moves = 0;
  world.keysHeld = 0;
  world.embers = 0;
  world.oil = OIL_MAX;
  world.over = false;
  world.won = false;
  world.started = false;
  world.toast = '';
  loadLevel(world, 0);
  say(world, `${world.level.name} — ${world.level.intro}`, 3.5);
}

export { CRUMBLE_STEPS, STEP };
