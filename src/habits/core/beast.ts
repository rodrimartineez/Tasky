import type { LocalDate, Timestamp } from '../../core/model';
import { amountIn, amountsOf, isMet, targetFor, type Amounts } from './habits';
import type { Habit, HabitsData, LedgerEntry } from './model';
import { GAME_RELEASE, type GameRelease } from './release';
import { addDays, dateInZone, deviceTimeZone, periodKey } from './periods';

/**
 * La mascota (docs/ROADMAP_JUEGO.md, fase 2). Todo se deduce del historial de hábitos, sin datos propios:
 * - Un día cuenta si se cumple el reto: al menos una parte (60 % por defecto, elegible) de los hábitos que existían
 *   ese día. Cada hábito es una unidad: un diario, si se cumple ese día; un semanal, como mucho una al día (si se
 *   registra alguna porción ese día, o si su semana ya estaba cumplida). Un día sin hábitos es neutro.
 * - El día se procesa al cerrarse (a las 00:00, o al abrir la app después): hasta entonces no suma racha ni crecimiento.
 *   Como todo se recalcula desde el historial, un día nunca se procesa dos veces.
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
export const LADDER: readonly number[] = [0, 3, 7, 30, 50, 100, 200, 400];

export type BeastStage = 'egg' | 'cria' | 'joven' | 'adulto';

/** Las seis bestias, por el elemento de su huevo. */
export const EGG_KINDS = ['fire', 'water', 'electric', 'stone', 'plant', 'wind'] as const;
export type EggKind = (typeof EGG_KINDS)[number];
export const EGG_INFO: Record<EggKind, { name: string; label: string }> = {
  fire: { name: 'Foxy', label: 'Huevo de fuego' },
  water: { name: 'Marea', label: 'Huevo de agua' },
  electric: { name: 'Chispa', label: 'Huevo eléctrico' },
  stone: { name: 'Roca', label: 'Huevo de piedra' },
  plant: { name: 'Brote', label: 'Huevo de planta' },
  wind: { name: 'Céfiro', label: 'Huevo de viento' },
};

/** Bestia elegida: su huevo, su nombre, el reto y el día en que empezó (de ahí en adelante cuenta todo). */
export interface BeastChoice {
  egg: EggKind;
  name: string;
  share: number;
  since: LocalDate;
  /** Bestia que se muestra (la elegida u otra de los huevos encontrados) y los nombres puestos a las demás. */
  shown: EggKind;
  names: Partial<Record<EggKind, string>>;
  /** Desde qué día está activa cada bestia (en orden): la activa es la que crece con los días cumplidos. */
  switches: { day: LocalDate; egg: EggKind }[];
}

const asEgg = (v: unknown): EggKind | null => ((EGG_KINDS as readonly unknown[]).includes(v) ? (v as EggKind) : null);

const BEAST_PREFIX = (release: GameRelease) => `unlock:s${release.season}:beast:`;
const BUSY_PREFIX = 'unlock:busy:';

/** Días marcados como «Día ocupado» (se guarda el último estado `active` de cada día, sincronizado vía ledger). */
export function busyDaysOf(data: HabitsData): Set<LocalDate> {
  const byDay = new Map<LocalDate, LedgerEntry[]>();
  for (const e of data.ledger) {
    if (e.kind !== 'unlock' || e.deletedAt || !e.id.startsWith(BUSY_PREFIX)) continue;
    const day = e.period;
    if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
    const list = byDay.get(day);
    if (list) list.push(e);
    else byDay.set(day, [e]);
  }
  const active = new Set<LocalDate>();
  for (const [day, entries] of byDay) {
    entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    if (entries[entries.length - 1].details?.active === true) active.add(day);
  }
  return active;
}

