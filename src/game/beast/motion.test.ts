import { describe, expect, it } from 'vitest';
import { EGG_COLORS, FORMS, type EggColor, type FormId, type FormState } from './forms';
import {
  AURA_ACTION_DURATION,
  beastPose,
  bell,
  breathWave,
  idleActionOf,
  initialTapState,
  MOOD_DURATIONS,
  moodDuration,
  registerBeastTap,
  smoothstep,
  TAP_WINDOW,
  xformPen,
  type Pen,
} from './motion';
import type { PixelCanvas } from './pixel';

function makeMockCtx(coords: number[]) {
  const push = (...nums: number[]) => {
    for (const n of nums) coords.push(n);
  };
  return {
    translate: (x: number, y: number) => push(x, y),
    rotate: (a: number) => push(a),
    scale: (x: number, y: number) => push(x, y),
    moveTo: (x: number, y: number) => push(x, y),
    lineTo: (x: number, y: number) => push(x, y),
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => push(cx, cy, x, y),
    bezierCurveTo: (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) =>
      push(c1x, c1y, c2x, c2y, x, y),
    ellipse: (x: number, y: number, rx: number, ry: number, rot: number, s: number, e: number) => {
      expect(rx).toBeGreaterThanOrEqual(0);
      expect(ry).toBeGreaterThanOrEqual(0);
      push(x, y, rx, ry, rot, s, e);
    },
    arc: (x: number, y: number, r: number, s: number, e: number) => {
      expect(r).toBeGreaterThanOrEqual(0);
      push(x, y, r, s, e);
    },
    rect: (x: number, y: number, w: number, h: number) => push(x, y, w, h),
    clip: () => {},
    beginPath: () => {},
    closePath: () => {},
  } as unknown as CanvasRenderingContext2D;
}

function makeStubCanvas() {
  const coords: number[] = [];
  let parts = 0;
  const ctx = makeMockCtx(coords);
  const pc = {
    size: 144,
    clear: () => {},
    part: (path: (c: CanvasRenderingContext2D) => void, _ramp: readonly string[], o: { cx: number; cy: number; r: number }) => {
      parts++;
      coords.push(o.cx, o.cy, o.r);
      path(ctx);
    },
    line: (pts: readonly (readonly [number, number])[]) => {
      for (const [x, y] of pts) coords.push(x, y);
    },
    dot: (x: number, y: number, _hex: string, w = 1, h = 1) => {
      coords.push(x, y, w, h);
    },
  };
  return { pc: pc as unknown as PixelCanvas, coords, getParts: () => parts };
}

