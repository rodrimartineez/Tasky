import { describe, expect, it } from 'vitest';
import { beastOf, stageOf } from './beast';
import { emptyHabitsData } from './data';
import { createHabit, ensureProfile, logHabit, type HabitInput } from './habits';
import type { HabitsData } from './model';
import { addDays } from './periods';

const TZ = 'Europe/Madrid';
const D0 = '2026-11-02';
const read: HabitInput = { name: 'Leer', kind: 'build', period: 'daily', unit: 'min', step: 30, target: 30 };
const run: HabitInput = { name: 'Correr', kind: 'build', period: 'daily', unit: 'km', step: 5, target: 5 };
const gym: HabitInput = { name: 'Gimnasio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 3 };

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
    expect(beastOf(data, D0).stage).toBe('egg');
    const after = doDays(data, ids, D0, 7);
    const b = beastOf(after, addDays(D0, 7));
    expect(b.streak).toBe(7);
    expect(b.stage).toBe('joven');
    expect(b.wood).toBe(1);
  });

  it('el reto pide el 60 % de los diarios y no cuenta los semanales', () => {
    const { data, ids } = setup(read, run, gym);
    const one = doDays(data, [ids[0]], D0, 1);
    expect(beastOf(one, D0).today).toMatchObject({ done: 1, needed: 2, mark: 'pending' });
    const two = doDays(one, [ids[1]], D0, 1);
    expect(beastOf(two, D0).today.mark).toBe('met');
  });

  it('hoy sin cumplir no rompe la racha', () => {
    const { data, ids } = setup(read);
    const b = beastOf(doDays(data, ids, D0, 3), addDays(D0, 3));
    expect(b.streak).toBe(3);
    expect(b.today.mark).toBe('pending');
  });

  it('la leña salva un día y sin leña se baja un peldaño', () => {
    const { data, ids } = setup(read);
    // 7 días (1 leña), falla 1 día (la gasta), 1 día más, falla otro (sin leña: rompe)
    let d = doDays(data, ids, D0, 7);
    d = doDays(d, ids, addDays(D0, 8), 1);
    let b = beastOf(d, addDays(D0, 9));
    expect(b.streak).toBe(8);
    expect(b.wood).toBe(0);
    expect(b.days.find((x) => x.day === addDays(D0, 7))?.mark).toBe('saved');
    b = beastOf(d, addDays(D0, 10));
    expect(b.streak).toBe(0);
    expect(b.stage).toBe('cria'); // de joven (8) baja a cría (3)
  });

  it('recuperar lo perdido cuesta la mitad de días', () => {
    const { data, ids } = setup(read);
    // 7 días (crecimiento 7, 1 leña); falla 2 días: el primero lo salva la leña, el segundo baja a cría (3)
    let d = doDays(data, ids, D0, 7);
    expect(beastOf(d, addDays(D0, 9)).growth).toBe(3);
    d = doDays(d, ids, addDays(D0, 9), 2); // cada día recuperando cuenta doble: 3 → 5 → 7
    expect(beastOf(d, addDays(D0, 11))).toMatchObject({ growth: 7, stage: 'joven' });
    d = doDays(d, ids, addDays(D0, 11), 1); // ya recuperado: vuelve a sumar 1
    expect(beastOf(d, addDays(D0, 12)).growth).toBe(8);
    expect(stageOf(30)).toBe('adulto');
  });
});
