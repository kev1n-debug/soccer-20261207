// Every tuning number and colour for The Sunset Derby, in one place. The playfield is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size. Reds (home) attack the right-hand goal, Blues the left.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

/** The pitch sits between the two stands; goals stand on its left and right edges. */
export const PITCH = { x: 80, y: 78, width: 1120, height: 564 };
export const PITCH_CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

/** A goal is this tall (half-height each side of the pitch centre line) and this deep. */
export const GOAL = { halfHeight: 62, depth: 26, crossbarZ: 30 };

export const PLAYER = {
  radius: 13,
  walkSpeed: 205,
  sprintSpeed: 295,
  /** Pixels per second squared the velocity chases its target at. */
  accel: 1500,
  /** How close a defender must get, and for how long, to win the ball with a tackle. */
  tackleRadius: 16,
  tackleSeconds: 0.3,
  /** How close a player must be to collect a loose ball. */
  collectRadius: 18,
};

export const BALL = {
  radius: 8,
  /** Exponential drag on a free ball, per second. */
  friction: 0.55,
  passSpeed: 560,
  /** A shot's speed grows with the shooter's stamina, from base to base + bonus. */
  shotBaseSpeed: 700,
  shotStaminaBonus: 160,
  shotRiseSpeed: 190,
  gravity: 900,
  /** A pass or shot still counts as "in flight" while it moves this fast. */
  flightSpeed: 240,
};

export const STAMINA = {
  max: 100,
  sprintDrain: 25,
  regenMoving: 12,
  regenStanding: 20,
  tackleCost: 8,
  /** Below this a player is gassed: slower, and their shots lose power. */
  gassedBelow: 25,
};

/** Kickoff formation, from each team's own goal: goalkeeper, two defenders, a midfielder, a forward. */
export const FORMATION = [
  { role: 'GK', x: 34, y: 0 },
  { role: 'DF', x: 200, y: -140 },
  { role: 'DF', x: 200, y: 140 },
  { role: 'MF', x: 400, y: 0 },
  { role: 'FW', x: 560, y: 0 },
];

export const TEAMS = [
  {
    name: 'Harbor Reds',
    short: 'RED',
    kit: '#d8372f',
    kitDark: '#8f1d18',
    trim: '#ffffff',
    number: '#ffffff',
    attacksRight: true,
  },
  {
    name: 'Cliff Blues',
    short: 'BLU',
    kit: '#2f6fd8',
    kitDark: '#1a3f8f',
    trim: '#ffffff',
    number: '#ffffff',
    attacksRight: false,
  },
];

export const PALETTE = {
  backdrop: '#241a2e',
  skyTop: '#ff9a56',
  skyBottom: '#7a4a8a',
  stand: '#2c2138',
  standEdge: '#4a3560',
  stripeA: '#4da463',
  stripeB: '#449457',
  line: '#f4f6ee',
  goalFrame: '#f8f8f0',
  goalNet: 'rgba(248, 248, 240, 0.45)',
  ball: '#fbfbf4',
  ballPatch: '#1c1c22',
  panel: 'rgba(20, 16, 28, 0.88)',
  panelEdge: '#f2c94c',
  text: '#f6f2e8',
  muted: '#c9bfa8',
  gold: '#f2c94c',
  staminaGood: '#7dd069',
  staminaLow: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the most goals the Reds ever scored in one match is kept (this browser only). */
export const BEST_KEY = 'sunset-derby.best-red-goals';
