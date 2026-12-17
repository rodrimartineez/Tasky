import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ellipsis, Pencil, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../ui/components/ConfirmDialog';
import { Menu, type MenuItem } from '../../ui/components/Menu';
import type { PeriodResult } from '../core/habits';
import { periodStart } from '../core/periods';
import { SHIELD_EVERY } from '../core/rewards';
import { useGoBack } from '../../ui/app/backNavigation';
import { useHabits } from '../state/store';
import { HabitCard } from './HabitCard';
import { HistoryCalendar } from './habit/HistoryCalendar';
import { HabitFormDialog } from './HabitFormDialog';
import { HabitReminders } from './HabitReminders';
import { FlameIcon, ShieldIcon, SwordIcon } from './icons';
import { useHabitViews, withUnit } from './view';
import styles from './HabitPage.module.css';

export function HabitPage() {
  const { habitId } = useParams();
  const navigate = useNavigate();
  const goBack = useGoBack();
  const view = useHabitViews().find((v) => v.habit.id === habitId);
  const today = useHabits((s) => s.today);
  const deleteHabit = useHabits((s) => s.deleteHabit);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!view) return <Navigate to="/habits" replace />;
  const { habit, results, streak, best, target, shield, charge } = view;
  const build = habit.kind === 'build';
  const archived = habit.archivedAt !== null;
  const closed = results.filter((r) => r.closed);
  const metCount = closed.filter((r) => r.met).length;
  const unitWord = habit.period === 'daily' ? 'días' : 'semanas';

  const items: MenuItem[] = [
    { label: 'Editar', icon: <Pencil />, onSelect: () => setEditing(true) },
    { label: 'Eliminar', icon: <Trash2 />, danger: true, onSelect: () => setConfirmDelete(true) },
  ];

  return (
    <div className={`${styles.page} ${build ? styles.build : styles.reduce}`}>
      <div className={styles.top}>
        <Link
          to="/habits"
          className={styles.back}
          onClick={(e) => {
            e.preventDefault();
            goBack('/habits');
          }}
        >
          <ArrowLeft /> Hábitos
        </Link>
        <Menu label="Acciones del hábito" trigger={<Ellipsis />} items={items} triggerClassName={styles.menu} />
      </div>

      <header className={styles.header}>
        <span className={styles.kind}>
          {build ? <SwordIcon size={18} /> : <ShieldIcon size={18} />}
          {build ? 'Hacer más' : 'Hacer menos'} · {habit.period === 'daily' ? 'cada día' : 'cada semana'} ·{' '}
          {build ? 'objetivo' : 'límite'} {withUnit(target, habit.unit)}
        </span>
        <h1 className={styles.title}>{habit.name}</h1>
      </header>

      <HabitCard view={view} />

      <div className={styles.hero}>
        <div className={styles.ringBox} style={{ '--p': best > 0 ? Math.min(1, streak / best) : 0 } as CSSProperties}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle className={styles.ringTrack} cx="60" cy="60" r="52" />
            <circle className={styles.ringFill} cx="60" cy="60" r="52" pathLength={1} />
          </svg>
          <div className={styles.ringText}>
            <span className={styles.flame}>
              <FlameIcon size={24} />
            </span>
            <b>{streak}</b>
            <small>{streak === 1 ? unitWord.replace(/s$/, '') : unitWord}</small>
          </div>
        </div>
        <div className={styles.stats}>
          <Stat label="Mejor racha" value={best} unit={unitWord} />
          <Stat label="Cumplidos" value={metCount} unit={`de ${closed.length}`} />
          <Stat label="Éxito" value={closed.length > 0 ? Math.round((metCount / closed.length) * 100) : 0} unit="%" />
        </div>
      </div>
      {habit.period === 'daily' && !archived && (
        <p className={styles.milestone}>
          <ShieldIcon size={14} />{' '}
          {shield
            ? 'Tienes un día libre: si fallas un día, tu racha no se romperá.'
            : `Día libre en ${SHIELD_EVERY - charge} ${SHIELD_EVERY - charge === 1 ? 'día cumplido' : 'días cumplidos'} seguidos.`}
        </p>
      )}

      {!archived && <HabitReminders habit={habit} />}

      <section className={styles.historySection}>
        <h2 className={styles.sectionTitle}>Historial</h2>
        <HistoryCalendar results={results} today={today} daily={habit.period === 'daily'} build={build} />
      </section>

      <Evolution results={results} build={build} daily={habit.period === 'daily'} unit={habit.unit} />

      <HabitFormDialog open={editing} onClose={() => setEditing(false)} habit={habit} currentTarget={target} />
      <ConfirmDialog
        open={confirmDelete}
        title="Eliminar hábito"
        description={
          <>
            Se eliminará «{habit.name}» y su historial. Los puntos que ya ganaste <strong>se conservan</strong>. Si solo quieres dejarlo en
            pausa, archívalo.
          </>
        }
        confirmLabel="Eliminar"
        onConfirm={() => {
          deleteHabit(habit.id);
          navigate('/habits', { replace: true });
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}

const monthFormat = new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const MONTHS_SHOWN = 6;

/**
 * Evolución mes a mes (últimos 6 meses con datos): porcentaje de periodos cumplidos y media registrada por día o por
 * semana frente al objetivo (o al límite). Cada periodo cuenta en el mes en que empieza; solo periodos cerrados.
 */
function Evolution({ results, build, daily, unit }: { results: PeriodResult[]; build: boolean; daily: boolean; unit: string }) {
  const byMonth = new Map<string, PeriodResult[]>();
  for (const r of results) {
    if (!r.closed) continue;
    const month = periodStart(r.key).slice(0, 7);
    byMonth.set(month, [...(byMonth.get(month) ?? []), r]);
  }
  const months = [...byMonth.entries()].slice(-MONTHS_SHOWN);
  if (months.length === 0) return null;
  const per = daily ? 'día' : 'semana';
  return (
    <section className={styles.historySection}>
      <h2 className={styles.sectionTitle}>Evolución</h2>
      <ul className={styles.evolution}>
        {months.map(([month, list]) => {
          const met = list.filter((r) => r.met).length;
          const share = met / list.length;
          const average = list.reduce((sum, r) => sum + r.amount, 0) / list.length;
          const target = list[list.length - 1].target;
          return (
            <li key={month}>
              <span className={styles.evoMonth}>{monthFormat.format(new Date(`${month}-15T12:00:00Z`))}</span>
              <span className={styles.evoBar} aria-hidden>
                <span style={{ width: `${share * 100}%` }} />
              </span>
              <span className={styles.evoText}>
                <b>{Math.round(share * 100)} %</b> cumplido · media {average.toLocaleString('es-ES', { maximumFractionDigits: 1 })}
                {unit ? ` ${unit}` : ''} por {per} ({build ? 'objetivo' : 'límite'} {target.toLocaleString('es-ES')})
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Stat({ label, value, unit }: { label: string; value: number; unit: ReactNode }) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={styles.statValue}>
        {value}
        <small>{unit}</small>
      </span>
    </div>
  );
}
