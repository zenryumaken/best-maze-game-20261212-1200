// pathfind.js: the shortest route through open passages — click-to-move follows it,
// and the screenshot autopilot steers by it. Doors, gates and pits are honoured, so a
// route it returns is always one the player could really walk.

import { WALL_E, WALL_N, WALL_S, WALL_W, cellKey, openNeighbours } from './maze.js';

const DIR_OF = [
  { dx: 0, dy: -1, wall: WALL_N },
  { dx: 1, dy: 0, wall: WALL_E },
  { dx: 0, dy: 1, wall: WALL_S },
  { dx: -1, dy: 0, wall: WALL_W },
];

/**
 * Can the player step from (x, y) into the neighbour in direction d right now?
 * `world` carries the maze, the doors, the gates and the pits.
 */
export function canStep(world, x, y, d) {
  const maze = world.maze;
  if (maze.walls[y * maze.cols + x] & d.wall) return false;
  const nx = x + d.dx;
  const ny = y + d.dy;
  if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) return false;
  const door = maze.doors.get(cellKey(nx, ny));
  if (door && !door.open && world.keysHeld <= 0) return false;
  const pit = maze.crumble.get(cellKey(nx, ny));
  if (pit && pit.gone) return false;
  // A one-way gate lets you through only in its arrow's direction: stepping into
  // the gate cell against the arrow is blocked, so the way out is one-way even
  // where the corridor turns. Stepping back out of a gate cell is always allowed.
  const gate = maze.gates.get(cellKey(nx, ny));
  if (gate && (gate.dx !== d.dx || gate.dy !== d.dy)) return false;
  return true;
}

/**
 * Shortest walkable route from (sx, sy) to (tx, ty) as a list of {dx, dy} steps,
 * or null when no route exists. `isGoal` may replace the single target: the search
 * stops at the first cell it answers true for.
 */
export function findRoute(world, sx, sy, isGoal) {
  const maze = world.maze;
  const seen = new Uint8Array(maze.cols * maze.rows);
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  seen[sy * maze.cols + sx] = 1;
  let found = -1;
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (isGoal(x, y)) {
      found = y * maze.cols + x;
      break;
    }
    for (const d of DIR_OF) {
      if (!canStep(world, x, y, d)) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (seen[ny * maze.cols + nx]) continue;
      seen[ny * maze.cols + nx] = 1;
      prev[ny * maze.cols + nx] = y * maze.cols + x;
      queue.push([nx, ny]);
    }
  }
  if (found === -1) return null;
  const steps = [];
  let at = found;
  while (prev[at] !== -1) {
    const from = prev[at];
    steps.push({ dx: (at % maze.cols) - (from % maze.cols), dy: Math.floor(at / maze.cols) - Math.floor(from / maze.cols) });
    at = from;
  }
  return steps.reverse();
}

/** Route to a single cell, or null. */
export function findRouteTo(world, sx, sy, tx, ty) {
  return findRoute(world, sx, sy, (x, y) => x === tx && y === ty);
}

/** The neighbours of (x, y) the player could step into right now. */
export function walkableNeighbours(world, x, y) {
  const out = [];
  for (const d of DIR_OF) {
    if (canStep(world, x, y, d)) out.push({ x: x + d.dx, y: y + d.dy, dir: d });
  }
  return out;
}

/**
 * True when the cell has no open passage but the way back — a dead end the player
 * can feel coming. Judged on the maze's walls alone: a one-way gate or a locked
 * door never makes a corridor a dead end.
 */
export function isDeadEnd(world, x, y) {
  return openNeighbours(world.maze, x, y).length <= 1;
}

export { openNeighbours };
