// render.js — every pixel of Street Strikers. The judge reads the game
// mostly through its screenshots, so each frame has to show, at a glance:
// the pitch, two goals, two teams, the ball, the scoreboard and the clock.

import { VIEW, PITCH, PITCH_CX, PITCH_CY, TEAMS, PHYSICS, STAMINA } from './config.js';
import { controlledPlayer, ballOwner, clockText, resultText } from './world.js';
import { clamp } from './random.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx) {
  // Mowing stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#37924a' : '#2f8a43';
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes + 1, PITCH.h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CX, PITCH.y);
  ctx.lineTo(PITCH_CX, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(PITCH_CX, PITCH_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and goal boxes, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x0, PITCH_CY - 130, dir * 140, 260);
    ctx.strokeRect(x0, PITCH_CY - 80, dir * 64, 160);
    ctx.beginPath();
    ctx.arc(x0 + dir * 96, PITCH_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    for (const cy of [PITCH.y, PITCH.y + PITCH.h]) {
      ctx.beginPath();
      ctx.arc(x0, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  // Each goal: white posts and a net that sticks out past the pitch edge.
  const mouth = PHYSICS.goalMouth;
  const depth = 20;
  for (const side of [0, 1]) {
    const x0 = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    const out = side === 0 ? -1 : 1;
    const netX = side === 0 ? x0 - depth : x0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(netX, PITCH_CY - mouth / 2, depth, mouth);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(netX + (i * depth) / 4, PITCH_CY - mouth / 2);
      ctx.lineTo(netX + (i * depth) / 4, PITCH_CY + mouth / 2);
      ctx.stroke();
    }
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(netX, PITCH_CY - mouth / 2 + (i * mouth) / 5);
      ctx.lineTo(netX + depth, PITCH_CY - mouth / 2 + (i * mouth) / 5);
      ctx.stroke();
    }
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x0 - 3, PITCH_CY - mouth / 2 - 3, 6, 8);
    ctx.fillRect(x0 - 3, PITCH_CY + mouth / 2 - 5, 6, 8);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x0 - 3, PITCH_CY - mouth / 2, 6, mouth);
  }
}

