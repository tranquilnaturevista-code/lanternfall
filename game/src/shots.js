// The screenshot scenes behind ?shot=cover|night|build|end. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (walk to the nearest tree or bush, swing when
// close, eat when hungry, build a campfire once it can, stand by the fire
// at night and swing at wolves), so every frame is what a real game looks
// like and the same seed always gives the same frame.
import { DAY_LEN, NIGHT_START, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

// --- scene lengths ---
const COVER_SECONDS = 26; // day 1, just after the first campfire goes up
const NIGHT_SECONDS = 72; // into night 1, wolves circling the firelight
const END_LIMIT_SECONDS = 420; // the careless pilot's run, to death or dawn day 6

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The autopilot's command for one step of `state`. */
function autopilot(state, careless) {
  const p = state.player;
  const cmd = { mx: 0, my: 0, swing: false, eat: false, build: null, cook: false, stoke: false };
  const night = state.time >= NIGHT_START;
  const fire = state.campfires.find((f) => f.fuel > 0) ?? null;

  // Eat before starving (the careless pilot waits far too long).
  const eatAt = careless ? 8 : 45;
  if (p.hunger < eatAt && (p.inv.berry > 0 || p.inv.mushroom > 0 || p.inv.cooked > 0)) {
    cmd.eat = true;
  }

  // Build a campfire as soon as it can afford one (the careless pilot never builds).
  if (!careless && !fire && p.inv.wood >= 5 && p.inv.stone >= 3) {
    cmd.build = 'campfire';
  }

  // A wolf in axe range: face it and swing. At night, hold near the fire.
  let wolf = null;
  let wolfD = Infinity;
  for (const w of state.wolves) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf && wolfD < 110) {
    cmd.face = Math.atan2(wolf.y - p.y, wolf.x - p.x);
    if (wolfD < 62) {
      cmd.swing = true;
      return cmd;
    }
    if (night && fire) {
      // Lure it to the firelight: step toward the fire, not the wolf.
      const dFire = dist(p.x, p.y, fire.x, fire.y);
      if (dFire > 90) {
        cmd.mx = (fire.x - p.x) / dFire;
        cmd.my = (fire.y - p.y) / dFire;
        return cmd;
      }
      return cmd;
    }
    cmd.mx = (wolf.x - p.x) / wolfD;
    cmd.my = (wolf.y - p.y) / wolfD;
    return cmd;
  }

  // Night with a fire: stay by it.
  if (night && fire && !careless) {
    const dFire = dist(p.x, p.y, fire.x, fire.y);
    if (dFire > 70) {
      cmd.mx = (fire.x - p.x) / dFire;
      cmd.my = (fire.y - p.y) / dFire;
    }
    return cmd;
  }

  // Day: walk to the nearest useful node and work it.
  let node = null;
  let nodeD = Infinity;
  const want = (n) => {
    if (n.kind === 'tree') return p.inv.wood < 14;
    if (n.kind === 'rock') return p.inv.stone < 8;
    if (n.kind === 'bush') return p.inv.berry < 6;
    if (n.kind === 'shroom') return p.inv.mushroom < 4;
    if (n.kind === 'fiber') return p.inv.fiber < 3;
    return false;
  };
  for (const n of state.nodes) {
    if (!want(n)) continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < nodeD) { nodeD = d; node = n; }
  }
  if (!node) {
    // Nothing needed: wander toward the clearing's centre.
    const cx = 1300;
    const cy = 900;
    const d = dist(p.x, p.y, cx, cy);
    if (d > 60) {
      cmd.mx = (cx - p.x) / d;
      cmd.my = (cy - p.y) / d;
    }
    return cmd;
  }
  if (nodeD < 58) {
    cmd.face = Math.atan2(node.y - p.y, node.x - p.x);
    cmd.swing = true;
    return cmd;
  }
  cmd.mx = (node.x - p.x) / nodeD;
  cmd.my = (node.y - p.y) / nodeD;
  cmd.face = Math.atan2(node.y - p.y, node.x - p.x);
  return cmd;
}

/** Run the world forward `seconds` with the autopilot. Returns the events. */
function playForward(world, seconds, careless) {
  let events = 0;
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    events = world.step(SAMPLE, autopilot(world.state, careless));
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: cover (day 1, gathering + campfire), night (night 1, wolves),
 * build (the first campfire going up), end (a careless run to its end).
 */
export function stageShot(name, world) {
  world.reset(7);
  if (name === 'night') {
    playForward(world, NIGHT_SECONDS, false);
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'build') {
    // Play until the first campfire goes up, then a breath more, so the
    // toast is fresh and the fire stands right beside the player.
    let steps = 0;
    while (world.state.campfires.length === 0 && steps < 120 / SAMPLE) {
      world.step(SAMPLE, autopilot(world.state, false));
      steps += 1;
    }
    for (let i = 0; i < 1.5 / SAMPLE; i += 1) world.step(SAMPLE, autopilot(world.state, false));
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    const events = playForward(world, END_LIMIT_SECONDS, true);
    if (events & EVENT_WIN) return { screen: SCREEN_WIN };
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY };
  }
  if (name === 'title') {
    playForward(world, 5, false);
    return { screen: SCREEN_TITLE };
  }
  // cover
  playForward(world, COVER_SECONDS, false);
  return { screen: SCREEN_PLAY };
}
