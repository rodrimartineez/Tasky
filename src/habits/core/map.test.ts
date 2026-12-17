import { describe, expect, it } from 'vitest';
import type { BeastChoice } from './beast';
import { emptyHabitsData } from './data';
import type { Economy } from './economy';
import { ensureProfile } from './habits';
import {
  FINAL_BOSS,
  isBossDepth,
  isSpecialDepth,
  mapOf,
  nodeCost,
  setActiveWorld,
  worldsFor,
} from './map';

const SINCE = '2026-12-01';
const data = ensureProfile(emptyHabitsData(), 'UTC', SINCE);
const choice: BeastChoice = { egg: 'fire', name: 'Foxy', share: 1, since: SINCE, shown: 'fire', names: {}, switches: [] };
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;
const at = (n: number, h = 12) => `${day(n)}T${String(h).padStart(2, '0')}:00:00.000Z`;
/** Victoria en el nivel `level` del escenario `stage`, el día `n`, con `steps` pasos ya hechos ese día. */
const win = (stage: string, level: number, n: number, steps: number, h = 12) => ({ stage, level, startedAt: at(n, h), steps, result: { won: true } });
const eco = (steps: [number, number][], runs: ReturnType<typeof win>[] = []) =>
  ({ steps: new Map(steps.map(([n, s]) => [day(n), s])), runs }) as unknown as Economy;

describe('los seis mundos', () => {
  it('seis mundos, empezando por el del huevo elegido, cada uno con su escenario', () => {
    const worlds = worldsFor('water');
    expect(worlds.map((w) => w.egg)).toEqual(['water', 'fire', 'electric', 'stone', 'plant', 'wind']);
    expect(worlds[0].stage).toBe('w_water');
  });

  it('jefe final en el 21, y santuarios en el 7 y el 14', () => {
    expect([7, 14].every(isSpecialDepth)).toBe(true);
    expect(isBossDepth(FINAL_BOSS)).toBe(true);
    expect(isBossDepth(14) || isBossDepth(28)).toBe(false);
    expect(nodeCost(0, FINAL_BOSS)).toBeGreaterThan(nodeCost(0, FINAL_BOSS + 1));
    expect(nodeCost(5, 1)).toBeGreaterThan(nodeCost(0, 1));
  });

  it('los pasos llenan el nivel siguiente y se paran ahí hasta superarlo en una partida', () => {
    const c1 = nodeCost(0, 1);
    // Los de antes de elegir el huevo no cuentan; los que sobran del nivel listo se guardan en el banco.
    let m = mapOf(eco([[0, 50_000], [2, c1 + 5_000]]), data, choice);
    expect([m.active, m.progress[0].depth, m.progress[0].toward]).toEqual([0, 0, c1]);
    // Gana el nivel 1 a mitad del día 3 (llevaba 1.000): lo de después va al nivel 2.
    m = mapOf(eco([[2, c1 + 5_000], [3, 4_000]], [win('w_fire', 1, 3, 1_000)]), data, choice);
    expect([m.progress[0].depth, m.progress[0].toward]).toEqual([1, nodeCost(0, 2)]);
    // Una victoria que no es del nivel siguiente no cuenta.
    m = mapOf(eco([[2, c1]], [win('w_fire', 2, 3, 0)]), data, choice);
    expect(m.progress[0].depth).toBe(0);
  });

  it('el jefe final abre el mundo siguiente y su huevo; los niveles después del 21 se ignoran', () => {
    const runs = Array.from({ length: FINAL_BOSS + 2 }, (_, i) => ({ ...win('w_fire', i + 1, 2, 0), startedAt: `${day(2)}T00:00:${String(i).padStart(2, '0')}.000Z` }));
    const m = mapOf(eco([], runs), data, choice);
    expect([m.unlocked, m.eggs, m.progress[0].depth]).toEqual([2, ['water'], FINAL_BOSS]);
  });

  it('los pasos solo avanzan en el mundo activo; un cambio a mitad de día reparte los de ese día', () => {
    let d = setActiveWorld(data, 1, 1_000, at(3, 14));
    // Cambiar a un mundo cerrado no cuenta.
    d = setActiveWorld(d, 4, 0, at(2));
    const m = mapOf(eco([[3, 5_000], [4, 2_000]]), d, choice, { extra: [0, 0, 0, 0, 0, 0], beaten: [0, 0, 0, 0, 0, 0], unlocked: 2 });
    expect(m.active).toBe(1);
    expect([m.progress[0].toward, m.progress[1].toward]).toEqual([1_000, nodeCost(1, 1)]);
    expect(m.stage).toBe('w_water');
  });

  it('el modo desarrollador abre mundos, supera niveles y suma pasos', () => {
    const m = mapOf(eco([]), data, choice, { extra: [0, 0, 0, 500, 0, 0], beaten: [0, 0, 0, 2, 0, 0], unlocked: 6 });
    expect([m.unlocked, m.progress[3].depth, m.progress[3].toward]).toEqual([6, 2, 500]);
  });

});
