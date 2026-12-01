// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and win.
//
// ?seed=N fixes the world. ?shot=cover|night|build|end|title (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, PLAYER, STEP, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BUILD, EVENT_COOK, EVENT_EAT, EVENT_HIT, EVENT_OVER,
  EVENT_PICKUP, EVENT_WIN, EVENT_WOLF_DOWN,
} from './world.js';
import {
  ACTION_BUILD_CAMPFIRE, ACTION_BUILD_TORCH, ACTION_BUILD_WALL,
  ACTION_CONFIRM, ACTION_COOK, ACTION_EAT, ACTION_PAUSE, ACTION_STOKE,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
// Exposed for play-testing and screenshots; the game never reads it.
window.__world = world;
const renderer = createRenderer(canvas);
const sound = createSound();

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
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0, performance.now());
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
  let fireLit = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset(seed);
    accumulator = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    announce('Playing. Gather wood and stone before dark.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    const days = won ? 5 : world.state.day - 1;
    if (days > best) {
      best = days;
      saveBest(best);
    }
    if (won) sound.win();
    else sound.over();
    sound.stopCrackle();
    announce(won ? 'You survived the Emberwood!' : `Game over. You survived ${days} days.`);
  }

  /** The player's command for this step, from keyboard + mouse. */
  function readCommand() {
    const dir = input.direction();
    const cmd = { mx: dir.x, my: dir.y };
    // Mouse aim: face the cursor; holding the button swings the axe.
    // Only once the mouse has actually moved — keyboard players keep
    // facing where they walk.
    const p = world.state.player;
    const camX = Math.max(0, Math.min(p.x - VIEW_W / 2, WORLD_W - VIEW_W));
    const camY = Math.max(0, Math.min(p.y - VIEW_H / 2, WORLD_H - VIEW_H));
    if (input.hasMouse()) {
      const m = input.mousePos();
      cmd.face = Math.atan2(m.y - (p.y - camY), m.x - (p.x - camX));
    }
    if (input.swinging()) cmd.swing = true;
    return cmd;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM) {
      sound.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (screen !== SCREEN_PLAY) return;
    const cmd = {};
    if (actions & ACTION_EAT) cmd.eat = true;
    if (actions & ACTION_COOK) cmd.cook = true;
    if (actions & ACTION_STOKE) cmd.stoke = true;
    if (actions & ACTION_BUILD_CAMPFIRE) cmd.build = 'campfire';
    else if (actions & ACTION_BUILD_WALL) cmd.build = 'wall';
    else if (actions & ACTION_BUILD_TORCH) cmd.build = 'torch';
    if (cmd.eat || cmd.cook || cmd.stoke || cmd.build) {
      pendingActions.push(cmd);
    }
  }

  // One-shot world commands queued by handleActions, applied on the next step.
  const pendingActions = [];

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {}, true);
      return;
    }
    const cmd = readCommand();
    for (const queued of pendingActions.splice(0)) Object.assign(cmd, queued);
    const events = world.step(STEP, cmd);
    if (events & EVENT_PICKUP) sound.pickup();
    if (events & EVENT_EAT) sound.eat();
    if (events & EVENT_BUILD) sound.build();
    if (events & EVENT_COOK) sound.cook();
    if (events & EVENT_HIT) sound.hurt();
    if (events & EVENT_WOLF_DOWN) sound.wolfDown();
    if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_WIN) endGame(true);
    const lit = world.state.campfires.some((f) => f.fuel > 0);
    if (lit && !fireLit) sound.startCrackle();
    if (!lit && fireLit) sound.stopCrackle();
    fireLit = lit;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    window.__screen = screen;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, now);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // M mutes the synthesized sounds.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = sound.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
  });

  announce('Lanternfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
