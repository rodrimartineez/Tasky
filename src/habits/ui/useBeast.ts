import { useMemo } from 'react';
import { beastChoiceOf, beastOf, GOAL_SHARE, ladderOf } from '../core/beast';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';

/**
 * Bestia elegida (null = aún sin huevo) y su estado de hoy, contado desde que se eligió el huevo. El reto siempre es
 * Normal (GOAL_SHARE = 60 %). `beast` lleva el crecimiento simulado del modo desarrollador, si lo hay; `real`, siempre el real.
 */
export function useBeast() {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const choice = useMemo(() => beastChoiceOf(data), [data]);
  const real = useMemo(() => beastOf(data, today, GOAL_SHARE, choice?.since ?? null, choice ?? undefined), [data, today, choice]);
  const sim = useHabits((s) => (GAME_BUILD.devTools && s.testMode ? s.devGrowth : null));
  const beast = useMemo(() => (sim === null ? real : { ...real, ...ladderOf(sim) }), [real, sim]);
  return { choice, beast, real, sim };
}
