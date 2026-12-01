// The vale itself: its terrain, its resource nodes, its placed builds,
// the day-night clock and the weather. Everything the player walks on
// and gathers from lives here, grown from one seed.

import { DAY, NODE, PALETTE, WORLD } from './config.js';
import { clamp, distance, hashSeed, makeRandom, randInt, randRange } from './random.js';

/** The phases of one day, in order, with their lengths in seconds. */
export const PHASES = [
  { name: 'dawn', length: DAY.dawn },
  { name: 'day', length: DAY.day },
  { name: 'dusk', length: DAY.dusk },
  { name: 'night', length: DAY.night },
];

/** Which phase the clock is in, and how far through it (0..1). */
export function phaseAt(clock) {
  let t = clock % DAY.length;
  for (const phase of PHASES) {
    if (t < phase.length) return { name: phase.name, progress: t / phase.length };
    t -= phase.length;
  }
  return { name: 'day', progress: 0 };
}

/** 0 = high noon, 1 = deep night: how dark the world is right now. */
export function darknessAt(clock) {
  const { name, progress } = phaseAt(clock);
  if (name === 'day') return 0.06;
  if (name === 'night') return 0.86;
  if (name === 'dawn') return 0.86 - 0.8 * progress;
  return 0.06 + 0.8 * progress; // dusk
}

/** The sky colour overhead, blended through the phases. */
export function skyAt(clock) {
  const { name, progress } = phaseAt(clock);
  const mix = (a, b, t) => {
    const pa = parseInt(a.slice(1), 16);
    const pb = parseInt(b.slice(1), 16);
    const r = Math.round(lerpChannel((pa >> 16) & 255, (pb >> 16) & 255, t));
    const g = Math.round(lerpChannel((pa >> 8) & 255, (pb >> 8) & 255, t));
    const bch = Math.round(lerpChannel(pa & 255, pb & 255, t));
    return `rgb(${r},${g},${bch})`;
  };
  const lerpChannel = (x, y, t) => x + (y - x) * t;
  if (name === 'day') return PALETTE.skyDay;
  if (name === 'night') return PALETTE.skyNight;
  if (name === 'dawn') return mix(PALETTE.skyNight, PALETTE.skyDay, progress);
  return mix(PALETTE.skyDay, PALETTE.skyNight, progress);
}

/** A fresh, empty world: nodes, builds, wisps, particles and the clock. */
export function createWorld(seed) {
  return {
    seed,
    clock: DAY.dawn + DAY.day * 0.25,
    dayNumber: 1,
    trees: [],
    rocks: [],
    bushes: [],
    ponds: [],
    flowers: [],
    campfires: [],
    shelters: [],
    wisps: [],
    deer: [],
    motes: [],
    rain: [],
    weather: 'clear',
    weatherTimer: 40,
    elapsed: 0,
  };
}

/** Grow the vale from its seed: ponds first, then nodes kept clear of them. */
export function generateWorld(world) {
  const random = makeRandom(hashSeed(`emberfall-${world.seed}`));
  const margin = 90;
  const clearOfPonds = (x, y, pad) => world.ponds.every((p) => distance(x, y, p.x, p.y) > p.r + pad);
  for (let i = 0; i < WORLD.ponds; i++) {
    world.ponds.push({
      x: randRange(random, 320, WORLD.width - 320),
      y: randRange(random, 300, WORLD.height - 300),
      r: randRange(random, 110, 170),
    });
  }
  const scatter = (count, pad) => {
    const spots = [];
    let guard = 0;
    while (spots.length < count && guard < count * 40) {
      guard++;
      const x = randRange(random, margin, WORLD.width - margin);
      const y = randRange(random, margin, WORLD.height - margin);
      if (!clearOfPonds(x, y, pad)) continue;
      if (spots.some((s) => distance(x, y, s.x, s.y) < 110)) continue;
      spots.push({ x, y });
    }
    return spots;
  };
  for (const s of scatter(WORLD.trees, 70)) {
    world.trees.push({ x: s.x, y: s.y, kind: 'tree', hits: NODE.tree.hits, maxHits: NODE.tree.hits, sway: random() * Math.PI * 2, ember: random() < 0.55 });
  }
  for (const s of scatter(WORLD.rocks, 60)) {
    world.rocks.push({ x: s.x, y: s.y, kind: 'rock', hits: NODE.rock.hits, maxHits: NODE.rock.hits, size: randRange(random, 16, 26) });
  }
  for (const s of scatter(WORLD.bushes, 60)) {
    world.bushes.push({ x: s.x, y: s.y, kind: 'bush', hits: NODE.bush.hits, maxHits: NODE.bush.hits, berries: randInt(random, 4, 7) });
  }
  for (let i = 0; i < 90; i++) {
    const x = randRange(random, 40, WORLD.width - 40);
    const y = randRange(random, 40, WORLD.height - 40);
    if (clearOfPonds(x, y, 20)) world.flowers.push({ x, y, hue: pickHue(random), phase: random() * Math.PI * 2 });
  }
  for (let i = 0; i < 70; i++) {
    world.motes.push({ x: randRange(random, 0, WORLD.width), y: randRange(random, 0, WORLD.height), speed: randRange(random, 8, 26), size: randRange(random, 1.5, 3.5), phase: random() * Math.PI * 2 });
  }
  return world;
}

