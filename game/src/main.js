// Tumbleyard — the game loop and the page wiring.
// Fixed-step simulation (1/120 s per step, accumulator capped so a slow
// frame never spirals), a toolbar built from the tool list, challenge
// buttons, and a HUD showing score, bodies and the current goal. In shot
// mode (?shot=name) the scene is stepped synchronously and rendered once,
// so a screenshot is always the same frame.

import { WORLD, TOOLS, CHALLENGES } from './config.js';
import { createWorld, buildStarterScene, startChallenge, stopChallenge, clearDynamic, updateChallenge, stepParticles, wakeAll } from './world.js';
import { stepPhysics } from './physics.js';
import { createInput, applyGrab } from './input.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const toolbar = document.getElementById('toolbar');
const challengeBar = document.getElementById('challenges');
const hudScore = document.getElementById('hud-score');
const hudBodies = document.getElementById('hud-bodies');
const hudGoal = document.getElementById('hud-goal');
const toast = document.getElementById('toast');
const btnPause = document.getElementById('btn-pause');
const btnSlow = document.getElementById('btn-slow');
const btnClear = document.getElementById('btn-clear');
const btnGravity = document.getElementById('btn-gravity');
const btnMute = document.getElementById('btn-mute');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261129);
const shotName = params.get('shot');
const audio = createAudio();

const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas, world, {
  onSpawn(kind) {
    audio.pop();
    showToast(`${kind} dropped — ${world.bodies.length} parts in play`);
  },
  onBlast() {
    audio.blast();
  },
  onPin() {
    audio.pop();
    showToast('Pinned in place. Grab it with Erase to remove.');
  },
  onTool(toolId) {
    selectTool(toolId);
  },
  onTogglePause() {
    togglePause();
  },
  onClear() {
    clearScene();
  },
  onToggleGravity() {
    toggleGravity();
  },
});

let paused = false;
let slowMo = false;
let gravityOn = true;
let lastToastAt = 0;
let lastMessageShown = '';

function showToast(text) {
  const now = performance.now();
  if (now - lastToastAt < 900 && toast.textContent === text) return;
  lastToastAt = now;
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2400);
}

function selectTool(toolId) {
  input.tool = toolId;
  for (const button of toolbar.querySelectorAll('button')) {
    button.classList.toggle('active', button.dataset.tool === toolId);
  }
  const def = TOOLS.find((t) => t.id === toolId);
  if (def) showToast(`${def.label} — ${def.hint}`);
}

function buildToolbar() {
  for (const tool of TOOLS) {
    const button = document.createElement('button');
    button.dataset.tool = tool.id;
    button.textContent = tool.label;
    button.title = `${tool.hint} (key ${TOOLS.indexOf(tool)})`;
    button.addEventListener('click', () => {
      audio.unlock();
      selectTool(tool.id);
    });
    toolbar.appendChild(button);
  }
}

function buildChallenges() {
  for (const challenge of CHALLENGES) {
    const button = document.createElement('button');
    button.dataset.challenge = challenge.id;
    button.textContent = `★ ${challenge.name}`;
    button.title = challenge.goal;
    button.addEventListener('click', () => {
      audio.unlock();
      if (world.challenge && world.challenge.id === challenge.id) {
        stopChallenge(world);
        buildStarterScene(world);
        showToast('Back to free play.');
      } else {
        startChallenge(world, challenge.id);
        showToast(challenge.goal);
      }
      refreshChallengeButtons();
    });
    challengeBar.appendChild(button);
  }
  const freeButton = document.createElement('button');
  freeButton.textContent = 'Free Play';
  freeButton.title = 'Clear the challenge and just build';
  freeButton.addEventListener('click', () => {
    stopChallenge(world);
    buildStarterScene(world);
    refreshChallengeButtons();
    showToast('Free play — build anything.');
  });
  challengeBar.appendChild(freeButton);
}

function refreshChallengeButtons() {
  for (const button of challengeBar.querySelectorAll('button')) {
    const id = button.dataset.challenge;
    button.classList.toggle('active', !!id && world.challenge?.id === id);
  }
}

function togglePause() {
  paused = !paused;
  btnPause.textContent = paused ? '▶ Resume' : '⏸ Pause';
  showToast(paused ? 'Paused. Press Space to resume.' : 'Running.');
}

function toggleSlowMo() {
  slowMo = !slowMo;
  btnSlow.classList.toggle('active', slowMo);
  showToast(slowMo ? 'Slow motion — watch the collapse frame by frame.' : 'Full speed.');
}

function toggleGravity() {
  gravityOn = !gravityOn;
  world.gravity = gravityOn ? WORLD.gravity : 0;
  btnGravity.classList.toggle('active', !gravityOn);
  btnGravity.textContent = gravityOn ? 'Gravity On' : 'Zero-G';
  wakeAll(world);
  showToast(gravityOn ? 'Gravity back on.' : 'Zero gravity — everything floats!');
}

function clearScene() {
  clearDynamic(world);
  buildStarterScene(world);
  showToast('Scene reset.');
}

btnPause.addEventListener('click', () => {
  audio.unlock();
  togglePause();
});
btnSlow.addEventListener('click', () => {
  audio.unlock();
  toggleSlowMo();
});
btnClear.addEventListener('click', () => {
  audio.unlock();
  clearScene();
});
btnGravity.addEventListener('click', () => {
  audio.unlock();
  toggleGravity();
});
btnMute.addEventListener('click', () => {
  audio.unlock();
  audio.setMuted(!audio.muted);
  btnMute.textContent = audio.muted ? '🔇 Muted' : '🔊 Sound';
});

function refreshHud() {
  hudScore.textContent = `Score ${world.score}`;
  hudBodies.textContent = `${world.bodies.filter((b) => !b.fixed).length} parts`;
  if (world.challenge) {
    const state = world.challengeState === 'won' ? ' — Complete!' : '';
    hudGoal.textContent = `${world.challenge.name}${state}: ${world.challenge.goal}`;
  } else {
    hudGoal.textContent = 'Free play — build, break, rebuild. Pick a ★ challenge for a goal.';
  }
  if (world.message && world.message !== lastMessageShown) {
    lastMessageShown = world.message;
    showToast(world.message);
    if (world.challengeState === 'won') audio.win();
  }
}

// --- the loop ---------------------------------------------------------------

let accumulator = 0;
let lastTime = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const frameSeconds = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (!paused) {
    accumulator += slowMo ? frameSeconds * 0.35 : frameSeconds;
    const report = { impact: 0 };
    let steps = 0;
    while (accumulator >= WORLD.stepSeconds && steps < 12) {
      accumulator -= WORLD.stepSeconds;
      world.time += WORLD.stepSeconds;
      applyGrab(input, WORLD.stepSeconds);
      stepPhysics(world, WORLD.stepSeconds, report);
      stepParticles(world, WORLD.stepSeconds);
      updateChallenge(world);
      steps++;
    }
    if (steps === 12) accumulator = 0;
    if (report.impact > 120) audio.thud(report.impact);
  }
  renderer.render(world, input, world.time);
  refreshHud();
}

buildToolbar();
buildChallenges();
selectTool('grab');

if (shotName) {
  // Screenshot mode: one fixed scene, rendered once, no wall clock.
  const caption = applyShot(world, shotName);
  renderer.render(world, input, world.time);
  refreshHud();
  if (caption) {
    toast.textContent = caption;
    toast.classList.add('show');
  }
  document.title = `Tumbleyard — ${shotName}`;
} else {
  buildStarterScene(world);
  requestAnimationFrame(frame);
}
