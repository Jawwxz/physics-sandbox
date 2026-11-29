// Tumbleworks physics engine: verlet point-masses joined by distance constraints.
// A shape is a set of points plus constraints; a box is 4 points + 6 constraints,
// a plank is 2 points + 1 constraint, a ball or wheel is a single point with a radius.
// Constraints can snap when stretched too far, so towers and bridges really collapse.

export class PhysicsPoint {
  constructor(x, y, radius = 6, mass = 1) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.r = radius;
    this.mass = mass;
    this.invMass = mass > 0 ? 1 / mass : 0;
    this.pinned = false;
    this.id = PhysicsPoint.nextId++;
  }
}
PhysicsPoint.nextId = 1;

export class PhysicsConstraint {
  constructor(a, b, breakAt = Infinity) {
    this.a = a;
    this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    this.breakAt = breakAt;
    this.broken = false;
  }
  // Current stretch as a multiple of the rest length.
  stretch() {
    return Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y) / this.rest;
  }
}

export class PhysicsWorld {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.groundY = height - 48;
    this.gravity = 0.55;
    this.damping = 0.995;
    this.points = [];
    this.constraints = [];
    this.edges = [];
    this.brokenCount = 0;
    this.maxPoints = 320;
  }

  addPoint(p) {
    if (this.points.length >= this.maxPoints) return null;
    this.points.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  // A solid edge between two points (a box side or a plank). Points resting
  // on it collide with the segment itself, not just its endpoints.
  addEdge(a, b) {
    const e = { a, b };
    this.edges.push(e);
    return e;
  }

  removePoint(p) {
    this.points = this.points.filter((q) => q !== p);
    this.constraints = this.constraints.filter((c) => c.a !== p && c.b !== p);
    this.edges = this.edges.filter((e) => e.a !== p && e.b !== p);
  }

  // One fixed step: integrate, then iterate constraints + collisions together
  // (a collision push that the constraints never re-solve just gets undone by
  // gravity, so stacked boxes fall through each other without this).
  step() {
    const g = this.gravity;
    for (const p of this.points) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * this.damping;
      const vy = (p.y - p.py) * this.damping;
      p.px = p.x;
      p.py = p.y;
      p.x += vx;
      p.y += vy + g;
    }

    for (let iter = 0; iter < 8; iter++) {
      for (let c = 0; c < 2; c++) {
        for (const con of this.constraints) {
          if (con.broken) continue;
          const dx = con.b.x - con.a.x;
          const dy = con.b.y - con.a.y;
          const dist = Math.hypot(dx, dy) || 0.0001;
          const diff = (dist - con.rest) / dist;
          const wSum = con.a.invMass + con.b.invMass;
          if (wSum === 0) continue;
          const wa = con.a.invMass / wSum;
          const wb = con.b.invMass / wSum;
          const ox = dx * diff;
          const oy = dy * diff;
          if (!con.a.pinned) { con.a.x += ox * wa; con.a.y += oy * wa; }
          if (!con.b.pinned) { con.b.x -= ox * wb; con.b.y -= oy * wb; }
        }
      }

      // Ground, walls and ceiling.
      for (const p of this.points) {
        if (p.y + p.r > this.groundY) {
          p.y = this.groundY - p.r;
          // Ground friction: kill most of the horizontal slide.
          p.px = p.x - (p.x - p.px) * 0.6;
        }
        if (p.x - p.r < 0) p.x = p.r;
        if (p.x + p.r > this.width) p.x = this.width - p.r;
        if (p.y - p.r < 0) p.y = p.r;
      }

      this.collidePoints();
      this.collideEdges();
    }

    // Snap constraints stretched past their breaking point.
    for (const c of this.constraints) {
      if (!c.broken && c.breakAt !== Infinity && c.stretch() > c.breakAt) {
        c.broken = true;
        this.brokenCount++;
      }
    }
    // Drop broken constraints so they stop being solved.
    if (this.brokenCount > 0) {
      this.constraints = this.constraints.filter((c) => !c.broken);
    }
  }

  // Point-point (circle) collisions, pairwise, with friction so stacked boxes
  // grip instead of sliding off each other.
  collidePoints() {
    const pts = this.points;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const overlap = (min - d) / d;
        const wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        const wa = a.invMass / wSum;
        const wb = b.invMass / wSum;
        const pushX = dx * overlap;
        const pushY = dy * overlap;
        if (!a.pinned) { a.x -= pushX * wa; a.y -= pushY * wa; }
        if (!b.pinned) { b.x += pushX * wb; b.y += pushY * wb; }
        // Friction: damp the relative tangential velocity at the contact.
        // In verlet, velocity is (x - px), so adjusting px changes velocity.
        const nx = dx / d, ny = dy / d;
        const tx = -ny, ty = nx;
        const rvx = (b.x - b.px) - (a.x - a.px);
        const rvy = (b.y - b.py) - (a.y - a.py);
        const relTan = rvx * tx + rvy * ty;
        const jt = relTan * 0.4;
        if (!a.pinned) { a.px += jt * tx * wa; a.py += jt * ty * wa; }
        if (!b.pinned) { b.px -= jt * tx * wb; b.py -= jt * ty * wb; }
      }
    }
  }

  // Point-to-edge collision: a point resting on the top edge of a box below
  // it is pushed UP along the edge normal. Point-point collisions alone push
  // the upper point DOWN once it sinks below the lower point's centre, so
  // stacked boxes fall through each other without this.
  collideEdges() {
    for (const e of this.edges) {
      const ax = e.a.x, ay = e.a.y, bx = e.b.x, by = e.b.y;
      const abx = bx - ax, aby = by - ay;
      const len2 = abx * abx + aby * aby;
      if (len2 === 0) continue;
      for (const p of this.points) {
        if (p === e.a || p === e.b) continue;
        let t = ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = ax + abx * t, cy = ay + aby * t;
        const dx = p.x - cx, dy = p.y - cy;
        const d2 = dx * dx + dy * dy;
        const min = p.r;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const overlap = (min - d) / d;
        const pushX = dx * overlap, pushY = dy * overlap;
        // Push only the point: the edge's endpoints are already held by the
        // box's own constraints and the ground, and pushing them down here
        // compresses the whole stack (the reaction is what made towers sink).
        if (!p.pinned) { p.x += pushX; p.y += pushY; }
        // Friction along the edge: damp the point's velocity tangent to the
        // edge, so a box resting on another box grips instead of sliding off.
        const elen = Math.sqrt(len2);
        const ex = abx / elen, ey = aby / elen;
        const pvx = p.x - p.px, pvy = p.y - p.py;
        const evx = (e.a.x - e.a.px) * (1 - t) + (e.b.x - e.b.px) * t;
        const evy = (e.a.y - e.a.py) * (1 - t) + (e.b.y - e.b.py) * t;
        const relTan = (pvx - evx) * ex + (pvy - evy) * ey;
        const jt = relTan * 0.5;
        if (!p.pinned) { p.px += jt * ex; p.py += jt * ey; }
      }
    }
  }

  // Highest point of any body (smallest y), for the tower-height meter.
  topY() {
    let top = Infinity;
    for (const p of this.points) {
      if (p.y - p.r < top) top = p.y - p.r;
    }
    return top === Infinity ? this.groundY : top;
  }

  clear() {
    this.points = [];
    this.constraints = [];
    this.edges = [];
    this.brokenCount = 0;
  }
}
