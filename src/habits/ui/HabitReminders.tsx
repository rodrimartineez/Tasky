import { useState } from 'react';
import { Bell, Plus, X } from 'lucide-react';
import { Button } from '../../ui/components/Button';
import { toast } from '../../ui/components/Toaster';
import { enablePush, PUSH_HELP, usePush, usePushStatus } from '../../ui/notifications/push';
import { MAX_REMINDERS } from '../core/habits';
import { daysLabel, formatReminder, parseReminder, WEEKDAY_LETTERS } from '../core/reminders';
import type { Habit } from '../core/model';
import { useHabits } from '../state/store';
import styles from './HabitReminders.module.css';

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/**
 * Horas a las que se avisa de un hábito si aún no se ha cumplido. Las horas se sincronizan con el hábito; el aviso lo
 * envía el servidor a los dispositivos con las notificaciones activadas.
 */
export function HabitReminders({ habit }: { habit: Habit }) {
  const setReminders = useHabits((s) => s.setReminders);
  const push = usePushStatus();
  const [time, setTime] = useState('13:30');
  /** Solo en los semanales: días en que suena el aviso (vacío = todos). */
  const [days, setDays] = useState<number[]>([]);
  const reminders = habit.reminders;
  const build = habit.kind === 'build';
  const weekly = habit.period === 'weekly';
  const toggleDay = (d: number) => setDays((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d]));

  /** Activa las notificaciones del dispositivo si hace falta (desde el toque del usuario, como pide iOS). */
  const ensurePush = async () => {
    if (usePush.getState().status === 'on') return;
    try {
      if (!(await enablePush())) toast(PUSH_HELP[usePush.getState().status] ?? 'No se han activado las notificaciones.', 'error');
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const add = () => {
    if (!time) return;
    const reminder = formatReminder({ time, days: weekly ? days : [] });
    if (reminders.includes(reminder)) return toast(`Ya tienes ese aviso.`, 'error');
    try {
      setReminders(habit.id, [...reminders, reminder]);
    } catch (e) {
      return toast(e instanceof Error ? e.message : String(e), 'error');
    }
    // Sin soporte o bloqueadas, el aviso de abajo ya lo explica.
    if (usePush.getState().status === 'off') void ensurePush();
  };

  return (
    <section className={styles.section}>
      <h2 className={styles.title}>Recordatorios</h2>
      <p className={styles.hint}>
        {build
          ? weekly
            ? 'Elige la hora y los días: te avisaré esos días mientras no hayas completado la semana. Si ya está hecha, no te molesto.'
            : 'A estas horas te avisaré si aún no lo has cumplido hoy. Si ya está hecho, no te molesto.'
          : 'A estas horas te recordaré tu límite, mientras no te hayas pasado.'}
      </p>

      {reminders.length > 0 && (
        <ul className={styles.list}>
          {reminders.map((t) => {
            const r = parseReminder(t);
            return (
              <li key={t} className={styles.chip}>
                <Bell size={14} aria-hidden />
                {r.time}
                {r.days.length > 0 && <span className={styles.chipDays}>{daysLabel(r.days)}</span>}
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Quitar el aviso de las ${r.time}${r.days.length > 0 ? ` (${daysLabel(r.days)})` : ''}`}
                  onClick={() => setReminders(habit.id, reminders.filter((other) => other !== t))}
                >
                  <X size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {reminders.length < MAX_REMINDERS && (
        <div className={styles.add}>
          {weekly && (
            <div className={styles.days} role="group" aria-label="Días del aviso">
              {WEEKDAY_LETTERS.map((letter, i) => (
                <button
                  key={letter}
                  type="button"
                  className={styles.day}
                  aria-pressed={days.includes(i + 1)}
                  aria-label={DAY_NAMES[i]}
                  onClick={() => toggleDay(i + 1)}
                >
                  {letter}
                </button>
              ))}
            </div>
          )}
          <input type="time" className={styles.time} value={time} onChange={(e) => setTime(e.target.value)} aria-label="Hora del aviso" />
          <Button icon={<Plus size={16} />} onClick={add} disabled={!time}>
            Añadir aviso
          </Button>
        </div>
      )}

      {reminders.length > 0 && push !== 'on' && push !== 'checking' && (
        <p className={styles.warning}>
          {PUSH_HELP[push] ?? (
            <>
              Las notificaciones están desactivadas en este dispositivo.{' '}
              <button type="button" className={styles.link} onClick={() => void ensurePush()}>
                Activarlas
              </button>
            </>
          )}
        </p>
      )}
    </section>
  );
}
