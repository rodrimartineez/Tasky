import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { Smartphone, SlidersHorizontal, Timer } from 'lucide-react';
import { Button } from '../../ui/components/Button';
import { Dialog } from '../../ui/components/Dialog';
import { TextField } from '../../ui/components/Field';
import { toast } from '../../ui/components/Toaster';
import formStyles from '../../ui/components/Form.module.css';
import { formatMinutes, lastScreenUpdate, SCREEN_HABIT_ID, SCREEN_REWARD_POINTS } from '../core/screenTime';
import { useHabits } from '../state/store';
import { FlameIcon } from './icons';
import type { HabitView } from './view';
import styles from './ScreenTimeCard.module.css';

const MINUTE = 60_000;

/** «hace 3 min», «hace 2 h». */
function ago(iso: string, nowMs: number): string {
  const min = Math.max(0, Math.round((nowMs - Date.parse(iso)) / MINUTE));
  if (min < 1) return 'ahora mismo';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`;
}

/** Re-pinta cada minuto para que «actualizado hace…» no se quede viejo. */
function useNow(): number {
  const [nowMs, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(id);
  }, []);
  return nowMs;
}

/**
 * Hábito especial de tiempo de uso del móvil: siempre el primero y separado de los normales. El tiempo llega solo
 * (Atajo de iOS, ver ATAJO_TIEMPO_USO_IOS.md) y el día se comprueba automáticamente al cerrarse.
 */
export function ScreenTimeCard({ view, linked = true }: { view: HabitView; linked?: boolean }) {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const nowMs = useNow();
  const [editing, setEditing] = useState<'limit' | 'total' | null>(null);
  const { habit, amount, target, over, streak, results } = view;
  const todayResult = results.find((r) => r.key === today);
  const hasData = useHabits((s) => s.data.ledger.some((e) => e.kind === 'screen_time' && e.period === today));
  const last = lastScreenUpdate(data);
  const fill = Math.min(1, amount / target);
  const exceeded = over > 0;

  const status = !hasData
    ? 'Sin datos de hoy todavía'
    : exceeded
      ? `Límite superado por ${formatMinutes(over)}`
      : `Te quedan ${formatMinutes(target - amount)}`;

  const body = (
    <>
      <div className={styles.titleRow}>
        <Smartphone className={styles.icon} aria-hidden />
        <h3 className={styles.name}>{habit.name}</h3>
        {streak > 0 && (
          <span className={styles.streak} title={`Racha: ${streak} días`}>
            <FlameIcon /> {streak}
          </span>
        )}
      </div>
      <p className={styles.amount}>
        <strong>{formatMinutes(amount)}</strong> <span>de {formatMinutes(target)}</span>
      </p>
      <div className={styles.bar} aria-hidden="true">
        <span className={styles.barFill} />
      </div>
      <p className={styles.status}>{status}</p>
      <p className={styles.meta}>
        {exceeded
          ? 'Hoy ya no hay recompensa.'
          : `Si no lo superas: +1 intento y +${String(SCREEN_REWARD_POINTS).replace(/\B(?=(\d{3})+$)/g, '.')} puntos al cerrar el día.`}{' '}
        {last ? `Actualizado ${ago(last, nowMs)}.` : 'Configura el Atajo de iOS para empezar a medirlo.'}
      </p>
    </>
  );

  return (
    <article
      className={`${styles.card} ${exceeded ? styles.over : ''} ${todayResult?.met && hasData ? styles.ok : ''}`}
      style={{ '--fill': fill } as CSSProperties}
    >
      {linked ? (
        <Link to={`/habits/habit/${habit.id}`} className={styles.main}>
          {body}
        </Link>
      ) : (
        <div className={styles.main}>{body}</div>
      )}
      <div className={styles.actions}>
        <Button icon={<SlidersHorizontal />} onClick={() => setEditing('limit')}>
          Límite
        </Button>
        <Button variant="ghost" icon={<Timer />} onClick={() => setEditing('total')}>
          Corregir hoy
        </Button>
      </div>
      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'total' ? 'Corregir el tiempo de hoy' : 'Límite de uso diario'}
      >
        {editing && <TimeForm mode={editing} initial={editing === 'limit' ? target : amount} onDone={() => setEditing(null)} />}
      </Dialog>
    </article>
  );
}

function TimeForm({ mode, initial, onDone }: { mode: 'limit' | 'total'; initial: number; onDone: () => void }) {
  const [hours, setHours] = useState(String(Math.floor(initial / 60)));
  const [minutes, setMinutes] = useState(String(Math.round(initial % 60)));
  const updateHabit = useHabits((s) => s.updateHabit);
  const setScreenTotal = useHabits((s) => s.setScreenTotal);

  const h = Number(hours || 0);
  const m = Number(minutes || 0);
  const total = h * 60 + m;
  const valid = Number.isInteger(h) && Number.isInteger(m) && h >= 0 && m >= 0 && m < 60 && total <= 24 * 60 && (mode === 'total' || total > 0);

  const submit = () => {
    if (!valid) return;
    try {
      if (mode === 'limit') updateHabit(SCREEN_HABIT_ID, { target: total });
      else setScreenTotal(total);
      onDone();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'No se pudo guardar.', 'error');
    }
  };

  return (
    <form
      className={formStyles.form}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className={styles.timeFields}>
        <TextField label="Horas" type="number" inputMode="numeric" min={0} max={24} value={hours} onChange={(e) => setHours(e.target.value)} data-autofocus />
        <TextField label="Minutos" type="number" inputMode="numeric" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      </div>
      <p className={styles.help}>
        {mode === 'limit'
          ? 'El nuevo límite vale desde hoy; los días anteriores conservan el suyo.'
          : 'Copia el total de Ajustes → Tiempo de uso. Sustituye lo medido hasta ahora; las sesiones que lleguen después se siguen sumando.'}
      </p>
      <div className={formStyles.footer}>
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button variant="primary" type="submit" disabled={!valid}>
          Guardar
        </Button>
      </div>
    </form>
  );
}
