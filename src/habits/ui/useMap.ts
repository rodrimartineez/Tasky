import { useMemo } from 'react';
import { EGG_INFO, EGG_KINDS, type EggKind } from '../core/beast';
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

/**
 * Bestias que se pueden mostrar: la del huevo elegido y las de los huevos encontrados al abrir mundos (en el modo
 * desarrollador, todas). `egg` y `name`: la que se muestra ahora.
 */
export function useBeasts() {
  const { choice } = useBeast();
  const { eggs } = useMap();
  const dev = useHabits((s) => GAME_BUILD.devTools && s.testMode);
  return useMemo(() => {
    if (!choice) return { owned: [] as EggKind[], egg: undefined, name: '' };
    const owned: EggKind[] = dev ? [choice.egg, ...EGG_KINDS.filter((k) => k !== choice.egg)] : [choice.egg, ...eggs];
    const egg = owned.includes(choice.shown) ? choice.shown : choice.egg;
    return { owned, egg, name: nameOf(choice, egg) };
  }, [choice, eggs, dev]);
}

export const nameOf = (choice: { egg: EggKind; name: string; names: Partial<Record<EggKind, string>> }, egg: EggKind) =>
  egg === choice.egg ? choice.name : (choice.names[egg] ?? EGG_INFO[egg].name);
