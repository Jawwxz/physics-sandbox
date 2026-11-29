// Tumbleworks shape builders: every shape is points + constraints in the world.
// A box is four corner points with edge and diagonal sticks (so it holds its shape
// until a hard hit snaps a diagonal and it folds). A plank is two points and one
// stick. A ball or wheel is a single heavy point with a radius.

import { PhysicsPoint, PhysicsConstraint } from './physics.js';

export function makeBall(world, x, y, r = 14) {
  const p = new PhysicsPoint(x, y, r, r / 7);
  world.addPoint(p);
  return { kind: 'ball', points: [p], color: '#ff5d5d' };
}

export function makeWheel(world, x, y, r = 22) {
  const p = new PhysicsPoint(x, y, r, r / 5);
  world.addPoint(p);
  return { kind: 'wheel', points: [p], color: '#2b2b2b' };
}

export function makeBox(world, x, y, w = 44, h = 44) {
  const hw = w / 2;
  const hh = h / 2;
  const pts = [
    new PhysicsPoint(x - hw, y - hh, 7, 1.2),
    new PhysicsPoint(x + hw, y - hh, 7, 1.2),
    new PhysicsPoint(x + hw, y + hh, 7, 1.2),
    new PhysicsPoint(x - hw, y + hh, 7, 1.2),
  ];
  for (const p of pts) world.addPoint(p);
  // Solid sides so other shapes rest on the box instead of falling through it.
  world.addEdge(pts[0], pts[1]);
  world.addEdge(pts[1], pts[2]);
  world.addEdge(pts[2], pts[3]);
  world.addEdge(pts[3], pts[0]);
  // Edges snap at 2.0x stretch, diagonals at 1.6x (diagonals fail first, box folds).
  const sticks = [
    [0, 1, 2.0], [1, 2, 2.0], [2, 3, 2.0], [3, 0, 2.0],
    [0, 2, 1.6], [1, 3, 1.6],
  ];
  for (const [a, b, br] of sticks) world.addConstraint(new PhysicsConstraint(pts[a], pts[b], br));
  return { kind: 'box', points: pts, w, h, color: '#e8a33d' };
}

export function makePlank(world, x1, y1, x2, y2) {
  const a = new PhysicsPoint(x1, y1, 6, 1.5);
  const b = new PhysicsPoint(x2, y2, 6, 1.5);
  world.addPoint(a);
  world.addPoint(b);
  world.addConstraint(new PhysicsConstraint(a, b, 1.25));
  world.addEdge(a, b);
  return { kind: 'plank', points: [a, b], color: '#b07a3f' };
}

export function makeTower(world, baseX, baseY, floors = 4) {
  const shapes = [];
  const w = 52;
  const h = 40;
  for (let f = 0; f < floors; f++) {
    // A 1px gap per floor: boxes placed exactly on top of each other have
    // coincident corners (distance 0), which the collision pass skips, and
    // the upper box then sinks below the lower box's top edge before any
    // collision can catch it. The gap keeps the contact working.
    const y = baseY - h / 2 - f * (h + 1);
    const x = baseX;
    shapes.push(makeBox(world, x, y, w, h));
  }
  return shapes;
}

export function makeVehicle(world, x, y) {
  // Two wheels joined by a plank body: it rolls, tips and can be driven by pushing.
  const wheelR = 20;
  const back = new PhysicsPoint(x - 34, y - wheelR, wheelR, 2.5);
  const front = new PhysicsPoint(x + 34, y - wheelR, wheelR, 2.5);
  const bodyA = new PhysicsPoint(x - 30, y - wheelR - 26, 6, 1);
  const bodyB = new PhysicsPoint(x + 30, y - wheelR - 26, 6, 1);
  for (const p of [back, front, bodyA, bodyB]) world.addPoint(p);
  const sticks = [
    [back, bodyA, 1.4], [front, bodyB, 1.4], [bodyA, bodyB, 1.4],
    [back, bodyB, 1.5], [front, bodyA, 1.5],
  ];
  for (const [a, b, br] of sticks) world.addConstraint(new PhysicsConstraint(a, b, br));
  return { kind: 'vehicle', points: [back, front, bodyA, bodyB], color: '#3fa7ff' };
}

export function makeBridge(world, x1, x2, y, segments = 5) {
  // A plank bridge across a gap, pinned at both ends.
  const shapes = [];
  const step = (x2 - x1) / segments;
  let prev = null;
  for (let i = 0; i <= segments; i++) {
    const p = new PhysicsPoint(x1 + i * step, y, 6, 1);
    if (i === 0 || i === segments) p.pinned = true;
    world.addPoint(p);
    if (prev) world.addConstraint(new PhysicsConstraint(prev, p, 1.3));
    prev = p;
  }
  shapes.push({ kind: 'bridge', points: [], color: '#b07a3f' });
  return shapes;
}
