import type { FormState } from './forms';
import { ellipse, PixelCanvas, type PartOptions, type Ramp } from './pixel';

/**
 * Motor de movimiento, rigging jerárquico y expresiones para las 6 bestias × 3 etapas.
 * Permite rotar/desplazar/escalar partes completas (cuerpo, cabeza con orejas/cuernos/crestas)
 * manteniendo la iluminación global coherente, con curvas de easing suaves y acciones idle únicas.
 */

export type Pt = readonly [number, number];
export type Path = (c: CanvasRenderingContext2D) => void;
export type BeastMood = 'happy' | 'annoyed' | 'angry';

export interface Pen {
  part(path: Path, ramp: Ramp, o: PartOptions): void;
  line(pts: readonly Pt[], hex: string): void;
  dot(x: number, y: number, hex: string, w?: number, h?: number): void;
}

/** Lápiz que dibuja escalado desde el suelo (las etapas mayores son la misma figura, más grande). */
export const penOf = (pc: PixelCanvas, k: number): Pen => {
  if (k === 1) return pc;
  const X = (x: number) => 48 + (x - 48) * k;
  const Y = (y: number) => 86 - (86 - y) * k;
  return {
    part: (path, ramp, o) =>
      pc.part((c) => (c.translate(48, 86), c.scale(k, k), c.translate(-48, -86), path(c)), ramp, {
        ...o,
        cx: X(o.cx),
        cy: Y(o.cy),
        r: o.r * k,
      }),
    line: (pts, hex) => pc.line(pts.map(([x, y]) => [X(x), Y(y)] as const), hex),
    dot: (x, y, hex, w = 1, h = 1) => pc.dot(X(x), Y(y), hex, w * k, h * k),
  };
};

export interface XformOpts {
  rot?: number;
  dx?: number;
  dy?: number;
  sx?: number;
  sy?: number;
}

/**
 * Envuelve un `Pen` aplicando rotación, traslación y escala alrededor del pivote `(px, py)`.
 * Las coordenadas `cx, cy` de luz se transforman al espacio padre manteniendo `lightX`/`lightY` globales.
 */
export function xformPen(P: Pen, px: number, py: number, o: XformOpts): Pen {
  const rot = o.rot ?? 0;
  const dx = o.dx ?? 0;
  const dy = o.dy ?? 0;
  const sx = o.sx ?? 1;
  const sy = o.sy ?? 1;
  if (
    Math.abs(rot) < 1e-4 &&
    Math.abs(dx) < 1e-4 &&
    Math.abs(dy) < 1e-4 &&
    Math.abs(sx - 1) < 1e-4 &&
    Math.abs(sy - 1) < 1e-4
  ) {
    return P;
  }
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const map = (x: number, y: number): Pt => {
    const tx = (x - px) * sx;
    const ty = (y - py) * sy;
    return [px + dx + tx * cos - ty * sin, py + dy + tx * sin + ty * cos] as const;
  };
  const rScale = Math.max(Math.abs(sx), Math.abs(sy));
  return {
    part: (path, ramp, opts) => {
      const [cx, cy] = map(opts.cx, opts.cy);
      P.part(
        (c) => {
          c.translate(px + dx, py + dy);
          if (rot) c.rotate(rot);
          if (sx !== 1 || sy !== 1) c.scale(sx, sy);
          c.translate(-px, -py);
          path(c);
        },
        ramp,
        { ...opts, cx, cy, r: opts.r * rScale },
      );
    },
    line: (pts, hex) => P.line(pts.map(([x, y]) => map(x, y)), hex),
    dot: (x, y, hex, w = 1, h = 1) => {
      const [nx, ny] = map(x + w * 0.5, y + h * 0.5);
      const nw = w * Math.abs(sx);
      const nh = h * Math.abs(sy);
      P.dot(nx - nw * 0.5, ny - nh * 0.5, hex, nw, nh);
    },
  };
}

// ─── Curvas de easing y director determinista de acciones idle ───

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
export const smoothstep = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOutBack = (x: number) => {
  const t = clamp(x, 0, 1) - 1;
  const c1 = 1.70158;
  return 1 + (c1 + 1) * t * t * t + c1 * t * t;
};

