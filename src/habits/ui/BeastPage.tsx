import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { AURA_LEVELS } from '../../game/beast/forms';
import { beastOf, rungOf, WOOD_EVERY, WOOD_MAX, type BeastState } from '../core/beast';
import { useHabits } from '../state/store';
import { BeastScene, FORM_NAMES } from './BeastScene';
import styles from './BeastPage.module.css';

const SEEN_KEY = 'tasky-beast-seen-growth';

/** Nombre de cada peldaño de crecimiento (LADDER en core/beast): etapas y luego colores de aura. */
const RUNG_NAMES = [FORM_NAMES.egg, FORM_NAMES.cria, FORM_NAMES.joven, FORM_NAMES.adulto, ...AURA_LEVELS.slice(1)];

const WEEKDAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

/** Cambio de etapa desde la última visita (evolución o retroceso), recordado en este dispositivo. */
function useStageChange(b: BeastState) {
  // La primera vez se toma la etapa actual como vista (no se celebra lo que ya había).
  const [seen, setSeen] = useState<number>(() => {
    try {
      const v = localStorage.getItem(SEEN_KEY);
      if (v !== null && Number.isFinite(Number(v))) return Number(v);
      localStorage.setItem(SEEN_KEY, String(b.growth));
    } catch {
      /* sin almacenamiento */
    }
    return b.growth;
  });
  const now = rungOf(b.growth);
  const before = rungOf(seen);
  const dismiss = () => {
    try {
      localStorage.setItem(SEEN_KEY, String(b.growth));
    } catch {
      /* sin almacenamiento: se volverá a mostrar */
    }
    setSeen(b.growth);
  };
  return { change: now === before ? null : now > before ? ('up' as const) : ('down' as const), dismiss };
}

/** Pestaña Bestia: tu mascota, que crece con la racha de hábitos. */
export function BeastPage() {
  // Hasta que cargan los datos no se calcula nada: si no, la etapa "vista" se guardaría como huevo.
  const ready = useHabits((s) => s.status === 'ready');
  return ready ? <BeastView /> : null;
}

function BeastView() {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const b = useMemo(() => beastOf(data, today), [data, today]);
  const { change, dismiss } = useStageChange(b);
  const rung = rungOf(b.growth);
  const name = b.stage === 'adulto' && b.aura > 0 ? `${FORM_NAMES.adulto} · ${AURA_LEVELS[b.aura]}` : FORM_NAMES[b.stage];
  const toNext = b.nextAt === null ? 0 : b.nextAt - b.growth;

  return (
    <div className={styles.page}>
      <div className={styles.stage}>
        <BeastScene form={b.stage} aura={b.aura} progress={b.stage === 'egg' ? b.progress : 0} maxWidth={400} />
        {change && (
          <button type="button" className={styles.change} data-kind={change} onClick={dismiss}>
            <strong>{change === 'up' ? '¡Ha evolucionado!' : 'Ha retrocedido…'}</strong>
            <span>{change === 'up' ? `Ahora es ${RUNG_NAMES[rung]}` : `Vuelve a ser ${RUNG_NAMES[rung]}. Recupéralo: cada día cuenta doble.`}</span>
            <small>Toca para continuar</small>
          </button>
        )}
      </div>

      <h1 className={styles.name}>{name}</h1>

      <section className={styles.stats}>
        <div className={styles.streak}>
          <Flame aria-hidden />
          <b>{b.streak}</b>
          <span>{b.streak === 1 ? 'día de racha' : 'días de racha'}</span>
        </div>
        <div className={styles.wood} title={`Cada ${WOOD_EVERY} días cumplidos ganas una leña; si un día no llegas, se gasta sola.`}>
          {Array.from({ length: WOOD_MAX }, (_, i) => (
            <span key={i} data-on={i < b.wood} aria-hidden>
              🪵
            </span>
          ))}
          <small>
            Leña {b.wood}/{WOOD_MAX} · próxima en {WOOD_EVERY - b.woodCharge} {WOOD_EVERY - b.woodCharge === 1 ? 'día' : 'días'}
          </small>
        </div>
      </section>

      <section className={styles.goal} data-met={b.today.mark === 'met'}>
        {b.today.needed === 0 ? (
          <p>
            Crea un hábito diario en <Link to="/habits">Hoy</Link> para que tu mascota empiece a crecer.
          </p>
        ) : (
          <>
            <p>
              Reto de hoy: <b>{b.today.done}</b> de <b>{b.today.needed}</b> hábitos{' '}
              {b.today.mark === 'met' ? '· ¡cumplido!' : `· te faltan ${b.today.needed - b.today.done}`}
            </p>
            <div className={styles.bar}>
              <i style={{ width: `${Math.min(100, (b.today.done / b.today.needed) * 100)}%` }} />
            </div>
          </>
        )}
      </section>

      <section className={styles.next}>
        {b.nextAt === null ? (
          <p>Ha llegado a lo más alto. ¡Mantén la racha!</p>
        ) : (
          <>
            <p>
              Siguiente: <b>{RUNG_NAMES[rung + 1]}</b> en {toNext} {toNext === 1 ? 'día' : 'días'}
            </p>
            <div className={styles.bar}>
              <i style={{ width: `${b.progress * 100}%` }} />
            </div>
          </>
        )}
      </section>

      <ol className={styles.days} aria-label="Últimos 14 días">
        {b.days.map((d) => (
          <li key={d.day} data-mark={d.mark} title={`${d.day}: ${d.done}/${d.needed}`}>
            {WEEKDAY[new Date(`${d.day}T12:00:00Z`).getUTCDay()]}
          </li>
        ))}
      </ol>
      <p className={styles.legend}>
        Cumple el reto cada día para que crezca. Si fallas sin leña, retrocede un peldaño. Mejor racha: {b.best}.{' '}
        <Link to="/habits/bestia-lab">Ver todas las formas</Link>
      </p>
    </div>
  );
}
