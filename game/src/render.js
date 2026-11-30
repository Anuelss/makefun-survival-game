// EMBERFALL's painter: the vale, its creatures and its light, then the HUD and
// the screens. Everything is drawn from the world state each frame — no images,
// no fonts loaded, only canvas shapes — so the game runs from its own files.
import { BUILD, CYCLE_SECONDS, DAY_FRACTION, DAYS_TO_WIN, NODE, PLAYER, VIEW, WOLF, WORLD } from './config.js';
import { clamp, hash2 } from './random.js';
import { POND } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE = WORLD.tile;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightCtx = lightCanvas.getContext('2d');

  function resize() {
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      lightCanvas.width = w;
      lightCanvas.height = h;
    }
  }

  function cameraFor(state) {
    const w = canvas.width;
    const h = canvas.height;
    return {
      x: clamp(state.player.x - w / 2, 0, Math.max(0, WORLD.width - w)),
      y: clamp(state.player.y - h / 2, 0, Math.max(0, WORLD.height - h)),
      w,
      h,
    };
  }

  function daylight(tod) {
    // 1 at noon, ~0.72 at dawn/dusk, 0 at night.
    if (tod < DAY_FRACTION) return 0.72 + 0.28 * Math.sin((tod / DAY_FRACTION) * Math.PI);
    return 0;
  }

  function drawGround(cam, tod) {
    const x0 = Math.floor(cam.x / TILE);
    const y0 = Math.floor(cam.y / TILE);
    const x1 = Math.ceil((cam.x + cam.w) / TILE);
    const y1 = Math.ceil((cam.y + cam.h) / TILE);
    for (let ty = y0; ty <= y1; ty += 1) {
      for (let tx = x0; tx <= x1; tx += 1) {
        const h = hash2(tx, ty);
        const g = 100 + Math.floor(h * 12);
        ctx.fillStyle = `rgb(${56 + Math.floor(h * 8)}, ${g + 14}, ${46 + Math.floor(h * 6)})`;
        ctx.fillRect(tx * TILE - cam.x, ty * TILE - cam.y, TILE + 1, TILE + 1);
        // Grass tufts and wildflowers, fixed by the tile hash.
        if (h > 0.62) {
          ctx.strokeStyle = 'rgba(30,70,32,0.7)';
          ctx.lineWidth = 2;
          const gx = tx * TILE + 14 + h * 30 - cam.x;
          const gy = ty * TILE + 18 + ((h * 977) % 1) * 28 - cam.y;
          ctx.beginPath();
          ctx.moveTo(gx, gy);
          ctx.lineTo(gx - 3, gy - 9);
          ctx.moveTo(gx + 4, gy);
          ctx.lineTo(gx + 6, gy - 8);
          ctx.stroke();
        }
        if (h > 0.93) {
          ctx.fillStyle = h > 0.97 ? '#e8e36a' : '#d97b9c';
          ctx.beginPath();
          ctx.arc(tx * TILE + 32 - cam.x, ty * TILE + 30 - cam.y, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // The pond, ringed with reeds.
    ctx.fillStyle = '#2e6d8a';
    ctx.beginPath();
    ctx.ellipse(POND.x - cam.x, POND.y - cam.y, POND.rx, POND.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f88a8';
    ctx.beginPath();
    ctx.ellipse(POND.x - cam.x, POND.y - cam.y, POND.rx - 16, POND.ry - 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(52,110,60,0.9)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2;
      const rx = POND.x + Math.cos(a) * (POND.rx + 4);
      const ry = POND.y + Math.sin(a) * (POND.ry + 4);
      ctx.beginPath();
      ctx.moveTo(rx - cam.x, ry - cam.y);
      ctx.lineTo(rx - cam.x, ry - 12 - cam.y);
      ctx.stroke();
    }
  }

  function drawTree(node, cam, elapsed) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    const sway = Math.sin(elapsed * 0.9 + node.sway) * 3;
    if (!node.alive) {
      ctx.fillStyle = '#6b4a2c';
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a613a';
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = '#5d4126';
    ctx.fillRect(x - 7, y - 6, 14, 26);
    ctx.fillStyle = '#2e5d2a';
    ctx.beginPath();
    ctx.arc(x + sway, y - 34, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a7a34';
    ctx.beginPath();
    ctx.arc(x - 10 + sway, y - 46, 20, 0, Math.PI * 2);
    ctx.arc(x + 12 + sway, y - 48, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4c9a44';
    ctx.beginPath();
    ctx.arc(x + sway, y - 56, 13, 0, Math.PI * 2);
    ctx.fill();
    if (node.hp < node.maxHp) drawNodeHp(node, x, y - 78);
  }

  function drawRock(node, cam) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    ctx.fillStyle = '#7d838c';
    ctx.beginPath();
    ctx.moveTo(x - 26, y + 8);
    ctx.lineTo(x - 14, y - 20);
    ctx.lineTo(x + 12, y - 24);
    ctx.lineTo(x + 26, y + 2);
    ctx.lineTo(x + 16, y + 14);
    ctx.lineTo(x - 16, y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 20);
    ctx.lineTo(x + 12, y - 24);
    ctx.lineTo(x + 6, y - 6);
    ctx.lineTo(x - 10, y - 4);
    ctx.closePath();
    ctx.fill();
    if (node.hp < node.maxHp) drawNodeHp(node, x, y - 36);
  }

  function drawBush(node, cam) {
    const x = node.x - cam.x;
    const y = node.y - cam.y;
    ctx.fillStyle = '#2c5c2e';
    ctx.beginPath();
    ctx.arc(x - 12, y, 16, 0, Math.PI * 2);
    ctx.arc(x + 12, y - 2, 16, 0, Math.PI * 2);
    ctx.arc(x, y - 12, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c94f5e';
    for (const [dx, dy] of [[-14, -4], [4, -14], [14, 2], [-2, 6]]) {
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawNodeHp(node, x, y) {
    const w = 40;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - w / 2, y, w, 6);
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(x - w / 2, y, (w * node.hp) / node.maxHp, 6);
  }

  function drawCampfire(b, cam, elapsed) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    ctx.fillStyle = '#6f6f6f';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d4126';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 4);
    ctx.lineTo(x + 14, y + 4);
    ctx.moveTo(x + 14, y - 4);
    ctx.lineTo(x - 14, y + 4);
    ctx.stroke();
    const flick = 1 + Math.sin(elapsed * 11 + b.flicker) * 0.12 + Math.sin(elapsed * 23 + b.flicker * 2) * 0.08;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(x, y - 26 * flick);
    ctx.quadraticCurveTo(x + 12, y - 6, x, y + 4);
    ctx.quadraticCurveTo(x - 12, y - 6, x, y - 26 * flick);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(x, y - 16 * flick);
    ctx.quadraticCurveTo(x + 7, y - 2, x, y + 4);
    ctx.quadraticCurveTo(x - 7, y - 2, x, y - 16 * flick);
    ctx.fill();
  }

  function drawTorch(b, cam, elapsed) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    ctx.strokeStyle = '#5d4126';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y - 12);
    ctx.stroke();
    const flick = 1 + Math.sin(elapsed * 13 + b.flicker) * 0.15;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.arc(x, y - 16, 7 * flick, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.arc(x, y - 16, 4 * flick, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWall(b, cam) {
    const x = b.x - cam.x;
    const y = b.y - cam.y;
    const half = BUILD.wall.half;
    ctx.fillStyle = '#7a5a34';
    roundRect(ctx, x - half, y - half, half * 2, half * 2, 6);
    ctx.fill();
    ctx.strokeStyle = '#5d4126';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 18, y - half + 4);
      ctx.lineTo(x + i * 18, y + half - 4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3f2f1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - half, y);
    ctx.lineTo(x + half, y);
    ctx.stroke();
  }

  function drawWolf(wolf, cam, night) {
    const x = wolf.x - cam.x;
    const y = wolf.y - cam.y;
    ctx.fillStyle = '#4a4a55';
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail, head, ears.
    ctx.strokeStyle = '#4a4a55';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - 24, y);
    ctx.quadraticCurveTo(x - 38, y - 8, x - 34, y - 18);
    ctx.stroke();
    ctx.fillStyle = '#5d5d6a';
    ctx.beginPath();
    ctx.arc(x + 22, y - 8, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + 14, y - 18);
    ctx.lineTo(x + 18, y - 30);
    ctx.lineTo(x + 24, y - 18);
    ctx.closePath();
    ctx.fill();
    // Eyes glow after dark.
    ctx.fillStyle = night ? '#ff5a4e' : '#ffd97a';
    ctx.beginPath();
    ctx.arc(x + 26, y - 11, 2.6, 0, Math.PI * 2);
    ctx.arc(x + 18, y - 11, 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.hp < WOLF.maxHealth) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - 20, y - 40, 40, 5);
      ctx.fillStyle = '#e05a4e';
      ctx.fillRect(x - 20, y - 40, (40 * wolf.hp) / WOLF.maxHealth, 5);
    }
  }

  function drawPlayer(p, cam, elapsed) {
    const x = p.x - cam.x;
    const y = p.y - cam.y;
    const bob = p.moving ? Math.sin(elapsed * 14) * 2 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + 18, 18, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cloak, hood, face.
    ctx.fillStyle = '#2e6f6a';
    ctx.beginPath();
    ctx.moveTo(x, y - 24 + bob);
    ctx.quadraticCurveTo(x + 17, y - 6 + bob, x + 13, y + 16);
    ctx.lineTo(x - 13, y + 16);
    ctx.quadraticCurveTo(x - 17, y - 6 + bob, x, y - 24 + bob);
    ctx.fill();
    ctx.fillStyle = '#245c58';
    ctx.beginPath();
    ctx.arc(x, y - 20 + bob, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(x + Math.cos(p.facing) * 3, y - 19 + bob + Math.sin(p.facing) * 3, 7.5, 0, Math.PI * 2);
    ctx.fill();
    // Axe: rests on the shoulder, sweeps in an arc while swinging.
    const swingArc = p.swing > 0 ? (1 - p.swing / PLAYER.swingSeconds) * Math.PI * 1.2 - 0.6 : 0;
    const axeAngle = p.facing + swingArc;
    const hx = x + Math.cos(axeAngle) * 20;
    const hy = y - 4 + bob + Math.sin(axeAngle) * 20;
    ctx.strokeStyle = '#6b4a2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y - 2 + bob);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(hx + Math.cos(axeAngle) * 7, hy + Math.sin(axeAngle) * 7, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(state, cam) {
    for (const pt of state.particles) {
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.kind === 'leaf' ? '#4c9a44' : pt.kind === 'chip' ? '#9aa0a8' : pt.kind === 'berry' ? '#c94f5e' : '#ffd97a';
      ctx.beginPath();
      ctx.arc(pt.x - cam.x, pt.y - cam.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const f of state.floats) {
      ctx.globalAlpha = clamp(f.life, 0, 1);
      ctx.fillStyle = f.color;
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawLighting(state, cam, tod, elapsed) {
    const night = tod >= DAY_FRACTION;
    const light = daylight(tod);
    lightCtx.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
    if (!night && light > 0.85) return;
    const alpha = night ? 0.62 : 0.28 * (1 - light);
    lightCtx.fillStyle = `rgba(8, 12, 34, ${alpha})`;
    lightCtx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightCtx.globalCompositeOperation = 'destination-out';
    const holes = [];
    holes.push({ x: state.player.x - cam.x, y: state.player.y - cam.y, r: 210 });
    for (const b of state.buildings) {
      if (b.kind === 'campfire') holes.push({ x: b.x - cam.x, y: b.y - cam.y, r: BUILD.campfire.lightRadius * (0.94 + Math.sin(elapsed * 9 + b.flicker) * 0.06) });
      if (b.kind === 'torch') holes.push({ x: b.x - cam.x, y: b.y - cam.y, r: BUILD.torch.lightRadius });
    }
    for (const hole of holes) {
      const g = lightCtx.createRadialGradient(hole.x, hole.y, 10, hole.x, hole.y, hole.r);
      g.addColorStop(0, 'rgba(0,0,0,0.96)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
      lightCtx.fill();
    }
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm firelight tint over the lit ground.
    if (night) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const b of state.buildings) {
        if (b.kind !== 'campfire' && b.kind !== 'torch') continue;
        const r = b.kind === 'campfire' ? 150 : 90;
        const g = ctx.createRadialGradient(b.x - cam.x, b.y - cam.y, 4, b.x - cam.x, b.y - cam.y, r);
        g.addColorStop(0, 'rgba(255, 150, 50, 0.16)');
        g.addColorStop(1, 'rgba(255, 150, 50, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x - cam.x, b.y - cam.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawRain(state, cam) {
    if (!state.rain.active) return;
    ctx.strokeStyle = 'rgba(180, 200, 220, 0.35)';
    ctx.lineWidth = 1.5;
    const t = state.elapsed * 900;
    for (let i = 0; i < 70; i += 1) {
      const sx = ((i * 173 + t) % (cam.w + 40)) - 20;
      const sy = ((i * 311 + t * 1.7) % (cam.h + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 6, sy + 16);
      ctx.stroke();
    }
  }

  function bar(x, y, w, h, frac, fill, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 6);
    ctx.fill();
    ctx.fillStyle = '#20242e';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, w * clamp(frac, 0, 1)), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h - 4);
    if (text) {
      ctx.textAlign = 'right';
      ctx.fillText(text, x + w - 6, y + h - 4);
    }
  }

  function drawHud(state, screen, buildKind, mouse) {
    const p = state.player;
    const tod = (state.elapsed % CYCLE_SECONDS) / CYCLE_SECONDS;
    const night = tod >= DAY_FRACTION;
    // Health + hunger, top left.
    bar(18, 16, 220, 18, p.health / PLAYER.maxHealth, p.health > 30 ? '#e05a4e' : '#ff2e2e', '♥ HEALTH', `${Math.ceil(p.health)}`);
    bar(18, 42, 220, 18, p.hunger / PLAYER.maxHunger, '#e8a13c', '◆ HUNGER', `${Math.ceil(p.hunger)}`);
    // Day + sun/moon dial, top centre.
    const cx = canvas.width / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(ctx, cx - 130, 12, 260, 44, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${Math.min(state.day, DAYS_TO_WIN)} / ${DAYS_TO_WIN}`, cx, 31);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = night ? '#9db8e8' : '#ffd97a';
    ctx.fillText(night ? '☾ Night — wolves hunt' : state.rain.active ? '☂ Rain' : '☀ Day — gather and build', cx, 49);
    // Sun/moon arc.
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, 84, 26, Math.PI, 0);
    ctx.stroke();
    const arcT = night ? (tod - DAY_FRACTION) / (1 - DAY_FRACTION) : tod / DAY_FRACTION;
    const ax = cx - 26 * Math.cos(arcT * Math.PI);
    const ay = 84 - 26 * Math.sin(arcT * Math.PI);
    ctx.fillStyle = night ? '#dfe8ff' : '#ffd94d';
    ctx.beginPath();
    ctx.arc(ax, ay, 7, 0, Math.PI * 2);
    ctx.fill();
    // Objective, top right.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    const objective = state.over === 'won'
      ? 'You survived the Long Night'
      : state.day === 1 && state.stats.built === 0
        ? 'Objective: gather wood + stone, build a campfire'
        : night
          ? 'Objective: stay by the fire — survive the night'
          : `Objective: survive to dawn of day ${DAYS_TO_WIN + 1}`;
    ctx.fillText(objective, canvas.width - 18, 28);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = '#cfd6e4';
    ctx.fillText(`Wolves slain ${state.stats.wolvesSlain} · Built ${state.stats.built} · Gathered ${state.stats.gathered}`, canvas.width - 18, 46);
    // Hotbar, bottom centre.
    const items = [
      ['🪵 Wood', state.inventory.wood],
      ['🪨 Stone', state.inventory.stone],
      ['🫐 Berry', state.inventory.berry],
      ['🍖 Meat', state.inventory.meat],
    ];
    const slotW = 118;
    const totalW = slotW * items.length;
    const sx = (canvas.width - totalW) / 2;
    const sy = canvas.height - 58;
    items.forEach(([label, count], i) => {
      const x = sx + i * slotW;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(ctx, x + 3, sy, slotW - 6, 42, 8);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 12, sy + 18);
      ctx.textAlign = 'right';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(String(count), x + slotW - 14, sy + 34);
      ctx.textAlign = 'left';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = '#cfd6e4';
      ctx.fillText(i === 0 ? 'chop trees' : i === 1 ? 'mine rocks' : 'Q to eat', x + 12, sy + 34);
    });
    // Controls hint, bottom right, clear of the hotbar.
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(
      buildKind ? `Building: ${buildKind} — click to place (B to change, Esc to cancel)` : 'B build · Q eat · Shift sprint · P pause · M mute',
      canvas.width - 18,
      canvas.height - 18,
    );
    // Toasts, under the dial.
    ctx.textAlign = 'center';
    state.toasts.forEach((t, i) => {
      ctx.globalAlpha = clamp(t.life, 0, 1);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(t.text, canvas.width / 2, 116 + i * 22);
    });
    ctx.globalAlpha = 1;
    void mouse;
    void screen;
  }

  function drawBuildGhost(state, cam, buildKind, mouse) {
    if (!buildKind) return;
    const wx = mouse.x + cam.x;
    const wy = mouse.y + cam.y;
    ctx.globalAlpha = 0.55;
    if (buildKind === 'campfire') {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(wx, wy, 22, 0, Math.PI * 2);
      ctx.fill();
    } else if (buildKind === 'torch') {
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(wx, wy, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7a5a34';
      roundRect(ctx, wx - BUILD.wall.half, wy - BUILD.wall.half, BUILD.wall.half * 2, BUILD.wall.half * 2, 6);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const cost = BUILD[buildKind];
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${buildKind} — ${cost.wood} wood${cost.stone ? ` + ${cost.stone} stone` : ''}`, wx, wy - 34);
  }

  function panel(title, lines, accent) {
    const w = 640;
    const h = 120 + lines.length * 30;
    const x = (canvas.width - w) / 2;
    const y = (canvas.height - h) / 2;
    ctx.fillStyle = 'rgba(10, 14, 26, 0.88)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, canvas.width / 2, y + 62);
    ctx.fillStyle = '#fff';
    ctx.font = '17px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, canvas.width / 2, y + 102 + i * 30));
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(8, 12, 26, 0.45)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lines = [
      'Survive 5 days in Emberfall Vale — gather, build, and outlast the ash wolves.',
      'WASD move · Click to chop, mine and fight · Q eat · B build · Shift sprint',
      'Chop trees, mine rocks, pick berries — raise a campfire before dark.',
      best > 0 ? `Best run: ${best} day${best === 1 ? '' : 's'} survived.` : 'Your first dawn awaits.',
      'Press Space or click to begin.',
    ];
    panel('EMBERFALL', lines, '#ffd97a');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 12, 26, 0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    panel('PAUSED', ['Press P or Space to keep surviving.'], '#9db8e8');
  }

  function drawGameOver(state, best) {
    ctx.fillStyle = state.over === 'won' ? 'rgba(20, 30, 12, 0.55)' : 'rgba(12, 8, 18, 0.6)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const lines = state.over === 'won'
      ? [
          'Dawn of day 6 breaks — you outlasted the Long Night.',
          `Gathered ${state.stats.gathered} · Built ${state.stats.built} · Wolves slain ${state.stats.wolvesSlain} · Meals eaten ${state.stats.eaten}`,
          'Press Space or click to play again.',
        ]
      : [
          `The Long Night claims you on day ${state.day}.`,
          `Gathered ${state.stats.gathered} · Built ${state.stats.built} · Wolves slain ${state.stats.wolvesSlain} · Best: ${best} day${best === 1 ? '' : 's'}`,
          'Press Space or click to try again.',
        ];
    panel(state.over === 'won' ? 'YOU SURVIVED' : 'THE NIGHT CLAIMS YOU', lines, state.over === 'won' ? '#ffd97a' : '#e05a4e');
  }

  function draw(state, screen, best, buildKind, mouse) {
    resize();
    const cam = cameraFor(state);
    const tod = (state.elapsed % CYCLE_SECONDS) / CYCLE_SECONDS;
    const night = tod >= DAY_FRACTION;
    const elapsed = state.elapsed;
    drawGround(cam, tod);
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, draw: () => (node.kind === 'tree' ? drawTree(node, cam, elapsed) : node.kind === 'rock' ? drawRock(node, cam) : drawBush(node, cam)) });
    for (const b of state.buildings) drawables.push({ y: b.y, draw: () => (b.kind === 'campfire' ? drawCampfire(b, cam, elapsed) : b.kind === 'torch' ? drawTorch(b, cam, elapsed) : drawWall(b, cam)) });
    for (const wolf of state.wolves) drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, cam, night) });
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state.player, cam, elapsed) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    drawParticles(state, cam);
    drawLighting(state, cam, tod, elapsed);
    drawRain(state, cam);
    if (screen === SCREEN_PLAY) drawBuildGhost(state, cam, buildKind, mouse);
    drawHud(state, screen, buildKind, mouse);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawGameOver(state, best);
  }

  return { draw, cameraFor };
}
