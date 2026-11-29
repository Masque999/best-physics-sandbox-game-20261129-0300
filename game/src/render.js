// Tumbleyard — the renderer.
// Everything is drawn on one 2D canvas with vector shapes and gradients:
// no image assets, so the game loads nothing over the network. Materials
// get their own treatment (wood grain, steel rivets, rubber shine) so a
// pile reads as built stuff, not flat coloured blobs.

import { PALETTE } from './config.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);

  function drawBackground(world, time) {
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Drifting clouds and a distant hill line for depth.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 5; i++) {
      const cx = ((i * 317 + time * 12) % (canvas.width + 260)) - 130;
      const cy = 70 + i * 34;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 64, 20, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44, cy + 8, 44, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(16,24,40,0.35)';
    ctx.beginPath();
    ctx.moveTo(0, world.floorY);
    for (let x = 0; x <= canvas.width; x += 80) {
      ctx.lineTo(x, world.floorY - 46 - Math.sin(x * 0.004 + 1.2) * 26);
    }
    ctx.lineTo(canvas.width, world.floorY);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(world) {
    const floor = world.bodies.find((b) => b.label === 'floor');
    if (floor) {
      drawBox(floor, true);
    } else {
      // Gap challenge: draw each floor half.
      for (const b of world.bodies) {
        if (b.label === 'floor-left' || b.label === 'floor-right') drawBox(b, true);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(0, world.floorY - 4, canvas.width, 4);
  }

  function drawBox(b, isGround) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = b.fill;
    ctx.strokeStyle = b.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-b.w / 2, -b.h / 2, b.w, b.h, isGround ? 2 : 6);
    ctx.fill();
    ctx.stroke();
    if (isGround) {
      ctx.restore();
      return;
    }
    // Material detail: wood grain, steel rivets, stone speckle.
    if (b.material === 'wood') {
      ctx.strokeStyle = 'rgba(90,50,10,0.45)';
      ctx.lineWidth = 1.5;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-b.w / 2 + 6, (i * b.h) / 4);
        ctx.lineTo(b.w / 2 - 6, (i * b.h) / 4 + 3);
        ctx.stroke();
      }
    } else if (b.material === 'steel') {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (const [rx, ry] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.beginPath();
        ctx.arc((rx * b.w) / 2 - rx * 8, (ry * b.h) / 2 - ry * 8, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (b.material === 'stone') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(-b.w / 5, -b.h / 5, 3, 0, Math.PI * 2);
      ctx.arc(b.w / 4, b.h / 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawCircle(b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = b.fill;
    ctx.strokeStyle = b.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // A spoke that shows the spin, and a shine that shows the roundness.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(b.angle) * (b.r - 3), Math.sin(b.angle) * (b.r - 3));
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-b.r * 0.35, -b.r * 0.4, b.r * 0.32, b.r * 0.2, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBody(b) {
    if (b.label === 'floor' || b.label === 'floor-left' || b.label === 'floor-right' || b.label === 'wall') return;
    if (b.kind === 'circle') drawCircle(b);
    else drawBox(b, false);
  }

  function drawJoints(world) {
    ctx.strokeStyle = 'rgba(20,20,30,0.85)';
    ctx.lineWidth = 2;
    for (const j of world.joints) {
      if (j.broken) continue;
      const ax = j.a ? j.a.x + j.ax : j.ax;
      const ay = j.a ? j.a.y + j.ay : j.ay;
      const bx = j.b ? j.b.x + j.bx : j.bx;
      const by = j.b ? j.b.y + j.by : j.by;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFlag(world) {
    if (!world.flag) return;
    const { x, y } = world.flag;
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + 46);
    ctx.lineTo(x, y - 46);
    ctx.stroke();
    ctx.fillStyle = '#ffc53d';
    ctx.beginPath();
    ctx.moveTo(x, y - 46);
    ctx.lineTo(x + 42, y - 34);
    ctx.lineTo(x, y - 22);
    ctx.closePath();
    ctx.fill();
  }

  function drawGrabLine(input) {
    if (!input.grabbed || !input.mouse.down) return;
    ctx.strokeStyle = 'rgba(255,197,61,0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(input.mouse.x, input.mouse.y);
    ctx.lineTo(input.grabbed.x, input.grabbed.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawHover(input) {
    const b = input.hovered;
    if (!b || b.fixed) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    if (b.kind === 'circle') {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.strokeRect(-b.w / 2 - 4, -b.h / 2 - 4, b.w + 8, b.h + 8);
    }
    ctx.restore();
  }

  return {
    render(world, input, time) {
      drawBackground(world, time);
      drawFlag(world);
      drawGround(world);
      drawJoints(world);
      for (const b of world.bodies) drawBody(b);
      drawParticles(world);
      drawGrabLine(input);
      drawHover(input);
    },
  };
}
