// Tumbleworks game: a 2D physics sandbox. Build towers, bridges and vehicles from
// balls, boxes, planks and wheels, then watch them stand, roll or collapse.
// Tools: Ball, Box, Plank (drag), Wheel, Vehicle, Bomb, Grab, Eraser.
// Challenges: Free Play, Tower (build to the line), Demolition (knock the tower down).

import { PhysicsWorld } from './physics.js';
import { makeBall, makeWheel, makeBox, makePlank, makeTower, makeVehicle } from './shapes.js';
import { SoundBank } from './audio.js';

const TOOLS = ['ball', 'box', 'plank', 'wheel', 'vehicle', 'bomb', 'grab', 'eraser'];

export class Tumbleworks {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ui = ui;
    this.world = new PhysicsWorld(canvas.width, canvas.height);
    this.shapes = [];
    this.sounds = new SoundBank();
    this.tool = 'box';
    this.challenge = 'free';
    this.partsPlaced = 0;
    this.maxHeight = 0;
    this.collapses = 0;
    this.won = false;
    this.particles = [];
    this.dragStart = null;
    this.grabbed = null;
    this.mouse = { x: 0, y: 0, down: false };
    this.targetLineY = 190;
    this.towerBase = null;
    this.lastBroken = 0;
    this.bindInput();
  }

  setTool(name) {
    if (!TOOLS.includes(name)) return;
    this.tool = name;
    for (const el of this.ui.toolButtons) el.classList.toggle('active', el.dataset.tool === name);
    this.sounds.pop();
  }

  setChallenge(name) {
    this.challenge = name;
    this.won = false;
    this.clearWorld();
    if (name === 'demolition') {
      this.towerBase = makeTower(this.world, this.canvas.width / 2, this.world.groundY, 5);
      this.shapes.push(...this.towerBase);
    } else if (name === 'tower') {
      this.towerBase = null;
    }
    this.ui.winBanner.textContent = '';
    this.ui.winBanner.classList.add('hidden');
  }

  clearWorld() {
    this.world.clear();
    this.shapes = [];
    this.particles = [];
    this.partsPlaced = 0;
    this.maxHeight = 0;
    this.collapses = 0;
    this.lastBroken = 0;
    this.won = false;
    this.grabbed = null;
  }

  spawnAt(tool, x, y) {
    let shape = null;
    if (tool === 'ball') shape = makeBall(this.world, x, y, 15);
    else if (tool === 'box') shape = makeBox(this.world, x, y, 46, 46);
    else if (tool === 'wheel') shape = makeWheel(this.world, x, y, 22);
    else if (tool === 'vehicle') shape = makeVehicle(this.world, x, y);
    if (shape) {
      this.shapes.push(shape);
      this.partsPlaced++;
      this.sounds.pop();
    }
    return shape;
  }

  explode(x, y) {
    const R = 170;
    const power = 26;
    for (const p of this.world.points) {
      if (p.pinned) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < R) {
        const f = (1 - d / R) * power;
        p.px -= (dx / d) * f;
        p.py -= (dy / d) * f - 4;
      }
    }
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 7;
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 2, life: 30 + Math.random() * 20, color: i % 3 === 0 ? '#ff9d2e' : '#6b6b6b' });
    }
    this.sounds.boom();
  }

  eraseAt(x, y) {
    // Remove the shape whose nearest point is within 28px of the click.
    let best = null;
    let bestD = 28;
    for (const s of this.shapes) {
      for (const p of s.points) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestD) { bestD = d; best = s; }
      }
    }
    if (best) {
      for (const p of best.points) this.world.removePoint(p);
      this.shapes = this.shapes.filter((s) => s !== best);
      this.sounds.pop();
    }
  }

  bindInput() {
    const cv = this.canvas;
    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) };
    };
    cv.addEventListener('mousedown', (e) => {
      const p = pos(e);
      this.mouse.down = true;
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.sounds.ensure();
      if (this.tool === 'plank') this.dragStart = p;
      else if (this.tool === 'bomb') this.explode(p.x, p.y);
      else if (this.tool === 'eraser') this.eraseAt(p.x, p.y);
      else if (this.tool === 'grab') {
        let best = null;
        let bestD = 30;
        for (const pt of this.world.points) {
          const d = Math.hypot(pt.x - p.x, pt.y - p.y);
          if (d < bestD) { bestD = d; best = pt; }
        }
        this.grabbed = best;
      } else {
        this.spawnAt(this.tool, p.x, p.y);
      }
    });
    cv.addEventListener('mousemove', (e) => {
      const p = pos(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      if (this.grabbed) {
        this.grabbed.x = p.x;
        this.grabbed.y = p.y;
        this.grabbed.px = p.x;
        this.grabbed.py = p.y;
      }
    });
    window.addEventListener('mouseup', (e) => {
      this.mouse.down = false;
      if (this.tool === 'plank' && this.dragStart) {
        const p = pos(e);
        const len = Math.hypot(p.x - this.dragStart.x, p.y - this.dragStart.y);
        if (len > 24) {
          const s = makePlank(this.world, this.dragStart.x, this.dragStart.y, p.x, p.y);
          this.shapes.push(s);
          this.partsPlaced++;
          this.sounds.pop();
        }
        this.dragStart = null;
      }
      this.grabbed = null;
    });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // A pre-built scene for a screenshot: ?shot=cover|build|collapse|vehicle
  setupShot(name) {
    this.clearWorld();
    const W = this.canvas.width;
    const G = this.world.groundY;
    if (name === 'cover') {
      this.shapes.push(...makeTower(this.world, W * 0.32, G, 5));
      this.shapes.push(makeVehicle(this.world, W * 0.68, G));
      this.shapes.push(makeBall(this.world, W * 0.5, 180, 16));
      this.shapes.push(makeBall(this.world, W * 0.58, 120, 13));
      this.shapes.push(makeBox(this.world, W * 0.82, G - 60, 46, 46));
      this.shapes.push(makePlank(this.world, W * 0.15, G - 120, W * 0.15 + 130, G - 190));
    } else if (name === 'build') {
      this.shapes.push(...makeTower(this.world, W * 0.42, G, 3));
      this.shapes.push(makeBox(this.world, W * 0.42, G - 190, 46, 46));
      this.shapes.push(makePlank(this.world, W * 0.55, G - 150, W * 0.55 + 150, G - 210));
      this.shapes.push(makeBall(this.world, W * 0.7, 200, 15));
    } else if (name === 'collapse') {
      this.shapes.push(...makeTower(this.world, W * 0.5, G, 6));
      // Tip the top of the tower over so it is mid-collapse.
      const top = this.shapes[this.shapes.length - 1];
      for (const p of top.points) { p.px -= 14; }
      this.shapes.push(makeBall(this.world, W * 0.28, 220, 18));
      this.shapes.push(makeBall(this.world, W * 0.72, 160, 14));
    } else if (name === 'vehicle') {
      // A ramp for the vehicle to roll down.
      this.shapes.push(makePlank(this.world, W * 0.12, G - 190, W * 0.42, G - 30));
      this.shapes.push(makeVehicle(this.world, W * 0.2, G - 230));
      this.shapes.push(makeBall(this.world, W * 0.6, 200, 15));
      this.shapes.push(makeBox(this.world, W * 0.78, G - 60, 46, 46));
      this.shapes.push(makeBox(this.world, W * 0.78, G - 110, 46, 46));
    }
  }

  update() {
    // Two substeps per frame keep tall stacks stable.
    this.world.step();
    this.world.step();
    if (this.world.brokenCount !== this.lastBroken) {
      this.collapses += this.world.brokenCount - this.lastBroken;
      this.lastBroken = this.world.brokenCount;
      this.sounds.thud(0.4);
    }
    for (const pt of this.particles) {
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.25;
      pt.life--;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);

    const top = this.world.topY();
    const heightPx = Math.max(0, this.world.groundY - top);
    if (heightPx > this.maxHeight) this.maxHeight = heightPx;

    if (!this.won && this.challenge === 'tower') {
      if (top <= this.targetLineY) {
        this.won = true;
        this.ui.winBanner.textContent = 'Tower reached the line — you win!';
        this.ui.winBanner.classList.remove('hidden');
        this.sounds.chime();
      }
    }
    if (!this.won && this.challenge === 'demolition' && this.towerBase) {
      // Won when every tower point has fallen below half its original height.
      const allLow = this.towerBase.every((s) => s.points.every((p) => p.y > this.world.groundY - 140));
      const snapped = this.collapses >= 3;
      if (allLow || snapped) {
        this.won = true;
        this.ui.winBanner.textContent = 'Tower demolished — you win!';
        this.ui.winBanner.classList.remove('hidden');
        this.sounds.chime();
      }
    }
    this.ui.heightValue.textContent = `${Math.round(this.maxHeight)} px`;
    this.ui.partsValue.textContent = `${this.partsPlaced}`;
    this.ui.breaksValue.textContent = `${this.collapses}`;
  }

  render() {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#7ec8f7');
    sky.addColorStop(0.7, '#cfeefc');
    sky.addColorStop(1, '#e8f6e0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Distant hills.
    ctx.fillStyle = '#a8d8a0';
    ctx.beginPath();
    ctx.moveTo(0, H - 48);
    ctx.quadraticCurveTo(W * 0.25, H - 170, W * 0.5, H - 48);
    ctx.quadraticCurveTo(W * 0.75, H - 150, W, H - 48);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Ground.
    ctx.fillStyle = '#5d8a4a';
    ctx.fillRect(0, this.world.groundY, W, H - this.world.groundY);
    ctx.fillStyle = '#4a6f3a';
    ctx.fillRect(0, this.world.groundY, W, 6);

    // Tower target line.
    if (this.challenge === 'tower') {
      ctx.strokeStyle = '#ff5d5d';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(0, this.targetLineY);
      ctx.lineTo(W, this.targetLineY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff5d5d';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('BUILD TO THIS LINE', 14, this.targetLineY - 8);
    }

    // Constraints (planks and box edges) as wooden sticks.
    ctx.lineCap = 'round';
    for (const c of this.world.constraints) {
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y);
      ctx.lineTo(c.b.x, c.b.y);
      ctx.stroke();
    }

    // Shapes.
    for (const s of this.shapes) {
      if (s.kind === 'box') {
        const [a, b, c, d] = s.points;
        ctx.fillStyle = s.color;
        ctx.strokeStyle = '#7a5a1e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Cross-brace so a box reads as a crate.
        ctx.strokeStyle = 'rgba(122,90,30,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(c.x, c.y);
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(d.x, d.y);
        ctx.stroke();
      } else if (s.kind === 'plank') {
        const [a, b] = s.points;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else if (s.kind === 'ball') {
        const p = s.points[0];
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#a02c2c';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (s.kind === 'wheel') {
        const p = s.points[0];
        ctx.fillStyle = '#2b2b2b';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.kind === 'vehicle') {
        const [back, front, bodyA, bodyB] = s.points;
        // Body.
        ctx.fillStyle = '#3fa7ff';
        ctx.strokeStyle = '#1d5f9e';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(back.x, back.y);
        ctx.lineTo(bodyA.x, bodyA.y);
        ctx.lineTo(bodyB.x, bodyB.y);
        ctx.lineTo(front.x, front.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Wheels.
        for (const w of [back, front]) {
          ctx.fillStyle = '#2b2b2b';
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ddd';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r * 0.4, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Plank preview while dragging.
    if (this.tool === 'plank' && this.dragStart && this.mouse.down) {
      ctx.strokeStyle = 'rgba(176,122,63,0.8)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(this.dragStart.x, this.dragStart.y);
      ctx.lineTo(this.mouse.x, this.mouse.y);
      ctx.stroke();
    }

    // Particles.
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / 50);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Title tag.
    ctx.fillStyle = 'rgba(20,30,45,0.75)';
    ctx.fillRect(10, 10, 250, 34);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('TUMBLEWORKS', 20, 33);
  }

  loop() {
    this.update();
    this.render();
    requestAnimationFrame(() => this.loop());
  }
}
