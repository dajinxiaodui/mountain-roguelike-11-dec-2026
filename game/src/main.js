// Boot and the one loop: keyboard turns in, the ASCII grid out on a canvas.
// Four screens: title, play, paused, and the run's end (win or death).
//
// ?seed=N fixes the pass. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it, and sets window.__shotReady.
import { createGame, step } from './game.js';
import { buildGrid, COLS, ROWS } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const context = canvas.getContext('2d');

let game = createGame(seed);

const MOVES = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  w: { dx: 0, dy: -1 },
  s: { dx: 0, dy: 1 },
  a: { dx: -1, dy: 0 },
  d: { dx: 1, dy: 0 },
  W: { dx: 0, dy: -1 },
  S: { dx: 0, dy: 1 },
  A: { dx: -1, dy: 0 },
  D: { dx: 1, dy: 0 },
};

function describe(game) {
  const p = game.player;
  if (game.screen === 'title') return `When the Mountain Calls. ${game.world.quest.title}. Seed ${game.seed}. Press Enter to climb.`;
  if (game.screen === 'over' || game.screen === 'win') return game.outcome;
  return `Turn ${p.turns}. HP ${p.hp} of ${p.maxHp}. ${game.world.quest.title}. ${game.log[game.log.length - 1] ?? ''}`;
}

function draw() {
  const ratio = window.devicePixelRatio || 1;
  const width = Math.round(window.innerWidth * ratio);
  const height = Math.round(window.innerHeight * ratio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const cellW = width / COLS;
  const cellH = height / ROWS;
  const fontSize = Math.floor(Math.min(cellW, cellH) * 0.92);
  context.font = `${fontSize}px "Courier New", ui-monospace, Menlo, monospace`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const grid = buildGrid(game);
  context.fillStyle = '#0d0f14';
  context.fillRect(0, 0, width, height);
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const cell = grid.cells[y * COLS + x];
      context.fillStyle = cell.bg;
      context.fillRect(x * cellW, y * cellH, cellW + 0.5, cellH + 0.5);
      if (cell.ch !== ' ') {
        context.fillStyle = cell.fg;
        context.fillText(cell.ch, (x + 0.5) * cellW, (y + 0.5) * cellH);
      }
    }
  }
  status.textContent = describe(game);
}

function restart() {
  game = createGame(seed);
  game.screen = 'play';
  draw();
}

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key;
  if (shot) return; // staged scenes do not take input
  if (game.screen === 'title' && (key === 'Enter' || key === ' ')) {
    event.preventDefault();
    game.screen = 'play';
    draw();
    return;
  }
  if ((game.screen === 'over' || game.screen === 'win') && (key === 'r' || key === 'R' || key === 'Enter' || key === ' ')) {
    event.preventDefault();
    restart();
    return;
  }
  if (key === 'p' || key === 'P') {
    if (game.screen === 'play') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'play';
    draw();
    return;
  }
  if (game.screen !== 'play') return;
  if (key === 'h' || key === 'H') {
    step(game, { type: 'herb' });
    draw();
    return;
  }
  if (key === '.') {
    step(game, { type: 'wait' });
    draw();
    return;
  }
  const move = MOVES[key];
  if (move) {
    event.preventDefault();
    step(game, move);
    draw();
  }
});

if (shot) {
  stageShot(shot, game);
  draw();
  draw();
  window.__shotReady = true;
} else {
  draw();
}
