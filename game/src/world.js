// world.js — the match itself: state, physics, AI, goals, the clock.
// Everything a tick needs lives here. The simulation is deterministic: the
// only randomness comes from world.rng, which is seeded at creation, so a
// match built from a seed always plays out the same way.

import { PITCH, PITCH_CX, PITCH_CY, MATCH_SECONDS, TEAMS, PHYSICS, STAMINA, FORMATION, PLAYER_NUMBERS, CROWD } from './config.js';
import { makeRng, clamp, dist, angleTo } from './random.js';

const DT = 1 / 60;
const GOAL_PAUSE_TICKS = 100;

function makePlayer(teamKey, role, index) {
  const team = TEAMS[teamKey];
  return {
    id: `${teamKey}-${role}-${index}`,
    team: teamKey,
    role,
    num: PLAYER_NUMBERS[role],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: teamKey === 'blue' ? 0 : Math.PI,
    stamina: STAMINA.max,
    tackleCooldown: 0,
    holdTicks: 0,
    graceTicks: 0,
    home: { x: 0, y: 0 },
    hasBall: false,
  };
}

// A player has just taken the ball: give them a beat to dribble before
// anyone passes or tackles, so plays develop instead of pinballing.
function gainBall(world, p) {
  p.hasBall = true;
  world.ball.owner = p.id;
  world.ball.lastTouch = p.id;
  world.ball.vx = 0;
  world.ball.vy = 0;
  p.holdTicks = PHYSICS.holdTicks;
  p.graceTicks = PHYSICS.graceTicks;
}

function formationSpot(teamKey, role) {
  const f = FORMATION[role];
  const fx = teamKey === 'blue' ? f.x : 1 - f.x;
  return {
    x: PITCH.x + fx * PITCH.w,
    y: PITCH.y + f.y * PITCH.h,
  };
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  const players = [];
  for (const teamKey of ['blue', 'red']) {
    const roles = ['GK', 'DF', 'MF', 'FW'];
    roles.forEach((role, i) => {
      const p = makePlayer(teamKey, role, i);
      const spot = formationSpot(teamKey, role, i);
      p.x = spot.x;
      p.y = spot.y;
      p.home = { x: spot.x, y: spot.y };
      players.push(p);
    });
  }
  // Crowd: fixed dots along the top and bottom stands, colours from the seed.
  const crowd = [];
  for (let row = 0; row < CROWD.rowsTop; row++) {
    for (let x = PITCH.x + 20; x < PITCH.x + PITCH.w - 10; x += CROWD.gap) {
      crowd.push({ x, y: PITCH.y - 26 - row * 18, color: rng.pick(CROWD.colors), phase: rng.range(0, Math.PI * 2) });
    }
  }
  for (let row = 0; row < CROWD.rowsBottom; row++) {
    for (let x = PITCH.x + 20; x < PITCH.x + PITCH.w - 10; x += CROWD.gap) {
      crowd.push({ x, y: PITCH.y + PITCH.h + 26 + row * 18, color: rng.pick(CROWD.colors), phase: rng.range(0, Math.PI * 2) });
    }
  }
  const world = {
    seed,
    rng,
    tick: 0,
    phase: 'title', // title | play | goal | fulltime
    clock: MATCH_SECONDS,
    score: { blue: 0, red: 0 },
    players,
    ball: { x: PITCH_CX, y: PITCH_CY, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null },
    crowd,
    excitement: 0.25,
    particles: [],
    goalBanner: null, // { text, sub, timer }
    goalPause: 0,
    kickoffTeam: 'blue',
    stats: { blue: { shots: 0, passes: 0 }, red: { shots: 0, passes: 0 } },
    lastShot: { blue: -9999, red: -9999 }, // tick of each team's last shot
    log: [],
  };
  placeKickoff(world, 'blue');
  return world;
}

