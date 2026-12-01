// Lanternfall's world: the player, the forest, the camp, the wolves and the
// clock. Everything the game simulates lives here; the renderer only paints
// this state and the input only feeds it commands. A fixed-step update
// (`step`) makes the game deterministic from a seed, which is what the
// screenshot scenes in shots.js rely on.
import {
  BUILD, COLORS, DAY_LEN, DAYS_TO_WIN, DUSK_START, FOOD, NIGHT_START,
  NODE, PLAYER, RAIN_CHANCE, RAIN_FUEL_MULT, WOLF, WORLD_H, WORLD_W,
} from './config.js';
import { createRandom, pick, randInt } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_PICKUP = 1;
export const EVENT_HIT = 2;
export const EVENT_BUILD = 4;
export const EVENT_EAT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;
export const EVENT_COOK = 128;

const TAU = Math.PI * 2;

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Scatter the forest: trees, rocks, berry bushes, mushrooms and flax. */
function scatterNodes(rand) {
  const nodes = [];
  const pond = { x: WORLD_W * 0.72, y: WORLD_H * 0.68, rx: 260, ry: 150 };
  const tries = (kind, count, minGap) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 30) {
      guard += 1;
      const x = 90 + rand() * (WORLD_W - 180);
      const y = 90 + rand() * (WORLD_H - 180);
      // Keep the spawn clearing and the pond clear.
      if (dist2(x, y, WORLD_W / 2, WORLD_H / 2) < 260 * 260) continue;
      const px = (x - pond.x) / pond.rx;
      const py = (y - pond.y) / pond.ry;
      if (px * px + py * py < 1.15) continue;
      let ok = true;
      for (const n of nodes) {
        if (dist2(x, y, n.x, n.y) < minGap * minGap) { ok = false; break; }
      }
      if (!ok) continue;
      const spec = NODE[kind];
      nodes.push({ kind, x, y, hp: spec.hp, maxHp: spec.hp, radius: spec.radius, wobble: rand() * TAU, seed: rand() });
      placed += 1;
    }
  };
  tries('tree', 90, 70);
  tries('rock', 34, 80);
  tries('bush', 30, 80);
  tries('shroom', 26, 70);
  tries('fiber', 24, 70);
  return { nodes, pond };
}

function freshPlayer() {
  return {
    x: WORLD_W / 2,
    y: WORLD_H / 2,
    facing: 0,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    swing: 0,
    swingCd: 0,
    hurt: 0,
    eatFlash: 0,
    inv: { wood: 0, stone: 0, berry: 2, mushroom: 0, fiber: 0, meat: 0, cooked: 0 },
    moving: false,
  };
}

