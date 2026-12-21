import { PLAYER_X_PX, TICK_HZ } from '../constants';
import type { GameState } from '../engine';
import { crestsOf, type Obstacle } from '../obstacles';
import type { Layout } from './layout';
import { BRAND } from './palette';

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: 1 | 2 | 3;
  tone: number;
}

const DROP_GRAVITY_PX_PER_S2 = 520;
const MAX_DROPS = 260;
const CREST_RATE = 14;
const FOOT_RATE = 10;
const WAKE = 70;

const DAY_COLORS = ['#FFFFFF', '#3FC48A', BRAND.green, '#7FE3AA'];
const NIGHT_COLORS = [BRAND.mint, '#7FE3AA', BRAND.lime, BRAND.lime2];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]!;

export class WaterFx {
  private drops: Drop[] = [];
  private readonly budget = new WeakMap<Obstacle, number>();
  private readonly splashed = new WeakSet<Obstacle>();
  private last: number | null = null;
  private readonly crashed = new WeakSet<GameState>();

  constructor(private readonly onSplash: () => void = () => {}) {}

  reset(): void {
    this.drops = [];
  }

  get count(): number {
    return this.drops.length;
  }

  update(s: GameState, now: number): void {
    const dt = this.last === null ? 0 : Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (dt === 0) return;
    const running = s.status === 'running';
    const track = running ? s.speed * TICK_HZ : 0;

    for (const d of this.drops) {
      d.age += dt;
      d.x += (d.vx - track) * dt;
      d.vy -= DROP_GRAVITY_PX_PER_S2 * dt;
      d.y += d.vy * dt;
    }
    this.drops = this.drops.filter((d) => d.age < d.life && d.y > -2);
    if (s.status === 'crashed' && s.hit !== 'bus' && !this.crashed.has(s)) {
      this.crashed.add(s);
      this.burst(PLAYER_X_PX + 20, s.player.y + 10, 40);
    }
    if (!running) return;

    for (const o of s.obstacles) {
      if (o.kind === 'bus') continue;
      const crests = crestsOf(o);
      let budget = (this.budget.get(o) ?? 0) + dt * (CREST_RATE * crests.length + FOOT_RATE);
      while (budget >= 1) {
        budget -= 1;
        if (Math.random() < FOOT_RATE / (CREST_RATE * crests.length + FOOT_RATE)) {
          this.push({ x: o.x + rand(0, 10), y: 1, vx: rand(-70, -20), vy: rand(30, 90), life: rand(0.25, 0.45), size: 1 });
        } else {
          const c = pick(crests);
          this.push({ x: o.x + c.x + rand(-4, 4), y: c.y + rand(-2, 2), vx: rand(-150, -40), vy: rand(40, 150), life: rand(0.45, 0.8), size: Math.random() < 0.35 ? 2 : 1 });
        }
      }
      this.budget.set(o, budget);

      const under = o.x < PLAYER_X_PX + 24 && o.x + o.w > PLAYER_X_PX + 8;
      if (under && s.player.y > 6 && !this.splashed.has(o)) {
        this.splashed.add(o);
        this.burst(PLAYER_X_PX + 16, 2, 22);
        this.onSplash();
      }
    }
  }

  burst(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const r = Math.random();
      this.push({ x: x + rand(-6, 6), y, vx: rand(-160, 80), vy: rand(110, 260), life: rand(0.55, 0.9), size: r < 0.2 ? 3 : r < 0.6 ? 2 : 1 });
    }
  }

  private push(d: Omit<Drop, 'age' | 'tone'>): void {
    if (this.drops.length >= MAX_DROPS) this.drops.shift();
    this.drops.push({ ...d, age: 0, tone: Math.floor(Math.random() * DAY_COLORS.length) });
  }

  drawWakes(ctx: CanvasRenderingContext2D, L: Layout, s: GameState, alpha: number, t: number): void {
    const p = L.pixel;
    for (const o of s.obstacles) {
      if (o.kind === 'bus') continue;
      const x0 = o.prevX + (o.x - o.prevX) * alpha + o.w - 6;
      for (let i = 0; i < WAKE; i += 3) {
        const fade = 1 - i / WAKE;
        if (Math.sin(i * 0.9 - t * 9) < -0.2 + i / WAKE) continue;
        ctx.globalAlpha = 0.75 * fade;
        ctx.fillStyle = i % 2 ? (s.night > 0.5 ? BRAND.mint : '#FFFFFF') : '#7FE3AA';
        const sx = Math.round(L.worldLeft + (x0 + i) * L.scale);
        ctx.fillRect(sx, L.groundY - p, p * 2, p);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawDrops(ctx: CanvasRenderingContext2D, L: Layout, night: number): void {
    const p = L.pixel;
    const colors = night > 0.5 ? NIGHT_COLORS : DAY_COLORS;
    for (const d of this.drops) {
      const left = d.life - d.age;
      ctx.globalAlpha = Math.min(1, left / (d.life * 0.4));
      ctx.fillStyle = colors[d.tone]!;
      const s = p * d.size;
      ctx.fillRect(Math.round(L.worldLeft + d.x * L.scale - s / 2), Math.round(L.groundY - d.y * L.scale - s / 2), s, s);
    }
    ctx.globalAlpha = 1;
  }
}
