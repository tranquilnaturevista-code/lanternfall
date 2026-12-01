// Lanternfall's renderer: paints the world, the day/night light, the HUD and
// the four screens (title, play, paused, game over / win) on one canvas.
// Nothing here changes the world; it only reads `world.state`.
import {
  BUILD, COLORS, DAY_LEN, DAYS_TO_WIN, DUSK_START, FOOD, NIGHT_START,
  PLAYER, VIEW_H, VIEW_W, WOLF, WORLD_H, WORLD_W,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** 0 = full day, 1 = full night, for the light overlay. */
export function darknessAt(time) {
  if (time < DUSK_START) return 0;
  if (time < NIGHT_START) return (time - DUSK_START) / (NIGHT_START - DUSK_START);
  return 1;
}

function clockLabel(time) {
  const total = 6 * 60 + (time / DAY_LEN) * 24 * 60;
  const h = Math.floor(total / 60) % 24;
  const m = Math.floor(total % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = document.createElement('canvas');
  light.width = VIEW_W;
  light.height = VIEW_H;
  const lctx = light.getContext('2d');

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = VIEW_W * dpr;
    canvas.height = VIEW_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  function drawGround(cam, state) {
    ctx.fillStyle = COLORS.grass;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Mown patches of lighter and darker grass, fixed by world position.
    const x0 = Math.max(0, Math.floor(cam.x / 90) - 1);
    const x1 = Math.min(Math.ceil(WORLD_W / 90), Math.floor((cam.x + VIEW_W) / 90) + 1);
    const y0 = Math.max(0, Math.floor(cam.y / 90) - 1);
    const y1 = Math.min(Math.ceil(WORLD_H / 90), Math.floor((cam.y + VIEW_H) / 90) + 1);
    for (let gx = x0; gx <= x1; gx += 1) {
      for (let gy = y0; gy <= y1; gy += 1) {
        const h = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
        const f = h - Math.floor(h);
        if (f < 0.22) {
          ctx.fillStyle = COLORS.grassLight;
          ctx.fillRect(gx * 90 - cam.x, gy * 90 - cam.y, 90, 90);
        } else if (f > 0.86) {
          ctx.fillStyle = COLORS.grassDark;
          ctx.fillRect(gx * 90 - cam.x, gy * 90 - cam.y, 90, 90);
        }
      }
    }
    // The world's edge: dark treeline beyond the playable clearing.
    ctx.strokeStyle = 'rgba(20, 40, 18, 0.9)';
    ctx.lineWidth = 26;
    ctx.strokeRect(13 - cam.x, 13 - cam.y, WORLD_W - 26, WORLD_H - 26);
    // The pond.
    const pond = state.pond;
    if (pond) {
      ctx.fillStyle = COLORS.pondDeep;
      ctx.beginPath();
      ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx, pond.ry, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = COLORS.pond;
      ctx.beginPath();
      ctx.ellipse(pond.x - cam.x, pond.y - cam.y, pond.rx - 14, pond.ry - 12, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pond.x - cam.x - 40, pond.y - cam.y - 10, 60, 22, -0.2, 0.3, 2.4);
      ctx.stroke();
    }
    // A dirt clearing where the player wakes.
    ctx.fillStyle = 'rgba(138, 107, 69, 0.55)';
    ctx.beginPath();
    ctx.ellipse(WORLD_W / 2 - cam.x, WORLD_H / 2 - cam.y, 150, 110, 0, 0, TAU);
    ctx.fill();
  }

  function drawNode(n, cam, time) {
    const x = n.x - cam.x;
    const y = n.y - cam.y;
    if (x < -80 || x > VIEW_W + 80 || y < -120 || y > VIEW_H + 80) return;
    const wob = n.wobble > 0 ? Math.sin(time * 40) * n.wobble * 30 : 0;
    if (n.kind === 'tree') {
      ctx.fillStyle = COLORS.treeTrunk;
      ctx.fillRect(x - 6 + wob, y - 8, 12, 26);
      ctx.fillStyle = COLORS.treeLeaf;
      ctx.beginPath();
      ctx.arc(x + wob, y - 34, 30, 0, TAU);
      ctx.arc(x - 18 + wob, y - 14, 20, 0, TAU);
      ctx.arc(x + 18 + wob, y - 14, 20, 0, TAU);
      ctx.fill();
      ctx.fillStyle = COLORS.treeLeafLight;
      ctx.beginPath();
      ctx.arc(x - 8 + wob, y - 42, 14, 0, TAU);
      ctx.arc(x + 10 + wob, y - 26, 10, 0, TAU);
      ctx.fill();
      if (n.hp < n.maxHp) drawHpMini(x, y - 74, n.hp / n.maxHp);
    } else if (n.kind === 'rock') {
      ctx.fillStyle = COLORS.rockDark;
      ctx.beginPath();
      ctx.moveTo(x - 22, y + 12);
      ctx.lineTo(x - 14, y - 14);
      ctx.lineTo(x + 8, y - 18);
      ctx.lineTo(x + 22, y + 4);
      ctx.lineTo(x + 12, y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.rock;
      ctx.beginPath();
      ctx.moveTo(x - 14, y - 12);
      ctx.lineTo(x + 6, y - 15);
      ctx.lineTo(x + 16, y + 2);
      ctx.lineTo(x - 6, y + 8);
      ctx.closePath();
      ctx.fill();
      if (n.hp < n.maxHp) drawHpMini(x, y - 28, n.hp / n.maxHp);
    } else if (n.kind === 'bush') {
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(x - 12, y, 13, 0, TAU);
      ctx.arc(x + 10, y - 2, 14, 0, TAU);
      ctx.arc(x, y - 12, 12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = COLORS.berry;
      for (let i = 0; i < 5; i += 1) {
        const a = n.seed * TAU + i * 1.3;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 11, y - 4 + Math.sin(a) * 8, 3.2, 0, TAU);
        ctx.fill();
      }
    } else if (n.kind === 'shroom') {
      ctx.fillStyle = '#e8ddc0';
      ctx.fillRect(x - 2, y - 6, 4, 12);
      ctx.fillStyle = COLORS.shroomCap;
      ctx.beginPath();
      ctx.arc(x, y - 6, 10, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = COLORS.shroomSpot;
      ctx.beginPath();
      ctx.arc(x - 4, y - 10, 2, 0, TAU);
      ctx.arc(x + 4, y - 11, 2, 0, TAU);
      ctx.fill();
    } else if (n.kind === 'fiber') {
      ctx.strokeStyle = '#c8b25e';
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x + i * 5, y + 8);
        ctx.quadraticCurveTo(x + i * 6, y - 8, x + i * 9, y - 16 - Math.abs(i));
        ctx.stroke();
      }
    }
  }

  function drawHpMini(x, y, frac) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 14, y, 28, 5);
    ctx.fillStyle = '#7ed957';
    ctx.fillRect(x - 13, y + 1, 26 * clamp(frac, 0, 1), 3);
  }

  function drawCampfire(f, cam, time) {
    const x = f.x - cam.x;
    const y = f.y - cam.y;
    ctx.fillStyle = '#6e6e75';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 6, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a3a1e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 4);
    ctx.lineTo(x + 14, y + 4);
    ctx.moveTo(x + 14, y - 4);
    ctx.lineTo(x - 14, y + 4);
    ctx.stroke();
    if (f.fuel > 0) {
      const fl = 1 + Math.sin(f.flame * 11) * 0.14 + Math.sin(f.flame * 23) * 0.08;
      ctx.fillStyle = COLORS.fireOuter;
      ctx.beginPath();
      ctx.moveTo(x, y - 34 * fl);
      ctx.quadraticCurveTo(x + 13, y - 8, x, y + 2);
      ctx.quadraticCurveTo(x - 13, y - 8, x, y - 34 * fl);
      ctx.fill();
      ctx.fillStyle = COLORS.fireMid;
      ctx.beginPath();
      ctx.moveTo(x, y - 24 * fl);
      ctx.quadraticCurveTo(x + 8, y - 6, x, y + 2);
      ctx.quadraticCurveTo(x - 8, y - 6, x, y - 24 * fl);
      ctx.fill();
      ctx.fillStyle = COLORS.fireCore;
      ctx.beginPath();
      ctx.arc(x, y - 4, 5.5 * fl, 0, TAU);
      ctx.fill();
      // Fuel bar.
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 18, y + 18, 36, 5);
      ctx.fillStyle = COLORS.barFuel;
      ctx.fillRect(x - 17, y + 19, 34 * clamp(f.fuel / f.maxFuel, 0, 1), 3);
    }
  }

  function drawWall(w, cam) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(w.angle);
    ctx.fillStyle = COLORS.wallWood;
    ctx.fillRect(-26, -8, 52, 16);
    ctx.fillStyle = '#8a6a3e';
    ctx.fillRect(-26, -8, 52, 5);
    ctx.strokeStyle = '#4a3018';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-26, -14);
    ctx.lineTo(-14, -2);
    ctx.lineTo(-2, -14);
    ctx.lineTo(10, -2);
    ctx.lineTo(22, -14);
    ctx.stroke();
    ctx.restore();
  }

  function drawTorch(t, cam, time) {
    const x = t.x - cam.x;
    const y = t.y - cam.y;
    ctx.strokeStyle = '#5a3a1e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y - 6);
    ctx.stroke();
    const fl = 1 + Math.sin(t.flame * 13) * 0.15;
    ctx.fillStyle = COLORS.fireMid;
    ctx.beginPath();
    ctx.arc(x, y - 12, 7 * fl, 0, TAU);
    ctx.fill();
    ctx.fillStyle = COLORS.fireCore;
    ctx.beginPath();
    ctx.arc(x, y - 12, 3.5 * fl, 0, TAU);
    ctx.fill();
  }

  function drawWolf(w, cam, time, night, threat) {
    const x = w.x - cam.x;
    const y = w.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
    const bob = Math.sin(time * 9 + w.seed * 20) * 2;
    ctx.fillStyle = w.flash > 0 ? '#e8e0d0' : COLORS.wolf;
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 22, 12, 0, 0, TAU);
    ctx.fill();
    // Head, ears, tail.
    ctx.beginPath();
    ctx.arc(x + 20, y - 4 + bob, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = w.flash > 0 ? '#e8e0d0' : COLORS.wolfDark;
    ctx.beginPath();
    ctx.moveTo(x + 14, y - 12 + bob);
    ctx.lineTo(x + 18, y - 22 + bob);
    ctx.lineTo(x + 23, y - 12 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 2 + bob);
    ctx.lineTo(x - 32, y - 10 + bob + Math.sin(time * 6 + w.seed * 9) * 4);
    ctx.lineTo(x - 22, y + 6 + bob);
    ctx.closePath();
    ctx.fill();
    // Eyes glow at night; legs.
    ctx.fillStyle = night ? COLORS.wolfEye : '#2a2118';
    ctx.beginPath();
    ctx.arc(x + 24, y - 7 + bob, 3.2, 0, TAU);
    ctx.fill();
    if (night) {
      ctx.fillStyle = 'rgba(255, 90, 60, 0.35)';
      ctx.beginPath();
      ctx.arc(x + 24, y - 7 + bob, 7, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = COLORS.wolfDark;
    ctx.lineWidth = 3;
    for (const lx of [-12, -4, 6, 14]) {
      ctx.beginPath();
      ctx.moveTo(x + lx, y + 8 + bob);
      ctx.lineTo(x + lx + Math.sin(time * 9 + lx) * 3, y + 16);
      ctx.stroke();
    }
    if (w.hp < WOLF.hp) drawHpMini(x, y - 30, w.hp / WOLF.hp);
    // A hunting wolf at night warns the player with a red mark.
    if (threat) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 34);
    }
  }

  function drawPlayer(p, cam, time) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(time * 12) * 2.5 : Math.sin(time * 2.5) * 1;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 16, 15, 6, 0, 0, TAU);
    ctx.fill();
    // Axe swing arc.
    if (p.swing > 0) {
      const prog = 1 - p.swing / PLAYER.swingTime;
      const a0 = p.facing - PLAYER.swingArc + prog * PLAYER.swingArc * 2;
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, 44, a0 - 0.3, a0 + 0.3);
      ctx.stroke();
    }
    // Cloak body.
    ctx.fillStyle = p.hurt > 0 && Math.floor(time * 16) % 2 === 0 ? '#e8e0d0' : COLORS.playerCloak;
    ctx.beginPath();
    ctx.moveTo(x, y - 18 + bob);
    ctx.quadraticCurveTo(x + 14, y - 6, x + 12, y + 14);
    ctx.lineTo(x - 12, y + 14);
    ctx.quadraticCurveTo(x - 14, y - 6, x, y - 18 + bob);
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = COLORS.playerHood;
    ctx.beginPath();
    ctx.arc(x, y - 16 + bob, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = COLORS.playerSkin;
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.facing) * 4, y - 15 + bob + Math.sin(p.facing) * 3, 6, 0, TAU);
    ctx.fill();
    // Lantern in hand, swinging gently.
    const lx = x + Math.cos(p.facing) * 16;
    const ly = y + 6 + Math.sin(time * 3) * 2;
    ctx.strokeStyle = '#3a2a12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(p.facing) * 8, y + 2);
    ctx.lineTo(lx, ly - 4);
    ctx.stroke();
    ctx.fillStyle = '#2a1e08';
    ctx.fillRect(lx - 5, ly - 6, 10, 12);
    ctx.fillStyle = COLORS.fireCore;
    ctx.beginPath();
    ctx.arc(lx, ly, 4, 0, TAU);
    ctx.fill();
    if (p.eatFlash > 0) {
      ctx.fillStyle = 'rgba(154, 232, 138, 0.9)';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('yum!', x, y - 30);
    }
  }

  function drawPickups(state, cam, time) {
    for (const pk of state.pickups) {
      const x = pk.x - cam.x;
      const y = pk.y - cam.y + Math.sin(time * 4 + pk.x) * 2;
      ctx.fillStyle = '#8a4a2a';
      ctx.beginPath();
      ctx.ellipse(x, y, 10, 7, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c96a4a';
      ctx.beginPath();
      ctx.ellipse(x - 2, y - 2, 6, 4, -0.4, 0, TAU);
      ctx.fill();
    }
  }

  function drawFloats(state, cam) {
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    for (const f of state.floats) {
      ctx.globalAlpha = clamp(f.t, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  /** The night: a dark overlay with holes punched for lantern and firelight. */
  function drawLight(state, cam, time) {
    const dark = darknessAt(state.time);
    if (dark <= 0.01) return;
    const p = state.player;
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.fillStyle = `rgba(8, 12, 34, ${0.82 * dark})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, strength) => {
      const g = lctx.createRadialGradient(x, y, 6, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.7, `rgba(0,0,0,${strength * 0.7})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, TAU);
      lctx.fill();
    };
    hole(p.x - cam.x, p.y - cam.y, 220, 0.95);
    for (const f of state.campfires) {
      if (f.fuel > 0) {
        const flick = 1 + Math.sin(f.flame * 9) * 0.05;
        hole(f.x - cam.x, f.y - cam.y, BUILD.campfire.light * flick, 0.98);
      }
    }
    for (const t of state.torches) hole(t.x - cam.x, t.y - cam.y, BUILD.torch.light, 0.9);
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(light, 0, 0);
    // Warm tint around lit fires.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of state.campfires) {
      if (f.fuel <= 0) continue;
      const g = ctx.createRadialGradient(f.x - cam.x, f.y - cam.y, 4, f.x - cam.x, f.y - cam.y, 150);
      g.addColorStop(0, 'rgba(255, 150, 50, 0.20)');
      g.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x - cam.x, f.y - cam.y, 150, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Rain streaks over the world. */
  function drawRain(state, cam, time) {
    if (!state.rain) return;
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const rx = ((i * 137 + time * 700) % (VIEW_W + 40)) - 20;
      const ry = ((i * 211 + time * 900) % (VIEW_H + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
    }
    ctx.stroke();
  }

  function bar(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 5, y + h - 4);
  }

  /** Small vector icons for the inventory slots (drawn, never emoji: a
   * headless font may have no emoji glyphs). */
  function drawInvIcon(key, cx, cy) {
    if (key === 'wood') {
      ctx.fillStyle = '#7a5a34';
      ctx.fillRect(cx - 11, cy - 5, 22, 10);
      ctx.fillStyle = '#c8a06a';
      ctx.beginPath();
      ctx.arc(cx + 11, cy, 5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#5a3a1e';
      ctx.beginPath();
      ctx.arc(cx + 11, cy, 2, 0, TAU);
      ctx.fill();
    } else if (key === 'stone') {
      ctx.fillStyle = COLORS.rock;
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy + 6);
      ctx.lineTo(cx - 6, cy - 7);
      ctx.lineTo(cx + 5, cy - 8);
      ctx.lineTo(cx + 10, cy + 2);
      ctx.lineTo(cx + 5, cy + 7);
      ctx.closePath();
      ctx.fill();
    } else if (key === 'fiber') {
      ctx.strokeStyle = '#c8b25e';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(cx + i * 4, cy + 7);
        ctx.quadraticCurveTo(cx + i * 5, cy - 4, cx + i * 7, cy - 9);
        ctx.stroke();
      }
    } else if (key === 'berry') {
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(cx - 4, cy + 2, 7, 0, TAU);
      ctx.arc(cx + 5, cy, 7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = COLORS.berry;
      ctx.beginPath();
      ctx.arc(cx - 5, cy - 1, 2.6, 0, TAU);
      ctx.arc(cx + 4, cy - 3, 2.6, 0, TAU);
      ctx.arc(cx + 1, cy + 4, 2.6, 0, TAU);
      ctx.fill();
    } else if (key === 'mushroom') {
      ctx.fillStyle = '#e8ddc0';
      ctx.fillRect(cx - 2, cy - 2, 4, 9);
      ctx.fillStyle = COLORS.shroomCap;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 8, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = COLORS.shroomSpot;
      ctx.beginPath();
      ctx.arc(cx - 3, cy - 5, 1.6, 0, TAU);
      ctx.arc(cx + 3, cy - 6, 1.6, 0, TAU);
      ctx.fill();
    } else if (key === 'meat') {
      ctx.fillStyle = '#8a4a2a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 10, 6.5, -0.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c96a4a';
      ctx.beginPath();
      ctx.ellipse(cx - 2, cy - 1, 6, 3.5, -0.3, 0, TAU);
      ctx.fill();
    } else if (key === 'cooked') {
      ctx.fillStyle = '#a86a2e';
      ctx.beginPath();
      ctx.ellipse(cx - 1, cy, 9, 6.5, -0.3, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#e8ddc0';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + 7, cy - 3);
      ctx.lineTo(cx + 12, cy - 8);
      ctx.stroke();
      ctx.fillStyle = '#e8ddc0';
      ctx.beginPath();
      ctx.arc(cx + 12, cy - 8, 2.5, 0, TAU);
      ctx.fill();
    }
  }

  function drawHud(state, screen) {
    const p = state.player;
    // Top-left panel: day, clock, health, hunger.
    ctx.fillStyle = COLORS.hudBg;
    ctx.fillRect(14, 12, 300, 96);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(14, 12, 300, 96);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'left';
    const night = darknessAt(state.time) > 0.5;
    ctx.fillText(`Day ${state.day} of ${DAYS_TO_WIN}  ${night ? '☾' : '☀'} ${clockLabel(state.time)}`, 26, 36);
    bar(26, 46, 276, 16, p.hp / PLAYER.maxHp, COLORS.barHp, `HEALTH ${Math.ceil(p.hp)}`);
    bar(26, 68, 276, 16, p.hunger / PLAYER.maxHunger, COLORS.barHunger, `HUNGER ${Math.ceil(p.hunger)}`);
    // Day-progress strip under the panel.
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(26, 90, 276, 6);
    const dayFrac = state.time / DAY_LEN;
    ctx.fillStyle = night ? '#7a86c8' : '#ffd23e';
    ctx.fillRect(26, 90, 276 * dayFrac, 6);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '11px sans-serif';
    ctx.fillText(night ? 'NIGHT — wolves hunt' : state.time >= DUSK_START ? 'DUSK — get to firelight' : 'DAY — gather & build', 26, 104);

    // Top-right: objective + score.
    ctx.fillStyle = COLORS.hudBg;
    ctx.fillRect(VIEW_W - 314, 12, 300, 64);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.strokeRect(VIEW_W - 314, 12, 300, 64);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Survive until dawn of Day ${DAYS_TO_WIN + 1}`, VIEW_W - 26, 34);
    ctx.font = '13px sans-serif';
    ctx.fillText(`Wolves beaten: ${state.kills}   Gathered: ${state.gathered}`, VIEW_W - 26, 56);
    if (state.rain) {
      ctx.fillStyle = '#9ab8e8';
      ctx.fillText('Rain — fires burn twice as fast', VIEW_W - 26, 72);
    }

    // Bottom: inventory slots.
    const inv = p.inv;
    const items = [
      ['wood', 'Wood'],
      ['stone', 'Stone'],
      ['fiber', 'Fiber'],
      ['berry', 'Berry'],
      ['mushroom', 'Shroom'],
      ['meat', 'Meat'],
      ['cooked', 'Cooked'],
    ];
    const slotW = 62;
    const totalW = items.length * slotW + 10;
    const bx = (VIEW_W - totalW) / 2;
    const by = VIEW_H - 76;
    ctx.fillStyle = COLORS.hudBg;
    ctx.fillRect(bx - 6, by - 6, totalW + 12, 68);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.strokeRect(bx - 6, by - 6, totalW + 12, 68);
    ctx.textAlign = 'center';
    items.forEach(([key, label], i) => {
      const sx = bx + i * slotW;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(sx, by, slotW - 6, 56);
      drawInvIcon(key, sx + (slotW - 6) / 2, by + 16);
      ctx.fillStyle = COLORS.hudText;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(String(inv[key] ?? 0), sx + (slotW - 6) / 2, by + 42);
      ctx.font = '9px sans-serif';
      ctx.fillStyle = '#c8b890';
      ctx.fillText(label, sx + (slotW - 6) / 2, by + 53);
    });

    // Build hints, bottom-left.
    ctx.fillStyle = COLORS.hudBg;
    ctx.fillRect(14, VIEW_H - 108, 268, 92);
    ctx.strokeStyle = COLORS.hudBorder;
    ctx.strokeRect(14, VIEW_H - 108, 268, 92);
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'left';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Build (stand & press):', 24, VIEW_H - 88);
    ctx.font = '12px sans-serif';
    ctx.fillText('1  Campfire — 5 wood + 3 stone', 24, VIEW_H - 68);
    ctx.fillText('2  Spike wall — 4 wood', 24, VIEW_H - 50);
    ctx.fillText('3  Torch — 2 wood + 1 fiber', 24, VIEW_H - 32);
    ctx.fillText('Q eat · C cook at fire · F stoke fire', 24, VIEW_H - 18);

    // Message toast.
    if (state.messageT > 0 && state.message) {
      ctx.globalAlpha = clamp(state.messageT, 0, 1);
      ctx.font = 'bold 16px sans-serif';
      const w = ctx.measureText(state.message).width + 28;
      ctx.fillStyle = COLORS.hudBg;
      ctx.fillRect((VIEW_W - w) / 2, 122, w, 34);
      ctx.strokeStyle = COLORS.hudBorder;
      ctx.strokeRect((VIEW_W - w) / 2, 122, w, 34);
      ctx.fillStyle = COLORS.hudText;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW_W / 2, 145);
      ctx.globalAlpha = 1;
    }

    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 12, 20, 0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = COLORS.hudText;
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2 - 10);
      ctx.font = '17px sans-serif';
      ctx.fillText('Press P or click to keep playing', VIEW_W / 2, VIEW_H / 2 + 24);
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = '#101c10';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // A little painted forest behind the title.
    ctx.fillStyle = COLORS.grassDark;
    ctx.fillRect(0, VIEW_H - 190, VIEW_W, 190);
    for (let i = 0; i < 14; i += 1) {
      const tx = 60 + i * 88 + ((i * 37) % 40);
      ctx.fillStyle = COLORS.treeTrunk;
      ctx.fillRect(tx - 5, VIEW_H - 150, 10, 60);
      ctx.fillStyle = i % 2 ? COLORS.treeLeaf : COLORS.treeLeafLight;
      ctx.beginPath();
      ctx.arc(tx, VIEW_H - 170, 42, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = COLORS.fireCore;
    ctx.beginPath();
    ctx.arc(VIEW_W - 180, 120, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 210, 62, 0.25)';
    ctx.beginPath();
    ctx.arc(VIEW_W - 180, 120, 60, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2e8c8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('LANTERNFALL', VIEW_W / 2, 190);
    ctx.font = 'italic 24px Georgia, serif';
    ctx.fillStyle = '#d8c08a';
    ctx.fillText('Survive the Emberwood — five days, five nights', VIEW_W / 2, 232);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#f2e8c8';
    const lines = [
      'WASD / arrows — walk      Mouse click — swing your axe',
      'Chop trees, mine stone, pick berries — then build a campfire (1),',
      'a spike wall (2) or a torch (3) before dark. Wolves hunt at night:',
      'firelight keeps them back, your axe and a cooked meal keep you alive.',
      'Q — eat    C — cook meat at the fire    F — stoke the fire    P — pause',
      'Survive until dawn of Day 6 to win. Hunger never stops falling.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 28));
    if (best > 0) {
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText(`Best so far: survived ${best} day${best === 1 ? '' : 's'}`, VIEW_W / 2, 300 + lines.length * 28 + 10);
    }
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Press SPACE or click to start', VIEW_W / 2, VIEW_H - 60);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(20, 6, 6, 0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f2e8c8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText('The wood claims you', VIEW_W / 2, 240);
    ctx.font = '20px sans-serif';
    ctx.fillText(`You survived ${state.day - 1} day${state.day - 1 === 1 ? '' : 's'} · ${state.kills} ${state.kills === 1 ? 'wolf' : 'wolves'} beaten · ${state.gathered} things gathered`, VIEW_W / 2, 292);
    ctx.fillText(`Best: ${Math.max(best, state.day - 1)} day${Math.max(best, state.day - 1) === 1 ? '' : 's'}`, VIEW_W / 2, 326);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Press SPACE or click to try again', VIEW_W / 2, 400);
  }

  function drawWin(state, best) {
    ctx.fillStyle = 'rgba(16, 28, 16, 0.85)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffd23e';
    ctx.textAlign = 'center';
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText('Dawn of Day 6 — you lived!', VIEW_W / 2, 240);
    ctx.fillStyle = '#f2e8c8';
    ctx.font = '20px sans-serif';
    ctx.fillText(`Five nights in the Emberwood · ${state.kills} ${state.kills === 1 ? 'wolf' : 'wolves'} beaten · ${state.gathered} things gathered · ${state.built} things built`, VIEW_W / 2, 292);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('Press SPACE or click to play again', VIEW_W / 2, 400);
  }

  function draw(state, screen, best, timeMs) {
    const time = timeMs / 1000;
    const p = state.player;
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 30 : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 30 : 0;
    const cam = {
      x: clamp(p.x - VIEW_W / 2 + shakeX, 0, WORLD_W - VIEW_W),
      y: clamp(p.y - VIEW_H / 2 + shakeY, 0, WORLD_H - VIEW_H),
    };
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      return;
    }
    // Painter's order: ground, pickups, buildings, nodes (south-first), wolves, player.
    drawGround(cam, state);
    drawPickups(state, cam, time);
    for (const f of state.campfires) drawCampfire(f, cam, time);
    for (const t of state.torches) drawTorch(t, cam, time);
    for (const w of state.walls) drawWall(w, cam);
    const sorted = [...state.nodes].sort((a, b) => a.y - b.y);
    for (const n of sorted) drawNode(n, cam, time);
    for (const w of state.wolves) {
      const d = Math.hypot(w.x - p.x, w.y - p.y);
      drawWolf(w, cam, time, darknessAt(state.time) > 0.5, d < 460);
    }
    drawPlayer(p, cam, time);
    drawFloats(state, cam);
    drawRain(state, cam, time);
    drawLight(state, cam, time);
    drawHud(state, screen);
    if (screen === SCREEN_OVER) drawOver(state, best);
    if (screen === SCREEN_WIN) drawWin(state, best);
  }

  return { draw, resize };
}
