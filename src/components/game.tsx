import { useEffect, useRef } from 'react';

const TRACKS = [
  { n: 'Lily Flats', len: 9000, a: 35, k: 900, sky: '#a9dbd4', soil: '#4f8a4b', ai: 520 },
  { n: 'Toadstool Ridge', len: 12000, a: 65, k: 750, sky: '#f4c9a8', soil: '#8a6a45', ai: 560 },
  { n: 'Moonlit Mire', len: 15000, a: 85, k: 650, sky: '#33406b', soil: '#2f6660', ai: 600 },
];
type Track = (typeof TRACKS)[number];
type State = 'ready' | 'count' | 'race' | 'end';
type Point = [number, number];
interface Rider {
  col: string; me: boolean; x: number; y: number; v: number; vy: number; ang: number;
  spin: number; air: boolean; boost: number; down: number; done: number; top: number; msg: string;
}

const BUTTONS = [
  ['ArrowLeft', 'Lean back'], ['ArrowDown', 'Brake'], ['Space', 'Hop'],
  ['ArrowRight', 'Lean forward'], ['ArrowUp', 'Pedal'],
];

const CSS = `
.bog{max-width:900px;margin:auto;padding:8px;text-align:center;user-select:none;-webkit-user-select:none;font-weight:700}
.bog canvas{width:100%;border:3px solid #17352f;border-radius:14px;display:block}
.bog button{font:inherit;background:#f2c53d;color:#17352f;border:2px solid #17352f;border-radius:10px;padding:10px 14px;margin:4px;touch-action:none}
`;

