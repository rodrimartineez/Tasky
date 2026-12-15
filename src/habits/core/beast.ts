import type { LocalDate, Timestamp } from '../../core/model';
import { amountIn, amountsOf, isMet, targetFor, type Amounts } from './habits';
import type { Habit, HabitsData, LedgerEntry } from './model';
import { GAME_RELEASE, type GameRelease } from './release';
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
 * - Todo cuenta desde el día en que se eligió el huevo. El huevo eclosiona a los 3 días seguidos; fallar con el huevo
 *   vuelve a empezar la cuenta, y tras eclosionar nunca se vuelve a él (lo más bajo es la cría).
 */

export const GOAL_SHARE = 0.6;
export const WOOD_EVERY = 7;
export const WOOD_MAX = 2;
/** Peldaños de crecimiento: cría, joven, forma final y los 4 colores de aura. */
export const LADDER: readonly number[] = [0, 3, 7, 30, 45, 100, 200, 365];

export type BeastStage = 'egg' | 'cria' | 'joven' | 'adulto';

/** Las cinco bestias, por el color de su huevo. De momento todas eclosionan en el zorro de fuego. */
export const EGG_KINDS = ['fire', 'water', 'electric', 'light', 'shadow'] as const;
export type EggKind = (typeof EGG_KINDS)[number];
export const EGG_INFO: Record<EggKind, { name: string; label: string }> = {
  fire: { name: 'Foxy', label: 'Huevo de fuego' },
  water: { name: 'Marea', label: 'Huevo de agua' },
  electric: { name: 'Chispa', label: 'Huevo eléctrico' },
  light: { name: 'Nívea', label: 'Huevo blanco' },
  shadow: { name: 'Umbra', label: 'Huevo negro' },
};

/** Bestia elegida: su huevo, su nombre, el reto y el día en que empezó (de ahí en adelante cuenta todo). */
export interface BeastChoice {
  egg: EggKind;
  name: string;
  share: number;
  since: LocalDate;
}

const BEAST_PREFIX = (release: GameRelease) => `unlock:s${release.season}:beast:`;

/**
 * Elección de la bestia, guardada como asientos `unlock:sN:beast:<n>` (gratis) para que se sincronice sin tocar el
 * esquema: el primero fija el huevo y el día de inicio; los siguientes cambian el nombre o el reto.
 */
export function beastChoiceOf(data: HabitsData, release: GameRelease = GAME_RELEASE): BeastChoice | null {
  const prefix = BEAST_PREFIX(release);
  const own = data.ledger.filter((e) => e.kind === 'unlock' && !e.deletedAt && e.id.startsWith(prefix));
  if (own.length === 0) return null;
  own.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const timeZone = data.profile?.timeZone ?? deviceTimeZone();
  const first = own[0].details ?? {};
  const egg = (EGG_KINDS as readonly unknown[]).includes(first.egg) ? (first.egg as EggKind) : 'fire';
  const choice: BeastChoice = { egg, name: EGG_INFO[egg].name, share: GOAL_SHARE, since: dateInZone(new Date(own[0].createdAt), timeZone) };
  for (const e of own) {
    if (typeof e.details?.name === 'string' && e.details.name.trim()) choice.name = e.details.name.trim().slice(0, 24);
    if (typeof e.details?.share === 'number' && e.details.share > 0 && e.details.share <= 1) choice.share = e.details.share;
  }
  return choice;
}

/** Añade un asiento de la bestia: elegir el huevo (el primero) o cambiar su nombre o su reto. */
export function setBeast(
  data: HabitsData,
  patch: { egg?: EggKind; name?: string; share?: number },
  now: Timestamp,
  release: GameRelease = GAME_RELEASE,
): HabitsData {
  const prefix = BEAST_PREFIX(release);
  const n = data.ledger.filter((e) => e.id.startsWith(prefix)).length;
  const details: Record<string, string | number> = {};
  if (patch.egg) details.egg = patch.egg;
  if (patch.name !== undefined) details.name = patch.name.trim().slice(0, 24);
  if (patch.share !== undefined) details.share = patch.share;
  const e: LedgerEntry = {
    id: `${prefix}${n + 1}`,
    kind: 'unlock',
    points: 0,
    gold: 0,
    habitId: null,
    period: null,
    details,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  return { ...data, ledger: [...data.ledger, e] };
}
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

/**
 * `share`: parte de los hábitos diarios que pide el reto (0–1). `since`: día en que se eligió el huevo (antes no
 * cuenta nada; null = aún sin elegir, solo cuenta hoy).
 */
export function beastOf(data: HabitsData, today: LocalDate, share = GOAL_SHARE, since: LocalDate | null = null): BeastState {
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
  const from = since === null ? today : start !== null && start > since ? start : since;
  for (let day = from; day < today; day = addDays(day, 1)) {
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
        // Con el huevo vuelve a empezar; tras eclosionar, lo más bajo es la cría.
        growth = Math.max(peak >= LADDER[1] ? LADDER[1] : 0, LADDER[Math.max(0, rungOf(growth) - 1)]);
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
