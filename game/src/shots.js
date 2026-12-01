// The screenshot scenes behind ?shot=title|day|night|victory. Each one
// plays the real rules forward from a fresh world for a fixed number
// of steps, steered by a simple autopilot, so the frame is what a real
// game looks like and the same seed always gives the same frame.
// The pilot gathers what is nearest, builds a campfire when it can,
// eats when hungry, swings at wolves that come close, and sleeps in
// a shelter at night when one is built.
import { COSTS, STEP, VIEW, WORLD } from './config.js';
import { EVENT_OVER, EVENT_WIN, isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;
const DAY_SECONDS = 90;

/** Steer the player one step: returns {move, interact, attack, ...}.
 * `opts` tunes the pilot for a scene: day/night shots skip the shelter
 * and the sleep (the night shot must stay up to meet the wolves). */
function autopilot(world, opts = {}) {
  const allowShelter = opts.allowShelter !== false;
  const allowSleep = opts.allowSleep !== false;
  const s = world.state;
  const p = s.player;
  const inv = s.inv;
  const input = { move: { x: 0, y: 0 }, interact: false, attack: false, buildFire: false, buildShelter: false, eat: false, aim: null };
  if (s.over || s.won) return input;

  // Eat before hunger gets dangerous.
  if (p.hunger < 42 && (inv.cooked > 0 || inv.berries > 0 || inv.meat > 0)) {
    input.eat = true;
    return input;
  }
  // Cook raw meat at the fire when idle.
  const fire = s.structures.find((st) => st.kind === 'campfire');
  if (fire && inv.meat > 0 && Math.hypot(p.x - fire.x, p.y - fire.y) < 120) {
    input.interact = true;
    return input;
  }
  // A wolf in axe range: swing at it. Hurt and close to death: run to the fire.
  let threat = null;
  let threatD = 130;
  for (const w of s.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < threatD) { threatD = d; threat = w; }
  }
  if (threat) {
    input.aim = Math.atan2(threat.y - p.y, threat.x - p.x);
    if (threatD < 95) {
      input.attack = true;
      return input;
    }
    if (p.hp < 45 && fire) {
      return moveToward(input, p, fire.x, fire.y);
    }
    return moveToward(input, p, threat.x, threat.y);
  }
  // Build a campfire as soon as it can be afforded.
  if (!fire && inv.wood >= COSTS.campfire.wood && inv.stone >= COSTS.campfire.stone) {
    input.buildFire = true;
    return input;
  }
  // Build a shelter once the fire is lit and the wood is there.
  const shelter = s.structures.find((st) => st.kind === 'shelter');
  if (allowShelter && fire && !shelter && inv.wood >= COSTS.shelter.wood && inv.fiber >= COSTS.shelter.fiber) {
    input.buildShelter = true;
    return input;
  }
  // Sleep in the shelter at night instead of fighting the dark.
  if (allowSleep && shelter && isNight(s.timeOfDay)) {
    const d = Math.hypot(shelter.x - p.x, shelter.y - p.y);
    if (d < 90) {
      input.interact = true;
      return input;
    }
    return moveToward(input, p, shelter.x, shelter.y);
  }
  // At night with nowhere to sleep, hold by the fire: wolves will
  // not step into its light, and the frame shows the threat closing in.
  if (!allowSleep && isNight(s.timeOfDay) && fire) {
    const fd = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (fd > 130) return moveToward(input, p, fire.x, fire.y);
  }
  // Gather: nearest live node, preferring what the next build still needs.
  let target = null;
  let targetD = Infinity;
  for (const node of s.nodes) {
    if (node.hp <= 0) continue;
    if (!fire && node.kind !== 'tree' && node.kind !== 'rock') continue;
    if (fire && allowShelter && !shelter && node.kind !== 'tree' && node.kind !== 'grass') continue;
    // At night with no shelter to sleep in, stay by the fire: only
    // gather what is within the fire's light.
    if (isNight(s.timeOfDay) && !allowSleep && fire) {
      if (Math.hypot(node.x - fire.x, node.y - fire.y) > 170) continue;
    }
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < targetD) { targetD = d; target = node; }
  }
  if (!target) return input;
  if (targetD < 60) {
    input.interact = true;
    return input;
  }
  return moveToward(input, p, target.x, target.y);
}