/** Envolvente suave 0 → 1 → 0 en `u ∈ [0, 1]`. */
export const bell = (u: number, attack = 0.22, release = 0.28): number => {
  if (u <= 0 || u >= 1) return 0;
  if (u < attack) return smoothstep(u / attack);
  if (u > 1 - release) return smoothstep((1 - u) / release);
  return 1;
};

/** Respiración orgánica asimétrica: inhalación firme y exhalación relajada. */
export const breathWave = (t: number, rate = 2.0, phase = 0): number => {
  const p = t * rate + phase;
  return (Math.sin(p) + 0.22 * Math.sin(p * 2 - 0.5)) / 1.15;
};

/** Pulso suave de oreja/aleta (sin saltos binarios). */
export const twitchPulse = (t: number, period: number, offset: number, dur = 0.24): number => {
  const m = ((t + offset) % period + period) % period;
  return m < dur ? Math.sin((m / dur) * Math.PI) : 0;
};

const hash01 = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
};

export type IdleKind = 'a1' | 'a2' | 'a3' | 'a4' | 'a5';
const IDLE_KINDS: readonly IdleKind[] = ['a1', 'a2', 'a3', 'a4', 'a5'];

export interface IdleAction {
  kind: 'none' | IdleKind;
  u: number;
  env: number;
  slot: number;
}

export interface IdleOpts {
  dur?: number;
  mainDur?: number;
  subDur?: number;
  minGap?: number;
  maxGap?: number;
  suppress?: number;
  allowAuraAction?: boolean;
}

/**
 * Director determinista de acciones idle: alterna pausas cortas con 4 acciones distintas
 * (`a1`–`a4`, y `a5` cuando `allowAuraAction` está activo) sin repetir dos seguidas.
 * El primer ciclo arranca pronto (~0.75–1.25 s).
 */
export const AURA_ACTION_DURATION = 3.05;
export const AURA_TAP_CHANCE = 0.5;

export function idleActionOf(t: number, seed: number, opts: IdleOpts = {}): IdleAction {
  const suppress = clamp(opts.suppress ?? 0, 0, 1);
  if (suppress >= 0.99 || t < 0) return { kind: 'none', u: 0, env: 0, slot: 0 };

  const durBase = opts.dur ?? opts.mainDur ?? 2.45;
  const minGap = opts.minGap ?? 1.25;
  const maxGap = opts.maxGap ?? 2.55;
  const count = opts.allowAuraAction ? 5 : 4;

  let cursor = 0;
  let prevIdx = 0;
  for (let slot = 0; slot < 10000; slot++) {
    const rGap = hash01(seed * 97 + slot * 31 + 3);
    const rKind = hash01(seed * 53 + slot * 19 + 7);
    const gap = slot === 0 ? 0.75 + rGap * 0.5 : lerp(minGap, maxGap, rGap);
    const idx = slot === 0 ? 0 : (prevIdx + 1 + Math.floor(rKind * (count - 1))) % count;
    prevIdx = idx;
    const kind = IDLE_KINDS[idx];
    const dur = kind === 'a5' ? AURA_ACTION_DURATION : durBase;
    const total = gap + dur;

    if (t < cursor + total) {
      const local = t - cursor;
      if (local < gap) return { kind: 'none', u: 0, env: 0, slot };
      const u = clamp((local - gap) / dur, 0, 1);
      return { kind, u, env: bell(u) * (1 - suppress), slot };
    }
    cursor += total;
  }
  return { kind: 'none', u: 0, env: 0, slot: 0 };
}

// ─── Carrera y postura unificada ───

/**
 * Carrera: rebota dos veces por ciclo, cada pata (`d`: −1 la izquierda, 1 la derecha) se levanta en su mitad y
 * `c` (−1 a 1) marca el vaivén de la cola y el aleteo. null si no corre.
 */
export const runOf = (s: FormState) => {
  if (s.run === undefined) return null;
  const c = Math.sin(s.run * Math.PI * 2);
  return { c, lift: -Math.abs(c) * 3, foot: (d: number) => -Math.max(0, d * c) * 5 };
};

export interface PoseConfig {
  seed: number;
  breathRate?: number;
  dur?: number;
  mainDur?: number;
  subDur?: number;
  minGap?: number;
  maxGap?: number;
  allowAuraAction?: boolean;
}

