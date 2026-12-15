import { describe, expect, it } from 'vitest';
import type { BeastChoice } from './beast';
import { emptyHabitsData } from './data';
import type { Economy, RunRecord } from './economy';
import { ensureProfile } from './habits';
import { chooseRoute, lanesAt, MAP_NODES, mapOf, nextLanes, nodeCost, routeChoicesOf, routeOf, WORLD_NODES, worldsFor, ZONE_NODES } from './map';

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
const upTo = (to: number) => Array.from({ length: to }, (_, i) => nodeCost(i + 1)).reduce((a, b) => a + b, 0);

describe('mapa por pasos', () => {
  it('cada mundo va de 2.000 + 1.000 por mundo a 10.000 más, y la bruma sigue subiendo', () => {
    expect([nodeCost(0), nodeCost(WORLD_NODES - 1), nodeCost(WORLD_NODES)]).toEqual([2_000, 12_000, 3_000]);
    expect(nodeCost(MAP_NODES + 1)).toBeGreaterThan(nodeCost(MAP_NODES));
  });

  it('un mundo por huevo, empezando por el elegido, y la bruma al final', () => {
    const worlds = worldsFor('water');
    expect(worlds.map((w) => w.egg)).toEqual(['water', 'fire', 'electric', 'light', 'shadow', null]);
    expect(worlds[0].stages[0]).toBe('withered_woods');
  });

  it('los pasos de antes de elegir el huevo no cuentan', () => {
    const m = mapOf(eco([[0, 50_000], [2, 2_500]]), data, choice);
    expect([m.walked, m.node, m.toward]).toEqual([2_500, 1, 2_500 - nodeCost(1)]);
    expect(mapOf(eco([[2, 50_000]]), data, null).node).toBe(0);
  });

  it('el jefe para a la bestia hasta ganarle una partida en su zona; entonces gasta los pasos guardados', () => {
    const boss = ZONE_NODES - 1;
    const steps: [number, number][] = [[2, upTo(boss) + 10_000]];
    let m = mapOf(eco(steps), data, choice);
    expect([m.node, m.atBoss, m.stage]).toEqual([boss, true, 'withered_woods']);
    // Ganar en otra zona no vale.
    expect(mapOf(eco(steps, [won(3, 'gloom_bog')]), data, choice).atBoss).toBe(true);
    m = mapOf(eco(steps, [won(3, 'withered_woods')]), data, choice);
    expect([m.atBoss, m.bossesBeaten, m.zone, m.stage]).toEqual([false, 1, 1, 'gloom_bog']);
    expect(m.node).toBeGreaterThan(boss);
  });

  it('el guardián de cada mundo abre el siguiente y da su huevo', () => {
    const m = mapOf(eco([[2, upTo(WORLD_NODES + 2)]]), data, choice, { steps: 0, bosses: true });
    expect([m.world, m.node, m.eggs]).toEqual([1, WORLD_NODES + 2, ['water']]);
  });

  it('los caminos se abren y se juntan ante cada jefe, y se sigue el elegido', () => {
    for (let k = 0; k < WORLD_NODES; k += ZONE_NODES) expect([lanesAt(0, k), lanesAt(0, k + ZONE_NODES - 1)]).toEqual([1, 1]);
    for (let k = 0; k < WORLD_NODES - 1; k++)
      for (let l = 0; l < lanesAt(2, k); l++) expect(nextLanes(2, k, l).length, `${k}:${l}`).toBeGreaterThan(0);
    const fork = Array.from({ length: 9 }, (_, k) => k).find((k) => nextLanes(0, k, routeOf(0, k, new Map())[k]).length > 1)!;
    const options = nextLanes(0, fork, routeOf(0, fork, new Map())[fork]);
    const d = chooseRoute(data, 0, fork + 1, options.at(-1)!, '2026-12-02T10:00:00.000Z');
    expect(routeOf(0, fork + 1, routeChoicesOf(d))[fork + 1]).toBe(options.at(-1));
  });
});
