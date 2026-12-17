import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical, Pencil, Settings2 } from 'lucide-react';
import { auraStyleOf } from '../../game/beast/forms';
import { Button } from '../../ui/components/Button';
import { auraOf, EGG_INFO, EGG_KINDS, LADDER, rungOf, stageOf, WOOD_EVERY, WOOD_MAX, type DayMark, type EggKind } from '../core/beast';
import { addDays, mondayOf } from '../core/periods';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';
import { Affinity } from './Affinity';
import { BeastScene, formName as nameOf, type Evolution } from './BeastScene';
import { FlameIcon, WoodIcon } from './PixelIcons';
import { GOAL_SHARES, useBeast } from './useBeast';
import { useBeasts } from './useMap';
import styles from './BeastPage.module.css';

const SEEN_KEY = 'tasky-beast-seen-growth';

/** Nombre de cada peldaño de crecimiento (LADDER en core/beast): etapas y luego colores de aura. */
/** Nombre de cada peldaño de crecimiento (etapas y niveles de aura) de una bestia. */
const rungNames = (egg?: EggKind) => [...(['egg', 'cria', 'joven', 'adulto'] as const).map((f) => nameOf(f, egg)), ...auraStyleOf(egg).names.slice(1)];
const WEEKDAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

type WeekMark = DayMark | 'future';
const MARK_ICON: Record<WeekMark, ReactNode> = {
  met: <FlameIcon size={22} />,
  saved: <WoodIcon size={22} />,
  missed: '✕',
  none: '·',
  pending: '○',
  future: '',
};
const MARK_TEXT: Record<WeekMark, string> = {
  met: 'Reto cumplido',
  saved: 'Fallado, pero lo salvó la leña',
  missed: 'Fallado: la racha se rompió',
  none: 'Sin hábitos diarios',
  pending: 'Hoy: aún puedes cumplirlo',
  future: 'Todavía no ha llegado',
};

/** Exigencia del reto (parte de los hábitos diarios de cada día). */
const SHARE_NAMES: Record<number, { name: string; text: string }> = {
  0.5: { name: 'Suave', text: 'La mitad de tus hábitos' },
  0.6: { name: 'Normal', text: 'Algo más de la mitad' },
  0.75: { name: 'Exigente', text: 'Tres de cada cuatro' },
  1: { name: 'Todos', text: 'Todos tus hábitos diarios' },
};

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
  const chosen = useBeast().choice !== null;
  // Modo desarrollador: volver a ver la elección de huevo sin cambiar nada.
  const [previewPicker, setPreviewPicker] = useState(false);
  if (!ready) return null;
  if (!chosen || previewPicker) return <EggPicker onPreviewDone={chosen ? () => setPreviewPicker(false) : undefined} />;
  return <BeastView onPreviewPicker={() => setPreviewPicker(true)} />;
}

/** Primera visita: elegir un huevo solo por su color (no se ve qué bestia sale). */
function EggPicker({ onPreviewDone }: { onPreviewDone?: () => void }) {
  const setBeast = useHabits((s) => s.setBeast);
  const [egg, setEgg] = useState<EggKind | null>(null);
  return (
    <div className={styles.picker}>
      <h1>Elige tu huevo</h1>
      <p>
        Cada huevo guarda una bestia distinta, y no sabrás cuál hasta que eclosione. Cumple tu reto de hábitos{' '}
        <b>3 días seguidos</b> para que se abra.
      </p>
      <div className={styles.eggs} role="radiogroup" aria-label="Huevos" data-picked={egg !== null}>
        {EGG_KINDS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={egg === k} aria-label={EGG_INFO[k].label} onClick={() => setEgg(k)}>
            <BeastScene form="egg" egg={k} crop bare />
          </button>
        ))}
      </div>
      <Button
        variant="primary"
        disabled={egg === null && !onPreviewDone}
        onClick={() => {
          // En la vista previa (modo desarrollador) el huevo elegido solo cambia la bestia que se muestra.
          if (!onPreviewDone) return egg && setBeast({ egg });
          if (egg) setBeast({ shown: egg });
          onPreviewDone();
        }}
      >
        {onPreviewDone ? (egg ? 'Ver esta bestia' : 'Volver (vista previa)') : 'Elegir este huevo'}
      </Button>
    </div>
  );
}

