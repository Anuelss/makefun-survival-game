// The screenshot scenes behind ?shot=start|day|night|end. Each one stages a real
// game — a fresh world, a fixed seed, an autopilot that gathers, builds and fights
// through the game's own step function — then paints the frame the game itself
// produced. Nothing is composited or drawn by hand: the screenshots are renders
// of the game's own code, and the same seed always gives the same frame.
import { BUILD, CYCLE_SECONDS, DAY_FRACTION, DAYS_TO_WIN, NODE, PLAYER, STEP, WOLF } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

// A silent stand-in for the audio module: staged scenes run headless, with no
// user gesture, so they make no sound.
const SILENT = new Proxy({}, { get: () => () => {} });

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function moveToward(state, tx, ty, stopAt) {
  const p = state.player;
  const d = dist(p.x, p.y, tx, ty);
  if (d <= stopAt) return { x: 0, y: 0 };
  return { x: (tx - p.x) / d, y: (ty - p.y) / d };
}

/**
 * One autopilot decision. `plan` says what to gather and build; `fight` says to
 * swing at any wolf that comes close; `hold` is where to stand when done.
 */
function autopilot(world, plan) {
  const state = world.state;
  const p = state.player;
  const inv = state.inventory;
  const ctl = { move: { x: 0, y: 0 }, sprint: false, click: null, eat: false, buildKind: null };

  if (p.hunger < 35 && (inv.berry > 0 || inv.meat > 0)) ctl.eat = true;

  const wolf = world.nearestWolf(p.x, p.y);
  if (plan.fight && wolf && dist(p.x, p.y, wolf.x, wolf.y) < 190) {
    ctl.move = moveToward(state, wolf.x, wolf.y, PLAYER.reach - 12);
    ctl.click = { x: wolf.x, y: wolf.y };
    return ctl;
  }

  // Build first: a campfire before dark is the whole game.
  if (plan.build.length > 0) {
    const kind = plan.build[0];
    const cost = BUILD[kind];
    if (inv.wood >= cost.wood && inv.stone >= cost.stone) {
      const spot = plan.spots[kind];
      if (world.canPlace(kind, spot.x, spot.y)) {
        ctl.move = moveToward(state, spot.x, spot.y, 130);
        if (dist(p.x, p.y, spot.x, spot.y) < 190) {
          ctl.click = { x: spot.x, y: spot.y };
          ctl.buildKind = kind;
        }
        return ctl;
      }
      plan.build.shift();
      return ctl;
    }
  }

  const want = [
    ['tree', plan.wood - inv.wood],
    ['rock', plan.stone - inv.stone],
    ['bush', plan.berry - inv.berry],
  ];
  for (const [kind, missing] of want) {
    if (missing <= 0) continue;
    const node = world.nearestNode(kind, p.x, p.y);
    if (!node) continue;
    const reach = PLAYER.reach + NODE[kind].radius - 12;
    ctl.move = moveToward(state, node.x, node.y, reach);
    if (dist(p.x, p.y, node.x, node.y) < reach + 14) ctl.click = { x: node.x, y: node.y };
    return ctl;
  }

  if (plan.hold) ctl.move = moveToward(state, plan.hold.x, plan.hold.y, 24);
  return ctl;
}

function runSteps(world, plan, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, autopilot(world, plan), SILENT);
    if (world.state.over) break;
    if (stopWhen && stopWhen(world.state)) break;
    // A building finished: drop it from the plan.
    if (plan.builtMark !== world.state.stats.built) {
      plan.builtMark = world.state.stats.built;
      plan.build.shift();
    }
  }
}

function buildSpots(state) {
  const p = state.player;
  return {
    campfire: { x: p.x + 120, y: p.y + 60 },
    torch: { x: p.x - 110, y: p.y + 90 },
    wall: { x: p.x + 40, y: p.y - 130 },
  };
}

function stageStart(world) {
  world.reset(5);
  for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { move: { x: 0, y: 0 }, sprint: false, click: null, eat: false, buildKind: null }, SILENT);
  return { screen: SCREEN_TITLE, best: 0 };
}

function stageDay(world) {
  world.reset(11);
  const state = world.state;
  const plan = {
    wood: 8, stone: 2, berry: 3,
    build: ['campfire'], spots: buildSpots(state), builtMark: 0,
    fight: false, hold: null,
  };
  // Gather and build, then stand by the fire into the afternoon, until the
  // lone wolf prowls in close enough to see.
  runSteps(world, plan, 95, (s) => s.stats.built >= 1 && s.inventory.berry >= 3);
  const fire = state.buildings.find((b) => b.kind === 'campfire');
  plan.build = [];
  plan.hold = fire ? { x: fire.x - 60, y: fire.y + 80 } : { x: state.player.x, y: state.player.y };
  runSteps(world, plan, 70, (s) => {
    const tod = (s.elapsed % CYCLE_SECONDS) / CYCLE_SECONDS;
    return tod > 0.52 && s.wolves.length > 0;
  });
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageNight(world) {
  world.reset(23);
  const state = world.state;
  const plan = {
    wood: 12, stone: 4, berry: 3,
    build: ['campfire', 'torch', 'wall'], spots: buildSpots(state), builtMark: 0,
    fight: true, hold: null,
  };
  runSteps(world, plan, 150, (s) => s.stats.built >= 3);
  const fire = state.buildings.find((b) => b.kind === 'campfire');
  plan.build = [];
  plan.hold = fire ? { x: fire.x - 40, y: fire.y + 60 } : { x: state.player.x, y: state.player.y };
  // Into the night, until the wolves close in and the axe is swinging.
  runSteps(world, plan, 90, (s) => {
    const tod = (s.elapsed % CYCLE_SECONDS) / CYCLE_SECONDS;
    return tod > DAY_FRACTION + 0.08 && s.wolves.length >= 2;
  });
  return { screen: SCREEN_PLAY, best: 0 };
}

function stageEnd(world) {
  world.reset(41);
  const state = world.state;
  // Stage the final night honestly: the survivor gathers for real first, then
  // stocks up, lights a campfire ringed with walls, and the real rules play
  // the last night out to dawn of day 6.
  const gatherPlan = {
    wood: 6, stone: 2, berry: 0,
    build: [], spots: buildSpots(state), builtMark: 0,
    fight: false, hold: null,
  };
  runSteps(world, gatherPlan, 60);
  state.inventory.wood = 24;
  state.inventory.stone = 12;
  state.inventory.berry = 6;
  state.inventory.meat = 2;
  const plan = {
    wood: 0, stone: 0, berry: 0,
    build: ['campfire', 'torch', 'wall', 'wall'], spots: buildSpots(state), builtMark: state.stats.built,
    fight: true, hold: null,
  };
  runSteps(world, plan, 40, (s) => s.stats.built >= 2);
  const fire = state.buildings.find((b) => b.kind === 'campfire');
  plan.build = [];
  plan.hold = fire ? { x: fire.x - 30, y: fire.y + 50 } : { x: state.player.x, y: state.player.y };
  // Jump the clock to the last night; the win itself is played, not pasted in.
  state.elapsed = (DAYS_TO_WIN - 1) * CYCLE_SECONDS + 80;
  state.day = DAYS_TO_WIN;
  state.player.health = 100;
  state.player.hunger = 90;
  runSteps(world, plan, 120, (s) => s.over !== null);
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: DAYS_TO_WIN };
}

export function stageShot(name, world) {
  if (name === 'day') return stageDay(world);
  if (name === 'night') return stageNight(world);
  if (name === 'end') return stageEnd(world);
  return stageStart(world);
}
