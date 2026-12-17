import { seededRandom } from '../../../game/sim/core';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { FINAL_BOSS, isSpecialDepth, type WorldDef, type WorldProgress } from '../../core/map';
import { useCamera } from './camera';
import { FogField, smooth } from './fog';
import { bossSprite, CHUNK, drawMotes, layoutWorld, rgba, shrineSprite, Terrain, themeOf, type MapNode, type Mote, type RGB } from './worldArt';

interface Hole {
  x: number;
  y: number;
  r: number;
}

/** Lo que el bucle de dibujo necesita de React (se actualiza en cada render). */
interface Scene {
  layout: MapNode[];
  /** Nodo donde está la bestia (0–22) y nivel alcanzado (puede pasar de 22: se cuenta en el contador). */
  here: number;
  depth: number;
  holes: Hole[];
}

/**
 * Mapa interior de un mundo: un camino de 21 niveles con el jefe final al fondo y, detrás, el contador (nodo 22) en
 * el que se sigue subiendo de nivel sin final. La niebla, del color del mundo, solo deja ver lo recorrido, el nivel
 * actual y lo que viene.
 */
export function WorldMap({
  index,
  world,
  progress,
  beastBox,
  className,
}: {
  className: string;
  index: number;
  world: WorldDef;
  progress: WorldProgress;
  /** La bestia (un elemento HTML encima del lienzo): el bucle la coloca sobre su nivel. */
  beastBox: React.RefObject<HTMLDivElement | null>;
}) {
  const theme = themeOf(world.egg);
  const depth = progress.depth;
  const here = Math.min(depth, FINAL_BOSS);
  const layout = useMemo(() => layoutWorld(index, FINAL_BOSS + 1), [index]);
  const terrain = useMemo(() => new Terrain(world.egg, index * 977 + 13), [world.egg, index]);
  const holes = useMemo(() => {
    const holes: Hole[] = layout.slice(0, here + 1).map((p, d) => ({ ...p, r: d === here ? 250 : d === FINAL_BOSS ? 230 : 170 }));
    if (here + 1 <= FINAL_BOSS) holes.push({ ...layout[here + 1], r: here + 1 === FINAL_BOSS ? 220 : 140 });
    if (here + 2 <= FINAL_BOSS) holes.push({ ...layout[here + 2], r: 70 });
    // El jefe se adivina desde lejos: su luz atraviesa la niebla.
    if (here < FINAL_BOSS - 2) holes.push({ ...layout[FINAL_BOSS], r: 60 });
    return holes;
  }, [layout, here]);

  const scene = useRef<Scene | null>(null);
  useLayoutEffect(() => {
    scene.current = { layout, here, depth, holes };
  });

  const canvas = useRef<HTMLCanvasElement>(null);
  const { cam: camRef, handlers, restored } = useCamera(canvas, {
    min: 0.35,
    max: 2.5,
    bounds: () => {
      const hs = scene.current!.holes;
      const xs = hs.map((h) => h.x);
      const ys = hs.map((h) => h.y);
      return { x0: Math.min(...xs) - 500, x1: Math.max(...xs) + 500, y0: Math.min(...ys) - 500, y1: Math.max(...ys) + 500 };
    },
  }, `world:${index}:${here}`);
  // Al entrar o avanzar, la cámara va a la bestia; al avanzar, la bestia camina hasta su nuevo nivel.
  const walk = useRef<{ from: MapNode; at: number } | null>(null);
  const lastHere = useRef<number | null>(null);
  /** Hacia dónde mira la bestia: 1 a la izquierda (como se dibuja, con la cola a la derecha), -1 a la derecha. */
  const facing = useRef(1);
  useEffect(() => {
    const s = scene.current!;
    const p = standAt(s.layout, s.here);
    if (lastHere.current !== null && lastHere.current < s.here) walk.current = { from: standAt(s.layout, s.here - 1), at: performance.now() };
    lastHere.current = s.here;
    // Al volver a la pestaña sin haber avanzado, el mapa se queda donde se dejó.
    if (restored) return;
    camRef.current = { x: p.x, y: p.y - 40, s: camRef.current.s === 1 ? 0.9 : camRef.current.s };
  }, [here, index, camRef, restored]);

  // Bucle de dibujo: terreno, caminos, niveles, niebla, partículas y la bestia.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext('2d')!;
    // Niebla clara, teñida del color del mundo.
    const tint = (a: RGB, w: number): RGB => [a[0] + (255 - a[0]) * w, a[1] + (255 - a[1]) * w, a[2] + (255 - a[2]) * w];
    const fog = new FogField(10, tint(theme.fog, 0.72), tint(theme.fog, 0.4));
    const motes: Mote[] = [];
    const boss = bossSprite(world.egg);
    const shrine = shrineSprite(theme.glow);
    let bolt: { x: number; y: number; at: number } | null = null;
    let raf = 0;
    let last = 0;
    const draw = (ms: number) => {
      raf = requestAnimationFrame(draw);
      const t = ms / 1000;
      const dt = Math.min(0.05, last ? t - last : 0.016);
      last = t;
      const s = scene.current!;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      const { x: cx, y: cy, s: k } = camRef.current;
      const toScreen = (x: number, y: number) => [(x - cx) * k + W / 2, (y - cy) * k + H / 2] as const;
      const left = cx - W / 2 / k;
      const top = cy - H / 2 / k;

      // Terreno: los trozos que se ven, sin suavizar (píxeles grandes).
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
      for (let gy = Math.floor(top / CHUNK); gy * CHUNK < top + H / k; gy++)
        for (let gx = Math.floor(left / CHUNK); gx * CHUNK < left + W / k; gx++) {
          const [sx, sy] = toScreen(gx * CHUNK, gy * CHUNK);
          ctx.drawImage(terrain.chunk(gx, gy), Math.floor(sx), Math.floor(sy), Math.ceil(CHUNK * k) + 1, Math.ceil(CHUNK * k) + 1);
        }

      ctx.setTransform(k, 0, 0, k, W / 2 - cx * k, H / 2 - cy * k);
      // Camino: una calzada con borde, relieve y juntas de losas. Lo recorrido está iluminado con la luz del mundo; lo
      // pendiente queda apagado, y el tramo hacia el siguiente nivel se marca con una luz que avanza.
      const glowRgb = hexRgb(theme.glow);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      const sk = theme.node;
      for (let d = 0; d < s.layout.length - 1; d++) {
        const a = s.layout[d];
        const b = s.layout[d + 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const bend = (d % 2 ? 1 : -1) * 22;
        const mx = (a.x + b.x) / 2 + ((a.y - b.y) / len) * bend;
        const my = (a.y + b.y) / 2 + ((b.x - a.x) / len) * bend;
        const from = d === FINAL_BOSS ? 0.3 : 0.08;
        const to = d + 1 >= FINAL_BOSS ? 0.7 : 0.92;
        const road = new Path2D();
        for (let u = from, i = 0; u < to + 0.0001; u += 8 / len, i++) {
          const px = (1 - u) * (1 - u) * a.x + 2 * u * (1 - u) * mx + u * u * b.x;
          const py = (1 - u) * (1 - u) * a.y + 2 * u * (1 - u) * my + u * u * b.y;
          if (i) road.lineTo(px, py);
          else road.moveTo(px, py);
        }
        const lit = d < s.here;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const stroke = (w: number, col: string, dy = 0) => {
          ctx.save();
          ctx.translate(0, dy);
          ctx.strokeStyle = col;
          ctx.lineWidth = w;
          ctx.stroke(road);
          ctx.restore();
        };
        if (lit) stroke(34, rgba(glowRgb, 0.14 + 0.06 * pulse));
        stroke(24, 'rgba(0,0,0,0.45)', 4);
        stroke(22, lit ? sk.rim : sk.side);
        stroke(17, lit ? sk.done : sk.top);
        // Relieve: luz en el borde de arriba y juntas de las losas.
        stroke(3, lit ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.1)', -6);
        ctx.lineCap = 'butt';
        ctx.setLineDash([2, 9]);
        stroke(17, lit ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.38)');
        ctx.setLineDash([5, 24]);
        stroke(8, lit ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.07)');
        if (lit) {
          ctx.setLineDash([]);
          ctx.lineCap = 'round';
          stroke(4, rgba(glowRgb, 0.55 + 0.25 * pulse));
        } else if (d === s.here) {
          ctx.setLineDash([4, 14]);
          ctx.lineDashOffset = -t * 24;
          stroke(4, `rgba(255,255,255,${0.45 + 0.4 * pulse})`);
          ctx.lineDashOffset = 0;
        }
        ctx.setLineDash([]);
        ctx.lineCap = 'butt';
      }

      // Niveles: medallones de piedra con relieve y el número bien grande. Los superados, dorados y con su marca verde;
      // el actual, con la luz del mundo; el siguiente, con un anillo que late; los de después, apagados.
      const glowAt = (p: MapNode, r: number, a: number, col = theme.glow) => {
        const g = ctx.createRadialGradient(p.x, p.y, r * 0.3, p.x, p.y, r);
        g.addColorStop(0, rgba(hexRgb(col), a));
        g.addColorStop(1, rgba(hexRgb(col), 0));
        ctx.fillStyle = g;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      };
      const ell = (x: number, y: number, rx: number, ry: number) => {
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      };
      /** Losa del jefe final y del contador: la base de siempre. */
      const slab = (p: MapNode, r: number, top: string, rim: string, width = 3) => {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ell(p.x, p.y + r * 0.55, r * 1.05, r * 0.55);
        ctx.fill();
        ctx.fillStyle = sk.side;
        ell(p.x, p.y + r * 0.3, r, r * 0.55);
        ctx.fill();
        ctx.fillStyle = top;
        ctx.strokeStyle = rim;
        ctx.lineWidth = width;
        ell(p.x, p.y, r, r * 0.55);
        ctx.fill();
        ctx.stroke();
      };
      type NodeState = 'done' | 'current' | 'next' | 'locked';
      const medallion = (p: MapNode, r: number, st: NodeState, label: string | null, special: boolean) => {
        const ry = r * 0.64;
        const gold = st === 'done';
        const depthPx = r * 0.4;
        if (st === 'current') glowAt(p, r * 3, 0.35 + 0.25 * pulse);
        else if (st === 'next') glowAt(p, r * 2.4, 0.15 + 0.3 * pulse, '#ffffff');
        else if (gold) glowAt(p, r * 2, 0.22, '#ffd24a');
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ell(p.x + 2, p.y + depthPx + 4, r * 1.06, ry * 1.06);
        ctx.fill();
        ctx.fillStyle = gold ? '#8a5a12' : st === 'current' ? sk.rim : sk.side;
        ell(p.x, p.y + depthPx, r, ry);
        ctx.fill();
        const top = ctx.createLinearGradient(0, p.y - ry, 0, p.y + ry);
        const stops: [number, string][] = gold
          ? [[0, '#fff0a0'], [0.55, '#f2c13c'], [1, '#c58a1c']]
          : st === 'current'
            ? [[0, sk.rim], [1, sk.done]]
            : [[0, st === 'next' ? '#ffffff' : sk.top], [0.35, sk.top], [1, sk.side]];
        for (const [o, c] of stops) top.addColorStop(o, c);
        ctx.fillStyle = top;
        ctx.strokeStyle = gold ? '#5a3a0c' : st === 'current' ? '#ffffff' : st === 'next' ? `rgba(255,255,255,${0.6 + 0.4 * pulse})` : 'rgba(0,0,0,0.6)';
        ctx.lineWidth = st === 'locked' ? 3 : 4;
        ell(p.x, p.y, r, ry);
        ctx.fill();
        ctx.stroke();
        // Anillo interior de color y brillo del biselado.
        ctx.strokeStyle = gold ? 'rgba(255,248,200,0.9)' : st === 'locked' ? 'rgba(255,255,255,0.1)' : rgba(glowRgb, 0.9);
        ctx.lineWidth = special ? 3 : 2;
        ell(p.x, p.y, r * 0.8, ry * 0.8);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r * 0.93, ry * 0.93, 0, Math.PI * 1.1, Math.PI * 1.7);
        ctx.stroke();
        if (label !== null) {
          ctx.font = `bold ${special ? 30 : 27}px Silkscreen, monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 5;
          ctx.strokeStyle = gold ? '#4a2f08' : 'rgba(8,8,16,0.9)';
          ctx.strokeText(label, p.x, p.y + 2);
          ctx.fillStyle = st === 'locked' ? 'rgba(255,255,255,0.75)' : '#ffffff';
          ctx.fillText(label, p.x, p.y + 2);
          ctx.textBaseline = 'alphabetic';
        }
        if (gold) {
          // Marca de superado: una insignia verde con su visto.
          const bx = p.x + r * 0.82;
          const by = p.y - ry * 0.95;
          ctx.fillStyle = '#2fbf5b';
          ctx.strokeStyle = '#0b3a1b';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(bx, by, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(bx - 4.5, by);
          ctx.lineTo(bx - 1, by + 3.5);
          ctx.lineTo(bx + 5, by - 3.5);
          ctx.stroke();
          ctx.lineCap = 'butt';
        }
      };
      for (let d = 0; d < FINAL_BOSS; d++) {
        const p = s.layout[d];
        const special = isSpecialDepth(d);
        const st: NodeState = d < s.here ? 'done' : d === s.here ? 'current' : d === s.here + 1 ? 'next' : 'locked';
        medallion(p, special ? 36 : 29, st, d > 0 ? String(d) : null, special);
        ctx.imageSmoothingEnabled = false;
        if (special) ctx.drawImage(shrine, p.x - 24, p.y - 68, 48, 48);
      }

      // Jefe final: una arena con pilares, un círculo de runas que gira, una columna de luz y el jefe flotando en
      // medio entre chispas de su elemento. Vencido, la luz se apaga y queda su silueta quieta.
      {
        const p = s.layout[FINAL_BOSS];
        const beaten = s.depth >= FINAL_BOSS;
        const R = 70;
        if (!beaten) {
          glowAt({ x: p.x, y: p.y - 40 }, R * 3.2, 0.35 + 0.15 * pulse);
          const beam = ctx.createLinearGradient(0, p.y - 520, 0, p.y);
          beam.addColorStop(0, rgba(hexRgb(theme.glow), 0));
          beam.addColorStop(1, rgba(hexRgb(theme.glow), 0.35 + 0.15 * Math.sin(t * 2)));
          ctx.fillStyle = beam;
          ctx.fillRect(p.x - 34, p.y - 520, 68, 520);
        }
        slab(p, R, sk.top, beaten ? sk.rim : theme.glow, 4);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(1, 0.55);
        ctx.rotate(t * 0.4);
        ctx.strokeStyle = rgba(hexRgb(theme.glow), beaten ? 0.35 : 0.6 + 0.3 * pulse);
        ctx.lineWidth = 3;
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.78, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 6; i++) {
          ctx.rotate(Math.PI / 3);
          ctx.fillStyle = rgba(hexRgb(theme.glow), beaten ? 0.4 : 0.9);
          ctx.fillRect(R * 0.5 - 4, -4, 8, 8);
        }
        ctx.restore();
        const pillars = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + 0.2);
        const pillar = (a: number) => {
          const [x, y] = [p.x + Math.cos(a) * R * 1.12, p.y + Math.sin(a) * R * 0.62];
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.fillRect(x - 6, y - 2, 14, 6);
          ctx.fillStyle = sk.side;
          ctx.fillRect(x - 6, y - 38, 12, 38);
          ctx.fillStyle = sk.top;
          ctx.fillRect(x - 6, y - 38, 5, 38);
          ctx.fillStyle = sk.rim;
          ctx.fillRect(x - 8, y - 42, 16, 5);
          const f = beaten ? 0.3 : 0.6 + 0.4 * Math.sin(t * 6 + a * 5);
          glowAt({ x, y: y - 48 }, 16, f);
          ctx.fillStyle = rgba(hexRgb(theme.glow), f);
          ctx.fillRect(x - 3, y - 52, 6, 8);
        };
        pillars.filter((a) => Math.sin(a) < 0).forEach(pillar);
        ctx.imageSmoothingEnabled = false;
        const bob = beaten ? 0 : Math.sin(t * 2) * 6;
        const size = 150;
        if (!beaten)
          for (let i = 0; i < 14; i++) {
            const u = (t * 0.4 + i / 14) % 1;
            const a = t * 1.5 + i * 2.1;
            ctx.fillStyle = theme.glow;
            ctx.globalAlpha = 1 - u;
            ctx.fillRect(p.x + Math.cos(a) * R * (0.9 - u * 0.4) - 3, p.y + Math.sin(a) * R * 0.5 - u * 160 - 3, 6, 6);
          }
        ctx.globalAlpha = beaten ? 0.35 : 1;
        ctx.drawImage(boss, p.x - size / 2, p.y - size - 6 + bob, size, size);
        ctx.globalAlpha = 1;
        if (!beaten) {
          // Corona del jefe final.
          const cy0 = p.y - size - 18 + bob;
          ctx.fillStyle = '#ffd86a';
          ctx.fillRect(p.x - 18, cy0, 36, 8);
          ctx.fillRect(p.x - 18, cy0 - 9, 6, 9);
          ctx.fillRect(p.x - 3, cy0 - 13, 6, 13);
          ctx.fillRect(p.x + 12, cy0 - 9, 6, 9);
          ctx.fillStyle = '#ff4a5a';
          ctx.fillRect(p.x - 2, cy0 + 2, 4, 4);
        }
        pillars.filter((a) => Math.sin(a) >= 0).forEach(pillar);
      }

      // Niebla del mundo, anclada al mapa: deja ver lo recorrido y lo que se abre delante, con bordes anchos e
      // irregulares que se funden (sin círculos).
      const holes = s.holes;
      fog.set(holes.map((h) => `${h.x | 0},${h.y | 0},${h.r}`).join(';'), (wx, wy) => {
        let d = Infinity;
        for (const h of holes) {
          const dx = Math.abs(wx - h.x);
          const dy = Math.abs(wy - h.y);
          const reach = h.r * 1.6;
          if (dx < reach && dy < reach) d = Math.min(d, Math.hypot(dx, dy) / reach);
        }
        return smooth(0.45, 1, d + fog.warp(wx, wy) * 0.8);
      });
      fog.draw(ctx, camRef.current, W, H, t);
      // La luz del jefe sin vencer atraviesa la niebla: se ve desde lejos hacia dónde va el camino.
      if (s.depth < FINAL_BOSS) {
        const p = s.layout[FINAL_BOSS];
        ctx.setTransform(k, 0, 0, k, W / 2 - cx * k, H / 2 - cy * k);
        const beam = ctx.createLinearGradient(0, p.y - 600, 0, p.y);
        beam.addColorStop(0, rgba(hexRgb(theme.glow), 0));
        beam.addColorStop(1, rgba(hexRgb(theme.glow), 0.25 + 0.1 * Math.sin(t * 2)));
        ctx.fillStyle = beam;
        ctx.fillRect(p.x - 22, p.y - 600, 44, 560);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }

      drawMotes(ctx, motes, theme.particle, W, H, dt);
      // Tormenta: de vez en cuando cruza un rayo por cualquier parte; nace y muere en la nada (los extremos se
      // desvanecen) y parpadea un instante, con una rama o dos.
      if (theme.particle === 'spark') {
        if (!bolt && Math.random() < 0.006) bolt = { x: W * (0.1 + Math.random() * 0.8), y: H * (0.15 + Math.random() * 0.7), at: t };
        if (bolt) {
          const age = t - bolt.at;
          if (age > 0.45) bolt = null;
          else if (Math.floor(age * 30) % 3 !== 1) {
            const rnd = seededRandom(Math.floor(bolt.at * 1000), 7);
            const fade = 1 - age / 0.45;
            const strike = (x: number, y: number, ang: number, len: number, w: number) => {
              const n = 9;
              const pts: [number, number][] = [[x, y]];
              for (let i = 1; i <= n; i++) {
                const a = ang + (rnd() - 0.5) * 1.1;
                [x, y] = [x + Math.cos(a) * (len / n), y + Math.sin(a) * (len / n)];
                pts.push([x, y]);
              }
              for (let i = 1; i <= n; i++) {
                const k = Math.sin((i / n) * Math.PI) * fade;
                for (const [lw, col] of [[w * 3, `rgba(150,170,255,${0.25 * k})`], [w, `rgba(255,250,215,${k})`]] as const) {
                  ctx.strokeStyle = col;
                  ctx.lineWidth = lw;
                  ctx.beginPath();
                  ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
                  ctx.lineTo(pts[i][0], pts[i][1]);
                  ctx.stroke();
                }
              }
              return pts;
            };
            ctx.lineCap = 'round';
            const ang = rnd() * Math.PI * 2;
            const main = strike(bolt.x, bolt.y, ang, 160 + rnd() * 140, 2.5);
            for (const i of [3, 6]) if (rnd() < 0.7) strike(main[i][0], main[i][1], ang + (rnd() < 0.5 ? -0.8 : 0.8), 50 + rnd() * 50, 1.5);
            ctx.lineCap = 'butt';
          }
        }
      }

      // La bestia, sobre su nivel (caminando si acaba de avanzar).
      const b = beastBox.current;
      if (b) {
        let p = standAt(s.layout, s.here);
        const w = walk.current;
        if (w) {
          if (Math.abs(p.x - w.from.x) > 4) facing.current = p.x > w.from.x ? -1 : 1;
          const u = Math.min(1, (ms - w.at) / 1200);
          const e = u * u * (3 - 2 * u);
          p = { ...p, x: w.from.x + (p.x - w.from.x) * e, y: w.from.y + (p.y - w.from.y) * e - Math.abs(Math.sin(u * Math.PI * 4)) * 8 };
          if (u >= 1) walk.current = null;
        }
        const [bx, by] = toScreen(p.x, p.y);
        b.style.transform = `translate(${bx}px, ${by}px) translate(-50%, -88%) scale(${Math.max(0.6, k) * facing.current}, ${Math.max(0.6, k)})`;
      }
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [index, world.egg, theme, terrain, camRef, beastBox]);

  return <canvas ref={canvas} className={className} {...handlers} />;
}

/** Dónde se planta la bestia en el nivel `d`. */
const standAt = (layout: MapNode[], d: number): MapNode => layout[d];

const hexRgb = (hex: string): [number, number, number] => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
