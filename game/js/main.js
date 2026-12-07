// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=kickoff|pass|shot|goal|fulltime (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, FIELD, GOAL, PITCH, PITCH_CENTRE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_SAVE, EVENT_TACKLE, PHASE_FULLTIME } from './world.js';
import { choosePassTarget } from './ai.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** How close a click must land to a teammate to pass to them, in playfield pixels. */
const CLICK_PASS_RADIUS = 30;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer = createRenderer(canvas);
// A handle for headless playtests (and nothing else): the world the loop steps.
window.__sunsetDerby = { world };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Turn a pointer event's client coordinates into playfield coordinates. */
function toLogical(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
  const offsetX = (rect.width - FIELD.width * scale) / 2;
  const offsetY = (rect.height - FIELD.height * scale) / 2;
  return { x: (clientX - rect.left - offsetX) / scale, y: (clientY - rect.top - offsetY) / scale };
}

function runShot(name) {
  const scene = stageShot(name, world, random);
  const controlled = world.controlledPlayer();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, controlled);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, toLogical);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pendingPass = false;
  let pendingShoot = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Harbor Reds against Cliff Blues, two minutes.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score.red > best) {
      best = world.state.score.red;
      saveBest(best);
    }
    announce(`Full time. Harbor Reds ${world.state.score.red}, Cliff Blues ${world.state.score.blue}.`);
  }

  /** A click on a teammate passes to them; a click on the opponent's goal shoots at it. */
  function resolveClick(click) {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) return ACTION_CONFIRM;
    if (screen !== SCREEN_PLAY) return 0;
    const carrier = world.state.ball.owner;
    if (carrier && carrier.team === 0) {
      let nearest = null;
      let nearestDistance = Infinity;
      for (const player of world.state.players) {
        if (player.team !== 0 || player === carrier) continue;
        const d = Math.hypot(player.x - click.x, player.y - click.y);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearest = player;
        }
      }
      if (nearest && nearestDistance < CLICK_PASS_RADIUS) {
        world.passBall(carrier, nearest);
        return 0;
      }
      const goalX = PITCH.x + PITCH.width;
      const inGoal = click.x > goalX - 60 && Math.abs(click.y - PITCH_CENTRE.y) < GOAL.halfHeight + 40;
      if (inGoal && carrier.x > PITCH.x + PITCH.width * 0.55) {
        const aimY = PITCH_CENTRE.y + (click.y < PITCH_CENTRE.y ? -1 : 1) * (GOAL.halfHeight - 10);
        world.shootBall(carrier, aimY);
        return 0;
      }
    }
    return 0;
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) {
      const resolved = resolveClick(click);
      if (resolved & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    }
    // Space passes in play and confirms on the title and full-time screens, so it starts
    // the game there just as Enter does.
    if (actions & (ACTION_CONFIRM | ACTION_PASS) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_RESTART && screen === SCREEN_OVER) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_PASS) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PASS) pendingPass = true;
      if (actions & ACTION_SHOOT) pendingShoot = true;
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The title's backdrop: the kickoff shape, held, the crowd already bouncing.
      world.step(STEP, null, true);
      return;
    }
    const move = input.moveVector();
    const carrier = world.state.ball.owner;
    const controlled = world.controlledPlayer();
    const passTarget = carrier === controlled ? choosePassTarget(world.state, carrier) : null;
    const doPass = pendingPass;
    const doShoot = pendingShoot;
    pendingPass = false;
    pendingShoot = false;
    const events = world.step(STEP, {
      mx: move.mx,
      my: move.my,
      sprint: move.sprint,
      pass: doPass,
      shoot: doShoot,
      passTarget,
    }, false);
    if (events & EVENT_GOAL) {
      const team = world.state.goalTeam === 0 ? 'Harbor Reds' : 'Cliff Blues';
      announce(`Goal! ${team} score. ${world.state.score.red} to ${world.state.score.blue}.`);
    } else if (events & EVENT_SAVE) {
      announce('Saved by the keeper!');
    } else if (events & EVENT_TACKLE) {
      announce('Won back with a tackle.');
    }
    if (world.state.phase === PHASE_FULLTIME && screen === SCREEN_PLAY) endGame();
    if (events & EVENT_FULLTIME && screen === SCREEN_PLAY) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.controlledPlayer());
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('The Sunset Derby. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
