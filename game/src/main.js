// main.js: boot and the one loop. Input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves between
// five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the mazes. ?shot=cover|key|wisp|win (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.

import { BEST_KEY, STEP, VIEW_H, VIEW_W } from './config.js';
import { createWorld, EVENT_DEAD_END, EVENT_DOOR, EVENT_GATE, EVENT_KEY, EVENT_LEVEL, EVENT_LOCKED, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, EVENT_WISP, queueRoute, resetWorld, stepWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
// Debug hook for local play-testing (read-only state, never used by the game).
window.__emberwick = { world };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function runShot(name) {
  const scene = stageShot(name, seed);
  let painted = 0;
  function paint() {
    // Fixed "now" so the flicker and the beacon pulse are identical every render.
    renderer.draw(scene.world, scene.screen, scene.world.score, 1.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  const input = createInput(canvas, (x, y) => {
    if (screen !== SCREEN_PLAY) return;
    const { cs, ox, oy } = renderer.mazeOrigin(world);
    const cellX = Math.floor((x - ox) / cs);
    const cellY = Math.floor((y - oy) / cs);
    if (cellX < 0 || cellY < 0 || cellX >= world.maze.cols || cellY >= world.maze.rows) return;
    if (queueRoute(world, cellX, cellY)) audio.unlock();
  });

  function startGame() {
    resetWorld(world, Math.floor(Math.random() * 4294967296));
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Find the golden beacon before your oil runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.play('over');
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    announce(`The lantern died. Score ${world.score}. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    audio.play('win');
    if (world.score > best) {
      best = world.score;
      saveBest(best);
    }
    announce(`Emberwick is lit again. Final score ${world.score}.`);
  }

  function playEventSound(events) {
    if (events & EVENT_PICKUP) audio.play('ember');
    else if (events & EVENT_KEY) audio.play('key');
    else if (events & EVENT_DOOR) audio.play('door');
    else if (events & EVENT_WISP) audio.play('wisp');
    else if (events & EVENT_DEAD_END) audio.play('deadEnd');
    else if (events & EVENT_GATE || events & EVENT_LOCKED) audio.play('gate');
    else if (events & EVENT_LEVEL) audio.play('level');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.muted);
      announce(audio.muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen === SCREEN_PLAY) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const click = input.takeClick();
    if (click && screen === SCREEN_PLAY) input.handleClick(click.x, click.y);
    else if (click && screen === SCREEN_TITLE) startGame();
    const events = stepWorld(world, STEP, screen === SCREEN_PLAY ? input.direction() : null, screen === SCREEN_PLAY);
    if (events) playEventSound(events);
    if (events & EVENT_WIN) winGame();
    else if (events & EVENT_OVER || world.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwick. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
