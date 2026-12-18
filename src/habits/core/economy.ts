import type { LocalDate, Timestamp } from '../../core/model';
import { isBossLevel, WORLD_BOSS_LEVEL } from '../../game/content/bosses';
import { UPGRADE_BY_ID } from '../../game/content/upgrades';
import { beastChoiceOf, extraDnaByDay } from './beast';
import { FINAL_BOSS, ISLAND_MAX, ISLAND_STAGE, mapOf } from './map';
import { amountIn, amountsOf, isMet, targetFor } from './habits';
import { addDays, periodEnd, periodKey } from './periods';
import type { HabitsData, LedgerEntry } from './model';
import { dateInZone } from './periods';
import { GAME_RELEASE, type GameRelease } from './release';

/**
 * Economía del juego: todo se calcula reproduciendo el ledger. Nunca se guarda un saldo.
 *
 * - Pasos (asientos `steps`): mueven a la bestia por el mapa (`map.ts`).
 * - La Bestia (fase 3): cada hábito cumplido da 1 de energía (máx. ENERGY_MAX; cada partida gasta 1) y 1 de ADN, que
 *   se gasta en la fuerza de la bestia (las mejoras de `UPGRADES`, por temporada: `upgrade:s0:might:3`). Superar un
 *   nivel también da ADN (`levelDna`).
 * - Intentos: se ganan cumpliendo hábitos (+1 por cada diario cumplido, +1 por cada porción de un
 *   semanal) y no caducan. Cada partida gasta uno. El nivel solo sube al superar el actual (llegar al minuto 15).
 *
 * Los ids de los asientos son deterministas: dos dispositivos que hacen lo mismo sin conexión generan el mismo
 * asiento, y el servidor solo guarda uno. Un asiento imposible (gastar lo que ya no hay, dos compras del mismo
 * nivel…) se ignora al reproducir y aparece en `rejected`.
 */

/** ADN por superar un nivel de un mundo: 2; los especiales (7 y 14), 7; el del jefe del mundo (21), 17. */
export const levelDna = (level: number) => 2 + (isBossLevel(level) ? 5 : 0) + (level === WORLD_BOSS_LEVEL ? 10 : 0);
export { ISLAND_MAX, ISLAND_STAGE } from './map';
/** ADN de los cofres que cuenta una partida, como mucho (una partida trucada no puede dar más). */
export const CHEST_DNA_MAX = 15;
/**
 * ADN por superar un nivel del altar: de 2 a 5 al azar (siempre el mismo para el mismo nivel) y +5 cada 7 niveles.
 */
