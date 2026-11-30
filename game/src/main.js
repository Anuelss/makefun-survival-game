// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between
// four screens: title, play, paused and game over.
//
// ?seed=N fixes the vale. ?shot=start|day|night|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot. window.__emberfall exposes the live state for playtests.
import { BEST_KEY, BUILD_ORDER, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_DAY, EVENT_HIT, EVENT_NIGHT, EVENT_OVER } from './world.js';
import { ACTION_BUILD_CYCLE, ACTION_CONFIRM, ACTION_EAT, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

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
const input = createInput(canvas);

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null, input.mouse());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let buildIndex = -1;
  let builtCount = 0;
  let accumulator = 0;
  let last = performance.now();

  function buildKind() {
    return buildIndex < 0 ? null : BUILD_ORDER[buildIndex];
  }

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    buildIndex = -1;
    builtCount = 0;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Survive 5 days — gather, build a campfire, outlast the night.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const days = world.state.over === 'won' ? 5 : Math.max(0, world.state.day - 1);
    if (days > best) {
      best = days;
      saveBest(best);
    }
    announce(world.state.over === 'won' ? 'You survived the Long Night.' : `The night claims you on day ${world.state.day}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_BUILD_CYCLE && screen === SCREEN_PLAY) {
      // B walks the palette — campfire, torch, wall — then back off.
      if (buildIndex < 0) buildIndex = 0;
      else if (buildIndex + 1 < BUILD_ORDER.length) buildIndex += 1;
      else buildIndex = -1;
      announce(buildKind() ? `Building: ${buildKind()}. Click to place.` : 'Build mode off.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      if (buildIndex >= 0) {
        buildIndex = -1;
        announce('Build cancelled.');
      } else {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { move: { x: 0, y: 0 }, sprint: false, click: null, eat: false, buildKind: null }, audio);
      return;
    }
    const cam = renderer.cameraFor(world.state);
    const click = input.takeClick();
    const events = world.step(
      STEP,
      {
        move: input.direction(),
        sprint: input.sprinting(),
        click: click ? { x: click.x + cam.x, y: click.y + cam.y } : null,
        eat: Boolean(actions & ACTION_EAT),
        buildKind: buildKind(),
      },
      audio,
    );
    // A finished building drops the player back out of build mode, so the next
    // click is an axe swing again instead of another build attempt.
    if (world.state.stats.built > builtCount) {
      builtCount = world.state.stats.built;
      buildIndex = -1;
    }
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) announce(`A wolf bites! Health ${Math.ceil(world.state.player.health)}.`);
    else if (events & EVENT_DAY) announce(`Day ${world.state.day} — dawn breaks.`);
    else if (events & EVENT_NIGHT) announce('Night falls — the ash wolves hunt.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are edge-triggered: take them once per frame and hand them to the
    // single step that runs, so a key press never fires twice or gets lost.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let stepped = false;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(stepped ? 0 : actions);
        stepped = true;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, buildKind(), input.mouse());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });
  canvas.addEventListener('pointerdown', () => audio.unlock());

  // Read-only handle for the playtest driver: live state, no setters.
  window.__emberfall = {
    state: () => world.state,
    screen: () => screen,
    camera: () => renderer.cameraFor(world.state),
    buildKind,
  };

  announce('Emberfall. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
