import type { LocalDate, Timestamp } from '../../core/model';
import { ARCANA_BY_ID, MAX_ARCANA } from '../../game/content/arcana';
import { CHARACTER_BY_ID } from '../../game/content/characters';
import { STAGE_BY_ID, STAGES } from '../../game/content/stages';
import { UPGRADE_BY_ID } from '../../game/content/upgrades';
import type { RunMods } from '../../game/sim/types';
import { periodStart } from './periods';
import { achieved, recordsOf } from './records';
import type { HabitsData, LedgerEntry } from './model';
import { dateInZone } from './periods';
import { GAME_RELEASE, type GameRelease } from './release';

/**
 * Economía del juego: todo se calcula reproduciendo el ledger (HABITS_GUIDE §4). Nunca se guarda un saldo.
 *
 * - Puntos de habilidad: 1 por cada paso registrado (asientos `steps`) y se gastan en mejoras permanentes. Los
 *   asientos de hábitos anteriores a los pasos traían puntos y se siguen contando.
 * - Oro: lo dan las partidas y se gasta en personajes y escenarios.
 * - Intentos (HABITS_GUIDE §11): se ganan cumpliendo hábitos (+1 por cada diario cumplido, +1 por cada porción de un
 *   semanal) y no caducan. Cada partida gasta uno. El nivel solo sube al superar el actual (llegar al minuto 15 en modo normal).
 *
 * Los ids de los asientos son deterministas: dos dispositivos que hacen lo mismo sin conexión generan el mismo
 * asiento, y el servidor solo guarda uno. Un asiento imposible (gastar lo que ya no hay, dos compras del mismo
 * nivel…) se ignora al reproducir y aparece en `rejected`.
 */

export interface RunRecord {
  /** Número de intento (1, 2, 3…), en orden. */
  attempt: number;
  level: number;
  mods: RunMods;
  character: string;
  stage: string;
  /** Arcanas y darkanas de la partida (hasta dos). */
  arcana: string[];
  startedAt: Timestamp;
  /** null = en curso (empezada y sin resultado). */
  /** `won` = nivel superado. */
  result: { gold: number; time: number; kills: number; won: boolean; xpLevel: number } | null;
}

export interface Economy {
  points: number;
  /** Pasos registrados por día (el mayor total enviado de cada día). */
  steps: Map<LocalDate, number>;
  gold: number;
  /** Nivel comprado de cada mejora permanente. */
  upgrades: Record<string, number>;
  /** Contenido desbloqueado con oro (`character:<id>`, `stage:<id>`). */
  unlocked: Set<string>;
  runs: RunRecord[];
  /** Partida empezada y sin terminar (como mucho una). */
  openRun: RunRecord | null;
  /** Intentos ganados con los hábitos (desde el inicio de la temporada) y gastados. */
  attemptsEarned: number;
  attemptsUsed: number;
  /** Intentos disponibles para jugar ahora. */
  available: number;
  /** Nivel actual: el siguiente al último superado. */
  nextLevel: number;
  /** Último nivel superado (0 = ninguno). */
  passedLevel: number;
  /** Hitos: modo infinito (nivel 30) y modo reflejo (60). Las velocidades ×1,5 y ×2 están siempre disponibles. */
  unlocks: { infinite: boolean; mirror: boolean };
  totalPointsEarned: number;
  totalGoldEarned: number;
  bestTime: number;
  rejected: Set<string>;
  /** Modo de pruebas (release.ts): partidas ilimitadas en cualquier nivel, todo disponible y nada se guarda. */
  testMode: boolean;
  /** Asientos de partidas, resultados y desbloqueos de otra temporada (se ignoran). */
  legacy: number;
}

const upgradeId = (upgrade: string, level: number) => `upgrade:${upgrade}:${level}`;
/** Los ids del juego llevan la temporada: `run:s1:5`, `result:s1:5`, `unlock:s1:character:warden`. */
const seasonTag = (release: GameRelease) => `s${release.season}`;
const unlockId = (key: string, release: GameRelease) => `unlock:${seasonTag(release)}:${key}`;
const runId = (attempt: number, release: GameRelease) => `run:${seasonTag(release)}:${attempt}`;
const resultId = (attempt: number, release: GameRelease) => `result:${seasonTag(release)}:${attempt}`;

/** Intentos por cada hábito diario (o semanal de reducir) cumplido y por cada porción de un semanal de construir. */
export const ATTEMPTS = { daily: 1, weeklyPart: 1 };
/** Niveles que hay que superar para cada hito. */
export const MILESTONES = { infinite: 30, mirror: 60 };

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

