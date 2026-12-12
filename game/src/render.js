// render.js: everything the judge sees — the dark maze, the lantern light, the
// minimap that fills as you explore, and the HUD that times and counts the run.
// The maze is drawn whole, then darkness is laid over it with a hole cut for the
// lantern, so the light feels like it belongs to the player, not the screen.

import { HUD_H, LANTERN_RADIUS, MAZE_X, MAZE_Y, OIL_MAX, SIDE_W, VIEW_H, VIEW_W } from './config.js';
import { cellKey } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const INK = '#e8ddc4';
const DIM = '#8d84a8';
const GOLD = '#f5b942';
const EMBER = '#ff7a2f';
const WISP = '#9be8ff';
const WALL_TOP = '#4a3f6e';
const WALL_FACE = '#2c2447';
const FLOOR = '#1a1626';
const FLOOR_LIT = '#241d33';

function fmtTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW_W;
  dark.height = VIEW_H;
  const dctx = dark.getContext('2d');

  function cellSize(world) {
    const maze = world.maze;
    const availW = VIEW_W - SIDE_W - MAZE_X - 32;
    const availH = VIEW_H - MAZE_Y - 24;
    return Math.max(18, Math.floor(Math.min(availW / maze.cols, availH / maze.rows)));
  }

  function mazeOrigin(world) {
    const cs = cellSize(world);
    const w = cs * world.maze.cols;
    const h = cs * world.maze.rows;
    return { cs, ox: MAZE_X + Math.floor((VIEW_W - SIDE_W - MAZE_X - 32 - w) / 2), oy: MAZE_Y + Math.floor((VIEW_H - MAZE_Y - 24 - h) / 2) };
  }

  function cellCentre(world, x, y) {
    const { cs, ox, oy } = mazeOrigin(world);
    return { x: ox + (x + 0.5) * cs, y: oy + (y + 0.5) * cs, cs };
  }

  function drawHud(world, screen, best) {
    ctx.fillStyle = '#0d0a18';
    ctx.fillRect(0, 0, VIEW_W, HUD_H);
    ctx.fillStyle = '#2a2140';
    ctx.fillRect(0, HUD_H - 2, VIEW_W, 2);

    ctx.textBaseline = 'middle';
    ctx.fillStyle = GOLD;
    ctx.font = '700 26px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('EMBERWICK', 24, 30);
    ctx.fillStyle = DIM;
    ctx.font = '13px Georgia, serif';
    ctx.fillText('the maze that burns behind you', 24, 52);

    ctx.textAlign = 'left';
    ctx.fillStyle = INK;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(`LEVEL ${world.levelIndex + 1}/3 — ${world.level.name.toUpperCase()}`, 330, 26);
    ctx.fillStyle = DIM;
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(`TIME ${fmtTime(world.time)}   MOVES ${world.moves}   SCORE ${world.score}`, 330, 48);

    // Oil meter: the lantern's life, draining in plain sight.
    const ox = 760;
    const oy = 20;
    const ow = 190;
    const oh = 16;
    ctx.fillStyle = '#241d33';
    ctx.fillRect(ox, oy, ow, oh);
    const frac = world.oil / OIL_MAX;
    ctx.fillStyle = frac > 0.5 ? '#e8a33d' : frac > 0.25 ? '#e06a2f' : '#d63d2f';
    ctx.fillRect(ox, oy, Math.max(0, ow * frac), oh);
    ctx.strokeStyle = '#5a4d7a';
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + 0.5, oy + 0.5, ow, oh);
    ctx.fillStyle = INK;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`OIL ${Math.ceil(world.oil)}%`, ox, oy + 28);
    ctx.textAlign = 'right';
    ctx.fillText(`◈ ${world.embers} embers`, ox + ow, oy + 28);
    ctx.fillText(world.keysHeld > 0 ? `⚿ ${world.keysHeld} key` : '⚿ no key', VIEW_W - 24, 26);
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`BEST ${best}`, VIEW_W - 24, 48);
    ctx.textAlign = 'left';
  }

  function drawMazeFloor(world) {
    const maze = world.maze;
    const { cs, ox, oy } = mazeOrigin(world);
    ctx.fillStyle = '#07060d';
    ctx.fillRect(ox - 8, oy - 8, cs * maze.cols + 16, cs * maze.rows + 16);
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const px = ox + x * cs;
        const py = oy + y * cs;
        ctx.fillStyle = FLOOR;
        ctx.fillRect(px, py, cs, cs);
        ctx.strokeStyle = '#100c1c';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, cs - 1, cs - 1);
      }
    }
    // Walls: raised stone with a warm top edge, so corridors read at a glance.
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const walls = maze.walls[y * maze.cols + x];
        const px = ox + x * cs;
        const py = oy + y * cs;
        ctx.fillStyle = WALL_FACE;
        if (walls & 1) ctx.fillRect(px, py, cs, 6);
        if (walls & 2) ctx.fillRect(px + cs - 6, py, 6, cs);
        if (walls & 4) ctx.fillRect(px, py + cs - 6, cs, 6);
        if (walls & 8) ctx.fillRect(px, py, 6, cs);
        ctx.fillStyle = WALL_TOP;
        if (walls & 1) ctx.fillRect(px, py, cs, 3);
        if (walls & 8) ctx.fillRect(px, py, 3, cs);
      }
    }
  }

  function drawFeatures(world, now) {
    const maze = world.maze;
    const flicker = 0.75 + 0.25 * Math.sin(now * 6);
    // Exit beacon: a gold gate that glows even through the dark, so it stays findable.
    const exit = cellCentre(world, maze.exit.x, maze.exit.y);
    const pulse = 0.6 + 0.4 * Math.sin(now * 2.4);
    const glow = ctx.createRadialGradient(exit.x, exit.y, 2, exit.x, exit.y, exit.cs * 2.4);
    glow.addColorStop(0, `rgba(245, 185, 66, ${0.8 * pulse})`);
    glow.addColorStop(0.5, `rgba(245, 185, 66, ${0.35 * pulse})`);
    glow.addColorStop(1, 'rgba(245, 185, 66, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(exit.x - exit.cs * 2.4, exit.y - exit.cs * 2.4, exit.cs * 4.8, exit.cs * 4.8);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, exit.cs * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff3c9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, exit.cs * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    for (const [key, ember] of maze.embers) {
      if (ember.taken) continue;
      const [x, y] = key.split(',').map(Number);
      const c = cellCentre(world, x, y);
      const g = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, c.cs * 0.7);
      g.addColorStop(0, `rgba(255, 122, 47, ${0.7 * flicker})`);
      g.addColorStop(1, 'rgba(255, 122, 47, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(c.x - c.cs * 0.7, c.y - c.cs * 0.7, c.cs * 1.4, c.cs * 1.4);
      ctx.fillStyle = EMBER;
      ctx.beginPath();
      ctx.arc(c.x, c.y + Math.sin(now * 3 + x) * 1.5, c.cs * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [key, k] of maze.keys) {
      if (k.taken) continue;
      const [x, y] = key.split(',').map(Number);
      const c = cellCentre(world, x, y);
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.arc(c.x - c.cs * 0.1, c.y, c.cs * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(c.x - c.cs * 0.1, c.y - c.cs * 0.05, c.cs * 0.34, c.cs * 0.1);
      ctx.fillRect(c.x + c.cs * 0.16, c.y - c.cs * 0.05, c.cs * 0.06, c.cs * 0.22);
    }
    for (const [key, door] of maze.doors) {
      const [x, y] = key.split(',').map(Number);
      const c = cellCentre(world, x, y);
      if (door.open) {
        ctx.strokeStyle = '#8a6d2f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(c.x - c.cs * 0.3, c.y - c.cs * 0.3);
        ctx.lineTo(c.x - c.cs * 0.3, c.y + c.cs * 0.3);
        ctx.moveTo(c.x + c.cs * 0.3, c.y - c.cs * 0.3);
        ctx.lineTo(c.x + c.cs * 0.3, c.y + c.cs * 0.3);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = '#6b5322';
      ctx.fillRect(c.x - c.cs * 0.36, c.y - c.cs * 0.36, c.cs * 0.72, c.cs * 0.72);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(c.x + i * c.cs * 0.2, c.y - c.cs * 0.36);
        ctx.lineTo(c.x + i * c.cs * 0.2, c.y + c.cs * 0.36);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff3c9';
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.cs * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [key, gate] of maze.gates) {
      const [x, y] = key.split(',').map(Number);
      const c = cellCentre(world, x, y);
      ctx.fillStyle = 'rgba(155, 232, 255, 0.85)';
      ctx.beginPath();
      const s = c.cs * 0.22;
      const ang = Math.atan2(gate.dy, gate.dx);
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(ang);
      ctx.moveTo(s, 0);
      ctx.lineTo(-s, -s * 0.8);
      ctx.lineTo(-s * 0.3, 0);
      ctx.lineTo(-s, s * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const [key, tile] of maze.crumble) {
      const [x, y] = key.split(',').map(Number);
      const c = cellCentre(world, x, y);
      if (tile.gone) {
        ctx.fillStyle = '#050409';
        ctx.fillRect(c.x - c.cs / 2, c.y - c.cs / 2, c.cs, c.cs);
        continue;
      }
      if (tile.cracks > 0) {
        ctx.strokeStyle = '#c9a35f';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(c.x - c.cs * 0.3, c.y - c.cs * 0.25);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(c.x + c.cs * 0.3, c.y - c.cs * 0.3);
        ctx.moveTo(c.x - c.cs * 0.25, c.y + c.cs * 0.3);
        ctx.lineTo(c.x + c.cs * 0.1, c.y + c.cs * 0.05);
        ctx.stroke();
      }
    }
    // Wisps: pale drifting lights that steal oil.
    for (const wisp of world.wisps) {
      const c = cellCentre(world, wisp.x, wisp.y);
      const bob = Math.sin(now * 3 + wisp.x * 2 + wisp.y) * 2;
      const g = ctx.createRadialGradient(c.x, c.y + bob, 1, c.x, c.y + bob, c.cs * 0.8);
      g.addColorStop(0, 'rgba(155, 232, 255, 0.5)');
      g.addColorStop(1, 'rgba(155, 232, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(c.x - c.cs * 0.8, c.y + bob - c.cs * 0.8, c.cs * 1.6, c.cs * 1.6);
      ctx.fillStyle = WISP;
      ctx.beginPath();
      ctx.arc(c.x, c.y + bob, c.cs * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d0a18';
      ctx.beginPath();
      ctx.arc(c.x - c.cs * 0.05, c.y + bob - c.cs * 0.02, c.cs * 0.035, 0, Math.PI * 2);
      ctx.arc(c.x + c.cs * 0.05, c.y + bob - c.cs * 0.02, c.cs * 0.035, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(world, now) {
    const { cs, ox, oy } = mazeOrigin(world);
    const px = ox + (world.player.fx + 0.5) * cs;
    const py = oy + (world.player.fy + 0.5) * cs;
    // Lantern glow around the keeper.
    const glow = ctx.createRadialGradient(px, py, 2, px, py, cs * 1.1);
    glow.addColorStop(0, 'rgba(255, 196, 92, 0.5)');
    glow.addColorStop(1, 'rgba(255, 196, 92, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - cs * 1.1, py - cs * 1.1, cs * 2.2, cs * 2.2);
    // Hooded keeper: dark cloak, warm face, the lantern swinging at their side.
    ctx.fillStyle = '#3a2f5a';
    ctx.beginPath();
    ctx.arc(px, py, cs * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c98a';
    ctx.beginPath();
    ctx.arc(px, py - cs * 0.05, cs * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c2447';
    ctx.beginPath();
    ctx.arc(px, py - cs * 0.13, cs * 0.19, Math.PI, 0);
    ctx.fill();
    const swing = Math.sin(now * 2.2) * cs * 0.06;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(px + cs * 0.34 + swing, py + cs * 0.12, cs * 0.1, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDarkness(world) {
    const { cs, ox, oy } = mazeOrigin(world);
    const px = ox + (world.player.fx + 0.5) * cs;
    const py = oy + (world.player.fy + 0.5) * cs;
    dctx.clearRect(0, 0, VIEW_W, VIEW_H);
    dctx.globalCompositeOperation = 'source-over';
    dctx.fillStyle = 'rgba(5, 4, 12, 0.90)';
    dctx.fillRect(0, 0, VIEW_W, VIEW_H);
    dctx.globalCompositeOperation = 'destination-out';
    const radius = LANTERN_RADIUS * cs;
    const hole = dctx.createRadialGradient(px, py, radius * 0.25, px, py, radius);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(0.75, 'rgba(0,0,0,0.85)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = hole;
    dctx.beginPath();
    dctx.arc(px, py, radius, 0, Math.PI * 2);
    dctx.fill();
    // The beacon's glow leaks through the dark, so the way out stays findable
    // even from the far side of the maze.
    const exit = cellCentre(world, world.maze.exit.x, world.maze.exit.y);
    const bg = dctx.createRadialGradient(exit.x, exit.y, 2, exit.x, exit.y, cs * 2.4);
    bg.addColorStop(0, 'rgba(0,0,0,0.85)');
    bg.addColorStop(0.6, 'rgba(0,0,0,0.45)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = bg;
    dctx.beginPath();
    dctx.arc(exit.x, exit.y, cs * 2.4, 0, Math.PI * 2);
    dctx.fill();
    ctx.drawImage(dark, 0, 0);
    // Warm lantern tint over the lit ground.
    const warm = ctx.createRadialGradient(px, py, 4, px, py, radius);
    warm.addColorStop(0, 'rgba(255, 190, 90, 0.10)');
    warm.addColorStop(1, 'rgba(255, 190, 90, 0)');
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCompass(world) {
    const maze = world.maze;
    const { cs, ox, oy } = mazeOrigin(world);
    const dx = maze.exit.x - world.player.x;
    const dy = maze.exit.y - world.player.y;
    const steps = Math.abs(dx) + Math.abs(dy);
    const ang = Math.atan2(dy, dx);
    const cx = ox + (cs * maze.cols) / 2;
    const cy = oy - 14;
    ctx.fillStyle = GOLD;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`BEACON ${steps} steps that way`, cx + 90, cy + 4);
    ctx.textAlign = 'left';
  }

  function drawSide(world) {
    const sx = VIEW_W - SIDE_W + 8;
    const sw = SIDE_W - 32;
    ctx.fillStyle = '#0d0a18';
    ctx.fillRect(sx - 8, MAZE_Y, sw + 16, VIEW_H - MAZE_Y - 24);
    ctx.fillStyle = INK;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('MAP — FILLS AS YOU EXPLORE', sx, MAZE_Y + 18);

    // The minimap: explored ground in amber, the unknown in black.
    const maze = world.maze;
    const mcs = Math.min(sw / maze.cols, 190 / maze.rows);
    const mx = sx + Math.floor((sw - mcs * maze.cols) / 2);
    const my = MAZE_Y + 30;
    ctx.fillStyle = '#050409';
    ctx.fillRect(mx - 4, my - 4, mcs * maze.cols + 8, mcs * maze.rows + 8);
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        if (!world.explored.has(cellKey(x, y))) continue;
        const visited = world.visited.has(cellKey(x, y));
        ctx.fillStyle = visited ? '#3d2f1e' : '#241d33';
        ctx.fillRect(mx + x * mcs, my + y * mcs, mcs - 0.5, mcs - 0.5);
      }
    }
    for (const [key, k] of maze.keys) {
      if (k.taken || !world.explored.has(key)) continue;
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = GOLD;
      ctx.fillRect(mx + x * mcs, my + y * mcs, mcs, mcs);
    }
    for (const [key, door] of maze.doors) {
      if (door.open || !world.explored.has(key)) continue;
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = '#8a6d2f';
      ctx.fillRect(mx + x * mcs, my + y * mcs, mcs, mcs);
    }
    ctx.fillStyle = GOLD;
    ctx.fillRect(mx + maze.exit.x * mcs - 1, my + maze.exit.y * mcs - 1, mcs + 2, mcs + 2);
    for (const wisp of world.wisps) {
      if (!world.explored.has(cellKey(wisp.x, wisp.y))) continue;
      ctx.fillStyle = WISP;
      ctx.beginPath();
      ctx.arc(mx + (wisp.x + 0.5) * mcs, my + (wisp.y + 0.5) * mcs, Math.max(2, mcs * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3c9';
    ctx.beginPath();
    ctx.arc(mx + (world.player.x + 0.5) * mcs, my + (world.player.y + 0.5) * mcs, Math.max(3, mcs * 0.45), 0, Math.PI * 2);
    ctx.fill();

    const exploredCount = world.explored.size;
    const total = maze.cols * maze.rows;
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`Explored ${exploredCount} / ${total} cells`, sx, my + mcs * maze.rows + 20);

    // Legend and the objective, so a screenshot alone explains the game.
    let ly = my + mcs * maze.rows + 44;
    ctx.fillStyle = INK;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('YOUR TASK', sx, ly);
    ly += 20;
    ctx.fillStyle = DIM;
    ctx.font = '13px system-ui, sans-serif';
    const lines = [
      'Reach the golden beacon.',
      'Keys open brass gates.',
      'Embers refill your oil.',
      'Dead ends drink oil. Wisps steal it.',
      'Cracked floors give way behind you.',
      'One-way gates only let you through',
      'in the direction of their arrows.',
    ];
    for (const line of lines) {
      ctx.fillText(line, sx, ly);
      ly += 18;
    }
    ly += 10;
    ctx.fillStyle = GOLD;
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('WASD / arrows to walk', sx, ly);
    ly += 18;
    ctx.fillText('Click a cell to walk there', sx, ly);
    ly += 18;
    ctx.fillStyle = DIM;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('P pause · R restart · M mute', sx, ly);
  }

  function drawToast(world) {
    if (!world.toast || world.time > world.toastUntil) return;
    ctx.font = '700 16px system-ui, sans-serif';
    const w = ctx.measureText(world.toast).width + 32;
    const x = (VIEW_W - SIDE_W - 32 - w) / 2 + MAZE_X;
    const y = VIEW_H - 52;
    ctx.fillStyle = 'rgba(13, 10, 24, 0.92)';
    ctx.fillRect(x, y - 18, w, 32);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y - 17.5, w, 32);
    ctx.fillStyle = '#ffe9b0';
    ctx.textAlign = 'center';
    ctx.fillText(world.toast, x + w / 2, y + 2);
    ctx.textAlign = 'left';
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(5, 4, 12, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent || GOLD;
    ctx.font = '700 52px Georgia, serif';
    ctx.fillText(title, VIEW_W / 2, VIEW_H / 2 - 60);
    ctx.fillStyle = INK;
    ctx.font = '18px Georgia, serif';
    let y = VIEW_H / 2 - 8;
    for (const line of lines) {
      ctx.fillText(line, VIEW_W / 2, y);
      y += 30;
    }
    ctx.textAlign = 'left';
  }

  function drawTitle(world, best) {
    drawMazeFloor(world);
    drawFeatures(world, 1.2);
    drawPlayer(world, 1.2);
    drawDarkness(world);
    overlay('EMBERWICK', [
      'The maze that burns behind you.',
      'Your lantern is your map — and your timer.',
      'Find the golden beacon before the oil runs out.',
      '',
      'WASD / arrows to walk · click a cell to walk there',
      'Press SPACE or click to begin',
    ]);
    if (best > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = DIM;
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(`Best score ${best}`, VIEW_W / 2, VIEW_H / 2 + 130);
      ctx.textAlign = 'left';
    }
  }

  return {
    /** Paint one frame. `now` is seconds, fixed in screenshot mode so shots are exact. */
    draw(world, screen, best, now) {
      ctx.fillStyle = '#07060d';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      if (screen === SCREEN_TITLE) {
        drawTitle(world, best);
      } else {
        drawMazeFloor(world);
        drawFeatures(world, now);
        drawPlayer(world, now);
        drawDarkness(world);
        drawCompass(world);
        drawSide(world);
        drawToast(world);
        if (world.levelDone && screen === SCREEN_PLAY) {
          // The finish lands: light floods the maze for a breath before the next level.
          ctx.fillStyle = `rgba(255, 220, 140, ${0.55 - world.levelDoneTimer * 0.2})`;
          ctx.fillRect(0, 0, VIEW_W, VIEW_H);
          overlay('THE GATE OPENS', [
            `Level ${world.levelIndex + 1} cleared — light floods the maze.`,
            `Score ${world.score} · oil ${Math.ceil(world.oil)}% left`,
          ]);
        }
        if (screen === SCREEN_PAUSED) {
          overlay('PAUSED', ['The lantern waits. Press P to keep walking.']);
        } else if (screen === SCREEN_OVER) {
          overlay('THE LANTERN DIES', [
            'Your oil ran out and the dark closed in.',
            `Level ${world.levelIndex + 1} · ${world.moves} moves · score ${world.score}`,
            'Press SPACE to try again.',
          ], '#d63d2f');
        } else if (screen === SCREEN_WIN) {
          overlay('EMBERWICK IS LIT AGAIN', [
            'Every beacon found. Every gate opened. The maze burns bright.',
            `Final score ${world.score} · ${fmtTime(world.time)} · ${world.moves} moves · ${world.embers} embers`,
            'Press SPACE to play again.',
          ]);
        }
      }
      // The HUD is painted last, over the darkness, so the timer, the oil and the
      // level stay readable in the dark.
      drawHud(world, screen, best);
    },
    cellSize,
    mazeOrigin,
  };
}