export function placeKickoff(world, teamWithBall) {
  for (const p of world.players) {
    const spot = formationSpot(p.team, p.role);
    p.x = spot.x;
    p.y = spot.y;
    p.vx = 0;
    p.vy = 0;
    p.facing = p.team === 'blue' ? 0 : Math.PI;
    p.stamina = STAMINA.max;
    p.hasBall = false;
  }
  const fw = world.players.find((p) => p.team === teamWithBall && p.role === 'FW');
  world.ball.x = PITCH_CX;
  world.ball.y = PITCH_CY;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  gainBall(world, fw);
  fw.facing = teamWithBall === 'blue' ? 0 : Math.PI;
  world.kickoffTeam = teamWithBall;
}

export function startMatch(world) {
  if (world.phase === 'title') world.phase = 'play';
}

export function playerById(world, id) {
  return world.players.find((p) => p.id === id) || null;
}

export function ballOwner(world) {
  return world.ball.owner ? playerById(world, world.ball.owner) : null;
}

export function controlledPlayer(world) {
  // The blue outfielder nearest the ball is the one you control.
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'blue' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function goalCenter(teamKey) {
  const t = TEAMS[teamKey];
  return { x: t.attackX, y: PITCH_CY };
}

function ownGoalCenter(teamKey) {
  const t = TEAMS[teamKey];
  return { x: t.goalX, y: PITCH_CY };
}

function kickBall(world, from, tx, ty, speed, rise) {
  const b = world.ball;
  const ang = angleTo(from.x, from.y, tx, ty);
  b.vx = Math.cos(ang) * speed;
  b.vy = Math.sin(ang) * speed;
  b.vz = rise;
  b.owner = null;
  from.hasBall = false;
  b.lastTouch = from.id;
}

function bestPassTarget(world, from) {
  // The most open teammate ahead of the ball: furthest forward with the
  // fewest opponents nearby.
  let best = null;
  let bestScore = -Infinity;
  for (const p of world.players) {
    if (p.team !== from.team || p.id === from.id || p.role === 'GK') continue;
    const forward = from.team === 'blue' ? p.x - from.x : from.x - p.x;
    let nearestOpp = Infinity;
    for (const q of world.players) {
      if (q.team === from.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, q.x, q.y));
    }
    const score = forward * 0.6 + nearestOpp * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

function doPass(world, from, target) {
  const aim = target || bestPassTarget(world, from);
  if (!aim) return false;
  const lead = 14;
  const tx = aim.x + aim.vx * lead;
  const ty = aim.y + aim.vy * lead;
  kickBall(world, from, tx, ty, PHYSICS.passSpeed, 0.6);
  world.stats[from.team].passes++;
  return true;
}

function doShoot(world, from, tx, ty) {
  // A team cannot shoot twice in quick succession: a shot needs a build-up.
  if (world.tick - world.lastShot[from.team] < 180) return false;
  const goal = goalCenter(from.team);
  const aimX = tx !== undefined ? tx : goal.x;
  let aimY = ty !== undefined ? ty : goal.y;
  if (tx === undefined) {
    // Aim at a corner of the mouth, away from the goalkeeper — but no shot
    // is perfect: a little error, and sometimes one goes wide.
    const gk = world.players.find((p) => p.team !== from.team && p.role === 'GK');
    const corner = gk && gk.y < PITCH_CY ? PITCH_CY + PHYSICS.goalMouth / 2 - 18 : PITCH_CY - PHYSICS.goalMouth / 2 + 18;
    aimY = world.rng.chance(0.75) ? corner : goal.y + world.rng.range(-30, 30);
    aimY += world.rng.range(-30, 30);
    if (world.rng.chance(0.18)) {
      aimY += (aimY < PITCH_CY ? -1 : 1) * world.rng.range(28, 55); // wide
    }
  }
  kickBall(world, from, aimX, aimY, PHYSICS.shotSpeed, PHYSICS.shotRise);
  world.stats[from.team].shots++;
  world.lastShot[from.team] = world.tick;
  from.stamina = Math.max(0, from.stamina - STAMINA.shootCost);
  return true;
}

function movePlayer(p, tx, ty, speed) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 2) {
    p.vx *= 0.7;
    p.vy *= 0.7;
    return;
  }
  const s = Math.min(speed, d * 0.35);
  p.vx = ((tx - p.x) / d) * s;
  p.vy = ((ty - p.y) / d) * s;
  p.facing = Math.atan2(ty - p.y, tx - p.x);
}

