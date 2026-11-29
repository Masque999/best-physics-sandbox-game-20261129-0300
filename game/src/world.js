// Tumbleyard — the world: bodies, joints, particles, scoring and the
// three challenge modes. The physics engine owns motion; this file owns
// what is in the scene and what counts as winning.

import { WORLD, CHALLENGES } from './config.js';
import { makeBody, makeJoint, explode, wakeBody } from './physics.js';
import { makeRng } from './random.js';

export function createWorld(seed) {
  const world = {
    seed,
    rng: makeRng(seed),
    bodies: [],
    joints: [],
    particles: [],
    gravity: WORLD.gravity,
    width: WORLD.width,
    height: WORLD.height,
    floorY: WORLD.floorY,
    sleepSpeed: WORLD.sleepSpeed,
    sleepTime: WORLD.sleepTime,
    time: 0,
    score: 0,
    ballsSunk: 0,
    challenge: null,
    challengeState: 'idle',
    message: '',
    messageAt: 0,
    stats: { spawned: 0, exploded: 0, toppled: 0 },
    gap: null,
    basket: null,
    platform: null,
    flag: null,
  };
  buildRoom(world);
  return world;
}

// The static room: floor, side walls, a ceiling beam for chains to hang
// from, and a couple of starter props so the scene is never empty.
function buildRoom(world) {
  const floor = makeBody({
    kind: 'box', x: WORLD.width / 2, y: WORLD.floorY + 26,
    w: WORLD.width + 80, h: 52, material: 'stone', fixed: true, label: 'floor',
  });
  floor.fill = '#5b4632';
  floor.edge = '#3d2f21';
  world.bodies.push(floor);
  const left = makeBody({
    kind: 'box', x: -26, y: WORLD.height / 2, w: 52, h: WORLD.height * 2,
    material: 'stone', fixed: true, label: 'wall',
  });
  const right = makeBody({
    kind: 'box', x: WORLD.width + 26, y: WORLD.height / 2, w: 52, h: WORLD.height * 2,
    material: 'stone', fixed: true, label: 'wall',
  });
  world.bodies.push(left, right);
  // A high beam to hang chains from.
  const beam = makeBody({
    kind: 'box', x: WORLD.width / 2, y: 64, w: 420, h: 22,
    material: 'steel', fixed: true, label: 'beam',
  });
  beam.fill = '#6b7280';
  beam.edge = '#374151';
  world.bodies.push(beam);
}

export function clearDynamic(world) {
  // Keep only the room itself; challenge furniture (platforms, gap floors,
  // baskets) is rebuilt by each challenge.
  const roomLabels = new Set(['floor', 'wall', 'beam']);
  world.bodies = world.bodies.filter((b) => b.fixed && roomLabels.has(b.label));
  // A gap challenge removed the base floor; put it back if it is gone.
  if (!world.bodies.some((b) => b.label === 'floor')) {
    const floor = makeBody({
      kind: 'box', x: WORLD.width / 2, y: WORLD.floorY + 26,
      w: WORLD.width + 80, h: 52, material: 'stone', fixed: true, label: 'floor',
    });
    floor.fill = '#5b4632';
    floor.edge = '#3d2f21';
    world.bodies.push(floor);
  }
  world.joints = [];
  world.particles = [];
  world.ballsSunk = 0;
  world.score = 0;
  world.challengeState = world.challenge ? 'playing' : 'idle';
  world.gap = null;
  world.basket = null;
  world.platform = null;
  world.flag = null;
}

function addBody(world, body) {
  if (world.bodies.length >= WORLD.maxBodies) {
    const victim = world.bodies.find((b) => !b.fixed && b.label !== 'floor');
    if (victim) removeBody(world, victim);
  }
  world.bodies.push(body);
  world.stats.spawned++;
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
}

export function spawnCircle(world, x, y, r, material, label) {
  return addBody(world, makeBody({ kind: 'circle', x, y, r, material, label, born: world.time }));
}

export function spawnBox(world, x, y, w, h, material, angle, label) {
  return addBody(world, makeBody({ kind: 'box', x, y, w, h, material, angle, label, born: world.time }));
}

