import type { LocalDate } from '../../core/model';
import { amountIn, amountsOf, isMet, targetFor, type Amounts } from './habits';
import type { Habit, HabitsData } from './model';
import { addDays, dateInZone, deviceTimeZone } from './periods';

/**
 * La mascota (docs/ROADMAP_JUEGO.md, fase 2). Todo se deduce del historial de hábitos, sin datos propios:
 * - Un día cuenta si se cumple el reto: al menos una parte (60 % por defecto, elegible) de los hábitos diarios que
 *   existían ese día.
 *   Los semanales no cuentan. Un día sin hábitos diarios es neutro (ni suma ni rompe).
 * - Racha: días seguidos cumpliendo el reto. Cada 7 días cumplidos se gana 1 leña (máx. 2); un día fallado con leña
 *   la gasta y la racha sigue.
 * - Crecimiento: sube 1 por día cumplido y marca la etapa (huevo → cría → joven → forma final → niveles de aura).
 *   Fallar sin leña rompe la racha y baja un peldaño; mientras recupera lo perdido, cada día cuenta doble.
 */

export const GOAL_SHARE = 0.6;
export const WOOD_EVERY = 7;
export const WOOD_MAX = 2;
/** Peldaños de crecimiento: cría, joven, forma final y los 4 colores de aura. */
export const LADDER: readonly number[] = [0, 3, 7, 30, 45, 100, 200, 365];

export type BeastStage = 'egg' | 'cria' | 'joven' | 'adulto';
export type DayMark = 'met' | 'saved' | 'missed' | 'none' | 'pending';

export interface BeastDay {
  day: LocalDate;
  /** Hábitos diarios cumplidos y los que hacen falta para el reto (0 = día sin hábitos diarios). */
  done: number;
  needed: number;
  mark: DayMark;
}

export interface BeastState {
  streak: number;
  best: number;
  wood: number;
  /** Días cumplidos desde la última leña (0–6). */
  woodCharge: number;
  growth: number;
  stage: BeastStage;
  /** 0 = sin aura; 1–4 = rojo, azul, morado, blanco. */
  aura: number;
  /** Crecimiento del siguiente peldaño (null = ya está en lo más alto) y avance hacia él (0–1). */
  nextAt: number | null;
  progress: number;
  today: BeastDay;
  /** Últimos 14 días, hoy incluido (el último). */
  days: BeastDay[];
}

/** Peldaño (índice de LADDER) en el que está un crecimiento. */
export const rungOf = (growth: number) => LADDER.reduce((r, v, i) => (growth >= v ? i : r), 0);

export function stageOf(growth: number): BeastStage {
  if (growth >= LADDER[3]) return 'adulto';
  if (growth >= LADDER[2]) return 'joven';
  if (growth >= LADDER[1]) return 'cria';
  return 'egg';
}

export const auraOf = (growth: number) => Math.max(0, rungOf(growth) - 3);

/** Etapa, aura y avance hacia el siguiente peldaño para un crecimiento dado. */
export function ladderOf(growth: number): Pick<BeastState, 'growth' | 'stage' | 'aura' | 'nextAt' | 'progress'> {
  const r = rungOf(growth);
  const nextAt = r < LADDER.length - 1 ? LADDER[r + 1] : null;
  return {
    growth,
    stage: stageOf(growth),
    aura: auraOf(growth),
    nextAt,
    progress: nextAt === null ? 1 : (growth - LADDER[r]) / (nextAt - LADDER[r]),
  };
}

function dayOf(habits: Habit[], amounts: Amounts, timeZone: string, day: LocalDate, share: number): Omit<BeastDay, 'mark'> {
  let active = 0;
  let done = 0;
  for (const h of habits) {
    if (dateInZone(new Date(h.createdAt), timeZone) > day) continue;
    if (h.archivedAt && dateInZone(new Date(h.archivedAt), timeZone) <= day) continue;
    active++;
    if (isMet(h.kind, amountIn(amounts, h.id, day), targetFor(h, day))) done++;
  }
  return { day, done, needed: active ? Math.max(1, Math.ceil(active * share)) : 0 };
}

/** `share`: parte de los hábitos diarios que pide el reto (0–1). */
export function beastOf(data: HabitsData, today: LocalDate, share = GOAL_SHARE): BeastState {
  const timeZone = data.profile?.timeZone ?? deviceTimeZone();
  const habits = data.habits.filter((h) => h.period === 'daily' && h.deletedAt === null);
  const amounts = amountsOf(data);
  let streak = 0;
  let best = 0;
  let wood = 0;
  let woodCharge = 0;
  let growth = 0;
  let peak = 0;
  const marks = new Map<LocalDate, BeastDay>();

  const meet = () => {
    streak++;
    best = Math.max(best, streak);
    growth = growth < peak ? Math.min(peak, growth + 2) : growth + 1;
    peak = Math.max(peak, growth);
    if (++woodCharge >= WOOD_EVERY) {
      woodCharge = 0;
      wood = Math.min(WOOD_MAX, wood + 1);
    }
  };

  const start = habits.reduce<LocalDate | null>((min, h) => {
    const d = dateInZone(new Date(h.createdAt), timeZone);
    return min === null || d < min ? d : min;
  }, null);
  for (let day = start ?? today; day < today; day = addDays(day, 1)) {
    const r = dayOf(habits, amounts, timeZone, day, share);
    let mark: DayMark = 'none';
    if (r.needed > 0) {
      if (r.done >= r.needed) {
        meet();
        mark = 'met';
      } else if (wood > 0) {
        wood--;
        mark = 'saved';
      } else {
        streak = 0;
        woodCharge = 0;
        growth = LADDER[Math.max(0, rungOf(growth) - 1)];
        mark = 'missed';
      }
    }
    marks.set(day, { ...r, mark });
  }

  // Hoy aún no ha terminado: si ya se cumple el reto cuenta; si no, queda pendiente (no rompe nada).
  const t = dayOf(habits, amounts, timeZone, today, share);
  const todayMet = t.needed > 0 && t.done >= t.needed;
  if (todayMet) meet();
  const todayDay: BeastDay = { ...t, mark: todayMet ? 'met' : t.needed > 0 ? 'pending' : 'none' };

  return {
    streak,
    best,
    wood,
    woodCharge,
    ...ladderOf(growth),
    today: todayDay,
    days: Array.from({ length: 14 }, (_, i) => {
      const day = addDays(today, i - 13);
      return i === 13 ? todayDay : (marks.get(day) ?? { day, done: 0, needed: 0, mark: 'none' as const });
    }),
  };
}