const LOOK_TARGETS: readonly [number, number][] = [
  [0, 0],
  [-1.2, 0],
  [0, 0],
  [1.2, 0],
  [-0.9, -0.45],
  [0, 0],
  [1.1, 0.35],
  [0, -0.35],
];

const lookAt = (t: number, seed: number): readonly [number, number] => {
  const seg = 2.6;
  const idx = Math.floor(t / seg);
  const f = (t - idx * seg) / seg;
  const pick = (i: number) => {
    const h = Math.floor(hash01(seed * 41 + i * 17) * LOOK_TARGETS.length);
    return LOOK_TARGETS[h];
  };
  const a = pick(idx);
  const b = pick(idx + 1);
  // Transición suave durante el primer 35 % de cada tramo, luego mantiene la mirada con naturalidad.
  const u = smoothstep(f / 0.35);
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)] as const;
};

export const MOOD_DURATIONS: Record<BeastMood, number> = {
  happy: 1.35,
  annoyed: 1.45,
  angry: 2.25,
};

export const moodDuration = (mood: BeastMood, isEgg = false): number =>
  isEgg ? (mood === 'happy' ? 0.7 : 1.3) : MOOD_DURATIONS[mood];

/** Ventana deslizante (s) para contar toques consecutivos sin permitir spam mientras dura una animación. */
export const TAP_WINDOW = 14;

export interface TapState {
  mood: BeastMood;
  kind?: 'mood' | 'aura';
  at: number;
  count: number;
  taps: number[];
}

export const initialTapState = (): TapState => ({
  mood: 'happy',
  kind: 'mood',
  at: -Infinity,
  count: 0,
  taps: [],
});

/**
 * Registra un toque sobre la bestia o el huevo:
 * - Si la animación del toque anterior todavía está en curso, el toque se ignora por completo (sin spam).
 * - Si ya terminó, cuenta los toques dentro de `TAP_WINDOW`: 1–3 feliz (con aura en adulto, 50% de lanzar `a5`), 4 fastidiada, 5+ enfadada.
 */
export function registerBeastTap(
  state: TapState,
  now: number,
  isEgg = false,
  opts?: { hasAura?: boolean; roll?: number },
): { accepted: boolean; state: TapState } {
  const lockDur = state.kind === 'aura' ? AURA_ACTION_DURATION : moodDuration(state.mood, isEgg);
  if (now - state.at < lockDur - 1e-6) {
    return { accepted: false, state };
  }
  const recent = state.taps.filter((ts) => now - ts < TAP_WINDOW);
  recent.push(now);
  if (recent.length >= 5) {
    return {
      accepted: true,
      state: { mood: 'angry', kind: 'mood', at: now, count: recent.length, taps: [] },
    };
  }
  if (recent.length === 4) {
    return {
      accepted: true,
      state: { mood: 'annoyed', kind: 'mood', at: now, count: recent.length, taps: recent },
    };
  }
  if (!isEgg && opts?.hasAura) {
    const r = opts.roll ?? Math.random();
    if (r < AURA_TAP_CHANCE) {
      return {
        accepted: true,
        state: { mood: 'happy', kind: 'aura', at: now, count: recent.length, taps: recent },
      };
    }
  }
  return {
    accepted: true,
    state: { mood: 'happy', kind: 'mood', at: now, count: recent.length, taps: recent },
  };
}