function aiGoalkeeper(world, gk) {
  const b = world.ball;
  const goal = ownGoalCenter(gk.team);
  const incoming =
    b.owner === null &&
    Math.abs(b.vx) > 4 &&
    dist(b.x, b.y, goal.x, goal.y) < 400 &&
    ((gk.team === 'blue' && b.vx < 0) || (gk.team === 'red' && b.vx > 0));
  const guardX = goal.x + (gk.team === 'blue' ? 26 : -26);
  const guardY = clamp(b.y, PITCH_CY - 62, PITCH_CY + 62);
  if (incoming) {
    // Dive at the ball.
    movePlayer(gk, b.x, b.y, PHYSICS.gkSpeed * 1.8);
  } else if (dist(b.x, b.y, goal.x, goal.y) < 300) {
    movePlayer(gk, guardX, guardY, PHYSICS.gkSpeed);
  } else {
    movePlayer(gk, guardX, PITCH_CY, PHYSICS.gkSpeed * 0.7);
  }
}

function aiOutfielder(world, p) {
  const b = world.ball;
  const owner = ballOwner(world);
  const myGoal = goalCenter(p.team);
  const myOwnGoal = ownGoalCenter(p.team);
  if (owner && owner.id === p.id) {
    // I have the ball: drive at their goal, shoot in range, pass if pressed.
    const dGoal = dist(p.x, p.y, myGoal.x, myGoal.y);
    let nearestOpp = Infinity;
    for (const q of world.players) {
      if (q.team === p.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(p.x, p.y, q.x, q.y));
    }
    if (dGoal < 240 && world.rng.chance(0.12)) {
      doShoot(world, p);
      return;
    }
    if (p.holdTicks <= 0 && nearestOpp < 38 && world.rng.chance(0.2)) {
      doPass(world, p);
      return;
    }
    // Weave slightly so runs are not straight lines.
    const weave = Math.sin(world.tick * 0.05 + p.num) * 60;
    movePlayer(p, myGoal.x, myGoal.y + weave, PHYSICS.aiSpeed);
    return;
  }
  if (owner && owner.team === p.team) {
    // A teammate has it: spread out to a support spot ahead of the ball.
    const forward = p.team === 'blue' ? 1 : -1;
    const sx = clamp(b.x + forward * (90 + p.num * 22), PITCH.x + 40, PITCH.x + PITCH.w - 40);
    const sy = clamp(p.home.y + (b.y - PITCH_CY) * 0.35, PITCH.y + 30, PITCH.y + PITCH.h - 30);
    movePlayer(p, sx, sy, PHYSICS.aiSpeed * 0.9);
    return;
  }
  if (owner && owner.team !== p.team) {
    // They have it: nearest presses, the rest drop toward our goal.
    const presser = nearestOutfielder(world, p.team, b.x, b.y);
    if (presser && presser.id === p.id) {
      movePlayer(p, b.x, b.y, PHYSICS.aiSpeed * 1.08);
    } else {
      const gx = myOwnGoal.x + (p.team === 'blue' ? 130 : -130);
      movePlayer(p, gx, clamp(p.home.y + (b.y - PITCH_CY) * 0.4, PITCH.y + 30, PITCH.y + PITCH.h - 30), PHYSICS.aiSpeed * 0.85);
    }
    return;
  }
  // Loose ball: nearest chases it, the rest hold shape.
  const chaser = nearestOutfielder(world, p.team, b.x, b.y);
  if (chaser && chaser.id === p.id) {
    movePlayer(p, b.x, b.y, PHYSICS.aiSpeed * 1.05);
  } else {
    movePlayer(p, p.home.x, p.home.y, PHYSICS.aiSpeed * 0.8);
  }
}

