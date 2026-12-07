// The screenshot scenes behind ?shot=kickoff|pass|shot|goal|fulltime. Each one plays the real
// rules forward from a fresh world with a fixed seed, steered by the autopilot, so the frame
// is what a real match looks like and the same seed always gives the same frame. A scene
// waits for its moment — a pass in flight after the first goal, a shot rising at the keeper,
// the ball crossing the line, the final whistle — and takes the frame there, so the
// screenshots show the game at its best and most complete.
import { MATCH_SECONDS, PITCH, PITCH_CENTRE, STEP } from './config.js';
import { autopilotInput, choosePassTarget } from './ai.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The match must be this far along before a scene's moment counts, in seconds. */
const PASS_AFTER = 20;
const SHOT_AFTER = 40;
/** The longest a scene plays forward before it takes what it has, in seconds. */
const SCENE_LIMIT = MATCH_SECONDS + 8;
/** A pass or shot reads best a few steps into its flight, trail behind it. */
const IDLE_INPUT = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null };

function stageKickoff(world) {
  world.reset();
  // Just the kickoff settle: both teams in shape, ball at the centre spot, title over it.
  for (let index = 0; index < 0.8 / STEP; index += 1) world.step(STEP, null, true);
  return { screen: SCREEN_TITLE, best: 0 };
}

function stagePass(world, random) {
  world.reset();
  let captured = false;
  for (let index = 0; index < SCENE_LIMIT / STEP; index += 1) {
    const input = autopilotInput(world.state, random);
    world.step(STEP, input, false);
    if (world.state.phase === PHASE_FULLTIME) break;
    const ball = world.state.ball;
    const afterFirstGoal = world.state.score.red >= 1;
    const midPass = ball.flight === 'pass' && ball.flightAge > 0.25 && ball.flightAge < 0.5;
    if (afterFirstGoal && midPass && world.state.elapsed > PASS_AFTER) {
      captured = true;
      break;
    }
  }
  if (!captured) {
    // No goal came in time: force the moment through the real pass instead — a Red with
    // the ball in midfield plays it on, and the frame catches it travelling.
    const carrier = world.state.ball.owner;
    if (carrier && carrier.team === 0) {
      const target = choosePassTarget(world.state, carrier);
      if (target) {
        world.passBall(carrier, target);
        for (let index = 0; index < 0.3 / STEP; index += 1) world.step(STEP, IDLE_INPUT, false);
      }
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.score.red };
}

function stageShotAtGoal(world, random) {
  world.reset();
  let captured = false;
  for (let index = 0; index < SCENE_LIMIT / STEP; index += 1) {
    const input = autopilotInput(world.state, random);
    world.step(STEP, input, false);
    if (world.state.phase === PHASE_FULLTIME) break;
    const ball = world.state.ball;
    const rising = ball.flight === 'shot' && ball.flightAge > 0.12 && ball.flightAge < 0.4;
    if (rising && world.state.elapsed > SHOT_AFTER) {
      captured = true;
      break;
    }
  }
  if (!captured) {
    // No shot came in time: put a Red in range through the real rules and let them shoot.
    const carrier = world.state.ball.owner;
    if (carrier) {
      carrier.x = PITCH.x + PITCH.width * 0.72;
      carrier.y = PITCH_CENTRE.y;
      world.state.ball.x = carrier.x + 19;
      world.state.ball.y = carrier.y;
      world.step(STEP, { ...IDLE_INPUT, shoot: true }, false);
      for (let index = 0; index < 0.22 / STEP; index += 1) world.step(STEP, IDLE_INPUT, false);
    }
  }
  return { screen: SCREEN_PLAY, best: world.state.score.red };
}

function stageGoal(world, random) {
  world.reset();
  let captured = false;
  for (let index = 0; index < SCENE_LIMIT / STEP; index += 1) {
    const input = autopilotInput(world.state, random);
    const events = world.step(STEP, input, false);
    if (world.state.phase === PHASE_FULLTIME) break;
    if (events & EVENT_GOAL) {
      captured = true;
      break;
    }
  }
  if (!captured) {
    // No goal came in time: put a Red in range through the real rules and let them
    // shoot at the far post, a few tries if the keeper gets a hand to one.
    const shooter = world.state.players.find((p) => p.team === 0 && p.role === 'FW');
    for (let attempt = 0; attempt < 4 && !captured; attempt += 1) {
      shooter.x = PITCH.x + PITCH.width * 0.86;
      shooter.y = PITCH_CENTRE.y + (attempt % 2 === 0 ? -38 : 38);
      shooter.vx = 0;
      shooter.vy = 0;
      const ball = world.state.ball;
      ball.owner = shooter;
      ball.x = shooter.x + 19;
      ball.y = shooter.y;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.flight = null;
      ball.flightAge = 0;
      world.step(STEP, { ...IDLE_INPUT, shoot: true }, false);
      for (let index = 0; index < 1.2 / STEP; index += 1) {
        const events = world.step(STEP, IDLE_INPUT, false);
        if (events & EVENT_GOAL) {
          captured = true;
          break;
        }
        if (world.state.phase === PHASE_GOAL || world.state.phase === PHASE_FULLTIME) break;
        if (world.state.ball.owner) break;
      }
    }
  }
  // A few steps into the celebration: the ball sits in the net, the GOAL banner is up,
  // the crowd is still at full bounce and the scoreboard already shows the goal.
  for (let index = 0; index < 0.35 / STEP; index += 1) world.step(STEP, IDLE_INPUT, false);
  return { screen: SCREEN_PLAY, best: world.state.score.red };
}

function stageFulltime(world, random) {
  world.reset();
  // A match runs 120 seconds of clock plus the stoppages (goal celebrations, kickoffs),
  // so the scene plays well past the clock to reach the whistle for certain.
  const limitSeconds = MATCH_SECONDS + 45;
  for (let index = 0; index < limitSeconds / STEP; index += 1) {
    const input = autopilotInput(world.state, random);
    const events = world.step(STEP, input, false);
    if (events & EVENT_FULLTIME) break;
    if (world.state.phase === PHASE_FULLTIME) break;
  }
  return { screen: SCREEN_OVER, best: world.state.score.red };
}

/**
 * Set `world` to the named scene (kickoff, pass, shot, goal or fulltime; any other name
 * is kickoff) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world, random) {
  if (name === 'pass') return stagePass(world, random);
  if (name === 'shot') return stageShotAtGoal(world, random);
  if (name === 'goal') return stageGoal(world, random);
  if (name === 'fulltime') return stageFulltime(world, random);
  return stageKickoff(world);
}