describe('motor de movimiento de las bestias', () => {
  it('smoothstep, bell y breathWave son continuos y acotados', () => {
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(2)).toBe(1);

    expect(bell(0)).toBe(0);
    expect(bell(1)).toBe(0);
    expect(bell(0.5)).toBe(1);
    for (let u = 0; u <= 1; u += 0.05) {
      const v = bell(u);
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }

    for (let t = 0; t < 10; t += 0.1) {
      const b = breathWave(t);
      expect(Number.isFinite(b)).toBe(true);
      expect(Math.abs(b)).toBeLessThanOrEqual(1.2);
    }
  });

  it('xformPen devuelve el mismo Pen en identidad y transforma puntos alrededor del pivote', () => {
    const calls: unknown[] = [];
    const base: Pen = {
      part: (_path, _ramp, o) => calls.push(['part', o.cx, o.cy, o.r]),
      line: (pts) => calls.push(['line', pts]),
      dot: (x, y, _hex, w, h) => calls.push(['dot', x, y, w, h]),
    };

    expect(xformPen(base, 48, 50, {})).toBe(base);

    const rotated = xformPen(base, 10, 20, { rot: Math.PI / 2, dx: 5, dy: -3 });
    rotated.line([[14, 20]], '#ffffff');
    // (14, 20) alrededor de (10, 20) rotado 90° -> (10, 24) + (5, -3) = (15, 21)
    const [, pts] = calls[0] as [string, [number, number][]];
    expect(pts[0][0]).toBeCloseTo(15, 5);
    expect(pts[0][1]).toBeCloseTo(21, 5);

    rotated.part(() => {}, ['#000000'], { cx: 10, cy: 10, r: 4 });
    const [, cx, cy, r] = calls[1] as [string, number, number, number];
    // (10, 10) alrededor de (10, 20) rotado 90° -> (20, 20) + (5, -3) = (25, 17)
    expect(cx).toBeCloseTo(25, 5);
    expect(cy).toBeCloseTo(17, 5);
    expect(r).toBeCloseTo(4, 5);
  });

  it('idleActionOf es determinista, arranca pronto, rota las 4 acciones sin repetir seguidas y se suprime', () => {
    const a1 = idleActionOf(2.4, 5);
    const a2 = idleActionOf(2.4, 5);
    expect(a1).toEqual(a2);
    expect(idleActionOf(2.4, 5, { suppress: 1 }).env).toBe(0);

    // En los primeros 3 s debe activar alguna acción idle y a lo largo de 60 s recorrer las 4 variantes sin repetir seguidas.
    let peak = 0;
    const sequence: string[] = [];
    let inEpisode = false;
    for (let t = 0; t < 60; t += 0.1) {
      const act = idleActionOf(t, 1);
      if (t < 3) peak = Math.max(peak, act.env);
      if (act.kind === 'none') {
        inEpisode = false;
      } else if (!inEpisode) {
        inEpisode = true;
        if (sequence.length > 0) expect(act.kind).not.toBe(sequence[sequence.length - 1]);
        sequence.push(act.kind);
      }
    }
    expect(peak).toBeGreaterThan(0.5);
    expect(new Set(sequence)).toEqual(new Set(['a1', 'a2', 'a3', 'a4']));

    const auraSeq: string[] = [];
    let inAuraEp = false;
    for (let t = 0; t < 80; t += 0.1) {
      const act = idleActionOf(t, 1, { allowAuraAction: true });
      if (act.kind === 'none') {
        inAuraEp = false;
      } else if (!inAuraEp) {
        inAuraEp = true;
        if (auraSeq.length > 0) expect(act.kind).not.toBe(auraSeq[auraSeq.length - 1]);
        auraSeq.push(act.kind);
      }
    }
    expect(new Set(auraSeq)).toEqual(new Set(['a1', 'a2', 'a3', 'a4', 'a5']));
  });

  it('beastPose interpola la mirada suavemente y distingue happy, annoyed y angry', () => {
    let maxJump = 0;
    let prev = beastPose(0, {}, { seed: 3 });
    for (let t = 0.016; t < 12; t += 0.016) {
      const cur = beastPose(t, {}, { seed: 3 });
      maxJump = Math.max(maxJump, Math.abs(cur.lookX - prev.lookX));
      prev = cur;
    }
    expect(maxJump).toBeLessThan(0.15);

    const happy = beastPose(1, { poke: 0.25, mood: 'happy' }, { seed: 1 });
    const annoyed = beastPose(1, { poke: 0.25, mood: 'annoyed', pokeCount: 4 }, { seed: 1 });
    const angry = beastPose(1, { poke: 0.25, mood: 'angry', pokeCount: 6 }, { seed: 1 });

    expect(happy.isHappy).toBe(true);
    expect(annoyed.isAnnoyed).toBe(true);
    expect(angry.isAngry).toBe(true);
    expect(angry.act.env).toBe(0);

    const forced = beastPose(0, { forcedIdle: { kind: 'a3', age: 1.0 } }, { seed: 1, dur: 2.5 });
    expect(forced.act.kind).toBe('a3');
    expect(forced.act.env).toBeGreaterThan(0.5);

    const suppressedForced = beastPose(0, { still: true, forcedIdle: { kind: 'a3', age: 1.0 } }, { seed: 1, dur: 2.5 });
    expect(suppressedForced.act.env).toBe(0);

    const expiredForced = beastPose(0, { forcedIdle: { kind: 'a3', age: 2.6 } }, { seed: 1, dur: 2.5 });
    expect(expiredForced.act.slot).not.toBe(-1);

    const rejectedAura = beastPose(0, { forcedIdle: { kind: 'a5', age: 1.0 } }, { seed: 1, dur: 2.5 });
    expect(rejectedAura.act.slot).not.toBe(-1);

    const allowedAura = beastPose(0, { forcedIdle: { kind: 'a5', age: 1.0 } }, { seed: 1, dur: 2.5, allowAuraAction: true });
    expect(allowedAura.act.kind).toBe('a5');
    expect(allowedAura.act.env).toBeGreaterThan(0.5);
  });

  it('registerBeastTap bloquea spam hasta terminar la animación y activa fastidio/enfado por toques en ventana', () => {
    let st = initialTapState();

    // Primer toque en t = 10 -> feliz
    let r = registerBeastTap(st, 10);
    expect(r.accepted).toBe(true);
    st = r.state;
    expect(st.mood).toBe('happy');
    expect(st.count).toBe(1);

    // Spam mientras dura happy (1.35 s): ignorado completamente
    const spam = registerBeastTap(st, 10.4);
    expect(spam.accepted).toBe(false);
    expect(spam.state).toBe(st);

    // Justo tras terminar happy: toques 2 y 3 siguen en feliz
    r = registerBeastTap(st, 10 + MOOD_DURATIONS.happy);
    expect(r.accepted).toBe(true);
    st = r.state;
    expect(st.mood).toBe('happy');
    expect(st.count).toBe(2);

    r = registerBeastTap(st, 13.0);
    expect(r.accepted).toBe(true);
    st = r.state;
    expect(st.mood).toBe('happy');
    expect(st.count).toBe(3);

    // Toque 4 dentro de TAP_WINDOW -> fastidiada
    r = registerBeastTap(st, 14.6);
    expect(r.accepted).toBe(true);
    st = r.state;
    expect(st.mood).toBe('annoyed');
    expect(st.count).toBe(4);

    // Spam durante annoyed (1.45 s): bloqueado
    expect(registerBeastTap(st, 15.2).accepted).toBe(false);

    // Toque 5 tras terminar annoyed y dentro de TAP_WINDOW -> enfadada
    r = registerBeastTap(st, 16.2);
    expect(r.accepted).toBe(true);
    st = r.state;
    expect(st.mood).toBe('angry');
    expect(st.count).toBe(5);

    // Spam durante angry (2.25 s): bloqueado
    expect(registerBeastTap(st, 17.5).accepted).toBe(false);

    // Tras calmarse (angry terminado), el siguiente toque vuelve a empezar feliz
    r = registerBeastTap(st, 16.2 + MOOD_DURATIONS.angry);
    expect(r.accepted).toBe(true);
    expect(r.state.mood).toBe('happy');
    expect(r.state.count).toBe(1);

    // Si los toques están separados por más de TAP_WINDOW, los antiguos caducan y no se enfada
    let slow = registerBeastTap(initialTapState(), 0).state;
    slow = registerBeastTap(slow, 5).state;
    slow = registerBeastTap(slow, 10).state;
    slow = registerBeastTap(slow, 10 + TAP_WINDOW + 0.5).state;
    expect(slow.mood).toBe('happy');

    // En huevo también respeta moodDuration(mood, true)
    const eggTap = registerBeastTap(initialTapState(), 2, true);
    expect(registerBeastTap(eggTap.state, 2 + moodDuration('happy', true) - 0.1, true).accepted).toBe(false);
    expect(registerBeastTap(eggTap.state, 2 + moodDuration('happy', true), true).accepted).toBe(true);

    // Con aura en adulto: probabilidad de lanzar animación especial de aura (bloquea AURA_ACTION_DURATION) o feliz normal, y 4-5 siguen escalando
    let at = registerBeastTap(initialTapState(), 0, false, { hasAura: true, roll: 0.1 });
    expect(at.accepted).toBe(true);
    expect(at.state.kind).toBe('aura');
    expect(registerBeastTap(at.state, AURA_ACTION_DURATION - 0.1, false, { hasAura: true, roll: 0.1 }).accepted).toBe(false);

    at = registerBeastTap(at.state, AURA_ACTION_DURATION, false, { hasAura: true, roll: 0.9 });
    expect(at.accepted).toBe(true);
    expect(at.state.kind).toBe('mood');
    expect(at.state.mood).toBe('happy');
    expect(at.state.count).toBe(2);

    at = registerBeastTap(at.state, 5.0, false, { hasAura: true, roll: 0.1 });
    expect(at.state.count).toBe(3);
    at = registerBeastTap(at.state, 8.5, false, { hasAura: true, roll: 0.1 });
    expect(at.state.mood).toBe('annoyed');
    expect(at.state.kind).toBe('mood');
    at = registerBeastTap(at.state, 10.2, false, { hasAura: true, roll: 0.1 });
    expect(at.state.mood).toBe('angry');
    expect(at.state.kind).toBe('mood');
  });

  it('dibuja las 6 bestias × 3 formas + huevo sin errores ni NaN en todos los estados', { timeout: 20000 }, () => {
    const eggs = Object.keys(EGG_COLORS) as EggColor[];
    const forms: FormId[] = ['egg', 'cria', 'joven', 'adulto'];
    const times = [0.2, 1.5, 4.5, 8.2, 12.0, 16.0];
    const states: Omit<FormState, 'egg'>[] = [
      {},
      { poke: 0.35, mood: 'happy', pokeCount: 1 },
      { poke: 0.35, mood: 'annoyed', pokeCount: 4 },
      { poke: 0.35, mood: 'angry', pokeCount: 6 },
      { still: true },
      { still: true, run: 0.25 },
      { aura: 2 },
      { progress: 0.9 },
    ];

    for (const egg of eggs) {
      for (const form of forms) {
        const { pc, coords, getParts } = makeStubCanvas();
        for (const t of times) {
          for (const st of states) {
            coords.length = 0;
            FORMS[form](pc, t, { ...st, egg });
            for (const v of coords) {
              if (!Number.isFinite(v)) throw new Error(`Non-finite coord for egg=${egg} form=${form} t=${t} state=${JSON.stringify(st)}: ${v}`);
            }
          }
        }
        expect(getParts()).toBeGreaterThan(0);
      }
    }
  });

  it('bostezo y patita (a2) de cría de fuego anima con forcedIdle en ambas fases', () => {
    const drawCoords = (st: Omit<FormState, 'egg'>) => {
      const { pc, coords } = makeStubCanvas();
      FORMS.cria(pc, 0, { ...st, egg: 'fire' });
      return [...coords];
    };
    const rest = drawCoords({});
    const yawn = drawCoords({ forcedIdle: { kind: 'a2', age: 0.7 } });
    const paw = drawCoords({ forcedIdle: { kind: 'a2', age: 1.8 } });
    expect(yawn).not.toEqual(rest);
    expect(paw).not.toEqual(rest);
  });

  it('las 6 bestias adultas con aura reaccionan juntas (bestia y aura) en la 5ª animación a5 sin saltos en t alto', () => {
    const eggs = Object.keys(EGG_COLORS) as EggColor[];
    for (const egg of eggs) {
      const drawAt = (t: number, st: Omit<FormState, 'egg'>) => {
        const { pc, coords } = makeStubCanvas();
        FORMS.adulto(pc, t, { ...st, egg, aura: 2 });
        for (const v of coords) expect(Number.isFinite(v)).toBe(true);
        return [...coords];
      };
      const rest = drawAt(0, {});
      const auraAct = drawAt(0, { forcedIdle: { kind: 'a5', age: 1.5 } });
      expect(auraAct).not.toEqual(rest);
      for (const age of [0, 0.5, 1.5, 2.5]) {
        expect(drawAt(120 + age, { forcedIdle: { kind: 'a5', age } }).length).toBeGreaterThan(0);
      }
    }
  });
});
