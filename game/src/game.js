// Turn logic: movement, bump combat, gear, the one quest, the changing pass, and
// the run's end. No input or drawing here — main.js and shots.js drive it.
import { MAP_W, MAP_H, createWorld, regionAt, REGION_NAMES, ENEMY_TYPES, GEAR_DEFS } from './world.js';
import { createRandom } from './rng.js';

export const WEAPONS = {
  knife: { name: 'Hunting Knife', die: 4, bonus: 1 },
  sword: { name: 'Iron Sword', die: 6, bonus: 3 },
};

const BLOCKING = new Set(['#', 'T', 'o', '~', '^']);
const LOG_KEEP = 48;

export function createGame(seed) {
  const world = createWorld(seed);
  const game = {
    world,
    seed,
    screen: 'title',
    player: {
      x: world.start.x,
      y: world.start.y,
      hp: 24,
      maxHp: 24,
      weapon: 'knife',
      gear: new Set(),
      herbs: 0,
      kills: 0,
      turns: 0,
    },
    clueFound: false,
    questDone: false,
    visited: new Set([0]),
    log: [
      'The mountain calls. Nine regions stand between you and the summit.',
      'Find the carved stone in Pinewood Steps - it holds a true clue.',
    ],
    outcome: '',
    cause: '',
    rng: createRandom(seed ^ 0x9e3779b9),
  };
  return game;
}

function log(game, text) {
  // Never repeat the same line twice in a row (a blizzard, a foe losing a
  // trail): the log stays readable instead of filling with one message.
  if (game.log.length > 0 && game.log[game.log.length - 1] === text) return;
  game.log.push(text);
  if (game.log.length > LOG_KEEP) game.log.splice(0, game.log.length - LOG_KEEP);
}

export function tileAt(game, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return '#';
  return game.world.tiles[y][x];
}

function isChasm(game, x, y) {
  return game.world.chasm.some((c) => c.x === x && c.y === y);
}

function enemyAt(game, x, y) {
  return game.world.enemies.find((e) => e.x === x && e.y === y) ?? null;
}

function itemAt(game, x, y) {
  return game.world.items.find((i) => i.x === x && i.y === y) ?? null;
}

export function playerRegion(game) {
  return regionAt(game.player.x, game.player.y);
}

/** Can the player step onto (x, y)? Enemies are handled by combat, not movement. */
export function walkable(game, x, y) {
  const t = tileAt(game, x, y);
  if (BLOCKING.has(t)) return false;
  if (t === ' ' && !game.player.gear.has('rope')) return false;
  if (t === '+' && !game.player.gear.has('torch')) return false;
  return true;
}

function blockedReason(game, x, y) {
  const t = tileAt(game, x, y);
  if (t === ' ') return 'A chasm yawns across the pass - you need a ROPE to cross it.';
  if (t === '+') return 'Darkness swallows the shrine doorway - a TORCH would light the way.';
  if (t === '~') return 'The water is too deep and cold to wade.';
  if (t === 'T') return 'The pines stand too thick to push through.';
  if (t === 'o' || t === '^') return 'Broken rock blocks the way.';
  return 'Solid mountain rock. No way through.';
}

function roll(rng, die) {
  return 1 + Math.floor(rng.next() * die);
}

function playerAttack(game, enemy) {
  const w = WEAPONS[game.player.weapon];
  if (enemy.dodge > 0 && game.rng.next() < enemy.dodge) {
    log(game, `You swing at the ${enemy.name} - it slips aside!`);
    return;
  }
  const dmg = roll(game.rng, w.die) + w.bonus;
  enemy.hp -= dmg;
  log(game, `You hit the ${enemy.name}: ${dmg}.`);
  if (enemy.hp <= 0) {
    game.world.enemies = game.world.enemies.filter((e) => e !== enemy);
    game.player.kills += 1;
    log(game, `The ${enemy.name} falls. (${game.player.kills} foe${game.player.kills === 1 ? '' : 's'} slain)`);
    if (enemy.kind === 'beast') completeQuest(game, 'You drive the Mountain Beast from the pass!');
  }
}

function enemyAttack(game, enemy) {
  const dmg = roll(game.rng, enemy.dmg[1] - enemy.dmg[0] + 1) + enemy.dmg[0] - 1;
  game.player.hp -= dmg;
  game.cause = `${/^[aeiou]/.test(enemy.name) ? 'an' : 'a'} ${enemy.name}`;
  log(game, `The ${enemy.name} hits you: ${dmg}.`);
}

