import type { GroundStyle } from './atlas';

/**
 * Suelos de los seis mundos de elemento (escenarios de exploración libre, content/worlds.ts). Cada uno tiene un dibujo
 * propio, no un cambio de color de otro: basalto con grietas de lava, arena con charcas, pizarra con circuitos, roca
 * con cristales, prado con raíces y borde de nube.
 */
export type WorldPattern = 'lava' | 'shallows' | 'circuit' | 'quartz' | 'meadow' | 'cloud';

export const WORLD_PATTERNS: WorldPattern[] = ['lava', 'shallows', 'circuit', 'quartz', 'meadow', 'cloud'];

/** Utilidades de dibujo de `buildGroundTile` (la baldosa es toroidal: todo se pinta con módulo). */
export interface GroundTools {
  size: number;
  /** Factor de densidad respecto a la baldosa original de 96 px. */
  A: number;
  rnd: () => number;
  int: (n: number) => number;
  px: (x: number, y: number, c: string) => void;
  patch: (cx: number, cy: number, r: number, c: string) => void;
  wander: (x: number, y: number, len: number, dx: number, dy: number, put: (x: number, y: number, k: number) => void) => void;
  motes: (n: number) => void;
}

/**
 * Celdas de Voronoi sobre la baldosa toroidal: para cada píxel, la celda a la que pertenece y la diferencia entre la
 * distancia a la celda más cercana y a la segunda (pequeña junto a las grietas). `manhattan` da celdas angulares.
 */
function voronoi(t: GroundTools, n: number, manhattan: boolean) {
  const { size, int } = t;
  const sx: number[] = [];
  const sy: number[] = [];
  for (let i = 0; i < n; i++) {
    sx.push(int(size));
    sy.push(int(size));
  }
  const cell = new Uint8Array(size * size);
  const gap = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let d1 = Infinity;
      let d2 = Infinity;
      let id = 0;
      for (let i = 0; i < n; i++) {
        let dx = Math.abs(x - sx[i]);
        let dy = Math.abs(y - sy[i]);
        dx = Math.min(dx, size - dx);
        dy = Math.min(dy, size - dy);
        const d = manhattan ? dx + dy : Math.hypot(dx, dy);
        if (d < d1) {
          d2 = d1;
          d1 = d;
          id = i;
        } else if (d < d2) d2 = d;
      }
      cell[y * size + x] = id;
      gap[y * size + x] = d2 - d1;
    }
  }
  return { cell, gap };
}