/** Create the world for `seed`. `reset` rebuilds it from scratch. */
export function createWorld(rand) {
  const state = {
    day: 1,
    time: 6, // seconds into the day; dawn
    rain: false,
    rainNext: 0,
    player: freshPlayer(),
    nodes: [],
    pond: null,
    campfires: [],
    walls: [],
    torches: [],
    wolves: [],
    pickups: [],
    floats: [],
    over: false,
    won: false,
    kills: 0,
    gathered: 0,
    built: 0,
    wolvesSpawnedTonight: 0,
    message: '',
    messageT: 0,
    shake: 0,
    seed: 0,
  };
  let rng = rand;

  function reset(seed) {
    rng = createRandom(seed);
    state.seed = seed;
    state.day = 1;
    state.time = 6;
    state.player = freshPlayer();
    const laid = scatterNodes(rng);
    state.nodes = laid.nodes;
    state.pond = laid.pond;
    state.campfires = [];
    state.walls = [];
    state.torches = [];
    state.wolves = [];
    state.pickups = [];
    state.floats = [];
    state.over = false;
    state.won = false;
    state.kills = 0;
    state.gathered = 0;
    state.built = 0;
    state.wolvesSpawnedTonight = 0;
    state.rain = rng() < RAIN_CHANCE;
    state.rainNext = 0;
    state.message = 'Day 1 — gather wood and stone before dark';
    state.messageT = 5;
    state.shake = 0;
  }

  function say(text, seconds = 4) {
    state.message = text;
    state.messageT = seconds;
  }

  function addFloat(x, y, text, color = '#f2e8c8') {
    state.floats.push({ x, y, text, color, t: 1.2 });
  }

  function give(item, n, x, y) {
    state.player.inv[item] = (state.player.inv[item] ?? 0) + n;
    state.gathered += n;
    if (x !== undefined) addFloat(x, y, `+${n} ${item}`, '#ffe9a8');
  }

  /** Is `x, y` inside any lit campfire's light? Returns the fire or null. */
  function fireAt(x, y) {
    for (const f of state.campfires) {
      if (f.fuel > 0 && dist2(x, y, f.x, f.y) < BUILD.campfire.light * BUILD.campfire.light) return f;
    }
    return null;
  }

  function nearestNode(x, y, maxD, kinds) {
    let best = null;
    let bestD = maxD * maxD;
    for (const n of state.nodes) {
      if (kinds && !kinds.includes(n.kind)) continue;
      const d = dist2(x, y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function nearestWolf(x, y, maxD) {
    let best = null;
    let bestD = maxD * maxD;
    for (const w of state.wolves) {
      const d = dist2(x, y, w.x, w.y);
      if (d < bestD) { bestD = d; best = w; }
    }
    return best;
  }

  function chopAt(px, py, facing) {
    const p = state.player;
    const reach = PLAYER.swingRange + 26;
    const tx = px + Math.cos(facing) * reach * 0.6;
    const ty = py + Math.sin(facing) * reach * 0.6;
    // Wolves first: an axe swing in range hits the nearest wolf.
    const wolf = nearestWolf(tx, ty, PLAYER.swingRange + 20);
    if (wolf) {
      wolf.hp -= PLAYER.axeDamage;
      wolf.flash = 0.18;
      wolf.x += Math.cos(facing) * 14;
      wolf.y += Math.sin(facing) * 14;
      addFloat(wolf.x, wolf.y - 20, `-${PLAYER.axeDamage}`, '#ff8a6a');
      if (wolf.hp <= 0) {
        state.wolves.splice(state.wolves.indexOf(wolf), 1);
        state.kills += 1;
        for (let i = 0; i < WOLF.meatDrop; i += 1) {
          state.pickups.push({ kind: 'meat', x: wolf.x + randInt(rng, -24, 24), y: wolf.y + randInt(rng, -24, 24), t: 0 });
        }
        addFloat(wolf.x, wolf.y - 30, 'Wolf down! +meat', '#ffd23e');
        return EVENT_WOLF_DOWN;
      }
      return EVENT_HIT;
    }
    const node = nearestNode(tx, ty, PLAYER.swingRange + 26);
    if (!node) return EVENT_NONE;
    node.hp -= 1;
    node.wobble = 0.25;
    const spec = NODE[node.kind];
    if (node.hp <= 0) {
      state.nodes.splice(state.nodes.indexOf(node), 1);
      for (const [item, n] of Object.entries(spec.yield)) give(item, n, node.x, node.y - 10);
      // A felled tree sometimes drops a mushroom at its roots.
      if (node.kind === 'tree' && rng() < 0.3) give('mushroom', 1, node.x, node.y + 8);
      return EVENT_PICKUP;
    }
    return EVENT_PICKUP;
  }

  function tryBuild(kind, x, y) {
    const p = state.player;
    const spec = BUILD[kind];
    for (const [item, n] of Object.entries(spec.cost)) {
      if ((p.inv[item] ?? 0) < n) {
        say(`Need ${n} ${item} for a ${spec.label} (have ${p.inv[item] ?? 0})`, 2.5);
        return EVENT_NONE;
      }
    }
    // No building on the pond or on top of another building.
    if (state.pond) {
      const px = (x - state.pond.x) / state.pond.rx;
      const py = (y - state.pond.y) / state.pond.ry;
      if (px * px + py * py < 1) { say('Too wet to build here', 2); return EVENT_NONE; }
    }
    for (const f of state.campfires) if (dist2(x, y, f.x, f.y) < 70 * 70) { say('Too close to another campfire', 2); return EVENT_NONE; }
    for (const w of state.walls) if (dist2(x, y, w.x, w.y) < 48 * 48) { say('Too close to another wall', 2); return EVENT_NONE; }
    for (const [item, n] of Object.entries(spec.cost)) p.inv[item] -= n;
    if (kind === 'campfire') state.campfires.push({ x, y, fuel: spec.fuel, maxFuel: spec.fuel, flame: 0 });
    else if (kind === 'wall') state.walls.push({ x, y, hp: 40, angle: p.facing });
    else state.torches.push({ x, y, flame: 0 });
    state.built += 1;
    addFloat(x, y - 24, `${spec.label} built!`, '#ffd23e');
    say(`${spec.label} built — its light keeps wolves away`, 3);
    return EVENT_BUILD;
  }

  function eatBest() {
    const p = state.player;
    const order = ['cooked', 'berry', 'mushroom'];
    for (const item of order) {
      if ((p.inv[item] ?? 0) > 0) {
        p.inv[item] -= 1;
        const [hunger, hp] = FOOD[item];
        p.hunger = clamp(p.hunger + hunger, 0, PLAYER.maxHunger);
        p.hp = clamp(p.hp + hp, 0, PLAYER.maxHp);
        p.eatFlash = 0.5;
        addFloat(p.x, p.y - 30, `Ate ${item} +${hunger} food`, '#9ae88a');
        return EVENT_EAT;
      }
    }
    say('Nothing to eat — gather berries or cook meat', 2.5);
    return EVENT_NONE;
  }

  function cookMeat() {
    const p = state.player;
    const fire = fireAt(p.x, p.y);
    if (!fire) { say('Cook at a lit campfire', 2.5); return EVENT_NONE; }
    if ((p.inv.meat ?? 0) <= 0) { say('No raw meat — hunt a wolf first', 2.5); return EVENT_NONE; }
    p.inv.meat -= 1;
    p.inv.cooked = (p.inv.cooked ?? 0) + 1;
    addFloat(p.x, p.y - 30, 'Cooked meat! +42 food', '#ffb35a');
    return EVENT_COOK;
  }

  function stokeFire() {
    const p = state.player;
    const fire = fireAt(p.x, p.y);
    if (!fire) { say('Stand by a campfire to stoke it', 2.5); return EVENT_NONE; }
    if ((p.inv.wood ?? 0) <= 0) { say('No wood to stoke the fire', 2.5); return EVENT_NONE; }
    p.inv.wood -= 1;
    fire.fuel = Math.min(fire.maxFuel, fire.fuel + 20);
    addFloat(fire.x, fire.y - 30, 'Fire stoked +20 fuel', '#ffb35a');
    return EVENT_BUILD;
  }

  function spawnWolves() {
    const p = state.player;
    const want = Math.min(2 + state.day, 6);
    let spawned = 0;
    let guard = 0;
    while (state.wolvesSpawnedTonight < want && guard < 40) {
      guard += 1;
      const angle = rng() * TAU;
      const r = 520 + rng() * 260;
      const x = clamp(p.x + Math.cos(angle) * r, 60, WORLD_W - 60);
      const y = clamp(p.y + Math.sin(angle) * r, 60, WORLD_H - 60);
      if (dist2(x, y, p.x, p.y) < 420 * 420) continue;
      state.wolves.push({ x, y, hp: WOLF.hp, attackCd: 0, flash: 0, howl: 0, seed: rng() });
      state.wolvesSpawnedTonight += 1;
      spawned += 1;
    }
    if (spawned > 0) say(`Night ${state.day} — ${spawned} ${spawned === 1 ? 'wolf' : 'wolves'} hunt in the dark!`, 4);
  }

  function isNight() {
    return state.time >= NIGHT_START;
  }

  function isDusk() {
    return state.time >= DUSK_START && state.time < NIGHT_START;
  }

  /** Advance the world `dt` seconds. `cmd` is the player's input for this step. */
  function step(dt, cmd = {}) {
    if (state.over || state.won) return EVENT_NONE;
    let events = EVENT_NONE;
    const p = state.player;

    // --- clock ---
    const prevTime = state.time;
    state.time += dt;
    if (state.time >= DAY_LEN) {
      state.time -= DAY_LEN;
      state.day += 1;
      state.wolvesSpawnedTonight = 0;
      state.rain = rng() < RAIN_CHANCE;
      if (state.day > DAYS_TO_WIN) {
        state.won = true;
        return EVENT_WIN;
      }
      say(`Day ${state.day} — ${state.day === DAYS_TO_WIN ? 'last day! Survive one more night' : 'the wood wakes again'}`, 4);
    }
    if (prevTime < NIGHT_START && state.time >= NIGHT_START && state.wolvesSpawnedTonight === 0) {
      spawnWolves();
    }
    if (prevTime < DUSK_START && state.time >= DUSK_START) {
      say('Dusk — light your campfire before dark', 4);
    }

    // --- movement ---
    const mx = cmd.mx ?? 0;
    const my = cmd.my ?? 0;
    const len = Math.hypot(mx, my);
    p.moving = len > 0.01;
    if (p.moving) {
      const nx = mx / len;
      const ny = my / len;
      p.facing = Math.atan2(ny, nx);
      let x = p.x + nx * PLAYER.speed * dt;
      let y = p.y + ny * PLAYER.speed * dt;
      x = clamp(x, 30, WORLD_W - 30);
      y = clamp(y, 30, WORLD_H - 30);
      // Push out of solid nodes, walls and the pond's deep middle.
      for (const n of state.nodes) {
        if (n.kind === 'bush' || n.kind === 'shroom' || n.kind === 'fiber') continue;
        const d = Math.hypot(x - n.x, y - n.y);
        const min = n.radius * 0.8 + PLAYER.radius;
        if (d < min && d > 0.01) {
          x = n.x + ((x - n.x) / d) * min;
          y = n.y + ((y - n.y) / d) * min;
        }
      }
      for (const w of state.walls) {
        const d = Math.hypot(x - w.x, y - w.y);
        if (d < 34 && d > 0.01) {
          x = w.x + ((x - w.x) / d) * 34;
          y = w.y + ((y - w.y) / d) * 34;
        }
      }
      if (state.pond) {
        const px = (x - state.pond.x) / state.pond.rx;
        const py = (y - state.pond.y) / state.pond.ry;
        if (px * px + py * py < 0.55) {
          const a = Math.atan2(py, px);
          x = state.pond.x + Math.cos(a) * state.pond.rx * 0.75;
          y = state.pond.y + Math.sin(a) * state.pond.ry * 0.75;
        }
      }
      p.x = x;
      p.y = y;
    }

    // --- swing ---
    p.swingCd = Math.max(0, p.swingCd - dt);
    p.swing = Math.max(0, p.swing - dt);
    // An explicit facing (mouse aim, autopilot) overrides movement facing.
    if (typeof cmd.face === 'number') p.facing = cmd.face;
    if (cmd.swing && p.swingCd <= 0) {
      p.swing = PLAYER.swingTime;
      p.swingCd = PLAYER.swingCooldown;
      events |= chopAt(p.x, p.y, p.facing);
    }

    // --- eat / cook / stoke / build ---
    if (cmd.eat) events |= eatBest();
    if (cmd.cook) events |= cookMeat();
    if (cmd.stoke) events |= stokeFire();
    if (cmd.build) {
      const bx = p.x + Math.cos(p.facing) * 56;
      const by = p.y + Math.sin(p.facing) * 56;
      events |= tryBuild(cmd.build, bx, by);
    }

    // --- pickups ---
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pk = state.pickups[i];
      pk.t += dt;
      if (dist2(p.x, p.y, pk.x, pk.y) < 34 * 34) {
        give(pk.kind, 1, pk.x, pk.y - 8);
        state.pickups.splice(i, 1);
        events |= EVENT_PICKUP;
      } else if (pk.t > 60) state.pickups.splice(i, 1);
    }

    // --- hunger & health ---
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
    if (p.hunger <= 0) {
      p.hp -= PLAYER.starveHp * dt;
      if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) addFloat(p.x, p.y - 30, 'Starving!', '#ff8a6a');
    }
    const fire = fireAt(p.x, p.y);
    if (fire && isNight()) p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.firesideHeal * dt);
    p.hurt = Math.max(0, p.hurt - dt);
    p.eatFlash = Math.max(0, p.eatFlash - dt);
    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      return events | EVENT_OVER;
    }

    // --- campfires burn ---
    const burn = (state.rain ? RAIN_FUEL_MULT : 1) * dt;
    for (const f of state.campfires) {
      f.flame += dt;
      if (f.fuel > 0) {
        f.fuel -= burn;
        if (f.fuel <= 0) {
          f.fuel = 0;
          say('A campfire went out — stoke it with wood (F)', 3.5);
        }
      }
    }
    for (const t of state.torches) t.flame += dt;

    // --- wolves ---
    const night = isNight();
    for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
      const w = state.wolves[i];
      w.attackCd = Math.max(0, w.attackCd - dt);
      w.flash = Math.max(0, w.flash - dt);
      w.howl += dt;
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      const fireNear = fireAt(w.x, w.y);
      let vx = 0;
      let vy = 0;
      if (d < WOLF.aggro) {
        if (fireNear && d > WOLF.fireKeepOut) {
          // Circle the firelight, unwilling to step in.
          const a = Math.atan2(w.y - fireNear.y, w.x - fireNear.x) + 0.6 * dt;
          const r = WOLF.fireKeepOut + 24;
          vx = (fireNear.x + Math.cos(a) * r - w.x) * 0.8;
          vy = (fireNear.y + Math.sin(a) * r - w.y) * 0.8;
        } else if (d > 30) {
          const sp = night ? WOLF.nightSpeed : WOLF.speed;
          vx = ((p.x - w.x) / d) * sp;
          vy = ((p.y - w.y) / d) * sp;
        }
      } else {
        // Wander near where it spawned.
        vx = Math.cos(w.seed * TAU + w.howl * 0.4) * 26;
        vy = Math.sin(w.seed * TAU + w.howl * 0.4) * 26;
      }
      w.x = clamp(w.x + vx * dt, 30, WORLD_W - 30);
      w.y = clamp(w.y + vy * dt, 30, WORLD_H - 30);
      if (d < 30 + PLAYER.radius && w.attackCd <= 0) {
        w.attackCd = WOLF.attackCooldown;
        p.hp -= WOLF.damage;
        p.hurt = 0.5;
        state.shake = 0.35;
        addFloat(p.x, p.y - 30, `-${WOLF.damage} HP`, '#ff6a4a');
        events |= EVENT_HIT;
        if (p.hp <= 0) {
          p.hp = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }
    // A wolf pack that lost the trail in daylight drifts off at dawn.
    if (!night && state.wolves.length > 0 && state.time < DUSK_START) {
      state.wolves.length = 0;
    }

    // --- floats & messages ---
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      state.floats[i].t -= dt;
      state.floats[i].y -= 22 * dt;
      if (state.floats[i].t <= 0) state.floats.splice(i, 1);
    }
    if (state.messageT > 0) state.messageT -= dt;
    if (state.shake > 0) state.shake -= dt;
    for (const n of state.nodes) n.wobble = Math.max(0, n.wobble - dt * 2);
    return events;
  }

  return { state, step, reset, isNight, isDusk, fireAt, say };
}

// The real reset lives inside createWorld; this wrapper keeps the export tidy.
export function createWorldWithSeed(seed) {
  const world = createWorld(createRandom(seed));
  world.reset(seed);
  return world;
}