function pickup(game) {
  const p = game.player;
  const item = itemAt(game, p.x, p.y);
  if (!item) return;
  if (item.kind === 'herb') {
    p.herbs += 1;
    game.world.items = game.world.items.filter((i) => i !== item);
    log(game, item.text);
    return;
  }
  if (item.kind === 'clue') {
    game.clueFound = true;
    game.world.items = game.world.items.filter((i) => i !== item);
    log(game, item.text);
    log(game, 'The clue is true - the mountain does not lie.');
    return;
  }
  if (item.kind === 'relic') {
    p.gear.add('relic');
    game.world.items = game.world.items.filter((i) => i !== item);
    log(game, item.text);
    completeQuest(game, 'The Sunstone Relic is yours!');
    return;
  }
  if (item.kind === 'curseStone') {
    if (p.gear.has('bell')) {
      game.world.items = game.world.items.filter((i) => i !== item);
      log(game, 'You ring the Silver Bell. The cursed stone cracks - light pours out!');
      completeQuest(game, 'The curse is broken!');
    } else {
      log(game, 'The cursed stone hums with cold. Something must break it - the clue spoke of a bell.');
    }
    return;
  }
  // Gear: torch, rope, cloak, sword, bell.
  const def = GEAR_DEFS[item.kind];
  p.gear.add(item.kind);
  if (item.kind === 'sword') p.weapon = 'sword';
  game.world.items = game.world.items.filter((i) => i !== item);
  log(game, item.text);
}

function completeQuest(game, text) {
  if (game.questDone) return;
  game.questDone = true;
  log(game, text);
  log(game, 'QUEST DONE - now get back down to the trailhead in Footfall Vale!');
  changePass(game);
}

/** The return journey is not the way up: rockfalls, new foes, a fresh-cut shortcut. */
function changePass(game) {
  const world = game.world;
  world.changed = true;
  const rng = game.rng;
  // Rockfalls: rubble falls on open floor inside regions you have visited.
  let falls = 0;
  let guard = 0;
  while (falls < 6 && guard < 200) {
    guard += 1;
    const region = [...game.visited][Math.floor(rng.next() * game.visited.size)];
    const r = { x: 1 + (region % 3) * 25, y: 1 + Math.floor(region / 3) * 12, w: 23, h: 10 };
    const x = r.x + 1 + Math.floor(rng.next() * (r.w - 2));
    const y = r.y + 1 + Math.floor(rng.next() * (r.h - 2));
    if (world.tiles[y][x] !== '.') continue;
    if (enemyAt(game, x, y) || itemAt(game, x, y)) continue;
    if (x === game.player.x && y === game.player.y) continue;
    if (x === world.trailhead.x && y === world.trailhead.y) continue;
    world.tiles[y][x] = 'o';
    falls += 1;
  }
  // Fresh foes move into the changed pass.
  const kinds = ['wolf', 'bandit', 'wraith'];
  for (let i = 0; i < 3; i += 1) {
    const region = [...game.visited][Math.floor(rng.next() * game.visited.size)];
    const r = { x: 1 + (region % 3) * 25, y: 1 + Math.floor(region / 3) * 12, w: 23, h: 10 };
    for (let tries = 0; tries < 20; tries += 1) {
      const x = r.x + 1 + Math.floor(rng.next() * (r.w - 2));
      const y = r.y + 1 + Math.floor(rng.next() * (r.h - 2));
      if (world.tiles[y][x] !== '.' || enemyAt(game, x, y) || itemAt(game, x, y)) continue;
      if (x === game.player.x && y === game.player.y) continue;
      const kind = kinds[Math.floor(rng.next() * kinds.length)];
      const t = ENEMY_TYPES[kind];
      world.enemies.push({ id: world.foeId, kind, char: t.char, name: t.name, color: t.color, x, y, hp: t.hp, maxHp: t.hp, dmg: t.dmg, range: t.range, dodge: t.dodge ?? 0 });
      world.foeId += 1;
      break;
    }
  }
  // A shortcut is cut through the lower pass: Stone Teeth straight to the Summit.
  const y = 1 + 2 * 12 + 5;
  const x0 = 1 + 0 * 25 + 11;
  const x1 = 1 + 2 * 25 + 11;
  for (let x = x0; x <= x1; x += 1) {
    if (world.tiles[y][x] === '#') world.tiles[y][x] = '.';
    if (world.tiles[y][x] === '*' || world.tiles[y][x] === 'o') world.tiles[y][x] = '.';
  }
  log(game, 'The mountain stirs! Rockfalls reshape the pass - the way back is not the way you came.');
  log(game, 'A fresh-cut shortcut opens through the lower pass. New foes prowl the changed ground.');
}