/** Rellena la baldosa con el dibujo del mundo `pattern`. */
export function paintWorldGround(g: GroundStyle, pattern: WorldPattern, t: GroundTools) {
  const { size, A, rnd, int, px, patch, wander, motes } = t;
  const hot = g.extra ?? g.accent;
  const third = g.tertiary ?? g.accent;

  if (pattern === 'lava') {
    // Basalto en columnas: celdas oscuras separadas por grietas de lava (núcleo blanco-amarillo, borde naranja).
    const { cell, gap } = voronoi(t, 22, false);
    const shades = [g.base, g.light, g.dark, g.base];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const d = gap[i];
        const glowing = cell[i] % 3 !== 0;
        let c = shades[cell[i] % 4];
        if (d < 0.9) c = glowing ? hot : g.dark;
        else if (d < 1.8) c = glowing ? g.accent : g.dark;
        else if (d < 2.8) c = g.dark;
        px(x, y, c);
      }
    }
    // Charcos de lava abiertos, brasas y ceniza.
    for (let i = 0; i < 3 * A; i++) {
      const x = int(size);
      const y = int(size);
      patch(x, y, 6, g.dark);
      patch(x, y, 4, g.accent);
      patch(x, y, 2, hot);
    }
    for (let i = 0; i < 60 * A; i++) px(int(size), int(size), rnd() < 0.7 ? g.light : g.dark);
    for (let i = 0; i < 14 * A; i++) px(int(size), int(size), rnd() < 0.5 ? g.accent : hot);
  } else if (pattern === 'shallows') {
    // Arena mojada con rizos, charcas de agua somera con ondas y juncos.
    for (let i = 0; i < 10 * A; i++) patch(int(size), int(size), 6 + int(9), rnd() < 0.5 ? g.light : g.dark);
    for (let i = 0; i < 22 * A; i++) {
      const x0 = int(size);
      const y0 = int(size);
      const phase = rnd() * 6;
      for (let k = 0; k < 14 + int(14); k++) {
        const yy = Math.round(Math.sin(k * 0.35 + phase) * 1.4);
        px(x0 + k, y0 + yy, g.dark);
        px(x0 + k, y0 + yy + 1, g.light);
      }
    }
    for (let i = 0; i < 6 * A; i++) {
      const cx = int(size);
      const cy = int(size);
      const rx = 11 + int(10);
      const ry = 6 + int(5);
      const phase = rnd() * 6;
      for (let y = -ry - 3; y <= ry + 3; y++) {
        for (let x = -rx - 3; x <= rx + 3; x++) {
          const wob = 1 + 0.16 * Math.sin(Math.atan2(y / ry, x / rx) * 3 + phase);
          const d = ((x * x) / (rx * rx) + (y * y) / (ry * ry)) / (wob * wob);
          if (d > 1.25) continue;
          if (d > 1) px(cx + x, cy + y, g.dark);
          else if (d > 0.86) px(cx + x, cy + y, g.light);
          else if (d > 0.62) px(cx + x, cy + y, g.accent);
          else px(cx + x, cy + y, hot);
        }
      }
      // Ondas concéntricas con huecos y un reflejo.
      for (let a = 0; a < 40; a++) {
        const ang = (a / 40) * Math.PI * 2;
        if (a % 5 === 0) continue;
        px(Math.round(cx + Math.cos(ang) * rx * 0.42), Math.round(cy + Math.sin(ang) * ry * 0.42), g.accent);
      }
      px(cx - 3, cy - 1, '#ffffff');
      px(cx - 2, cy - 1, '#ffffff');
    }
    for (let i = 0; i < 26 * A; i++) {
      const x = int(size);
      const y = int(size);
      px(x, y, third);
      px(x, y - 1, third);
      px(x + 1, y - 2, g.light);
      px(x - 1, y - 1, third);
    }
    motes(26 * A);
  } else if (pattern === 'circuit') {
    // Pizarra en placas angulares con trazas de luz que giran en ángulo recto y acaban en nodos.
    const { cell, gap } = voronoi(t, 13, true);
    const shades = [g.base, g.light, g.base, g.dark];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        px(x, y, gap[i] < 1.6 ? g.dark : gap[i] < 3 && (x + y) % 2 === 0 ? g.light : shades[cell[i] % 4]);
      }
    }
    const dirs = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    for (let i = 0; i < 11 * A; i++) {
      let x = int(size);
      let y = int(size);
      let d = int(4);
      const path: [number, number][] = [];
      for (let seg = 0; seg < 3 + int(3); seg++) {
        for (let k = 0; k < 5 + int(11); k++) {
          path.push([x, y]);
          x += dirs[d][0];
          y += dirs[d][1];
        }
        d = (d + (rnd() < 0.5 ? 1 : 3)) % 4;
      }
      for (const [x1, y1] of path) {
        px(x1 + 1, y1, g.dark);
        px(x1 - 1, y1, g.dark);
        px(x1, y1 + 1, g.dark);
        px(x1, y1 - 1, g.dark);
      }
      path.forEach(([x1, y1], k) => px(x1, y1, k % 7 === 0 ? hot : g.accent));
      const [ex, ey] = path[path.length - 1];
      for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) px(ex + xx, ey + yy, xx === 0 && yy === 0 ? hot : g.accent);
    }
    // Chispas sueltas en el metal.
    for (let i = 0; i < 12 * A; i++) {
      const x = int(size);
      const y = int(size);
      px(x, y, third);
      px(x + 1, y, g.accent);
    }
    motes(20 * A);
  } else if (pattern === 'quartz') {
    // Roca partida en lajas grandes con grietas, guijarros y destellos de cuarzo y amatista.
    const { cell, gap } = voronoi(t, 15, false);
    const shades = [g.base, g.light, g.base, g.dark, g.light];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const d = gap[i];
        px(x, y, d < 1.5 ? g.dark : d < 2.6 && (x + y) % 3 !== 0 ? g.light : shades[cell[i] % 5]);
      }
    }
    for (let i = 0; i < 4 * A; i++) {
      wander(int(size), int(size), 14 + int(10), rnd() < 0.5 ? 1 : -1, rnd() < 0.5 ? 1 : 0, (x, y) => px(x, y, g.dark));
    }
    // Guijarros: dos tonos y sombra por debajo.
    for (let i = 0; i < 30 * A; i++) {
      const x = int(size);
      const y = int(size);
      const w = 3 + int(3);
      for (let xx = 0; xx < w; xx++) {
        px(x + xx, y, g.light);
        px(x + xx, y + 1, g.base);
        if (xx > 0 && xx < w - 1) px(x + xx, y + 2, g.dark);
      }
    }
    for (let i = 0; i < 9 * A; i++) {
      const x = int(size);
      const y = int(size);
      const c = rnd() < 0.5 ? g.accent : hot;
      px(x, y, c);
      px(x - 1, y, g.light);
      px(x + 1, y, g.light);
      px(x, y - 1, g.light);
      px(x, y + 1, c);
    }
    motes(30 * A);
  } else if (pattern === 'meadow') {
    // Prado frondoso: manchas de sombra, tréboles, flores de dos colores y raíces que asoman.
    for (let i = 0; i < 9 * A; i++) patch(int(size), int(size), 7 + int(9), rnd() < 0.55 ? g.light : g.dark);
    for (let i = 0; i < 40 * A; i++) {
      const x = int(size);
      const y = int(size);
      px(x, y + 1, g.dark);
      px(x - 1, y, g.light);
      px(x, y, g.light);
      px(x + 1, y - 1, g.light);
      px(x - 2, y - 1, g.dark);
    }
    for (let i = 0; i < 14 * A; i++) {
      const x = int(size);
      const y = int(size);
      const c = g.light;
      for (const [dx, dy] of [
        [0, 0],
        [-2, 1],
        [2, 1],
        [0, -2],
      ]) {
        px(x + dx, y + dy, c);
        px(x + dx + 1, y + dy, g.dark);
      }
    }
    for (let i = 0; i < 4 * A; i++) {
      const root = g.extra ?? g.dark;
      wander(int(size), int(size), 20 + int(14), rnd() < 0.5 ? 1 : -1, rnd() < 0.5 ? 1 : 0, (x, y, k) => {
        px(x, y + 1, g.dark);
        px(x, y, k % 6 < 3 ? root : g.dark);
        px(x, y - 1, root);
      });
    }
    for (let i = 0; i < 10 * A; i++) {
      const x = int(size);
      const y = int(size);
      const petal = rnd() < 0.5 ? g.accent : '#ffffff';
      px(x - 1, y, petal);
      px(x + 1, y, petal);
      px(x, y - 1, petal);
      px(x, y + 1, petal);
      px(x, y, third);
    }
    motes(30 * A);
  } else {
    // Borde de nube: césped pálido con bancos de nube blanda, estelas de viento y briznas ladeadas.
    for (let i = 0; i < 6 * A; i++) patch(int(size), int(size), 7 + int(8), g.dark);
    for (let i = 0; i < 10 * A; i++) {
      const cx = int(size);
      const cy = int(size);
      for (let b = 0; b < 3 + int(2); b++) {
        const bx = cx + b * 6 - 8 + int(3);
        const by = cy + int(3) - 1;
        patch(bx, by + 2, 5 + int(3), g.light);
        patch(bx, by, 4 + int(3), hot);
      }
    }
    for (let i = 0; i < 18 * A; i++) {
      const x0 = int(size);
      const y0 = int(size);
      const len = 14 + int(22);
      for (let k = 0; k < len; k++) {
        const yy = Math.round(k / 9);
        px(x0 + k, y0 + yy, g.accent);
        px(x0 + k, y0 + yy + 1, g.dark);
      }
    }
    for (let i = 0; i < 34 * A; i++) {
      const x = int(size);
      const y = int(size);
      px(x, y, g.dark);
      px(x + 1, y - 1, third);
      px(x + 2, y - 2, third);
      px(x, y - 1, g.light);
    }
    motes(40 * A);
  }
}
