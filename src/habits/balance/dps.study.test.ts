import { describe, it } from 'vitest';
import { ENEMY_BY_ID } from '../../game/content/enemies';
import { EVOLUTIONS } from '../../game/content/evolutions';
import { WITHERED_WOODS } from '../../game/content/stages';
import { maxLevelOf, WEAPON_BY_ID, WEAPONS } from '../../game/content/weapons';
import { spawnEnemy } from '../../game/sim/core';
import { BASE_STATS, type World } from '../../game/sim/types';
import { newWeapon, statsAt } from '../../game/sim/upgrades';
import { createWorld, step } from '../../game/sim/world';

/**
 * Estudio de daño por arma (no es un test normal). Se ejecuta con
 *   DPS_OUT=salida.json npx vitest run src/habits/balance/dps.study.test.ts
 *
 * Cada arma al nivel máximo y cada evolución, sola y con las estadísticas base, ataca 30 s a blancos de vida infinita,
 * con el jugador quieto y caminando en círculo (los blancos lo siguen): uno solo (como un jefe) y un grupo de 24 repartidos alrededor (de 25 a 144 px) (como una horda). Anota el daño por segundo.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const OUT = env.DPS_OUT;
const SECONDS = 30;

function measure(id: string, crowd: boolean, moving: boolean): number {
  const w: World = createWorld({ seed: 7, level: 1, stage: WITHERED_WOODS, stats: { ...BASE_STATS, maxHp: 1e9 }, startingWeapon: 'spark', sprite: 'hero' });
  const ws = newWeapon(id);
  ws.level = maxLevelOf(id);
  ws.stats = statsAt(WEAPON_BY_ID.get(id)!, ws.level);
  w.player.weapons = [ws];
  const slime = ENEMY_BY_ID.get('slime')!;
  const spots = crowd
    ? Array.from({ length: 24 }, (_, i) => {
        const a = i * 2.4;
        const d = 25 + (i % 8) * 17;
        return [Math.cos(a) * d, Math.sin(a) * d];
      })
    : [[50, 0]];
  const targets = spots.map(([dx, dy]) => {
    const e = spawnEnemy(w, slime, w.player.x + dx, w.player.y + dy);
    e.hp = e.maxHp = 1e12;
    e.speed = 0;
    return e;
  });
  for (let i = 0; i < SECONDS * 60; i++) {
    // En movimiento, el jugador camina en círculo y los blancos lo siguen: cuentan las armas de rastro y sembrado.
    step(w, 1 / 60, moving ? Math.cos(i / 90) : 0, moving ? Math.sin(i / 90) : 0);
    w.enemies = w.enemies.filter((e) => targets.includes(e));
    for (const e of targets) {
      e.x = w.player.x + (spots[targets.indexOf(e)][0] as number);
      e.y = w.player.y + (spots[targets.indexOf(e)][1] as number);
    }
    w.player.hp = w.player.stats.maxHp;
    if (w.phase === 'levelup') w.phase = 'playing';
    w.pendingLevels = 0;
  }
  return targets.reduce((sum, e) => sum + (e.maxHp - e.hp), 0) / SECONDS;
}

describe.skipIf(!OUT)('daño por arma', () => {
  it(
    'mide cada arma y evolución',
    async () => {
      const row = (id: string, name: string, evolved: boolean) => ({
        id,
        name,
        evolved,
        single: measure(id, false, false),
        crowd: measure(id, true, false),
        movingSingle: measure(id, false, true),
        movingCrowd: measure(id, true, true),
      });
      const rows = [...WEAPONS.map((def) => row(def.id, def.name, false)), ...EVOLUTIONS.map((evo) => row(evo.def.id, evo.def.name, true))];
      // @ts-expect-error módulo de Node solo disponible al ejecutar el estudio
      (await import('node:fs')).writeFileSync(OUT, JSON.stringify(rows, null, 1));
    },
    3_600_000,
  );
});