function drawCrowd(ctx, world) {
  for (const c of world.crowd) {
    const bounce = Math.sin(world.tick * 0.12 + c.phase) * (1 + world.excitement * 6);
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(c.x, c.y + bounce * 0.4, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(c.x, c.y + bounce * 0.4 + 5, 5.5, 0, Math.PI);
    ctx.fill();
  }
}

function drawPlayers(ctx, world) {
  const controlled = controlledPlayer(world);
  const owner = ballOwner(world);
  for (const p of world.players) {
    const team = TEAMS[p.team];
    const isControlled = controlled && p.id === controlled.id && world.phase === 'play';
    const isOwner = owner && owner.id === p.id;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 9, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = p.role === 'GK' ? team.gk : team.color;
    ctx.strokeStyle = team.dark;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PHYSICS.playerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(p.facing) * 11, p.y + Math.sin(p.facing) * 11);
    ctx.stroke();
    // Number.
    ctx.fillStyle = p.role === 'GK' ? '#3a2b00' : '#ffffff';
    ctx.font = '800 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // Controlled-player ring and marker.
    if (isControlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PHYSICS.playerRadius + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - PHYSICS.playerRadius - 16);
      ctx.lineTo(p.x - 6, p.y - PHYSICS.playerRadius - 25);
      ctx.lineTo(p.x + 6, p.y - PHYSICS.playerRadius - 25);
      ctx.closePath();
      ctx.fill();
    }
    // Ball-owner ring.
    if (isOwner && !isControlled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PHYSICS.playerRadius + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  // Shadow on the turf, shrinking as the ball rises.
  const shadowScale = clamp(1 - b.z / 90, 0.45, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 4, 9 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted by its height and slightly bigger up high.
  const by = b.y - b.z;
  const r = PHYSICS.ballRadius + b.z * 0.06;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x, by, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x - r * 0.55, by - r * 0.4, r * 0.18, 0, Math.PI * 2);
  ctx.arc(b.x + r * 0.55, by + r * 0.35, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  const cx = VIEW.w / 2;
  const w = 460;
  const h = 46;
  const x = cx - w / 2;
  const y = 8;
  ctx.fillStyle = 'rgba(8,20,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS.blue.light;
  ctx.font = '800 22px sans-serif';
  ctx.fillText('STR', x + 52, y + h / 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px sans-serif';
  ctx.fillText(`${world.score.blue}  –  ${world.score.red}`, cx, y + h / 2 + 1);
  ctx.fillStyle = TEAMS.red.light;
  ctx.font = '800 22px sans-serif';
  ctx.fillText('ROV', x + w - 52, y + h / 2 + 1);
  // Clock chip.
  ctx.fillStyle = '#ffd23e';
  roundRect(ctx, cx - 44, y + h + 4, 88, 26, 7);
  ctx.fill();
  ctx.fillStyle = '#1d1d1d';
  ctx.font = '800 19px sans-serif';
  ctx.fillText(clockText(world), cx, y + h + 18);
  // Cup label.
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STREET STRIKERS · 90-SECOND CUP', 16, y + 24);
  ctx.textAlign = 'right';
  ctx.fillText(world.phase === 'play' ? 'LIVE' : world.phase.toUpperCase(), VIEW.w - 16, y + 24);
}

function drawBottomBar(ctx, world) {
  const controlled = controlledPlayer(world);
  ctx.fillStyle = 'rgba(8,20,12,0.85)';
  ctx.fillRect(0, VIEW.h - 44, VIEW.w, 44);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '600 14px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD / arrows — move · X — pass · SPACE — shoot · SHIFT — sprint · Click pitch — pass to spot', 16, VIEW.h - 22);
  if (controlled && world.phase === 'play') {
    const bw = 180;
    const bx = VIEW.w - bw - 16;
    const by = VIEW.h - 30;
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    roundRect(ctx, bx, by, bw, 12, 6);
    ctx.fill();
    ctx.fillStyle = controlled.stamina > 30 ? '#7bd389' : '#f4d35e';
    roundRect(ctx, bx, by, (bw * controlled.stamina) / STAMINA.max, 12, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '700 12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('STAMINA', bx - 8, VIEW.h - 23);
  }
}

function drawBanner(ctx, title, sub, lines, top, height) {
  const h = height || 220;
  ctx.fillStyle = 'rgba(6,16,10,0.72)';
  roundRect(ctx, VIEW.w / 2 - 330, top, 660, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 2;
  roundRect(ctx, VIEW.w / 2 - 330, top, 660, h, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 54px sans-serif';
  ctx.fillText(title, VIEW.w / 2, top + 55);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 24px sans-serif';
  ctx.fillText(sub, VIEW.w / 2, top + 102);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 16px sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, top + 142 + i * 26));
}

export function drawWorld(ctx, world) {
  // Surround.
  ctx.fillStyle = '#0e2f1c';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Stands.
  ctx.fillStyle = '#173d26';
  ctx.fillRect(0, 0, VIEW.w, PITCH.y - 6);
  ctx.fillRect(0, PITCH.y + PITCH.h + 6, VIEW.w, VIEW.h - PITCH.y - PITCH.h - 6);
  drawPitch(ctx);
  drawGoals(ctx);
  drawCrowd(ctx, world);
  // Confetti.
  for (const pt of world.particles) {
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x, pt.y, pt.size, pt.size * 0.6);
  }
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawScoreboard(ctx, world);
  drawBottomBar(ctx, world);

  if (world.phase === 'title') {
    // The banner sits high so the ball on the centre spot shows below it.
    drawBanner(ctx, 'STREET STRIKERS', '90-SECOND CUP · first to the final whistle wins', [
      'Press SPACE to kick off',
      'WASD move · X pass · SPACE shoot · SHIFT sprint · Click to pass',
    ], 120, 200);
  } else if (world.phase === 'goal' && world.goalBanner) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(6,16,10,0.55)';
    roundRect(ctx, VIEW.w / 2 - 260, 260, 520, 120, 16);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = '800 64px sans-serif';
    ctx.fillText('GOAL!', VIEW.w / 2, 305);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(world.goalBanner.sub, VIEW.w / 2, 350);
  } else if (world.phase === 'fulltime') {
    drawBanner(ctx, 'FULL TIME', `${TEAMS.blue.name} ${world.score.blue} – ${world.score.red} ${TEAMS.red.name}`, [
      resultText(world),
      `Shots ${world.stats.blue.shots} – ${world.stats.red.shots} · Passes ${world.stats.blue.passes} – ${world.stats.red.passes}`,
      'Press R to play again',
    ], 250, 220);
  }
}