/** Añade un asiento inmutable que activa o desactiva el modo «Día ocupado» para `day`. */
export function setBusyDay(data: HabitsData, day: LocalDate, active: boolean, now: Timestamp): HabitsData {
  const prefix = `${BUSY_PREFIX}${day}:`;
  const n = data.ledger.filter((e) => e.id.startsWith(prefix)).length;
  const e: LedgerEntry = {
    id: `${prefix}${n + 1}`,
    kind: 'unlock',
    points: 0,
    gold: 0,
    habitId: null,
    period: day,
    details: { active },
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  return { ...data, ledger: [...data.ledger, e] };
}

/** ADN extra triangular por hábitos cumplidos por encima del reto diario: +1, +2, +3… (0, 1, 3, 6…). */
export function extraDnaFor(done: number, needed: number): number {
  if (needed <= 0 || done <= needed) return 0;
  const extra = done - needed;
  return (extra * (extra + 1)) / 2;
}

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
  // Huevos de versiones anteriores: el blanco pasó a ser el de viento; el negro ya no existe (fuego).
  const raw = first.egg === 'light' ? 'wind' : first.egg;
  const egg = asEgg(raw) ?? 'fire';
  const choice: BeastChoice = { egg, name: EGG_INFO[egg].name, share: GOAL_SHARE, since: dateInZone(new Date(own[0].createdAt), timeZone), shown: egg, names: {}, switches: [] };
  for (const e of own) {
    if (typeof e.details?.name === 'string' && e.details.name.trim()) {
      const of = asEgg(e.details.of);
      if (of && of !== egg) choice.names[of] = e.details.name.trim().slice(0, 24);
      else choice.name = e.details.name.trim().slice(0, 24);
    }
    const shown = asEgg(e.details?.shown);
    if (shown) {
      choice.shown = shown;
      const day = dateInZone(new Date(e.createdAt), timeZone);
      if (choice.switches.at(-1)?.day === day) choice.switches.pop();
      choice.switches.push({ day, egg: shown });
    }
    if (typeof e.details?.share === 'number' && e.details.share > 0 && e.details.share <= 1) choice.share = e.details.share;
  }
  return choice;
}

/** Cambios de la bestia: el huevo (solo el primero cuenta), el nombre (de la bestia `of`, o de la elegida), el reto o la bestia que se muestra. */
export interface BeastPatch {
  egg?: EggKind;
  name?: string;
  of?: EggKind;
  share?: number;
  shown?: EggKind;
}

