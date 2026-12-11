// Drawing only: the game's state in, an ASCII grid out. The browser paints the grid
// on a canvas; the screenshot script paints the same grid into a PNG. One function,
// buildGrid, is the whole picture — so a screenshot can never show anything the
// game itself does not draw.
import { MAP_W, MAP_H, REGION_NAMES, regionAt } from './world.js';
import { tileAt, playerRegion } from './game.js';

export const COLS = 104;
export const ROWS = 36;
export const PANEL_X = 78;
export const PANEL_W = 26;

const TILE_STYLE = {
  '#': { fg: '#6b5b45', bg: '#1a1512' },
  '.': { fg: '#8a8578', bg: '#141210' },
  ',': { fg: '#5f7a4a', bg: '#141210' },
  '*': { fg: '#cfe8f2', bg: '#141210' },
  T: { fg: '#4a7a3f', bg: '#101a10' },
  o: { fg: '#9a8a70', bg: '#141210' },
  '~': { fg: '#5a9ab5', bg: '#0e1a24' },
  '^': { fg: '#b0a890', bg: '#141210' },
  ' ': { fg: '#223355', bg: '#0a1226' },
  '<': { fg: '#ffd75e', bg: '#141210' },
  '+': { fg: '#f2c94c', bg: '#141210' },
};

const INK = '#e8e2d2';
const DIM = '#8b93a3';
const GOLD = '#f2c94c';
const GREEN = '#7ddc8a';
const RED = '#e5534b';
const BLUE = '#7fb3d9';

function wrap(text, width) {
  const words = text.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    if (cur === '') cur = word;
    else if (cur.length + 1 + word.length <= width) cur += ` ${word}`;
    else {
      lines.push(cur);
      cur = word;
    }
  }
  if (cur !== '') lines.push(cur);
  return lines;
}

function blankGrid() {
  const cells = [];
  for (let i = 0; i < COLS * ROWS; i += 1) cells.push({ ch: ' ', fg: INK, bg: '#0d0f14' });
  return cells;
}

function put(grid, x, y, text, fg, bg) {
  if (y < 0 || y >= ROWS) return;
  for (let i = 0; i < text.length; i += 1) {
    const cx = x + i;
    if (cx < 0 || cx >= COLS) continue;
    const cell = grid[y * COLS + cx];
    cell.ch = text[i];
    cell.fg = fg;
    if (bg !== undefined) cell.bg = bg;
  }
}

function drawBox(grid, x0, y0, x1, y1, fg, bg) {
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const cell = grid[y * COLS + x];
      cell.bg = bg;
      if (y === y0 || y === y1) cell.ch = '-';
      else if (x === x0 || x === x1) cell.ch = '|';
      else cell.ch = ' ';
      cell.fg = fg;
    }
  }
  grid[y0 * COLS + x0].ch = '+';
  grid[y0 * COLS + x1].ch = '+';
  grid[y1 * COLS + x0].ch = '+';
  grid[y1 * COLS + x1].ch = '+';
}

function drawMap(game, grid) {
  const world = game.world;
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const ch = world.tiles[y][x];
      const style = TILE_STYLE[ch] ?? TILE_STYLE['.'];
      const cell = grid[y * COLS + x];
      cell.ch = ch;
      cell.fg = style.fg;
      cell.bg = style.bg;
    }
  }
  for (const item of world.items) {
    const cell = grid[item.y * COLS + item.x];
    cell.ch = item.char;
    cell.fg = item.color;
  }
  for (const enemy of world.enemies) {
    const cell = grid[enemy.y * COLS + enemy.x];
    cell.ch = enemy.char;
    cell.fg = enemy.color;
  }
  const p = game.player;
  const cell = grid[p.y * COLS + p.x];
  cell.ch = '@';
  cell.fg = '#ffd75e';
  cell.bg = '#3a2f10';
}

function hpBar(game) {
  const p = game.player;
  const total = 12;
  const filled = Math.round((Math.max(0, p.hp) / p.maxHp) * total);
  return `[${'#'.repeat(Math.max(0, filled))}${'-'.repeat(Math.max(0, total - filled))}]`;
}

