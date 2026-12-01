// Emberwild — tuning, colours and costs in one place.
// The world is bigger than the screen; the camera follows the player.
// A day lasts 90 seconds; survive 5 days and the dawn of day 6 wins.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1600 };
export const STEP = 1 / 60;
export const DAY_SECONDS = 90;
export const WIN_DAY = 6;

export const PLAYER = {
  speed: 195,
  radius: 16,
  maxHp: 100,
  maxHunger: 100,
  axeRange: 88,
  axeDamage: 50,
  swingSeconds: 0.32,
  attackCooldown: 0.45,
  gatherRange: 82,
  invulnerable: 0.8,
};

export const SURVIVAL = {
  hungerDrain: 0.5, // per second
  starveDps: 3, // health lost per second while hunger is 0
  campfireHeal: 3, // health per second near a lit campfire
  wellFedRegen: 1.2, // health per second while hunger is above 60
  berryHunger: 22,
  cookedHunger: 45,
  rawHunger: 10,
  rawHpCost: 5,
  sleepHunger: 15,
  sleepHeal: 20,
};

export const COSTS = {
  campfire: { wood: 3, stone: 2 },
  shelter: { wood: 8, fiber: 4 },
};

export const WOLF = {
  speed: 152,
  hp: 100,
  damage: 12,
  biteCooldown: 1.2,
  radius: 15,
  // Wolves keep this far from a lit campfire: fire is the night's safe zone.
  fireKeepOut: 150,
};

export const NODES = {
  tree: { count: 42, hits: 3, yield: { wood: 1 } },
  rock: { count: 22, hits: 3, yield: { stone: 1 } },
  bush: { count: 18, hits: 1, yield: { berries: 2 }, regrow: 40 },
  grass: { count: 24, hits: 1, yield: { fiber: 1 } },
};

export const PALETTE = {
  backdrop: '#0b0f14',
  grassDay: '#4a7a3d',
  grassNight: '#1d2f1c',
  grassDry: '#6d8a45',
  trunk: '#6b4a2b',
  leaves: '#2f6b2a',
  leavesLight: '#4d9440',
  rock: '#8a8f96',
  rockDark: '#5d636b',
  berry: '#c94f6d',
  fiber: '#c9b458',
  playerCoat: '#d97b2f',
  playerSkin: '#e8b98a',
  playerHat: '#3d6b35',
  wolf: '#5a5f6b',
  wolfDark: '#3a3e48',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  shelterWood: '#8a6a42',
  shelterRoof: '#5d7a4a',
  panel: 'rgba(12, 18, 24, 0.82)',
  panelEdge: '#3a4a3a',
  text: '#f2f0e4',
  muted: '#b9c2a8',
  hp: '#e5534b',
  hunger: '#f2a93b',
  night: 'rgba(6, 10, 26, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'emberwild.best';