export function islandDna(level: number): number {
  let h = Math.imul(level ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  return 2 + (h % 4) + (level % 7 === 0 ? 5 : 0);
}

export interface RunRecord {
  /** Número de intento (1, 2, 3…), en orden. */
  attempt: number;
  level: number;
  stage: string;
  startedAt: Timestamp;
  /** Pasos que llevaba ese día al empezarla (ordena la victoria frente a los pasos del día en el mapa). */
  steps: number;
  /** null = en curso (empezada y sin resultado). */
  /** `won` = nivel superado. */
  result: { time: number; kills: number; won: boolean; xpLevel: number } | null;
}

export interface Economy {
  /** Pasos registrados por día (el mayor total enviado de cada día). */
  steps: Map<LocalDate, number>;
  /** Nivel comprado de cada mejora de fuerza (con ADN, en esta temporada). */
  upgrades: Record<string, number>;
  /** Energía para jugar (0–ENERGY_MAX) y ADN disponible y ganado en la temporada. */
  energy: number;
  dna: number;
  dnaEarned: number;
  /** Hábitos cumplidos por día (lo que da energía y ADN). */
  gains: Map<LocalDate, number>;
  /** ADN extra por día por superar el reto diario (no da energía). */
  extraDna: Map<LocalDate, number>;
  runs: RunRecord[];
  /** Partida empezada y sin terminar (como mucho una). */
  openRun: RunRecord | null;
  /** Partidas empezadas en la temporada. */
  attemptsUsed: number;
  /** Intentos disponibles para jugar ahora. */
  available: number;
  /** Niveles superados en cada escenario (cada mundo del mapa tiene sus propios niveles). */
  passedByStage: Map<string, number>;
  rejected: Set<string>;
  /** Modo de pruebas (release.ts): partidas ilimitadas en cualquier nivel, todo disponible y nada se guarda. */
  testMode: boolean;
}

/** Los ids del juego llevan la temporada: `run:s1:5`, `result:s1:5`, `upgrade:s1:might:3`. */
const seasonTag = (release: GameRelease) => `s${release.season}`;
const upgradeId = (upgrade: string, level: number, release: GameRelease) => `upgrade:${seasonTag(release)}:${upgrade}:${level}`;
const runId = (attempt: number, release: GameRelease) => `run:${seasonTag(release)}:${attempt}`;
const resultId = (attempt: number, release: GameRelease) => `result:${seasonTag(release)}:${attempt}`;

/** Intentos por cada hábito diario (o semanal de reducir) cumplido y por cada porción de un semanal de construir. */
export const ATTEMPTS = { daily: 1, weeklyPart: 1 };
/** Energía máxima acumulada (y con la que se empieza la temporada). */
export const ENERGY_MAX = 3;

/**
 * Hábitos cumplidos por día desde `firstDay`: cada uno da 1 de energía y 1 de ADN. La energía llega en el momento; el
 * ADN, al cerrarse el día (`economyOf` solo suma los días anteriores a hoy).
 * - Diario de construir: el día en que se cumple (si se deshace, deja de contar).
 * - Diario de reducir: al cerrarse el día, si no se pasó del límite.
 * - Semanal de construir: 1 por cada día en que se registra alguna porción (nunca más de 1 al día).
 * - Semanal de reducir: el día siguiente al cierre de la semana, si se cumplió.
 */
export function habitGainsByDay(data: HabitsData, today: LocalDate, firstDay: LocalDate | null): Map<LocalDate, number> {
  const gains = new Map<LocalDate, number>();
  if (!data.profile || !firstDay) return gains;
  const { timeZone } = data.profile;
  const add = (day: LocalDate, n: number) => {
    if (n > 0 && day >= firstDay && day <= today) gains.set(day, (gains.get(day) ?? 0) + n);
  };
  const amounts = amountsOf(data);
  for (const h of data.habits) {
    if (h.deletedAt) continue;
    const from = dateInZone(new Date(h.createdAt), timeZone);
    const until = h.archivedAt ? dateInZone(new Date(h.archivedAt), timeZone) : null;
    if (h.period === 'daily') {
      for (let day = from < firstDay ? firstDay : from; day <= today && (!until || day < until); day = addDays(day, 1)) {
        if (h.kind === 'reduce' && day >= today) break;
        if (isMet(h.kind, amountIn(amounts, h.id, day), targetFor(h, day))) add(day, 1);
      }
    } else if (h.kind === 'reduce') {
      for (let week = periodKey('weekly', from); periodEnd(week) < today; week = periodKey('weekly', addDays(periodEnd(week), 1))) {
        if (until && periodEnd(week) >= until) break;
        if (isMet(h.kind, amountIn(amounts, h.id, week), targetFor(h, week))) add(addDays(periodEnd(week), 1), 1);
      }
    }
  }
  for (const { day, parts } of weeklyPartsByDay(data)) add(day, Math.min(1, parts));
  return gains;
}

/**
 * Porciones netas añadidas a los hábitos semanales de construir, por día local en que se registraron. Deshacer una
 * porción el mismo día la descuenta: marcar, desmarcar y volver a marcar es una sola porción (antes contaban dos).
 */
export function weeklyPartsByDay(data: HabitsData): { day: LocalDate; parts: number }[] {
  if (!data.profile) return [];
  const net = new Map<string, { day: LocalDate; amount: number; step: number }>();
  for (const log of data.logs) {
    if (log.deletedAt) continue;
    const habit = data.habits.find((h) => h.id === log.habitId);
    if (!habit || habit.period !== 'weekly' || habit.kind !== 'build') continue;
    const day = dateInZone(new Date(log.createdAt), data.profile.timeZone);
    const key = `${habit.id}|${day}`;
    const cur = net.get(key) ?? { day, amount: 0, step: habit.step };
    cur.amount += log.delta;
    net.set(key, cur);
  }
  return [...net.values()].map(({ day, amount, step }) => ({ day, parts: Math.max(0, Math.floor(amount / step + 1e-6)) }));
}

/** Resto del id tras `<tipo>:<temporada>:`, o null si es de otra temporada (o anterior a las temporadas). */
function inSeason(id: string, release: GameRelease): string | null {
  const prefix = `${id.slice(0, id.indexOf(':'))}:${seasonTag(release)}:`;
  return id.startsWith(prefix) ? id.slice(prefix.length) : null;
}

const order = (a: LedgerEntry, b: LedgerEntry) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

export function economyOf(data: HabitsData, today: LocalDate, release: GameRelease = GAME_RELEASE): Economy {
  const choice = beastChoiceOf(data, release);
  const firstDay =
    choice?.since ??
    (data.profile && release.startsOn && release.startsOn > data.profile.startedOn ? release.startsOn : data.profile?.startedOn);
  const extraFrom = choice ? (firstDay && firstDay > choice.since ? firstDay : choice.since) : null;
  const eco: Economy = {
    steps: new Map(),
    upgrades: {},
    energy: 0,
    dna: 0,
    dnaEarned: 0,
    gains: habitGainsByDay(data, today, firstDay ?? null),
    extraDna: extraDnaByDay(data, today, extraFrom),
    runs: [],
    openRun: null,
    attemptsUsed: 0,
    available: 0,
    passedByStage: new Map(),
    rejected: new Set(),
    testMode: release.testMode,
  };
  // El ADN de los hábitos y el extra por superar el reto se entregan al cerrar cada día (el de hoy llega mañana).
  for (const [day, n] of eco.gains) if (day < today) eco.dnaEarned += n;
  for (const [day, n] of eco.extraDna) if (day < today) eco.dnaEarned += n;
  eco.dna = eco.dnaEarned;
  const byAttempt = new Map<number, RunRecord>();
  const reject = (e: LedgerEntry) => eco.rejected.add(e.id);
  /** Id dentro de la temporada (sin el prefijo), o null si el asiento es de otra y se ignora. */
  const own = (e: LedgerEntry) => inSeason(e.id, release);

  for (const e of [...data.ledger].sort(order)) {
    switch (e.kind) {
      case 'steps': {
        // Del mismo día vale el mayor total: un envío repetido o más bajo no suma nada.
        const day = e.period ?? '';
        const before = eco.steps.get(day) ?? 0;
        const gain = e.points - before;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || gain <= 0) break;
        eco.steps.set(day, e.points);
        break;
      }

      case 'upgrade': {
        // Las mejoras por pasos de antes de la Bestia no llevan temporada: se ignoran (y sus puntos no se devuelven).
        const owned = own(e);
        if (owned === null) break;
        const [upgrade, levelText] = owned.split(':');
        const level = Number(levelText);
        const cost = -e.points;
        const max = UPGRADE_BY_ID.get(upgrade)?.maxLevel ?? Infinity;
        if ((eco.upgrades[upgrade] ?? 0) !== level - 1 || level > max || cost > eco.dna || cost <= 0) reject(e);
        else {
          eco.dna -= cost;
          eco.upgrades[upgrade] = level;
        }
        break;
      }

      case 'run_start': {
        const rest = own(e);
        if (rest === null) break;
        const attempt = Number(rest);
        // Los intentos van en orden; el nivel de la partida es el siguiente de su escenario (no se puede saltar).
        const stage = String(e.details?.stage ?? '');
        const next = (eco.passedByStage.get(stage) ?? 0) + 1;
        const level = Number(e.details?.level ?? next);
        if (attempt !== byAttempt.size + 1 || level !== next) {
          reject(e);
          break;
        }
        const run: RunRecord = {
          attempt,
          level,
          stage,
          startedAt: e.createdAt,
          steps: Number(e.details?.steps ?? 0),
          result: null,
        };
        byAttempt.set(attempt, run);
        eco.runs.push(run);
        break;
      }

      case 'run_result': {
        const rest = own(e);
        if (rest === null) break;
        const run = byAttempt.get(Number(rest));
        if (!run || run.result) {
          reject(e);
          break;
        }
        const d = e.details ?? {};
        // Solo una partida del nivel actual de su escenario puede superarlo.
        const won = d.won === true && run.level === (eco.passedByStage.get(run.stage) ?? 0) + 1;
        run.result = { time: Number(d.time ?? 0), kills: Number(d.kills ?? 0), won, xpLevel: Number(d.xpLevel ?? 0) };
        // ADN de los cofres: se gane o se pierda la partida.
        const found = Math.max(0, Math.min(CHEST_DNA_MAX, Math.floor(Number(d.dna ?? 0)) || 0));
        eco.dna += found;
        eco.dnaEarned += found;
        if (won) {
          eco.passedByStage.set(run.stage, run.level);
          const dna = run.stage === ISLAND_STAGE ? islandDna(run.level) : levelDna(run.level);
          eco.dna += dna;
          eco.dnaEarned += dna;
        }
        break;
      }
    }
  }

  eco.openRun = eco.runs.find((r) => r.result === null) ?? null;
  eco.attemptsUsed = eco.runs.length;
  eco.energy = energyOf(eco.gains, eco.runs, firstDay ?? null, today, data.profile?.timeZone ?? 'UTC');
  eco.available = eco.energy;
  if (release.testMode) {
    eco.available = Infinity;
    eco.openRun = null;
  }
  return eco;
}

