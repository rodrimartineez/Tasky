import { describe, it } from 'vitest';
import { CYCLE_BOSS_BY_ID } from '../../game/content/bosses';
import { ENEMY_BY_ID } from '../../game/content/enemies';
import { EVOLUTIONS } from '../../game/content/evolutions';
import { PASSIVE_BY_ID } from '../../game/content/passives';
import { WITHERED_WOODS } from '../../game/content/stages';
import { withUpgrades } from '../../game/content/upgrades';
import { maxLevelOf, WEAPON_BY_ID, WEAPONS } from '../../game/content/weapons';
import { spawnEnemy } from '../../game/sim/core';
import { BASE_STATS, type World } from '../../game/sim/types';
import { applyChoice, newWeapon, recomputeStats, statsAt } from '../../game/sim/upgrades';
import { createWorld, step } from '../../game/sim/world';
import { mulberry, PROFILES, simulateEconomy } from './economy';

/**
 * Estudio de tiempo para matar (no es un test normal). Se ejecuta con
 *   TTK_OUT=salida.json npx vitest run src/habits/balance/ttk.study.test.ts
 *
 * Un jugador fuerte de cada nivel (mejoras permanentes del perfil Constante en el día igual al nivel, seis evoluciones
 * al azar con las pasivas de sus recetas al máximo) contra un blanco quieto: el jefe del escenario en el minuto 13, un
 * élite en el 9, un normal en el 9 y el jefe de nivel (de ciclo) frente al de escenario en el minuto 10. Anota los
 * segundos que tarda en matarlo (tope 600).
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const OUT = env.TTK_OUT;
const LEVELS = (env.TTK_LEVELS ?? '1,10,20,35,60,100').split(',').map(Number);
const BUILDS = Number(env.TTK_BUILDS ?? 6);
/** Armas de apoyo: no cuentan como build de daño. */
const SUPPORT = new Set(['fullmoon', 'thornmail', 'luckyblades', 'eternal']);

/** Arma y nivel: las evoluciones conservan el nivel de su arma base (el máximo), como en la partida. */
type Loadout = { id: string; level: number }[];
const evolved = (ids: string[]): Loadout => ids.map((id) => ({ id, level: maxLevelOf(id) }));

function ttk(level: number, stats: typeof BASE_STATS, loadout: Loadout, enemy: string, minute: number, elite: boolean): number {
  const w: World = createWorld({ seed: 3, level, stage: WITHERED_WOODS, stats: { ...stats, maxHp: 1e9 }, startingWeapon: 'spark', sprite: 'hero' });
  w.player.weapons = [];
  for (const { id, level: weaponLevel } of loadout) {
    const ws = newWeapon(id);
    ws.level = weaponLevel;
    ws.stats = statsAt(WEAPON_BY_ID.get(id)!, ws.level);
    w.player.weapons.push(ws);
    for (const pid of EVOLUTIONS.find((e) => e.def.id === id)?.passives ?? []) {
      if (w.player.passives.some((x) => x.id === pid)) continue;
      applyChoice(w, { kind: 'passive', id: pid, name: '', icon: '', level: 1, text: '' });
      w.player.passives.find((x) => x.id === pid)!.level = PASSIVE_BY_ID.get(pid)!.maxLevel;
    }
  }
  recomputeStats(w);
  w.time = minute * 60;
  w.nextEvent = 1e9;
  w.bossesSpawned = 1e9;
  const target = spawnEnemy(w, (ENEMY_BY_ID.get(enemy) ?? CYCLE_BOSS_BY_ID.get(enemy))!, w.player.x + 50, w.player.y, elite);
  target.speed = 0;
  for (let i = 0; i < 600 * 60; i++) {
    step(w, 1 / 60, 0, 0);
    if (target.dead || target.hp <= 0) return i / 60;
    w.enemies = w.enemies.filter((e) => e === target);
    target.x = w.player.x + 50;
    target.y = w.player.y;
    w.player.hp = w.player.stats.maxHp;
    if (w.phase !== 'playing') w.phase = 'playing';
    w.pendingLevels = 0;
  }
  return 600;
}

describe.skipIf(!OUT)('tiempo para matar', () => {
  it(
    'jefe, élite y normal para un jugador fuerte de cada nivel',
    async () => {
      const days = simulateEconomy(PROFILES[0], Math.max(...LEVELS), 7);
      const pool = EVOLUTIONS.map((e) => e.def.id).filter((id) => !SUPPORT.has(id));
      const out: unknown[] = [];
      for (const level of LEVELS) {
        const stats = withUpgrades(BASE_STATS, days[level - 1].levels);
        const rng = mulberry(level * 17);
        for (let b = 0; b < BUILDS; b++) {
          const ids = [...pool].sort(() => rng() - 0.5).slice(0, 6);
          out.push({
            level,
            might: stats.might,
            build: ids,
            boss: ttk(level, stats, evolved(ids), 'elder', 13, false),
            elite: ttk(level, stats, evolved(ids), 'blob', 9, true),
            normal: ttk(level, stats, evolved(ids), 'wisp', 9, false),
            // Jefe de nivel (de ciclo): sale en el minuto 10 y hay que vencerlo antes del 15.
            cycle: ttk(level, stats, evolved(ids), 'gatekeeper', 10, false),
            mapBoss10: ttk(level, stats, evolved(ids), 'elder', 10, false),
          });
        }
      }
      // @ts-expect-error módulo de Node solo disponible al ejecutar el estudio
      (await import('node:fs')).writeFileSync(OUT, JSON.stringify(out, null, 1));
    },
    3_600_000,
  );
});

/**
 * Élites del principio con armas base (sin evolucionar todavía): en cada minuto real, las armas y el nivel típicos de
 * ese momento. Si tardan demasiado, no hay cofres y nunca llegan las evoluciones.
 */
const EARLY = [
  { minute: 1, weapons: 1, level: 2 },
  { minute: 2, weapons: 2, level: 3 },
  { minute: 3, weapons: 2, level: 4 },
  { minute: 5, weapons: 3, level: 5 },
  { minute: 7, weapons: 4, level: 6 },
  { minute: 9, weapons: 4, level: 8 },
];
/** Tipo de élite según el minuto real (content/stages.ts, `elites`). */
const eliteAt = (minute: number) => (minute < 3 ? 'bones' : minute < 7 ? 'shroom' : minute < 11 ? 'blob' : 'golem');
const EARLY_OUT = env.TTK_EARLY_OUT;

describe.skipIf(!EARLY_OUT)('élites con armas base', () => {
  it(
    'tiempo para matar un élite en los primeros minutos',
    async () => {
      const days = simulateEconomy(PROFILES[0], Math.max(...LEVELS), 7);
      const pool = WEAPONS.map((x) => x.id).filter((id) => !['pentagram', 'laurel'].includes(id));
      const out: unknown[] = [];
      for (const level of LEVELS) {
        const stats = withUpgrades(BASE_STATS, days[level - 1].levels);
        const rng = mulberry(level * 31);
        for (let b = 0; b < BUILDS; b++) {
          const ids = [...pool].sort(() => rng() - 0.5);
          for (const at of EARLY)
            out.push({
              level,
              minute: at.minute,
              elite: ttk(level, stats, ids.slice(0, at.weapons).map((id) => ({ id, level: at.level })), eliteAt(at.minute), at.minute, true),
            });
        }
      }
      // @ts-expect-error módulo de Node solo disponible al ejecutar el estudio
      (await import('node:fs')).writeFileSync(EARLY_OUT, JSON.stringify(out, null, 1));
    },
    3_600_000,
  );
});
