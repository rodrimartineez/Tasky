import { useState } from 'react';
import { GOAL_SHARE } from '../core/beast';

/** Partes de los hábitos diarios que puede pedir el reto de la mascota. */
export const GOAL_SHARES = [0.5, 0.6, 0.75, 1];
const KEY = 'tasky-beast-goal-share';

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return GOAL_SHARES.includes(v) ? v : GOAL_SHARE;
  } catch {
    return GOAL_SHARE;
  }
}

/**
 * Exigencia del reto diario, recordada en este dispositivo. Pendiente: guardarla en el perfil (habit_profile) para
 * que se sincronice, cuando se añada la columna en Supabase.
 */
export function useGoalShare(): [number, (share: number) => void] {
  const [share, setShare] = useState(read);
  return [
    share,
    (s) => {
      try {
        localStorage.setItem(KEY, String(s));
      } catch {
        /* sin almacenamiento: dura hasta recargar */
      }
      setShare(s);
    },
  ];
}
