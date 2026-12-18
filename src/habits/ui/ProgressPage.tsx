import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Footprints, Trophy } from 'lucide-react';
import type { PeriodResult } from '../core/habits';
import { addDays, mondayOf, periodStart } from '../core/periods';
import { useEconomy, useHabits } from '../state/store';
import { FlameIcon, ShieldIcon, SwordIcon } from './icons';
import { useBeast } from './useBeast';
import { DnaIcon } from './PixelIcons';
import { useHabitViews, type HabitView } from './view';
import styles from './ProgressPage.module.css';

const dayFormat = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const asDate = (d: string) => new Date(`${d}T12:00:00Z`);
const percent = (n: number, total: number) => (total > 0 ? `${Math.round((n / total) * 100)} %` : '—');

type Tab = 'summary' | 'history';

/** Periodos que se muestran en la tira de cada hábito: 14 días o 8 semanas. */
const STRIP = { daily: 14, weekly: 8 };

/**
 * Progreso (antes «Recompensas»): cómo van los hábitos. El resumen da lo ganado esta semana y este mes, el
 * cumplimiento de los últimos 30 días y cada hábito con su racha y sus últimos periodos (tocarlo abre su ficha con el
 * calendario y la evolución). «Pasos» guarda los pasos recibidos, día a día (mueven a la bestia por el mapa).
 */
export function ProgressPage() {
  const [tab, setTab] = useState<Tab>('summary');
  return (
    <div className={styles.page}>
      <div className={styles.tabs} role="tablist" aria-label="Secciones de progreso">
        {(
          [
            ['summary', 'Resumen'],
            ['history', 'Pasos'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`${styles.tab} ${tab === id ? styles.tabActive : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'summary' ? <Summary /> : <Movements />}
    </div>
  );
}

function Summary() {
  const today = useHabits((s) => s.today);
  const views = useHabitViews();
  const eco = useEconomy();
  const { beast } = useBeast();

  // ADN ganado esta semana y este mes (hábitos cumplidos + ADN extra por superar el reto).
  const totals = useMemo(() => {
    const weekFrom = mondayOf(today);
    const monthFrom = `${today.slice(0, 7)}-01`;
    const t = { week: 0, month: 0 };
    for (const [day, n] of eco.gains) {
      if (day >= weekFrom) t.week += n;
      if (day >= monthFrom) t.month += n;
    }
    for (const [day, n] of eco.extraDna) {
      if (day >= today) continue;
      if (day >= weekFrom) t.week += n;
      if (day >= monthFrom) t.month += n;
    }
    return t;
  }, [eco.gains, eco.extraDna, today]);

  const active = views.filter((v) => v.habit.archivedAt === null);
  // Cumplimiento de los últimos 30 días cerrados (solo diarios: los semanales se ven en su tira).
  const since = addDays(today, -30);
  const last30 = active.flatMap((v) => (v.habit.period === 'daily' ? v.results.filter((r) => r.closed && r.key >= since) : []));
  const met30 = last30.filter((r) => r.met).length;
  const bestStreak = active.reduce<HabitView | null>((best, v) => (!best || v.streak > best.streak ? v : best), null);
  const sorted = [...active].sort((a, b) => b.streak - a.streak || a.habit.name.localeCompare(b.habit.name));

  return (
    <>
      <section className={styles.summary} aria-label="Resumen">
        <div>
          <b>{beast.streak}</b>
          <span>días de racha de tu bestia</span>
          <small>mejor: {beast.best}</small>
        </div>
        <div>
          <b>
            +{totals.week} <DnaIcon size={18} />
          </b>
          <span>ADN esta semana</span>
          <small>
            +{totals.month} este mes · {eco.dnaEarned} en total
          </small>
        </div>
        <div>
          <b>{percent(met30, last30.length)}</b>
          <span>días cumplidos</span>
          <small>últimos 30 días</small>
        </div>
        <div>
          <b>{bestStreak?.streak ?? 0}</b>
          <span>mejor racha actual</span>
          <small>{bestStreak && bestStreak.streak > 0 ? bestStreak.habit.name : '—'}</small>
        </div>
      </section>

      {sorted.length === 0 ? (
        <div className={styles.empty}>
          <Trophy />
          <p>Crea tu primer hábito y aquí verás cómo evoluciona cada uno.</p>
        </div>
      ) : (
        <section className={styles.section}>
          <h2 className={styles.heading}>Tus hábitos</h2>
          <ul className={styles.habits}>
            {sorted.map((v) => (
              <HabitRow key={v.habit.id} view={v} since={since} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function HabitRow({ view, since }: { view: HabitView; since: string }) {
  const { habit, results, streak, best } = view;
  const daily = habit.period === 'daily';
  const recent = results.filter((r) => r.closed && (daily ? r.key >= since : true)).slice(daily ? 0 : -12);
  const strip: (PeriodResult | null)[] = results.slice(-STRIP[habit.period]);
  while (strip.length < STRIP[habit.period]) strip.unshift(null);
  const unit = daily ? 'días' : 'semanas';
  return (
    <li>
      <Link to={`/habits/habit/${habit.id}`} className={styles.habit}>
        <span className={`${styles.kind} ${habit.kind === 'build' ? styles.build : styles.reduce}`} aria-hidden>
          {habit.kind === 'build' ? <SwordIcon size={16} /> : <ShieldIcon size={16} />}
        </span>
        <span className={styles.habitBody}>
          <b>{habit.name}</b>
          <small>
            <FlameIcon size={12} /> {streak} {unit} · mejor {best} · {percent(recent.filter((r) => r.met).length, recent.length)} cumplido
            {daily ? ' (30 días)' : ' (12 semanas)'}
          </small>
          <span className={styles.strip} aria-label={daily ? 'Últimos 14 días' : 'Últimas 8 semanas'}>
            {strip.map((r, i) => (
              <i
                key={r?.key ?? `empty-${i}`}
                className={!r ? styles.none : r.met ? styles.met : r.frozen ? styles.frozen : !r.closed ? styles.open : r.shielded ? styles.shielded : styles.missed}
                title={r ? `${shortFormat.format(asDate(periodStart(r.key)))}: ${r.amount} de ${r.target}` : undefined}
              />
            ))}
          </span>
        </span>
        <ChevronRight className={styles.chevron} />
      </Link>
    </li>
  );
}

/** Pasos recibidos de cada día (del Atajo de iOS). Mueven a la bestia por el mapa. */
function Movements() {
  const eco = useEconomy();
  const days = useMemo(() => [...eco.steps.entries()].sort((a, b) => b[0].localeCompare(a[0])), [eco.steps]);
  const totalSteps = days.reduce((sum, [, steps]) => sum + steps, 0);

  return (
    <>
      <div className={styles.balance}>
        <Footprints size={40} />
        <div>
          <p className={styles.balanceValue}>{totalSteps.toLocaleString('es-ES')}</p>
          <p className={styles.balanceLabel}>pasos registrados · mueven a tu bestia por el mapa</p>
        </div>
      </div>

      {days.length === 0 ? (
        <div className={styles.empty}>
          <Trophy />
          <p>Aún no se han recibido pasos. Configura el Atajo de iOS (ver docs/ATAJO_PASOS_IOS.md) y ejecútalo una vez.</p>
        </div>
      ) : (
        <section className={styles.group}>
          <ul className={styles.list}>
            {days.map(([day, steps]) => (
              <li key={day} className={styles.item}>
                <span className={styles.itemName}>{dayFormat.format(asDate(day))}</span>
                <span className={styles.itemDetail}>{steps.toLocaleString('es-ES')} pasos</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