function nearestOutfielder(world, teamKey, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== teamKey || p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function stepBall(world) {
  const b = world.ball;
  const owner = ballOwner(world);
  if (owner) {
    // Dribble: the ball rides just ahead of its owner.
    const dribble = PHYSICS.playerRadius + PHYSICS.ballRadius + 3;
    b.x = owner.x + Math.cos(owner.facing) * dribble;
    b.y = owner.y + Math.sin(owner.facing) * dribble;
    b.z = 0;
    b.vz = 0;
    b.vx = owner.vx;
    b.vy = owner.vy;
    return;
  }
  b.x += b.vx;
  b.y += b.vy;
  b.vx *= PHYSICS.ballFriction;
  b.vy *= PHYSICS.ballFriction;
  if (Math.abs(b.vx) < PHYSICS.ballStop) b.vx = 0;
  if (Math.abs(b.vy) < PHYSICS.ballStop) b.vy = 0;
  // Height: a shot rises, then falls back to the turf.
  if (b.z > 0 || b.vz !== 0) {
    b.z += b.vz;
    b.vz -= PHYSICS.gravity;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 2 ? -b.vz * 0.45 : 0;
    }
  }
  // Walls, with a gap for each goal mouth.
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.h;
  const left = PITCH.x;
  const right = PITCH.x + PITCH.w;
  const inMouth = Math.abs(b.y - PITCH_CY) < PHYSICS.goalMouth / 2;
  if (b.y < top + PHYSICS.ballRadius) {
    b.y = top + PHYSICS.ballRadius;
    b.vy = Math.abs(b.vy) * 0.7;
  }
  if (b.y > bottom - PHYSICS.ballRadius) {
    b.y = bottom - PHYSICS.ballRadius;
    b.vy = -Math.abs(b.vy) * 0.7;
  }
  if (b.x < left + PHYSICS.ballRadius && !(inMouth && b.z < PHYSICS.crossbar)) {
    b.x = left + PHYSICS.ballRadius;
    b.vx = Math.abs(b.vx) * 0.7;
  }
  if (b.x > right - PHYSICS.ballRadius && !(inMouth && b.z < PHYSICS.crossbar)) {
    b.x = right - PHYSICS.ballRadius;
    b.vx = -Math.abs(b.vx) * 0.7;
  }
  // Goals: the ball crossed the line inside the mouth and under the bar.
  if (b.x < left - 4 && inMouth && b.z < PHYSICS.crossbar) {
    onGoal(world, 'red');
  } else if (b.x > right + 4 && inMouth && b.z < PHYSICS.crossbar) {
    onGoal(world, 'blue');
  } else if (b.x < left - 30 || b.x > right + 30) {
    // Over the bar or wide: put it back on the pitch.
    b.x = clamp(b.x, left + PHYSICS.ballRadius, right - PHYSICS.ballRadius);
    b.vx = -b.vx * 0.5;
    b.vz = 0;
    b.z = 0;
  }
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam]++;
  const scorer = TEAMS[scoringTeam].name;
  world.phase = 'goal';
  world.goalPause = GOAL_PAUSE_TICKS;
  world.goalBanner = {
    text: 'GOAL!',
    sub: `${scorer} score — ${world.score.blue} : ${world.score.red}`,
    timer: GOAL_PAUSE_TICKS,
  };
  world.excitement = 1;
  // Confetti over the pitch.
  for (let i = 0; i < 120; i++) {
    world.particles.push({
      x: world.rng.range(PITCH.x, PITCH.x + PITCH.w),
      y: world.rng.range(PITCH.y, PITCH.y + 120),
      vx: world.rng.range(-0.6, 0.6),
      vy: world.rng.range(0.5, 2.2),
      color: world.rng.pick(CROWD.colors),
      size: world.rng.range(3, 7),
      life: world.rng.int(40, 90),
    });
  }
  world.log.push(`goal ${scoringTeam} ${world.score.blue}-${world.score.red} @${world.tick}`);
  // The conceding team kicks off next.
  world.kickoffTeam = scoringTeam === 'blue' ? 'red' : 'blue';
}

function tryTakeBall(world) {
  const b = world.ball;
  if (b.owner || b.z > 18) return;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < PHYSICS.controlRange + PHYSICS.ballRadius && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    gainBall(world, best);
  }
}

