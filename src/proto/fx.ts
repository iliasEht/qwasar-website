/**
 * Leuchtende Partikel auf einer 2D-Fläche: Sternenstaub hinter den Drachen, Funken an der Naht des Risses,
 * Atemfunken, schwebender Staub. Additiv gezeichnet, in Seitenkoordinaten mitscrollend.
 */
export type Tone = 'mint' | 'lav' | 'white' | 'violet';
type P = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; tone: Tone; drag: number; grav: number };
const TONES: Record<Tone, string> = { mint: '103,255,209', lav: '198,179,255', white: '255,255,255', violet: '150,100,255' };

export function createFx(canvas: HTMLCanvasElement, max: number) {
  const ctx = canvas.getContext('2d')!;
  const glow = {} as Record<Tone, HTMLCanvasElement>;
  for (const t of Object.keys(TONES) as Tone[]) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!, grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.18, `rgba(${TONES[t]},0.85)`); grad.addColorStop(0.5, `rgba(${TONES[t]},0.22)`); grad.addColorStop(1, `rgba(${TONES[t]},0)`);
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64); glow[t] = c;
  }
  const ps: P[] = [];
  let w = 1, h = 1, dpr = 1;
  return {
    get count() { return ps.length; },
    resize(W: number, H: number, d: number) { w = W; h = H; dpr = d; canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); },
    emit(x: number, y: number, vx: number, vy: number, life: number, size: number, tone: Tone, drag = 0.6, grav = 0) {
      if (ps.length >= max) return;
      ps.push({ x, y, vx, vy, age: 0, life, size, tone, drag, grav });
    },
    /** dt in Sekunden; dy = seit dem letzten Bild gescrollte Strecke (Partikel bleiben an ihrer Stelle der Seite). */
    step(dt: number, dy: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]; p.age += dt;
        if (p.age >= p.life || p.y < -80 || p.y > h + 80) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
        const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt - dy;
        const f = p.age / p.life, a = Math.min(1, f * 8) * (1 - f) * (1 - f);
        const s = p.size * (0.6 + 0.4 * (1 - f));
        ctx.globalAlpha = a; ctx.drawImage(glow[p.tone], p.x - s, p.y - s, s * 2, s * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    },
    clear() { ps.length = 0; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); },
  };
}
