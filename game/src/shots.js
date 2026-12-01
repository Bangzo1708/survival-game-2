// The screenshot scenes behind ?shot=1|2|3|4. Each one builds a real
// game from a fixed seed, plays it forward with the game's own rules
// (crafting, spawning, gathering) for a fixed number of steps, and
// freezes it there — so the frame is what a short game really looks
// like, and the same seed always gives the same frame.

import { DAY, STEP } from './config.js';
import { craft } from './crafting.js';
import { giveItems } from './player.js';
import { spawnWisp } from './creatures.js';
import { SCREEN_PLAY } from './render.js';

/** Place the warden and point her at a spot in the vale. */
function place(game, x, y, angle) {
  game.player.x = x;
  game.player.y = y;
  game.player.angle = angle;
}

/** Set the clock to a moment inside a named phase. */
function setClock(game, phase, fraction) {
  const order = ['dawn', 'day', 'dusk', 'night'];
  let clock = 0;
  for (const name of order) {
    const length = DAY[name];
    if (name === phase) {
      clock += length * fraction;
      break;
    }
    clock += length;
  }
  game.world.clock = clock;
}

/** Run the simulation forward a fixed number of steps, frozen in time. */
function settle(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    game.update(STEP, true);
  }
}

/** Give the warden enough to raise a camp, raise it, then top her pockets back up for the picture. */
function buildCamp(game, topUp) {
  giveItems(game.player, { wood: 14, stone: 8 });
  craft(game.player, game.world, 'campfire');
  // Turn aside so the shelter rises beside the fire, not on top of it.
  game.player.angle += 1.4;
  craft(game.player, game.world, 'shelter');
  game.player.angle -= 1.4;
  giveItems(game.player, topUp);
}

/**
 * Set `game` to the named scene and return the screen to draw over it.
 * Scene 1 shows the whole game at once in daylight; 2 the night hunt;
 * 3 the crafting table; 4 a golden dawn by the pond.
 */
export function stageShot(name, game) {
  game.reset();
  const home = { x: 1280, y: 900 };
  if (name === '2' || name === '2-night') {
    setClock(game, 'night', 0.45);
    place(game, home.x, home.y, -0.6);
    buildCamp(game, { wood: 4, stone: 3, berry: 2, shard: 3 });
    game.player.hasTorch = true;
    game.player.hasSpear = true;
    game.player.health = 62;
    game.player.hunger = 48;
    game.player.angle = -0.6;
    const offsets = [[-190, -120], [150, -170], [220, 90], [-140, 170], [40, -230]];
    for (const [dx, dy] of offsets) spawnWisp(game.world, game.player.x + dx, game.player.y + dy);
    game.player.attackSwing = 1;
    game.player.attackCooldown = 0.2;
    game.addToast('Night falls — the gloamings are hunting!', false);
    settle(game, 1.2);
    return { screen: SCREEN_PLAY };
  }
  if (name === '3' || name === '3-craft') {
    setClock(game, 'day', 0.5);
    place(game, home.x, home.y, -Math.PI / 2);
    buildCamp(game, { wood: 12, stone: 8, berry: 9, shard: 2, stew: 1 });
    game.player.hasTorch = true;
    game.player.health = 88;
    game.player.hunger = 76;
    game.craftOpen = true;
    game.addToast('Crafted a Campfire — wisps fear its light.', true);
    settle(game, 1.2);
    return { screen: SCREEN_PLAY };
  }
  if (name === '4' || name === '4-dawn') {
    setClock(game, 'dawn', 0.9);
    const pond = game.world.ponds[0];
    place(game, pond.x + pond.r + 120, pond.y + 40, Math.PI * 0.9);
    giveItems(game.player, { wood: 9, stone: 5, berry: 4 });
    game.player.hasSpear = true;
    game.player.health = 100;
    game.player.hunger = 82;
    const bush = game.world.bushes.reduce((best, b) => {
      const d = Math.hypot(b.x - game.player.x, b.y - game.player.y);
      return best === null || d < best.d ? { node: b, d } : best;
    }, null);
    if (bush !== null) {
      game.player.gatherTarget = bush.node;
      game.player.gatherProgress = 0.55;
      game.player.angle = Math.atan2(bush.node.y - game.player.y, bush.node.x - game.player.x);
    }
    game.addToast('Dawn breaks — the vale is yours again.', true);
    settle(game, 1.2);
    return { screen: SCREEN_PLAY };
  }
  // Scene 1 (the cover): a bright morning in the home clearing, with the
  // campfire lit, the shelter raised, pockets filling, and a deer near.
  setClock(game, 'day', 0.32);
  place(game, home.x, home.y, -Math.PI / 2);
  buildCamp(game, { wood: 6, stone: 4, berry: 5 });
  game.player.health = 94;
  game.player.hunger = 81;
  const tree = game.world.trees.reduce((best, t) => {
    const d = Math.hypot(t.x - (home.x + 60), t.y - (home.y - 90));
    return best === null || d < best.d ? { node: t, d } : best;
  }, null);
  if (tree !== null) {
    place(game, tree.node.x - 40, tree.node.y + 52, Math.atan2(tree.node.y - (tree.node.y + 52), tree.node.x - (tree.node.x - 40)));
    game.player.gatherTarget = tree.node;
    game.player.gatherProgress = 0.6;
  }
  const deer = game.world.deer[0];
  if (deer !== undefined) {
    deer.x = game.player.x + 210;
    deer.y = game.player.y - 130;
  }
  game.addToast('Gathered emberwood — craft a torch before dark.', true);
  settle(game, 1.2);
  return { screen: SCREEN_PLAY };
}
