// main.js — bootstrap and game loop for Street Strikers.
//
// Two ways in:
//   - A plain load is the playable game: title screen, SPACE to kick off,
//     90 seconds, full time, R to play again. Each load seeds from the
//     clock, so no two matches are alike.
//   - ?shot=start|play|end&seed=N renders one deterministic frame for the
//     dossier screenshots and then stops (shots.js builds the state).

import { VIEW } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { makeKeyboard, makeMouse, readInput } from './input.js';
import { drawWorld } from './render.js';
import { parseShot, buildShotWorld } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const { shot, seed } = parseShot();

if (shot) {
  // Screenshot mode: build the frozen state and paint it once.
  const world = buildShotWorld(shot, seed);
  drawWorld(ctx, world);
  document.title = `Street Strikers — ${shot} (seed ${seed})`;
  window.__shotDone = true;
} else {
  // Playable mode.
  let world = createWorld((Date.now() % 2147483647) | 1);
  const keyboard = makeKeyboard();
  const mouse = makeMouse(canvas);
  let paused = false;
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(100, now - last);
    last = now;
    const input = readInput(keyboard, mouse);
    if (input.pause && world.phase === 'play') paused = !paused;
    if (input.restart && world.phase === 'fulltime') {
      world = createWorld((Date.now() % 2147483647) | 1);
      paused = false;
    }
    if (!paused) {
      // Fixed-step the world so the match plays the same speed everywhere.
      const steps = Math.min(4, Math.max(1, Math.round(dt / (1000 / 60))));
      for (let i = 0; i < steps; i++) stepWorld(world, input);
    }
    drawWorld(ctx, world);
    if (paused && world.phase === 'play') {
      ctx.fillStyle = 'rgba(6,16,10,0.6)';
      ctx.fillRect(0, 0, VIEW.w, VIEW.h);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', VIEW.w / 2, VIEW.h / 2);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
