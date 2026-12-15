import type { LocalDate } from '../../core/model';
import { emptyHabitsData } from './data';
import { setBeast } from './beast';
import { createHabit, ensureProfile, evaluateRewards, logHabit, type HabitInput } from './habits';
import type { HabitsData } from './model';
import { addDays, deviceTimeZone } from './periods';

/** Hábitos de ejemplo del modo desarrollador. */
const DEMO: { input: HabitInput }[] = [
  { input: { name: 'Leer', kind: 'build', period: 'daily', unit: 'min', step: 10, target: 20 } },
  { input: { name: 'Caminar', kind: 'build', period: 'daily', unit: 'pasos', step: 2000, target: 8000 } },
  { input: { name: 'Beber agua', kind: 'build', period: 'daily', unit: 'vasos', step: 1, target: 6 } },
  { input: { name: 'Mirar el móvil', kind: 'reduce', period: 'daily', unit: 'h', step: 1, target: 2 } },
  { input: { name: 'Gimnasio', kind: 'build', period: 'weekly', unit: 'veces', step: 1, target: 3 } },
];

/** Generador determinista (mismos datos cada vez). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Datos de demostración: 5 hábitos con `days` días de historial (con alguna racha rota y salvada con leña). Solo se
 * usan en memoria con el modo desarrollador: nunca se guardan ni se sincronizan.
 */
export function demoHabitsData(today: LocalDate, days = 40): HabitsData {
  const timeZone = deviceTimeZone();
  const start = addDays(today, -days);
  let data = ensureProfile(emptyHabitsData(), timeZone, start);
  data = { ...data, profile: data.profile && { ...data.profile, startedOn: start } };
  const rand = seeded(7);
  let n = 0;
  const id = () => `demo-${++n}`;
  const ids = DEMO.map(({ input }) => {
    const habitId = id();
    data = createHabit(data, input, habitId, `${start}T08:00:00.000Z`, start);
    return habitId;
  });
  for (let i = 0; i <= days; i++) {
    const day = addDays(start, i);
    // Dos días flojos: el primero rompe la racha (aún sin leña) y el segundo lo salva la leña. Hoy, a medias.
    const slump = i === 6 || i === 25;
    DEMO.forEach(({ input }, h) => {
      if (input.period === 'weekly' && rand() > 0.45) return;
      const hit = i === days ? h < 2 : !slump;
      const times = input.kind === 'reduce' ? (hit ? 1 : 4) : hit ? Math.ceil(input.target / input.step) : 1;
      for (let k = 0; k < times; k++) data = logHabit(data, ids[h], 1, id(), `${day}T10:00:00.000Z`, day);
    });
  }
  data = setBeast(data, { egg: 'fire' }, `${start}T07:00:00.000Z`);
  // Pasos de cada día (como los del Atajo de iOS): mueven a la bestia por el mapa.
  for (let i = 0; i < days; i++) {
    const day = addDays(start, i);
    const steps = 4_000 + Math.round(rand() * 8_000);
    const at = `${day}T22:00:00.000Z`;
    data = { ...data, ledger: [...data.ledger, { id: `steps:${day}:${steps}`, kind: 'steps', points: steps, gold: 0, habitId: null, period: day, details: null, createdAt: at, updatedAt: at, deletedAt: null }] };
  }
  return evaluateRewards(data, today, `${today}T10:00:00.000Z`);
}
