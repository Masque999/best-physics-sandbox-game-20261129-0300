// Tumbleyard — deterministic screenshot scenes.
// ?shot=<name> builds a fixed scene and steps the simulation a fixed
// number of steps, so a screenshot is a real render of the game's own code
// caught mid-action: a tower mid-collapse, a wheel mid-crossing, balls
// mid-flight. Nothing here reads the clock, so the same URL always shows
// the same frame.

import { WORLD } from './config.js';
import { stepPhysics, wakeBody } from './physics.js';
import {
  buildStarterScene,
  startChallenge,
  spawnCircle,
  spawnBurst,
} from './world.js';

function runSteps(world, count) {
  const report = { impact: 0 };
  for (let i = 0; i < count; i++) {
    world.time += WORLD.stepSeconds;
    stepPhysics(world, WORLD.stepSeconds, report);
  }
  return report;
}

const SCENES = {
  // Free play: crates, a swinging chain, balls raining in.
  start(world) {
    buildStarterScene(world);
    for (let i = 0; i < 3; i++) {
      const ball = spawnCircle(world, 500 + i * 90, 120 + i * 40, 26, 'rubber', 'ball');
      ball.vx = 60 - i * 40;
    }
    runSteps(world, 95);
    return 'Free play — build anything, break everything';
  },
  // The tower challenge, a wrecking ball already smashing through it.
  tower(world) {
    startChallenge(world, 'topple');
    const wrecker = spawnCircle(world, 500, 400, 44, 'steel', 'ball');
    wrecker.vx = 600;
    wrecker.vy = -150;
    runSteps(world, 75);
    spawnBurst(world, 900, 480, 18, '#ffd94d');
    return 'Topple the Tower — the wrecking ball is in';
  },
  // The gap challenge: planks laid across, wheel rolling over them.
  bridge(world) {
    startChallenge(world, 'bridge');
    // Lay the two starter planks flat across the gap and send the wheel
    // over the top of them.
    const planks = world.bodies.filter((b) => b.label === 'plank');
    if (planks[0]) {
      planks[0].x = 670;
      planks[0].y = WORLD.floorY - 14;
      planks[0].angle = 0;
    }
    if (planks[1]) {
      planks[1].x = 670;
      planks[1].y = WORLD.floorY - 30;
      planks[1].angle = 0;
    }
    const wheel = world.bodies.find((b) => b.label === 'wheel');
    if (wheel) {
      wheel.x = 610;
      wheel.y = WORLD.floorY - 72;
      wheel.vx = 280;
    }
    for (const b of world.bodies) wakeBody(b);
    runSteps(world, 55);
    return 'Bridge the Gap — the wheel is crossing';
  },
  // The basket challenge: balls arcing toward the cup.
  basket(world) {
    startChallenge(world, 'basket');
    const b1 = spawnCircle(world, 700, 200, 26, 'rubber', 'ball');
    b1.vx = 320;
    b1.vy = 0;
    const b2 = spawnCircle(world, 600, 150, 26, 'rubber', 'ball');
    b2.vx = 400;
    b2.vy = 80;
    const b3 = spawnCircle(world, 300, WORLD.floorY - 40, 26, 'gold', 'ball');
    b3.vx = 120;
    runSteps(world, 95);
    return 'Sink the Basket — three balls in flight';
  },
};

export function shotNames() {
  return Object.keys(SCENES);
}

// Build the named scene in `world`. Returns its caption, or null when the
// name is not a scene (normal play).
export function applyShot(world, name) {
  const scene = SCENES[name];
  if (!scene) return null;
  return scene(world);
}