/** Añade un asiento de la bestia: elegir el huevo (el primero) o cambiar su nombre, su reto o la bestia que se muestra. */
export function setBeast(
  data: HabitsData,
  patch: BeastPatch,
  now: Timestamp,
  release: GameRelease = GAME_RELEASE,
): HabitsData {
  const prefix = BEAST_PREFIX(release);
  const n = data.ledger.filter((e) => e.id.startsWith(prefix)).length;
  const details: Record<string, string | number> = {};
  if (patch.egg) details.egg = patch.egg;
  if (patch.name !== undefined) details.name = patch.name.trim().slice(0, 24);
  if (patch.share !== undefined) details.share = patch.share;
  if (patch.of) details.of = patch.of;
  if (patch.shown) details.shown = patch.shown;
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
export type DayMark = 'met' | 'saved' | 'busy' | 'missed' | 'none' | 'pending';

export interface BeastDay {
  day: LocalDate;
  /** Hábitos diarios cumplidos, los que hacen falta para el reto (0 = día sin hábitos) y los activos totales. */
  done: number;
  needed: number;
  total: number;
  /** ADN extra acumulado por encima del reto (triangular). */
  extraDna: number;
  /** true si había hábitos por encima del reto y se cumplieron todos (pleno: +1 día extra de evolución). */
  full: boolean;
  mark: DayMark;
}

export interface BeastState {
  streak: number;
  best: number;
  wood: number;
  /** Días cumplidos desde la última leña (0–6). */
  woodCharge: number;
  growth: number;
  /** Crecimiento de cada bestia (la que no aparece aún no ha crecido). `growth` es el de la que se muestra. */
  growths: Partial<Record<EggKind, number>>;
  stage: BeastStage;
  /** 0 = sin aura; 1–4 = rojo, azul, morado, blanco. */
  aura: number;
  /** Crecimiento del siguiente peldaño (null = ya está en lo más alto) y avance hacia él (0–1). */
  nextAt: number | null;
  progress: number;
  /** true si hoy está activado el modo «Día ocupado». */
  busyToday: boolean;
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

/** Cantidad neta registrada por hábito semanal y día local: `${habitId}|${día}` → cantidad. */
function weeklyByDay(data: HabitsData, timeZone: string): Map<string, number> {
  const weekly = new Set(data.habits.filter((h) => h.period === 'weekly').map((h) => h.id));
  const out = new Map<string, number>();
  for (const log of data.logs) {
    if (log.deletedAt || !weekly.has(log.habitId)) continue;
    const key = `${log.habitId}|${dateInZone(new Date(log.createdAt), timeZone)}`;
    out.set(key, (out.get(key) ?? 0) + log.delta);
  }
  return out;
}

/** Un hábito semanal cumple su unidad del día: porción registrada ese día o semana ya cumplida (reducir: sin pasarse). */
function weeklyUnitMet(h: Habit, byDay: Map<string, number>, day: LocalDate): boolean {
  const week = periodKey('weekly', day);
  const monday = week.slice(1) as LocalDate;
  let before = 0;
  for (let d = monday; d < day; d = addDays(d, 1)) before += byDay.get(`${h.id}|${d}`) ?? 0;
  const todayAmount = byDay.get(`${h.id}|${day}`) ?? 0;
  const target = targetFor(h, week);
  if (h.kind === 'reduce') return isMet('reduce', before + todayAmount, target);
  return todayAmount > 0 || isMet('build', before, target);
}

function dayOf(
  habits: Habit[],
  amounts: Amounts,
  byDay: Map<string, number>,
  timeZone: string,
  day: LocalDate,
  share: number,
): Omit<BeastDay, 'mark' | 'extraDna' | 'full'> {
  let active = 0;
  let done = 0;
  for (const h of habits) {
    if (dateInZone(new Date(h.createdAt), timeZone) > day) continue;
    if (h.archivedAt && dateInZone(new Date(h.archivedAt), timeZone) <= day) continue;
    active++;
    const met = h.period === 'daily' ? isMet(h.kind, amountIn(amounts, h.id, day), targetFor(h, day)) : weeklyUnitMet(h, byDay, day);
    if (met) done++;
  }
  return { day, done, needed: active ? Math.max(1, Math.ceil(active * share)) : 0, total: active };
}

/** ADN extra por día (por hábitos cumplidos por encima del reto 60 %) desde `since` hasta `today` (excluye días ocupados). */
export function extraDnaByDay(data: HabitsData, today: LocalDate, since: LocalDate | null): Map<LocalDate, number> {
  const out = new Map<LocalDate, number>();
  if (!since) return out;
  const timeZone = data.profile?.timeZone ?? deviceTimeZone();
  const habits = data.habits.filter((h) => h.deletedAt === null);
  const amounts = amountsOf(data);
  const byDay = weeklyByDay(data, timeZone);
  const busyDays = busyDaysOf(data);
  const start = habits.reduce<LocalDate | null>((min, h) => {
    const d = dateInZone(new Date(h.createdAt), timeZone);
    return min === null || d < min ? d : min;
  }, null);
  const from = start !== null && start > since ? start : since;
  for (let day = from; day <= today; day = addDays(day, 1)) {
    if (busyDays.has(day)) continue;
    const r = dayOf(habits, amounts, byDay, timeZone, day, GOAL_SHARE);
    const extra = extraDnaFor(r.done, r.needed);
    if (extra > 0) out.set(day, extra);
  }
  return out;
}

/**
 * `share`: parte de los hábitos diarios que pide el reto (0–1). `since`: día en que se eligió el huevo (antes no
 * cuenta nada; null = aún sin elegir, solo cuenta hoy). `beasts`: qué bestia está activa cada día (sin él, una sola).
 *
 * Cada bestia tiene su propia racha y su propio crecimiento: un día cumplido solo cuenta para la activa, y un día
 * perdido solo le rompe la racha y la hace retroceder a ella; las demás descansan sin ganar ni perder. La leña es del
 * jugador (protege a la que esté activa ese día).
 */
export function beastOf(
  data: HabitsData,
  today: LocalDate,
  share = GOAL_SHARE,
  since: LocalDate | null = null,
  beasts?: Pick<BeastChoice, 'egg' | 'shown' | 'switches'>,
): BeastState {
  const timeZone = data.profile?.timeZone ?? deviceTimeZone();
  const habits = data.habits.filter((h) => h.deletedAt === null);
  const amounts = amountsOf(data);
  const byDay = weeklyByDay(data, timeZone);
  const busyDays = busyDaysOf(data);
  const streaks: Partial<Record<EggKind, number>> = {};
  const bests: Partial<Record<EggKind, number>> = {};
  let wood = 0;
  let woodCharge = 0;
  const growths: Partial<Record<EggKind, number>> = {};
  const peaks: Partial<Record<EggKind, number>> = {};
  const marks = new Map<LocalDate, BeastDay>();
  const first: EggKind = beasts?.egg ?? 'fire';
  let active = first;
  let next = 0;
  const activate = (day: LocalDate) => {
    while (beasts && next < beasts.switches.length && beasts.switches[next].day <= day) active = beasts.switches[next++].egg;
  };

  const applyBusy = () => {
    streaks[active] = Math.max(0, (streaks[active] ?? 0) - 1);
    const growth = growths[active] ?? 0;
    const peak = peaks[active] ?? 0;
    const minGrowth = peak >= LADDER[1] ? LADDER[1] : 0;
    growths[active] = Math.max(minGrowth, growth - 1);
    if (growth >= peak) peaks[active] = growths[active]!;
  };

  const meet = (fullDay: boolean) => {
    streaks[active] = (streaks[active] ?? 0) + 1;
    bests[active] = Math.max(bests[active] ?? 0, streaks[active]!);
    const growth = growths[active] ?? 0;
    const peak = peaks[active] ?? 0;
    const baseGain = growth < peak ? Math.min(peak - growth, 2) : 1;
    growths[active] = growth + baseGain + (fullDay ? 1 : 0);
    peaks[active] = Math.max(peak, growths[active]!);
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
    activate(day);
    const r = dayOf(habits, amounts, byDay, timeZone, day, share);
    let mark: DayMark = 'none';
    let extraDna = 0;
    let full = false;
    if (busyDays.has(day)) {
      applyBusy();
      mark = 'busy';
    } else if (r.needed > 0) {
      if (r.done >= r.needed) {
        full = r.total > r.needed && r.done >= r.total;
        extraDna = extraDnaFor(r.done, r.needed);
        meet(full);
        mark = 'met';
      } else if (wood > 0) {
        wood--;
        mark = 'saved';
      } else {
        streaks[active] = 0;
        woodCharge = 0;
        const growth = growths[active] ?? 0;
        const rung = rungOf(growth);
        const floor = LADDER[rung];
        const minGrowth = (peaks[active] ?? 0) >= LADDER[1] ? LADDER[1] : 0;
        // Si había progreso dentro del peldaño (> floor), vuelve al suelo del peldaño actual sin involucionar;
        // si ya estaba en el suelo, baja al peldaño anterior (tras eclosionar nunca vuelve a huevo).
        growths[active] = Math.max(minGrowth, growth > floor ? floor : LADDER[Math.max(0, rung - 1)]);
        mark = 'missed';
      }
    }
    marks.set(day, { ...r, mark, extraDna, full });
  }

  // Hoy aún no ha terminado: si es día ocupado se aplica la congelación/penalización en vivo; si no, se ve el avance sin sumar aún.
  activate(today);
  const t = dayOf(habits, amounts, byDay, timeZone, today, share);
  const busyToday = busyDays.has(today);
  let todayDay: BeastDay;
  if (busyToday) {
    applyBusy();
    todayDay = { ...t, mark: 'busy', extraDna: 0, full: false };
  } else {
    const todayMet = t.needed > 0 && t.done >= t.needed;
    const full = t.total > t.needed && t.done >= t.total;
    const extraDna = extraDnaFor(t.done, t.needed);
    todayDay = { ...t, mark: todayMet ? 'met' : t.needed > 0 ? 'pending' : 'none', extraDna, full };
  }

  const shown = beasts?.shown ?? first;
  return {
    streak: streaks[shown] ?? 0,
    best: bests[shown] ?? 0,
    wood,
    woodCharge,
    ...ladderOf(growths[shown] ?? 0),
    growths,
    busyToday,
    today: todayDay,
    days: Array.from({ length: 14 }, (_, i) => {
      const day = addDays(today, i - 13);
      return i === 13 ? todayDay : (marks.get(day) ?? { day, done: 0, needed: 0, total: 0, extraDna: 0, full: false, mark: 'none' as const });
    }),
  };
}
