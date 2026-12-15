import { useMemo } from 'react';
import { mapOf } from '../core/map';
import { GAME_BUILD } from '../core/release';
import { useEconomy, useHabits } from '../state/store';
import { useBeast } from './useBeast';

/** Dónde está la bestia en el mapa (con las ayudas del modo desarrollador, si está activo). */
export function useMap() {
  const eco = useEconomy();
  const data = useHabits((s) => s.data);
  const cheat = useHabits((s) => (GAME_BUILD.devTools && s.testMode ? s.devMap : null));
  const { choice } = useBeast();
  return useMemo(() => mapOf(eco, data, choice, cheat), [eco, data, choice, cheat]);
}
