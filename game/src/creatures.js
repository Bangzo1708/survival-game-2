// The vale's creatures: gloamings, the shadow wisps that hunt by night,
// and ember deer, harmless grazers that flee from footsteps.

import { DEER, WISP } from './config.js';
import { clamp, distance, randRange } from './random.js';
import { nearestCampfire } from './world.js';

/** A fresh gloaming, born at the dark edge of the vale. */
export function spawnWisp(world, x, y) {
  const wisp = {
    x, y,
    health: WISP.health,
    angle: 0,
    wobble: Math.random() * Math.PI * 2,
    speed: WISP.speed,
    flash: 0,
    dying: 0,
  };
  world.wisps.push(wisp);
  return wisp;
}

/** How many wisps tonight may hold, growing with each day survived. */
export function wispBudget(dayNumber) {
  return Math.min(WISP.maxCount, WISP.baseCount + (dayNumber - 1) * WISP.perDay);
}

/** Birth new wisps at night, just out of sight of the warden. */
export function spawnTick(world, player, dt, isNight) {
  if (!isNight) return;
  const budget = wispBudget(world.dayNumber);
  if (world.wisps.length >= budget) return;
  world.spawnTimer = (world.spawnTimer ?? 2) - dt;
  if (world.spawnTimer > 0) return;
  world.spawnTimer = 3.5;
  const angle = Math.random() * Math.PI * 2;
  const radius = 620 + Math.random() * 160;
  const x = clamp(player.x + Math.cos(angle) * radius, 40, 2520);
  const y = clamp(player.y + Math.sin(angle) * radius, 40, 1760);
  spawnWisp(world, x, y);
}

/** One wisp's hunt: drift toward the warden, shun the campfire's light,
 *  and lunge in dashes that carry it into spear range. */
export function updateWisps(world, player, dt, isNight) {
  const speed = isNight ? WISP.speedNight : WISP.speed;
  for (const wisp of world.wisps) {
    if (wisp.dying > 0) {
      wisp.dying -= dt;
      continue;
    }
    wisp.flash = Math.max(0, wisp.flash - dt);
    wisp.wobble += dt * 2.4;
    wisp.lungeTimer = (wisp.lungeTimer ?? 2 + Math.random() * 2.5) - dt;
    if (wisp.lungeTimer <= 0) {
      wisp.lunging = 0.8;
      wisp.lungeTimer = 2.5 + Math.random() * 2;
    }
    const d = distance(wisp.x, wisp.y, player.x, player.y);
    let tx = player.x;
    let ty = player.y;
    // A lit campfire pushes wisps back: they circle its edge instead —
    // except mid-lunge, when they dash straight through the light.
    const fire = nearestCampfire(world, wisp.x, wisp.y);
    if (wisp.lunging > 0) {
      wisp.lunging -= dt;
    } else if (fire !== null && fire.distance < WISP.fireRepel + 60) {
      const away = Math.atan2(wisp.y - fire.fire.y, wisp.x - fire.fire.x);
      tx = wisp.x + Math.cos(away) * 120;
      ty = wisp.y + Math.sin(away) * 120;
    }
    const angle = Math.atan2(ty - wisp.y, tx - wisp.x);
    const wobbleX = Math.cos(wisp.wobble) * 26;
    const wobbleY = Math.sin(wisp.wobble * 1.3) * 26;
    const step = speed * (wisp.lunging > 0 ? 1.9 : 1) * dt;
    const total = Math.max(1, distance(wisp.x, wisp.y, tx + wobbleX, ty + wobbleY));
    wisp.x += ((tx + wobbleX - wisp.x) / total) * step;
    wisp.y += ((ty + wobbleY - wisp.y) / total) * step;
    wisp.angle = angle;
    wisp.x = clamp(wisp.x, 24, 2536);
    wisp.y = clamp(wisp.y, 24, 1776);
    wisp.touching = d < WISP.radius + 16;
  }
  // The sun banishes what the night made: wisps fade at dawn.
  if (!isNight) {
    for (const wisp of world.wisps) {
      if (wisp.dying <= 0) wisp.dying = 0.6;
    }
  }
  // A wisp leaves once its death fade finishes; a living one never does.
  world.wisps = world.wisps.filter((w) => w.health > 0 || w.dying > 0);
}

/** The spear's swing: wisps caught in the arc take damage and drop shards. */
export function strikeWisps(world, player, damage) {
  const range = 74 + (player.hasSpear ? 26 : 0);
  const arc = 1.9;
  let hits = 0;
  for (const wisp of world.wisps) {
    if (wisp.dying > 0) continue;
    const d = distance(player.x, player.y, wisp.x, wisp.y);
    if (d > range + WISP.radius) continue;
    let diff = Math.atan2(wisp.y - player.y, wisp.x - player.x) - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > arc / 2) continue;
    wisp.health -= damage;
    wisp.flash = 0.25;
    // Knock the wisp back from the blow.
    wisp.x += Math.cos(player.angle) * 26;
    wisp.y += Math.sin(player.angle) * 26;
    hits++;
    if (wisp.health <= 0) {
      wisp.dying = 0.7;
      player.kills += 1;
      player.inventory.shard = (player.inventory.shard ?? 0) + WISP.shardDrop;
    }
  }
  return hits;
}

/** A fresh deer, grazing somewhere quiet. */
export function spawnDeer(world) {
  for (let i = 0; i < DEER.count; i++) {
    world.deer.push({
      x: randRange(Math.random, 200, 2360),
      y: randRange(Math.random, 200, 1600),
      angle: Math.random() * Math.PI * 2,
      graze: Math.random() * 4,
      speed: 0,
    });
  }
}

/** Deer graze, wander, and bolt when the warden comes close. */
export function updateDeer(world, player, dt) {
  for (const deer of world.deer) {
    deer.graze -= dt;
    const d = distance(deer.x, deer.y, player.x, player.y);
    if (d < 130) {
      deer.angle = Math.atan2(deer.y - player.y, deer.x - player.x);
      deer.speed = DEER.speed;
    } else if (deer.graze <= 0) {
      deer.angle = Math.random() * Math.PI * 2;
      deer.speed = 34;
      deer.graze = 2 + Math.random() * 4;
    } else {
      deer.speed = 0;
    }
    deer.x = clamp(deer.x + Math.cos(deer.angle) * deer.speed * dt, 30, 2530);
    deer.y = clamp(deer.y + Math.sin(deer.angle) * deer.speed * dt, 30, 1770);
  }
}
