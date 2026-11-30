// EMBERFALL's simulation: the vale, its trees, rocks and berry bushes, the ash
// wolves that hunt at night, hunger and health, gathering and building. The step
// is fixed (1/60 s) and driven only by its seeded RNG and the player's input, so
// the same seed and the same inputs always play the same game.
import {
  BUILD,
  BUILD_ORDER,
  CYCLE_SECONDS,
  DAY_FRACTION,
  DAYS_TO_WIN,
  FOOD,
  NODE,
  PLAYER,
  WEATHER,
  WOLF,
  WORLD,
} from './config.js';
import { clamp, createRandom, distanceSquared } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_DAY = 4;
export const EVENT_NIGHT = 8;

export const POND = { x: 1980, y: 480, rx: 280, ry: 180 };
const SPAWN = { x: WORLD.width / 2, y: WORLD.height / 2 };
const NODE_COUNTS = { tree: 52, rock: 20, bush: 18 };

function inPond(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy < 1;
}

function scatterNodes(random) {
  const nodes = [];
  for (const kind of Object.keys(NODE_COUNTS)) {
    let placed = 0;
    let tries = 0;
    while (placed < NODE_COUNTS[kind] && tries < 800) {
      tries += 1;
      const x = random.range(90, WORLD.width - 90);
      const y = random.range(90, WORLD.height - 90);
      if (inPond(x, y)) continue;
      if (distanceSquared(x, y, SPAWN.x, SPAWN.y) < 150 * 150) continue;
      let clear = true;
      for (const other of nodes) {
        if (distanceSquared(x, y, other.x, other.y) < 78 * 78) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      nodes.push({ kind, x, y, hp: NODE[kind].hits, maxHp: NODE[kind].hits, alive: true, regrow: 0, sway: random.range(0, Math.PI * 2) });
      placed += 1;
    }
  }
  return nodes;
}

function pushOutOfCircle(px, py, radius, cx, cy, cr) {
  const dx = px - cx;
  const dy = py - cy;
  const d2 = dx * dx + dy * dy;
  const min = radius + cr;
  if (d2 >= min * min || d2 === 0) return { x: px, y: py };
  const d = Math.sqrt(d2);
  return { x: cx + (dx / d) * min, y: cy + (dy / d) * min };
}

function pushOutOfRect(px, py, radius, wall) {
  const half = BUILD.wall.half;
  const nx = clamp(px, wall.x - half, wall.x + half);
  const ny = clamp(py, wall.y - half, wall.y + half);
  const dx = px - nx;
  const dy = py - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= radius * radius) return { x: px, y: py };
  if (d2 === 0) return { x: px, y: py - radius - half };
  const d = Math.sqrt(d2);
  return { x: nx + (dx / d) * radius, y: ny + (dy / d) * radius };
}

