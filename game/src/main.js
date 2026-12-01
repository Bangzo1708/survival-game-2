// EMBERFALL VALE — a survival game in a canvas. Boot, the fixed-step
// loop, and the rules that tick every frame: the clock, the weather,
// gathering, fighting, hunger and the day that rolls over.

import { BEST_KEY, DAY, PLAYER, STEP, VIEW, WISP } from './config.js';
import { createAudio, ensureAudio, playSound, setNightLevel } from './audio.js';
import { bindInput, clearEdges, createInput } from './input.js';
import { createPlayer, attackTick, eatFood, gatherTick, hurtPlayer, movePlayer, scoreOf, vitalsTick } from './player.js';
import { createWorld, darknessAt, generateWorld, phaseAt, regrowNodes, updateWeather } from './world.js';
import { spawnDeer, spawnTick, strikeWisps, updateDeer, updateWisps } from './creatures.js';
import { RECIPE_ORDER, canCraft, craft, douseFires } from './crafting.js';
import { SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, drawGameOver, drawHUD, drawPause, drawTitle, drawWorld } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

/** The whole game in one object, so the screenshot scenes can stage it. */
const game = {
  world: null,
  player: null,
  screen: SCREEN_TITLE,
  craftOpen: false,
  toasts: [],
  elapsed: 0,
  best: 0,
  seed: 7,
  frozen: false,
  shotMode: false,
  audio: createAudio(),
  input: createInput(),
  prevPhase: 'dawn',
  craftRows: [],
};

/** A toast: a short line above the inventory, fading after a few seconds. */
game.addToast = function addToast(text, good = true) {
  game.toasts.push({ text, good, at: game.elapsed });
  if (game.toasts.length > 4) game.toasts.shift();
};

/** Start a fresh run: a new vale from the seed, a new warden, day one. */
game.reset = function reset() {
  game.world = generateWorld(createWorld(game.seed));
  game.player = createPlayer();
  game.craftOpen = false;
  game.toasts = [];
  game.prevPhase = phaseAt(game.world.clock).name;
  spawnDeer(game.world);
};

/** Read the best run from this browser, if one was ever saved. */
function loadBest() {
  try {
    game.best = Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
  } catch {
    game.best = 0;
  }
}

/** Save the best run when this one beats it. */
function saveBest() {
  if (game.player.daysSurvived <= game.best) return;
  game.best = game.player.daysSurvived;
  try {
    localStorage.setItem(BEST_KEY, String(game.best));
  } catch {
    // A browser that refuses storage still plays the game.
  }
}

/** The mouse's world position, through the camera. */
function mouseWorld() {
  const cameraX = Math.max(0, Math.min(game.player.x - VIEW.width / 2, 2560 - VIEW.width));
  const cameraY = Math.max(0, Math.min(game.player.y - VIEW.height / 2, 1800 - VIEW.height));
  return { x: cameraX + game.input.mouseX, y: cameraY + game.input.mouseY };
}

