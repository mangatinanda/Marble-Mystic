/** A single full-screen canvas for sparks and confetti. It only runs while something is alive. */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  confetti: boolean;
  rot: number;
  spin: number;
}

const canvas = document.getElementById('fx') as HTMLCanvasElement | null;
const g = canvas?.getContext('2d') ?? null;
const particles: Particle[] = [];
let running = false;
let last = 0;
let dpr = 1;

export const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
resize();
window.addEventListener('resize', resize);

function frame(now: number) {
  if (!g || !canvas) return;
  const dt = Math.min((now - last) / 1000, 0.04);
  last = now;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, window.innerWidth, window.innerHeight);
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0 || p.y > window.innerHeight + 40) {
      particles.splice(i, 1);
      continue;
    }
    const drag = p.confetti ? 0.985 : 0.94;
    p.vx *= drag;
    p.vy = p.vy * drag + (p.confetti ? 520 : 900) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    const t = p.life / p.max;
    g.globalAlpha = Math.min(1, t * 2.2);
    g.fillStyle = p.color;
    if (p.confetti) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.scale(1, Math.cos(p.rot * 1.7));
      g.fillRect(-p.size / 2, -p.size / 3, p.size, p.size / 1.5);
      g.restore();
    } else {
      g.beginPath();
      g.arc(p.x, p.y, p.size * (0.4 + 0.6 * t), 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalAlpha = 1;
  if (particles.length) requestAnimationFrame(frame);
  else running = false;
}

function kick() {
  if (running || !g) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}

/** Sparks flying outward from a point, used when a marble shatters. */
export function burst(x: number, y: number, colors: string[], count = 16, power = 1) {
  const n = calm.matches ? Math.ceil(count / 4) : count;
  for (let i = 0; i < n; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (90 + Math.random() * 260) * power;
    const max = 0.35 + Math.random() * 0.45;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 120 * power,
      life: max,
      max,
      size: 1.6 + Math.random() * 3.4,
      color: colors[i % colors.length],
      confetti: false,
      rot: 0,
      spin: 0,
    });
  }
  kick();
}

/** Confetti fountain from the bottom corners. */
export function confetti(colors: string[], amount = 90) {
  const n = calm.matches ? Math.ceil(amount / 5) : amount;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < n; i++) {
    const fromLeft = i % 2 === 0;
    const angle = (fromLeft ? -Math.PI / 3 : (-2 * Math.PI) / 3) + (Math.random() - 0.5) * 0.9;
    const speed = 520 + Math.random() * 620;
    const max = 1.6 + Math.random() * 1.4;
    particles.push({
      x: fromLeft ? -10 : w + 10,
      y: h * (0.62 + Math.random() * 0.2),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: max,
      max,
      size: 6 + Math.random() * 7,
      color: colors[i % colors.length],
      confetti: true,
      rot: Math.random() * 6,
      spin: (Math.random() - 0.5) * 14,
    });
  }
  kick();
}
