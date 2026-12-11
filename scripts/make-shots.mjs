// Renders the game's own grid (buildGrid from game/src/render.js) into true PNG
// files with only node:zlib + node:fs: each ASCII cell is a filled rectangle and
// its character is drawn from the hand-made 5x7 bitmap font in font.js.
// Run: node scripts/make-shots.mjs [seed]  (default seed 1)
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createGame } from '../game/src/game.js';
import { buildGrid, gridToText } from '../game/src/render.js';
import { stageShot } from '../game/src/shots.js';
import { glyphFor } from './font.js';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const seed = Number.parseInt(process.argv[2] ?? '1', 10) || 1;

const CELL_W = 12;
const CELL_H = 20;
const SCALE = 2;

function hexToRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

// CRC-32 (IEEE) for PNG chunks.
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])), 8 + data.length);
  return out;
}

function encodePng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    raw[y * (1 + width * 3)] = 0; // filter: none
    rgb.copy(raw, y * (1 + width * 3) + 1, y * width * 3, (y + 1) * width * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderGridToPng(grid) {
  const width = grid.cols * CELL_W;
  const height = grid.rows * CELL_H;
  const rgb = Buffer.alloc(width * height * 3);
  const setPx = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 3;
    rgb[i] = r;
    rgb[i + 1] = g;
    rgb[i + 2] = b;
  };
  for (let gy = 0; gy < grid.rows; gy += 1) {
    for (let gx = 0; gx < grid.cols; gx += 1) {
      const cell = grid.cells[gy * grid.cols + gx];
      const bg = hexToRgb(cell.bg);
      const fg = hexToRgb(cell.fg);
      for (let py = 0; py < CELL_H; py += 1) {
        for (let px = 0; px < CELL_W; px += 1) setPx(gx * CELL_W + px, gy * CELL_H + py, bg);
      }
      if (cell.ch !== ' ') {
        const glyph = glyphFor(cell.ch);
        for (let r = 0; r < 7; r += 1) {
          for (let c = 0; c < 5; c += 1) {
            if (!glyph[r][c]) continue;
            for (let sy = 0; sy < SCALE; sy += 1) {
              for (let sx = 0; sx < SCALE; sx += 1) {
                setPx(gx * CELL_W + 1 + c * SCALE + sx, gy * CELL_H + 3 + r * SCALE + sy, fg);
              }
            }
          }
        }
      }
    }
  }
  return encodePng(width, height, rgb);
}

const shots = [
  { name: '1-start.png', shot: 'start' },
  { name: '2-play.png', shot: 'play' },
  { name: '3-end.png', shot: 'end' },
];

mkdirSync(join(repo, 'screenshots'), { recursive: true });
for (const { name, shot } of shots) {
  const game = createGame(seed);
  stageShot(shot, game);
  const grid = buildGrid(game);
  const png = renderGridToPng(grid);
  writeFileSync(join(repo, 'screenshots', name), png);
  console.log(`${name}: ${png.length} bytes, ${grid.cols * CELL_W}x${grid.rows * CELL_H}, screen=${game.screen}, quest=${game.world.quest.type}, turns=${game.player.turns}, hp=${game.player.hp}/${game.player.maxHp}, kills=${game.player.kills}, changed=${game.world.changed}, clue=${game.clueFound}`);
  console.log(`  log tail: ${game.log.slice(-3).join(' | ')}`);
  console.log(`  outcome: ${game.outcome || '(none yet)'}`);
}

// Dump the play and end scenes as text so a human can eyeball the ASCII map.
for (const { name, shot } of shots.slice(1)) {
  const game = createGame(seed);
  stageShot(shot, game);
  console.log(`\n===== ${name} (${shot}) — text dump =====`);
  console.log(gridToText(buildGrid(game)));
}
