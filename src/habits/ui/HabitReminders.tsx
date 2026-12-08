import { useState } from 'react';
import { Bell, Plus, X } from 'lucide-react';
import { Button } from '../../ui/components/Button';
import { toast } from '../../ui/components/Toaster';
import { enablePush, PUSH_HELP, usePush, usePushStatus } from '../../ui/notifications/push';
import { MAX_REMINDERS } from '../core/habits';
import type { Habit } from '../core/model';
import { useHabits } from '../state/store';
import styles from './HabitReminders.module.css';

/**
 * Horas a las que se avisa de un hábito si aún no se ha cumplido. Las horas se sincronizan con el hábito; el aviso lo
 * envía el servidor a los dispositivos con las notificaciones activadas.
 */
export function HabitReminders({ habit }: { habit: Habit }) {
  const setReminders = useHabits((s) => s.setReminders);
  const push = usePushStatus();
  const [time, setTime] = useState('13:30');
  const reminders = habit.reminders;
  const build = habit.kind === 'build';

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
    if (reminders.includes(time)) return toast(`Ya tienes un aviso a las ${time}.`, 'error');
    try {
      setReminders(habit.id, [...reminders, time]);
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
          ? `A estas horas te avisaré si aún no lo has cumplido ${habit.period === 'daily' ? 'hoy' : 'esta semana'}. Si ya está hecho, no te molesto.`
          : 'A estas horas te recordaré tu límite, mientras no te hayas pasado.'}
      </p>

      {reminders.length > 0 && (
        <ul className={styles.list}>
          {reminders.map((t) => (
            <li key={t} className={styles.chip}>
              <Bell size={14} aria-hidden />
              {t}
              <button
                type="button"
                className={styles.remove}
                aria-label={`Quitar el aviso de las ${t}`}
                onClick={() => setReminders(habit.id, reminders.filter((r) => r !== t))}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {reminders.length < MAX_REMINDERS && (
        <div className={styles.add}>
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
