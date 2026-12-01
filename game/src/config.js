// Lanternfall — tuning, colours and layout for the whole game.
// One place for every number the world, renderer and autopilot share.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// The world is bigger than the screen; the camera follows the player.
export const WORLD_W = 2600;
export const WORLD_H = 1800;

// A day lasts 80 s: morning 0-45 s, dusk 45-55 s, night 55-80 s.
export const DAY_LEN = 80;
export const DUSK_START = 45;
export const NIGHT_START = 55;
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 185,
  maxHp: 100,
  maxHunger: 100,
  // Hunger drains 100 points in ~150 s of play.
  hungerDrain: 100 / 150,
  // Starving costs 2 hp a second.
  starveHp: 2,
  // Standing in campfire light at night heals slowly.
  firesideHeal: 2.5,
  swingRange: 58,
  swingArc: 1.15,
  swingTime: 0.32,
  swingCooldown: 0.38,
  axeDamage: 12,
  gatherRange: 64,
};

export const NODE = {
  tree: { hp: 3, yield: { wood: 3 }, radius: 22 },
  rock: { hp: 4, yield: { stone: 3 }, radius: 20 },
  bush: { hp: 1, yield: { berry: 3 }, radius: 18 },
  shroom: { hp: 1, yield: { mushroom: 2 }, radius: 14 },
  fiber: { hp: 1, yield: { fiber: 2 }, radius: 14 },
};

// What each food restores: [hunger, health].
export const FOOD = {
  berry: [18, 0],
  mushroom: [12, 6],
  cooked: [42, 10],
  meat: [6, -4],
};

export const BUILD = {
  campfire: { cost: { wood: 5, stone: 3 }, fuel: 60, light: 250, label: 'Campfire' },
  wall: { cost: { wood: 4 }, label: 'Spike wall' },
  torch: { cost: { wood: 2, fiber: 1 }, light: 130, label: 'Torch' },
};

export const WOLF = {
  radius: 15,
  speed: 132,
  nightSpeed: 148,
  hp: 48,
  damage: 12,
  attackCooldown: 1.0,
  aggro: 950,
  // Wolves will not step inside a lit campfire's light.
  fireKeepOut: 150,
  meatDrop: 2,
};

// Rain: a day has a 30% chance of rain; rain doubles campfire fuel burn.
export const RAIN_CHANCE = 0.3;
export const RAIN_FUEL_MULT = 2;

export const BEST_KEY = 'lanternfall-best-days';

export const COLORS = {
  grass: '#4a7c3a',
  grassDark: '#3e6b31',
  grassLight: '#578a44',
  dirt: '#8a6b45',
  pond: '#3f7d9e',
  pondDeep: '#2f6380',
  treeTrunk: '#6b4a2b',
  treeLeaf: '#2f6b2a',
  treeLeafLight: '#3f8a35',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c93a4a',
  shroomCap: '#d8d3c8',
  shroomSpot: '#c94a3a',
  playerCloak: '#b0703a',
  playerHood: '#8a5228',
  playerSkin: '#e8c39a',
  wolf: '#9a9484',
  wolfDark: '#6e685c',
  wolfEye: '#ff5a3c',
  fireCore: '#ffd23e',
  fireMid: '#ff7a2e',
  fireOuter: '#e83e1e',
  wallWood: '#7a5a34',
  hudBg: 'rgba(12, 16, 10, 0.72)',
  hudBorder: '#d8c08a',
  hudText: '#f2e8c8',
  barHp: '#d8402e',
  barHunger: '#e8a13a',
  barFuel: '#ff7a2e',
};