function moveToward(input, p, tx, ty) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const len = Math.hypot(dx, dy) || 1;
  input.move = { x: dx / len, y: dy / len };
  input.aim = Math.atan2(dy, dx);
  return input;
}

/** Run the world forward for `seconds` of game time with the pilot. */
function playFor(world, seconds, opts) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(SAMPLE, autopilot(world, opts));
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
}

/** Walk to the campfire and stand by it, chopping anything in reach,
// so the final frame shows the player, the fire and the prompt.
// Keeps walking until close (at most `maxSeconds`) then idles there. */
function poseNearFire(world, seconds) {
  const maxSteps = Math.floor(seconds / SAMPLE);
  let steps = 0;
  let close = false;
  while (steps < maxSteps && !close) {
    const s = world.state;
    const fire = s.structures.find((st) => st.kind === 'campfire');
    const input = { move: { x: 0, y: 0 }, interact: false, attack: false, buildFire: false, buildShelter: false, eat: false, aim: null };
    if (fire) {
      const d = Math.hypot(s.player.x - fire.x, s.player.y - fire.y);
      if (d > 120) {
        moveToward(input, s.player, fire.x, fire.y);
      } else {
        close = true;
        input.aim = Math.atan2(fire.y - s.player.y, fire.x - s.player.x);
        const node = s.nodes.find((n) => n.hp > 0 && Math.hypot(n.x - s.player.x, n.y - s.player.y) < 78);
        if (node) input.interact = true;
        // Swing at any wolf that dares come close.
        const wolf = s.wolves.find((w) => Math.hypot(w.x - s.player.x, w.y - s.player.y) < 95);
        if (wolf) {
          input.aim = Math.atan2(wolf.y - s.player.y, wolf.x - s.player.x);
          input.attack = true;
        }
      }
    }
    const events = world.step(SAMPLE, input);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
    steps += 1;
  }
  // A few idle seconds by the fire so wolves (at night) close in.
  for (let i = 0; i < Math.floor(3 / SAMPLE); i += 1) {
    const s = world.state;
    const fire = s.structures.find((st) => st.kind === 'campfire');
    const input = { move: { x: 0, y: 0 }, interact: false, attack: false, buildFire: false, buildShelter: false, eat: false, aim: null };
    if (fire) input.aim = Math.atan2(fire.y - s.player.y, fire.x - s.player.x);
    const wolf = s.wolves.find((w) => Math.hypot(w.x - s.player.x, w.y - s.player.y) < 95);
    if (wolf) {
      input.aim = Math.atan2(wolf.y - s.player.y, wolf.x - s.player.x);
      input.attack = true;
    }
    const events = world.step(SAMPLE, input);
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it
 * and the best day to show. Any unknown name is the title scene.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'victory') {
    playFor(world, 6);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'day') {
    // A morning's work: gather, build a campfire, keep gathering —
    // then stand by the fire so the frame shows what was built.
    playFor(world, 26, { allowShelter: false, allowSleep: false });
    poseNearFire(world, 10);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'night') {
    // Reach the first night with a fire lit, no shelter to hide in,
    // and hold by the fire while the pack closes in.
    playFor(world, 52, { allowShelter: false, allowSleep: false });
    let guard = 0;
    while (!isNight(world.state.timeOfDay) && guard < 4000) {
      world.step(SAMPLE, autopilot(world, { allowShelter: false, allowSleep: false }));
      guard += 1;
    }
    // Let the pack close in for a few seconds so the threat is visible.
    poseNearFire(world, 7);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // Victory: play all five days. The pilot sleeps in its shelter at
  // night, eats, and fights only when cornered; it should make it.
  const limit = 5 * DAY_SECONDS + 40;
  const steps = Math.floor(limit / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(SAMPLE, autopilot(world));
    if (events & EVENT_WIN) break;
    if (events & EVENT_OVER) break;
  }
  if (world.state.won) return { screen: SCREEN_WIN, best: 6 };
  if (world.state.over) return { screen: SCREEN_OVER, best: world.state.day };
  // Still alive at the cap: show the dawn of the final day instead.
  return { screen: SCREEN_PLAY, best: world.state.day };
}

export { VIEW, WORLD };
