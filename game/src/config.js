// config.js — every tunable number of Street Strikers lives here, in one
// place, so the pitch, the physics and the teams can be read at a glance.

export const VIEW = { w: 1280, h: 720 };

// The pitch rectangle. Goals sit on its left and right edges.
export const PITCH = { x: 90, y: 96, w: 1100, h: 520 };
export const PITCH_CX = PITCH.x + PITCH.w / 2;
export const PITCH_CY = PITCH.y + PITCH.h / 2;

export const MATCH_SECONDS = 90;

export const TEAMS = {
  blue: {
    key: 'blue',
    name: 'Strikers',
    short: 'STR',
    color: '#2f7de1',
    dark: '#17559f',
    light: '#8fc2f7',
    gk: '#ffd23e',
    goalX: PITCH.x, // the goal this team defends (left)
    attackX: PITCH.x + PITCH.w, // the goal this team attacks (right)
  },
  red: {
    key: 'red',
    name: 'Rovers',
    short: 'ROV',
    color: '#e14b4b',
    dark: '#a92c2c',
    light: '#f7a3a3',
    gk: '#ff8c42',
    goalX: PITCH.x + PITCH.w, // defends right
    attackX: PITCH.x, // attacks left
  },
};

export const PHYSICS = {
  playerRadius: 13,
  ballRadius: 8,
  playerSpeed: 2.7,
  sprintSpeed: 3.8,
  aiSpeed: 2.65,
  gkSpeed: 3.8,
  ballFriction: 0.986,
  ballStop: 0.12,
  passSpeed: 7.6,
  shotSpeed: 10.5,
  shotRise: 2.8, // vertical velocity a shot starts with; peaks below the bar
  gravity: 0.22,
  crossbar: 26, // a ball higher than this over the line is over the bar
  goalMouth: 150, // height of the goal mouth in pixels
  tackleRange: 26,
  tackleCooldown: 45, // ticks before the same player can tackle again
  controlRange: 24, // how close a player must be to take the ball
  holdTicks: 45, // after gaining the ball a player dribbles before passing
  graceTicks: 40, // after gaining the ball a player cannot be tackled yet
};

export const STAMINA = {
  max: 100,
  sprintDrain: 0.9,
  regen: 0.4,
  minSprint: 15,
  shootCost: 6,
  passCost: 2,
};

export const CROWD = {
  rowsTop: 2,
  rowsBottom: 2,
  gap: 26,
  colors: ['#f4d35e', '#ee964b', '#f95738', '#7bd389', '#6aa9ff', '#ff8fb2', '#e8e8e8', '#9b7ede'],
};

// Kickoff formations: where each role stands, as fractions of the pitch.
// Blue defends the left goal and attacks right; red is mirrored.
export const FORMATION = {
  GK: { x: 0.03, y: 0.5 },
  DF: { x: 0.22, y: 0.3 },
  MF: { x: 0.42, y: 0.62 },
  FW: { x: 0.58, y: 0.38 },
};

export const PLAYER_NUMBERS = { GK: 1, DF: 4, MF: 8, FW: 9 };
