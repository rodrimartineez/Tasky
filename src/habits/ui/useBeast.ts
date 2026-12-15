import { useMemo } from 'react';
import { beastChoiceOf, beastOf, GOAL_SHARE } from '../core/beast';
import { useHabits } from '../state/store';

/** Partes de los hábitos diarios que puede pedir el reto de la mascota. */
export const GOAL_SHARES = [0.5, 0.6, 0.75, 1];

/** Bestia elegida (null = aún sin huevo) y su estado de hoy, contado desde que se eligió el huevo. */
export function useBeast() {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const choice = useMemo(() => beastChoiceOf(data), [data]);
  const share = choice?.share ?? GOAL_SHARE;
  const beast = useMemo(() => beastOf(data, today, share, choice?.since ?? null), [data, today, share, choice?.since]);
  return { choice, beast, share };
}