/**
 * Intentos ganados con los hábitos desde `firstDay`:
 * - Un intento por cada porción neta añadida a un hábito semanal de construir cuyo día ya ha terminado.
 * - Un intento por cada periodo diario cumplido ya cerrado (su recompensa está en el ledger).
 *   Los semanales de reducir también se cuentan al cerrarse, si se cumplieron.
 * Los hábitos diarios de construir se cuentan por su recompensa, así que también esperan al cierre del día.
 * No se cuenta ninguna actividad del día actual: el intento aparece al empezar el día siguiente.
 */
function attemptsEarned(data: HabitsData, today: LocalDate, firstDay: LocalDate | null): number {
  if (!firstDay) return 0;
  let total = 0;
  for (const e of data.ledger) {
    if (e.kind !== 'habit_reward' || !e.period || e.deletedAt) continue;
    if (periodStart(e.period) < firstDay) continue;
    if (!e.period.startsWith('W')) total += ATTEMPTS.daily;
    else if (e.habitId && data.habits.find((h) => h.id === e.habitId)?.kind === 'reduce') total += ATTEMPTS.daily;
  }
  for (const { day, parts } of weeklyPartsByDay(data)) {
    if (day >= firstDay && day < today) total += parts * ATTEMPTS.weeklyPart;
  }
  return total;
}

/** Resto del id tras `<tipo>:<temporada>:`, o null si es de otra temporada (o anterior a las temporadas). */
function inSeason(id: string, release: GameRelease): string | null {
  const prefix = `${id.slice(0, id.indexOf(':'))}:${seasonTag(release)}:`;
  return id.startsWith(prefix) ? id.slice(prefix.length) : null;
}

/** Lo que es gratis no hace falta desbloquearlo. */
export function isFree(key: string): boolean {
  const [kind, id] = key.split(':');
  if (kind === 'character') return (CHARACTER_BY_ID.get(id)?.price ?? Infinity) === 0;
  if (kind === 'stage') return (STAGE_BY_ID.get(id)?.price ?? Infinity) === 0;
  return false;
}

/** Precio en oro de lo que se desbloquea: `character:` y `stage:`. Las arcanas no se compran: las da un logro. */
export function priceOf(key: string): number {
  const [kind, id] = key.split(':');
  const price =
    kind === 'character'
      ? CHARACTER_BY_ID.get(id)?.price
      : kind === 'stage'
        ? STAGE_BY_ID.get(id)?.price
        : undefined;
  return price ?? Infinity;
}

/**
 * Intercambio del Pangolín Espejo y el Ojo del Oráculo (02/12/2026): lo que se desbloqueó antes de esa fecha cuenta ahora
 * para el otro personaje (el oro pagado se conserva tal cual). Las compras posteriores ya van con su id real.
 */
const CHARACTER_SWAP_AT = '2026-12-02T16:34:00.000Z';
const SWAPPED: Record<string, string> = { 'character:mirrorist': 'character:oracle', 'character:oracle': 'character:mirrorist' };
const unlockKey = (key: string, createdAt: string) => (createdAt < CHARACTER_SWAP_AT ? (SWAPPED[key] ?? key) : key);

const order = (a: LedgerEntry, b: LedgerEntry) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

