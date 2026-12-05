import { describe, it } from 'vitest';
import { WITHERED_WOODS } from '../../game/content/stages';
import { withUpgrades } from '../../game/content/upgrades';
import { botPlay } from '../../game/sim/bot';
import { BASE_STATS, RUN_SECONDS } from '../../game/sim/types';
import { createWorld } from '../../game/sim/world';
import { PROFILES, simulateEconomy } from './economy';

/**
 * Estudio de la progresión dentro de un nivel. No es un test normal. Se ejecuta con
 *   PROG_OUT=salida.md npx vitest run src/habits/balance/progression.study.test.ts
 *
 * Para cada nivel L juega con las mejoras que tiene el perfil de referencia en su día L (el ritmo previsto: un nivel
 * al día) y mide, minuto real a minuto real, la vida y el daño de los enemigos normales frente al daño del jugador:
 * DPS, vida media de los normales al aparecer, segundos que tarda en morir un normal, bajas y vida perdida.
 */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const OUT = env.PROG_OUT;
const LEVELS = (env.PROG_LEVELS ?? '1,10,30').split(',').map(Number);
const SEEDS = Number(env.PROG_SEEDS ?? 3);

const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : 0);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const f = (x: number, d = 0) => x.toFixed(d);

describe.skipIf(!OUT)('progresión dentro del nivel', () => {
  it('vida y daño de los enemigos frente al jugador, minuto a minuto', async () => {
    // @ts-expect-error módulo de Node solo disponible al ejecutar el estudio
    const fs = await import('node:fs');
    const days = simulateEconomy(PROFILES[0], Math.max(...LEVELS), 7);
    const lines: string[] = [];
    for (const level of LEVELS) {
      const stats = withUpgrades(BASE_STATS, days[level - 1].levels);
      const rows: Record<number, { dps: number[]; hp: number[]; dmg: number[]; life: number[]; kills: number[]; alive: number[]; lost: number[]; lvl: number[]; boss: number[]; dead: number }> = {};
      for (let m = 1; m <= 15; m++) rows[m] = { dps: [], hp: [], dmg: [], life: [], kills: [], alive: [], lost: [], lvl: [], boss: [], dead: 0 };
      for (let seed = 1; seed <= SEEDS; seed++) {
        const w = createWorld({ seed: seed * 313 + level, stage: WITHERED_WOODS, stats, startingWeapon: 'spark', sprite: 'hero', level });
        const born = new Map<number, number>();
        const dead = () => w.phase === 'dead';
        const dealt = () => w.player.weapons.reduce((s, x) => s + x.dealt, 0);
        for (let m = 1; m <= RUN_SECONDS / 60; m++) {
          const row = rows[m];
          if (dead()) {
            row.dead++;
            continue;
          }
          const d0 = dealt();
          const k0 = w.kills;
          const hp: number[] = [];
          const dmg: number[] = [];
          let lost = 0;
          let alive = 0;
          let boss = 0;
          for (let s = 0; s < 60 && !dead(); s++) {
            const before = w.player.hp;
            botPlay(w, 1);
            lost += Math.max(0, before - w.player.hp);
            const seen = new Set<number>();
            for (const e of w.enemies) {
              if (e.elite || e.def.ai === 'boss' || e.def.ai === 'reaper') continue;
              seen.add(e.uid);
              if (!born.has(e.uid)) {
                born.set(e.uid, w.time);
                hp.push(e.maxHp);
                dmg.push(e.damage);
              }
            }
            for (const [uid, t] of born) {
              if (!seen.has(uid)) {
                row.life.push(w.time - t);
                born.delete(uid);
              }
            }
            alive += w.enemies.length;
            boss += w.enemies.filter((e) => e.def.ai === 'boss' && !e.dead).length;
          }
          row.dps.push((dealt() - d0) / 60);
          row.kills.push(w.kills - k0);
          row.hp.push(avg(hp));
          row.dmg.push(avg(dmg));
          row.alive.push(alive / 60);
          row.lost.push((lost / w.player.stats.maxHp) * 100);
          row.lvl.push(w.player.level);
          row.boss.push(boss / 60);
          if (dead()) row.dead++;
        }
      }
      lines.push(
        `### Nivel ${level} (mejoras del día ${level})`,
        '',
        '| Min | Nivel pj | DPS jugador | Vida media normal | Daño medio normal | Seg. en morir (mediana) | Bajas/min | En pantalla | Vida perdida % | Jefes vivos | Muertes |',
        '|---|---|---|---|---|---|---|---|---|---|---|',
      );
      for (let m = 1; m <= 15; m++) {
        const r = rows[m];
        lines.push(
          `| ${m} | ${f(avg(r.lvl))} | ${f(avg(r.dps))} | ${f(avg(r.hp))} | ${f(avg(r.dmg), 1)} | ${f(median(r.life), 1)} | ${f(avg(r.kills))} | ${f(avg(r.alive))} | ${f(avg(r.lost))} | ${f(avg(r.boss), 1)} | ${r.dead}/${SEEDS} |`,
        );
      }
      lines.push('');
    }
    fs.writeFileSync(OUT, lines.join('\n') + '\n');
  }, 3_600_000);
});
