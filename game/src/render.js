// Drawing: the vale, its creatures and the warden on a canvas, the
// day-night light over it, and the HUD that reads health, hunger,
// inventory, crafting and the clock. One file, one job: what you see.

import { DAY, FONT, FONT_DISPLAY, PALETTE, PLAYER, RECIPES, VIEW, WORLD } from './config.js';
import { clamp, lerp } from './random.js';
import { darknessAt, phaseAt, skyAt } from './world.js';
import { RECIPE_ORDER, canCraft, costLine } from './crafting.js';
import { lightRadius, scoreOf } from './player.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

/** The camera: centred on the warden, clamped inside the vale. */
export function cameraFor(player) {
  return {
    x: clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
    y: clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
  };
}

/** Mix two hex colours by t. */
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

/** A radial glow: hot core fading to nothing. */
function glow(ctx, x, y, radius, inner, outer) {
  const grad = ctx.createRadialGradient(x, y, 4, x, y, radius);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** The whole world, from the ground up to the warden. */
export function drawWorld(ctx, game) {
  const { world, player } = game;
  const camera = cameraFor(player);
  const dark = darknessAt(world.clock);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);

  // Ground: grass that cools toward night blue as darkness grows.
  ctx.fillStyle = mixHex(PALETTE.grassDay, PALETTE.grassNight, dark);
  ctx.fillRect(camera.x - 4, camera.y - 4, VIEW.width + 8, VIEW.height + 8);
  drawDirtPatches(ctx, world, camera, dark);
  drawPonds(ctx, world, dark);
  drawFlowers(ctx, world);
  drawNodes(ctx, world, dark);
  drawShelters(ctx, world, dark);
  drawCampfires(ctx, world, dark);
  drawDeer(ctx, world);
  drawWisps(ctx, world);
  drawPlayer(ctx, game);
  drawMotes(ctx, world, camera);
  ctx.restore();
  drawRain(ctx, world);
  drawLighting(ctx, game, camera, dark);
}

