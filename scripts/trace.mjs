// Debug: trace the autopilot for one seed, 50 turns at a time.
import { createGame, autopilotTurn, playerRegion } from '../game/src/game.js';

const seed = Number.parseInt(process.argv[2] ?? '1', 10);
const game = createGame(seed);
game.screen = 'play';
let lastRegion = -1;
for (let i = 0; i < 1500 && game.screen === 'play'; i += 1) {
  autopilotTurn(game);
  const r = playerRegion(game);
  if (i % 50 === 0 || r !== lastRegion) {
    console.log(`t=${game.player.turns} region=${r + 1} pos=(${game.player.x},${game.player.y}) hp=${game.player.hp} herbs=${game.player.herbs} gear=[${[...game.player.gear].join(',')}] weapon=${game.player.weapon} foes=${game.world.enemies.length}`);
    lastRegion = r;
  }
}
console.log(`END screen=${game.screen} turns=${game.player.turns} hp=${game.player.hp} kills=${game.player.kills} questDone=${game.questDone} clue=${game.clueFound}`);
console.log(`outcome: ${game.outcome}`);
console.log('last 15 log lines:');
for (const line of game.log.slice(-15)) console.log(`  ${line}`);
