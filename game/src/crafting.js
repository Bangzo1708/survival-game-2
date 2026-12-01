// Crafting and building: the recipes, what they cost, and what placing
// a campfire or a shelter does to the world.

import { RECIPES } from './config.js';
import { itemCount, spendItems } from './player.js';

/** Every recipe, in the order the crafting panel shows them. */
export const RECIPE_ORDER = ['campfire', 'torch', 'spear', 'shelter', 'stew'];

/** Whether the warden can afford a recipe right now. */
export function canCraft(player, key) {
  const recipe = RECIPES[key];
  if (recipe === undefined) return false;
  if (key === 'torch' && player.hasTorch) return false;
  if (key === 'spear' && player.hasSpear) return false;
  return Object.entries(recipe.cost).every(([item, amount]) => itemCount(player, item) >= amount);
}

/** A recipe's cost as a short line: "5 wood · 3 stone". */
export function costLine(key) {
  const recipe = RECIPES[key];
  return Object.entries(recipe.cost).map(([item, amount]) => `${amount} ${item}`).join(' · ');
}

/**
 * Craft a recipe: spend its cost and apply it. Campfires and shelters are
 * placed in the world; the torch and spear are carried; stew is eaten
 * at once or pocketed when the warden is already full.
 */
export function craft(player, world, key) {
  const recipe = RECIPES[key];
  if (recipe === undefined || !canCraft(player, key)) return null;
  if (!spendItems(player, recipe.cost)) return null;
  player.crafted += 1;
  if (key === 'campfire') {
    const fire = { x: player.x + Math.cos(player.angle) * 56, y: player.y + Math.sin(player.angle) * 56, lit: true, flicker: Math.random() * 10 };
    world.campfires.push(fire);
    return { key, placed: fire };
  }
  if (key === 'shelter') {
    const shelter = { x: player.x + Math.cos(player.angle) * 70, y: player.y + Math.sin(player.angle) * 70 };
    world.shelters.push(shelter);
    return { key, placed: shelter };
  }
  if (key === 'torch') {
    player.hasTorch = true;
    return { key };
  }
  if (key === 'spear') {
    player.hasSpear = true;
    return { key };
  }
  if (key === 'stew') {
    player.inventory.stew = (player.inventory.stew ?? 0) + 1;
    return { key };
  }
  return { key };
}

/** Rain puts campfires out; a warden can relight one with a click. */
export function douseFires(world) {
  for (const fire of world.campfires) fire.lit = false;
}

/** Relight a campfire beside the warden, for 1 wood. */
export function relightFire(player, world) {
  const near = world.campfires.find((f) => !f.lit && Math.hypot(f.x - player.x, f.y - player.y) < 90);
  if (near === undefined || (player.inventory.wood ?? 0) < 1) return false;
  player.inventory.wood -= 1;
  near.lit = true;
  return true;
}