// A chain of small steel links hanging from (x, y), each joined to the
// next by a distance joint. The top link is pinned to the world.
export function spawnChain(world, x, y, links) {
  const bodies = [];
  let prev = null;
  for (let i = 0; i < links; i++) {
    const link = spawnCircle(world, x, y + i * 15, 7, 'steel', 'chain-link');
    link.friction = 0.1;
    bodies.push(link);
    if (prev) {
      world.joints.push(makeJoint(prev, link, 0, 6, 0, -6));
    } else {
      world.joints.push(makeJoint(null, link, x, y, 0, -6));
    }
    prev = link;
  }
  return bodies;
}

// A plank pinned at one end so it swings like a seesaw or a drawbridge.
export function spawnPinnedPlank(world, x, y, length) {
  const plank = spawnBox(world, x, y, length, 16, 'wood', 0, 'plank');
  world.joints.push(makeJoint(null, plank, x - length / 2, y, -length / 2, 0));
  return plank;
}

export function blast(world, x, y) {
  explode(world, x, y, 950, 260);
  world.stats.exploded++;
  spawnBurst(world, x, y, 26, '#ffb020');
  spawnBurst(world, x, y, 14, '#ff5a1f');
}

export function spawnBurst(world, x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    const speed = world.rng.range(60, 420);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 120,
      life: world.rng.range(0.35, 0.9),
      maxLife: 0.9,
      size: world.rng.range(2, 6),
      color,
    });
  }
}

export function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 500 * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

// --- challenges -----------------------------------------------------------

export function startChallenge(world, id) {
  const def = CHALLENGES.find((c) => c.id === id);
  if (!def) return false;
  clearDynamic(world);
  world.challenge = def;
  world.challengeState = 'playing';
  world.score = 0;
  world.ballsSunk = 0;
  if (def.build === 'tower') buildTower(world);
  if (def.build === 'gap') buildGap(world);
  if (def.build === 'basket') buildBasket(world);
  world.message = def.goal;
  world.messageAt = world.time;
  return true;
}

export function stopChallenge(world) {
  world.challenge = null;
  world.challengeState = 'idle';
  clearDynamic(world);
}

function buildTower(world) {
  // A high platform with a pyramid of crates on it.
  const platform = makeBody({
    kind: 'box', x: 900, y: 560, w: 300, h: 24, material: 'steel', fixed: true, label: 'platform',
  });
  platform.fill = '#7c5a36';
  platform.edge = '#4a3419';
  world.bodies.push(platform);
  world.platform = platform;
  const leg = makeBody({
    kind: 'box', x: 900, y: 654, w: 26, h: 164, material: 'steel', fixed: true, label: 'platform-leg',
  });
  world.bodies.push(leg);
  const rows = [4, 3, 2, 1];
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const x = 900 + (i - (count - 1) / 2) * 56;
      const y = 560 - 12 - 28 - row * 56;
      spawnBox(world, x, y, 52, 52, 'wood', 0, 'tower-crate');
    }
  });
  // A wrecking ball on a chain, ready to swing.
  spawnChain(world, 300, 90, 7);
}

function buildGap(world) {
  // The floor is split by a gap; a flag waits on the far side. The room's
  // full-width floor comes out first, replaced by two halves.
  const baseFloor = world.bodies.find((b) => b.label === 'floor');
  if (baseFloor) removeBody(world, baseFloor);
  const leftFloor = makeBody({
    kind: 'box', x: 300, y: WORLD.floorY + 26, w: 600, h: 52,
    material: 'stone', fixed: true, label: 'floor-left',
  });
  leftFloor.fill = '#5b4632';
  leftFloor.edge = '#3d2f21';
  const rightFloor = makeBody({
    kind: 'box', x: 1010, y: WORLD.floorY + 26, w: 540, h: 52,
    material: 'stone', fixed: true, label: 'floor-right',
  });
  rightFloor.fill = '#5b4632';
  rightFloor.edge = '#3d2f21';
  world.bodies.push(leftFloor, rightFloor);
  world.gap = { x0: 600, x1: 740, y: WORLD.floorY };
  world.flag = { x: 1080, y: WORLD.floorY - 60 };
  // A couple of planks to start with, lying on the near side.
  spawnBox(world, 320, WORLD.floorY - 10, 130, 16, 'wood', 0.08, 'plank');
  spawnBox(world, 430, WORLD.floorY - 10, 130, 16, 'wood', -0.05, 'plank');
  spawnCircle(world, 200, WORLD.floorY - 40, 34, 'steel', 'wheel');
}