/**
 * Energía de hoy: se reproduce día a día desde el inicio de la temporada. Cada hábito cumplido suma 1 sin pasar de
 * ENERGY_MAX y cada partida empezada gasta 1. Lo que sobra de un día se puede gastar ese mismo día antes de perderse.
 */
function energyOf(gains: Map<LocalDate, number>, runs: RunRecord[], firstDay: LocalDate | null, today: LocalDate, timeZone: string): number {
  if (!firstDay) return 0;
  const spent = new Map<LocalDate, number>();
  for (const r of runs) {
    const day = dateInZone(new Date(r.startedAt), timeZone);
    spent.set(day, (spent.get(day) ?? 0) + 1);
  }
  let energy = ENERGY_MAX;
  for (let day = firstDay; day <= today; day = addDays(day, 1)) {
    const used = spent.get(day) ?? 0;
    energy = Math.max(0, Math.min(ENERGY_MAX, Math.min(ENERGY_MAX + used, energy + (gains.get(day) ?? 0)) - used));
  }
  return energy;
}

const entry = (id: string, kind: LedgerEntry['kind'], now: Timestamp, extra: Partial<LedgerEntry>): LedgerEntry => ({
  id,
  kind,
  points: 0,
  gold: 0,
  habitId: null,
  period: null,
  details: null,
  createdAt: now,
  updatedAt: now,
  deletedAt: null,
  ...extra,
});