export default function BogSprint() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keys = useRef<Record<string, boolean>>({});
  const startRef = useRef<(t: Track) => void>(() => {});

  useEffect(() => {
    const ctx = canvasRef.current!.getContext('2d')!;
    const k = keys.current;
    let T: Track = TRACKS[0];
    let riders: Rider[] = [];
    let time = 0;
    let count = 0;
    let state: State = 'ready';
    let last = 0;
    let frame = 0;

    const h = (x: number) => {
      let y = 320 + T.a * Math.sin(x / 260) + T.a * 0.5 * Math.sin(x / 117 + 2);
      const p = x % T.k;
      if (x > 600 && p < 180) y -= 70 * (p / 180) ** 2;
      else if (x > 600 && p < 230) y -= 70 * (1 - (p - 180) / 50);
      return y;
    };
    const slope = (x: number) => (h(x + 4) - h(x - 4)) / 8;

    const start = (t: Track) => {
      T = t;
      time = 0;
      count = 3;
      state = 'count';
      riders = ['#62c34a', '#e8604c', '#8d6cd1', '#f2a93b'].map((col, i) => ({
        col, me: i === 0, x: 100 - i * 30, y: h(100 - i * 30), v: 0, vy: 0, ang: 0,
        spin: 0, air: false, boost: 0, down: 0, done: 0, top: t.ai - i * 22, msg: '',
      }));
    };

    const step = (r: Rider, dt: number) => {
      if (r.down > 0) { r.down -= dt; return; }
      const fin = r.done > 0;
      const go = !fin && (r.me ? k.ArrowUp : true);
      const top = (r.me ? 600 : r.top) * (r.boost > 0 ? 1.45 : 1);
      r.boost -= dt;
      if (!r.air) {
        const s = slope(r.x);
        if (go && r.v < top) r.v += 420 * dt;
        r.v += ((600 * s) / (1 + s * s)) * dt;
        r.v -= r.v * (fin ? 1.5 : 0.25) * dt;
        if (r.me && k.ArrowDown) r.v -= 700 * dt;
        r.v = Math.max(0, Math.min(r.v, 900));
        const nx = r.x + (r.v * dt) / Math.hypot(1, s);
        const vy = (s * r.v) / Math.hypot(1, s);
        const hop = r.me && k.Space && !fin;
        if (hop || r.y + vy * dt + 900 * dt * dt < h(nx) - 0.6) {
          r.air = true;
          r.vy = vy - (hop ? 330 : 0);
          r.spin = 0;
        } else {
          r.y = h(nx);
          r.ang = Math.atan(s);
        }
        r.x = nx;
      } else {
        r.vy += 900 * dt;
        r.y += r.vy * dt;
        r.x += r.v * dt;
        const target = Math.atan(slope(r.x));
        let turn = r.me ? (Number(!!k.ArrowRight) - Number(!!k.ArrowLeft)) * 7 * dt : 0;
        if (!turn) turn = Math.sin(target - r.ang) * (r.me ? 1.2 : 4) * dt;
        r.ang += turn;
        r.spin += turn;
        if (r.y >= h(r.x)) {
          r.y = h(r.x);
          r.air = false;
          const off = Math.abs(Math.atan2(Math.sin(r.ang - target), Math.cos(r.ang - target)));
          if (off > 1.1) { r.down = 1.2; r.v = 80; r.msg = 'Splat!'; }
          else {
            const flips = Math.round(Math.abs(r.spin) / 6.283);
            if (flips) { r.boost = 1.5 * flips; r.v += 150; }
            r.msg = flips ? `${flips}× flip boost!` : '';
          }
          r.ang = target;
        }
      }
      if (!r.done && r.x >= T.len) r.done = time;
    };

    const place = () =>
      [...riders].sort((a, b) => (a.done || 1e9) - (b.done || 1e9) || b.x - a.x).indexOf(riders[0]) + 1;

    const line = (p: Point[], color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    const dot = (x: number, y: number, radius: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 7);
      ctx.fill();
    };
    const text = (s: string, x: number, y: number, size: number) => {
      ctx.font = `bold ${size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#17352f';
      ctx.strokeText(s, x, y);
      ctx.fillStyle = '#fff';
      ctx.fillText(s, x, y);
    };

    const frog = (r: Rider, cx: number, cy: number) => {
      ctx.save();
      ctx.translate(r.x - cx, r.y - cy - 14);
      ctx.rotate(r.down > 0 ? 2.6 : r.ang);
      ctx.globalAlpha = r.me ? 1 : 0.75;
      const spin = r.x / 14;
      const c = Math.cos(spin);
      const s = Math.sin(spin);
      for (const w of [-20, 20]) {
        ctx.strokeStyle = '#17352f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(w, 0, 13, 0, 7);
        ctx.stroke();
        line([[w - 11 * c, -11 * s], [w + 11 * c, 11 * s]], '#17352f', 2);
      }
      line([[-20, 0], [-5, -16], [14, -16], [0, 0], [-20, 0]], '#f6f1da', 3);
      line([[20, 0], [12, -24], [18, -26]], '#f6f1da', 3);
      line([[-6, -22], [8 + 4 * c, -10], [4 * c, 4 * s]], r.col, 6);
      line([[-6, -22], [3, -37], [15, -25]], r.col, 8);
      dot(8, -44, 10, r.col);
      dot(6, -53, 5, r.col);
      dot(14, -52, 5, r.col);
      dot(7, -54, 2, '#17352f');
      dot(15, -53, 2, '#17352f');
      ctx.restore();
    };

    const draw = () => {
      const me = riders[0];
      const cx = me.x - 270;
      const cy = Math.min(me.y - 280, h(me.x) - 300);
      ctx.fillStyle = T.sky;
      ctx.fillRect(0, 0, 900, 460);
      dot(760, 80, 36, '#fdf3c4');
      for (let i = 0; i < 14; i++) {
        const x = ((((i * 137 - cx * 0.3) % 1900) + 1900) % 1900) - 100;
        const y = 230 + (i % 4) * 25;
        line([[x, 460], [x, y]], '#17352f44', 5);
        dot(x, y, 11, '#17352f44');
      }
      ctx.fillStyle = T.soil;
      ctx.beginPath();
      ctx.moveTo(0, 460);
      for (let x = 0; x <= 910; x += 6) ctx.lineTo(x, h(x + cx) - cy);
      ctx.lineTo(910, 460);
      ctx.fill();
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? '#fff' : '#17352f';
        ctx.fillRect(T.len - cx, h(T.len) - cy - 150 + i * 15, 14, 15);
      }
      [...riders].reverse().forEach((r) => frog(r, cx, cy));
      ctx.fillStyle = '#17352f';
      ctx.fillRect(250, 16, 400, 8);
      [...riders].reverse().forEach((r) => dot(250 + 400 * Math.min(1, r.x / T.len), 20, r.me ? 9 : 6, r.col));
      text(`${place()} of 4`, 80, 42, 22);
      text(`${time.toFixed(1)} s`, 820, 42, 22);
      if (me.msg) text(me.msg, 450, 110, 24);
      if (state === 'ready') text('Pick a track above', 450, 200, 32);
      if (state === 'count') text(String(Math.ceil(count)), 450, 200, 70);
      if (state === 'end') {
        let best = me.done;
        try {
          const key = `bog${T.n}`;
          best = Math.min(best, Number(localStorage.getItem(key)) || 1e9);
          localStorage.setItem(key, String(best));
        } catch { /* storage unavailable */ }
        text(['You win!', '2nd place', '3rd place', '4th place'][place() - 1], 450, 180, 48);
        text(`Time ${me.done.toFixed(1)} s, best ${best.toFixed(1)} s`, 450, 235, 22);
      }
    };

    const loop = (t: number) => {
      const dt = Math.min(0.03, (t - last) / 1000 || 0);
      last = t;
      if (state === 'count' && (count -= dt) <= 0) state = 'race';
      if (state === 'race') {
        time += dt;
        riders.forEach((r) => step(r, dt));
        if (riders[0].done) state = 'end';
      }
      draw();
      frame = requestAnimationFrame(loop);
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      k[e.code] = e.type === 'keydown';
    };

    startRef.current = start;
    start(T);
    state = 'ready';
    frame = requestAnimationFrame(loop);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, []);

  const set = (key: string, down: boolean) => { keys.current[key] = down; };

  return (
    <div className="bog">
      <style>{CSS}</style>
      <h1>Bog Sprint</h1>
      {TRACKS.map((t) => (
        <button key={t.n} onClick={(e) => { startRef.current(t); e.currentTarget.blur(); }}>{t.n}</button>
      ))}
      <canvas ref={canvasRef} width={900} height={460} aria-label="Race view" />
      <div>
        {BUTTONS.map(([key, label]) => (
          <button
            key={key}
            onPointerDown={() => set(key, true)}
            onPointerUp={() => set(key, false)}
            onPointerLeave={() => set(key, false)}
            onPointerCancel={() => set(key, false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {label}
          </button>
        ))}
      </div>
      <p>↑ pedal, ↓ brake, Space hop, ← → spin in the air. Land level: a full flip gives a big boost.</p>
    </div>
  );
}