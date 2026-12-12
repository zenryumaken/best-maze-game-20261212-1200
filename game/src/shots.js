// shots.js: the four screenshot scenes. Each one plays the real rules forward from a
// fresh world — a simple autopilot walks the shortest route to its goal — so every
// frame is what a short game really looks like, and the same seed always gives the
// same frame. No scene is posed by hand.

import { STEP } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { findRoute } from './pathfind.js';
import { cellKey } from './maze.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_WIN } from './render.js';

const MAX_STEPS = 60000;

/**
 * Walk the world until `done(world)` is true, steering by `goal(world)` — a
 * predicate over cells the autopilot routes to. Returns true when done, false when
 * the run ended (oil out) or the route ran dry.
 */
function drive(world, goal, done, maxSteps = MAX_STEPS) {
  let steps = 0;
  while (steps < maxSteps) {
    if (world.over || world.won) return done(world);
    if (done(world)) return true;
    if (!world.player.moving && world.route.length === 0 && !world.levelDone) {
      const route = findRoute(world, world.player.x, world.player.y, goal(world));
      if (!route || route.length === 0) return done(world);
      world.route = route;
    }
    stepWorld(world, STEP, null, true);
    steps += 1;
  }
  return done(world);
}

function isExit(world) {
  return (x, y) => x === world.maze.exit.x && y === world.maze.exit.y;
}

/**
 * The autopilot's current objective: the nearest brass key while a locked door
 * stands between the player and the beacon with no key in hand, else the beacon.
 * (Routing straight for the exit with a closed door and no key finds no route.)
 */
function objectiveGoal(world) {
  const closedDoor = [...world.maze.doors.values()].some((d) => !d.open);
  if (closedDoor && world.keysHeld === 0) {
    return (x, y) => {
      const item = world.maze.keys.get(cellKey(x, y));
      return item !== undefined && !item.taken;
    };
  }
  return isExit(world);
}

function nearestUntaken(world, map) {
  return (x, y) => {
    const item = map.get(cellKey(x, y));
    return item !== undefined && !item.taken;
  };
}

function playToLevel(world, index) {
  return drive(world, objectiveGoal, () => world.levelIndex >= index || world.won);
}

/**
 * Stage `name` on a fresh world and return { world, screen } to draw.
 * Tries the seed, then the next ones, until the scene stages cleanly.
 */
export function stageShot(name, seed) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const world = createWorld(seed + attempt);
    const staged = stageOne(name, world);
    if (staged) return staged;
  }
  const world = createWorld(seed);
  return { world, screen: SCREEN_PLAY };
}

function stageOne(name, world) {
  if (name === 'key') {
    if (!playToLevel(world, 1)) return null;
    if (!drive(world, (w) => nearestUntaken(w, w.maze.keys), (w) => w.keysHeld >= 1)) return null;
    // Then walk toward the locked gate, and stop with it in the lantern's light.
    const nearDoor = (w) => {
      for (const [key, door] of w.maze.doors) {
        if (door.open) continue;
        const [x, y] = key.split(',').map(Number);
        if (Math.abs(x - w.player.x) + Math.abs(y - w.player.y) <= 4) return true;
      }
      return false;
    };
    drive(world, (w) => {
      for (const [key, door] of w.maze.doors) {
        if (door.open) continue;
        const [x, y] = key.split(',').map(Number);
        return (cx, cy) => cx === x && cy === y;
      }
      return () => false;
    }, nearDoor, 12000);
    return { world, screen: SCREEN_PLAY };
  }

  if (name === 'wisp') {
    const closeWisp = (w) => w.wisps.some((s) => Math.abs(s.x - w.player.x) + Math.abs(s.y - w.player.y) <= 3);
    drive(world, (w) => nearestUntaken(w, w.maze.embers), closeWisp, 20000);
    return { world, screen: SCREEN_PLAY };
  }

  if (name === 'win') {
    if (!playToLevel(world, 1)) return null;
    if (!playToLevel(world, 2)) return null;
    if (!drive(world, objectiveGoal, (w) => w.won)) return null;
    return { world, screen: SCREEN_WIN };
  }

  // Cover: level two, a dozen moves in — lantern lit, map half-filled, beacon glowing.
  if (!playToLevel(world, 1)) return null;
  drive(world, (w) => nearestUntaken(w, w.maze.keys), (w) => w.levelMoves >= 14, 20000);
  return { world, screen: SCREEN_PLAY };
}
