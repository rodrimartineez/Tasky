import { useMemo } from 'react';
import { beastChoiceOf, beastOf, GOAL_SHARE, ladderOf } from '../core/beast';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';

/** Partes de los hábitos diarios que puede pedir el reto de la mascota. */
export const GOAL_SHARES = [0.5, 0.6, 0.75, 1];

/**
 * Bestia elegida (null = aún sin huevo) y su estado de hoy, contado desde que se eligió el huevo. `beast` lleva el
 * crecimiento simulado del modo desarrollador, si lo hay; `real`, siempre el de verdad.
 */
export function useBeast() {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const choice = useMemo(() => beastChoiceOf(data), [data]);
  const share = choice?.share ?? GOAL_SHARE;
  const real = useMemo(() => beastOf(data, today, share, choice?.since ?? null, choice ?? undefined), [data, today, share, choice]);
  const sim = useHabits((s) => (GAME_BUILD.devTools && s.testMode ? s.devGrowth : null));
  const beast = useMemo(() => (sim === null ? real : { ...real, ...ladderOf(sim) }), [real, sim]);
  return { choice, beast, real, share, sim };
}
