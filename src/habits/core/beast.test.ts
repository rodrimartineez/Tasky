import { describe, expect, it } from 'vitest';
import { beastChoiceOf, beastOf, setBeast, stageOf } from './beast';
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

  it('la leña salva un día y sin leña se baja un peldaño', () => {
    const { data, ids } = setup(read);
    // 7 días (1 leña), falla 1 día (la gasta), 1 día más, falla otro (sin leña: rompe)
    let d = doDays(data, ids, D0, 7);
    d = doDays(d, ids, addDays(D0, 8), 1);
    let b = beastAt(d, addDays(D0, 9));
    expect(b.streak).toBe(8);
    expect(b.wood).toBe(0);
    expect(b.days.find((x) => x.day === addDays(D0, 7))?.mark).toBe('saved');
    b = beastAt(d, addDays(D0, 10));
    expect(b.streak).toBe(0);
    expect(b.stage).toBe('cria'); // de joven (8) baja a cría (3)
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

});
