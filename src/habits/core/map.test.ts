import { describe, expect, it } from 'vitest';
import type { BeastChoice } from './beast';
import { emptyHabitsData } from './data';
import type { Economy, RunRecord } from './economy';
import { ensureProfile } from './habits';
import { bossEggs, MAP_TILES, mapOf, tileCost, ZONE_TILES } from './map';

const SINCE = '2026-12-01';
const data = ensureProfile(emptyHabitsData(), 'UTC', SINCE);
const choice: BeastChoice = { egg: 'fire', name: 'Foxy', share: 1, since: SINCE };
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const won = (n: number, stage: string): RunRecord => ({
  attempt: n,
  level: 1,
  mods: { infinite: false, mirror: false },
  character: 'wanderer',
  stage,
  arcana: [],
  startedAt: `${day(n)}T12:00:00.000Z`,
  result: { gold: 0, time: 900, kills: 0, won: true, xpLevel: 1 },
});
const eco = (steps: [number, number][], runs: RunRecord[] = []) =>
  ({ steps: new Map(steps.map(([n, s]) => [day(n), s])), runs }) as unknown as Economy;
/** Pasos justos para llegar a la casilla `to` desde la 0. */
const upTo = (to: number) => Array.from({ length: to }, (_, i) => tileCost(i + 1)).reduce((a, b) => a + b, 0);

describe('mapa por pasos', () => {
  it('las casillas cuestan de 2.000 a 12.000 pasos y la bruma sigue subiendo', () => {
    expect(tileCost(0)).toBe(2_000);
    expect(tileCost(MAP_TILES - 1)).toBe(12_000);
    expect(tileCost(MAP_TILES + 1)).toBeGreaterThan(tileCost(MAP_TILES));
  });

  it('los pasos de antes de elegir el huevo no cuentan', () => {
    const m = mapOf(eco([[0, 50_000], [2, 2_500]]), data, choice);
    expect([m.walked, m.tile, m.toward]).toEqual([2_500, 1, 2_500 - tileCost(1)]);
    expect(mapOf(eco([[2, 50_000]]), data, null).tile).toBe(0);
  });

  it('el jefe para a la bestia hasta ganarle una partida en su zona; entonces gasta los pasos guardados', () => {
    const boss = ZONE_TILES - 1;
    const steps: [number, number][] = [[2, upTo(boss) + 10_000]];
    let m = mapOf(eco(steps), data, choice);
    expect([m.tile, m.atBoss, m.stage]).toEqual([boss, true, 'withered_woods']);
    // Ganar en otra zona no vale.
    expect(mapOf(eco(steps, [won(3, 'gloom_bog')]), data, choice).atBoss).toBe(true);
    m = mapOf(eco(steps, [won(3, 'withered_woods')]), data, choice);
    expect([m.atBoss, m.bossesBeaten, m.stage, m.eggs]).toEqual([false, 1, 'gloom_bog', ['water']]);
    expect(m.tile).toBeGreaterThan(boss);
  });

  it('los jefes guardan los huevos que no se eligieron', () => {
    expect(bossEggs('water')).toEqual(['fire', 'electric', 'light', 'shadow']);
  });
});