function buildBasket(world) {
  // A basket: two walls and a floor forming a cup, high on a stand.
  const bx = 950;
  const by = WORLD.floorY - 130;
  const left = makeBody({
    kind: 'box', x: bx - 55, y: by - 40, w: 16, h: 90, material: 'steel', fixed: true, label: 'basket-wall',
  });
  const right = makeBody({
    kind: 'box', x: bx + 55, y: by - 40, w: 16, h: 90, material: 'steel', fixed: true, label: 'basket-wall',
  });
  const bottom = makeBody({
    kind: 'box', x: bx, y: by + 8, w: 126, h: 16, material: 'steel', fixed: true, label: 'basket-floor',
  });
  for (const part of [left, right, bottom]) {
    part.fill = '#3f7d5a';
    part.edge = '#265c3d';
    world.bodies.push(part);
  }
  world.basket = { x: bx, y: by, halfWidth: 47, topY: by - 85 };
  // A springboard plank to bounce balls off.
  spawnPinnedPlank(world, 420, WORLD.floorY - 60, 220);
}

// Called every step: basket scoring, tower topple checks, flag checks.
export function updateChallenge(world) {
  if (!world.challenge || world.challengeState !== 'playing') return;
  const def = world.challenge;
  if (def.id === 'basket' && world.basket) {
    for (const b of [...world.bodies]) {
      if (b.kind !== 'circle' || b.label === 'chain-link') continue;
      if (b.sleeping) continue;
      const inCup =
        Math.abs(b.x - world.basket.x) < world.basket.halfWidth &&
        b.y > world.basket.topY && b.y < world.basket.y + 30;
      if (inCup && Math.abs(b.vy) < 260) {
        world.ballsSunk++;
        world.score += 100;
        spawnBurst(world, b.x, b.y, 30, '#ffd94d');
        world.message = `Sunk! ${world.ballsSunk} of 3 in the basket.`;
        world.messageAt = world.time;
        removeBody(world, b);
        if (world.ballsSunk >= 3) finishChallenge(world, true);
      }
    }
  }
  if (def.id === 'topple' && world.platform) {
    const crates = world.bodies.filter((b) => b.label === 'tower-crate');
    const stillUp = crates.filter((b) => b.y < world.platform.y - 20).length;
    const fallen = crates.length - stillUp;
    if (fallen !== world.stats.toppled) {
      world.stats.toppled = fallen;
      if (fallen > 0) {
        world.score += 25;
        world.message = `${fallen} of ${crates.length} crates down!`;
        world.messageAt = world.time;
      }
    }
    if (crates.length > 0 && stillUp === 0) finishChallenge(world, true);
  }
  if (def.id === 'bridge' && world.flag) {
    for (const b of world.bodies) {
      if (b.label !== 'wheel') continue;
      if (Math.abs(b.x - world.flag.x) < 46 && b.y > world.flag.y - 20) {
        world.score += 150;
        finishChallenge(world, true);
        break;
      }
    }
  }
}

function finishChallenge(world, won) {
  world.challengeState = won ? 'won' : 'lost';
  const stars = won ? Math.max(1, 3 - Math.floor(world.stats.spawned / 8)) : 0;
  world.score += stars * 50;
  world.message = won
    ? `Challenge complete! ${stars} star${stars === 1 ? '' : 's'} — score ${world.score}.`
    : 'Challenge over.';
  world.messageAt = world.time;
  spawnBurst(world, WORLD.width / 2, 300, 60, '#ffc53d');
}

// Free-play starter scene: a small tower, a hanging chain and a ball pit
// corner, so the first screen already shows physics in motion.
export function buildStarterScene(world) {
  const rng = world.rng;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3 - row; i++) {
      spawnBox(world, 950 + (i - (2 - row) / 2) * 56, WORLD.floorY - 28 - row * 56, 52, 52, 'wood', 0, 'crate');
    }
  }
  spawnChain(world, 620, 90, 8);
  for (let i = 0; i < 4; i++) {
    spawnCircle(world, 180 + rng.range(-30, 30), WORLD.floorY - 30 - i * 55, 24, i % 2 ? 'rubber' : 'steel', 'ball');
  }
  spawnBox(world, 420, WORLD.floorY - 70, 130, 16, 'wood', 0.2, 'plank');
  wakeAll(world);
}

export function wakeAll(world) {
  for (const b of world.bodies) wakeBody(b);
}