function enemyTurn(game) {
  const p = game.player;
  for (const enemy of [...game.world.enemies]) {
    if (game.screen !== 'play') return;
    const dist = Math.abs(enemy.x - p.x) + Math.abs(enemy.y - p.y);
    if (dist === 1) {
      enemy.chase = 0;
      enemyAttack(game, enemy);
      if (p.hp <= 0) return;
      continue;
    }
    // A foe that chases for five turns without catching you loses the trail
    // and gives up for a while: that is how a careful climber escapes.
    if (enemy.giveUp > 0) {
      enemy.giveUp -= 1;
      wander(game, enemy);
      continue;
    }
    if (dist <= enemy.range) {
      enemy.chase = (enemy.chase ?? 0) + 1;
      if (enemy.chase >= 5) {
        enemy.chase = 0;
        enemy.giveUp = 6;
        log(game, `The ${enemy.name} loses your trail.`);
        wander(game, enemy);
        continue;
      }
      // Step closer, greedily, through ground foes can walk.
      const options = [
        { dx: Math.sign(p.x - enemy.x), dy: 0 },
        { dx: 0, dy: Math.sign(p.y - enemy.y) },
        { dx: Math.sign(p.x - enemy.x), dy: Math.sign(p.y - enemy.y) },
      ];
      for (const o of options) {
        if (o.dx === 0 && o.dy === 0) continue;
        const nx = enemy.x + o.dx;
        const ny = enemy.y + o.dy;
        const t = tileAt(game, nx, ny);
        if (BLOCKING.has(t) || t === ' ' || t === '+') continue;
        if (enemyAt(game, nx, ny) || (nx === p.x && ny === p.y)) continue;
        enemy.x = nx;
        enemy.y = ny;
        break;
      }
    } else {
      enemy.chase = 0;
      if (game.rng.next() < 0.3) wander(game, enemy);
    }
  }
}

function wander(game, enemy) {
  const p = game.player;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const d = dirs[Math.floor(game.rng.next() * dirs.length)];
  const nx = enemy.x + d[0];
  const ny = enemy.y + d[1];
  const t = tileAt(game, nx, ny);
  if (!BLOCKING.has(t) && t !== ' ' && t !== '+' && !enemyAt(game, nx, ny) && !(nx === p.x && ny === p.y)) {
    enemy.x = nx;
    enemy.y = ny;
  }
}

function endTurn(game) {
  const p = game.player;
  p.turns += 1;
  const region = playerRegion(game);
  if (region >= 0) game.visited.add(region);
  // The blizzard of Cloud Shelf (region 8) bites without a cloak.
  if (region === 7 && !p.gear.has('cloak')) {
    p.hp -= 1;
    game.cause = 'the blizzard of Cloud Shelf';
    log(game, 'The blizzard bites through your clothes (-1 HP). A warm cloak would help.');
  }
  enemyTurn(game);
  if (p.hp <= 0) {
    game.screen = 'over';
    game.outcome = `You died to ${game.cause} on turn ${p.turns}, in ${regionName(game, region)} - ${questStatus(game)}.`;
    return;
  }
  if (game.questDone && p.x === game.world.trailhead.x && p.y === game.world.trailhead.y) {
    game.screen = 'win';
    game.outcome = `You came down the mountain with ${questDoneText(game)} in ${p.turns} turns, ${p.kills} foe${p.kills === 1 ? '' : 's'} slain, ${game.visited.size} of 9 regions seen.`;
  }
}

function regionName(game, region) {
  if (region < 0) return 'the high pass';
  return `${REGION_NAMES[region]} (region ${region + 1})`;
}

function questStatus(game) {
  return game.questDone ? 'the quest was done' : 'the quest was unfinished';
}

function questDoneText(game) {
  if (game.world.quest.type === 'relic') return 'the Sunstone Relic';
  if (game.world.quest.type === 'curse') return 'the curse broken';
  return 'the Mountain Beast driven out';
}

/**
 * One keyboard turn. `action` is { dx, dy } to move/attack, { type: 'wait' },
 * { type: 'herb' }, or { type: 'restart' }. Returns true when a turn was spent.
 */
