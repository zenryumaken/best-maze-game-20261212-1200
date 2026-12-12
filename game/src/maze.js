// maze.js: the maze itself — carve it, then dress it with the level's reason to be
// hard: keys and locked doors on the way out, one-way gates, crumbling dead ends,
// embers to find, wisps to dodge. Every placement is seeded, so one number replays it.
//
// A cell is a room; its walls are a bitmask (N=1, E=2, S=4, W=8). The maze is
// carved by randomized Prim's, so every floor cell is reachable and there is
// exactly one route between any two cells — a wrong turn is a real wrong turn.

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

export function cellKey(x, y) {
  return `${x},${y}`;
}

/** Breadth-first distances from (sx, sy) over open passages; -1 where unreachable. */
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [[sx, sy]];
  dist[sy * maze.cols + sx] = 0;
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const walls = maze.walls[y * maze.cols + x];
    for (const d of DIRS) {
      if (walls & d.wall) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      if (dist[ny * maze.cols + nx] !== -1) continue;
      dist[ny * maze.cols + nx] = dist[y * maze.cols + x] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

/** The unique route from start to exit, as a list of [x, y] cells. */
export function solutionPath(maze) {
  const dist = bfsDistances(maze, maze.start.x, maze.start.y);
  const path = [[maze.exit.x, maze.exit.y]];
  let [x, y] = [maze.exit.x, maze.exit.y];
  while (!(x === maze.start.x && y === maze.start.y)) {
    const walls = maze.walls[y * maze.cols + x];
    let moved = false;
    for (const d of DIRS) {
      if (walls & d.wall) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      if (dist[ny * maze.cols + nx] === dist[y * maze.cols + x] - 1) {
        path.push([nx, ny]);
        x = nx;
        y = ny;
        moved = true;
        break;
      }
    }
    if (!moved) break;
  }
  return path.reverse();
}

/** Open neighbours of a cell (passages, ignoring doors and locks). */
export function openNeighbours(maze, x, y) {
  const out = [];
  const walls = maze.walls[y * maze.cols + x];
  for (const d of DIRS) {
    if (walls & d.wall) continue;
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

/**
 * Carve and dress one level. `level` is one entry of LEVELS; `seed` fixes everything.
 * Returns the maze plus every placed feature, ready for the world to play.
 */
export function generateMaze(random, level) {
  const { cols, rows } = level;
  const walls = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);

  // Growing tree: grow the maze from the entrance, usually from the newest cell
  // (a depth-first dive, which winds a long way out) and sometimes from a random
  // active cell (which branches everywhere). A pure dive snakes straight to the
  // exit and hangs every branch off its last cells; pure Prim's branches so much
  // the way out is short and straight. The mix winds a long way out with
  // decisions all along it, dead ends to hide keys in at every distance, and no
  // long corridor with nothing in it.
  const visited = new Uint8Array(cols * rows);
  visited[0] = 1;
  const active = [[0, 0]];
  while (active.length > 0) {
    const at = random.next() < 0.7 ? active.length - 1 : random.int(active.length);
    const [x, y] = active[at];
    const options = [];
    for (const d of DIRS) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (visited[ny * cols + nx]) continue;
      options.push(d);
    }
    if (options.length === 0) {
      active.splice(at, 1);
      continue;
    }
    const d = random.pick(options);
    const nx = x + d.dx;
    const ny = y + d.dy;
    walls[y * cols + x] &= ~d.wall;
    walls[ny * cols + nx] &= ~d.opposite;
    visited[ny * cols + nx] = 1;
    active.push([nx, ny]);
  }

  const maze = {
    cols, rows, walls,
    start: { x: 0, y: 0 },
    exit: { x: cols - 1, y: rows - 1 },
    doors: new Map(), // cellKey -> { open: false }
    keys: new Map(), // cellKey -> { taken: false }
    embers: new Map(), // cellKey -> { taken: false }
    gates: new Map(), // cellKey -> { dx, dy } one-way direction
    crumble: new Map(), // cellKey -> { cracks: 0, gone: false }
    wispSpawns: [],
  };

  const dist = bfsDistances(maze, 0, 0);
  const path = solutionPath(maze);
  const onPath = new Set(path.map(([x, y]) => cellKey(x, y)));
  const degree = (x, y) => openNeighbours(maze, x, y).length;

  // Dead ends (one open neighbour) are where keys hide and floors crumble.
  const deadEnds = [];
  const corridors = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (x === 0 && y === 0) continue;
      if (x === cols - 1 && y === rows - 1) continue;
      const deg = degree(x, y);
      if (deg === 1) deadEnds.push({ x, y });
      else if (deg === 2) corridors.push({ x, y });
    }
  }
  random.shuffle(deadEnds);
  random.shuffle(corridors);

  // Keys hide first, in the farthest dead ends — then the locked doors are placed
  // on the way out only where they cannot stand between a key and the entrance:
  // a door never sits on the route to any key, so a key is never locked behind
  // its own lock. (Picking the doors first could choke the maze into a branchless
  // snake with no dead end left to hide a key in.)
  //
  // A key is good when its branch leaves the way out early: the junction — the
  // last path cell on the key's route — must sit well before the doors, or no
  // door could be placed past it at all. Distance alone misleads: a long branch
  // near the exit is far from the entrance but its junction is nearly at the end.
  const pathIndex = new Map(path.map(([px, py], i) => [cellKey(px, py), i]));
  function junctionOf(tx, ty) {
    let [x, y] = [tx, ty];
    let best = -1;
    while (!(x === 0 && y === 0)) {
      best = Math.max(best, pathIndex.get(cellKey(x, y)) ?? -1);
      const walls = maze.walls[y * cols + x];
      let moved = false;
      for (const d of DIRS) {
        if (walls & d.wall) continue;
        const nx = x + d.dx;
        const ny = y + d.dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (dist[ny * cols + nx] === dist[y * cols + x] - 1) {
          x = nx;
          y = ny;
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
    return best;
  }
  const keyRouteCells = new Set();
  function markKeyRoute(tx, ty) {
    let [x, y] = [tx, ty];
    while (!(x === 0 && y === 0)) {
      keyRouteCells.add(cellKey(x, y));
      const walls = maze.walls[y * cols + x];
      let moved = false;
      for (const d of DIRS) {
        if (walls & d.wall) continue;
        const nx = x + d.dx;
        const ny = y + d.dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (dist[ny * cols + nx] === dist[y * cols + x] - 1) {
          x = nx;
          y = ny;
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
    keyRouteCells.add(cellKey(0, 0));
  }
  const keyCandidates = deadEnds
    .map((c) => ({ ...c, junction: junctionOf(c.x, c.y), far: dist[c.y * cols + c.x] }))
    .sort((a, b) => b.far - a.far);
  let placedKeys = 0;
  // Early tiers take the farthest keys; the last tier takes the earliest junctions,
  // so there is always open path left past them to put the doors on.
  for (const [maxJunction, byJunction] of [[0.5, false], [0.7, false], [0.9, true]]) {
    const pool = byJunction
      ? [...keyCandidates].sort((a, b) => a.junction - b.junction || b.far - a.far)
      : keyCandidates;
    for (const cell of pool) {
      if (placedKeys >= level.keys) break;
      if (maze.keys.has(cellKey(cell.x, cell.y))) continue;
      if (cell.junction > path.length * maxJunction) continue;
      maze.keys.set(cellKey(cell.x, cell.y), { taken: false });
      markKeyRoute(cell.x, cell.y);
      placedKeys += 1;
    }
    if (placedKeys >= level.keys) break;
  }

  // Locked doors sit on the way out, about two thirds along it; one per key.
  // Never on a key's route, never on the entrance or the beacon.
  const doorCells = [];
  for (let i = 0; i < level.keys; i += 1) {
    const want = Math.floor(path.length * (0.55 + 0.18 * i));
    let placed = false;
    for (let j = want; j < path.length - 1; j += 1) {
      const [x, y] = path[j];
      if (keyRouteCells.has(cellKey(x, y))) continue;
      if (maze.doors.has(cellKey(x, y))) continue;
      maze.doors.set(cellKey(x, y), { open: false });
      doorCells.push({ x, y });
      placed = true;
      break;
    }
    if (!placed) {
      for (let j = path.length - 2; j > 0; j -= 1) {
        const [x, y] = path[j];
        if (keyRouteCells.has(cellKey(x, y))) continue;
        if (maze.doors.has(cellKey(x, y))) continue;
        maze.doors.set(cellKey(x, y), { open: false });
        doorCells.push({ x, y });
        break;
      }
    }
  }

  // Embers glow off the main route, so hunting them costs oil and time.
  let placedEmbers = 0;
  const emberPool = random.shuffle([...deadEnds, ...corridors].filter((c) => !onPath.has(cellKey(c.x, c.y))));
  for (const cell of emberPool) {
    if (placedEmbers >= level.embers) break;
    if (maze.keys.has(cellKey(cell.x, cell.y))) continue;
    maze.embers.set(cellKey(cell.x, cell.y), { taken: false });
    placedEmbers += 1;
  }
  for (const cell of random.shuffle([...corridors])) {
    if (placedEmbers >= level.embers) break;
    if (!maze.embers.has(cellKey(cell.x, cell.y)) && !maze.keys.has(cellKey(cell.x, cell.y))) {
      maze.embers.set(cellKey(cell.x, cell.y), { taken: false });
      placedEmbers += 1;
    }
  }

  // One-way gates guard corridor cells on the final approach to the beacon, past
  // the last locked door — so passing one can never cut the player off from a key.
  // A gate is a one-way edge: the arrow is the direction you may travel *into*
  // the cell, along the way out, so a corner cell works as well as a straight one
  // (in a corner the way in and the way out differ, and only the way in is gated).
  // Searched from the exit backwards, spread out so they read as a gauntlet.
  let placedGates = 0;
  const lastDoorIndex = doorCells.reduce((best, c) => Math.max(best, pathIndex.get(cellKey(c.x, c.y)) ?? 0), 0);
  const gateCandidates = [];
  for (let i = path.length - 2; i > lastDoorIndex; i -= 1) {
    const [x, y] = path[i];
    const [px, py] = path[i - 1];
    if (degree(x, y) !== 2) continue;
    if (maze.doors.has(cellKey(x, y))) continue;
    gateCandidates.push({ x, y, dx: x - px, dy: y - py, index: i });
  }
  for (let step = 2; step >= 1 && placedGates < level.gates; step -= 1) {
    for (let j = 0; j < gateCandidates.length && placedGates < level.gates; j += step) {
      const g = gateCandidates[j];
      if (maze.gates.has(cellKey(g.x, g.y))) continue;
      maze.gates.set(cellKey(g.x, g.y), { dx: g.dx, dy: g.dy });
      placedGates += 1;
    }
  }

  // Crumbling floors are dead ends: step in, it cracks; step out, it is gone.
  let placedCrumble = 0;
  for (const cell of deadEnds) {
    if (placedCrumble >= level.crumble) break;
    if (maze.keys.has(cellKey(cell.x, cell.y)) || maze.embers.has(cellKey(cell.x, cell.y))) continue;
    maze.crumble.set(cellKey(cell.x, cell.y), { cracks: 0, gone: false });
    placedCrumble += 1;
  }

  // Wisps start far from the entrance, in open corridors.
  const far = corridors.filter((c) => dist[c.y * cols + c.x] >= 6);
  random.shuffle(far);
  for (let i = 0; i < level.wisps && i < far.length; i += 1) {
    maze.wispSpawns.push({ x: far[i].x, y: far[i].y });
  }

  maze.distFromStart = dist;
  maze.pathLength = path.length;
  return maze;
}
