// Tumbleyard — mouse, touch and keyboard input.
// The canvas reports pointer positions in world pixels; this module turns
// them into tool actions: spawning parts, grabbing bodies with a spring,
// pinning, erasing and blasting. The drag spring is part of the sim: the
// grabbed body is pulled toward the pointer by a strong spring each step,
// so flinging feels like throwing, not teleporting.

import { TOOLS } from './config.js';
import { spawnCircle, spawnBox, spawnChain, blast, removeBody } from './world.js';
import { wakeBody } from './physics.js';

export function createInput(canvas, world, hooks) {
  const input = {
    tool: 'grab',
    mouse: { x: 0, y: 0, down: false },
    grabbed: null,
    grabOffset: { x: 0, y: 0 },
    hovered: null,
    material: 'wood',
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function bodyAt(x, y) {
    // Topmost body first: search from the end of the list.
    for (let i = world.bodies.length - 1; i >= 0; i--) {
      const b = world.bodies[i];
      if (b.fixed && b.label !== 'plank') continue;
      if (b.kind === 'circle') {
        const dx = x - b.x;
        const dy = y - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) return b;
      } else {
        const c = Math.cos(-b.angle);
        const s = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * c - dy * s;
        const ly = dx * s + dy * c;
        if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b;
      }
    }
    return null;
  }

  function useTool(x, y) {
    const def = TOOLS.find((t) => t.id === input.tool);
    if (!def) return;
    switch (def.id) {
      case 'grab': {
        const target = bodyAt(x, y);
        if (target && !target.fixed) {
          input.grabbed = target;
          input.grabOffset = { x: target.x - x, y: target.y - y };
          wakeBody(target);
        }
        break;
      }
      case 'ball':
        spawnCircle(world, x, y, def.size, def.material, 'ball');
        hooks.onSpawn('ball');
        break;
      case 'crate':
        spawnBox(world, x, y, def.size, def.size, def.material, 0, 'crate');
        hooks.onSpawn('crate');
        break;
      case 'plank':
        spawnBox(world, x, y, def.size, 16, def.material, 0, 'plank');
        hooks.onSpawn('plank');
        break;
      case 'wheel':
        spawnCircle(world, x, y, def.size, def.material, 'wheel');
        hooks.onSpawn('wheel');
        break;
      case 'brick':
        spawnBox(world, x, y, def.size, def.size * 0.5, def.material, 0, 'brick');
        hooks.onSpawn('brick');
        break;
      case 'chain':
        spawnChain(world, x, y, 8);
        hooks.onSpawn('chain');
        break;
      case 'bomb':
        blast(world, x, y);
        hooks.onBlast(x, y);
        break;
      case 'pin': {
        const target = bodyAt(x, y);
        if (target && !target.fixed) {
          target.fixed = true;
          target.invMass = 0;
          target.invInertia = 0;
          target.vx = 0;
          target.vy = 0;
          target.va = 0;
          hooks.onPin(target);
        }
        break;
      }
      case 'erase': {
        const target = bodyAt(x, y);
        if (target && !target.fixed) removeBody(world, target);
        break;
      }
      default:
        break;
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = toWorld(event);
    input.mouse = { x: p.x, y: p.y, down: true };
    useTool(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (event) => {
    const p = toWorld(event);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.hovered = bodyAt(p.x, p.y);
  });
  canvas.addEventListener('pointerup', () => {
    input.mouse.down = false;
    input.grabbed = null;
  });
  canvas.addEventListener('pointercancel', () => {
    input.mouse.down = false;
    input.grabbed = null;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT')) return;
    const key = event.key.toLowerCase();
    const byKey = { 1: 'grab', 2: 'ball', 3: 'crate', 4: 'plank', 5: 'wheel', 6: 'brick', 7: 'chain', 8: 'bomb', 9: 'pin', 0: 'erase' };
    if (byKey[key]) {
      input.tool = byKey[key];
      hooks.onTool(input.tool);
      return;
    }
    if (key === ' ') {
      event.preventDefault();
      hooks.onTogglePause();
    }
    if (key === 'c') hooks.onClear();
    if (key === 'g') hooks.onToggleGravity();
  });

  return input;
}

// Apply the grab spring for this step: pull the held body toward the
// pointer hard enough to lift it, softly enough to feel weighty.
export function applyGrab(input, dt) {
  const body = input.grabbed;
  if (!body || !input.mouse.down) return;
  const targetX = input.mouse.x + input.grabOffset.x;
  const targetY = input.mouse.y + input.grabOffset.y;
  const stiffness = 90;
  const damping = 14;
  const fx = (targetX - body.x) * stiffness - body.vx * damping;
  const fy = (targetY - body.y) * stiffness - body.vy * damping;
  body.vx += fx * dt * 8;
  body.vy += fy * dt * 8;
  body.va *= 1 - 6 * dt;
}
