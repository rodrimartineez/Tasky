import { describe, expect, it } from 'vitest';
import { beastChoiceOf, beastOf, extraDnaFor, setBeast, setBusyDay, stageOf } from './beast';
import { emptyHabitsData } from './data';
import { createHabit, ensureProfile, logHabit, type HabitInput } from './habits';
import type { HabitsData } from './model';
import { addDays } from './periods';

const TZ = 'Europe/Madrid';
const D0 = '2026-11-02';
const read: HabitInput = { name: 'Leer', kind: 'build', period: 'daily', unit: 'min', step: 30, target: 30 };
const run: HabitInput = { name: 'Correr', kind: 'build', period: 'daily', unit: 'km', step: 5, target: 5 };
const gym: HabitInput = { name: 'Gimnasio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 3 };

/** Estado de la bestia con el huevo elegido el primer día. */
const beastAt = (data: HabitsData, today: string) => beastOf(data, today, undefined, D0);

let seq = 0;
const id = () => `id-${++seq}`;

function setup(...inputs: HabitInput[]): { data: HabitsData; ids: string[] } {
  let data = ensureProfile(emptyHabitsData(), TZ, D0);
  const ids = inputs.map(() => id());
  inputs.forEach((input, i) => (data = createHabit(data, input, ids[i], `${D0}T08:00:00.000Z`, D0)));
  return { data, ids };
}

/** Cumple los hábitos dados en `n` días seguidos desde `from`. */
function doDays(data: HabitsData, habitIds: string[], from: string, n: number) {
  for (let i = 0; i < n; i++) {
    const day = addDays(from, i);
    for (const h of habitIds) data = logHabit(data, h, 1, id(), `${day}T10:00:00.000Z`, day);
  }
  return data;
}

describe('la mascota', () => {
  it('nace como huevo y crece con los días cumplidos', () => {
    const { data, ids } = setup(read);
    expect(beastAt(data, D0).stage).toBe('egg');
    const after = doDays(data, ids, D0, 7);
    const b = beastAt(after, addDays(D0, 7));
    expect(b.streak).toBe(7);
    expect(b.stage).toBe('joven');
    expect(b.wood).toBe(1);
  });

  it('el reto pide el 60 % de los diarios y no cuenta los semanales', () => {
    const { data, ids } = setup(read, run, gym);
    const one = doDays(data, [ids[0]], D0, 1);
    expect(beastAt(one, D0).today).toMatchObject({ done: 1, needed: 2, mark: 'pending' });
    const two = doDays(one, [ids[1]], D0, 1);
    expect(beastAt(two, D0).today.mark).toBe('met');
    // Hoy cumplido aún no suma racha: eso llega al cerrarse el día.
    expect(beastAt(two, D0).streak).toBe(0);
  });

  it('hoy sin cumplir no rompe la racha', () => {
    const { data, ids } = setup(read);
    const b = beastAt(doDays(data, ids, D0, 3), addDays(D0, 3));
    expect(b.streak).toBe(3);
    expect(b.today.mark).toBe('pending');
  });

  it('la leña salva un día; sin leña primero vuelve al suelo del peldaño y si ya estaba en el suelo baja un peldaño', () => {
    const { data, ids } = setup(read);
    // 7 días (1 leña), falla 1 día (la gasta), 1 día más (crecimiento 8, joven), falla otro (baja al suelo 7, sigue joven), falla otro (baja a cría 3)
    let d = doDays(data, ids, D0, 7);
    d = doDays(d, ids, addDays(D0, 8), 1);
    let b = beastAt(d, addDays(D0, 9));
    expect(b.streak).toBe(8);
    expect(b.wood).toBe(0);
    expect(b.days.find((x) => x.day === addDays(D0, 7))?.mark).toBe('saved');
    b = beastAt(d, addDays(D0, 10));
    expect(b.streak).toBe(0);
    expect(b.growth).toBe(7);
    expect(b.stage).toBe('joven');
    b = beastAt(d, addDays(D0, 11));
    expect(b.growth).toBe(3);
    expect(b.stage).toBe('cria');
  });

  it('en peldaños altos, el primer fallo sin leña baja al suelo (35 → 30) sin involucionar y el segundo sí baja (30 → 7)', () => {
    const { data, ids } = setup(read);
    // 35 días cumplidos → crecimiento 35 (adulto) y 2 leñas (máximo)
    const d = doDays(data, ids, D0, 35);
    expect(beastAt(d, addDays(D0, 35))).toMatchObject({ growth: 35, stage: 'adulto', wood: 2 });
    // Falla 2 días (gasta las 2 leñas): sigue en 35
    expect(beastAt(d, addDays(D0, 37))).toMatchObject({ growth: 35, stage: 'adulto', wood: 0 });
    // Falla un 3.er día (sin leña): baja a 30 (suelo de adulto), no involuciona todavía
    expect(beastAt(d, addDays(D0, 38))).toMatchObject({ growth: 30, stage: 'adulto', streak: 0 });
    // Falla un 4.º día (ya en el suelo 30): ahora sí baja a 7 (joven)
    expect(beastAt(d, addDays(D0, 39))).toMatchObject({ growth: 7, stage: 'joven', streak: 0 });
  });

  it('recuperar lo perdido cuesta la mitad de días', () => {
    const { data, ids } = setup(read);
    // 7 días (crecimiento 7, 1 leña); falla 2 días: el primero lo salva la leña, el segundo baja a cría (3)
    let d = doDays(data, ids, D0, 7);
    expect(beastAt(d, addDays(D0, 9)).growth).toBe(3);
    d = doDays(d, ids, addDays(D0, 9), 2); // cada día recuperando cuenta doble: 3 → 5 → 7
    expect(beastAt(d, addDays(D0, 11))).toMatchObject({ growth: 7, stage: 'joven' });
    d = doDays(d, ids, addDays(D0, 11), 1); // ya recuperado: vuelve a sumar 1
    expect(beastAt(d, addDays(D0, 12)).growth).toBe(8);
    expect(stageOf(30)).toBe('adulto');
  });

  it('con el huevo, fallar vuelve a empezar; tras eclosionar lo más bajo es la cría', () => {
    const { data, ids } = setup(read);
    let d = doDays(data, ids, D0, 2);
    expect(beastAt(d, addDays(D0, 3))).toMatchObject({ growth: 0, stage: 'egg' }); // falló el día 2
    d = doDays(d, ids, addDays(D0, 3), 3);
    expect(beastAt(d, addDays(D0, 6)).stage).toBe('cria');
    expect(beastAt(d, addDays(D0, 8))).toMatchObject({ growth: 3, stage: 'cria' }); // falla 2 días sin leña
  });

  it('no cuenta nada antes de elegir el huevo', () => {
    const { data, ids } = setup(read);
    const d = doDays(data, ids, D0, 5);
    expect(beastOf(d, addDays(D0, 5), undefined, addDays(D0, 3)).streak).toBe(2);
    expect(beastOf(d, addDays(D0, 5)).streak).toBe(0);
  });

  it('el huevo, el nombre y el reto se guardan en el historial', () => {
    const { data } = setup(read);
    expect(beastChoiceOf(data)).toBeNull();
    let d = setBeast(data, { egg: 'water' }, `${D0}T09:00:00.000Z`);
    expect(beastChoiceOf(d)).toMatchObject({ egg: 'water', name: 'Marea', since: D0, share: 0.6 });
    d = setBeast(d, { name: '  Nube ' }, `${addDays(D0, 2)}T09:00:00.000Z`);
    d = setBeast(d, { share: 1 }, `${addDays(D0, 3)}T09:00:00.000Z`);
    expect(beastChoiceOf(d)).toMatchObject({ egg: 'water', name: 'Nube', since: D0, share: 1 });
  });

  it('cada bestia tiene su racha y su crecimiento, y solo avanza mientras está activa', () => {
    const { data, ids } = setup(read);
    const d = doDays(data, ids, D0, 10);
    // Fuego activa los días 0–5 (6 días); agua desde el día 6 (días 6–8: hoy, el 9, aún no cuenta). Fuego descansa sin perder nada.
    const switches = [{ day: addDays(D0, 6), egg: 'water' as const }];
    const water = beastOf(d, addDays(D0, 9), undefined, D0, { egg: 'fire', shown: 'water', switches });
    expect([water.streak, water.growth]).toEqual([3, 3]);
    expect(water.growths).toEqual({ fire: 6, water: 3 });
    const fire = beastOf(d, addDays(D0, 9), undefined, D0, { egg: 'fire', shown: 'fire', switches });
    expect([fire.streak, fire.best, fire.growth]).toEqual([6, 6, 6]);
  });

  it('extraDnaFor sigue la progresión triangular (0, 1, 3, 6)', () => {
    expect(extraDnaFor(5, 5)).toBe(0);
    expect(extraDnaFor(4, 5)).toBe(0);
    expect(extraDnaFor(6, 5)).toBe(1);
    expect(extraDnaFor(7, 5)).toBe(3);
    expect(extraDnaFor(8, 5)).toBe(6);
    expect(extraDnaFor(0, 0)).toBe(0);
  });

  it('el pleno (todos los hábitos cuando hay más que el reto) da +1 día extra de evolución sin duplicar la racha', () => {
    const { data, ids } = setup(read, run); // total = 2, reto 60 % = 2 → no hay extras
    const singleTier = doDays(data, ids, D0, 1);
    expect(beastAt(singleTier, addDays(D0, 1))).toMatchObject({ streak: 1, growth: 1 });

    // 3 hábitos: reto = 2, pleno = 3
    const h3 = setup(read, run, { ...read, name: 'Meditar' });
    const dPartial = doDays(h3.data, [h3.ids[0], h3.ids[1]], D0, 1);
    expect(beastAt(dPartial, addDays(D0, 1))).toMatchObject({ streak: 1, growth: 1 });
    expect(beastAt(dPartial, addDays(D0, 1)).days.find((x) => x.day === D0)?.full).toBe(false);

    const dFull = doDays(h3.data, h3.ids, D0, 1);
    expect(beastAt(dFull, addDays(D0, 1))).toMatchObject({ streak: 1, growth: 2 });
    expect(beastAt(dFull, addDays(D0, 1)).days.find((x) => x.day === D0)?.full).toBe(true);
  });

  it('el día ocupado resta 1 a racha y crecimiento en vivo, y desactivarlo lo restaura', () => {
    const { data, ids } = setup(read);
    const d = doDays(data, ids, D0, 5); // racha 5, crecimiento 5 (cría)
    const today = addDays(D0, 5);
    const on = setBusyDay(d, today, true, `${today}T12:00:00.000Z`);
    expect(beastAt(on, today)).toMatchObject({ streak: 4, growth: 4, busyToday: true });
    expect(beastAt(on, today).today).toMatchObject({ mark: 'busy', extraDna: 0, full: false });

    const off = setBusyDay(on, today, false, `${today}T15:00:00.000Z`);
    expect(beastAt(off, today)).toMatchObject({ streak: 5, growth: 5, busyToday: false });
  });

  it('tras medianoche el día ocupado mantiene la penalización, no gasta leña ni rompe la racha', () => {
    const { data, ids } = setup(read);
    let d = doDays(data, ids, D0, 7); // 7 días: racha 7, crecimiento 7 (joven), 1 leña
    const busy = addDays(D0, 7);
    d = setBusyDay(d, busy, true, `${busy}T12:00:00.000Z`);
    const nextDay = addDays(D0, 8);
    const b = beastAt(d, nextDay);
    expect(b).toMatchObject({ streak: 6, growth: 6, stage: 'cria', wood: 1 });
    expect(b.days.find((x) => x.day === busy)?.mark).toBe('busy');
  });

  it('el día ocupado respeta el suelo de la cría (no vuelve a huevo), baja de joven a cría y permite bajar huevo', () => {
    const { data, ids } = setup(read);
    // Huevo con crecimiento 2 → baja a 1
    let egg = doDays(data, ids, D0, 2);
    egg = setBusyDay(egg, addDays(D0, 2), true, `${addDays(D0, 2)}T12:00:00.000Z`);
    expect(beastAt(egg, addDays(D0, 3))).toMatchObject({ streak: 1, growth: 1, stage: 'egg' });

    // Cría recién eclosionada (crecimiento 3) → racha baja a 2, crecimiento se queda en 3 (nunca vuelve a huevo)
    let cria = doDays(data, ids, D0, 3);
    cria = setBusyDay(cria, addDays(D0, 3), true, `${addDays(D0, 3)}T12:00:00.000Z`);
    expect(beastAt(cria, addDays(D0, 4))).toMatchObject({ streak: 2, growth: 3, stage: 'cria' });

    // Dos días ocupados seguidos desde 10 → 9 → 8 (no activa recuperación doble gratuita)
    let ten = doDays(data, ids, D0, 10);
    ten = setBusyDay(ten, addDays(D0, 10), true, `${addDays(D0, 10)}T12:00:00.000Z`);
    ten = setBusyDay(ten, addDays(D0, 11), true, `${addDays(D0, 11)}T12:00:00.000Z`);
    expect(beastAt(ten, addDays(D0, 12))).toMatchObject({ streak: 8, growth: 8 });
    ten = doDays(ten, ids, addDays(D0, 12), 1);
    expect(beastAt(ten, addDays(D0, 13))).toMatchObject({ streak: 9, growth: 9 });
  });

});
