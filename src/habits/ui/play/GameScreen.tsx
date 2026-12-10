import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ban, Dices, Flame, Pause, Skull, SkipForward } from 'lucide-react';
import { PASSIVE_BY_ID } from '../../../game/content/passives';
import { TUNA_IDS, WEAPON_BY_ID } from '../../../game/content/weapons';
import { STREAK_TIERS, Game, SPEEDS, type Hud } from '../../../game/Game';
import { overLevels, overTier } from '../../../game/sim/upgrades';
import type { ShrineOffer } from '../../../game/content/variety';
import { RUN_SECONDS, type RunConfig, type RunResult, type UpgradeChoice, type World } from '../../../game/sim/types';
import { spriteDataUrl } from '../../../game/sprites/atlas';
import { now } from '../../../core/clock';
import { saveRunSnapshot } from '../../state/store';
import { play } from '../../../game/audio/sfx';
import { ChestReveal } from './ChestReveal';
import { SoundToggle } from './SoundControls';
import { PauseMenu } from './PauseMenu';
import styles from './GameScreen.module.css';

/** Cada cuánto se guarda la partida para poder reanudarla (también al ocultar la app). */
const SAVE_MS = 10_000;

/** Amenaza con un decimal hasta ×10 (como «×3,6») y entera después. */
const threat = (x: number) => x.toLocaleString('es-ES', { maximumFractionDigits: x < 10 ? 1 : 0 });
const clock = (seconds: number) => {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function Icon({ name, size = 24 }: { name: string; size?: number }) {
  return <img className={styles.icon} src={spriteDataUrl(name)} alt="" style={{ width: size, height: size }} draggable={false} />;
}

/** Una fila de huecos de la partida: los ocupados con su icono y nivel, y los libres como marcos tenues. */
function Slots({
  items,
  total,
  defs,
  passive = false,
}: {
  items: { id: string; level: number; ready?: boolean }[];
  total: number;
  defs: Map<string, { name: string; icon: string; evolvedFrom?: string }>;
  passive?: boolean;
}) {
  return (
    <div className={`${styles.slots} ${passive ? styles.passive : ''}`}>
      {Array.from({ length: total }, (_, i) => {
        const item = items[i];
        const def = item && defs.get(item.id);
        // Las formas del bacalao (salvo la primera) son evoluciones del Bacalao Exprés.
        const evolvedItem = !!def && (!!def.evolvedFrom || (TUNA_IDS.includes(item.id) && item.id !== 'tuna1'));
        // Sobremejora: muestra el nivel; el hueco brilla con el color de su tramo (las evoluciones conservan su marco).
        const extra = !passive && item ? overLevels(item.id, item.level) : 0;
        return def ? (
          <span
            key={item.id}
            className={`${styles.slot} ${evolvedItem ? styles.evolved : ''}`}
            data-tier={extra > 0 && !evolvedItem ? overTier(extra) : undefined}
            title={item.ready ? `${def.name}: ¡puede evolucionar! Abre un cofre` : def.name}
          >
            <img className={styles.slotIcon} src={spriteDataUrl(def.icon)} alt="" draggable={false} />
            {item.ready && <b className={styles.star}>★</b>}
            <i>{evolvedItem && extra === 0 ? 'Evo' : item.level}</i>
          </span>
        ) : (
          <span key={`empty-${i}`} className={`${styles.slot} ${styles.empty}`} />
        );
      })}
    </div>
  );
}

interface GameScreenProps {
  level: number;
  /** Número de intento (0 en el modo de pruebas): identifica la copia guardada de la partida. */
  attempt: number;
  config: RunConfig;
  /** Estado guardado para continuar una partida interrumpida. */
  resume: World | null;
  /** Fin de la partida (muerte o victoria): se llama una sola vez. */
  onFinish: (result: RunResult) => void;
  onExit: () => void;
  /** Partida del modo de pruebas (el resultado no se guarda). */
  test: boolean;
}

const SPEED_KEY = 'tasky-game-speed';
/** Última velocidad elegida en este dispositivo (×1,5 y ×2 están disponibles desde el nivel 1). */
function savedSpeed(): number {
  try {
    const value = Number(localStorage.getItem(SPEED_KEY));
    return SPEEDS.includes(value) ? value : 1;
  } catch {
    return 1;
  }
}
const speedLabel = (s: number) => `×${s.toLocaleString('es-ES')}`;

/** Partida a pantalla completa. Se monta al empezar a jugar (el motor se descarga en ese momento). */
/** Titular del final: nivel superado, o por qué no. */
function resultTitle(r: RunResult, level: number, bossLevel: boolean): string {
  if (r.won) return r.mods.infinite ? `¡Nivel ${level} superado! Has resistido ${clock(r.time)}` : `¡Nivel ${level} superado!`;
  if (r.mods.infinite) return r.time >= RUN_SECONDS && bossLevel ? 'Llegaste al minuto 15 sin vencer al jefe' : `Has resistido ${clock(r.time)}`;
  if (r.completed && bossLevel) return 'La Muerte llegó antes de vencer al jefe';
  return 'Has muerto';
}

function resultNote(r: RunResult, level: number, test: boolean): string {
  if (test) return 'Partida de prueba: no se guarda nada (ni el oro ni el nivel).';
  if (r.won) return `El oro ya está guardado. Siguiente: nivel ${level + 1}.`;
  return `El oro ya está guardado. Sigues en el nivel ${level}: cada intento empieza desde el minuto 0.`;
}

/** Mejora de eliminar: inventario completo para marcar qué armas y pasivas quitar. */
function PurgePanel({ hud, onConfirm }: { hud: Hud; onConfirm: (weapons: number[], passives: number[]) => void }) {
  const [weapons, setWeapons] = useState<number[]>([]);
  const [passives, setPassives] = useState<number[]>([]);
  const toggle = (list: number[], i: number) => (list.includes(i) ? list.filter((x) => x !== i) : [...list, i]);
  const group = (
    title: string,
    items: { id: string; level: number }[],
    total: number,
    defs: Map<string, { name: string; icon: string }>,
    selected: number[],
    onToggle: (i: number) => void,
  ) => (
    <fieldset className={styles.purgeGroup}>
      <legend>{title}</legend>
      <div className={styles.purgeGrid}>
        {Array.from({ length: total }, (_, i) => {
          const item = items[i];
          const def = item && defs.get(item.id);
          if (!def) return <span key={`empty-${i}`} className={`${styles.purgeItem} ${styles.empty}`} aria-hidden />;
          const on = selected.includes(i);
          return (
            <button
              key={item.id}
              type="button"
              className={`${styles.purgeItem} ${on ? styles.purgeOn : ''}`}
              aria-pressed={on}
              aria-label={`${on ? 'No eliminar' : 'Eliminar'} ${def.name} (nivel ${item.level})`}
              onClick={() => onToggle(i)}
            >
              <img src={spriteDataUrl(def.icon)} alt="" draggable={false} />
              <span>{def.name}</span>
              <i>Nv {item.level}</i>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
  const count = weapons.length + passives.length;
  const unarmed = hud.weapons.length > 0 && weapons.length === hud.weapons.length;
  return (
    <div className={styles.overlay}>
      <div className={styles.panel} role="dialog" aria-label="Purga">
        <h2 className={styles.title}>Purga</h2>
        <p className={styles.note}>Marca lo que quieras eliminar. Sus huecos quedarán libres para conseguir otras armas y pasivas.</p>
        {group('Armas', hud.weapons, hud.weaponSlots, WEAPON_BY_ID, weapons, (i) => setWeapons((l) => toggle(l, i)))}
        {group('Pasivas', hud.passives, hud.passiveSlots, PASSIVE_BY_ID, passives, (i) => setPassives((l) => toggle(l, i)))}
        {unarmed && <p className={styles.purgeWarn}>¡Te quedarás sin armas! Nadie te protegerá.</p>}
        <button type="button" className={styles.primary} onClick={() => onConfirm(weapons, passives)}>
          {count > 0 ? `Eliminar ${count} ${count === 1 ? 'objeto' : 'objetos'}` : 'No eliminar nada'}
        </button>
      </div>
    </div>
  );
}

export default function GameScreen({ level, attempt, config, resume, onFinish, onExit, test }: GameScreenProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const finishedRef = useRef(false);
  // La partida se arranca una sola vez con los valores iniciales de las props.
  const startRef = useRef({ level, attempt, config, resume, onFinish, test, speed: savedSpeed() });
  const [hud, setHud] = useState<Hud | null>(null);
  /** El motor ya ha dibujado: la partida se abre (iris desde el jugador) en lugar de aparecer de golpe. */
  const [entered, setEntered] = useState(false);
  const [choices, setChoices] = useState<UpgradeChoice[] | null>(null);
  const [chest, setChest] = useState<{ rewards: UpgradeChoice[]; gold: number } | null>(null);
  const [purging, setPurging] = useState(false);
  const [shrine, setShrine] = useState<ShrineOffer[] | null>(null);
  const [paused, setPaused] = useState(false);
  /** Efecto del modificador de la partida desplegado (se abre y se cierra pulsándolo). */
  const [modifierOpen, setModifierOpen] = useState(false);
  // Modo «Descartar»: el siguiente clic en una opción la quita para siempre.
  const [banishing, setBanishing] = useState(false);
  const hudRef = useRef<Hud | null>(null);
  // Pasado el minuto 15 (con o sin infinito): «Salir» termina la partida, por si La Muerte no llegara a matar.
  const pastEnd = (hud?.time ?? 0) >= RUN_SECONDS;
  // Mayor número de repeticiones/descartes visto: los botones solo aparecen si el jugador tiene esas mejoras.
  const [tools, setTools] = useState({ rerolls: 0, banishes: 0 });
  const [result, setResult] = useState<RunResult | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  // Mientras se juega, la página de detrás no se desplaza ni rebota (iOS).
  useEffect(() => {
    const { style } = document.documentElement;
    const previous = style.overflow;
    style.overflow = 'hidden';
    return () => {
      style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    const start = startRef.current;
    const save = () => {
      const world = finishedRef.current ? null : gameRef.current?.snapshot();
      if (world)
        void saveRunSnapshot(
          { level: start.level, attempt: start.attempt, savedAt: now(), world, ...(start.test ? { test: true } : {}) },
          start.test,
        );
    };
    const saveTimer = setInterval(save, SAVE_MS);
    const onHidden = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', save);
    Game.start(
      host,
      start.config,
      {
        onHud: (h) => {
          hudRef.current = h;
          setTools((t) =>
            h.rerolls > t.rerolls || h.banishes > t.banishes
              ? { rerolls: Math.max(t.rerolls, h.rerolls), banishes: Math.max(t.banishes, h.banishes) }
              : t,
          );
          setHud(h);
        },
        onLevelUp: (c) => setChoices([...c]),
        onPurge: () => setPurging(true),
        onShrine: (offers) => setShrine([...offers]),
        onChest: (rewards, gold) => setChest({ rewards: [...rewards], gold }),
        onPause: setPaused,
        onEnd: (r) => {
          finishedRef.current = true;
          start.onFinish(r);
          setResult(r);
        },
      },
      start.resume,
    )
      .then((game) => {
        // Si la pantalla se cerró mientras cargaba el motor, se libera en cuanto esté listo.
        if (cancelled) game.destroy();
        else {
          gameRef.current = game;
          game.setSpeed(start.speed);
          // Dos fotogramas: el primero ya está pintado cuando empieza la apertura.
          requestAnimationFrame(() => requestAnimationFrame(() => !cancelled && setEntered(true)));
        }
      })
      .catch((e) => {
        console.error(e);
        if (!cancelled) setFailed(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
      clearInterval(saveTimer);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', save);
      save();
      gameRef.current?.destroy();
      gameRef.current = null;
    };
  }, []);

  const cycleSpeed = () => {
    const next = SPEEDS[(SPEEDS.indexOf(hudRef.current?.speed ?? 1) + 1) % SPEEDS.length];
    gameRef.current?.setSpeed(next);
    try {
      localStorage.setItem(SPEED_KEY, String(next));
    } catch {
      // Sin almacenamiento la velocidad dura hasta el final de la partida.
    }
  };

  const choose = useCallback((index: number) => {
    play('select');
    setChoices(null);
    setBanishing(false);
    gameRef.current?.choose(index);
  }, []);

  const skip = useCallback(() => {
    play('select');
    setChoices(null);
    setBanishing(false);
    gameRef.current?.skip();
  }, []);

  /** Santuario: elige una oferta (o ninguna, −1). */
  const pickShrine = useCallback((index: number) => {
    play('select');
    setShrine(null);
    gameRef.current?.shrine(index);
  }, []);

  // Teclado en el santuario: 1–2 eligen la oferta y S lo deja sin tocar.
  useEffect(() => {
    if (!shrine) return;
    const onKey = (e: KeyboardEvent) => {
      const index = Number(e.key) - 1;
      if (index >= 0 && index < shrine.length) pickShrine(index);
      else if (e.key === 's' || e.key === 'S') pickShrine(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shrine, pickShrine]);

  const reroll = useCallback(() => {
    if (!hudRef.current?.rerolls) return;
    setBanishing(false);
    gameRef.current?.reroll();
  }, []);

  const toggleBanish = useCallback(() => {
    if (hudRef.current?.banishes) setBanishing((b) => !b);
  }, []);

  /** Clic o tecla numérica sobre una opción: la elige o, en modo Descartar, la descarta. */
  const pick = useCallback(
    (index: number) => {
      if (!banishing) return choose(index);
      setBanishing(false);
      gameRef.current?.banish(index);
    },
    [banishing, choose],
  );

  /** Libro antiguo / Arsenal oculto (santuario): se elige del catálogo entero, sin repetir ni descartar. */
  const catalog = !!choices?.length && choices.every((c) => c.bonus && (c.kind === 'passive' || c.kind === 'weapon'));

  // Teclado: 1–4 eligen la mejora, S la salta, R repite las opciones, D activa el modo Descartar.
  useEffect(() => {
    if (!choices) return;
    const onKey = (e: KeyboardEvent) => {
      const index = Number(e.key) - 1;
      if (index >= 0 && index < choices.length) pick(index);
      else if ((e.key === 's' || e.key === 'S') && !choices.some((c) => c.kind === 'form')) skip();
      else if (catalog) return;
      else if (e.key === 'r' || e.key === 'R') reroll();
      else if (e.key === 'd' || e.key === 'D') toggleBanish();
      else if (e.key === 'Escape') setBanishing(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [catalog, choices, pick, reroll, skip, toggleBanish]);

  return createPortal(
    <div className={styles.screen}>
      <div ref={hostRef} className={`${styles.canvas} ${entered ? styles.entered : ''}`} />

      {hud && !result && (
        <div className={styles.hud}>
          <div className={styles.xp}>
            <span style={{ width: `${Math.min(100, (hud.xp / hud.xpNext) * 100)}%` }} />
          </div>
          <div className={styles.top}>
            <span className={styles.level}>
              Nivel {level}
              {config.infinite ? ' · Infinito' : ''}
              {config.mirror ? ' · Reflejo' : ''} · Nv {hud.level}
            </span>
            <span className={styles.timer}>{clock(hud.time)}</span>
            <span className={styles.counters}>
              <span className={styles.threat} title="Amenaza: cuánto más resistentes son los enemigos que al empezar" aria-label={`Amenaza ×${threat(hud.threat)}`}>
                <Flame /> ×{threat(hud.threat)}
              </span>
              <span>
                <Skull /> {hud.kills}
              </span>
              <span>
                <Icon name="i_coin" size={14} /> {hud.gold}
              </span>
            </span>
            <span className={styles.buttons}>
              <button type="button" className={styles.speed} onClick={cycleSpeed} aria-label={`Velocidad ${speedLabel(hud.speed)}`}>
                {speedLabel(hud.speed)}
              </button>
              <SoundToggle className={styles.pause} />
              <button type="button" className={styles.pause} onClick={() => gameRef.current?.setPaused(true)} aria-label="Pausa">
                <Pause />
              </button>
            </span>
          </div>
          <div className={styles.loadout}>
            <Slots items={hud.weapons} total={hud.weaponSlots} defs={WEAPON_BY_ID} />
            <Slots items={hud.passives} total={hud.passiveSlots} defs={PASSIVE_BY_ID} passive />
          </div>
          {hud.cycleBoss ? (
            <div className={styles.bossBar} role="status">
              <span>{hud.cycleBoss.name}</span>
              <i>
                <b style={{ width: `${hud.cycleBoss.hp * 100}%` }} />
              </i>
            </div>
          ) : (
            hud.bossAlive && <div className={styles.boss}>¡Jefe!</div>
          )}
          {hud.reaper && (
            <div className={styles.reaper} role="status">
              ¡Ha llegado La Muerte!
            </div>
          )}
          {hud.wave && !hud.cycleBoss && !hud.bossAlive && <div className={styles.wave}>¡Oleada!</div>}
          <div className={styles.combo} data-tier={hud.streakTier} data-fury={hud.furyActive} role="status">
            <b key={hud.streak}>{hud.streak}</b>
            <small>bajas sin daño</small>
            {(hud.furyActive || hud.streakTier >= 0) && (
              <span key={hud.furyActive ? 'fury' : hud.streakTier}>{hud.furyActive ? '¡Furia!' : STREAK_TIERS[hud.streakTier].name}</span>
            )}
          </div>
          {hud.notice && (
            <div key={hud.notice} className={styles.notice} role="status">
              {hud.notice}
            </div>
          )}
          {hud.modifier && (
            <button
              type="button"
              className={styles.modifier}
              aria-expanded={modifierOpen}
              onClick={() => setModifierOpen((o) => !o)}
            >
              {hud.modifier.name}
              {modifierOpen && <span className={styles.modifierText}>{hud.modifier.text}</span>}
            </button>
          )}
        </div>
      )}

      {shrine && !result && (
        <div className={styles.overlay}>
          <div className={styles.panel} role="dialog" aria-label="Santuario">
            <h2 className={styles.title}>Santuario</h2>
            <p className={styles.subtitle}>Cada ofrenda tiene su precio</p>
            {shrine.map((o, i) => (
              <button key={o.id} type="button" className={styles.choice} onClick={() => pickShrine(i)}>
                <span className={styles.choiceBody}>
                  <span className={styles.choiceName}>{o.name}</span>
                  <span className={styles.choiceText}>{o.text}</span>
                </span>
                <kbd className={styles.key}>{i + 1}</kbd>
              </button>
            ))}
            <div className={styles.tools}>
              <button type="button" className={styles.tool} onClick={() => pickShrine(-1)}>
                <SkipForward /> No tocar nada <kbd className={styles.key}>S</kbd>
              </button>
            </div>
          </div>
        </div>
      )}

      {chest && !choices && !purging && !result && (
        <ChestReveal
          rewards={chest.rewards}
          gold={chest.gold}
          onClose={() => {
            setChest(null);
            gameRef.current?.closeChest();
          }}
        />
      )}

      {choices && catalog && !result && (
        <div className={styles.overlay}>
          <div className={`${styles.panel} ${styles.catalogPanel}`} role="dialog" aria-label="Santuario: elige una">
            <h2 className={styles.title}>{choices[0].kind === 'weapon' ? 'Arsenal oculto' : 'Libro antiguo'}</h2>
            <p className={styles.subtitle}>
              {choices[0].kind === 'weapon' ? 'Elige un arma nueva: no ocupa hueco' : 'Elige una pasiva nueva: no ocupa hueco'}
            </p>
            <div className={styles.catalog}>
              {choices.map((c, i) => (
                <button key={c.id} type="button" className={styles.catalogItem} onClick={() => choose(i)} title={c.text}>
                  <span className={styles.choiceIcon}>
                    <Icon name={c.icon} size={32} />
                  </span>
                  <span className={styles.catalogName}>{c.name}</span>
                  <span className={styles.catalogText}>{c.text}</span>
                </button>
              ))}
            </div>
            <div className={styles.tools}>
              <button type="button" className={styles.tool} onClick={skip}>
                <SkipForward /> Saltar <kbd className={styles.key}>S</kbd>
              </button>
            </div>
          </div>
        </div>
      )}

      {choices && !catalog && !result && (
        <div className={styles.overlay}>
          <div className={styles.panel} role="dialog" aria-label="Subida de nivel">
            {choices.some((c) => c.kind === 'form') ? (
              <>
                <h2 className={styles.title}>¡El bacalao evoluciona!</h2>
                <p className={styles.subtitle}>Elige su nueva forma: hereda las mejoras de las anteriores</p>
              </>
            ) : (
              <>
                <h2 className={styles.title}>¡Nivel {hud?.level ?? ''}!</h2>
                <p className={styles.subtitle}>{banishing ? 'Elige la opción que no quieres volver a ver' : 'Elige una mejora'}</p>
              </>
            )}
            {hud?.weapons.some((x) => x.ready) && <p className={styles.evoNote}>★ ¡Evolución lista! Abre un cofre de élite o jefe.</p>}
            {choices.map((c, i) => (
              <button
                key={`${c.id}-${c.level}`}
                type="button"
                className={`${styles.choice} ${banishing ? styles.banishing : ''} ${c.evolves ? styles.evolves : ''}`}
                data-tier={c.kind === 'weapon' && overLevels(c.id, c.level) > 0 ? overTier(overLevels(c.id, c.level)) : undefined}
                disabled={banishing && c.kind !== 'weapon' && c.kind !== 'passive'}
                onClick={() => pick(i)}
              >
                <span className={styles.choiceIcon}>
                  <Icon name={c.icon} size={32} />
                </span>
                <span className={styles.choiceBody}>
                  <span className={styles.choiceName}>
                    {c.name}
                    {(c.kind === 'weapon' || c.kind === 'passive') && (
                      <em className={c.level === 1 ? styles.new : ''}>{c.level === 1 ? '¡Nuevo!' : `Nv ${c.level}`}</em>
                    )}
                  </span>
                  <span className={styles.choiceText}>{c.text}</span>
                  {c.evolves && <span className={styles.evoTag}>¡Evolución! → {c.evolves} (en el próximo cofre)</span>}
                </span>
                <kbd className={styles.key}>{i + 1}</kbd>
              </button>
            ))}
            {!choices.some((c) => c.kind === 'form') && (
              <div className={styles.tools}>
                <button type="button" className={styles.tool} onClick={skip}>
                  <SkipForward /> Saltar <kbd className={styles.key}>S</kbd>
                </button>
                {tools.rerolls > 0 && (
                  <button type="button" className={styles.tool} disabled={!hud?.rerolls} onClick={reroll}>
                    <Dices /> Repetir ({hud?.rerolls ?? 0}) <kbd className={styles.key}>R</kbd>
                  </button>
                )}
                {tools.banishes > 0 && (
                  <button
                    type="button"
                    className={`${styles.tool} ${banishing ? styles.toolOn : ''}`}
                    disabled={!hud?.banishes}
                    onClick={toggleBanish}
                    aria-pressed={banishing}
                  >
                    <Ban /> Descartar ({hud?.banishes ?? 0}) <kbd className={styles.key}>D</kbd>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {purging && hud && !result && (
        <PurgePanel
          hud={hud}
          onConfirm={(weapons, passives) => {
            setPurging(false);
            gameRef.current?.purge(weapons, passives);
          }}
        />
      )}

      {paused && !chest && !choices && !purging && !shrine && !result && (
        <PauseMenu
          hud={hud}
          onResume={() => gameRef.current?.setPaused(false)}
          final={pastEnd}
          onExit={pastEnd ? () => gameRef.current?.finish() : onExit}
        />
      )}

      {result && (
        <div className={styles.overlay}>
          <div className={styles.panel} role="dialog" aria-label="Fin de la partida">
            <h2 className={`${styles.title} ${result.won ? '' : styles.lost}`}>{resultTitle(result, level, !!config.cycleBoss)}</h2>
            <div className={styles.results}>
              <div>
                <span>Tiempo</span>
                <b>{clock(result.time)}</b>
              </div>
              <div>
                <span>Experiencia</span>
                <b>Nv {result.level}</b>
              </div>
              <div>
                <span>Enemigos</span>
                <b>{result.kills}</b>
              </div>
              <div>
                <span>Oro</span>
                <b>{result.gold.toLocaleString('es-ES')}</b>
              </div>
            </div>
            {result.survivalBonus > 0 && (
              <p className={styles.note}>
                Incluye {result.survivalBonus.toLocaleString('es-ES')} de oro de bonificación por sobrevivir {Math.floor(result.time / 60)}{' '}
                minutos.
              </p>
            )}
            <ul className={styles.damage}>
              {[...result.weapons]
                .sort((a, b) => b.dealt - a.dealt)
                .map((w) => (
                  <li key={w.id}>
                    <Icon name={WEAPON_BY_ID.get(w.id)?.icon ?? ''} size={18} />
                    <span>
                      {WEAPON_BY_ID.get(w.id)?.name} · Nv {w.level}
                    </span>
                    <b>{Math.round(w.dealt).toLocaleString('es-ES')}</b>
                  </li>
                ))}
            </ul>
            <p className={styles.note}>{resultNote(result, level, test)}</p>
            <button type="button" className={styles.primary} onClick={onExit}>
              Volver al campamento
            </button>
          </div>
        </div>
      )}

      {failed && (
        <div className={styles.overlay}>
          <div className={styles.panel}>
            <h2 className={`${styles.title} ${styles.lost}`}>No se pudo iniciar el juego</h2>
            <p className={styles.note}>
              Este dispositivo o navegador no ha podido arrancar los gráficos. Prueba a cerrar otras pestañas o apps y vuelve a intentarlo.
            </p>
            <p className={styles.note}>
              <small>{failed}</small>
            </p>
            <button type="button" className={styles.primary} onClick={() => window.location.reload()}>
              Recargar y reintentar
            </button>
            <button type="button" className={styles.secondary} onClick={onExit}>
              Volver
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
