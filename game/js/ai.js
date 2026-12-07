// The brains: teammate runs, opponent pressing and marking, goalkeepers, and the choices
// behind a pass and a shot. The autopilot at the bottom plays the Reds the way a decent
// human would, and the screenshot scenes and the title screen's backdrop steer through it.
import { GOAL, PITCH, PITCH_CENTRE, STAMINA, STEP } from './config.js';

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function nearestOpponent(state, player) {
  let best = null;
  let bestDistance = Infinity;
  for (const other of state.players) {
    if (other.team === player.team) continue;
    const d = distance(other.x, other.y, player.x, player.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = other;
    }
  }
  return { player: best, distance: bestDistance };
}

function nearestTeammateToBall(state, team) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of state.players) {
    if (player.team !== team) continue;
    const d = distance(player.x, player.y, state.ball.x, state.ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** The goal a team attacks: Reds the right-hand goal, Blues the left. */
function attackGoalX(team) {
  return team === 0 ? PITCH.x + PITCH.width : PITCH.x;
}

function ownGoalX(team) {
  return team === 0 ? PITCH.x : PITCH.x + PITCH.width;
}

/**
 * The best teammate to pass to: forward progress counts most, then how open they are,
 * then how short the pass is. A pass that moves the team up the pitch beats a safe one back.
 */
export function choosePassTarget(state, carrier) {
  const forward = carrier.team === 0 ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const progress = (mate.x - carrier.x) * forward;
    const open = nearestOpponent(state, mate).distance;
    const dist = distance(mate.x, mate.y, carrier.x, carrier.y);
    const score = progress * 2 + Math.min(open, 220) * 1.5 - dist * 0.4;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Aim at the post farthest from the shooter: the keeper has the longer dive to make. */
export function chooseShootTarget(state, shooter, random) {
  const side = shooter.y < PITCH_CENTRE.y ? 1 : -1;
  return PITCH_CENTRE.y + side * (GOAL.halfHeight - 8 - random() * 10);
}

/** Steer toward a point, stopping once there; sprint when the point is far and legs allow. */
function goTo(movePlayer, player, x, y, dt, sprint) {
  const dx = x - player.x;
  const dy = y - player.y;
  if (Math.hypot(dx, dy) < 12) {
    movePlayer(player, 0, 0, false, dt);
    return;
  }
  movePlayer(player, dx, dy, sprint && player.stamina > STAMINA.gassedBelow, dt);
}

function goalkeeperPlay(state, keeper, dt, random, movePlayer, passBall) {
  const ball = state.ball;
  const goalX = ownGoalX(keeper.team);
  if (ball.owner === keeper) {
    // A keeper with the ball plays it out to a defender, not up the pitch.
    const defender = state.players
      .filter((p) => p.team === keeper.team && p.role === 'DF')
      .reduce((best, p) => (distance(p.x, p.y, ball.x, ball.y) < distance(best.x, best.y, ball.x, ball.y) ? p : best));
    if (random() < dt * 1.4) return passBall(keeper, defender);
    movePlayer(keeper, 0, 0, false, dt);
    return 0;
  }
  if (ball.flight === 'shot' && ball.lastTouchTeam !== keeper.team && ball.vx !== 0) {
    // Dive at where the shot crosses the line: the keeper reads the ball, not the shooter.
    const seconds = (goalX - ball.x) / ball.vx;
    if (seconds > 0 && seconds < 1.2) {
      const yAtLine = ball.y + ball.vy * seconds;
      goTo(movePlayer, keeper, goalX + (keeper.team === 0 ? 14 : -14), Math.max(PITCH_CENTRE.y - GOAL.halfHeight, Math.min(PITCH_CENTRE.y + GOAL.halfHeight, yAtLine)), dt, true);
      return 0;
    }
  }
  // Hold the line, shading toward the ball's height so a near-post shot is covered.
  const shade = Math.max(-46, Math.min(46, (ball.y - PITCH_CENTRE.y) * 0.55));
  // Step a little off the line while the ball is in this keeper's half.
  const ballInHalf = keeper.team === 0 ? ball.x < PITCH_CENTRE.x : ball.x > PITCH_CENTRE.x;
  const pushOut = ballInHalf ? 10 : 0;
  goTo(movePlayer, keeper, goalX + (keeper.team === 0 ? 16 + pushOut : -16 - pushOut), PITCH_CENTRE.y + shade, dt, false);
  return 0;
}

function carrierPlay(state, carrier, dt, random, movePlayer, passBall, shootBall) {
  const ball = state.ball;
  const goalX = attackGoalX(carrier.team);
  const goalDistance = distance(ball.x, ball.y, goalX, PITCH_CENTRE.y);
  const presser = nearestOpponent(state, carrier);
  // In range and the keeper is off their line: have a go, more often the closer it is.
  if (goalDistance < 330 && random() < dt * (goalDistance < 200 ? 2.6 : 1.6)) {
    return shootBall(carrier, chooseShootTarget(state, carrier, random));
  }
  // Pressed hard, or a teammate is wide open upfield: move the ball on.
  const target = choosePassTarget(state, carrier);
  const openMate = target && nearestOpponent(state, target).distance > 130;
  if ((presser.distance < 42 && random() < dt * 1.4) || (openMate && random() < dt * 0.4)) {
    return passBall(carrier, target);
  }
  // Otherwise dribble at the goal, sidestepping the nearest defender.
  const forward = carrier.team === 0 ? 1 : -1;
  let mx = forward * 1;
  let my = (PITCH_CENTRE.y - carrier.y) * 0.002;
  if (presser.player && presser.distance < 90) {
    const away = carrier.y < presser.player.y ? -1 : 1;
    my += away * 0.9;
  }
  movePlayer(carrier, mx, my, presser.distance < 70 && carrier.stamina > 40, dt);
  return 0;
}

function supportPlay(state, player, dt, movePlayer) {
  const ball = state.ball;
  const forward = player.team === 0 ? 1 : -1;
  // Push up toward the opponent's goal, keeping the shape spread across the pitch.
  const upfield = Math.max(0, (ball.x - player.homeX) * forward) * 0.35;
  const targetX = player.homeX + forward * upfield;
  const spread = player.role === 'FW' ? 0.9 : 0.55;
  const targetY = player.homeY + (ball.y - PITCH_CENTRE.y) * 0.25 * spread;
  goTo(movePlayer, player, targetX, targetY, dt, false);
}

function pressPlay(state, player, dt, random, movePlayer, isNearest, isSecond) {
  const ball = state.ball;
  if (!ball.owner) {
    // A loose ball is a race: run at where it will be, not where it is.
    const leadX = ball.x + ball.vx * 0.25;
    const leadY = ball.y + ball.vy * 0.25;
    goTo(movePlayer, player, leadX, leadY, dt, true);
    return;
  }
  if (isNearest) {
    // Press the carrier: sprint in while the legs last, then the press goes soft.
    goTo(movePlayer, player, ball.owner.x, ball.owner.y, dt, player.stamina > STAMINA.gassedBelow);
    return;
  }
  if (isSecond) {
    // Cut the passing lane: stand between the carrier and their best outlet.
    const outlet = choosePassTarget(state, ball.owner);
    if (outlet) {
      goTo(movePlayer, player, (ball.owner.x + outlet.x) / 2, (ball.owner.y + outlet.y) / 2, dt, false);
      return;
    }
  }
  // The rest hold a goal-side shape, shading toward the ball.
  const targetX = player.homeX + (ball.x - player.homeX) * 0.22;
  const targetY = player.homeY + (ball.y - player.homeY) * 0.3;
  goTo(movePlayer, player, targetX, targetY, dt, false);
}

/**
 * Steer every player except the human-controlled Red. Returns the event flags of any
 * pass or shot an AI player makes. `movePlayer`, `passBall` and `shootBall` are the
 * world's own functions, passed in so this file stays free of match state.
 */
export function steerPlayers(state, controlled, dt, random, movePlayer, passBall, shootBall) {
  let events = 0;
  const ball = state.ball;
  const nearestByTeam = [null, null];
  const secondByTeam = [null, null];
  for (let team = 0; team < 2; team += 1) {
    const sorted = state.players
      .filter((p) => p.team === team && p.role !== 'GK')
      .sort((a, b) => distance(a.x, a.y, ball.x, ball.y) - distance(b.x, b.y, ball.x, ball.y));
    nearestByTeam[team] = sorted[0] || null;
    secondByTeam[team] = sorted[1] || null;
  }
  for (const player of state.players) {
    if (player === controlled) continue;
    if (player.role === 'GK') {
      events |= goalkeeperPlay(state, player, dt, random, movePlayer, passBall);
      continue;
    }
    if (ball.owner === player) {
      events |= carrierPlay(state, player, dt, random, movePlayer, passBall, shootBall);
    } else if (ball.owner && ball.owner.team === player.team) {
      supportPlay(state, player, dt, movePlayer);
    } else if (!ball.owner) {
      // Loose ball: the nearest of each team chases it, the rest hold shape.
      if (nearestByTeam[player.team] === player) pressPlay(state, player, dt, random, movePlayer, true, false);
      else pressPlay(state, player, dt, random, movePlayer, false, false);
    } else {
      pressPlay(state, player, dt, random, movePlayer, nearestByTeam[player.team] === player, secondByTeam[player.team] === player);
    }
  }
  return events;
}

/**
 * The autopilot: plays the Reds the way a decent human would, for the staged screenshots
 * and the title screen's backdrop. Returns the same input shape the keyboard builds:
 * { mx, my, sprint, pass, shoot, passTarget }.
 */
export function autopilotInput(state, random) {
  const ball = state.ball;
  const controlled = nearestTeammateToBall(state, 0);
  const input = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null };
  if (!controlled) return input;
  if (ball.owner === controlled) {
    const goalX = attackGoalX(0);
    const goalDistance = distance(ball.x, ball.y, goalX, PITCH_CENTRE.y);
    if (goalDistance < 320 && random() < STEP * 2) {
      input.shoot = true;
      return input;
    }
    const presser = nearestOpponent(state, controlled);
    const target = choosePassTarget(state, controlled);
    const openMate = target && nearestOpponent(state, target).distance > 140;
    if ((presser.distance < 45 && random() < STEP * 1.5) || (openMate && random() < STEP * 0.4)) {
      input.pass = true;
      input.passTarget = target;
      return input;
    }
    // Shape the move: dribble at goal, veering away from the press.
    input.mx = 1;
    input.my = (PITCH_CENTRE.y - controlled.y) * 0.003;
    if (presser.player && presser.distance < 90) input.my += (controlled.y < presser.player.y ? -1 : 1) * 0.8;
    input.sprint = presser.distance < 70 && controlled.stamina > 40;
    return input;
  }
  if (ball.owner && ball.owner.team === 0) {
    // A teammate has it: run into space ahead of the ball.
    const forward = 1;
    input.mx = forward;
    input.my = (controlled.homeY - controlled.y) * 0.01;
    input.sprint = distance(controlled.x, controlled.y, ball.x, ball.y) > 200;
    return input;
  }
  // Win it back: run at the ball's path, sprinting while far away.
  const leadX = ball.x + ball.vx * 0.25;
  const leadY = ball.y + ball.vy * 0.25;
  const dx = leadX - controlled.x;
  const dy = leadY - controlled.y;
  const dist = Math.hypot(dx, dy) || 1;
  input.mx = dx / dist;
  input.my = dy / dist;
  input.sprint = dist > 140 && controlled.stamina > STAMINA.gassedBelow;
  return input;
}