function gearNames(game) {
  const names = [];
  const p = game.player;
  names.push(p.weapon === 'sword' ? 'Iron Sword' : 'Knife');
  if (p.gear.has('torch')) names.push('Torch');
  if (p.gear.has('rope')) names.push('Rope');
  if (p.gear.has('cloak')) names.push('Cloak');
  if (p.gear.has('bell')) names.push('Bell');
  if (p.gear.has('relic')) names.push('Relic');
  return names.join(', ');
}

function drawPanel(game, grid) {
  const p = game.player;
  const region = playerRegion(game);
  const regionLabel = region >= 0 ? `${region + 1}/9 ${REGION_NAMES[region]}` : 'the high pass';
  const near = game.world.enemies.find((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1) ?? null;

  const lines = [];
  lines.push({ text: 'WHEN THE MOUNTAIN CALLS', fg: GOLD });
  lines.push({ text: '', fg: INK });
  lines.push({ text: `Seed ${game.seed}`, fg: INK });
  lines.push({ text: `Region ${regionLabel}`, fg: INK });
  lines.push({ text: `HP ${Math.max(0, p.hp)}/${p.maxHp} ${hpBar(game)}`, fg: p.hp <= 8 ? RED : INK });
  lines.push({ text: `Turn ${p.turns}  Foes ${p.kills}`, fg: INK });
  lines.push({ text: `Pass: ${game.world.changed ? 'CHANGED!' : 'unchanged'}`, fg: game.world.changed ? RED : DIM });
  lines.push({ text: '', fg: INK });
  lines.push({ text: `QUEST: ${game.world.quest.title}`, fg: GOLD });
  for (const line of wrap(game.questDone ? 'Done! Return to the trailhead (<) in region 1.' : 'The Summit (region 9) holds it.', PANEL_W)) {
    lines.push({ text: line, fg: DIM });
  }
  lines.push({ text: 'CLUE (true):', fg: GREEN });
  const clueText = game.clueFound ? game.world.quest.clue : 'Seek the carved stone in Pinewood Steps (region 2).';
  for (const line of wrap(clueText, PANEL_W)) lines.push({ text: line, fg: INK });
  lines.push({ text: `GEAR: ${gearNames(game)}`, fg: INK });
  lines.push({ text: `Herbs x${p.herbs}  [H] to brew`, fg: INK });
  if (near) {
    lines.push({ text: `NEAR: ${near.name} HP ${near.hp}/${near.maxHp}`, fg: RED });
    lines.push({ text: 'Fight (bump), flee, or [H]', fg: RED });
  } else {
    lines.push({ text: 'NEAR: nothing close', fg: DIM });
  }

  for (let y = 0; y < ROWS; y += 1) {
    const cell = grid[y * COLS + 76];
    cell.ch = '|';
    cell.fg = '#3a3f4a';
    cell.bg = '#0d0f14';
  }
  let y = 0;
  for (const line of lines) {
    if (y >= 22) break;
    for (const part of wrap(line.text, PANEL_W)) {
      if (y >= 22) break;
      put(grid, PANEL_X, y, part, line.fg);
      y += 1;
    }
  }
  // Log fills the middle of the panel.
  put(grid, PANEL_X, 22, 'LOG:', DIM);
  const logLines = [];
  for (const entry of game.log.slice(-6)) {
    for (const part of wrap(entry, PANEL_W)) logLines.push(part);
  }
  const shown = logLines.slice(-8);
  shown.forEach((text, i) => put(grid, PANEL_X, 23 + i, text, i === shown.length - 1 ? INK : DIM));
  // Controls and credits, pinned to the bottom.
  put(grid, PANEL_X, 32, 'WASD/arrows move . wait', DIM);
  put(grid, PANEL_X, 33, 'H herb  P pause  R restart', DIM);
  put(grid, PANEL_X, 34, 'Art: original ASCII art', DIM);
  put(grid, PANEL_X, 35, '(c) 2026 dajinxiaodui', DIM);
}

const MOUNTAIN = [
  '          /\\          ',
  '         /  \\         ',
  '        / /\\ \\        ',
  '       / /  \\ \\       ',
  '      /_/    \\_\\      ',
];

function drawTitle(game, grid) {
  // The box sits over the map only (cols 6..70), so the side panel stays readable.
  const cx = 38;
  drawBox(grid, 6, 4, 70, 31, GOLD, '#101623');
  let y = 6;
  for (const line of MOUNTAIN) {
    put(grid, cx - Math.floor(line.length / 2), y, line, '#cfe8f2');
    y += 1;
  }
  y += 1;
  put(grid, cx - 11, y, 'WHEN THE MOUNTAIN CALLS', GOLD);
  y += 2;
  put(grid, cx - 13, y, 'an original ASCII roguelike', INK);
  y += 2;
  for (const line of wrap(`QUEST: ${game.world.quest.title}`, 56)) {
    put(grid, cx - Math.floor(line.length / 2), y, line, GOLD);
    y += 1;
  }
  y += 1;
  put(grid, cx - 19, y, `Seed ${game.seed} - nine regions, one quest`, DIM);
  y += 2;
  put(grid, cx - 19, y, 'Move: WASD / arrows - one turn each', INK);
  y += 1;
  put(grid, cx - 20, y, 'Bump a foe to fight - H brews a herb', INK);
  y += 1;
  put(grid, cx - 20, y, 'Gear gates danger: torch, rope, cloak', INK);
  y += 2;
  put(grid, cx - 11, y, 'Press ENTER to climb', GOLD);
  y += 2;
  put(grid, cx - 21, y, 'Art: original ASCII - (c) 2026 dajinxiaodui', DIM);
}

function drawEnd(game, grid, won) {
  const cx = 38;
  drawBox(grid, 4, 7, 72, 28, won ? GOLD : RED, '#101623');
  const title = won ? 'YOU CAME DOWN THE MOUNTAIN' : 'THE MOUNTAIN CLAIMS YOU';
  put(grid, cx - Math.floor(title.length / 2), 9, title, won ? GOLD : RED);
  let y = 12;
  for (const line of wrap(game.outcome, 60)) {
    put(grid, cx - Math.floor(line.length / 2), y, line, INK);
    y += 1;
  }
  y += 1;
  const stats = `Turns ${game.player.turns} - Foes slain ${game.player.kills} - Regions seen ${game.visited.size}/9 - Gear: ${gearNames(game)}`;
  for (const line of wrap(stats, 60)) {
    put(grid, cx - Math.floor(line.length / 2), y, line, DIM);
    y += 1;
  }
  y += 1;
  put(grid, cx - 19, y, game.world.changed ? 'The pass changed behind you.' : 'The pass waits, unchanged.', DIM);
  y += 2;
  put(grid, cx - 13, y, 'Press R to climb again', GOLD);
  y += 2;
  put(grid, cx - 21, y, 'Art: original ASCII - (c) 2026 dajinxiaodui', DIM);
}

function drawPaused(game, grid) {
  drawBox(grid, 34, 14, 69, 21, INK, '#101623');
  put(grid, 52 - 3, 16, 'PAUSED', INK);
  put(grid, 52 - 10, 18, 'The mountain waits.', DIM);
  put(grid, 52 - 10, 19, 'Press P to resume', GOLD);
}

/** Build the whole screen as a grid of { ch, fg, bg } cells. */
export function buildGrid(game) {
  const grid = blankGrid();
  drawMap(game, grid);
  drawPanel(game, grid);
  if (game.screen === 'title') drawTitle(game, grid);
  else if (game.screen === 'over') drawEnd(game, grid, false);
  else if (game.screen === 'win') drawEnd(game, grid, true);
  else if (game.screen === 'paused') drawPaused(game, grid);
  return { cols: COLS, rows: ROWS, cells: grid };
}

/** The same grid as plain text, for eyeballing a scene in the terminal. */
export function gridToText(grid) {
  const lines = [];
  for (let y = 0; y < grid.rows; y += 1) {
    let line = '';
    for (let x = 0; x < grid.cols; x += 1) line += grid.cells[y * grid.cols + x].ch;
    lines.push(line);
  }
  return lines.join('\n');
}
