// The match rules and state, with no drawing and no browser in it: the two teams, the ball,
// passing, shooting, pressing, stamina, goals, throw-ins, the clock and full time. step()
// advances one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound. Nothing here allocates after
// createWorld returns, except the ball's short trail.
import { BALL, FORMATION, GOAL, MATCH_SECONDS, PITCH, PITCH_CENTRE, PLAYER, STAMINA, STEP, TEAMS } from './config.js';
import { steerPlayers } from './ai.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_PASS = 4;
export const EVENT_SHOT = 8;
export const EVENT_TACKLE = 16;
export const EVENT_FULLTIME = 32;
export const EVENT_KICKOFF = 64;

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

/** How long the kickoff settle and the goal celebration last, in seconds. */
const KICKOFF_SETTLE = 0.8;
const GOAL_CELEBRATION = 2.6;
/** How many past ball spots the trail keeps, for the pass and shot streak. */
const TRAIL_LENGTH = 14;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Where a team's formation sits: Reds from the left, Blues mirrored from the right. */
function formationSpot(team, slot) {
  const spot = FORMATION[slot];
  const x = team === 0 ? PITCH.x + spot.x : PITCH.x + PITCH.width - spot.x;
  return { x, y: PITCH_CENTRE.y + spot.y };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let slot = 0; slot < 5; slot += 1) {
      const spot = formationSpot(team, slot);
      players.push({
        team,
        number: slot === 0 ? 1 : slot + 1,
        role: FORMATION[slot].role,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        stamina: STAMINA.max,
        homeX: spot.x,
        homeY: spot.y,
        faceX: team === 0 ? 1 : -1,
        faceY: 0,
        tackle: 0,
        sprinting: false,
      });
    }
  }
  const ball = {
    x: PITCH_CENTRE.x,
    y: PITCH_CENTRE.y,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null,
    trail: [],
    lastTouchTeam: 0,
    flight: null,
    flightAge: 0,
    flightTarget: null,
  };
  const state = {
    players,
    ball,
    score: { red: 0, blue: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE_KICKOFF,
    phaseTimer: KICKOFF_SETTLE,
    kickoffTeam: 0,
    goalTeam: -1,
    crowd: 0,
    elapsed: 0,
  };

  /** The Red nearest the ball: the player the human controls. */
  function controlledPlayer() {
    let best = null;
    let bestDistance = Infinity;
    for (const player of players) {
      if (player.team !== 0) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
    return best;
  }

  function placeForKickoff(team) {
    for (const player of players) {
      const spot = formationSpot(player.team, player.number === 1 ? 0 : player.number - 1);
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.tackle = 0;
      player.stamina = Math.max(player.stamina, 55);
    }
    const forward = players.find((p) => p.team === team && p.role === 'FW');
    ball.x = PITCH_CENTRE.x;
    ball.y = PITCH_CENTRE.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = forward;
    ball.trail.length = 0;
    ball.flight = null;
    ball.flightAge = 0;
    ball.flightTarget = null;
    ball.lastTouchTeam = team;
    state.phase = PHASE_KICKOFF;
    state.phaseTimer = KICKOFF_SETTLE;
    state.kickoffTeam = team;
    state.goalTeam = -1;
  }

  function reset() {
    state.score.red = 0;
    state.score.blue = 0;
    state.clock = MATCH_SECONDS;
    state.crowd = 0;
    state.elapsed = 0;
    for (const player of players) player.stamina = STAMINA.max;
    placeForKickoff(0);
  }

  /** Send the ball to a teammate's feet, with a lead so they take it in stride. */
  function passBall(carrier, target) {
    const leadX = target.x + target.vx * 0.3;
    const leadY = target.y + target.vy * 0.3;
    const dx = leadX - ball.x;
    const dy = leadY - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = Math.min(620, Math.max(380, dist * 1.9));
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.vz = 0;
    ball.owner = null;
    ball.flight = 'pass';
    ball.flightAge = 0;
    ball.flightTarget = target;
    ball.lastTouchTeam = carrier.team;
    return EVENT_PASS;
  }

  /** Drive the ball at the goal mouth, rising off the turf; power follows the shooter's legs. */
  function shootBall(shooter, aimY) {
    const goalX = shooter.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    const dx = goalX - ball.x;
    const dy = aimY - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const power = BALL.shotBaseSpeed + (shooter.stamina / STAMINA.max) * BALL.shotStaminaBonus;
    ball.vx = (dx / dist) * power;
    ball.vy = (dy / dist) * power;
    ball.vz = BALL.shotRiseSpeed * (0.7 + random() * 0.6);
    ball.owner = null;
    ball.flight = 'shot';
    ball.flightAge = 0;
    ball.flightTarget = null;
    ball.lastTouchTeam = shooter.team;
    state.crowd = Math.max(state.crowd, 0.6);
    return EVENT_SHOT;
  }

  function giveGoalKick(defendingTeam) {
    const keeper = players.find((p) => p.team === defendingTeam && p.role === 'GK');
    ball.x = keeper.x;
    ball.y = keeper.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = keeper;
    ball.trail.length = 0;
    ball.flight = null;
    ball.flightAge = 0;
    ball.flightTarget = null;
    ball.lastTouchTeam = defendingTeam;
  }

  function giveThrowIn(entitledTeam, x, y) {
    const taker = players
      .filter((p) => p.team === entitledTeam && p.role !== 'GK')
      .reduce((best, p) => (distance(p.x, p.y, x, y) < distance(best.x, best.y, x, y) ? p : best));
    taker.x = Math.min(PITCH.x + PITCH.width - 30, Math.max(PITCH.x + 30, x));
    taker.y = y;
    taker.vx = 0;
    taker.vy = 0;
    ball.x = taker.x;
    ball.y = taker.y;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = taker;
    ball.trail.length = 0;
    ball.flight = null;
    ball.flightAge = 0;
    ball.flightTarget = null;
    ball.lastTouchTeam = entitledTeam;
  }

  function scoreGoal(team) {
    if (team === 0) state.score.red += 1;
    else state.score.blue += 1;
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_CELEBRATION;
    state.goalTeam = team;
    state.crowd = 1;
    ball.flight = null;
    return EVENT_GOAL;
  }

  /** Move one player toward a velocity, with stamina shaping how fast they can go. */
  function movePlayer(player, wantX, wantY, sprint, dt) {
    const staminaFactor = 0.55 + 0.45 * (player.stamina / STAMINA.max);
    const top = (sprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * staminaFactor;
    const wantSpeed = Math.hypot(wantX, wantY);
    let tx = 0;
    let ty = 0;
    if (wantSpeed > 0.01) {
      tx = (wantX / wantSpeed) * top;
      ty = (wantY / wantSpeed) * top;
    }
    const rate = Math.min(1, (PLAYER.accel * dt) / Math.max(1, Math.hypot(tx - player.vx, ty - player.vy)));
    player.vx += (tx - player.vx) * rate;
    player.vy += (ty - player.vy) * rate;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = Math.min(PITCH.x + PITCH.width - 8, Math.max(PITCH.x + 8, player.x));
    player.y = Math.min(PITCH.y + PITCH.height - 8, Math.max(PITCH.y + 8, player.y));
    const moving = Math.hypot(player.vx, player.vy) > 20;
    if (Math.hypot(player.vx, player.vy) > 40) {
      player.faceX = player.vx / Math.hypot(player.vx, player.vy);
      player.faceY = player.vy / Math.hypot(player.vx, player.vy);
    }
    player.sprinting = sprint && moving;
    if (player.sprinting) player.stamina = Math.max(0, player.stamina - STAMINA.sprintDrain * dt);
    else player.stamina = Math.min(STAMINA.max, player.stamina + (moving ? STAMINA.regenMoving : STAMINA.regenStanding) * dt);
  }

  function pushBallTrail() {
    ball.trail.unshift({ x: ball.x, y: ball.y - ball.z });
    if (ball.trail.length > TRAIL_LENGTH) ball.trail.pop();
  }

  /**
   * One fixed step. `input` steers the controlled Red: { mx, my, sprint, pass, shoot,
   * passTarget }. With `harmless` set (the title screen's backdrop) nobody scores and the
   * clock never runs, so the scene behind the title stays a kickoff.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.phase === PHASE_FULLTIME) return events;
    if (state.phase === PHASE_KICKOFF) {
      // Hold the kickoff shape until the whistle: everyone drifts to their spot.
      state.phaseTimer -= dt;
      for (const player of players) {
        const dx = player.homeX - player.x;
        const dy = player.homeY - player.y;
        if (Math.hypot(dx, dy) > 4) movePlayer(player, dx, dy, false, dt);
        else movePlayer(player, 0, 0, false, dt);
      }
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_PLAY;
        events |= EVENT_KICKOFF;
      }
      return events;
    } else if (state.phase === PHASE_GOAL) {
      state.phaseTimer -= dt;
      state.crowd = Math.max(0, state.crowd - 0.2 * dt);
      for (const player of players) movePlayer(player, 0, 0, false, dt);
      if (state.phaseTimer <= 0) placeForKickoff(1 - state.goalTeam);
      return events;
    }
    if (state.phase !== PHASE_PLAY && !harmless) return events;

    state.elapsed += dt;
    if (!harmless) {
      state.clock = Math.max(0, state.clock - dt);
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = PHASE_FULLTIME;
        return EVENT_FULLTIME;
      }
    }
    state.crowd = Math.max(0, state.crowd - 0.25 * dt);

    const controlled = controlledPlayer();
    const carrier = ball.owner;

    // The human's Red: move, then pass or shoot on their say-so.
    if (input) {
      movePlayer(controlled, input.mx || 0, input.my || 0, Boolean(input.sprint), dt);
      if (carrier === controlled && input.pass && input.passTarget && input.passTarget !== controlled) {
        events |= passBall(controlled, input.passTarget);
      } else if (carrier === controlled && input.shoot) {
        const inRange = ball.x > PITCH.x + PITCH.width * 0.55;
        if (inRange) {
          // Aim at the far post, where the keeper's dive is longest.
          const aimY = PITCH_CENTRE.y + (ball.y < PITCH_CENTRE.y ? 1 : -1) * (GOAL.halfHeight - 8 - random() * 10);
          events |= shootBall(controlled, aimY);
        }
      }
    }

    // Everyone else plays their part: teammates support, opponents press, keepers hold the line.
    events |= steerPlayers(state, controlled, dt, random, movePlayer, passBall, shootBall);

    // A defender glued to the carrier wins it back: pressing costs the presser stamina.
    if (ball.owner) {
      for (const player of players) {
        if (player.team === ball.owner.team || player === controlled) continue;
        if (distance(player.x, player.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRadius) {
          player.tackle += dt;
          if (player.tackle >= PLAYER.tackleSeconds) {
            const angle = random() * Math.PI * 2;
            ball.owner = null;
            ball.vx = Math.cos(angle) * 150;
            ball.vy = Math.sin(angle) * 150;
            ball.flight = null;
            ball.lastTouchTeam = player.team;
            player.stamina = Math.max(0, player.stamina - STAMINA.tackleCost);
            player.tackle = 0;
            events |= EVENT_TACKLE;
            break;
          }
        } else {
          player.tackle = 0;
        }
      }
    }
    // The controlled Red tackles the same way when they press the Blue carrier.
    if (ball.owner && ball.owner.team === 1 && controlled) {
      if (distance(controlled.x, controlled.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRadius) {
        controlled.tackle += dt;
        if (controlled.tackle >= PLAYER.tackleSeconds) {
          const angle = random() * Math.PI * 2;
          ball.owner = null;
          ball.vx = Math.cos(angle) * 150;
          ball.vy = Math.sin(angle) * 150;
          ball.flight = null;
          ball.lastTouchTeam = 0;
          controlled.stamina = Math.max(0, controlled.stamina - STAMINA.tackleCost);
          controlled.tackle = 0;
          events |= EVENT_TACKLE;
        }
      } else {
        controlled.tackle = 0;
      }
    }

    // The ball: carried at its owner's feet, or free with friction, rise and fall.
    if (ball.owner) {
      ball.x = ball.owner.x + ball.owner.faceX * (PLAYER.radius + 6);
      ball.y = ball.owner.y + ball.owner.faceY * (PLAYER.radius + 6);
      ball.z = 0;
      ball.vx = ball.owner.vx;
      ball.vy = ball.owner.vy;
      ball.vz = 0;
      pushBallTrail();
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const drag = Math.exp(-BALL.friction * dt);
      ball.vx *= drag;
      ball.vy *= drag;
      if (ball.z > 0 || ball.vz !== 0) {
        ball.vz -= BALL.gravity * dt;
        ball.z += ball.vz * dt;
        if (ball.z <= 0) {
          ball.z = 0;
          ball.vz = 0;
          if (ball.flight === 'shot') ball.flight = null;
        }
      }
      ball.flightAge += dt;
      pushBallTrail();
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed < BALL.flightSpeed && ball.flight === 'pass') ball.flight = null;

      // A goalkeeper who gets a hand to a rising shot smothers it.
      const keeper = players.find((p) => p.role === 'GK' && p.team === (ball.lastTouchTeam === 0 ? 1 : 0));
      if (keeper && ball.flight === 'shot' && ball.z < GOAL.crossbarZ + 8 && distance(keeper.x, keeper.y, ball.x, ball.y) < 26) {
        ball.owner = keeper;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        ball.flight = null;
        state.crowd = Math.max(state.crowd, 0.5);
        events |= EVENT_SAVE;
      }

      // Anyone close enough to a slow ball takes it; a pass is taken by whoever reaches it first.
      if (!ball.owner && ball.z < 12) {
        for (const player of players) {
          const near = distance(player.x, player.y, ball.x, ball.y) < PLAYER.collectRadius;
          const isTarget = ball.flightTarget === player;
          if (near && (speed < 320 || isTarget)) {
            ball.owner = player;
            ball.flight = null;
            ball.flightTarget = null;
            ball.lastTouchTeam = player.team;
            break;
          }
        }
      }
    }

    // The goal line: inside the posts and under the bar is a goal; over the bar or wide is a goal kick.
    const goalY = PITCH_CENTRE.y;
    if (!ball.owner) {
      if (ball.x > PITCH.x + PITCH.width + 2) {
        if (Math.abs(ball.y - goalY) < GOAL.halfHeight && ball.z < GOAL.crossbarZ) {
          if (!harmless) events |= scoreGoal(0);
          else giveGoalKick(1);
        } else {
          giveGoalKick(1);
        }
      } else if (ball.x < PITCH.x - 2) {
        if (Math.abs(ball.y - goalY) < GOAL.halfHeight && ball.z < GOAL.crossbarZ) {
          if (!harmless) events |= scoreGoal(1);
          else giveGoalKick(0);
        } else {
          giveGoalKick(0);
        }
      } else if (ball.y < PITCH.y - 2 || ball.y > PITCH.y + PITCH.height + 2) {
        const entitled = 1 - ball.lastTouchTeam;
        giveThrowIn(entitled, ball.x, ball.y < PITCH.y ? PITCH.y + 10 : PITCH.y + PITCH.height - 10);
      }
    }

    return events;
  }

  reset();
  return { state, reset, step, placeForKickoff, passBall, shootBall, controlledPlayer };
}