export function step(game, action) {
  if (game.screen !== 'play') return false;
  const p = game.player;
  if (action.type === 'restart') return false;
  if (action.type === 'herb') {
    if (p.herbs <= 0) {
      log(game, 'No mountain herbs left. Gather them (!) along the pass.');
      return false;
    }
    if (p.hp >= p.maxHp) {
      log(game, 'You are already hale - save the herb for a worse moment.');
      return false;
    }
    p.herbs -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    log(game, `You brew a mountain herb (+8 HP). HP ${p.hp}/${p.maxHp}. ${p.herbs} herb${p.herbs === 1 ? '' : 's'} left.`);
    endTurn(game);
    return true;
  }
  if (action.type === 'wait') {
    log(game, 'You catch your breath and listen to the mountain.');
    endTurn(game);
    return true;
  }
  const nx = p.x + action.dx;
  const ny = p.y + action.dy;
  const foe = enemyAt(game, nx, ny);
  if (foe) {
    playerAttack(game, foe);
    if (game.screen === 'play') endTurn(game);
    return true;
  }
  if (!walkable(game, nx, ny)) {
    log(game, blockedReason(game, nx, ny));
    return false;
  }
  p.x = nx;
  p.y = ny;
  pickup(game);
  if (game.screen === 'play') endTurn(game);
  return true;
}

// ---- Autopilot: plays the real rules forward, used by the screenshot scenes. ----

function neighbours(game, x, y) {
  const out = [];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H) continue;
    if (!walkable(game, nx, ny)) continue;
    // A foe standing on a tile does NOT close the road: the road through
    // it just costs more. Closing it outright sends the pilot on absurd
    // detours (once, through the blizzard) around one guard in a corridor.
    out.push({ x: nx, y: ny });
  }
  return out;
}

/** Cheapest path (Dijkstra) from `from` to `to`, or to a tile beside `to`. */
export function findPath(game, from, to, adjacent = false) {
  const key = (x, y) => `${x},${y}`;
  const dist = new Map([[key(from.x, from.y), 0]]);
  const prev = new Map();
  const open = [{ x: from.x, y: from.y, d: 0 }];
  const isGoal = (x, y) => (adjacent ? Math.abs(x - to.x) + Math.abs(y - to.y) === 1 : x === to.x && y === to.y);
  while (open.length > 0) {
    let bi = 0;
    for (let i = 1; i < open.length; i += 1) if (open[i].d < open[bi].d) bi = i;
    const cur = open.splice(bi, 1)[0];
    if (isGoal(cur.x, cur.y)) {
      const path = [];
      let k = key(cur.x, cur.y);
      while (prev.has(k)) {
        const [x, y] = k.split(',').map(Number);
        path.unshift({ x, y });
        k = prev.get(k);
      }
      return path;
    }
    for (const n of neighbours(game, cur.x, cur.y)) {
      // The blizzard region costs extra without a cloak, and the high
      // regions (Cloud Shelf, the Summit) cost extra without a sword:
      // the pilot walks around them until it is armed for them.
      const region = regionAt(n.x, n.y);
      let extra = 0;
      if (region === 7 && !game.player.gear.has('cloak')) extra += 8;
      if ((region === 7 || region === 8) && game.player.weapon !== 'sword') extra += 4;
      // Stepping beside a foe we cannot beat invites a hit: route around them.
      // Standing on a foe's tile costs more still (the pilot must push through).
      if (enemyAt(game, n.x, n.y)) extra += 15;
      for (const foe of game.world.enemies) {
        if (foe.kind === 'goat' || foe.hp <= 4) continue;
        if (foe.kind === 'beast' && game.world.quest.type === 'beast') continue;
        if (Math.abs(foe.x - n.x) + Math.abs(foe.y - n.y) <= 1) extra += 6;
      }
      const nd = cur.d + 1 + extra;
      const nk = key(n.x, n.y);
      if (!dist.has(nk) || nd < dist.get(nk)) {
        dist.set(nk, nd);
        prev.set(nk, key(cur.x, cur.y));
        open.push({ x: n.x, y: n.y, d: nd });
      }
    }
  }
  return null;
}

function nearestItem(game, kind) {
  const p = game.player;
  let best = null;
  let bestD = Infinity;
  for (const item of game.world.items) {
    if (item.kind !== kind) continue;
    const d = Math.abs(item.x - p.x) + Math.abs(item.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = item;
    }
  }
  return best;
}

