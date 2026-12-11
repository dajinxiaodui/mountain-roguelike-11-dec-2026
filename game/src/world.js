// World generation: a seeded mountain pass of NINE connected regions, one quest per
// seed, one true clue, and gear that gates the danger ahead. Pure data — no input,
// no drawing — so the screenshot script and the browser build the same world.
import { createRandom } from './rng.js';

export const MAP_W = 76;
export const MAP_H = 36;

export const REGION_NAMES = [
  'Footfall Vale',
  'Pinewood Steps',
  'Windcut Ridge',
  'Goat Trail',
  'Old Shrine',
  'Frost Hollow',
  'Stone Teeth',
  'Cloud Shelf',
  'The Summit',
];

// Region rectangles on a 3x3 grid: x = 1 + col*25, y = 1 + row*12, each 23 wide, 10 tall.
export function regionRect(index) {
  const col = index % 3;
  const row = Math.floor(index / 3);
  return { x: 1 + col * 25, y: 1 + row * 12, w: 23, h: 10 };
}

export function regionAt(x, y) {
  for (let i = 0; i < 9; i += 1) {
    const r = regionRect(i);
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i;
  }
  return -1;
}

export function regionCenter(index) {
  const r = regionRect(index);
  return { x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) };
}

const ENEMY_TYPES = {
  goat: { char: 'g', name: 'mountain goat', hp: 6, dmg: [1, 2], color: '#c9a86a', range: 6 },
  wolf: { char: 'w', name: 'grey wolf', hp: 8, dmg: [2, 3], color: '#9aa3ad', range: 8 },
  bandit: { char: 'b', name: 'ridge bandit', hp: 10, dmg: [2, 4], color: '#d97b6c', range: 7, dodge: 0.25 },
  wraith: { char: 'W', name: 'ice wraith', hp: 12, dmg: [3, 4], color: '#7fd4e6', range: 7 },
  beast: { char: 'B', name: 'Mountain Beast', hp: 26, dmg: [3, 5], color: '#e5534b', range: 9 },
};

const QUEST_DEFS = [
  {
    type: 'relic',
    title: 'Recover the Sunstone Relic',
    short: 'Recover the relic',
    need: 'torch',
    needName: 'TORCH',
    clue: 'The Sunstone Relic waits in the Summit shrine (region 9). Its doorway is pitch dark - bring a TORCH.',
  },
  {
    type: 'curse',
    title: 'Break the mountain curse',
    short: 'Break the curse',
    need: 'bell',
    needName: 'SILVER BELL',
    clue: 'A cursed stone stands on the Summit (region 9). Only the SILVER BELL, kept in the Old Shrine, can break it.',
  },
  {
    type: 'beast',
    title: 'Drive out the Mountain Beast',
    short: 'Drive out the beast',
    need: 'sword',
    needName: 'IRON SWORD',
    clue: 'The Mountain Beast lairs on the Summit (region 9). Bring the IRON SWORD from Stone Teeth - a knife will not do.',
  },
];

const GEAR_DEFS = {
  torch: { char: '*', name: 'Torch', color: '#f2c94c', region: 2, text: 'You take the TORCH. Its light will open dark places.' },
  rope: { char: '=', name: 'Rope', color: '#d8b36a', region: 4, text: 'You coil the ROPE. Chasms can be crossed now.' },
  cloak: { char: '[', name: 'Warm Cloak', color: '#7fb3d9', region: 5, text: 'You wrap the WARM CLOAK around you. The cold loses its bite.' },
  sword: { char: '/', name: 'Iron Sword', color: '#cfd6dd', region: 6, text: 'You draw the IRON SWORD. It feels made for this mountain.' },
  bell: { char: 'o', name: 'Silver Bell', color: '#e8e8f0', region: 4, text: 'You lift the SILVER BELL. It rings once, clear as spring water.' },
};