function pickHue(random) {
  const hues = ['#e8a0c8', '#f2d06b', '#9ec8f2', '#f28a6b'];
  return hues[Math.floor(random() * hues.length)];
}

/** Every resource node, for gathering and drawing. */
export function allNodes(world) {
  return [...world.trees, ...world.rocks, ...world.bushes];
}

/** The nearest living node within reach of a point, or null. */
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestDistance = range;
  for (const node of allNodes(world)) {
    if (node.hits <= 0) continue;
    const d = distance(x, y, node.x, node.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = node;
    }
  }
  return best;
}

/** Chop, mine or pick a node: one hit, and the yields when it breaks. */
export function hitNode(world, node) {
  node.hits -= 1;
  if (node.hits > 0) return {};
  const yields = { ...(NODE[node.kind]?.yields ?? {}) };
  node.respawnIn = NODE[node.kind]?.respawn ?? 90;
  return yields;
}

/** Bring dead nodes back after their rest, one tick at a time. */
export function regrowNodes(world, dt) {
  for (const node of allNodes(world)) {
    if (node.hits <= 0 && node.respawnIn !== undefined) {
      node.respawnIn -= dt;
      if (node.respawnIn <= 0) {
        node.hits = node.maxHits;
        node.respawnIn = undefined;
      }
    }
  }
}

/** Is a point inside any pond? */
export function inPond(world, x, y) {
  return world.ponds.some((p) => distance(x, y, p.x, p.y) < p.r - 8);
}

/** Clamp a point inside the vale, and out of the ponds. */
export function clampToWorld(world, x, y, radius) {
  let nx = clamp(x, radius + 8, WORLD.width - radius - 8);
  let ny = clamp(y, radius + 8, WORLD.height - radius - 8);
  for (const pond of world.ponds) {
    const d = distance(nx, ny, pond.x, pond.y);
    if (d < pond.r + radius) {
      const push = (pond.r + radius - d) / (d || 1);
      nx += (nx - pond.x) * push;
      ny += (ny - pond.y) * push;
    }
  }
  return { x: nx, y: ny };
}

/** The nearest lit campfire to a point, and how far, or null. */
export function nearestCampfire(world, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const fire of world.campfires) {
    if (!fire.lit) continue;
    const d = distance(x, y, fire.x, fire.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = fire;
    }
  }
  return best === null ? null : { fire: best, distance: bestDistance };
}

/** Is a point inside a shelter's walls? */
export function insideShelter(world, x, y) {
  return world.shelters.some((s) => Math.abs(x - s.x) < 52 && Math.abs(y - s.y) < 40);
}

/** Roll the weather forward: clear skies, drifting embers, or rain. */
export function updateWeather(world, dt) {
  world.weatherTimer -= dt;
  if (world.weatherTimer <= 0) {
    const roll = Math.random();
    world.weather = roll < 0.55 ? 'clear' : roll < 0.8 ? 'embers' : 'rain';
    world.weatherTimer = 25 + Math.random() * 35;
    if (world.weather === 'rain') {
      world.rain = [];
      for (let i = 0; i < 90; i++) world.rain.push({ x: Math.random() * 1280, y: Math.random() * 720, speed: 520 + Math.random() * 220 });
    }
  }
  for (const mote of world.motes) {
    mote.y -= mote.speed * dt;
    mote.x += Math.sin(world.elapsed * 0.6 + mote.phase) * 12 * dt;
    if (mote.y < -10) {
      mote.y = WORLD.height + 10;
      mote.x = Math.random() * WORLD.width;
    }
  }
}
