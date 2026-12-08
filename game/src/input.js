// input.js — keyboard, mouse, and the bot that plays the scripted matches
// for screenshots. Real input and bot input share one shape, so the world
// cannot tell whether a human or a script is holding the controller:
//   { mx, my, sprint, pass, shoot, passTarget, shootTarget, start, restart }
//
// Keyboard: WASD or arrows to move, X to pass, SPACE to shoot, SHIFT to
// sprint, P to pause, R to restart after full time, SPACE to kick off.
// Mouse: click the pitch to pass toward that spot; click inside the
// opponents' goal mouth to shoot at it.

import { PITCH, PITCH_CY, PHYSICS } from './config.js';
import { controlledPlayer, ballOwner } from './world.js';
import { dist } from './random.js';

export function makeKeyboard() {
  const keys = new Set();
  const pressed = new Set();
  const down = (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  };
  const up = (e) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return {
    keys,
    pressed,
    clearPressed() {
      pressed.clear();
    },
  };
}

export function makeMouse(canvas) {
  const mouse = { x: 0, y: 0, down: false, clicked: null };
  const toGame = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * canvas.width,
      y: ((e.clientY - r.top) / r.height) * canvas.height,
    };
  };
  canvas.addEventListener('mousemove', (e) => {
    const p = toGame(e);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = toGame(e);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = { x: p.x, y: p.y };
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  return mouse;
}

export function readInput(keyboard, mouse) {
  const k = keyboard.keys;
  let mx = 0;
  let my = 0;
  if (k.has('a') || k.has('arrowleft')) mx -= 1;
  if (k.has('d') || k.has('arrowright')) mx += 1;
  if (k.has('w') || k.has('arrowup')) my -= 1;
  if (k.has('s') || k.has('arrowdown')) my += 1;
  const input = {
    mx,
    my,
    sprint: k.has('shift'),
    pass: keyboard.pressed.has('x'),
    shoot: keyboard.pressed.has(' '),
    passTarget: null,
    shootTarget: null,
    start: keyboard.pressed.has(' '),
    restart: keyboard.pressed.has('r'),
    pause: keyboard.pressed.has('p'),
  };
  // A mouse click is a pass toward the spot — or a shot when the click
  // lands inside the goal mouth the blue team is attacking.
  if (mouse.clicked) {
    const c = mouse.clicked;
    const inGoalMouth =
      c.x > PITCH.x + PITCH.w - 70 && Math.abs(c.y - PITCH_CY) < PHYSICS.goalMouth / 2;
    if (inGoalMouth) input.shootTarget = { x: c.x, y: c.y };
    else input.passTarget = { x: c.x, y: c.y };
    input.pass = true;
    if (inGoalMouth) {
      input.shoot = true;
      input.pass = false;
    }
    mouse.clicked = null;
  }
  keyboard.clearPressed();
  return input;
}

// botInput — a simple stand-in for a human, used only by the deterministic
// screenshot modes. It reads the world and returns one tick of input for
// the controlled blue player. It uses world.rng for its small choices, so
// the same seed always produces the same match.
export function botInput(world) {
  const input = {
    mx: 0,
    my: 0,
    sprint: false,
    pass: false,
    shoot: false,
    passTarget: null,
    shootTarget: null,
    start: world.phase === 'title',
    restart: false,
    pause: false,
  };
  if (world.phase !== 'play') return input;
  const me = controlledPlayer(world);
  if (!me) return input;
  const owner = ballOwner(world);
  const b = world.ball;
  const goalX = PITCH.x + PITCH.w;
  const dGoal = dist(me.x, me.y, goalX, PITCH_CY);
  if (owner && owner.id === me.id) {
    // I have it: drive at their goal, shoot in range, pass if crowded.
    let nearestOpp = Infinity;
    for (const q of world.players) {
      if (q.team === 'blue') continue;
      nearestOpp = Math.min(nearestOpp, dist(me.x, me.y, q.x, q.y));
    }
    if (dGoal < 180 && world.rng.chance(0.03)) {
      input.shoot = true;
      return input;
    }
    if (me.holdTicks <= 0 && nearestOpp < 38 && world.rng.chance(0.35)) {
      input.pass = true;
      return input;
    }
    const weave = Math.sin(world.tick * 0.06 + me.num) * 70;
    const dx = goalX - me.x;
    const dy = PITCH_CY + weave - me.y;
    const m = Math.hypot(dx, dy) || 1;
    input.mx = dx / m;
    input.my = dy / m;
    input.sprint = me.stamina > 45 && dGoal > 320;
    return input;
  }
  if (owner && owner.team === 'red') {
    // They have it: press the carrier (no sprint — a press is a jog, and
    // the carrier should sometimes get past you).
    const dx = b.x - me.x;
    const dy = b.y - me.y;
    const m = Math.hypot(dx, dy) || 1;
    input.mx = dx / m;
    input.my = dy / m;
    input.sprint = false;
    return input;
  }
  // Loose ball: go and get it.
  const dx = b.x - me.x;
  const dy = b.y - me.y;
  const m = Math.hypot(dx, dy) || 1;
  input.mx = dx / m;
  input.my = dy / m;
  input.sprint = me.stamina > 55;
  return input;
}