export function beastPose(t: number, s: FormState, cfg: PoseConfig) {
  const pk = s.poke ?? Infinity;
  const mood: BeastMood = s.mood ?? 'happy';
  const pokeCount = s.pokeCount ?? 1;
  const run = runOf(s);

  const happyDur = MOOD_DURATIONS.happy;
  const annoyedDur = MOOD_DURATIONS.annoyed;
  const angryDur = MOOD_DURATIONS.angry;

  const isHappy = !run && mood === 'happy' && pk < happyDur;
  const isAnnoyed = !run && mood === 'annoyed' && pk < annoyedDur;
  const isAngry = !run && mood === 'angry' && pk < angryDur;

  const happyEnv = isHappy ? bell(pk / happyDur, 0.08, 0.32) : 0;
  const annoyedEnv = isAnnoyed ? bell(pk / annoyedDur, 0.1, 0.3) : 0;
  const angryEnv = isAngry ? bell(pk / angryDur, 0.08, 0.25) : 0;
  const moodActive = Math.max(happyEnv, annoyedEnv, angryEnv);

  if (run) {
    return {
      pk,
      mood,
      pokeCount,
      isHappy: false,
      isAnnoyed: false,
      isAngry: false,
      happyEnv: 0,
      annoyedEnv: 0,
      angryEnv: 0,
      moodActive: 0,
      land: 0,
      stomp: 0,
      shake: 0,
      lookX: -1.2,
      lookY: 0,
      breath: 0,
      lift: run.lift,
      blink: false,
      twitchL: 0,
      twitchR: 0,
      sway: run.c * 3,
      headRot: -0.05,
      foot: run.foot,
      wing: run.c,
      act: { kind: 'none', u: 0, env: 0, slot: 0 } as IdleAction,
    };
  }

  // Salto alegre al tocarla feliz; en reposo no hace saltos aleatorios genéricos.
  const hop = isHappy && pk < 0.45 ? Math.sin((pk / 0.45) * Math.PI) : 0;
  const land = isHappy && pk > 0.45 && pk < 0.62 ? 1 - (pk - 0.45) / 0.17 : 0;
  const hopH = isHappy ? (pokeCount >= 2 ? 10 : 8.5) : 0;

  // En enfado: pisotón inicial y vibración contenida.
  const stomp = isAngry && pk < 0.32 ? Math.sin((pk / 0.32) * Math.PI) : 0;
  const shake = isAngry ? Math.sin(pk * 46) * angryEnv : 0;

  const [baseLX, baseLY] = lookAt(t, cfg.seed);
  const lookX = isAngry ? 0 : isAnnoyed ? 1.15 * annoyedEnv + Math.sin(pk * 4) * 0.25 * annoyedEnv : baseLX;
  const lookY = isAngry ? 0.1 : isAnnoyed ? -0.25 * annoyedEnv : baseLY;

  const blinkCycle = ((t + cfg.seed * 0.83) % 4.1 + 4.1) % 4.1;
  const doubleCycle = ((t + cfg.seed * 1.37) % 11.3 + 11.3) % 11.3;
  const blink = !isHappy && !isAngry && (blinkCycle < 0.13 || (doubleCycle > 0.24 && doubleCycle < 0.35));

  const breath = breathWave(t, cfg.breathRate ?? 2.0, cfg.seed * 0.7);
  const twitchL = twitchPulse(t, 5.7 + (cfg.seed % 3) * 0.6, cfg.seed * 1.3);
  const twitchR = twitchPulse(t, 7.3 + (cfg.seed % 4) * 0.5, cfg.seed * 2.1);

  const sway = isHappy
    ? Math.sin(pk * 22) * 1.8 * happyEnv
    : isAngry
      ? Math.sin(pk * 19) * 2.2 * angryEnv
      : Math.sin(t * 1.7 + cfg.seed) * 0.85 + Math.sin(t * 0.75 + cfg.seed * 1.9) * 0.35;

  const headRot =
    Math.sin(t * 0.75 + cfg.seed) * 0.032 +
    lookX * 0.038 +
    (isAnnoyed ? Math.sin(pk * 16) * 0.14 * annoyedEnv : 0) +
    (isAngry ? Math.sin(pk * 24) * 0.05 * angryEnv : 0);

  const baseDur = cfg.dur ?? cfg.mainDur ?? 2.45;
  const forcedAllowed = s.forcedIdle && (s.forcedIdle.kind !== 'a5' || cfg.allowAuraAction);
  const fDur = s.forcedIdle?.kind === 'a5' ? AURA_ACTION_DURATION : baseDur;
  let act: IdleAction;
  if (!s.still && forcedAllowed && s.forcedIdle && s.forcedIdle.age >= 0 && s.forcedIdle.age < fDur) {
    const u = clamp(s.forcedIdle.age / fDur, 0, 1);
    act = { kind: s.forcedIdle.kind, u, env: bell(u) * (1 - moodActive), slot: -1 };
  } else {
    act = idleActionOf(t, cfg.seed, {
      dur: cfg.dur,
      mainDur: cfg.mainDur,
      subDur: cfg.subDur,
      minGap: cfg.minGap,
      maxGap: cfg.maxGap,
      suppress: s.still ? 1 : moodActive,
      allowAuraAction: cfg.allowAuraAction,
    });
  }

  return {
    pk,
    mood,
    pokeCount,
    isHappy,
    isAnnoyed,
    isAngry,
    happyEnv,
    annoyedEnv,
    angryEnv,
    moodActive,
    land: land + stomp * 0.9,
    stomp,
    shake,
    lookX,
    lookY,
    breath,
    lift: -hop * hopH + land * 1.4 + stomp * 1.2,
    blink,
    twitchL,
    twitchR,
    sway,
    headRot,
    foot: () => 0,
    wing: 0,
    act,
  };
}
export type BeastPose = ReturnType<typeof beastPose>;

