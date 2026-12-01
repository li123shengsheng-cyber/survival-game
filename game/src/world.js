// Emberwild's rules and state, with no drawing and no browser in it:
// the survivor, the wilds (trees, rocks, berry bushes, grass), the
// campfires and shelters the player builds, the wolves that hunt at
// night, health and hunger, and the day/night clock. step() advances
// one fixed step and returns what happened as bit flags, so the caller
// can react (and play sounds) without the world knowing about screens.
import { COSTS, DAY_SECONDS, NODES, PLAYER, SURVIVAL, WIN_DAY, WOLF, WORLD } from './config.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_EAT = 4;
export const EVENT_HIT = 8;
export const EVENT_WOLF_DIE = 16;
export const EVENT_WIN = 32;
export const EVENT_OVER = 64;
export const EVENT_COOK = 128;
export const EVENT_SLEEP = 256;
export const EVENT_DENIED = 512;
export const EVENT_DAWN = 1024;

const TAU = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** 1 in full daylight, ~0.15 at the depth of night. */
export function daylight(timeOfDay) {
  if (timeOfDay < 0.5) return 1;
  if (timeOfDay < 0.6) return 1 - ((timeOfDay - 0.5) / 0.1) * 0.85;
  if (timeOfDay < 0.9) return 0.15;
  return 0.15 + ((timeOfDay - 0.9) / 0.1) * 0.85;
}

export function isNight(timeOfDay) {
  return timeOfDay >= 0.55 && timeOfDay < 0.95;
}

