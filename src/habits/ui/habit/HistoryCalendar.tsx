import { useState, type CSSProperties, type TouchEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PeriodResult } from '../../core/habits';
import { addDays, periodKey, periodStart } from '../../core/periods';
import { ShieldIcon } from '../icons';
import { SnowflakeIcon } from '../PixelIcons';
import styles from './HistoryCalendar.module.css';

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const utc = (d: string) => new Date(`${d}T12:00:00Z`);
const formatDay = (d: string) => dayFormat.format(utc(d));
const monthLabel = (m: string) => {
  const t = monthName.format(utc(`${m}-15`));
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const shiftMonth = (m: string, by: number) => {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};
/** Día que mantiene la racha (cumplido, salvado por el día libre o congelado por día ocupado): se une con sus vecinos. */
const keepsStreak = (r: PeriodResult | undefined) => !!r && (r.met || r.shielded || r.frozen);

function describe(r: PeriodResult | undefined, label: string) {
  if (!r) return `${label}: sin hábito`;
  const state = r.met
    ? r.closed
      ? ' · cumplido'
      : ' · en curso (cumplido)'
    : r.frozen
      ? ' · día ocupado'
      : r.closed
        ? r.shielded
          ? ' · escudo usado'
          : ' · no cumplido'
        : ' · en curso';
  return `${label}: ${r.amount} de ${r.target}${state}`;
}

/** Historial paginado: un mes cada vez (con flechas o deslizando), con todo el recorrido del hábito disponible. */
export function HistoryCalendar({ results, today, daily, build }: { results: PeriodResult[]; today: string; daily: boolean; build: boolean }) {
  const last = today.slice(0, 7);
  const first = results.length > 0 ? periodStart(results[0].key).slice(0, 7) : last;
  const [month, setMonth] = useState(last);
  const [dir, setDir] = useState(1);
  const [touchX, setTouchX] = useState<number | null>(null);

  const go = (by: number) => {
    const next = shiftMonth(month, by);
    if (next < first || next > last) return;
    setDir(by);
    setMonth(next);
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (touchX === null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    setTouchX(null);
    if (Math.abs(dx) > 50) go(dx > 0 ? -1 : 1);
  };

  const byKey = new Map(results.map((r) => [r.key, r]));
  const inMonth = daily
    ? results.filter((r) => r.key.startsWith(month))
    : results.filter((r) => periodStart(r.key).startsWith(month));
  const met = inMonth.filter((r) => r.met).length;
  const total = daily
    ? month === last
      ? Number(today.slice(8))
      : new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
    : inMonth.length;

  return (
    <div className={`${styles.root} ${build ? styles.build : styles.reduce}`}>
      <div className={styles.head}>
        <button type="button" className={styles.nav} onClick={() => go(-1)} disabled={month <= first} aria-label="Mes anterior">
          <ChevronLeft />
        </button>
        <div className={styles.headText}>
          <b>{monthLabel(month)}</b>
          <span>
            {met}/{total} {daily ? 'días' : 'semanas'}
          </span>
        </div>
        {month !== last && (
          <button type="button" className={styles.todayBtn} onClick={() => { setDir(1); setMonth(last); }}>
            Hoy
          </button>
        )}
        <button type="button" className={styles.nav} onClick={() => go(1)} disabled={month >= last} aria-label="Mes siguiente">
          <ChevronRight />
        </button>
      </div>

      <div
        className={styles.page}
        data-dir={dir > 0 ? 'next' : 'prev'}
        key={month}
        onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
        onTouchEnd={onTouchEnd}
      >
        {daily ? <DayGrid month={month} today={today} byKey={byKey} build={build} /> : <WeekRows list={inMonth} today={today} byKey={byKey} />}
      </div>

      <div className={styles.legend}>
        <span><i className={styles.lgMet} /> Cumplido</span>
        <span><i className={styles.lgPart} /> Parcial</span>
        <span><i className={styles.lgMiss} /> No cumplido</span>
        <span><ShieldIcon size={12} /> {daily ? 'Día libre' : 'Semana libre'}</span>
      </div>
    </div>
  );
}

function DayGrid({ month, today, byKey, build }: { month: string; today: string; byKey: Map<string, PeriodResult>; build: boolean }) {
  const start = `${month}-01`;
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  const offset = (utc(start).getUTCDay() + 6) % 7;
  const days = Array.from({ length: count }, (_, i) => addDays(start, i));
  const flag = (d: string) => (d <= today ? keepsStreak(byKey.get(d)) : false);
  return (
    <div className={styles.grid} role="group" aria-label={`Días de ${monthLabel(month)}`}>
      {WEEKDAYS.map((d) => (
        <span key={d} className={styles.wd}>{d}</span>
      ))}
      {Array.from({ length: offset }, (_, i) => (
        <span key={`o${i}`} />
      ))}
      {days.map((day, i) => {
        const col = (offset + i) % 7;
        const r = byKey.get(day);
        const future = day > today;
        const isToday = day === today;
        const joinPrev = col > 0 && i > 0 && flag(day) && flag(days[i - 1]);
        const joinNext = col < 6 && i < count - 1 && flag(day) && flag(days[i + 1]);
        const partial = r && !r.met && !r.shielded && !r.frozen && r.target > 0 && r.amount > 0 && r.amount / r.target;
        const state = future || !r ? '' : r.met ? styles.met : r.frozen ? styles.frozen : r.shielded ? styles.shield : partial && partial < 1 ? styles.part : r.closed ? styles.miss : styles.open;
        return (
          <span
            key={day}
            className={`${styles.cell} ${future ? styles.future : ''} ${!r && !future ? styles.empty : ''}`}
            title={future ? undefined : describe(r, formatDay(day))}
            aria-label={future ? undefined : describe(r, formatDay(day))}
          >
            {joinPrev && <i className={`${styles.cap} ${styles.capL}`} />}
            {joinNext && <i className={`${styles.cap} ${styles.capR}`} />}
            <span
              className={`${styles.dot} ${state} ${isToday ? styles.today : ''}`}
              style={{ '--p': build && partial ? Math.min(1, partial) : 0 } as CSSProperties}
            >
              {r?.frozen && !r.met ? <SnowflakeIcon size={13} /> : r?.shielded && !r.met ? <ShieldIcon size={13} /> : Number(day.slice(8))}
            </span>
          </span>
        );
      })}
    </div>
  );
}

function WeekRows({ list, today, byKey }: { list: PeriodResult[]; today: string; byKey: Map<string, PeriodResult> }) {
  const current = periodKey('weekly', today);
  if (list.length === 0) return <p className={styles.none}>Sin semanas registradas este mes.</p>;
  return (
    <ul className={styles.weeks}>
      {list.map((r) => {
        const share = r.target > 0 ? Math.min(1, r.amount / r.target) : 0;
        const label = `Semana del ${formatDay(periodStart(r.key))}`;
        const prev = byKey.get(`W${addDays(periodStart(r.key), -7)}`);
        const chained = keepsStreak(r) && keepsStreak(prev);
        return (
          <li key={r.key} className={`${styles.week} ${chained ? styles.chained : ''} ${r.key === current ? styles.curWeek : ''}`} title={describe(r, label)} aria-label={describe(r, label)}>
            <span className={styles.weekName}>{formatDay(periodStart(r.key))}</span>
            <span className={`${styles.capsule} ${r.met ? styles.met : r.frozen ? styles.frozen : r.shielded ? styles.shield : r.closed && share < 1 ? styles.miss : ''}`}>
              <span className={styles.capsuleFill} style={{ width: `${((r.shielded || r.frozen) && !r.met ? 1 : share) * 100}%` }} />
            </span>
            <span className={styles.weekVal}>
              {r.frozen && !r.met ? <SnowflakeIcon size={13} /> : r.shielded && !r.met ? <ShieldIcon size={13} /> : `${r.amount}/${r.target}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