export function economyOf(data: HabitsData, today: LocalDate, release: GameRelease = GAME_RELEASE): Economy {
  const firstDay =
    data.profile && release.startsOn && release.startsOn > data.profile.startedOn ? release.startsOn : data.profile?.startedOn;
  const eco: Economy = {
    points: 0,
    steps: new Map(),
    gold: 0,
    upgrades: {},
    unlocked: new Set(),
    runs: [],
    openRun: null,
    attemptsEarned: attemptsEarned(data, today, firstDay ?? null),
    attemptsUsed: 0,
    available: 0,
    nextLevel: 1,
    passedLevel: 0,
    unlocks: { infinite: false, mirror: false },
    totalPointsEarned: 0,
    totalGoldEarned: 0,
    bestTime: 0,
    rejected: new Set(),
    testMode: release.testMode,
    legacy: 0,
  };
  const byAttempt = new Map<number, RunRecord>();
  const reject = (e: LedgerEntry) => eco.rejected.add(e.id);
  /** Id dentro de la temporada (sin el prefijo), o null si el asiento es de otra y se ignora. */
  const own = (e: LedgerEntry) => {
    const rest = inSeason(e.id, release);
    if (rest === null) eco.legacy += 1;
    return rest;
  };

  for (const e of [...data.ledger].sort(order)) {
    switch (e.kind) {
      case 'habit_reward':
        eco.points += e.points;
        eco.totalPointsEarned += e.points;
        break;

      case 'steps': {
        // Del mismo día vale el mayor total: un envío repetido o más bajo no suma nada.
        const day = e.period ?? '';
        const before = eco.steps.get(day) ?? 0;
        const gain = e.points - before;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || gain <= 0) break;
        eco.steps.set(day, e.points);
        eco.points += gain;
        eco.totalPointsEarned += gain;
        break;
      }

      case 'upgrade': {
        const [, upgrade, levelText] = e.id.split(':');
        const level = Number(levelText);
        const cost = -e.points;
        const max = UPGRADE_BY_ID.get(upgrade)?.maxLevel ?? Infinity;
        if ((eco.upgrades[upgrade] ?? 0) !== level - 1 || level > max || cost > eco.points || cost <= 0) reject(e);
        else {
          eco.points -= cost;
          eco.upgrades[upgrade] = level;
        }
        break;
      }

      case 'unlock': {
        const owned = own(e);
        // Los aspectos ya no existen (27/11/2026): sus compras antiguas no cuentan y su oro se devuelve.
        if (owned === null || owned.startsWith('skin:')) break;
        const key = unlockKey(owned, e.createdAt);
        const cost = -e.gold;
        if (eco.unlocked.has(key) || cost > eco.gold || cost < 0) reject(e);
        else {
          eco.gold -= cost;
          eco.unlocked.add(key);
        }
        break;
      }

      case 'run_start': {
        const rest = own(e);
        if (rest === null) break;
        const attempt = Number(rest);
        // Los intentos van en orden; el nivel de la partida es el actual en ese momento (no se puede saltar).
        const level = Number(e.details?.level ?? eco.passedLevel + 1);
        if (attempt !== byAttempt.size + 1 || level !== eco.passedLevel + 1) {
          reject(e);
          break;
        }
        // Las partidas antiguas guardaban una sola modalidad (`mode`); ahora son dos modificadores.
        const legacy = e.details?.mode;
        const run: RunRecord = {
          attempt,
          level,
          mods: { infinite: !!e.details?.infinite || legacy === 'infinite', mirror: !!e.details?.mirror || legacy === 'mirror' },
          character: String(e.details?.character ?? 'wanderer'),
          stage: String(e.details?.stage ?? 'withered_woods'),
          arcana: typeof e.details?.arcana === 'string' ? e.details.arcana.split(',').filter((id) => ARCANA_BY_ID.has(id)) : [],
          startedAt: e.createdAt,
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
        if (!run || run.result || e.gold < 0) {
          reject(e);
          break;
        }
        const d = e.details ?? {};
        // Solo una partida del nivel actual puede superarlo.
        const won = d.won === true && run.level === eco.passedLevel + 1;
        run.result = { gold: e.gold, time: Number(d.time ?? 0), kills: Number(d.kills ?? 0), won, xpLevel: Number(d.xpLevel ?? 0) };
        if (won) eco.passedLevel = run.level;
        eco.gold += e.gold;
        eco.totalGoldEarned += e.gold;
        eco.bestTime = Math.max(eco.bestTime, run.result.time);
        break;
      }
    }
  }

  eco.openRun = eco.runs.find((r) => r.result === null) ?? null;
  eco.attemptsUsed = eco.runs.length;
  eco.available = Math.max(0, eco.attemptsEarned - eco.attemptsUsed);
  eco.nextLevel = eco.passedLevel + 1;
  eco.unlocks = {
    infinite: eco.passedLevel >= MILESTONES.infinite,
    mirror: eco.passedLevel >= MILESTONES.mirror,
  };
  if (release.testMode) {
    eco.available = Infinity;
    eco.openRun = null;
    eco.unlocks = { infinite: true, mirror: true };
  }
  return eco;
}

export const isUnlocked = (eco: Economy, key: string) => eco.testMode || isFree(key) || eco.unlocked.has(key);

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

/** Compra el siguiente nivel de una mejora permanente con puntos de habilidad (pasos). */
export function buyUpgrade(data: HabitsData, upgrade: string, today: LocalDate, now: Timestamp): HabitsData {
  const def = UPGRADE_BY_ID.get(upgrade);
  if (!def) throw new EconomyError('Mejora desconocida.');
  const eco = economyOf(data, today);
  const level = (eco.upgrades[upgrade] ?? 0) + 1;
  if (level > (def.maxLevel ?? Infinity)) throw new EconomyError('Esta mejora ya está al máximo.');
  const cost = def.cost(level);
  if (cost > eco.points) throw new EconomyError('No tienes puntos suficientes.');
  return append(data, entry(upgradeId(upgrade, level), 'upgrade', now, { points: -cost }));
}

