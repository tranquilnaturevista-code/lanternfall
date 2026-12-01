// A small seeded RNG (mulberry32) so a seed always grows the same world.
// The game uses it for world generation, weather and wolf spawns.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [min, max] from `rand`. */
export function randInt(rand, min, max) {
  return min + Math.floor(rand() * (max - min + 1));
}

/** Pick one element of `list` with `rand`. */
export function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}
