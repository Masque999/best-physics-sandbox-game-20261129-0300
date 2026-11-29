// Tumbleyard — the physics engine.
// A small rigid-body engine written for this game: circles and boxes,
// gravity, SAT collision, impulse solving with friction and restitution,
// distance joints (chains, pinned planks) and sleeping piles.
// Fixed-step only: step() is called with WORLD.stepSeconds, never with a
// frame delta, so the same inputs always give the same motion.

import { MATERIALS } from './config.js';

let nextBodyId = 1;

function boxInertia(mass, w, h) {
  return (mass * (w * w + h * h)) / 12;
}

export function makeBody(spec) {
  const mat = MATERIALS[spec.material] || MATERIALS.wood;
  const body = {
    id: nextBodyId++,
    kind: spec.kind,
    label: spec.label || spec.kind,
    material: spec.material || 'wood',
    x: spec.x,
    y: spec.y,
    vx: spec.vx || 0,
    vy: spec.vy || 0,
    angle: spec.angle || 0,
    va: spec.va || 0,
    fixed: !!spec.fixed,
    restitution: spec.restitution ?? mat.restitution,
    friction: spec.friction ?? mat.friction,
    fill: spec.fill || mat.fill,
    edge: spec.edge || mat.edge,
    sleeping: false,
    stillTime: 0,
    born: spec.born || 0,
  };
  if (body.kind === 'circle') {
    body.r = spec.r;
    const area = Math.PI * body.r * body.r;
    body.mass = mat.density * area;
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.w = spec.w;
    body.h = spec.h;
    body.mass = mat.density * body.w * body.h;
    body.inertia = boxInertia(body.mass, body.w, body.h);
  }
  if (body.fixed) {
    body.mass = Infinity;
    body.inertia = Infinity;
  }
  body.invMass = body.mass === Infinity ? 0 : 1 / body.mass;
  body.invInertia = body.inertia === Infinity ? 0 : 1 / body.inertia;
  return body;
}

