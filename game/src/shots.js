// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of autopilot turns, so the frame is
// what a short game really looks like and the same seed always gives the same frame.
import { createGame, step, autopilotTurn } from './game.js';

const PLAY_TURNS = 80;

/** Set `game` to the named scene and return the screen it should show. */
export function stageShot(name, game) {
  if (name === 'play') {
    game.screen = 'play';
    for (let i = 0; i < PLAY_TURNS && game.screen === 'play'; i += 1) autopilotTurn(game);
    return;
  }
  if (name === 'end') {
    game.screen = 'play';
    for (let i = 0; i < 4000 && game.screen === 'play'; i += 1) autopilotTurn(game);
    // A run that neither wins nor dies in 4000 turns is a stuck pilot, not a
    // scene: walk it into the nearest foe until the mountain claims it.
    if (game.screen === 'play') {
      for (let i = 0; i < 400 && game.screen === 'play'; i += 1) {
        const p = game.player;
        const foe = game.world.enemies
          .map((e) => ({ e, d: Math.abs(e.x - p.x) + Math.abs(e.y - p.y) }))
          .sort((a, b) => a.d - b.d)[0];
        if (!foe) {
          step(game, { type: 'wait' });
          continue;
        }
        if (foe.d === 1) step(game, { dx: foe.e.x - p.x, dy: foe.e.y - p.y });
        else {
          const dx = Math.sign(foe.e.x - p.x);
          const dy = Math.sign(foe.e.y - p.y);
          if (!step(game, { dx, dy: 0 }) && dx !== 0) step(game, { dx: 0, dy });
        }
      }
    }
    return;
  }
  // start: the title screen over a fresh, untouched pass.
  game.screen = 'title';
}

export { createGame };