/** Build a fresh world for `seed`. Returns plain data the game logic plays on. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) tiles.push(new Array(MAP_W).fill('#'));

  // Carve the nine regions out of the rock.
  for (let i = 0; i < 9; i += 1) {
    const r = regionRect(i);
    for (let y = r.y; y < r.y + r.h; y += 1) {
      for (let x = r.x; x < r.x + r.w; x += 1) tiles[y][x] = '.';
    }
  }

  // Corridors join neighbours: left-right across each row, top-bottom down each column.
  function carveH(x0, x1, y) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) {
      if (tiles[y][x] === '#') tiles[y][x] = '.';
    }
  }
  function carveV(y0, y1, x) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
      if (tiles[y][x] === '#') tiles[y][x] = '.';
    }
  }
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      const a = regionCenter(row * 3 + col);
      const b = regionCenter(row * 3 + col + 1);
      carveH(a.x, b.x, a.y);
    }
  }
  for (let col = 0; col < 3; col += 1) {
    for (let row = 0; row < 2; row += 1) {
      const a = regionCenter(row * 3 + col);
      const b = regionCenter((row + 1) * 3 + col);
      carveV(a.y, b.y, a.x);
    }
  }

  const floorIn = (region) => {
    const spots = [];
    const r = regionRect(region);
    for (let y = r.y + 1; y < r.y + r.h - 1; y += 1) {
      for (let x = r.x + 1; x < r.x + r.w - 1; x += 1) {
        if (tiles[y][x] === '.') spots.push({ x, y });
      }
    }
    return rng.shuffle(spots);
  };

  // Terrain flavour per region: pines, scree, snow, ponds, spikes.
  const scatter = (region, char, count) => {
    for (const spot of floorIn(region).slice(0, count)) tiles[spot.y][spot.x] = char;
  };
  scatter(0, ',', 14);
  scatter(1, 'T', 9);
  scatter(1, ',', 8);
  scatter(2, 'o', 7);
  scatter(2, '^', 3);
  scatter(3, 'T', 6);
  scatter(3, ',', 10);
  scatter(4, '^', 4);
  scatter(4, 'o', 4);
  scatter(5, '*', 16);
  scatter(5, '~', 3);
  scatter(6, 'o', 8);
  scatter(6, '^', 4);
  scatter(7, '*', 20);
  scatter(7, '~', 4);
  scatter(8, '*', 12);
  scatter(8, 'o', 6);

  // The Summit shrine: a small walled chamber in region 9 with one dark doorway.
  const shrine = { x: regionCenter(8).x - 2, y: regionCenter(8).y - 2, w: 5, h: 5 };
  for (let y = shrine.y; y < shrine.y + shrine.h; y += 1) {
    for (let x = shrine.x; x < shrine.x + shrine.w; x += 1) {
      const edge = y === shrine.y || y === shrine.y + shrine.h - 1 || x === shrine.x || x === shrine.x + shrine.w - 1;
      tiles[y][x] = edge ? '#' : '.';
    }
  }
  const door = { x: shrine.x + 2, y: shrine.y + shrine.h - 1 };
  tiles[door.y][door.x] = '+'; // the dark doorway: needs a torch to enter

  // A chasm cuts the pass between Stone Teeth (7) and Cloud Shelf (8): two void
  // tiles in that corridor, crossable only with a rope.
  const c7 = regionCenter(6);
  const chasm = [];
  for (let x = c7.x + 3; x <= c7.x + 4; x += 1) {
    tiles[c7.y][x] = ' ';
    chasm.push({ x, y: c7.y });
  }

  // The trailhead: where the climb starts, and where a finished quest must return.
  const start = regionCenter(0);
  const trailhead = { x: start.x - 6, y: start.y + 3 };
  tiles[trailhead.y][trailhead.x] = '<';

  // The seed's one quest.
  const questDef = rng.pick(QUEST_DEFS);
  const questTarget = { x: shrine.x + 2, y: shrine.y + 2 };
  const quest = {
    type: questDef.type,
    title: questDef.title,
    short: questDef.short,
    need: questDef.need,
    needName: questDef.needName,
    clue: questDef.clue,
    target: questTarget,
  };

  // Gear: one piece per gated danger, placed in the region the clue names.
  const items = [];
  const placeGear = (kind) => {
    const def = GEAR_DEFS[kind];
    const spot = floorIn(def.region).find((s) => tiles[s.y][s.x] === '.' && !(s.x === trailhead.x && s.y === trailhead.y));
    items.push({ kind, char: def.char, name: def.name, color: def.color, x: spot.x, y: spot.y, text: def.text });
  };
  placeGear('torch');
  placeGear('rope');
  placeGear('cloak');
  placeGear('sword');
  if (quest.type === 'curse') placeGear('bell');

  // The true clue: a carved stone in Pinewood Steps (region 2).
  const clueSpot = floorIn(1)[0];
  items.push({ kind: 'clue', char: '?', name: 'carved stone', color: '#9fe08a', x: clueSpot.x, y: clueSpot.y, text: `CLUE: ${quest.clue}` });

  // Healing herbs on the pass itself, at the middle of six corridors, so a
  // climber following the roads between regions will find them.
  const herbCorridors = [
    { x: 24, y: 6 }, { x: 62, y: 6 },
    { x: 12, y: 18 }, { x: 62, y: 18 },
    { x: 24, y: 30 }, { x: 37, y: 24 },
  ];
  for (const spot of herbCorridors) {
    if (tiles[spot.y][spot.x] === '.') {
      items.push({ kind: 'herb', char: '!', name: 'mountain herb', color: '#7ddc8a', x: spot.x, y: spot.y, text: 'You gather a MOUNTAIN HERB. Press H to brew it (+8 HP).' });
    }
  }

  // The quest's own marker on the Summit.
  if (quest.type === 'relic') {
    items.push({ kind: 'relic', char: '$', name: 'Sunstone Relic', color: '#ffd75e', x: questTarget.x, y: questTarget.y, text: 'The SUNSTONE RELIC is in your hands. Now get back down to the trailhead!' });
  } else if (quest.type === 'curse') {
    items.push({ kind: 'curseStone', char: 'O', name: 'cursed stone', color: '#b678e0', x: questTarget.x, y: questTarget.y, text: 'The CURSED STONE hums with cold. Ring the Silver Bell here.' });
  }

  // Foes: more and meaner the higher you climb.
  const enemies = [];
  const foePlan = [
    [0, 'goat', 1],
    [1, 'goat', 1], [1, 'wolf', 1],
    [2, 'wolf', 1], [2, 'goat', 1],
    [3, 'wolf', 1], [3, 'bandit', 1],
    [4, 'bandit', 1], [4, 'wolf', 1],
    [5, 'wraith', 1], [5, 'wolf', 1],
    [6, 'bandit', 1], [6, 'wraith', 1], [6, 'wolf', 1],
    [7, 'wraith', 1], [7, 'wolf', 1],
    [8, 'wraith', 1], [8, 'bandit', 1],
  ];
  let foeId = 1;
  for (const [region, kind, count] of foePlan) {
    const spots = floorIn(region).filter((s) => tiles[s.y][s.x] === '.');
    for (let i = 0; i < count && i < spots.length; i += 1) {
      const t = ENEMY_TYPES[kind];
      const s = spots[i];
      enemies.push({ id: foeId, kind, char: t.char, name: t.name, color: t.color, x: s.x, y: s.y, hp: t.hp, maxHp: t.hp, dmg: t.dmg, range: t.range, dodge: t.dodge ?? 0 });
      foeId += 1;
    }
  }
  if (quest.type === 'beast') {
    const t = ENEMY_TYPES.beast;
    enemies.push({ id: foeId, kind: 'beast', char: t.char, name: t.name, color: t.color, x: questTarget.x, y: questTarget.y, hp: t.hp, maxHp: t.hp, dmg: t.dmg, range: t.range, dodge: 0 });
  }

  return {
    seed,
    tiles,
    quest,
    items,
    enemies,
    trailhead,
    shrineDoor: door,
    chasm,
    start,
    changed: false,
    foeId,
  };
}

export { ENEMY_TYPES, GEAR_DEFS };