// World-space corners of a box, in order.
export function boxCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  const local = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return local.map(([lx, ly]) => ({
    x: b.x + lx * c - ly * s,
    y: b.y + lx * s + ly * c,
  }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function projectBox(corners, axis) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function supportPoint(corners, dir) {
  let best = corners[0];
  let bestD = -Infinity;
  for (const p of corners) {
    const d = p.x * dir.x + p.y * dir.y;
    if (d > bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// --- narrow-phase: each returns null, or { nx, ny, depth, px, py } where
// (nx, ny) points from body A toward body B. -----------------------------

function collideCircleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radii = a.r + b.r;
  if (distSq >= radii * radii || distSq === 0) return null;
  const dist = Math.sqrt(distSq);
  return {
    nx: dx / dist,
    ny: dy / dist,
    depth: radii - dist,
    px: a.x + (dx / dist) * a.r,
    py: a.y + (dy / dist) * a.r,
  };
}

function collideCircleBox(circle, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  // Circle centre in the box's local frame.
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const ox = lx - cx;
  const oy = ly - cy;
  const distSq = ox * ox + oy * oy;
  if (distSq >= circle.r * circle.r) return null;
  let nx;
  let ny;
  let depth;
  let px;
  let py;
  if (distSq > 0.0001) {
    const dist = Math.sqrt(distSq);
    // Local normal, rotated back to world space.
    const cc = Math.cos(box.angle);
    const ss = Math.sin(box.angle);
    const lnx = ox / dist;
    const lny = oy / dist;
    nx = lnx * cc - lny * ss;
    ny = lnx * ss + lny * cc;
    depth = circle.r - dist;
    px = box.x + cx * cc - cy * ss;
    py = box.y + cx * ss + cy * cc;
  } else {
    // Centre inside the box: push out along the shallowest axis.
    const pushX = hw - Math.abs(lx);
    const pushY = hh - Math.abs(ly);
    const cc = Math.cos(box.angle);
    const ss = Math.sin(box.angle);
    if (pushX < pushY) {
      const sign = lx >= 0 ? 1 : -1;
      nx = sign * cc;
      ny = sign * ss;
      depth = pushX + circle.r;
    } else {
      const sign = ly >= 0 ? 1 : -1;
      nx = -sign * ss;
      ny = sign * cc;
      depth = pushY + circle.r;
    }
    px = circle.x;
    py = circle.y;
  }
  // Normal must point from A (circle) toward B (box): flip it.
  return { nx: -nx, ny: -ny, depth, px, py };
}

function collideBoxBox(a, b) {
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectBox(cornersA, axis);
    const pb = projectBox(cornersB, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Face the axis from A toward B.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if (dx * nx + dy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const supA = supportPoint(cornersA, { x: nx, y: ny });
  const supB = supportPoint(cornersB, { x: -nx, y: -ny });
  return {
    nx,
    ny,
    depth: minOverlap,
    px: (supA.x + supB.x) / 2,
    py: (supA.y + supB.y) / 2,
  };
}

export function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return collideCircleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') return collideCircleBox(a, b);
  if (a.kind === 'box' && b.kind === 'circle') {
    const hit = collideCircleBox(b, a);
    if (!hit) return null;
    return { nx: -hit.nx, ny: -hit.ny, depth: hit.depth, px: hit.px, py: hit.py };
  }
  return collideBoxBox(a, b);
}

// Box-box contacts as a list: every corner of either box that lies inside
// the other becomes a contact point, all sharing the shallowest axis. Two
// points under a resting crate hold it level; one point under a corner
// tips it over, which is why stacks built on a single contact wobble.
function cornerInsideBox(point, box) {
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = point.x - box.x;
  const dy = point.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= box.w / 2 + 1 && Math.abs(ly) <= box.h / 2 + 1;
}

export function collideBoxBoxAll(a, b) {
  const single = collideBoxBox(a, b);
  if (!single) return [];
  const points = [];
  for (const p of boxCorners(a)) {
    if (cornerInsideBox(p, b)) points.push(p);
  }
  for (const p of boxCorners(b)) {
    if (cornerInsideBox(p, a)) points.push(p);
  }
  if (points.length === 0) return [single];
  // Keep at most the two farthest-apart points: they bracket the contact.
  if (points.length > 2) {
    let best = [points[0], points[1]];
    let bestD = -1;
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const d = dx * dx + dy * dy;
        if (d > bestD) {
          bestD = d;
          best = [points[i], points[j]];
        }
      }
    }
    return best.map((p) => ({ nx: single.nx, ny: single.ny, depth: single.depth, px: p.x, py: p.y }));
  }
  return points.map((p) => ({ nx: single.nx, ny: single.ny, depth: single.depth, px: p.x, py: p.y }));
}

// --- impulse resolution ---------------------------------------------------

function applyImpulse(body, ix, iy, px, py) {
  if (body.invMass === 0) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.va += body.invInertia * (rx * iy - ry * ix);
}

function resolveContact(a, b, contact, out) {
  const { nx, ny, depth, px, py } = contact;
  const rax = px - a.x;
  const ray = py - a.y;
  const rbx = px - b.x;
  const rby = py - b.y;
  const vaX = a.vx - a.va * ray;
  const vaY = a.vy + a.va * rax;
  const vbX = b.vx - b.va * rby;
  const vbY = b.vy + b.va * rbx;
  const rvx = vbX - vaX;
  const rvy = vbY - vaY;
  const vn = rvx * nx + rvy * ny;
  // Resting contacts do not bounce: only a real impact gets restitution,
  // otherwise stacks jitter themselves apart.
  const restitution = vn < -60 ? Math.min(a.restitution, b.restitution) : 0;
  const rnA = rax * ny - ray * nx;
  const rnB = rbx * ny - rby * nx;
  const massSum =
    a.invMass + b.invMass + a.invInertia * rnA * rnA + b.invInertia * rnB * rnB;
  if (massSum === 0) return;
  // Normal impulse: only push apart when closing, plus a restitution bounce.
  if (vn < 0) {
    let j = -(1 + restitution) * vn / massSum;
    const ix = j * nx;
    const iy = j * ny;
    applyImpulse(a, -ix, -iy, px, py);
    applyImpulse(b, ix, iy, px, py);
    out.impact = Math.max(out.impact, -vn);
  }
  // Friction impulse, capped by the Coulomb limit.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const friction = Math.sqrt(a.friction * b.friction);
  let jt = -vt / massSum;
  const maxFriction = friction * Math.abs(-(1 + restitution) * vn / massSum) * massSum;
  jt = Math.max(-Math.abs(maxFriction), Math.min(Math.abs(maxFriction), jt));
  applyImpulse(a, -jt * tx, -jt * ty, px, py);
  applyImpulse(b, jt * tx, jt * ty, px, py);
  // Positional correction: shove the pair apart so piles stop sinking.
  const slop = 0.5;
  const correction = Math.max(depth - slop, 0) / (a.invMass + b.invMass) * 0.4;
  if (correction > 0) {
    a.x -= nx * correction * a.invMass;
    a.y -= ny * correction * a.invMass;
    b.x += nx * correction * b.invMass;
    b.y += ny * correction * b.invMass;
  }
}

// A distance joint: keeps two anchor points a fixed distance apart.
// Used for chains and for pinning a plank's end to the world.
// (ax, ay) is a's anchor in a's local frame — or world coordinates when a
// is null (a world pin); (bx, by) likewise for b. The rest length is the
// distance between the two anchors as they sit right now, so a joint made
// between parts already in place starts slack-free instead of shoving them.
export function makeJoint(a, b, ax, ay, bx, by) {
  const worldAx = a ? a.x + ax : ax;
  const worldAy = a ? a.y + ay : ay;
  const worldBx = b ? b.x + bx : bx;
  const worldBy = b ? b.y + by : by;
  return {
    a,
    b,
    ax,
    ay,
    bx,
    by,
    rest: Math.hypot(worldBx - worldAx, worldBy - worldAy),
    broken: false,
  };
}

function solveJoint(joint) {
  const { a, b } = joint;
  if (joint.broken) return;
  const worldAx = a ? { x: a.x + joint.ax, y: a.y + joint.ay } : { x: joint.ax, y: joint.ay };
  const worldBx = b ? { x: b.x + joint.bx, y: b.y + joint.by } : { x: joint.bx, y: joint.by };
  let dx = worldBx.x - worldAx.x;
  let dy = worldBx.y - worldAx.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  const diff = (dist - joint.rest) / dist;
  const invA = a ? a.invMass : 0;
  const invB = b ? b.invMass : 0;
  const sum = invA + invB;
  if (sum === 0) return;
  dx *= diff;
  dy *= diff;
  if (a) {
    a.x += dx * (invA / sum);
    a.y += dy * (invA / sum);
  }
  if (b) {
    b.x -= dx * (invB / sum);
    b.y -= dy * (invB / sum);
  }
}

// Velocity-level joint solve: remove the stretch speed along the joint
// axis, so a hanging chain stops storing gravity as velocity.
function solveJointVelocity(joint) {
  const { a, b } = joint;
  if (joint.broken) return;
  const ax = a ? { x: a.x + joint.ax, y: a.y + joint.ay } : { x: joint.ax, y: joint.ay };
  const bx = b ? { x: b.x + joint.bx, y: b.y + joint.by } : { x: joint.bx, y: joint.by };
  let dx = bx.x - ax.x;
  let dy = bx.y - ax.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  dx /= dist;
  dy /= dist;
  const va = a ? pointVelocity(a, ax) : { x: 0, y: 0 };
  const vb = b ? pointVelocity(b, bx) : { x: 0, y: 0 };
  const vn = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
  if (vn === 0) return;
  const invA = a ? a.invMass : 0;
  const invB = b ? b.invMass : 0;
  const sum = invA + invB;
  if (sum === 0) return;
  const j = -vn / sum;
  if (a) applyImpulse(a, -j * dx, -j * dy, ax.x, ax.y);
  if (b) applyImpulse(b, j * dx, j * dy, bx.x, bx.y);
}

function pointVelocity(body, p) {
  const rx = p.x - body.x;
  const ry = p.y - body.y;
  return { x: body.vx - body.va * ry, y: body.vy + body.va * rx };
}

// One fixed step of the whole world. `world` carries bodies, joints and the
// bounds; `report` collects the loudest impact this step for sound/effects.
export function stepPhysics(world, dt, report) {
  const gravity = world.gravity;
  for (const b of world.bodies) {
    if (b.fixed || b.sleeping) continue;
    b.vy += gravity * dt;
    // Light air drag so nothing accelerates forever.
    b.vx *= 1 - 0.12 * dt;
    b.vy *= 1 - 0.02 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.va * dt;
    b.va *= 1 - 0.25 * dt;
  }
  // Joints first, so chains hold their shape before contacts push them.
  // Position passes pull the anchors together; a velocity pass then takes
  // the stretch speed back out, or a hanging chain stores gravity as
  // velocity forever and lets go like a bomb.
  for (let i = 0; i < 3; i++) {
    for (const j of world.joints) solveJoint(j);
  }
  for (const j of world.joints) solveJointVelocity(j);
  // Contacts, a few relaxation passes so stacks settle instead of buzzing.
  const bodies = world.bodies;
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let k = i + 1; k < bodies.length; k++) {
        const b = bodies[k];
        if (a.fixed && b.fixed) continue;
        if (a.sleeping && b.sleeping) continue;
        // Cheap broad-phase: bounding circles.
        const ra = a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
        const rb = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        if (a.kind === 'box' && b.kind === 'box') {
          const hits = collideBoxBoxAll(a, b);
          if (hits.length === 0) continue;
          if (a.sleeping) wakeBody(a);
          if (b.sleeping) wakeBody(b);
          for (const hit of hits) resolveContact(a, b, hit, report);
          continue;
        }
        const hit = collide(a, b);
        if (!hit) continue;
        if (a.sleeping) wakeBody(a);
        if (b.sleeping) wakeBody(b);
        resolveContact(a, b, hit, report);
      }
    }
  }
  // Bounds: floor and side walls. The ceiling is open — things can fly out
  // and fall back, which is half the fun.
  for (const b of world.bodies) {
    if (b.fixed) continue;
    const r = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
    if (b.y + r > world.floorY && b.vy > -1) {
      b.y = world.floorY - r;
      if (b.vy > 40) report.impact = Math.max(report.impact, b.vy * 0.5);
      b.vy = -b.vy * b.restitution;
      if (Math.abs(b.vy) < 12) b.vy = 0;
      b.vx *= 1 - b.friction * 0.2;
      b.va *= 1 - b.friction * 0.2;
    }
    if (b.x - r < 0) {
      b.x = r;
      b.vx = Math.abs(b.vx) * b.restitution;
    }
    if (b.x + r > world.width) {
      b.x = world.width - r;
      b.vx = -Math.abs(b.vx) * b.restitution;
    }
  }
  // Sleeping: bodies that barely move for a while freeze, waking on touch.
  for (const b of world.bodies) {
    if (b.fixed || b.sleeping) continue;
    const speed = Math.hypot(b.vx, b.vy) + Math.abs(b.va) * 20;
    if (speed < world.sleepSpeed) {
      b.stillTime += dt;
      if (b.stillTime > world.sleepTime) {
        b.sleeping = true;
        b.vx = 0;
        b.vy = 0;
        b.va = 0;
      }
    } else {
      b.stillTime = 0;
    }
  }
}

export function wakeBody(b) {
  b.sleeping = false;
  b.stillTime = 0;
}

// A radial blast: everything nearby gets shoved away from (x, y).
export function explode(world, x, y, power, radius) {
  for (const b of world.bodies) {
    if (b.fixed) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius || dist === 0) continue;
    wakeBody(b);
    const falloff = 1 - dist / radius;
    const push = power * falloff;
    b.vx += (dx / dist) * push;
    b.vy += (dy / dist) * push - push * 0.35;
    b.va += (dx / dist) * push * 0.004;
  }
}
