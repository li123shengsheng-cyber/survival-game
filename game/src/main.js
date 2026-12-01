// Boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a
// fast one), and the renderer paints what is there. The game moves
// between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the wilds. ?shot=title|day|night|victory (with
// &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_BUILD, EVENT_COOK, EVENT_DENIED, EVENT_EAT, EVENT_GATHER,
  EVENT_HIT, EVENT_OVER, EVENT_SLEEP, EVENT_WIN, EVENT_WOLF_DIE,
  createWorld,
} from './world.js';
import {
  ACTION_ATTACK, ACTION_BUILD_FIRE, ACTION_BUILD_SHELTER, ACTION_CONFIRM,
  ACTION_EAT, ACTION_INTERACT, ACTION_MUTE, ACTION_PAUSE, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.prompt = world.interactHint();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, world.state.elapsed);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the
  // screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day, survive the night.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`You survived Emberwild. ${world.state.day} days.`);
    } else {
      audio.lose();
      announce(`Game over on day ${world.state.day}.`);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_COOK) audio.cook();
    if (events & EVENT_SLEEP) audio.sleep();
    if (events & EVENT_WOLF_DIE) audio.wolfDie();
    if (events & EVENT_DENIED) audio.denied();
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(world.state.player.hp <= 25 ? 'Hurt badly. Find fire or food.' : 'A wolf bit you.');
    }
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function stepWorld() {
    const actions = input.takeActions();
    const move = input.move();
    let aim = null;
    if (input.mouse.seen) {
      // Aim the axe at the cursor: screen point to world point.
      const v = renderer.view;
      const wx = (input.mouse.x - v.x) / v.scale + renderer.camera.x;
      const wy = (input.mouse.y - v.y) / v.scale + renderer.camera.y;
      aim = Math.atan2(wy - world.state.player.y, wx - world.state.player.x);
    }
    const events = world.step(STEP, {
      move,
      aim,
      interact: Boolean(actions & ACTION_INTERACT),
      attack: Boolean(actions & ACTION_ATTACK),
      buildFire: Boolean(actions & ACTION_BUILD_FIRE),
      buildShelter: Boolean(actions & ACTION_BUILD_SHELTER),
      eat: Boolean(actions & ACTION_EAT),
    });
    world.state.prompt = world.interactHint();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    handleEvents(events);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      // Starting (or restarting) eats the whole press: no accidental axe swing.
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    // Anything this handler did not use (interact, attack, build, eat)
    // goes back for the world step to take this same frame.
    input.putBack(actions & ~(ACTION_PAUSE | ACTION_CONFIRM));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { move: { x: 0, y: 0 }, aim: null, interact: false, attack: false, buildFire: false, buildShelter: false, eat: false });
      world.state.prompt = '';
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        stepWorld();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, world.state.elapsed);
  }

  // Leaving the tab pauses a running game rather than letting wolves
  // hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberwild. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
