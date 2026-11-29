// Tumbleyard — tuning, materials, tools and challenge definitions.
// One file holds every number a designer would want to tweak, so the
// physics, the world and the renderer all read the same constants.

export const WORLD = {
  width: 1280,
  height: 800,
  floorY: 748,
  gravity: 980,
  // Fixed simulation step: the game always advances in slices of this size,
  // which is what makes a recorded scene replay exactly.
  stepSeconds: 1 / 120,
  maxBodies: 220,
  airDrag: 0.12,
  // A body slower than this for a while is allowed to rest (sleep) so big
  // piles stop jittering and the frame rate stays smooth.
  sleepSpeed: 6,
  sleepTime: 0.6,
};

// Materials: density (mass per area), bounciness, grip and look.
export const MATERIALS = {
  wood:   { density: 0.0016, restitution: 0.12, friction: 0.55, fill: '#c98f4e', edge: '#8a5a24', name: 'Wood' },
  steel:  { density: 0.0042, restitution: 0.08, friction: 0.35, fill: '#9aa7b5', edge: '#5d6b7a', name: 'Steel' },
  rubber: { density: 0.0011, restitution: 0.82, friction: 0.85, fill: '#e4572e', edge: '#9c2f14', name: 'Rubber' },
  stone:  { density: 0.0032, restitution: 0.05, friction: 0.7,  fill: '#8d8d9b', edge: '#55555f', name: 'Stone' },
  glass:  { density: 0.0014, restitution: 0.3,  friction: 0.2,  fill: '#9fd8e8', edge: '#4d94a8', name: 'Glass' },
  gold:   { density: 0.005,  restitution: 0.2,  friction: 0.4,  fill: '#f2c14e', edge: '#a67c1a', name: 'Gold' },
};

// Spawn tools in toolbar order. `shape` is what the world builds; `size`
// is the default size in pixels; `material` picks the row above.
export const TOOLS = [
  { id: 'grab',    label: 'Grab',    hint: 'Drag parts around, fling them' },
  { id: 'ball',    label: 'Ball',    shape: 'circle', material: 'rubber', size: 26, hint: 'Click to drop a bouncy ball' },
  { id: 'crate',   label: 'Crate',   shape: 'box', material: 'wood', size: 54, hint: 'Click to drop a wooden crate' },
  { id: 'plank',   label: 'Plank',   shape: 'box', material: 'wood', size: 130, hint: 'Click to drop a long plank' },
  { id: 'wheel',   label: 'Wheel',   shape: 'circle', material: 'steel', size: 34, hint: 'Click to drop a heavy wheel — it rolls' },
  { id: 'brick',   label: 'Brick',   shape: 'box', material: 'stone', size: 44, hint: 'Click to drop a stone brick' },
  { id: 'chain',   label: 'Chain',   shape: 'chain', material: 'steel', size: 6, hint: 'Click to drop a dangling chain' },
  { id: 'bomb',    label: 'Bomb',    shape: 'bomb', material: 'steel', size: 22, hint: 'Click to blast everything nearby' },
  { id: 'pin',     label: 'Pin',     shape: 'pin', material: 'steel', size: 8, hint: 'Click a part to nail it in place' },
  { id: 'erase',   label: 'Erase',   shape: 'erase', material: 'wood', size: 40, hint: 'Click a part to remove it' },
];

// The three goal modes. Each one is a small puzzle inside the sandbox:
// the player still has every tool, but a star is earned by finishing it.
export const CHALLENGES = [
  {
    id: 'topple',
    name: 'Topple the Tower',
    goal: 'Knock every crate off the high platform.',
    par: 3,
    build: 'tower',
  },
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Span the gap with planks, then roll a wheel across to the flag.',
    par: 4,
    build: 'gap',
  },
  {
    id: 'basket',
    name: 'Sink the Basket',
    goal: 'Land 3 balls in the basket. Bombs are allowed — style counts.',
    par: 5,
    build: 'basket',
  },
];

export const PALETTE = {
  skyTop: '#1d2b4a',
  skyBottom: '#3d5a80',
  ground: '#5b4632',
  groundTop: '#7a5c3e',
  hud: '#101828',
  accent: '#ffc53d',
};
