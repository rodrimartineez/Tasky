import { useEffect, useState } from 'react';
import { today as getToday } from '../../core/clock';
import type { LocalDate } from '../../core/model';

/** Día actual que se renueva solo al pasar la medianoche (y al volver a la app), para que «Hoy» no se quede en ayer. */
export function useToday(): LocalDate {
  const [day, setDay] = useState(getToday);
  useEffect(() => {
    const refresh = () => setDay(getToday());
    const timer = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return day;
}