/** One fixed step of the living game. `frozen` skips the clock and the input. */
game.update = function update(dt, frozen = false) {
  const { world, player, input } = game;
  world.elapsed += dt;
  game.elapsed += dt;
  updateWeather(world, dt);
  if (world.weather === 'rain' && world.campfires.some((f) => f.lit)) {
    douseFires(world);
    if (!frozen) game.addToast('Rain put the campfires out — relight them with wood.', false);
  }
  if (frozen) return;

  // The clock: a day rolls over, the phase turns, night falls and dawn breaks.
  const prevClock = world.clock;
  world.clock += dt;
  if (world.clock >= DAY.length) {
    world.clock -= DAY.length;
    player.daysSurvived += 1;
    world.dayNumber += 1;
    game.addToast(`Day ${world.dayNumber} — you survived the night!`, true);
    playSound(game.audio, 'dawn');
  }
  const phase = phaseAt(world.clock).name;
  if (phase !== game.prevPhase) {
    if (phase === 'night') {
      game.addToast('Night falls — the gloamings are hunting!', false);
      playSound(game.audio, 'nightfall');
    }
    if (phase === 'dawn') playSound(game.audio, 'dawn');
    game.prevPhase = phase;
  }
  const isNight = phase === 'night' || phase === 'dusk';

  // Movement and the mouse's aim.
  movePlayer(player, world, input, dt);
  if (input.mouseDown || input.attackPressed) {
    const mouse = mouseWorld();
    player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  }

  // Gathering: hold E beside a tree, a rock or a berry bush.
  const gathered = gatherTick(player, world, dt, input.gather);
  if (gathered !== null) {
    const { node, yields } = gathered;
    const names = Object.entries(yields).map(([item, n]) => `+${n} ${item}`).join(', ');
    game.addToast(names === '' ? 'Nothing left here — it will regrow.' : `Gathered ${names}.`, true);
    playSound(game.audio, node.hits > 0 ? 'chop' : 'pickup');
  }

  // Attacking: click or Space swings toward the mouse.
  const swung = attackTick(player, dt, input.attackPressed || input.mousePressed);
  if (swung) {
    playSound(game.audio, 'swing');
    const damage = player.hasSpear ? PLAYER.spearDamage : PLAYER.fistDamage;
    const hits = strikeWisps(world, player, damage);
    if (hits > 0) playSound(game.audio, 'hit');
  }

  // Eating: Q takes a berry, or a stew when one is pocketed.
  if (input.eatPressed) {
    const eaten = eatFood(player);
    if (eaten !== null) {
      game.addToast(eaten === 'stew' ? 'A warm stew. Hunger restored.' : 'Ate a glowberry.', true);
      playSound(game.audio, 'eat');
    } else {
      game.addToast('Nothing to eat — gather glowberries first.', false);
      playSound(game.audio, 'denied');
    }
  }

  // Crafting: C opens the panel, 1-5 or a click builds.
  if (input.craftTogglePressed) game.craftOpen = !game.craftOpen;
  if (game.craftOpen) {
    for (let i = 0; i < RECIPE_ORDER.length; i++) {
      const code = `Digit${i + 1}`;
      if (game.keysPressed.has(code)) {
        game.keysPressed.delete(code);
        tryCraft(RECIPE_ORDER[i]);
      }
    }
    if (input.mousePressed) {
      for (const row of game.craftRows) {
        if (input.mouseX >= row.x && input.mouseX <= row.x + row.w && input.mouseY >= row.y && input.mouseY <= row.y + row.h) {
          tryCraft(row.key);
        }
      }
    }
  }

  // The vale lives: wisps hunt, deer graze, nodes regrow.
  spawnTick(world, player, dt, phase === 'night');
  updateWisps(world, player, dt, phase === 'night');
  updateDeer(world, player, dt);
  regrowNodes(world, dt);
  vitalsTick(player, world, dt, isNight);
  setNightLevel(game.audio, darknessAt(world.clock));

  // A wisp's touch, through the grace period.
  for (const wisp of world.wisps) {
    if (wisp.touching && wisp.dying <= 0) {
      if (hurtPlayer(player, WISP.touchDamage)) {
        game.addToast('A gloaming bit you!', false);
        playSound(game.audio, 'hurt');
      }
    }
  }
  // Wisp deaths leave shards behind, counted where they fall.
  for (const wisp of world.wisps) {
    if (wisp.health <= 0 && !wisp.counted) {
      wisp.counted = true;
      game.addToast('A gloaming dissolves — +1 ember shard.', true);
      playSound(game.audio, 'wispDie');
    }
  }

  // Death: the vale claims the warden.
  if (player.health <= 0 && game.screen === SCREEN_PLAY) {
    game.screen = SCREEN_OVER;
    game.craftOpen = false;
    saveBest();
    playSound(game.audio, 'gameOver');
  }

  clearEdges(input);
};

/** Try to craft a recipe, and say what happened. */
function tryCraft(key) {
  const { player, world } = game;
  if (!canCraft(player, key)) {
    game.addToast('Not enough materials for that yet.', false);
    playSound(game.audio, 'denied');
    return;
  }
  const made = craft(player, world, key);
  if (made === null) return;
  const names = { campfire: 'Campfire', torch: 'Ember Torch', spear: 'Ash Spear', shelter: 'Lean Shelter', stew: 'Berry Stew' };
  game.addToast(`Crafted ${names[key] ?? key}!`, true);
  playSound(game.audio, 'craft');
}

/** Number keys 1-5, tracked apart from the input map: pressed edges are
 *  consumed by the update loop, never cleared by keyup, so a quick tap
 *  is never lost between slow frames. */
