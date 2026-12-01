// The warden: where she stands, what she carries, what she eats, and
// what she swings. Movement, hunger, health and the inventory live here.

import { PLAYER, WORLD } from './config.js';
import { clamp, distance } from './random.js';
import { clampToWorld, hitNode, inPond, nearestCampfire, nearestNode, insideShelter } from './world.js';

/** A fresh warden, standing at the vale's heart with empty pockets. */
export function createPlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    angle: -Math.PI / 2,
    moving: false,
    sprinting: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    inventory: { wood: 0, stone: 0, berry: 0, shard: 0, stew: 0 },
    hasTorch: false,
    hasSpear: false,
    gatherTarget: null,
    gatherProgress: 0,
    attackCooldown: 0,
    attackSwing: 0,
    hurtCooldown: 0,
    hurtFlash: 0,
    steps: 0,
    kills: 0,
    gathered: 0,
    crafted: 0,
    daysSurvived: 0,
  };
}

/** How many of an item the warden carries (0 when she has none). */
export function itemCount(player, item) {
  return player.inventory[item] ?? 0;
}

/** Add items to the pockets; returns what was actually added. */
export function giveItems(player, yields) {
  for (const [item, amount] of Object.entries(yields)) {
    player.inventory[item] = (player.inventory[item] ?? 0) + amount;
    player.gathered += amount;
  }
}

/** Spend items from the pockets; false when she cannot afford it. */
export function spendItems(player, cost) {
  for (const [item, amount] of Object.entries(cost)) {
    if ((player.inventory[item] ?? 0) < amount) return false;
  }
  for (const [item, amount] of Object.entries(cost)) {
    player.inventory[item] -= amount;
  }
  return true;
}

/** Eat one berry, or a stew when she has one: the hunger's answer. */
export function eatFood(player) {
  if (player.inventory.stew > 0) {
    player.inventory.stew -= 1;
    player.hunger = clamp(player.hunger + 45, 0, PLAYER.maxHunger);
    return 'stew';
  }
  if (player.inventory.berry > 0) {
    player.inventory.berry -= 1;
    player.hunger = clamp(player.hunger + 12, 0, PLAYER.maxHunger);
    return 'berry';
  }
  return null;
}

/** Walk the warden: keys steer, sprinting costs hunger, ponds block. */
export function movePlayer(player, world, input, dt) {
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  player.moving = dx !== 0 || dy !== 0;
  if (!player.moving) {
    player.sprinting = false;
    return;
  }
  const length = Math.sqrt(dx * dx + dy * dy);
  dx /= length;
  dy /= length;
  player.sprinting = input.sprint && player.hunger > 5;
  const speed = player.sprinting ? PLAYER.sprint : PLAYER.speed;
  const tryMove = (nx, ny) => {
    const clamped = clampToWorld(world, nx, ny, PLAYER.radius);
    return inPond(world, clamped.x, clamped.y) ? null : clamped;
  };
  const both = tryMove(player.x + dx * speed * dt, player.y + dy * speed * dt);
  if (both !== null) {
    player.x = both.x;
    player.y = both.y;
  } else {
    // Slide along the pond's edge instead of stopping dead.
    const slideX = tryMove(player.x + dx * speed * dt, player.y);
    const slideY = tryMove(player.x, player.y + dy * speed * dt);
    if (slideX !== null) player.x = slideX.x;
    else if (slideY !== null) player.y = slideY.y;
  }
  player.angle = Math.atan2(dy, dx);
  player.steps += speed * dt;
}

/** Hold the gather key beside a node: fill the progress bar, then harvest. */
export function gatherTick(player, world, dt, holding) {
  if (!holding) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return null;
  }
  const node = nearestNode(world, player.x, player.y, PLAYER.gatherRange + 30);
  if (node === null) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return null;
  }
  if (player.gatherTarget !== node) {
    player.gatherTarget = node;
    player.gatherProgress = 0;
  }
  player.angle = Math.atan2(node.y - player.y, node.x - player.x);
  player.gatherProgress += dt / PLAYER.gatherTime;
  if (player.gatherProgress >= 1) {
    player.gatherProgress = 0;
    const yields = hitNode(world, node);
    if (Object.keys(yields).length > 0) giveItems(player, yields);
    return { node, yields };
  }
  return null;
}

/** Swing the spear (or fists) toward the mouse: returns the swing's arc. */
export function attackTick(player, dt, pressed) {
  player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  player.attackSwing = Math.max(0, player.attackSwing - dt * 3.2);
  if (!pressed || player.attackCooldown > 0) return false;
  player.attackCooldown = PLAYER.attackCooldown;
  player.attackSwing = 1;
  return true;
}

/** A wisp's touch: lose health, with a short grace after each hit. */
export function hurtPlayer(player, damage) {
  if (player.hurtCooldown > 0 || player.health <= 0) return false;
  player.health = Math.max(0, player.health - damage);
  player.hurtCooldown = PLAYER.hurtCooldown;
  player.hurtFlash = 0.35;
  return true;
}

/** Hunger, starving and healing, ticked every frame. */
export function vitalsTick(player, world, dt, isNight) {
  player.hurtCooldown = Math.max(0, player.hurtCooldown - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  const drain = PLAYER.hungerDrain * (player.sprinting ? 2 : 1) * (isNight ? 1.25 : 1);
  player.hunger = Math.max(0, player.hunger - drain * dt);
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - PLAYER.starveDamage * dt);
  }
  const nearFire = nearestCampfire(world, player.x, player.y);
  if (nearFire !== null && nearFire.distance < 170) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.firesideHeal * dt);
  }
  if (isNight && insideShelter(world, player.x, player.y)) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.shelterHeal * dt);
  }
  if (player.hunger > 70 && player.health > 0 && player.health < PLAYER.maxHealth) {
    player.health = Math.min(PLAYER.maxHealth, player.health + 0.4 * dt);
  }
}

/** The warden's light radius: torch, campfire glow, or bare hands at night. */
export function lightRadius(player, world) {
  let radius = 90;
  if (player.hasTorch) radius = 165;
  const nearFire = nearestCampfire(world, player.x, player.y);
  if (nearFire !== null && nearFire.distance < 260) radius = Math.max(radius, 210);
  return radius;
}

/** Score: days lived, wisps banished, things gathered and built. */
export function scoreOf(player) {
  return player.daysSurvived * 100 + player.kills * 25 + player.gathered * 2 + player.crafted * 15;
}