function tryTackles(world) {
  const owner = ballOwner(world);
  if (!owner || owner.graceTicks > 0) return;
  for (const p of world.players) {
    if (p.team === owner.team || p.id === owner.id) continue;
    if (p.tackleCooldown > 0) continue;
    if (dist(p.x, p.y, owner.x, owner.y) < PHYSICS.tackleRange) {
      if (world.rng.chance(0.06)) {
        // Won it: the tackler takes the ball and the carrier is beaten.
        owner.hasBall = false;
        gainBall(world, p);
        p.tackleCooldown = PHYSICS.tackleCooldown;
        owner.tackleCooldown = PHYSICS.tackleCooldown;
      }
    }
  }
}

export function stepWorld(world, input) {
  world.tick++;
  // Crowd excitement decays; confetti falls.
  world.excitement = Math.max(0.2, world.excitement - 0.002);
  for (const pt of world.particles) {
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.03;
    pt.life--;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0 && pt.y < PITCH.y + PITCH.h + 40);

  if (world.phase === 'title') {
    if (input.start) startMatch(world);
    return;
  }
  if (world.phase === 'fulltime') return;
  if (world.phase === 'goal') {
    world.goalPause--;
    if (world.goalBanner) world.goalBanner.timer--;
    if (world.goalPause <= 0) {
      world.goalBanner = null;
      placeKickoff(world, world.kickoffTeam);
      world.phase = 'play';
    }
    return;
  }

  // --- play phase ---
  world.clock -= DT;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = 'fulltime';
    world.log.push(`fulltime ${world.score.blue}-${world.score.red}`);
    return;
  }

  const controlled = controlledPlayer(world);
  const owner = ballOwner(world);

  // Move every player: the controlled one by input, the rest by AI.
  for (const p of world.players) {
    if (p.tackleCooldown > 0) p.tackleCooldown--;
    if (p.holdTicks > 0) p.holdTicks--;
    if (p.graceTicks > 0) p.graceTicks--;
    if (p.role === 'GK') {
      aiGoalkeeper(world, p);
      continue;
    }
    if (controlled && p.id === controlled.id) {
      const mx = input.mx || 0;
      const my = input.my || 0;
      const mag = Math.hypot(mx, my);
      const wantSprint = input.sprint && p.stamina > STAMINA.minSprint && mag > 0.1;
      let speed = PHYSICS.playerSpeed;
      if (wantSprint) {
        speed = PHYSICS.sprintSpeed;
        p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain);
      } else {
        p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.regen);
      }
      if (owner && owner.id === p.id) speed *= 1.08; // a carrier edges past a presser
      if (mag > 0.1) {
        const nx = mx / mag;
        const ny = my / mag;
        p.vx = nx * speed;
        p.vy = ny * speed;
        p.facing = Math.atan2(ny, nx);
      } else {
        p.vx *= 0.7;
        p.vy *= 0.7;
      }
      // Pass / shoot, keyboard or mouse.
      if (input.pass && owner && owner.id === p.id) {
        if (input.passTarget) {
          kickBall(world, p, input.passTarget.x, input.passTarget.y, PHYSICS.passSpeed, 0.6);
          world.stats.blue.passes++;
        } else {
          doPass(world, p);
        }
        p.stamina = Math.max(0, p.stamina - STAMINA.passCost);
      }
      if (input.shoot && owner && owner.id === p.id) {
        if (input.shootTarget) {
          doShoot(world, p, input.shootTarget.x, input.shootTarget.y);
        } else {
          doShoot(world, p);
        }
      }
      continue;
    }
    aiOutfielder(world, p);
  }

  // Integrate player positions and keep them on the pitch.
  for (const p of world.players) {
    p.x = clamp(p.x + p.vx, PITCH.x + PHYSICS.playerRadius, PITCH.x + PITCH.w - PHYSICS.playerRadius);
    p.y = clamp(p.y + p.vy, PITCH.y + PHYSICS.playerRadius, PITCH.y + PITCH.h - PHYSICS.playerRadius);
  }

  stepBall(world);
  tryTakeBall(world);
  tryTackles(world);
}

export function clockText(world) {
  const s = Math.max(0, Math.ceil(world.clock));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function resultText(world) {
  if (world.score.blue > world.score.red) return 'Strikers win the cup!';
  if (world.score.red > world.score.blue) return 'Rovers take it — run it back?';
  return 'A draw — honours shared.';
}