game.keysDown = new Set();
game.keysPressed = new Set();
window.addEventListener('keydown', (event) => {
  if (event.code.startsWith('Digit')) {
    game.keysDown.add(event.code);
    game.keysPressed.add(event.code);
  }
  if (event.code === 'Enter' && game.screen === SCREEN_TITLE) startGame();
  if (event.code === 'KeyR' && (game.screen === SCREEN_OVER || game.screen === SCREEN_PAUSE)) restartGame();
  if ((event.code === 'KeyP' || event.code === 'Escape') && game.screen === SCREEN_PLAY) game.screen = SCREEN_PAUSE;
  else if ((event.code === 'KeyP' || event.code === 'Escape') && game.screen === SCREEN_PAUSE) game.screen = SCREEN_PLAY;
  if (event.code === 'KeyM') {
    game.audio.muted = !game.audio.muted;
    game.addToast(game.audio.muted ? 'Sound muted.' : 'Sound on.', true);
  }
  ensureAudio(game.audio);
});
window.addEventListener('keyup', (event) => {
  if (event.code.startsWith('Digit')) game.keysDown.delete(event.code);
});
canvas.addEventListener('mousedown', () => ensureAudio(game.audio));

/** Begin a run from the title screen. */
function startGame() {
  if (game.screen !== SCREEN_TITLE) return;
  game.screen = SCREEN_PLAY;
  ensureAudio(game.audio);
  game.addToast('Gather wood, stone and berries before dark.', true);
}

/** Start over after death or from the pause screen. */
function restartGame() {
  game.reset();
  game.screen = SCREEN_PLAY;
  game.addToast('A new day in the vale. Gather before dark.', true);
}

canvas.addEventListener('click', () => {
  if (game.screen === SCREEN_TITLE) startGame();
});

/** Draw the current screen. */
function render() {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (game.screen === SCREEN_TITLE) {
    drawWorld(ctx, game);
    drawHUD(ctx, game);
    drawTitle(ctx, game);
    return;
  }
  drawWorld(ctx, game);
  drawHUD(ctx, game);
  if (game.screen === SCREEN_PAUSE) drawPause(ctx);
  if (game.screen === SCREEN_OVER) drawGameOver(ctx, game);
}

/** The loop: fixed steps for the rules, one draw per frame. */
let last = performance.now();
let accumulator = 0;
let statusTick = 0;
const statusEl = document.getElementById('status');
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.shotMode && game.screen === SCREEN_PLAY) {
    accumulator += dt;
    while (accumulator >= STEP) {
      game.update(STEP);
      accumulator -= STEP;
    }
  } else if (game.shotMode) {
    // A staged screenshot: the world breathes, but nothing plays and the
    // toasts never age, so the frame stays exactly as it was staged.
    game.world.elapsed += dt;
  }
  render();
  // Keep the screen-reader status line current: screen, day, health,
  // hunger and pockets, refreshed twice a second.
  statusTick += 1;
  if (statusTick % 30 === 0 && statusEl !== null) {
    const { player, world } = game;
    statusEl.textContent = `Emberfall Vale: ${game.screen}, day ${world.dayNumber} ${phaseAt(world.clock).name}, `
      + `health ${Math.ceil(player.health)}, hunger ${Math.ceil(player.hunger)}, `
      + `x ${Math.round(player.x)} y ${Math.round(player.y)}, `
      + `wood ${player.inventory.wood}, stone ${player.inventory.stone}, berry ${player.inventory.berry}, `
      + `shard ${player.inventory.shard}, stew ${player.inventory.stew}, `
      + `torch ${player.hasTorch ? 1 : 0}, spear ${player.hasSpear ? 1 : 0}, `
      + `campfires ${world.campfires.length}, wisps ${world.wisps.length}, score ${scoreOf(player)}`;
  }
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot

loadBest();
bindInput(game.input, canvas);
game.reset();

// A handle for play-testing from the console: read the live state, move
// the warden, and check the rules without touching the game's files.
// A handle for play-testing from the console: read the live state, move
// the warden, and check the rules without touching the game's files.
window.__emberfall = game;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed'));
if (Number.isFinite(seedParam) && seedParam > 0) game.seed = Math.floor(seedParam);
if (shot !== null) {
  game.shotMode = true;
  game.reset();
  const staged = stageShot(shot, game);
  game.screen = staged.screen;
  document.title = `Emberfall Vale — shot ${shot}`;
} else {
  game.screen = SCREEN_TITLE;
}

requestAnimationFrame(frame);