export function createWorld(random) {
  const state = {
    seed: 0,
    day: 1,
    elapsed: 0,
    player: { x: SPAWN.x, y: SPAWN.y, facing: -Math.PI / 2, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, swing: 0, swingCd: 0, moving: false },
    inventory: { wood: 0, stone: 0, berry: 0, meat: 0 },
    nodes: [],
    buildings: [],
    wolves: [],
    particles: [],
    floats: [],
    toasts: [],
    rain: { active: false, until: 0, nextAt: 40 },
    stats: { gathered: 0, built: 0, wolvesSlain: 0, eaten: 0 },
    over: null,
    nightAnnounced: false,
    loneWolfDay: 0,
    spawnTimer: 6,
  };

  function reset(seed) {
    const rng = seed === undefined ? random : createRandom(seed);
    state.seed = seed === undefined ? 0 : seed;
    state.day = 1;
    state.elapsed = 0;
    state.player = { x: SPAWN.x, y: SPAWN.y, facing: -Math.PI / 2, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, swing: 0, swingCd: 0, moving: false };
    state.inventory = { wood: 0, stone: 0, berry: 0, meat: 0 };
    state.nodes = scatterNodes(rng);
    state.buildings = [];
    state.wolves = [];
    state.particles = [];
    state.floats = [];
    state.toasts = [];
    state.rain = { active: false, until: 0, nextAt: 40 };
    state.stats = { gathered: 0, built: 0, wolvesSlain: 0, eaten: 0 };
    state.over = null;
    state.nightAnnounced = false;
    state.loneWolfDay = 0;
    state.spawnTimer = 6;
    toast('Survive 5 days. Gather wood and stone — build a campfire before dark.');
  }

  function toast(text) {
    state.toasts.push({ text, life: 4 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function floatText(x, y, text, color) {
    state.floats.push({ x, y, text, color, life: 1.2 });
    if (state.floats.length > 24) state.floats.shift();
  }

  function burst(x, y, kind, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random.next() * Math.PI * 2;
      const v = random.range(speed * 0.4, speed);
      state.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: random.range(0.4, 0.9), maxLife: 0.9, kind, size: random.range(2, 5) });
    }
    if (state.particles.length > 320) state.particles.splice(0, state.particles.length - 320);
  }

  function isNight() {
    return (state.elapsed % CYCLE_SECONDS) / CYCLE_SECONDS >= DAY_FRACTION;
  }

  function timeOfDay() {
    return (state.elapsed % CYCLE_SECONDS) / CYCLE_SECONDS;
  }

  function nearestNode(kind, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const node of state.nodes) {
      if (!node.alive || (kind && node.kind !== kind)) continue;
      const d = distanceSquared(x, y, node.x, node.y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  function nearestWolf(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const wolf of state.wolves) {
      const d = distanceSquared(x, y, wolf.x, wolf.y);
      if (d < bestD) {
        bestD = d;
        best = wolf;
      }
    }
    return best;
  }

  function nearCampfire(x, y, radius) {
    for (const b of state.buildings) {
      if (b.kind === 'campfire' && distanceSquared(x, y, b.x, b.y) < radius * radius) return b;
    }
    return null;
  }

  function canPlace(kind, x, y) {
    if (x < 60 || x > WORLD.width - 60 || y < 60 || y > WORLD.height - 60) return false;
    if (inPond(x, y)) return false;
    for (const node of state.nodes) {
      if (node.alive && distanceSquared(x, y, node.x, node.y) < 70 * 70) return false;
    }
    for (const b of state.buildings) {
      if (distanceSquared(x, y, b.x, b.y) < 64 * 64) return false;
    }
    if (distanceSquared(x, y, state.player.x, state.player.y) < 56 * 56) return false;
    return true;
  }

  function tryBuild(kind, x, y, audio) {
    const cost = BUILD[kind];
    if (state.inventory.wood < cost.wood || state.inventory.stone < cost.stone) {
      toast(`Need ${cost.wood} wood${cost.stone ? ` + ${cost.stone} stone` : ''} for a ${kind}.`);
      return false;
    }
    if (distanceSquared(x, y, state.player.x, state.player.y) > 220 * 220) {
      toast('Too far to build there — walk closer.');
      return false;
    }
    if (!canPlace(kind, x, y)) {
      toast('No room to build here.');
      return false;
    }
    state.inventory.wood -= cost.wood;
    state.inventory.stone -= cost.stone;
    state.buildings.push({ kind, x, y, lit: true, flicker: random.next() * 10 });
    state.stats.built += 1;
    burst(x, y, 'spark', 14, 90);
    floatText(x, y - 30, kind === 'wall' ? 'Palisade raised' : kind === 'campfire' ? 'Campfire lit' : 'Torch planted', '#ffd97a');
    audio.build();
    return true;
  }

  function eat(audio) {
    if (state.inventory.berry > 0) {
      state.inventory.berry -= 1;
      state.player.hunger = clamp(state.player.hunger + FOOD.berry, 0, PLAYER.maxHunger);
      state.stats.eaten += 1;
      floatText(state.player.x, state.player.y - 34, `+${FOOD.berry} hunger`, '#9be37a');
      audio.eat();
      return true;
    }
    if (state.inventory.meat > 0) {
      state.inventory.meat -= 1;
      state.player.hunger = clamp(state.player.hunger + FOOD.meat, 0, PLAYER.maxHunger);
      state.stats.eaten += 1;
      floatText(state.player.x, state.player.y - 34, `+${FOOD.meat} hunger`, '#9be37a');
      audio.eat();
      return true;
    }
    toast('Nothing to eat — pick berries from a bush.');
    return false;
  }

  function hitTarget(target, isWolf, audio) {
    const p = state.player;
    if (isWolf) {
      target.hp -= PLAYER.swingDamage;
      burst(target.x, target.y, 'hit', 8, 120);
      if (target.hp <= 0) {
        state.wolves = state.wolves.filter((w) => w !== target);
        state.inventory.meat += 1;
        state.stats.wolvesSlain += 1;
        floatText(target.x, target.y - 26, '+1 meat', '#e8a0a0');
        toast('Ash wolf down — +1 meat.');
        audio.wolfDie();
      }
      return;
    }
    target.hp -= 1;
    burst(target.x, target.y - 10, target.kind === 'tree' ? 'leaf' : target.kind === 'rock' ? 'chip' : 'berry', 7, 80);
    audio.chop();
    if (target.hp > 0) return;
    const gain = NODE[target.kind].yield;
    for (const key of Object.keys(gain)) {
      state.inventory[key] += gain[key];
      state.stats.gathered += gain[key];
      floatText(target.x, target.y - 30, `+${gain[key]} ${key}`, '#ffd97a');
    }
    audio.pickup();
    if (target.kind === 'bush') {
      target.alive = false;
      target.regrow = NODE.bush.regrowSeconds;
    } else if (target.kind === 'tree') {
      target.alive = false; // a stump stays where the tree stood
    } else {
      target.alive = false;
    }
  }

  function swingAt(wx, wy, audio) {
    const p = state.player;
    if (p.swingCd > 0) return;
    p.facing = Math.atan2(wy - p.y, wx - p.x);
    p.swing = PLAYER.swingSeconds;
    p.swingCd = PLAYER.swingCooldown;
    // Nearest hittable thing inside axe reach, wolf first (it bites back).
    let best = null;
    let bestD = Infinity;
    const wolf = nearestWolf(p.x, p.y);
    if (wolf && distanceSquared(p.x, p.y, wolf.x, wolf.y) < (PLAYER.reach + WOLF.radius) ** 2) {
      best = wolf;
      bestD = distanceSquared(p.x, p.y, wolf.x, wolf.y);
    }
    for (const node of state.nodes) {
      if (!node.alive) continue;
      const r = PLAYER.reach + NODE[node.kind].radius;
      const d = distanceSquared(p.x, p.y, node.x, node.y);
      if (d < r * r && d < bestD) {
        best = node;
        bestD = d;
      }
    }
    if (best) hitTarget(best, best === wolf, audio);
  }

  function spawnWolf() {
    const edge = random.pick([
      { x: random.range(80, WORLD.width - 80), y: 80 },
      { x: random.range(80, WORLD.width - 80), y: WORLD.height - 80 },
      { x: 80, y: random.range(80, WORLD.height - 80) },
      { x: WORLD.width - 80, y: random.range(80, WORLD.height - 80) },
    ]);
    state.wolves.push({ x: edge.x, y: edge.y, hp: WOLF.maxHealth, biteCd: 0, growled: false });
  }

  // A lone wolf prowls in from the treeline, close enough to see.
  function spawnLoneWolf() {
    const angle = random.next() * Math.PI * 2;
    const d = 430;
    const x = clamp(state.player.x + Math.cos(angle) * d, 60, WORLD.width - 60);
    const y = clamp(state.player.y + Math.sin(angle) * d, 60, WORLD.height - 60);
    state.wolves.push({ x, y, hp: WOLF.maxHealth, biteCd: 0, growled: false });
  }

  function stepWolves(dt, audio, night) {
    const p = state.player;
    for (const wolf of state.wolves) {
      wolf.biteCd = Math.max(0, wolf.biteCd - dt);
      const d2 = distanceSquared(wolf.x, wolf.y, p.x, p.y);
      const fire = nearCampfire(wolf.x, wolf.y, BUILD.campfire.wolfKeepOut);
      let vx = 0;
      let vy = 0;
      // Wolves hunt by scent: at night they always close in; a lone daytime
      // wolf does the same, slower. A lit campfire holds them off.
      const hunting = night || d2 < WOLF.senseRadius * WOLF.senseRadius;
      if (hunting && !fire) {
        const d = Math.sqrt(d2) || 1;
        const speed = d2 < 220 * 220 ? WOLF.chaseSpeed : WOLF.walkSpeed;
        vx = ((p.x - wolf.x) / d) * speed;
        vy = ((p.y - wolf.y) / d) * speed;
        if (!wolf.growled && d2 < 420 * 420) {
          wolf.growled = true;
          audio.growl();
        }
      } else if (fire) {
        const d = Math.sqrt(distanceSquared(wolf.x, wolf.y, fire.x, fire.y)) || 1;
        vx = ((wolf.x - fire.x) / d) * WOLF.walkSpeed;
        vy = ((wolf.y - fire.y) / d) * WOLF.walkSpeed;
      } else {
        // Out of scent range by day: drift around the dark, waiting.
        wolf.wander = (wolf.wander ?? random.next() * Math.PI * 2) + (random.next() - 0.5) * dt * 0.6;
        vx = Math.cos(wolf.wander) * WOLF.walkSpeed * 0.4;
        vy = Math.sin(wolf.wander) * WOLF.walkSpeed * 0.4;
      }
      wolf.x += vx * dt;
      wolf.y += vy * dt;
      wolf.x = clamp(wolf.x, 40, WORLD.width - 40);
      wolf.y = clamp(wolf.y, 40, WORLD.height - 40);
      for (const wall of state.buildings) {
        if (wall.kind !== 'wall') continue;
        const out = pushOutOfRect(wolf.x, wolf.y, WOLF.radius, wall);
        wolf.x = out.x;
        wolf.y = out.y;
      }
      if (d2 < WOLF.attackRadius * WOLF.attackRadius && wolf.biteCd <= 0) {
        wolf.biteCd = WOLF.biteCooldown;
        p.health -= WOLF.biteDamage;
        burst(p.x, p.y, 'hit', 10, 130);
        audio.hurt();
        state.lastHit = true;
      }
    }
  }

  function step(dt, ctl, audio) {
    let events = 0;
    if (state.over) return events;
    const prevDay = state.day;
    const prevNight = isNight();
    state.elapsed += dt;
    state.day = Math.floor(state.elapsed / CYCLE_SECONDS) + 1;
    if (state.day !== prevDay) {
      events |= EVENT_DAY;
      if (state.day > DAYS_TO_WIN) {
        state.over = 'won';
        audio.win();
        return EVENT_OVER | events;
      }
      toast(`Day ${state.day} of ${DAYS_TO_WIN} — dawn breaks over the vale.`);
      audio.dawn();
    }
    const night = isNight();
    if (night && !prevNight && !state.nightAnnounced) {
      state.nightAnnounced = true;
      events |= EVENT_NIGHT;
      toast('Night falls — the ash wolves hunt.');
      audio.growl();
    }
    if (!night) state.nightAnnounced = false;

    // Weather: rain comes and goes on its own clock.
    if (state.rain.active) {
      if (state.elapsed > state.rain.until) state.rain.active = false;
    } else if (state.elapsed > state.rain.nextAt) {
      if (random.next() < WEATHER.rainChance) {
        state.rain.active = true;
        state.rain.until = state.elapsed + random.range(WEATHER.rainMinSeconds, WEATHER.rainMaxSeconds);
      }
      state.rain.nextAt = state.elapsed + random.range(30, 70);
    }

    const p = state.player;
    p.swing = Math.max(0, p.swing - dt);
    p.swingCd = Math.max(0, p.swingCd - dt);
    p.moving = ctl.move.x !== 0 || ctl.move.y !== 0;
    const speed = ctl.sprint && p.hunger > 0 ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    p.x += ctl.move.x * speed * dt;
    p.y += ctl.move.y * speed * dt;
    p.x = clamp(p.x, 40, WORLD.width - 40);
    p.y = clamp(p.y, 40, WORLD.height - 40);
    for (const node of state.nodes) {
      if (!node.alive || node.kind === 'bush') continue;
      const out = pushOutOfCircle(p.x, p.y, PLAYER.radius, node.x, node.y, NODE[node.kind].radius * 0.8);
      p.x = out.x;
      p.y = out.y;
    }
    for (const wall of state.buildings) {
      if (wall.kind !== 'wall') continue;
      const out = pushOutOfRect(p.x, p.y, PLAYER.radius, wall);
      p.x = out.x;
      p.y = out.y;
    }
    if (p.moving) p.facing = Math.atan2(ctl.move.y, ctl.move.x);

    if (ctl.eat) eat(audio);
    if (ctl.click) {
      if (ctl.buildKind) tryBuild(ctl.buildKind, ctl.click.x, ctl.click.y, audio);
      else swingAt(ctl.click.x, ctl.click.y, audio);
    }

    // Hunger, starvation, fireside warmth.
    p.hunger -= PLAYER.hungerPerSecond * dt;
    if (ctl.sprint && p.moving) p.hunger -= PLAYER.sprintHungerPerSecond * dt;
    p.hunger = clamp(p.hunger, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) p.health -= PLAYER.starveHealthPerSecond * dt;
    if (nearCampfire(p.x, p.y, PLAYER.firesideRadius)) {
      p.health = clamp(p.health + PLAYER.firesideHealPerSecond * dt, 0, PLAYER.maxHealth);
    }

    // Bushes grow their berries back.
    for (const node of state.nodes) {
      if (!node.alive && node.kind === 'bush') {
        node.regrow -= dt;
        if (node.regrow <= 0) {
          node.alive = true;
          node.hp = NODE.bush.hits;
        }
      }
    }

    // Wolves hunt at night; a lone one prowls in late each afternoon, so the
    // threat is never only after dark.
    const want = Math.min(WOLF.baseNightCount + (state.day - 1), WOLF.maxNightCount);
    if (night) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && state.wolves.length < want) {
        spawnWolf();
        state.spawnTimer = random.range(6, 10);
      }
    } else if (timeOfDay() > 0.5 && state.loneWolfDay !== state.day) {
      state.loneWolfDay = state.day;
      spawnLoneWolf();
    }
    state.lastHit = false;
    stepWolves(dt, audio, night);
    if (state.lastHit) events |= EVENT_HIT;

    if (p.health <= 0) {
      p.health = 0;
      state.over = 'lost';
      audio.lose();
      return EVENT_OVER | events;
    }

    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 60 * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floats) {
      f.life -= dt;
      f.y -= 26 * dt;
    }
    state.floats = state.floats.filter((f) => f.life > 0);
    for (const t of state.toasts) t.life -= dt;
    state.toasts = state.toasts.filter((t) => t.life > 0);
    return events;
  }

  return {
    state,
    reset,
    step,
    isNight,
    timeOfDay,
    nearestNode,
    nearestWolf,
    nearCampfire,
    canPlace,
    toast,
    buildKinds: BUILD_ORDER,
  };
}
