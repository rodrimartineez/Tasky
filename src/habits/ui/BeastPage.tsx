import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, FlaskConical } from 'lucide-react';
import { AURA_LEVELS } from '../../game/beast/forms';
import { auraOf, beastOf, LADDER, ladderOf, rungOf, stageOf, WOOD_EVERY, WOOD_MAX } from '../core/beast';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';
import { BeastScene, FORM_NAMES, type Evolution } from './BeastScene';
import { GOAL_SHARES, useGoalShare } from './goalShare';
import styles from './BeastPage.module.css';

const SEEN_KEY = 'tasky-beast-seen-growth';

/** Nombre de cada peldaño de crecimiento (LADDER en core/beast): etapas y luego colores de aura. */
const RUNG_NAMES = [FORM_NAMES.egg, FORM_NAMES.cria, FORM_NAMES.joven, FORM_NAMES.adulto, ...AURA_LEVELS.slice(1)];
const WEEKDAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

interface Change {
  kind: 'up' | 'down';
  rung: number;
  evolution: Evolution | null;
}

const now = () => performance.now() / 1000;

function changeBetween(before: number, after: number): Change | null {
  const a = rungOf(before);
  const b = rungOf(after);
  if (a === b) return null;
  if (b < a) return { kind: 'down', rung: b, evolution: null };
  return { kind: 'up', rung: b, evolution: { from: stageOf(before), fromAura: auraOf(before), start: now() } };
}

function readSeen(): number | null {
  try {
    const v = localStorage.getItem(SEEN_KEY);
    return v !== null && Number.isFinite(Number(v)) ? Number(v) : null;
  } catch {
    return null;
  }
}

function saveSeen(growth: number) {
  try {
    localStorage.setItem(SEEN_KEY, String(growth));
  } catch {
    /* sin almacenamiento: se volverá a mostrar */
  }
}

/** Pestaña Bestia: tu mascota a pantalla completa, que crece con la racha de hábitos. */
export function BeastPage() {
  // Hasta que cargan los datos no se calcula nada: si no, la etapa "vista" se guardaría como huevo.
  const ready = useHabits((s) => s.status === 'ready');
  return ready ? <BeastView /> : null;
}