/** Desbloquea con oro un personaje o un escenario (ver `priceOf`). */
export function unlock(data: HabitsData, key: string, today: LocalDate, now: Timestamp, release: GameRelease = GAME_RELEASE): HabitsData {
  const eco = economyOf(data, today, release);
  if (isUnlocked(eco, key)) return data;
  const price = priceOf(key);
  if (!Number.isFinite(price)) throw new EconomyError('Contenido desconocido.');
  if (price > eco.gold) throw new EconomyError('No tienes oro suficiente.');
  return append(data, entry(unlockId(key, release), 'unlock', now, { gold: -price }));
}

/** ¿Están disponibles esos modificadores? */
export const modsUnlocked = (eco: Economy, mods: RunMods) => (!mods.infinite || eco.unlocks.infinite) && (!mods.mirror || eco.unlocks.mirror);

/**
 * Escenario de una partida: uno al azar entre los desbloqueados (`roll` en [0, 1)). Los cinco tienen dificultades muy
 * distintas y, si se pudiera elegir, siempre se jugaría el más fácil; ahora se pueden ver, pero no elegir.
 */
export function randomStage(eco: Economy, roll: number): string {
  const owned = STAGES.filter((s) => isUnlocked(eco, `stage:${s.id}`));
  if (owned.length === 0) return 'withered_woods';
  return owned[Math.min(owned.length - 1, Math.floor(roll * owned.length))].id;
}

/** Empieza una partida en el nivel actual (gasta un intento). Devuelve su número de intento y su nivel. */
export function startRun(
  data: HabitsData,
  character: string,
  stage: string,
  mods: RunMods,
  today: LocalDate,
  now: Timestamp,
  /** Ayuda de vuelta aplicada (0 = ninguna), para el historial. */
  comeback = 0,
  release: GameRelease = GAME_RELEASE,
  /** Arcanas y darkanas elegidas para esta partida (hasta dos, cada una desbloqueada por su logro). */
  arcana: string[] = [],
): { data: HabitsData; attempt: number; level: number } {
  // Las partidas de prueba no se guardan: no pasan por aquí.
  if (release.testMode) throw new EconomyError('En el modo de pruebas las partidas no se registran.');
  const eco = economyOf(data, today, release);
  if (eco.openRun) throw new EconomyError('Ya hay una partida en curso.');
  if (eco.available <= 0) throw new EconomyError('No te quedan intentos: cumple hábitos para conseguir más.');
  if (!modsUnlocked(eco, mods)) throw new EconomyError('Ese modificador aún está bloqueado.');
  if (!isUnlocked(eco, `character:${character}`) || !isUnlocked(eco, `stage:${stage}`))
    throw new EconomyError('Ese contenido aún está bloqueado.');
  if (arcana.length > MAX_ARCANA || new Set(arcana).size !== arcana.length) throw new EconomyError(`Como mucho ${MAX_ARCANA} cartas distintas por partida.`);
  const earned = achieved(recordsOf(eco, data));
  if (arcana.some((id) => !ARCANA_BY_ID.has(id) || !earned.has(ARCANA_BY_ID.get(id)!.achievement)))
    throw new EconomyError('Esa carta aún está bloqueada: se desbloquea con su logro de hábitos.');
  const attempt = eco.attemptsUsed + 1;
  const level = eco.nextLevel;
  const details: Record<string, string | number> = { character, stage, level };
  if (mods.infinite) details.infinite = 1;
  if (mods.mirror) details.mirror = 1;
  if (comeback > 0) details.comeback = Math.round(comeback * 100) / 100;
  if (arcana.length > 0) details.arcana = arcana.join(',');
  return { data: append(data, entry(runId(attempt, release), 'run_start', now, { details })), attempt, level };
}

export interface RunOutcome {
  gold: number;
  time: number;
  kills: number;
  won: boolean;
  xpLevel: number;
}

/** Personaje y escenario elegidos para la próxima partida (se sincronizan con el perfil). */
export function setLoadout(data: HabitsData, character: string, stage: string, now: Timestamp): HabitsData {
  if (!data.profile || (data.profile.character === character && data.profile.stage === stage)) return data;
  return { ...data, profile: { ...data.profile, character, stage, updatedAt: now } };
}

/** Registra el resultado de una partida (una sola vez por intento). El oro se conserva aunque no se supere el nivel. */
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
      gold: Math.max(0, Math.floor(outcome.gold)),
      details: { time: Math.round(outcome.time), kills: outcome.kills, won: outcome.won, xpLevel: outcome.xpLevel },
    }),
  );
}