// ─── Expresión ocular compartida y VFX ligeros ───

const EYE = '#140b10';

export interface EyeOpts {
  k?: number;
  lid?: Ramp;
  fierce?: number;
  brow?: string;
  peaceful?: boolean;
  wide?: number;
}

/**
 * Ojos expresivos unificados: felices (`^ ^`), serenos (`u u`), parpadeo, fastidiados (párpado recto),
 * enfadados (ceja en V + pupila aguda) y reposo con mirada fluida (`lookX`, `lookY`).
 */
export function drawEyes(P: Pen, p: BeastPose, xs: readonly number[], ey: number, iris: Ramp, opts: EyeOpts = {}) {
  const k = opts.k ?? 1;
  const fierce = opts.fierce ?? 0;
  const brow = opts.brow ?? EYE;
  const wide = opts.wide ?? 0;

  xs.forEach((ex, i) => {
    const d = i ? 1 : -1;
    if (p.isHappy) {
      P.line(
        [
          [ex - 3.5 * k, ey + 1.5],
          [ex - 1.5 * k, ey - 1.5],
          [ex, ey - 2],
          [ex + 1.5 * k, ey - 1.5],
          [ex + 3.5 * k, ey + 1.5],
        ],
        EYE,
      );
      return;
    }
    if (opts.peaceful) {
      P.line(
        [
          [ex - 3.4 * k, ey - 0.5],
          [ex - 1.5 * k, ey + 1.6],
          [ex, ey + 2.1],
          [ex + 1.5 * k, ey + 1.6],
          [ex + 3.4 * k, ey - 0.5],
        ],
        EYE,
      );
      return;
    }
    if (p.blink) {
      P.part((c) => c.ellipse(ex, ey + 1.5, 4 * k, 1, 0, 0, Math.PI), [EYE], { cx: ex, cy: ey, r: 4, flat: true });
      return;
    }

    const fEff = p.isAngry ? Math.max(fierce, 0.85) : fierce;
    const ry = 5.2 * k * (1 - 0.28 * fEff) * (1 + wide * 0.14);
    const lidY = ey - ry * 0.12;
    const clipAnnoyed =
      (fn: Path): Path =>
      (c) => {
        if (p.isAnnoyed) {
          c.rect(ex - 6 * k, lidY, 12 * k, ry * 2 + 4);
          c.clip();
          c.beginPath();
        }
        fn(c);
      };

    P.part(clipAnnoyed(ellipse(ex, ey, 4.3 * k, ry, d * 0.25 * fEff)), [EYE], { cx: ex, cy: ey, r: 5, flat: true });

    const lx = ex + p.lookX;
    const ly = ey + 1.2 * k + p.lookY;
    P.part(clipAnnoyed(ellipse(lx, ly, 3.2 * k, ry * 0.7)), iris, {
      cx: lx,
      cy: ly + 1.8,
      r: 4,
      lightX: 0,
      lightY: 0.8,
      noInnerLine: true,
    });
    const pupW = (p.isAngry ? 1.15 : 1.8) * k * (1 - 0.35 * fEff);
    P.part(clipAnnoyed(ellipse(lx, ly - 0.4 * k, pupW, ry * (p.isAngry ? 0.56 : 0.46))), [EYE], {
      cx: lx,
      cy: ly,
      r: 2,
      flat: true,
      noInnerLine: true,
    });

    if (p.isAnnoyed) {
      P.line(
        [
          [ex - 4.2 * k, lidY],
          [ex + 4.2 * k, lidY],
        ],
        EYE,
      );
    } else if (opts.lid) {
      P.part(
        (c) => {
          c.ellipse(ex, ey - 2 * k, 5 * k, 3.4 * k, 0, Math.PI, Math.PI * 2);
          c.closePath();
        },
        opts.lid,
        { cx: ex, cy: ey - 4, r: 5 },
      );
      P.dot(ex - 2.2 * k, ey - 0.6 * k, '#ffffff', 2, 1);
    } else {
      P.dot(ex - 2.4 * k, ey - ry + 2.2, '#ffffff', 2, 2);
    }
    P.dot(ex + 1.5 * k, ey + 2 * k, '#ffffff', 1, 1);

    if (p.isAngry) {
      // Ceja fuerte en V hacia el centro.
      P.line(
        [
          [ex - d * 3.8 * k, ey - ry + 2.4],
          [ex + d * 4.4 * k, ey - ry - 2.4],
        ],
        EYE,
      );
      P.line(
        [
          [ex - d * 3.5 * k, ey - ry + 1.5],
          [ex + d * 4.4 * k, ey - ry - 3.1],
        ],
        brow,
      );
    } else if (fEff > 0) {
      P.line(
        [
          [ex - d * 3.5, ey - ry + fEff * 1.5 - (opts.lid ? 2 : 0)],
          [ex + d * 4.5, ey - ry - 2 - (opts.lid ? 2 : 0)],
        ],
        brow,
      );
    }
  });
}

