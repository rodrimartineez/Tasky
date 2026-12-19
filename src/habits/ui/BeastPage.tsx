import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { FlaskConical, Pencil } from 'lucide-react';
import { auraStyleOf } from '../../game/beast/forms';
import { Button } from '../../ui/components/Button';
import { Dialog } from '../../ui/components/Dialog';
import { toast } from '../../ui/components/Toaster';
import { auraOf, EGG_INFO, EGG_KINDS, LADDER, rungOf, stageOf, WOOD_EVERY, WOOD_MAX, type DayMark, type EggKind } from '../core/beast';
import { addDays, mondayOf } from '../core/periods';
import { GAME_BUILD } from '../core/release';
import { useHabits } from '../state/store';
import { Affinity } from './Affinity';
import { BeastScene, formName as nameOf, type Evolution } from './BeastScene';
import { DnaIcon, FlameIcon, SnowflakeIcon, WoodIcon } from './PixelIcons';
import { useBeast } from './useBeast';
import { useBeasts } from './useMap';
import styles from './BeastPage.module.css';

const SEEN_KEY = 'tasky-beast-seen-growth';

/** Nombre de cada peldaño de crecimiento (etapas y niveles de aura) de una bestia. */
const rungNames = (egg?: EggKind) => [...(['egg', 'cria', 'joven', 'adulto'] as const).map((f) => nameOf(f, egg)), ...auraStyleOf(egg).names.slice(1)];
const WEEKDAY = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

type WeekMark = DayMark | 'future';
const MARK_ICON: Record<WeekMark, ReactNode> = {
  met: <FlameIcon size={22} />,
  saved: <WoodIcon size={22} />,
  busy: <SnowflakeIcon size={20} />,
  missed: '✕',
  none: '·',
  pending: '○',
  future: '',
};
const MARK_TEXT: Record<WeekMark, string> = {
  met: 'Reto cumplido',
  saved: 'Fallado, pero lo salvó la leña',
  busy: 'Día ocupado: racha congelada (−1 día)',
  missed: 'Fallado: la racha se rompió',
  none: 'Sin hábitos diarios',
  pending: 'Hoy: aún puedes cumplirlo',
  future: 'Todavía no ha llegado',
};

const now = () => performance.now() / 1000;