function BeastView() {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const dev = useHabits((s) => GAME_BUILD.devTools && s.testMode);
  const [share, setShare] = useGoalShare();
  const real = useMemo(() => beastOf(data, today, share), [data, today, share]);
  // Modo desarrollador: crecimiento simulado (null = el real).
  const [sim, setSim] = useState<number | null>(null);
  const b = dev && sim !== null ? { ...real, ...ladderOf(sim) } : real;
  // Evolución o retroceso desde la última visita (la primera vez se toma lo actual como visto).
  const [change, setChange] = useState<Change | null>(() => {
    const seen = readSeen();
    if (seen === null) saveSeen(real.growth);
    return seen === null ? null : changeBetween(seen, real.growth);
  });
  const dismiss = () => {
    if (sim === null) saveSeen(real.growth);
    setChange(null);
  };
  const simulate = (growth: number) => {
    setChange(changeBetween(b.growth, growth));
    setSim(growth);
  };

  const rung = rungOf(b.growth);
  const name = b.stage === 'adulto' && b.aura > 0 ? `${FORM_NAMES.adulto} · ${AURA_LEVELS[b.aura]}` : FORM_NAMES[b.stage];
  const toNext = b.nextAt === null ? 0 : b.nextAt - b.growth;

  return (
    <div className={styles.page}>
      <BeastScene
        className={styles.scene}
        form={b.stage}
        aura={b.aura}
        progress={b.stage === 'egg' ? b.progress : 0}
        evolution={change?.evolution ?? null}
        fit={0.75}
        ground={0.6}
      />

      <header className={styles.top}>
        <div className={styles.streak} title={`Mejor racha: ${b.best}`}>
          <Flame aria-hidden />
          <b>{b.streak}</b>
          <span>{b.streak === 1 ? 'día' : 'días'}</span>
        </div>
        <h1 className={styles.name}>{name}</h1>
        <div className={styles.wood} title={`Cada ${WOOD_EVERY} días cumplidos ganas una leña; si un día no llegas, se gasta sola.`}>
          {Array.from({ length: WOOD_MAX }, (_, i) => (
            <span key={i} data-on={i < b.wood} aria-hidden>
              🪵
            </span>
          ))}
          <small>
            {b.wood}/{WOOD_MAX}
          </small>
        </div>
      </header>

      {change && (
        <button key={change.evolution?.start ?? 'down'} type="button" className={styles.change} data-kind={change.kind} onClick={dismiss}>
          <strong>{change.kind === 'up' ? '¡Ha evolucionado!' : 'Ha retrocedido…'}</strong>
          <span>
            {change.kind === 'up'
              ? `Ahora es ${RUNG_NAMES[change.rung]}`
              : `Vuelve a ser ${RUNG_NAMES[change.rung]}. Recupéralo: cada día cuenta doble.`}
          </span>
          <small>Toca para continuar</small>
        </button>
      )}

      <footer className={styles.bottom}>
        <div className={styles.row}>
          {b.today.needed === 0 ? (
            <p>
              Crea un hábito diario en <Link to="/habits">Hoy</Link> para que tu mascota empiece a crecer.
            </p>
          ) : (
            <p>
              Reto de hoy <b>{b.today.done}</b>/<b>{b.today.needed}</b>{' '}
              {b.today.mark === 'met' ? '· ¡cumplido!' : `· faltan ${b.today.needed - b.today.done}`}
            </p>
          )}
          <label className={styles.share}>
            Reto
            <select value={share} onChange={(e) => setShare(+e.target.value)}>
              {GOAL_SHARES.map((s) => (
                <option key={s} value={s}>
                  {Math.round(s * 100)} %
                </option>
              ))}
            </select>
          </label>
        </div>
        {b.today.needed > 0 && (
          <div className={styles.bar} data-met={b.today.mark === 'met'}>
            <i style={{ width: `${Math.min(100, (b.today.done / b.today.needed) * 100)}%` }} />
          </div>
        )}

        <p>
          {b.nextAt === null ? (
            'Ha llegado a lo más alto. ¡Mantén la racha!'
          ) : (
            <>
              Siguiente: <b>{RUNG_NAMES[rung + 1]}</b> en {toNext} {toNext === 1 ? 'día' : 'días'}
            </>
          )}
        </p>
        <div className={styles.bar}>
          <i style={{ width: `${b.progress * 100}%` }} />
        </div>

        <ol className={styles.days} aria-label="Últimos 14 días">
          {b.days.map((d) => (
            <li key={d.day} data-mark={d.mark} title={`${d.day}: ${d.done}/${d.needed}`}>
              {WEEKDAY[new Date(`${d.day}T12:00:00Z`).getUTCDay()]}
            </li>
          ))}
        </ol>
      </footer>

      {dev && (
        <details className={styles.dev}>
          <summary>
            <FlaskConical aria-hidden /> Dev
          </summary>
          <label>
            Crecimiento {sim === null ? `(real: ${real.growth})` : sim}
            <input type="range" min={0} max={400} value={b.growth} onChange={(e) => setSim(+e.target.value)} />
          </label>
          <div>
            <button type="button" disabled={rung === 0} onClick={() => simulate(LADDER[rung - 1])}>
              ◀ Retroceder
            </button>
            <button type="button" disabled={rung === LADDER.length - 1} onClick={() => simulate(LADDER[rung + 1])}>
              Evolucionar ▶
            </button>
          </div>
          <div>
            <button
              type="button"
              disabled={rung === 0}
              onClick={() => setChange(changeBetween(LADDER[rung - 1], b.growth))}
            >
              Repetir evolución
            </button>
            <button type="button" disabled={sim === null} onClick={() => (setSim(null), setChange(null))}>
              Datos reales
            </button>
          </div>
          <Link to="/habits/bestia-lab">Laboratorio de formas</Link>
        </details>
      )}
    </div>
  );
}