/** One autopilot turn: fetch gear, read the clue, do the quest, come home. */
export function autopilotTurn(game) {
  const p = game.player;
  if (p.hp <= 16 && p.herbs > 0) {
    game.pilotPath = null;
    step(game, { type: 'herb' });
    return;
  }
  // A foe beside us: fight only a fight we can win with what we carry.
  // Anything meaner, we step back and let it lose our trail.
  // With several foes beside us, kill the weakest minion first and face
  // the Beast alone: it hits too hard to fight two at once.
  const adjacent = game.world.enemies
    .filter((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1)
    .sort((a, b) => (a.kind === 'beast') - (b.kind === 'beast') || a.hp - b.hp);
  if (adjacent.length > 0) {
    const foe = adjacent[0];
    const winnable = p.weapon === 'sword' || foe.hp <= 4 || foe.kind === 'goat';
    if (winnable || foe.kind === 'beast') {
      game.pilotPath = null;
      step(game, { dx: foe.x - p.x, dy: foe.y - p.y });
      return;
    }
    // Step away from the foe.
    const away = neighbours(game, p.x, p.y)
      .map((n) => ({ n, d: Math.abs(n.x - foe.x) + Math.abs(n.y - foe.y) }))
      .sort((a, b) => b.d - a.d)[0];
    if (away) {
      game.pilotPath = null;
      step(game, { dx: away.n.x - p.x, dy: away.n.y - p.y });
      return;
    }
  }
  // Pick the next objective.
  let target = null;
  let adjacentGoal = false;
  let targetKey = '';
  if (game.questDone) {
    target = game.world.trailhead;
    targetKey = 'home';
  } else {
    const quest = game.world.quest;
    const want = [];
    if (!game.clueFound) want.push('clue');
    if (!p.gear.has('torch')) want.push('torch');
    if (!p.gear.has('rope')) want.push('rope');
    if (!p.gear.has('cloak')) want.push('cloak');
    if (!p.gear.has('sword')) want.push('sword');
    if (quest.type === 'curse' && !p.gear.has('bell')) want.push('bell');
    for (const kind of want) {
      const item = nearestItem(game, kind);
      if (item) {
        target = item;
        targetKey = kind;
        break;
      }
    }
    if (!target) {
      if (quest.type === 'beast') {
        const boss = game.world.enemies.find((e) => e.kind === 'beast');
        if (boss) {
          target = boss;
          adjacentGoal = true;
          targetKey = 'beast';
        }
      } else {
        target = quest.target;
        targetKey = 'quest';
      }
    }
  }
  if (!target) {
    game.pilotPath = null;
    step(game, { type: 'wait' });
    return;
  }
  // Commit to one road: replan only when the goal changes, the road is
  // gone, or the road is stale. Replanning every turn flip-flops at every
  // junction, because the foes keep moving and the costs with them.
  game.pilotAge = (game.pilotAge ?? 0) + 1;
  if (game.pilotKey !== targetKey || game.pilotAge > 15 || !game.pilotPath || game.pilotPath.length === 0) {
    game.pilotPath = findPath(game, { x: p.x, y: p.y }, target, adjacentGoal);
    game.pilotKey = targetKey;
    game.pilotAge = 0;
  }
  let path = game.pilotPath;
  if (!path || path.length === 0) {
    game.pilotPath = null;
    const foe = game.world.enemies.find((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) === 1);
    if (foe) {
      step(game, { dx: foe.x - p.x, dy: foe.y - p.y });
      return;
    }
    step(game, { type: 'wait' });
    return;
  }
  let next = path[0];
  const foeOnRoad = enemyAt(game, next.x, next.y);
  if (foeOnRoad) {
    // A foe stepped onto our road: fight it if we can. Otherwise wait it
    // out — it chases, loses the trail, and wanders off. Never take a
    // huge detour around one standing foe.
    const winnable = p.weapon === 'sword' || foeOnRoad.hp <= 4 || foeOnRoad.kind === 'goat';
    if (winnable || foeOnRoad.kind === 'beast') {
      game.pilotPath = null;
      step(game, { dx: foeOnRoad.x - p.x, dy: foeOnRoad.y - p.y });
      return;
    }
    step(game, { type: 'wait' });
    return;
  }
  if (!walkable(game, next.x, next.y)) {
    // The pass changed under our feet (a rockfall): replan.
    game.pilotPath = findPath(game, { x: p.x, y: p.y }, target, adjacentGoal);
    game.pilotAge = 0;
    path = game.pilotPath;
    if (!path || path.length === 0) {
      step(game, { type: 'wait' });
      return;
    }
    next = path[0];
  }
  // Never step beside a foe we cannot beat: that is where its hits land.
  // Wait it out instead — it chases, loses the trail, and wanders off.
  const besideStrongFoe = game.world.enemies.some((e) => {
    if (e.kind === 'goat' || e.hp <= 4) return false;
    if (e.kind === 'beast' && game.world.quest.type === 'beast') return false;
    return Math.abs(e.x - next.x) + Math.abs(e.y - next.y) <= 1;
  });
  if (besideStrongFoe) {
    step(game, { type: 'wait' });
    return;
  }
  if (step(game, { dx: next.x - p.x, dy: next.y - p.y })) path.shift();
  else game.pilotPath = null;
}