function evolutionBetween(before: number, after: number): Evolution | null {
  if (rungOf(after) <= rungOf(before)) return null;
  return { from: stageOf(before), fromAura: auraOf(before), start: now() };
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
  const setBusyDay = useHabits((s) => s.setBusyDay);
  const { beast: b, real, choice, sim } = useBeast();
  const setSim = useHabits((s) => s.setDevGrowth);
  const [busyDialogOpen, setBusyDialogOpen] = useState(false);
  const demo = useHabits((s) => s.demo);
  // Animación de evolución la primera vez que se entra tras subir de peldaño (sin texto ni overlay).
  const [evolution, setEvolution] = useState<Evolution | null>(() => {
    const seen = readSeen();
    return seen === null ? null : evolutionBetween(seen, real.growth);
  });
  useEffect(() => {
    if (sim === null && !demo) saveSeen(real.growth);
  }, [real.growth, sim, demo]);
  const simulate = (growth: number) => {
    setEvolution(evolutionBetween(b.growth, growth));
    setSim(growth);
  };

  const rung = rungOf(b.growth);
  const { owned, egg, name } = useBeasts();
  const rungs = rungNames(egg);
  const formName = b.stage === 'adulto' && b.aura > 0 ? `${nameOf('adulto', egg)} · ${auraStyleOf(egg).names[b.aura]}` : nameOf(b.stage, egg);
  const toHatch = b.stage === 'egg' ? LADDER[1] - b.growth : 0;
  const toNext = b.nextAt === null ? 0 : b.nextAt - b.growth;
  const extraTotal = Math.max(0, b.today.total - b.today.needed);
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(mondayOf(today), i);
    const mark: WeekMark = day > today ? 'future' : (b.days.find((d) => d.day === day)?.mark ?? 'none');
    return { day, mark };
  });

  const challengeHint = () => {
    if (b.today.mark === 'busy') {
      return b.today.needed > 0 && b.today.done >= b.today.needed
        ? 'Día ocupado activo. Ya cumples el reto: desactívalo para que cuente.'
        : 'Día ocupado activo.';
    }
    if (b.today.mark !== 'met') {
      const left = b.today.needed - b.today.done;
      return `Cumple ${left} ${left === 1 ? 'hábito más' : 'hábitos más'} hoy para que crezca.`;
    }
    if (b.today.full) {
      return `¡Pleno! +${b.today.extraDna} ADN extra y +1 día de evolución.`;
    }
    if (extraTotal > 0) {
      if (b.today.extraDna === 0) {
        return '¡Reto cumplido! Sigue para ganar ADN extra y el pleno.';
      }
      return b.today.total - b.today.done === 1
        ? '¡Genial! Solo 1 más para el pleno.'
        : '¡Sigue así! Cada hábito más suma ADN extra hacia el pleno.';
    }
    return '¡Cumplido! Hoy tu bestia crece un día más.';
  };

  return (
    <div className={styles.page}>
      <div className={styles.stage}>
        <BeastScene
          className={styles.scene}
          egg={egg}
          form={b.stage}
          aura={b.aura}
          progress={b.stage === 'egg' ? b.progress : 0}
          evolution={evolution}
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
          <div className={styles.streak} title={`Mejor racha: ${b.best}`} aria-label={`Racha: ${b.streak}`}>
            <FlameIcon size={30} animated />
            <b>{b.streak}</b>
          </div>
          <div className={styles.title}>
            <BeastName name={name} egg={egg} />
            <small>{formName}</small>
          </div>
          <div className={styles.wood} title={`Cada ${WOOD_EVERY} días cumplidos ganas una leña; si un día no llegas, se gasta sola.`}>
            {Array.from({ length: WOOD_MAX }, (_, i) => (
              <span key={i} data-on={i < b.wood} aria-hidden>
                <WoodIcon size={36} />
              </span>
            ))}
          </div>
        </header>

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
                onClick={() => setEvolution(evolutionBetween(LADDER[rung - 1], b.growth))}
              >
                Repetir evolución
              </button>
              <button type="button" disabled={sim === null} onClick={() => (setSim(null), setEvolution(null))}>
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

      <footer className={styles.info}>
        <section className={styles.block}>
          <div className={styles.panelHead}>
            <span>Reto de hoy</span>
            {b.today.mark !== 'busy' && b.today.needed > 0 && b.today.extraDna > 0 && (
              <span className={styles.bonusBadge}>
                <DnaIcon size={14} /> +{b.today.extraDna}
                {b.today.full && ' · +1 ev.'}
              </span>
            )}
          </div>
          {b.today.needed === 0 ? (
            <p className={styles.hint}>
              Crea un hábito diario en <Link to="/habits">Hoy</Link> para que tu mascota empiece a crecer.
            </p>
          ) : b.today.mark === 'busy' ? (
            <>
              <div className={styles.busyBanner}>
                <SnowflakeIcon size={20} />
                <span>Día congelado</span>
              </div>
              <p className={styles.hint}>{challengeHint()}</p>
            </>
          ) : (
            <>
              <div className={styles.flames} aria-label={`${b.today.done} de ${b.today.total} hábitos (${b.today.needed} para el reto)`}>
                {Array.from({ length: b.today.needed }, (_, i) => (
                  <i key={`b-${i}`} data-on={i < b.today.done}>
                    <FlameIcon size={26} />
                  </i>
                ))}
                {extraTotal > 0 && (
                  <>
                    <span className={styles.flameSep} aria-hidden />
                    {Array.from({ length: extraTotal }, (_, i) => (
                      <i key={`e-${i}`} data-extra="true" data-on={b.today.needed + i < b.today.done}>
                        <FlameIcon size={26} />
                      </i>
                    ))}
                  </>
                )}
              </div>
              <p className={styles.hint}>{challengeHint()}</p>
            </>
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

        {egg && <Affinity egg={egg} className={styles.affinityBlock} />}

        <div className={styles.busyRow}>
          {b.busyToday ? (
            <button
              type="button"
              className={styles.busyActiveBtn}
              onClick={() => {
                setBusyDay(false);
                toast('Día ocupado desactivado. ¡A por el reto de hoy!');
              }}
            >
              <SnowflakeIcon size={14} /> Día ocupado activo · Desactivar
            </button>
          ) : (
            <button type="button" className={styles.busyBtn} onClick={() => setBusyDialogOpen(true)}>
              <SnowflakeIcon size={14} /> Modo día ocupado
            </button>
          )}
        </div>
      </footer>

      <Dialog
        open={busyDialogOpen}
        centered
        onClose={() => setBusyDialogOpen(false)}
        title="¿De verdad no puedes hoy?"
        description={
          <div className={styles.busyCopy}>
            <p>
              Para un segundo y sé completamente honesto contigo mismo. Este botón existe <strong>solo</strong> para emergencias reales: un
              viaje largo, un examen decisivo, una enfermedad o una causa de fuerza mayor de verdad.
            </p>
            <p>
              Si estás aquí porque hoy estás cansado, porque te da pereza o porque te has distraído… no te engañes. La disciplina no se
              construye los días fáciles; cada vez que buscas una excusa para pulsar esto, entrenas a tu mente para rendirse a la primera.
            </p>
            <p className={styles.busyQuestion}>¿De verdad es fuerza mayor, o estás haciendo trampas contigo mismo?</p>
          </div>
        }
        footer={
          <>
            <Button variant="primary" data-autofocus onClick={() => setBusyDialogOpen(false)}>
              Tienes razón, voy a cumplir
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setBusyDay(true);
                setBusyDialogOpen(false);
                toast('Día ocupado activado. Tu racha se ha congelado (−1 día).');
              }}
            >
              Es fuerza mayor, congelar hoy
            </Button>
          </>
        }
      />
    </div>
  );
}