function phaseName(timeOfDay) {
  if (timeOfDay < 0.5) return 'Day';
  if (timeOfDay < 0.6) return 'Dusk';
  if (timeOfDay < 0.9) return 'Night';
  return 'Dawn';
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2,
    hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
    face: -Math.PI / 2, swing: 0, swingHit: false,
    attackTimer: 0, invulnerable: 0, moving: false,
  };
  const inv = { wood: 0, stone: 0, fiber: 0, berries: 0, meat: 0, cooked: 0 };
  const nodes = [];
  const structures = [];
  const wolves = [];
  const decor = [];
  const state = {
    player, inv, nodes, structures, wolves, decor,
    day: 1, timeOfDay: 0.08, elapsed: 0,
    message: '', messageTimer: 0,
    gatherCooldown: 0, respawnTimer: 0, wolfTimer: 0,
    gathered: 0, built: 0, wolvesSlain: 0,
    over: false, won: false,
  };

  function scatterNode(kind, margin) {
    return {
      kind,
      x: margin + random() * (WORLD.width - margin * 2),
      y: margin + random() * (WORLD.height - margin * 2),
      hp: NODES[kind].hits,
      maxHp: NODES[kind].hits,
      regrow: 0,
      sway: random() * TAU,
    };
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.hp = PLAYER.maxHp;
    player.hunger = PLAYER.maxHunger;
    player.face = -Math.PI / 2;
    player.swing = 0;
    player.attackTimer = 0;
    player.invulnerable = 0;
    inv.wood = 0; inv.stone = 0; inv.fiber = 0;
    inv.berries = 0; inv.meat = 0; inv.cooked = 0;
    nodes.length = 0;
    for (const kind of Object.keys(NODES)) {
      for (let i = 0; i < NODES[kind].count; i += 1) nodes.push(scatterNode(kind, 70));
    }
    structures.length = 0;
    wolves.length = 0;
    decor.length = 0;
    for (let i = 0; i < 220; i += 1) {
      decor.push({
        x: random() * WORLD.width, y: random() * WORLD.height,
        kind: random() < 0.6 ? 'tuft' : random() < 0.5 ? 'flower' : 'pebble',
        s: 0.6 + random() * 0.9,
      });
    }
    state.day = 1;
    state.timeOfDay = 0.08;
    state.elapsed = 0;
    state.message = '';
    state.messageTimer = 0;
    state.gatherCooldown = 0;
    state.respawnTimer = 0;
    state.wolfTimer = 0;
    state.gathered = 0;
    state.built = 0;
    state.wolvesSlain = 0;
    state.over = false;
    state.won = false;
  }

  function say(text) {
    state.message = text;
    state.messageTimer = 3.5;
  }

  function canAfford(cost) {
    return Object.keys(cost).every((key) => inv[key] >= cost[key]);
  }

  function pay(cost) {
    for (const key of Object.keys(cost)) inv[key] -= cost[key];
  }

  function nearestNode(range) {
    let best = null;
    let bestD = range * range;
    for (const node of nodes) {
      if (node.hp <= 0) continue;
      const d = dist2(player.x, player.y, node.x, node.y);
      if (d < bestD) { bestD = d; best = node; }
    }
    return best;
  }

  function nearestStructure(kind, range) {
    let best = null;
    let bestD = range * range;
    for (const s of structures) {
      if (s.kind !== kind) continue;
      const d = dist2(player.x, player.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  function nearFire() {
    for (const s of structures) {
      if (s.kind === 'campfire' && dist2(player.x, player.y, s.x, s.y) < 190 * 190) return s;
    }
    return null;
  }

  /** What E does right now, for the prompt line. */
  function interactHint() {
    if (nearestStructure('shelter', 95) && isNight(state.timeOfDay)) return 'E — sleep in the shelter till dawn';
    if (nearFire() && inv.meat > 0) return 'E — cook meat at the campfire';
    const node = nearestNode(PLAYER.gatherRange);
    if (node) {
      return node.kind === 'tree' ? 'E — chop wood'
        : node.kind === 'rock' ? 'E — mine stone'
        : node.kind === 'bush' ? 'E — pick berries'
        : 'E — gather fiber';
    }
    return '';
  }

  function doGather() {
    if (state.gatherCooldown > 0) return 0;
    const shelter = nearestStructure('shelter', 95);
    if (shelter && isNight(state.timeOfDay)) {
      // Sleep through the night: skip to dawn, pay hunger, heal a little.
      state.timeOfDay = 0.96;
      player.hunger = Math.max(0, player.hunger - SURVIVAL.sleepHunger);
      player.hp = Math.min(PLAYER.maxHp, player.hp + SURVIVAL.sleepHeal);
      for (const wolf of wolves) wolf.flee = true;
      say('You slept through the night. Dawn breaks over Emberwild.');
      return EVENT_SLEEP;
    }
    const fire = nearFire();
    if (fire && inv.meat > 0) {
      inv.meat -= 1;
      inv.cooked += 1;
      state.gatherCooldown = 0.5;
      say('Cooked meat on the campfire. (+45 hunger when eaten)');
      return EVENT_COOK;
    }
    const node = nearestNode(PLAYER.gatherRange);
    if (!node) return 0;
    state.gatherCooldown = 0.38;
    node.hp -= 1;
    const yieldMap = NODES[node.kind].yield;
    for (const key of Object.keys(yieldMap)) inv[key] += yieldMap[key];
    state.gathered += 1;
    if (node.hp <= 0 && node.kind === 'bush') node.regrow = NODES.bush.regrow;
    return EVENT_GATHER;
  }

  function doBuild(kind) {
    const cost = COSTS[kind];
    if (!canAfford(cost)) {
      say(kind === 'campfire' ? 'Need 3 wood + 2 stone for a campfire.' : 'Need 8 wood + 4 fiber for a shelter.');
      return EVENT_DENIED;
    }
    pay(cost);
    const px = player.x + Math.cos(player.face) * 62;
    const py = player.y + Math.sin(player.face) * 62;
    structures.push({
      kind,
      x: Math.min(WORLD.width - 50, Math.max(50, px)),
      y: Math.min(WORLD.height - 50, Math.max(50, py)),
    });
    state.built += 1;
    say(kind === 'campfire' ? 'Campfire built — its light keeps wolves away.' : 'Shelter built — sleep here at night (E).');
    return EVENT_BUILD;
  }

  function doEat() {
    if (inv.cooked > 0) {
      inv.cooked -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + SURVIVAL.cookedHunger);
      say('Ate cooked meat. Hunger restored.');
      return EVENT_EAT;
    }
    if (inv.berries > 0) {
      inv.berries -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + SURVIVAL.berryHunger);
      say('Ate berries. Hunger restored.');
      return EVENT_EAT;
    }
    if (inv.meat > 0) {
      inv.meat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + SURVIVAL.rawHunger);
      player.hp = Math.max(1, player.hp - SURVIVAL.rawHpCost);
      say('Ate raw meat. It helps, but it hurts — cook it next time.');
      return EVENT_EAT;
    }
    say('Nothing to eat. Gather berries, or hunt wolves for meat.');
    return EVENT_DENIED;
  }

  function doAttack() {
    if (player.attackTimer > 0) return 0;
    player.attackTimer = PLAYER.attackCooldown;
    player.swing = PLAYER.swingSeconds;
    player.swingHit = false;
    return 0;
  }

  function spawnWolf() {
    const angle = random() * TAU;
    const r = 520 + random() * 220;
    wolves.push({
      x: Math.min(WORLD.width - 40, Math.max(40, player.x + Math.cos(angle) * r)),
      y: Math.min(WORLD.height - 40, Math.max(40, player.y + Math.sin(angle) * r)),
      hp: WOLF.hp, biteTimer: 0, flee: false, phase: random() * TAU,
    });
  }

  function stepWolves(dt) {
    const night = isNight(state.timeOfDay);
    const want = night ? Math.min(2 + state.day, 6) : 0;
    state.wolfTimer -= dt;
    if (wolves.length < want && state.wolfTimer <= 0) {
      spawnWolf();
      state.wolfTimer = 2.5;
    }
    let events = 0;
    for (const wolf of wolves) {
      wolf.biteTimer = Math.max(0, wolf.biteTimer - dt);
      const d = Math.sqrt(dist2(wolf.x, wolf.y, player.x, player.y));
      // At dawn the pack melts back into the trees.
      if (!night || wolf.flee) {
        const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
        wolf.x += Math.cos(away) * WOLF.speed * 1.15 * dt;
        wolf.y += Math.sin(away) * WOLF.speed * 1.15 * dt;
        if (d > 900) wolf.gone = true;
        continue;
      }
      // Wolves will not step into a campfire's light.
      const fire = nearFire();
      if (fire && dist2(wolf.x, wolf.y, fire.x, fire.y) < WOLF.fireKeepOut * WOLF.fireKeepOut) {
        const away = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
        wolf.x += Math.cos(away) * WOLF.speed * dt;
        wolf.y += Math.sin(away) * WOLF.speed * dt;
        continue;
      }
      const toward = Math.atan2(player.y - wolf.y, player.x - wolf.x);
      const wobble = Math.sin(state.elapsed * 2 + wolf.phase) * 0.25;
      wolf.x += Math.cos(toward + wobble) * WOLF.speed * dt;
      wolf.y += Math.sin(toward + wobble) * WOLF.speed * dt;
      if (d < 44 && wolf.biteTimer === 0 && player.invulnerable === 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        player.hp -= WOLF.damage;
        player.invulnerable = PLAYER.invulnerable;
        events |= EVENT_HIT;
        if (player.hp <= 0) {
          player.hp = 0;
          state.over = true;
          events |= EVENT_OVER;
        }
      }
    }
    // Axe swings land here, once per swing, on wolves in reach and arc.
    if (player.swing > 0 && !player.swingHit) {
      for (const wolf of wolves) {
        const d = Math.sqrt(dist2(wolf.x, wolf.y, player.x, player.y));
        if (d > PLAYER.axeRange + WOLF.radius) continue;
        const ang = Math.atan2(wolf.y - player.y, wolf.x - player.x);
        let diff = Math.abs(ang - player.face);
        if (diff > Math.PI) diff = TAU - diff;
        if (diff > 1.1) continue;
        player.swingHit = true;
        wolf.hp -= PLAYER.axeDamage;
        if (wolf.hp <= 0) {
          wolf.gone = true;
          inv.meat += 1;
          state.wolvesSlain += 1;
          say('Wolf slain — +1 meat. Cook it at a campfire.');
          events |= EVENT_WOLF_DIE;
        }
        break;
      }
    }
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      if (wolves[i].gone) wolves.splice(i, 1);
    }
    return events;
  }

  function step(dt, input) {
    if (state.over || state.won) return 0;
    let events = 0;
    state.elapsed += dt;

    // --- clock: a day wraps into the next; surviving to day 6 wins.
    const prevDay = state.day;
    const prevPhase = phaseName(state.timeOfDay);
    state.timeOfDay += dt / DAY_SECONDS;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      state.day += 1;
      events |= EVENT_DAWN;
      if (state.day >= WIN_DAY) {
        state.won = true;
        return events | EVENT_WIN;
      }
      say(`Day ${state.day} dawns. ${WIN_DAY - state.day} more to survive.`);
    } else if (phaseName(state.timeOfDay) !== prevPhase && isNight(state.timeOfDay)) {
      say(`Night ${state.day} falls — wolves are coming. Stay near fire.`);
    }
    void prevDay;

    // --- movement
    const mx = input.move.x;
    const my = input.move.y;
    const len = Math.hypot(mx, my);
    player.moving = len > 0;
    if (len > 0) {
      const nx = mx / len;
      const ny = my / len;
      player.x = Math.min(WORLD.width - 24, Math.max(24, player.x + nx * PLAYER.speed * dt));
      player.y = Math.min(WORLD.height - 24, Math.max(24, player.y + ny * PLAYER.speed * dt));
      player.face = Math.atan2(ny, nx);
    }
    if (input.aim !== undefined && input.aim !== null) {
      player.face = input.aim;
    }
    if (player.attackTimer > 0) player.attackTimer -= dt;
    if (player.swing > 0) player.swing -= dt;
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (state.gatherCooldown > 0) state.gatherCooldown -= dt;
    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = '';
    }

    // --- actions
    if (input.interact) events |= doGather();
    if (input.attack) doAttack();
    if (input.buildFire) events |= doBuild('campfire');
    if (input.buildShelter) events |= doBuild('shelter');
    if (input.eat) events |= doEat();

    // --- hunger, starvation, healing
    player.hunger = Math.max(0, player.hunger - SURVIVAL.hungerDrain * dt);
    if (player.hunger <= 0) {
      player.hp -= SURVIVAL.starveDps * dt;
      if (player.hp <= 0) {
        player.hp = 0;
        state.over = true;
        return events | EVENT_OVER;
      }
    } else {
      const fire = nearFire();
      if (fire) player.hp = Math.min(PLAYER.maxHp, player.hp + SURVIVAL.campfireHeal * dt);
      else if (player.hunger > 60) player.hp = Math.min(PLAYER.maxHp, player.hp + SURVIVAL.wellFedRegen * dt);
    }

    // --- nodes: bushes regrow, spent trees and rocks come back elsewhere
    state.respawnTimer -= dt;
    for (const node of nodes) {
      if (node.kind === 'bush' && node.hp <= 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) node.hp = node.maxHp;
      }
    }
    if (state.respawnTimer <= 0) {
      state.respawnTimer = 6;
      for (const node of nodes) {
        if ((node.kind === 'tree' || node.kind === 'rock' || node.kind === 'grass') && node.hp <= 0) {
          const fresh = scatterNode(node.kind, 70);
          node.x = fresh.x; node.y = fresh.y; node.hp = node.maxHp;
        }
      }
    }

    events |= stepWolves(dt);
    return events;
  }

  reset();
  return {
    state, reset, step, interactHint, daylight: () => daylight(state.timeOfDay),
    phase: () => phaseName(state.timeOfDay),
  };
}