/** Scattered dirt patches so the grass is not one flat colour. */
function drawDirtPatches(ctx, world, camera, dark) {
  ctx.fillStyle = mixHex(PALETTE.dirt, PALETTE.dirtNight, dark);
  for (let i = 0; i < 26; i++) {
    const px = ((i * 613) % WORLD.width);
    const py = ((i * 911) % WORLD.height);
    if (px < camera.x - 120 || px > camera.x + VIEW.width + 120) continue;
    if (py < camera.y - 120 || py > camera.y + VIEW.height + 120) continue;
    ctx.beginPath();
    ctx.ellipse(px, py, 70 + (i % 5) * 18, 44 + (i % 3) * 12, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Ponds: still blue water with a pale rim and a slow shimmer. */
function drawPonds(ctx, world, dark) {
  for (const pond of world.ponds) {
    ctx.fillStyle = mixHex(PALETTE.waterDay, PALETTE.waterNight, dark);
    ctx.beginPath();
    ctx.arc(pond.x, pond.y, pond.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 248, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(pond.x, pond.y, pond.r - 4, 0.4, 2.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(pond.x - pond.r * 0.3, pond.y + pond.r * 0.25, pond.r * 0.42, 3.4, 4.6);
    ctx.stroke();
  }
}

/** Wildflowers, nodding gently. */
function drawFlowers(ctx, world) {
  for (const flower of world.flowers) {
    const sway = Math.sin(world.elapsed * 1.4 + flower.phase) * 2;
    ctx.strokeStyle = '#3f7a34';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(flower.x, flower.y);
    ctx.lineTo(flower.x + sway, flower.y - 9);
    ctx.stroke();
    ctx.fillStyle = flower.hue;
    ctx.beginPath();
    ctx.arc(flower.x + sway, flower.y - 11, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Trees, rocks and berry bushes, with the hits they have left. */
function drawNodes(ctx, world, dark) {
  for (const tree of world.trees) {
    if (tree.hits <= 0) {
      drawStump(ctx, tree);
      continue;
    }
    const sway = Math.sin(world.elapsed * 0.9 + tree.sway) * 3;
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(tree.x - 5, tree.y - 6, 10, 26);
    ctx.fillStyle = tree.ember ? mixHex(PALETTE.treeLeaf, '#7a4a1d', dark * 0.4) : mixHex(PALETTE.treeLeaf, '#1d4028', dark);
    ctx.beginPath();
    ctx.moveTo(tree.x + sway - 26, tree.y - 4);
    ctx.lineTo(tree.x + sway, tree.y - 58);
    ctx.lineTo(tree.x + sway + 26, tree.y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(tree.x + sway - 19, tree.y - 30);
    ctx.lineTo(tree.x + sway, tree.y - 74);
    ctx.lineTo(tree.x + sway + 19, tree.y - 30);
    ctx.closePath();
    ctx.fill();
    if (tree.ember) {
      glow(ctx, tree.x + sway, tree.y - 40, 26 + Math.sin(world.elapsed * 3 + tree.sway) * 5, 'rgba(255, 154, 60, 0.5)', 'rgba(255, 154, 60, 0)');
      ctx.fillStyle = PALETTE.treeEmber;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(tree.x + sway + (i - 1) * 11, tree.y - 34 - (i % 2) * 12, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawHits(ctx, tree.x, tree.y - 84, tree.hits, tree.maxHits);
  }
  for (const rock of world.rocks) {
    if (rock.hits <= 0) continue;
    ctx.fillStyle = mixHex(PALETTE.rock, PALETTE.rockDark, dark);
    ctx.beginPath();
    ctx.moveTo(rock.x - rock.size, rock.y + rock.size * 0.6);
    ctx.lineTo(rock.x - rock.size * 0.5, rock.y - rock.size);
    ctx.lineTo(rock.x + rock.size * 0.6, rock.y - rock.size * 0.8);
    ctx.lineTo(rock.x + rock.size, rock.y + rock.size * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(rock.x - rock.size * 0.5, rock.y - rock.size);
    ctx.lineTo(rock.x + rock.size * 0.2, rock.y - rock.size * 0.9);
    ctx.lineTo(rock.x - rock.size * 0.1, rock.y - rock.size * 0.2);
    ctx.closePath();
    ctx.fill();
    drawHits(ctx, rock.x, rock.y - rock.size - 14, rock.hits, rock.maxHits);
  }
  for (const bush of world.bushes) {
    if (bush.hits <= 0) continue;
    ctx.fillStyle = mixHex('#3d7a35', '#22401e', dark);
    ctx.beginPath();
    ctx.arc(bush.x - 10, bush.y, 14, 0, Math.PI * 2);
    ctx.arc(bush.x + 10, bush.y, 14, 0, Math.PI * 2);
    ctx.arc(bush.x, bush.y - 10, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.berry;
    for (let i = 0; i < bush.berries; i++) {
      const a = (i / bush.berries) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(bush.x + Math.cos(a) * 12, bush.y - 4 + Math.sin(a) * 8, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    drawHits(ctx, bush.x, bush.y - 30, bush.hits, bush.maxHits);
  }
}

/** A stump where a tree stood, waiting to regrow. */
function drawStump(ctx, tree) {
  ctx.fillStyle = '#5d4023';
  ctx.beginPath();
  ctx.ellipse(tree.x, tree.y + 8, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a6b46';
  ctx.beginPath();
  ctx.ellipse(tree.x, tree.y + 6, 8, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Little pips under a node showing how many hits it has left. */
function drawHits(ctx, x, y, hits, max) {
  if (hits >= max) return;
  ctx.fillStyle = 'rgba(12, 18, 26, 0.6)';
  ctx.fillRect(x - max * 5, y - 4, max * 10 + 4, 8);
  ctx.fillStyle = '#ffd23c';
  for (let i = 0; i < hits; i++) ctx.fillRect(x - max * 5 + 2 + i * 10, y - 2, 8, 4);
}

/** Lean shelters: a roof, two posts, and a bedroll inside. */
function drawShelters(ctx, world, dark) {
  for (const shelter of world.shelters) {
    ctx.fillStyle = '#4a3624';
    ctx.fillRect(shelter.x - 44, shelter.y - 26, 8, 52);
    ctx.fillRect(shelter.x + 36, shelter.y - 26, 8, 52);
    ctx.fillStyle = mixHex('#a8763e', '#5d4226', dark);
    ctx.beginPath();
    ctx.moveTo(shelter.x - 52, shelter.y - 20);
    ctx.lineTo(shelter.x, shelter.y - 52);
    ctx.lineTo(shelter.x + 52, shelter.y - 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(shelter.x - 30, shelter.y + 8, 60, 16);
    ctx.fillStyle = '#c65a7a';
    ctx.fillRect(shelter.x - 26, shelter.y + 10, 26, 10);
  }
}

/** Campfires: stone ring, logs, and a flame that breathes. */
function drawCampfires(ctx, world, dark) {
  for (const fire of world.campfires) {
    ctx.fillStyle = mixHex(PALETTE.rock, PALETTE.rockDark, dark);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d4023';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fire.x - 12, fire.y + 4);
    ctx.lineTo(fire.x + 12, fire.y - 4);
    ctx.moveTo(fire.x + 12, fire.y + 4);
    ctx.lineTo(fire.x - 12, fire.y - 4);
    ctx.stroke();
    if (!fire.lit) continue;
    const flicker = 1 + Math.sin(world.elapsed * 9 + fire.flicker) * 0.14;
    glow(ctx, fire.x, fire.y - 6, 74 * flicker, 'rgba(255, 210, 60, 0.5)', 'rgba(255, 122, 47, 0)');
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(fire.x - 11 * flicker, fire.y + 2);
    ctx.quadraticCurveTo(fire.x - 6, fire.y - 26 * flicker, fire.x, fire.y - 34 * flicker);
    ctx.quadraticCurveTo(fire.x + 6, fire.y - 26 * flicker, fire.x + 11 * flicker, fire.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.moveTo(fire.x - 6 * flicker, fire.y + 2);
    ctx.quadraticCurveTo(fire.x - 3, fire.y - 14 * flicker, fire.x, fire.y - 20 * flicker);
    ctx.quadraticCurveTo(fire.x + 3, fire.y - 14 * flicker, fire.x + 6 * flicker, fire.y + 2);
    ctx.closePath();
    ctx.fill();
  }
}

/** Ember deer: tan bodies, pale bellies, antlers on the bucks. */
function drawDeer(ctx, world) {
  for (const deer of world.deer) {
    const bob = deer.speed > 0 ? Math.sin(world.elapsed * 10) * 2 : 0;
    ctx.fillStyle = '#b98a5a';
    ctx.beginPath();
    ctx.ellipse(deer.x, deer.y + bob, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(deer.x + Math.cos(deer.angle) * 16, deer.y + Math.sin(deer.angle) * 10 + bob, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a6b46';
    ctx.lineWidth = 2;
    const hx = deer.x + Math.cos(deer.angle) * 16;
    const hy = deer.y + Math.sin(deer.angle) * 10 + bob;
    ctx.beginPath();
    ctx.moveTo(hx - 3, hy - 6);
    ctx.lineTo(hx - 6, hy - 14);
    ctx.moveTo(hx + 3, hy - 6);
    ctx.lineTo(hx + 6, hy - 14);
    ctx.stroke();
  }
}

/** Gloamings: dark wisps with violet eyes and a ragged trailing edge. */
function drawWisps(ctx, world) {
  for (const wisp of world.wisps) {
    const alpha = wisp.dying > 0 ? Math.max(0, wisp.dying / 0.7) : 1;
    const pulse = 1 + Math.sin(world.elapsed * 5 + wisp.wobble) * 0.12;
    ctx.save();
    ctx.globalAlpha = alpha;
    glow(ctx, wisp.x, wisp.y, 52 * pulse, 'rgba(179, 136, 255, 0.28)', 'rgba(179, 136, 255, 0)');
    ctx.fillStyle = wisp.flash > 0 ? '#5a3a8a' : PALETTE.wispBody;
    ctx.beginPath();
    ctx.arc(wisp.x, wisp.y, 15 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wisp.x - 10, wisp.y + 6);
    ctx.quadraticCurveTo(wisp.x - 4, wisp.y + 20 + Math.sin(world.elapsed * 6 + wisp.wobble) * 5, wisp.x + 2, wisp.y + 8);
    ctx.quadraticCurveTo(wisp.x + 8, wisp.y + 18, wisp.x + 12, wisp.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.wispEye;
    const lookX = Math.cos(wisp.angle) * 3;
    const lookY = Math.sin(wisp.angle) * 3;
    ctx.beginPath();
    ctx.arc(wisp.x - 5 + lookX, wisp.y - 3 + lookY, 2.6, 0, Math.PI * 2);
    ctx.arc(wisp.x + 5 + lookX, wisp.y - 3 + lookY, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** The warden: a hooded figure with a blue cloak, a lantern, and a spear when she carries one. */
function drawPlayer(ctx, game) {
  const { player, world } = game;
  const bob = player.moving ? Math.sin(world.elapsed * 11) * 2 : Math.sin(world.elapsed * 2) * 1;
  ctx.save();
  if (player.hurtFlash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(world.elapsed * 40);
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 14, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = PALETTE.playerCloak;
  ctx.beginPath();
  ctx.moveTo(player.x - 13, player.y + 12 + bob * 0.4);
  ctx.quadraticCurveTo(player.x - 15, player.y - 8, player.x, player.y - 14 + bob);
  ctx.quadraticCurveTo(player.x + 15, player.y - 8, player.x + 13, player.y + 12 + bob * 0.4);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = PALETTE.playerHood;
  ctx.beginPath();
  ctx.arc(player.x, player.y - 12 + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1a12';
  ctx.beginPath();
  ctx.arc(player.x + Math.cos(player.angle) * 3, player.y - 12 + bob + Math.sin(player.angle) * 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Spear in hand, or a gathering swing.
  if (player.hasSpear || player.attackSwing > 0) {
    const swing = player.attackSwing > 0 ? Math.sin(player.attackSwing * Math.PI) * 0.9 : 0;
    const a = player.angle - 0.5 + swing;
    const hx = player.x + Math.cos(a) * 12;
    const hy = player.y + Math.sin(a) * 12 + bob;
    ctx.strokeStyle = '#8a6b46';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx - Math.cos(a) * 16, hy - Math.sin(a) * 16);
    ctx.lineTo(hx + Math.cos(a) * 30, hy + Math.sin(a) * 30);
    ctx.stroke();
    ctx.fillStyle = '#d7dde3';
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(a) * 42, hy + Math.sin(a) * 42);
    ctx.lineTo(hx + Math.cos(a) * 30 - Math.sin(a) * 5, hy + Math.sin(a) * 30 + Math.cos(a) * 5);
    ctx.lineTo(hx + Math.cos(a) * 30 + Math.sin(a) * 5, hy + Math.sin(a) * 30 - Math.cos(a) * 5);
    ctx.closePath();
    ctx.fill();
  }
  // Torch glow in hand.
  if (player.hasTorch) {
    glow(ctx, player.x + 16, player.y - 4, 26, 'rgba(255, 190, 80, 0.5)', 'rgba(255, 190, 80, 0)');
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.arc(player.x + 16, player.y - 4, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gathering progress ring.
  if (player.gatherTarget !== null && player.gatherProgress > 0) {
    ctx.strokeStyle = 'rgba(244, 234, 210, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(player.x, player.y - 26, 12, -Math.PI / 2, -Math.PI / 2 + player.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Drifting ember motes, brighter after dark. */
function drawMotes(ctx, world, camera) {
  const dark = darknessAt(world.clock);
  for (const mote of world.motes) {
    if (mote.x < camera.x - 10 || mote.x > camera.x + VIEW.width + 10) continue;
    if (mote.y < camera.y - 10 || mote.y > camera.y + VIEW.height + 10) continue;
    const twinkle = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(world.elapsed * 2 + mote.phase));
    ctx.fillStyle = `rgba(255, 170, 80, ${(twinkle * (0.35 + dark * 0.65)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Rain streaks over the whole view, when the weather says so. */
function drawRain(ctx, world) {
  if (world.weather !== 'rain') return;
  ctx.strokeStyle = 'rgba(180, 205, 235, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const drop of world.rain) {
    ctx.moveTo(drop.x, drop.y);
    ctx.lineTo(drop.x - 4, drop.y + 16);
  }
  ctx.stroke();
}

/** The darkness overlay, with holes of light cut where fires burn. */
const lightCanvas = document.createElement('canvas');
function drawLighting(ctx, game, camera, dark) {
  if (dark <= 0.07) return;
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lctx = lightCanvas.getContext('2d');
  lctx.clearRect(0, 0, VIEW.width, VIEW.height);
  // Dawn and dusk warm the dark: a low sun tints the night amber.
  const phase = phaseAt(game.world.clock).name;
  let overlay = `rgba(6, 8, 24, ${dark.toFixed(3)})`;
  if (phase === 'dawn') overlay = `rgba(52, 26, 34, ${dark.toFixed(3)})`;
  if (phase === 'dusk') overlay = `rgba(48, 18, 44, ${dark.toFixed(3)})`;
  lctx.fillStyle = overlay;
  lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'destination-out';
  const punch = (wx, wy, radius, strength) => {
    const x = wx - camera.x;
    const y = wy - camera.y;
    if (x < -radius || x > VIEW.width + radius || y < -radius || y > VIEW.height + radius) return;
    const grad = lctx.createRadialGradient(x, y, 8, x, y, radius);
    grad.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lctx.fillStyle = grad;
    lctx.beginPath();
    lctx.arc(x, y, radius, 0, Math.PI * 2);
    lctx.fill();
  };
  const { world, player } = game;
  punch(player.x, player.y, lightRadius(player, world), 0.95);
  for (const fire of world.campfires) {
    if (fire.lit) punch(fire.x, fire.y, 200, 0.95);
  }
  for (const tree of world.trees) {
    if (tree.ember && tree.hits > 0) punch(tree.x, tree.y - 40, 46, 0.35);
  }
  ctx.drawImage(lightCanvas, 0, 0);
  // Stars prick through the dark.
  if (dark > 0.5) {
    ctx.fillStyle = `rgba(255, 255, 255, ${((dark - 0.5) * 0.9).toFixed(3)})`;
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173 + 41) % VIEW.width;
      const sy = (i * 311 + 97) % 200;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }
}

// ---------------------------------------------------------------- the HUD

/** A rounded panel. */
function panel(ctx, x, y, w, h, radius = 10) {
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 234, 210, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** A labelled bar: health, hunger, or a day's progress. */
function bar(ctx, x, y, w, h, fraction, fill, label, text) {
  panel(ctx, x - 6, y - 6, w + 12, h + 22, 8);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w * clamp(fraction, 0, 1)), h, 5);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + h + 10);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w, y + h + 10);
}

/** The whole HUD: bars, clock, inventory, hints and toasts. */
export function drawHUD(ctx, game) {
  const { player, world } = game;
  ctx.textBaseline = 'alphabetic';
  // Health and hunger, top left.
  bar(ctx, 18, 18, 220, 16, player.health / PLAYER.maxHealth, player.health < 30 ? PALETTE.hudBad : PALETTE.hudGood, 'HEALTH', `${Math.ceil(player.health)}`);
  bar(ctx, 18, 62, 220, 16, player.hunger / PLAYER.maxHunger, PALETTE.hudHunger, 'HUNGER', `${Math.ceil(player.hunger)}`);
  // Day and clock, top centre: the dial sits at the panel's right edge,
  // clear of the title, and the hint line sits below the panel.
  const phase = phaseAt(world.clock);
  panel(ctx, VIEW.width / 2 - 160, 12, 320, 44, 10);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${world.dayNumber} — ${phase.name.toUpperCase()}`, VIEW.width / 2 - 16, 31);
  drawClockDial(ctx, VIEW.width / 2 + 138, 34, world.clock);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `12px ${FONT}`;
  ctx.fillText(phase.name === 'night' ? 'The gloamings are out — stay near the fire!' : 'Gather by day. Build before dark.', VIEW.width / 2, 72);
  // Score, top right.
  panel(ctx, VIEW.width - 218, 12, 200, 44, 10);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 16px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${scoreOf(player)}`, VIEW.width - 30, 31);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `12px ${FONT}`;
  ctx.fillText(`wisps banished ${player.kills} · built ${player.crafted}`, VIEW.width - 30, 48);
  // Inventory, bottom centre.
  drawInventory(ctx, player);
  // Controls hint, bottom left.
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('WASD move · Shift sprint · E gather · Click attack · Q eat · C craft · M mute', 18, VIEW.height - 14);
  // Toasts, above the inventory.
  drawToasts(ctx, game);
  if (game.craftOpen) drawCraftPanel(ctx, game);
}

/** The sun-and-moon dial under the day line. */
function drawClockDial(ctx, cx, cy, clock) {
  const t = (clock % DAY.length) / DAY.length;
  const angle = -Math.PI / 2 + t * Math.PI * 2;
  ctx.strokeStyle = 'rgba(244, 234, 210, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.stroke();
  const sunX = cx + Math.cos(angle) * 10;
  const sunY = cy + Math.sin(angle) * 10;
  const isNight = phaseAt(clock).name === 'night';
  ctx.fillStyle = isNight ? '#cfd8ff' : '#ffd23c';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 4, 0, Math.PI * 2);
  ctx.fill();
}

/** A pocket's icon, drawn from shapes so it needs no emoji font. */
function drawItemIcon(ctx, key, cx, cy) {
  if (key === 'wood') {
    ctx.fillStyle = '#8a6b46';
    ctx.beginPath();
    ctx.roundRect(cx - 12, cy - 5, 24, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#c9a06b';
    ctx.beginPath();
    ctx.arc(cx + 12, cy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2c';
    ctx.beginPath();
    ctx.arc(cx + 12, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (key === 'stone') {
    ctx.fillStyle = '#9a9aa2';
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy + 8);
    ctx.lineTo(cx - 4, cy - 10);
    ctx.lineTo(cx + 8, cy - 8);
    ctx.lineTo(cx + 12, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy - 10);
    ctx.lineTo(cx + 3, cy - 9);
    ctx.lineTo(cx, cy - 1);
    ctx.closePath();
    ctx.fill();
    return;
  }
  if (key === 'berry') {
    ctx.fillStyle = PALETTE.berry;
    for (const [dx, dy] of [[-6, 3], [6, 3], [0, -6]]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.arc(cx - 7, cy + 1, 1.8, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (key === 'shard') {
    ctx.fillStyle = '#b388ff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 7, cy);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx - 7, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 3, cy);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 3, cy);
    ctx.closePath();
    ctx.fill();
    return;
  }
  // Stew: a bowl with steam.
  ctx.fillStyle = '#e8a34c';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 11, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 234, 210, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - 6);
  ctx.quadraticCurveTo(cx - 8, cy - 11, cx - 5, cy - 14);
  ctx.moveTo(cx + 4, cy - 6);
  ctx.quadraticCurveTo(cx + 7, cy - 11, cx + 4, cy - 14);
  ctx.stroke();
}

/** The inventory strip: five pockets with counts. */
function drawInventory(ctx, player) {
  const items = [
    { key: 'wood', label: 'Wood' },
    { key: 'stone', label: 'Stone' },
    { key: 'berry', label: 'Berry' },
    { key: 'shard', label: 'Shard' },
    { key: 'stew', label: 'Stew' },
  ];
  const slot = 64;
  const total = items.length * slot + (items.length - 1) * 8;
  let x = VIEW.width / 2 - total / 2;
  const y = VIEW.height - 84;
  items.forEach((item) => {
    panel(ctx, x, y, slot, slot, 10);
    drawItemIcon(ctx, item.key, x + slot / 2, y + 22);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(player.inventory[item.key] ?? 0), x + slot / 2, y + 52);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `11px ${FONT}`;
    ctx.fillText(item.label, x + slot / 2, y + 62);
    x += slot + 8;
  });
  // Carried gear, right of the pockets.
  const gx = VIEW.width / 2 + total / 2 + 16;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText(player.hasTorch ? '● Torch' : '○ Torch', gx, y + 26);
  ctx.fillText(player.hasSpear ? '● Spear' : '○ Spear', gx, y + 48);
}

/** Toast messages: pickups, crafts, warnings, fading as they age. */
function drawToasts(ctx, game) {
  let y = VIEW.height - 108;
  for (const toast of game.toasts) {
    const age = game.elapsed - toast.at;
    if (age > 3.2) continue;
    const alpha = age > 2.4 ? 1 - (age - 2.4) / 0.8 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold 14px ${FONT}`;
    const w = ctx.measureText(toast.text).width + 24;
    panel(ctx, VIEW.width / 2 - w / 2, y - 18, w, 26, 8);
    ctx.fillStyle = toast.good ? PALETTE.hudGood : PALETTE.hudText;
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, VIEW.width / 2, y + 1);
    ctx.restore();
    y -= 32;
  }
}

/** The crafting panel: every recipe, its cost, and whether it is affordable. */
function drawCraftPanel(ctx, game) {
  const { player } = game;
  const w = 460;
  const h = 66 + RECIPE_ORDER.length * 46;
  const x = VIEW.width / 2 - w / 2;
  const y = VIEW.height / 2 - h / 2;
  panel(ctx, x, y, w, h, 14);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 18px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText('CRAFT — press 1-5, or click a row', VIEW.width / 2, y + 30);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.fillText('Campfires and shelters are built beside you. Stew goes in your pocket.', VIEW.width / 2, y + 50);
  RECIPE_ORDER.forEach((key, i) => {
    const recipe = RECIPES[key];
    const rowY = y + 62 + i * 46;
    const affordable = canCraft(player, key);
    ctx.fillStyle = affordable ? 'rgba(125, 220, 125, 0.14)' : 'rgba(255, 255, 255, 0.04)';
    ctx.beginPath();
    ctx.roundRect(x + 12, rowY, w - 24, 40, 8);
    ctx.fill();
    ctx.fillStyle = affordable ? PALETTE.hudText : PALETTE.hudMuted;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}  ${recipe.name}`, x + 24, rowY + 17);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(recipe.desc, x + 24, rowY + 33);
    ctx.textAlign = 'right';
    ctx.fillStyle = affordable ? PALETTE.hudGood : PALETTE.hudBad;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(costLine(key), x + w - 24, rowY + 25);
  });
  game.craftRows = RECIPE_ORDER.map((key, i) => ({ key, x: x + 12, y: y + 62 + i * 46, w: w - 24, h: 40 }));
}

// ---------------------------------------------------------------- screens

/** The title screen, drawn over a dimmed world. */
export function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23c';
  ctx.font = `bold 64px ${FONT_DISPLAY}`;
  ctx.fillText('EMBERFALL VALE', VIEW.width / 2, 190);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `22px ${FONT}`;
  ctx.fillText('A survival tale of fire, hunger and the things that hunt at night.', VIEW.width / 2, 232);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `16px ${FONT}`;
  const lines = [
    'Gather emberwood, stone and glowberries by day.',
    'Craft a campfire, a torch, a spear and a shelter before dark.',
    'When night falls the gloamings come — their shards feed your torch.',
    'Eat to stay alive. Survive as many days as you can.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 292 + i * 28));
  ctx.fillStyle = '#ffd23c';
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('Click or press Enter to begin', VIEW.width / 2, 470);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `14px ${FONT}`;
  ctx.fillText('WASD move · Shift sprint · E gather · Click attack · Q eat · C craft', VIEW.width / 2, 506);
  if (game.best > 0) {
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(`Best run: ${game.best} days`, VIEW.width / 2, 546);
  }
}

/** The pause screen. */
export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6, 10, 18, 0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `bold 44px ${FONT_DISPLAY}`;
  ctx.fillText('PAUSED', VIEW.width / 2, 330);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.fillText('Press P or Esc to carry on · R to start over', VIEW.width / 2, 372);
}

/** The game-over screen, with the run's story in numbers. */
export function drawGameOver(ctx, game) {
  const { player } = game;
  ctx.fillStyle = 'rgba(10, 4, 12, 0.78)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b5e';
  ctx.font = `bold 52px ${FONT_DISPLAY}`;
  ctx.fillText('THE VALE CLAIMS YOU', VIEW.width / 2, 210);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `22px ${FONT}`;
  ctx.fillText(`You survived ${player.daysSurvived} day${player.daysSurvived === 1 ? '' : 's'} — score ${scoreOf(player)}`, VIEW.width / 2, 258);
  ctx.fillStyle = PALETTE.hudMuted;
  ctx.font = `17px ${FONT}`;
  const lines = [
    `Gathered ${player.gathered} things · built ${player.crafted} things · banished ${player.kills} gloamings`,
    player.daysSurvived >= 3 ? 'The vale remembers your fires. Come back stronger.' : 'Tip: build a campfire before the first night — wisps fear its light.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 306 + i * 30));
  ctx.fillStyle = '#ffd23c';
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('Press R to try again', VIEW.width / 2, 420);
}