/** Marca de enfado pixel art (💢) con dos nubecillas de vapor ascendentes. */
export function angerMark(pc: PixelCanvas, x: number, y: number, u: number) {
  const pulse = Math.sin(u * 24) * 0.6;
  const px = x + pulse * 0.5;
  const py = y - pulse * 0.5;
  const col = '#ff3a5c';
  const hi = '#ffd0dc';
  // Cuatro esquinas en cruz curvada estilo cómic.
  for (const [dx, dy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    pc.dot(px + dx * 2, py + dy * 1.2, col, 1.4, 1.4);
    pc.dot(px + dx * 1.2, py + dy * 2, col, 1.4, 1.4);
    pc.dot(px + dx * 1.1, py + dy * 1.1, hi, 0.9, 0.9);
  }
  // Vapor ascendente.
  for (let i = 0; i < 2; i++) {
    const ph = (u * 1.9 + i * 0.48) % 1;
    const vx = x - 3 + i * 5 + Math.sin(ph * 8 + i) * 1.5;
    const vy = y - 5 - ph * 10;
    pc.dot(vx, vy, ph < 0.5 ? '#ffffff' : '#cfd6e6', 1.8 - ph * 0.7, 1.8 - ph * 0.7);
  }
}

/** Nubes de polvo/piedrecitas al golpear el suelo. */
export function dustPuffs(pc: Pick<Pen, 'dot'>, x: number, y: number, u: number, spread = 14) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    const dist = (0.35 + (i % 3) * 0.32) * spread * smoothstep(u);
    const px = x + dir * dist;
    const py = y - Math.sin(u * Math.PI) * (3.5 + (i % 2) * 2.5);
    const r = 2.1 * (1 - u * 0.65);
    pc.dot(px - r * 0.5, py - r * 0.5, i % 3 === 0 ? '#f0e6d8' : '#b8a898', r, r);
  }
}

/** Chispas o gotas que saltan desde `(x, y)` con arco parabólico. */
export function sparkPop(
  pc: Pick<Pen, 'dot'>,
  x: number,
  y: number,
  u: number,
  col1: string,
  col2 = '#ffffff',
  count = 5,
  spread = 15,
) {
  if (u <= 0 || u >= 1) return;
  for (let i = 0; i < count; i++) {
    const ang = -Math.PI * 0.85 + (i / Math.max(1, count - 1)) * Math.PI * 0.7;
    const dist = (0.6 + (i % 2) * 0.35) * spread * u;
    const px = x + Math.cos(ang) * dist;
    const py = y + Math.sin(ang) * dist + u * u * 7;
    const sz = Math.max(0.8, 1.8 * (1 - u * 0.6));
    pc.dot(px, py, i % 2 === 0 ? col1 : col2, sz, sz);
  }
}
