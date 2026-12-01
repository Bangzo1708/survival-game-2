// EMBERFALL VALE — every tuning number and colour in one place.
// The game draws a fixed 1280x720 logical view; a camera follows the
// warden through a larger world, so no rule below depends on the screen.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day: dawn, day, dusk and night, in seconds. */
export const DAY = {
  length: 180,
  dawn: 12,
  day: 104,
  dusk: 12,
  night: 52,
};

/** The world the warden walks: bigger than the view, so the camera matters. */
export const WORLD = { width: 2560, height: 1800, trees: 54, rocks: 34, bushes: 30, ponds: 3 };

export const PLAYER = {
  radius: 16,
  speed: 235,
  sprint: 330,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second while walking; sprinting costs double. */
  hungerDrain: 0.55,
  /** Health lost per second while starving. */
  starveDamage: 2.2,
  /** Health regained per second beside a lit campfire. */
  firesideHeal: 1.6,
  /** Health regained per second inside a shelter at night. */
  shelterHeal: 2.5,
  gatherRange: 84,
  gatherTime: 0.45,
  attackRange: 74,
  attackArc: 1.9,
  attackCooldown: 0.42,
  spearDamage: 34,
  fistDamage: 14,
  hurtCooldown: 1.1,
};

/** What a resource node gives, and how many hits it takes. */
export const NODE = {
  tree: { hits: 3, yields: { wood: 2 }, respawn: 90 },
  rock: { hits: 3, yields: { stone: 2 }, respawn: 120 },
  bush: { hits: 2, yields: { berry: 3 }, respawn: 70 },
};

export const WISP = {
  radius: 15,
  speed: 148,
  speedNight: 155,
  health: 40,
  touchDamage: 9,
  /** How many wisps the night may hold at once, per day survived. */
  baseCount: 3,
  perDay: 2,
  maxCount: 14,
  /** Wisps will not cross this far into a campfire's light. */
  fireRepel: 100,
  shardDrop: 1,
};

export const DEER = { radius: 14, speed: 120, count: 5 };

/** Crafting recipes: what each build costs and what it does. */
export const RECIPES = {
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, light: 190, desc: 'Warm light. Wisps keep their distance.' },
  torch: { name: 'Ember Torch', cost: { wood: 2, shard: 1 }, light: 130, desc: 'Carry light with you into the dark.' },
  spear: { name: 'Ash Spear', cost: { wood: 3, stone: 2 }, desc: 'Long reach, heavy hits. Wisps fall faster.' },
  shelter: { name: 'Lean Shelter', cost: { wood: 8, stone: 4 }, desc: 'Rest inside to mend wounds through the night.' },
  stew: { name: 'Berry Stew', cost: { berry: 3, wood: 1 }, hunger: 45, desc: 'A warm meal. Restores 45 hunger.' },
};

export const PALETTE = {
  grassDay: '#5d8a4a',
  grassNight: '#1d2f22',
  dirt: '#8a6b46',
  dirtNight: '#3a2f24',
  waterDay: '#3f7fae',
  waterNight: '#14283d',
  treeTrunk: '#6b4a2c',
  treeLeaf: '#2f7a3d',
  treeEmber: '#ff9a3c',
  rock: '#8d8d94',
  rockDark: '#5c5c64',
  berry: '#c65df0',
  playerCloak: '#2b6cb0',
  playerHood: '#f2c94c',
  wispBody: '#1a1030',
  wispEye: '#b388ff',
  fireCore: '#ffd23c',
  fireMid: '#ff7a2f',
  fireEdge: '#e5534b',
  hudPanel: 'rgba(12, 18, 26, 0.78)',
  hudText: '#f4ead2',
  hudMuted: '#b8a888',
  hudGood: '#7ddc7d',
  hudBad: '#ff6b5e',
  hudHunger: '#ffb347',
  skyDawn: '#e8905a',
  skyDay: '#7ec8e3',
  skyDusk: '#c65a7a',
  skyNight: '#0b1026',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall-vale.best';
