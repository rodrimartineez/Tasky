import type { CSSProperties } from 'react';
import { Target } from 'lucide-react';
import { dailyProgress, isDoneOn } from '../../core/daily';
import { addDays, daysBetween } from '../../core/dueDates';
import type { LocalDate, Task } from '../../core/model';
import { useTasky } from '../../state/store';
import { dayLabel } from './schedule';
import styles from './daily.module.css';

/** Días de historial que se dibujan como máximo en el registro. */
const MAX_HISTORY = 120;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const dayFmt = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «3 de 14 días · faltan 11», «Empieza mañana · 14 días» o «14 de 14 días». Null si no es diaria. */
export function dailySummary(task: Task, today: LocalDate): string | null {
  const p = dailyProgress(task, today);
  if (!p || !task.dailyStart) return null;
  if (task.dailyStart > today) return `Empieza ${dayLabel(task.dailyStart, today).toLowerCase()} · ${plural(p.goal, 'día', 'días')}`;
  return `${p.done} de ${plural(p.goal, 'día', 'días')}${p.remaining > 0 ? ` · ${p.remaining === 1 ? 'falta 1' : `faltan ${p.remaining}`}` : ''}`;
}

/** Distintivo compacto de una tarea diaria: días hechos sobre el objetivo y una barrita de progreso. */
export function DailyBadge({ task, today, muted }: { task: Task; today: LocalDate; muted?: boolean }) {
  const p = dailyProgress(task, today);
  if (!p || !task.dailyStart) return null;
  const doneToday = isDoneOn(task, today);
  const upcoming = task.dailyStart > today;
  const state = muted ? styles.muted : doneToday ? styles.doneToday : upcoming ? styles.muted : styles.pending;
  const title = `Tarea diaria: ${dailySummary(task, today)}${doneToday ? ' · hecha hoy' : ''}`;
  return (
    <span className={`${styles.badge} ${state}`} title={title} style={{ '--progress': p.done / p.goal } as CSSProperties}>
      <Target />
      {upcoming ? dayLabel(task.dailyStart, today) : `${p.done}/${p.goal}`}
      <span className={styles.bar} aria-hidden />
    </span>
  );
}

/**
 * Registro de una tarea diaria: un cuadro por día desde que empezó (hecho, sin hacer u hoy) y los que faltan para
 * llegar al objetivo. Tocar un día pasado (o hoy) lo marca o desmarca, por si se olvidó apuntarlo.
 */
export function DailyTracker({ task, today }: { task: Task; today: LocalDate }) {
  const setDailyDay = useTasky((s) => s.setDailyDay);
  const p = dailyProgress(task, today);
  if (!p || !task.dailyStart) return null;
  const elapsed = task.dailyStart > today ? 0 : daysBetween(task.dailyStart, today) + 1;
  const shown = Math.min(elapsed, MAX_HISTORY);
  const past = Array.from({ length: shown }, (_, i) => addDays(today, i - shown + 1));
  const todayPending = elapsed > 0 && !isDoneOn(task, today);
  const upcoming = Math.max(0, p.remaining - (todayPending ? 1 : 0));

  return (
    <div className={styles.tracker}>
      <div className={styles.cells} role="group" aria-label="Días de la tarea diaria">
        {past.map((day) => {
          const done = isDoneOn(task, day);
          const isToday = day === today;
          return (
            <button
              key={day}
              type="button"
              className={`${styles.cell} ${done ? styles.cellDone : isToday ? styles.cellToday : styles.cellMissed}`}
              aria-pressed={done}
              aria-label={`${dayFmt.format(new Date(`${day}T00:00:00Z`))}: ${done ? 'hecha' : 'sin hacer'}`}
              title={`${dayLabel(day, today)} · ${done ? 'Hecha (tocar para desmarcar)' : 'Sin hacer (tocar para marcar)'}`}
              onClick={() => setDailyDay(task.id, !done, day)}
            />
          );
        })}
        {Array.from({ length: upcoming }, (_, i) => (
          <span key={i} className={`${styles.cell} ${styles.cellUpcoming}`} aria-hidden />
        ))}
      </div>
      <p className={styles.legend}>
        {p.missed > 0 ? `${plural(p.missed, 'día', 'días')} sin hacer: no pasa nada, ` : 'Si algún día no la haces no pasa nada: '}
        se completa al llegar a {plural(p.goal, 'día', 'días')} hechos.
        {elapsed > shown && ` Se muestran los últimos ${MAX_HISTORY} días.`}
      </p>
    </div>
  );
}
