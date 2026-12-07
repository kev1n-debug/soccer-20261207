// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Everything is drawn on canvas: the sunset stands and crowd, the striped pitch
// with its markings, the two goals, the players in readable kits, the ball with its trail
// and its shadow on the turf, and the scoreboard with the clock.
import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PITCH_CENTRE, PLAYER, STAMINA, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const CROWD_ROWS = 3;
const CROWD_GAP = 22;
const CROWD_COLORS = ['#f2c94c', '#e8e4da', '#7dd069', '#e5534b', '#6fb7ff', '#ff9a56', '#c9a7ff'];

function clockText(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowdRandom = createRandom(99);
  const crowd = [];
  for (let row = 0; row < CROWD_ROWS; row += 1) {
    for (let x = PITCH.x + 8; x < PITCH.x + PITCH.width - 8; x += CROWD_GAP) {
      crowd.push({
        topX: x + crowdRandom() * 8,
        topY: 14 + row * 20 + crowdRandom() * 6,
        bottomX: x + crowdRandom() * 8,
        bottomY: PITCH.y + PITCH.height + 12 + row * 20 + crowdRandom() * 6,
        color: CROWD_COLORS[Math.floor(crowdRandom() * CROWD_COLORS.length)],
        phase: crowdRandom() * Math.PI * 2,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || '400'}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || '400'} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, width, height, radius) {
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + width, y, x + width, y + height, radius);
    context.arcTo(x + width, y + height, x, y + height, radius);
    context.arcTo(x, y + height, x, y, radius);
    context.arcTo(x, y, x + width, y, radius);
    context.closePath();
  }

  function drawStands(state, now) {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.height);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyBottom);
    sky.addColorStop(1, PALETTE.backdrop);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The sun setting over the harbour, low behind the far stand.
    const sun = context.createRadialGradient(1080, 40, 4, 1080, 40, 90);
    sun.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
    sun.addColorStop(0.5, 'rgba(255, 170, 90, 0.55)');
    sun.addColorStop(1, 'rgba(255, 170, 90, 0)');
    context.fillStyle = sun;
    context.fillRect(960, 0, 240, 130);
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, PITCH.y - 6);
    context.fillRect(0, PITCH.y + PITCH.height + 6, FIELD.width, FIELD.height - PITCH.y - PITCH.height - 6);
    context.fillStyle = PALETTE.standEdge;
    context.fillRect(0, PITCH.y - 6, FIELD.width, 6);
    context.fillRect(0, PITCH.y + PITCH.height, FIELD.width, 6);
    // The crowd: dots that bounce when the game excites them.
    const bounce = state.crowd * 7;
    for (const dot of crowd) {
      const lift = Math.abs(Math.sin(now * 5 + dot.phase)) * bounce;
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.topX, dot.topY - lift, 4.5, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(dot.bottomX, dot.bottomY - lift, 4.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    const stripes = 10;
    const stripeWidth = PITCH.width / stripes;
    for (let index = 0; index < stripes; index += 1) {
      context.fillStyle = index % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      context.fillRect(PITCH.x + index * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH_CENTRE.x, PITCH.y);
    context.lineTo(PITCH_CENTRE.x, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, six-yard boxes, spots and corner arcs, both ends.
    for (const side of [0, 1]) {
      const edge = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(edge, edge + dir * 150), PITCH_CENTRE.y - 150, 150, 300);
      context.strokeRect(Math.min(edge, edge + dir * 62), PITCH_CENTRE.y - 82, 62, 164);
      context.beginPath();
      context.arc(edge + dir * 108, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
      context.fill();
      for (const cornerY of [PITCH.y, PITCH.y + PITCH.height]) {
        context.beginPath();
        context.arc(edge, cornerY, 18, side === 0 ? (cornerY === PITCH.y ? 0 : -Math.PI / 2) : (cornerY === PITCH.y ? Math.PI / 2 : Math.PI), side === 0 ? (cornerY === PITCH.y ? Math.PI / 2 : 0) : (cornerY === PITCH.y ? Math.PI : Math.PI * 1.5));
        context.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const edge = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
      const dir = side === 0 ? -1 : 1;
      // The net: a shallow box behind the line, with a light mesh.
      context.fillStyle = 'rgba(20, 30, 40, 0.35)';
      context.fillRect(Math.min(edge, edge + dir * GOAL.depth), PITCH_CENTRE.y - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 1;
      for (let gx = 0; gx <= GOAL.depth; gx += 8) {
        context.beginPath();
        context.moveTo(edge + dir * gx, PITCH_CENTRE.y - GOAL.halfHeight);
        context.lineTo(edge + dir * gx, PITCH_CENTRE.y + GOAL.halfHeight);
        context.stroke();
      }
      for (let gy = -GOAL.halfHeight; gy <= GOAL.halfHeight; gy += 12) {
        context.beginPath();
        context.moveTo(edge, PITCH_CENTRE.y + gy);
        context.lineTo(edge + dir * GOAL.depth, PITCH_CENTRE.y + gy);
        context.stroke();
      }
      // The posts and crossbar, bright white so the goal reads at a glance.
      context.strokeStyle = PALETTE.goalFrame;
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(edge, PITCH_CENTRE.y - GOAL.halfHeight);
      context.lineTo(edge + dir * GOAL.depth, PITCH_CENTRE.y - GOAL.halfHeight);
      context.lineTo(edge + dir * GOAL.depth, PITCH_CENTRE.y + GOAL.halfHeight);
      context.lineTo(edge, PITCH_CENTRE.y + GOAL.halfHeight);
      context.stroke();
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // The trail first, so the ball sits on top of its own streak.
    for (let index = 0; index < ball.trail.length; index += 1) {
      const spot = ball.trail[index];
      const fade = 1 - index / ball.trail.length;
      context.fillStyle = `rgba(251, 251, 244, ${0.28 * fade})`;
      context.beginPath();
      context.arc(spot.x, spot.y, BALL.radius * (0.4 + 0.6 * fade), 0, Math.PI * 2);
      context.fill();
    }
    // The shadow stays on the turf while a shot rises above it.
    context.fillStyle = 'rgba(10, 20, 12, 0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y, BALL.radius + 3, (BALL.radius + 3) * 0.45, 0, 0, Math.PI * 2);
    context.fill();
    const rise = ball.z * 0.9;
    const scale = 1 + ball.z / 170;
    const bx = ball.x;
    const by = ball.y - rise;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(bx, by, BALL.radius * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(20, 20, 28, 0.5)';
    context.lineWidth = 1;
    context.stroke();
    // Patches, so the ball reads even at speed.
    context.fillStyle = PALETTE.ballPatch;
    context.beginPath();
    context.arc(bx - 2 * scale, by - 2 * scale, 2.4 * scale, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(bx + 3 * scale, by + 1 * scale, 2 * scale, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(bx - 1 * scale, by + 3.5 * scale, 1.8 * scale, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayers(state, controlled) {
    for (const player of state.players) {
      const team = TEAMS[player.team];
      context.fillStyle = 'rgba(10, 20, 12, 0.3)';
      context.beginPath();
      context.ellipse(player.x, player.y + PLAYER.radius * 0.8, PLAYER.radius, PLAYER.radius * 0.4, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = team.kit;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = team.kitDark;
      context.lineWidth = 2;
      context.stroke();
      // The shirt number, white on the kit.
      text(String(player.number), player.x, player.y + 5, 13, team.number, 'center', '700');
      if (player === controlled) {
        // The white ring and the arrow mark the player you steer.
        context.strokeStyle = '#ffffff';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 5, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.moveTo(player.x, player.y - PLAYER.radius - 14);
        context.lineTo(player.x - 6, player.y - PLAYER.radius - 24);
        context.lineTo(player.x + 6, player.y - PLAYER.radius - 24);
        context.closePath();
        context.fill();
        // The stamina bar under their feet: sprinting drains it, standing restores it.
        const barWidth = 34;
        const staminaRatio = player.stamina / STAMINA.max;
        context.fillStyle = 'rgba(10, 10, 16, 0.6)';
        context.fillRect(player.x - barWidth / 2, player.y + PLAYER.radius + 6, barWidth, 5);
        context.fillStyle = staminaRatio > 0.35 ? PALETTE.staminaGood : PALETTE.staminaLow;
        context.fillRect(player.x - barWidth / 2, player.y + PLAYER.radius + 6, barWidth * staminaRatio, 5);
      }
    }
  }

  function drawScoreboard(state) {
    const width = 470;
    const height = 58;
    const x = (FIELD.width - width) / 2;
    const y = 8;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text('RED', x + 18, y + 38, 26, TEAMS[0].kit, 'left', '800');
    text(String(state.score.red), x + 92, y + 38, 30, PALETTE.text, 'center', '800');
    text('–', x + 140, y + 38, 26, PALETTE.muted, 'center', '700');
    text(String(state.score.blue), x + 188, y + 38, 30, PALETTE.text, 'center', '800');
    text('BLU', x + 214, y + 38, 26, TEAMS[1].kit, 'left', '800');
    context.strokeStyle = 'rgba(246, 242, 232, 0.3)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(x + 300, y + 12);
    context.lineTo(x + 300, y + height - 12);
    context.stroke();
    text(clockText(state.clock), x + width - 18, y + 38, 26, PALETTE.text, 'right', '700');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    context.fillStyle = 'rgba(16, 12, 24, 0.45)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('GOAL!', FIELD.width / 2, 330, 92, team.kit, 'center', '900');
    text(`${team.name} score — ${state.score.red} : ${state.score.blue}`, FIELD.width / 2, 392, 32, PALETTE.text, 'center', '700');
    text('The crowd is on its feet', FIELD.width / 2, 436, 22, PALETTE.muted, 'center');
  }

  /**
   * The title card anchors just under the scoreboard, above the centre spot, so the
   * kickoff shape and the ball stay visible beneath it: the cover must show the whole game.
   */
  function drawTitlePanel(best) {
    const width = 640;
    const height = 258;
    const x = (FIELD.width - width) / 2;
    const y = PITCH.y + 6;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text('THE SUNSET DERBY', FIELD.width / 2, y + 70, 44, PALETTE.text, 'center', '800');
    text('Harbor Reds vs Cliff Blues — a two-minute derby by the harbour.', FIELD.width / 2, y + 118, 20, PALETTE.muted, 'center');
    text('Pass to shape the move. Press to win it back. Shoot before your legs go.', FIELD.width / 2, y + 150, 20, PALETTE.muted, 'center');
    text(`Best: Reds scored ${best} in a match.`, FIELD.width / 2, y + 182, 20, PALETTE.muted, 'center');
    text('Press Space or click to kick off', FIELD.width / 2, y + height - 28, 22, PALETTE.gold, 'center', '700');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 48, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the stands, the pitch, the players, the ball, the scoreboard, then any banner. */
  function draw(state, screen, best, controlled) {
    const now = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state, now);
    drawPitch();
    drawGoals();
    drawPlayers(state, controlled);
    drawBall(state);
    drawScoreboard(state);
    if (state.phase === PHASE_GOAL) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      drawTitlePanel(best);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The derby waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const red = state.score.red;
      const blue = state.score.blue;
      const result = red > blue ? 'Reds win the derby!' : red < blue ? 'Blues take the derby.' : 'A derby draw.';
      drawPanel(
        'FULL TIME',
        [result, `Harbor Reds ${red} – ${blue} Cliff Blues`, 'Two minutes, end to end, under a setting sun.'],
        'Press R to play again',
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