/** Nombre de la bestia: se cambia pulsándolo. */
function BeastName({ name, egg }: { name: string; egg?: EggKind }) {
  const setBeast = useHabits((s) => s.setBeast);
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <form
        className={styles.rename}
        onSubmit={(e) => {
          e.preventDefault();
          const v = new FormData(e.currentTarget).get('name');
          if (typeof v === 'string' && v.trim() && v.trim() !== name) setBeast({ name: v, of: egg });
          setEditing(false);
        }}
      >
        <input name="name" defaultValue={name} maxLength={24} autoFocus onBlur={(e) => e.currentTarget.form?.requestSubmit()} aria-label="Nombre de tu bestia" />
      </form>
    );
  return (
    <button type="button" className={styles.name} onClick={() => setEditing(true)} title="Cambiar el nombre">
      {name} <Pencil aria-hidden />
    </button>
  );
}

function BeastView({ onPreviewPicker }: { onPreviewPicker: () => void }) {
  const today = useHabits((s) => s.today);
  const dev = useHabits((s) => GAME_BUILD.devTools && s.testMode);
  const setBeast = useHabits((s) => s.setBeast);
  const { beast: b, real, choice, share, sim } = useBeast();
  const setSim = useHabits((s) => s.setDevGrowth);
  const [tuning, setTuning] = useState(false);
  const demo = useHabits((s) => s.demo);
  // Modo desarrollador: crecimiento simulado (null = el real).
  // Evolución o retroceso desde la última visita (la primera vez se toma lo actual como visto).
  const [change, setChange] = useState<Change | null>(() => {
    const seen = readSeen();
    if (seen === null) saveSeen(real.growth);
    return seen === null ? null : changeBetween(seen, real.growth);
  });
  const dismiss = () => {
    if (sim === null && !demo) saveSeen(real.growth);
    setChange(null);
  };
  const simulate = (growth: number) => {
    setChange(changeBetween(b.growth, growth));
    setSim(growth);
  };

  const rung = rungOf(b.growth);
  const { owned, egg, name } = useBeasts();
  const rungs = rungNames(egg);
  const formName = b.stage === 'adulto' && b.aura > 0 ? `${nameOf('adulto', egg)} · ${auraStyleOf(egg).names[b.aura]}` : nameOf(b.stage, egg);
  const toHatch = b.stage === 'egg' ? LADDER[1] - b.growth : 0;
  const toNext = b.nextAt === null ? 0 : b.nextAt - b.growth;
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(mondayOf(today), i);
    const mark: WeekMark = day > today ? 'future' : (b.days.find((d) => d.day === day)?.mark ?? 'none');
    return { day, mark };
  });

  return (
    <div className={styles.page}>
      <div className={styles.stage}>
      <BeastScene
        className={styles.scene}
        egg={egg}
        form={b.stage}
        aura={b.aura}
        progress={b.stage === 'egg' ? b.progress : 0}
        evolution={change?.evolution ?? null}
        res={320}
        fit={0.9}
        ground={0.76}
      />
      {owned.length > 1 && (
        <div className={styles.beasts} role="radiogroup" aria-label="Tus bestias">
          {owned.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={k === egg} title={choice ? EGG_INFO[k].label : k} onClick={() => setBeast({ shown: k })}>
              <BeastScene egg={k} form={b.stage} crop bare />
            </button>
          ))}
        </div>
      )}

      <header className={styles.top}>
        <div className={styles.streak} title={`Mejor racha: ${b.best}`}>
          <FlameIcon size={30} />
          <b>{b.streak}</b>
          <span>{b.streak === 1 ? 'día' : 'días'}</span>
        </div>
        <div className={styles.title}>
          <BeastName name={name} egg={egg} />
          <small>{formName}</small>
        </div>
        <div className={styles.side}>
        <div className={styles.wood} title={`Cada ${WOOD_EVERY} días cumplidos ganas una leña; si un día no llegas, se gasta sola.`}>
          {Array.from({ length: WOOD_MAX }, (_, i) => (
            <span key={i} data-on={i < b.wood} aria-hidden>
              <WoodIcon size={28} />
            </span>
          ))}
          <small>
            {b.wood}/{WOOD_MAX}
          </small>
        </div>
        {egg && <Affinity egg={egg} />}
        </div>
      </header>
      </div>

      {change && (
        <button key={change.evolution?.start ?? 'down'} type="button" className={styles.change} data-kind={change.kind} onClick={dismiss}>
          <strong>{change.kind === 'up' ? '¡Ha evolucionado!' : 'Ha retrocedido…'}</strong>
          <span>
            {change.kind === 'up'
              ? `Ahora es ${rungs[change.rung]}`
              : `Vuelve a ser ${rungs[change.rung]}. Recupéralo: cada día cuenta doble.`}
          </span>
          <small>Toca para continuar</small>
        </button>
      )}

      <footer className={styles.info}>
        <section className={styles.block}>
          <div className={styles.panelHead}>
            <span>Reto de hoy</span>
            <button type="button" className={styles.gear} onClick={() => setTuning((v) => !v)} aria-expanded={tuning} aria-label="Cambiar la exigencia del reto">
              <Settings2 />
            </button>
          </div>
          {b.today.needed === 0 ? (
            <p className={styles.hint}>
              Crea un hábito diario en <Link to="/habits">Hoy</Link> para que tu mascota empiece a crecer.
            </p>
          ) : (
            <>
              <div className={styles.flames} aria-label={`${b.today.done} de ${b.today.needed} hábitos`}>
                {Array.from({ length: b.today.needed }, (_, i) => (
                  <i key={i} data-on={i < b.today.done}>
                    <FlameIcon size={26} />
                  </i>
                ))}
              </div>
              <p className={styles.hint}>
                {b.today.mark === 'met'
                  ? '¡Cumplido! Hoy tu bestia crece un día más.'
                  : `Cumple ${b.today.needed - b.today.done} ${b.today.needed - b.today.done === 1 ? 'hábito más' : 'hábitos más'} hoy para que crezca.`}
              </p>
            </>
          )}
          {tuning && (
            <div className={styles.levels} role="radiogroup" aria-label="Exigencia del reto">
              {GOAL_SHARES.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={share === s} onClick={() => (setBeast({ share: s }), setTuning(false))}>
                  <b>{SHARE_NAMES[s].name}</b>
                  <small>{SHARE_NAMES[s].text}</small>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className={styles.block}>
          <div className={styles.panelHead}>
            <span>{b.stage === 'egg' ? 'Eclosión' : 'Evolución'}</span>
            {b.nextAt !== null && <small>{rungs[rung + 1]}</small>}
          </div>
          <div className={styles.bar}>
            <i style={{ width: `${b.progress * 100}%` }} />
          </div>
          <p className={styles.hint}>
            {b.stage === 'egg'
              ? `Cumple el reto ${toHatch} ${toHatch === 1 ? 'día más' : 'días seguidos más'} y el huevo se abrirá. Hasta entonces no puedes jugar.`
              : b.nextAt === null
                ? 'Ha llegado a lo más alto. ¡Mantén la racha!'
                : `${toNext} ${toNext === 1 ? 'día más' : 'días más'} cumpliendo el reto y evolucionará.`}
          </p>
        </section>

        <section className={`${styles.block} ${styles.weekBlock}`}>
          <div className={styles.panelHead}>
            <span>Esta semana</span>
            <small>Mejor racha: {b.best}</small>
          </div>
          <ol className={styles.week}>
            {week.map((d) => (
              <li key={d.day} data-mark={d.mark} title={MARK_TEXT[d.mark]}>
                <small>{WEEKDAY[new Date(`${d.day}T12:00:00Z`).getUTCDay()]}</small>
                <span aria-label={MARK_TEXT[d.mark]}>{MARK_ICON[d.mark]}</span>
              </li>
            ))}
          </ol>
        </section>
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
          <button type="button" onClick={onPreviewPicker}>
            Ver la elección de huevo
          </button>
          <Link to="/habits/bestia-lab">Laboratorio de formas</Link>
        </details>
      )}
    </div>
  );
}