const append = (data: HabitsData, e: LedgerEntry): HabitsData => ({ ...data, ledger: [...data.ledger, e] });

export class EconomyError extends Error {}

/** Compra con ADN el siguiente nivel de una mejora de fuerza de la bestia. */
export function buyUpgrade(data: HabitsData, upgrade: string, today: LocalDate, now: Timestamp, release: GameRelease = GAME_RELEASE): HabitsData {
  const def = UPGRADE_BY_ID.get(upgrade);
  if (!def) throw new EconomyError('Mejora desconocida.');
  const eco = economyOf(data, today, release);
  const level = (eco.upgrades[upgrade] ?? 0) + 1;
  if (level > (def.maxLevel ?? Infinity)) throw new EconomyError('Esta mejora ya está al máximo.');
  const cost = def.cost(level);
  if (cost > eco.dna) throw new EconomyError('No tienes ADN suficiente: cumple hábitos para conseguir más.');
  return append(data, entry(upgradeId(upgrade, level, release), 'upgrade', now, { points: -cost }));
}

/** Empieza una partida en el nivel actual (gasta un intento). Devuelve su número de intento y su nivel. */
export function startRun(
  data: HabitsData,
  stage: string,
  today: LocalDate,
  now: Timestamp,
  /** Ayuda de vuelta aplicada (0 = ninguna), para el historial. */
  comeback = 0,
  release: GameRelease = GAME_RELEASE,
): { data: HabitsData; attempt: number; level: number } {
  // Las partidas de prueba no se guardan: no pasan por aquí.
  if (release.testMode) throw new EconomyError('En el modo de pruebas las partidas no se registran.');
  const eco = economyOf(data, today, release);
  if (eco.openRun) throw new EconomyError('Ya hay una partida en curso.');
  if (eco.available <= 0) throw new EconomyError('No te queda energía: cumple hábitos para conseguir más.');
  const choice = beastChoiceOf(data, release);
  const map = mapOf(eco, data, choice);
  const level = (eco.passedByStage.get(stage) ?? 0) + 1;
  if (stage === ISLAND_STAGE) {
    if (!map.island) throw new EconomyError('La Isla del Infinito se abre al vencer al jefe del sexto mundo.');
    if (level > ISLAND_MAX) throw new EconomyError('Has completado los 999 niveles del altar.');
  } else {
    if (stage !== map.stage) throw new EconomyError('Las partidas se juegan en la zona del mapa donde está tu bestia.');
    if (level > FINAL_BOSS) throw new EconomyError('Ya has completado este mundo.');
  }
  // Cada nivel se juega cuando la bestia ha caminado hasta él (en el altar, con los pasos del altar).
  const here = stage === ISLAND_STAGE ? map.isle : map.progress[map.active];
  if (choice && here.toward < here.cost) throw new EconomyError(`Te faltan ${here.cost - here.toward} pasos en el mapa para poder jugar el nivel ${level}.`);
  const attempt = eco.attemptsUsed + 1;
  const details: Record<string, string | number> = { stage, level, steps: eco.steps.get(today) ?? 0 };
  if (comeback > 0) details.comeback = Math.round(comeback * 100) / 100;
  return { data: append(data, entry(runId(attempt, release), 'run_start', now, { details })), attempt, level };
}

export interface RunOutcome {
  time: number;
  kills: number;
  won: boolean;
  xpLevel: number;
  /** ADN encontrado en cofres durante la partida. */
  dna?: number;
}

/** Registra el resultado de una partida (una sola vez por intento). */
export function finishRun(
  data: HabitsData,
  attempt: number,
  outcome: RunOutcome,
  now: Timestamp,
  release: GameRelease = GAME_RELEASE,
): HabitsData {
  if (release.testMode || data.ledger.some((e) => e.id === resultId(attempt, release))) return data;
  return append(
    data,
    entry(resultId(attempt, release), 'run_result', now, {
      details: { time: Math.round(outcome.time), kills: outcome.kills, won: outcome.won, xpLevel: outcome.xpLevel, dna: Math.max(0, Math.floor(outcome.dna ?? 0)) },
    }),
  );
}
