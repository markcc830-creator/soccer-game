// shots.js — the three deterministic renders the dossier's screenshots are
// taken from. The game reads ?shot=start|play|end&seed=N:
//   start — kickoff formation, title banner, clock 01:30, 0–0.
//   play  — a scripted 14-second passage, frozen mid-match: the ball is in
//           play, both teams are spread out, the clock has run down.
//   end   — a whole scripted 90-second match, frozen at full time.
// Every shot uses the same seed, so the same URL always renders the same
// frame. The bot (input.js) plays the blue side; the red side is the AI.

import { createWorld, startMatch, stepWorld } from './world.js';
import { botInput } from './input.js';

const PLAY_TICKS = 14 * 60; // 14 seconds of scripted play

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  const seed = Number(q.get('seed') || '1') || 1;
  if (shot === 'start' || shot === 'play' || shot === 'end') {
    return { shot, seed };
  }
  return { shot: null, seed };
}

export function buildShotWorld(shot, seed) {
  const world = createWorld(seed);
  if (shot === 'start') {
    return world; // title phase, kickoff formation, untouched.
  }
  startMatch(world);
  if (shot === 'play') {
    for (let i = 0; i < PLAY_TICKS; i++) {
      stepWorld(world, botInput(world));
      if (world.phase !== 'play') break;
    }
    // Freeze mid-play: hide a goal banner if the scripted passage ended
    // on one, so the shot reads as live play.
    if (world.phase === 'goal') {
      world.phase = 'play';
      world.goalBanner = null;
    }
    return world;
  }
  // end: run the whole match with the bot until the whistle.
  let guard = 0;
  while (world.phase !== 'fulltime' && guard < 60 * 180) {
    stepWorld(world, botInput(world));
    guard++;
  }
  return world;
}
