// EMBERFALL — tuning constants. One place for every number the game balances on,
// so a playtest can retune the feel without touching the simulation.
export const VIEW = { width: 1280, height: 800 };
export const WORLD = { width: 2560, height: 1920, tile: 64 };

export const STEP = 1 / 60;

// A full day is 75 s of light, a full night 45 s of dark. Five days to win.
export const DAY_SECONDS = 75;
export const NIGHT_SECONDS = 45;
export const CYCLE_SECONDS = DAY_SECONDS + NIGHT_SECONDS;
export const DAYS_TO_WIN = 5;

// Day fraction: 0 = dawn, 0.625 = dusk, 1 = next dawn.
export const DAY_FRACTION = DAY_SECONDS / CYCLE_SECONDS;

export const PLAYER = {
  radius: 20,
  walkSpeed: 210,
  sprintSpeed: 305,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger drains fully in about 160 s; a berry is worth 25, meat 40.
  hungerPerSecond: 100 / 160,
  starveHealthPerSecond: 2.5,
  sprintHungerPerSecond: 100 / 240,
  // Axe: reach in pixels, damage, swing length and cooldown in seconds.
  reach: 96,
  swingDamage: 25,
  swingSeconds: 0.32,
  swingCooldown: 0.42,
  // Standing by a lit campfire slowly warms the survivor back up.
  firesideHealPerSecond: 1.6,
  firesideRadius: 170,
};

export const NODE = {
  tree: { radius: 30, hits: 3, yield: { wood: 3 }, regrowSeconds: 0 },
  rock: { radius: 28, hits: 3, yield: { stone: 3 }, regrowSeconds: 0 },
  bush: { radius: 24, hits: 1, yield: { berry: 3 }, regrowSeconds: 45 },
};

export const BUILD = {
  campfire: { wood: 4, stone: 2, radius: 26, lightRadius: 260, wolfKeepOut: 150 },
  torch: { wood: 2, stone: 0, radius: 12, lightRadius: 170, wolfKeepOut: 0 },
  wall: { wood: 3, stone: 0, radius: 0, half: 30 },
};
export const BUILD_ORDER = ['campfire', 'torch', 'wall'];

export const WOLF = {
  radius: 22,
  maxHealth: 50,
  walkSpeed: 165,
  chaseSpeed: 235,
  biteDamage: 12,
  biteCooldown: 1.1,
  senseRadius: 560,
  attackRadius: 40,
  // One extra wolf hunts each night, up to this many at once.
  baseNightCount: 2,
  maxNightCount: 7,
};

export const FOOD = { berry: 25, meat: 40 };

export const WEATHER = {
  // Chance a day turns rainy, and how long the rain lasts.
  rainChance: 0.35,
  rainMinSeconds: 25,
  rainMaxSeconds: 55,
};

export const BEST_KEY = 'emberfall.best.days';
