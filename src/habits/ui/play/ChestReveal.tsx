import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { play } from '../../../game/audio/sfx';
import type { UpgradeChoice } from '../../../game/sim/types';
import { spriteDataUrl } from '../../../game/sprites/atlas';
import shared from './GameScreen.module.css';
import styles from './ChestReveal.module.css';

/**
 * Tiempos de la presentación (ms): sacudida del cofre cerrado, apertura de la tapa hasta la primera mejora, aparición
 * de cada mejora y subida del contador de oro.
 */
const SHAKE_MS = 1300;
const OPEN_MS = 1100;
const STEP_MS = 620;
const COUNT_MS = 1400;
const SPARKS = 24;
/** Las monedas empiezan a salir cuando la tapa ya se ha abierto (ms desde la apertura). */
const COINS_AT = 380;
/** La boca del cofre queda esta distancia (px) por encima del centro de su escenario. */
const MOUTH = 22;

/** Boca del cofre en un paso de la presentación (px en la capa), caída hasta abajo y cuándo se midió (performance.now). */
interface Origin {
  x: number;
  y: number;
  fall: number;
  at: number;
}

/** Paso (0 = apertura, 1…n = mejoras, n + 1 = oro) que está a la vista `ms` después de abrirse el cofre. */
const stepAt = (ms: number, total: number) =>
  ms < OPEN_MS ? 0 : Math.min(total, 1 + Math.floor((ms - OPEN_MS) / STEP_MS));

/** Monedas que salen del cofre: más cuanto más oro (~30 con 200, ~70 con 1.000, ~140 con 4.000, ~200 con 8.000). */
const coinsFor = (gold: number) => Math.max(24, Math.min(220, Math.round(Math.sqrt(gold) * 2.2)));

function rewardLine(c: UpgradeChoice): string {
  if (c.kind === 'evolution') return `¡Evolución! ${c.text}`;
  if (c.kind === 'weapon' || c.kind === 'passive') return `Nivel ${c.level}`;
  return c.text;
}

/** Monedas que saltan en arco desde el cofre, en chorro, y caen hasta abajo: dirección, altura, giro, tamaño y tiempos. */
function fountain(count: number) {
  // El chorro dura más cuantas más monedas: de ~0,7 s a ~3,5 s.
  const spread = 400 + count * 14;
  return Array.from({ length: count }, (_, i) => {
    const r = (k: number) => {
      const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    return {
      dx: (r(1) - 0.5) * 520,
      up: 90 + r(2) * 200,
      spin: (r(4) - 0.5) * 1800,
      size: 14 + Math.round(r(5) * 14),
      delay: COINS_AT + Math.round((i / count) * spread + r(6) * 120),
      time: 1700 + Math.round(r(7) * 1000),
    };
  });
}

/**
 * Apertura de cofre a pantalla completa, al estilo de los juegos del género: el cofre cae y tiembla cada vez más fuerte
 * mientras brilla; luego la tapa se levanta y se abate hacia atrás, sale la luz con un fogonazo, rayos y chispas, y
 * después un chorro de monedas (más cuanto más oro) que saltan en arco y caen hasta el borde de abajo de la pantalla.
 * Las mejoras salen de una en una y el oro sube con un contador hasta su cifra. Tocar adelanta la animación; con todo
 * a la vista, «Continuar» devuelve a la partida.
 */
export function ChestReveal({
  rewards,
  gold,
  onClose,
}: {
  rewards: UpgradeChoice[];
  gold: number;
  onClose: () => void;
}) {
  // -1: cerrado; 0…n: mejoras ya mostradas; n + 1: también el oro (todo a la vista).
  const [shown, setShown] = useState(-1);
  const [counted, setCounted] = useState(0);
  // Boca del cofre dentro de la capa, caída hasta su borde de abajo (px) y momento de la medida, en cada paso: el cofre
  // sube al salir cada mejora y las monedas de cada tanda salen de donde esté entonces.
  const [origins, setOrigins] = useState<Record<number, Origin>>({});
  const overlayRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const total = rewards.length + 1;
  const done = shown >= total;
  const open = shown >= 0;
  const coins = useMemo(() => fountain(coinsFor(gold)), [gold]);
  const grand = rewards.length >= 3 || rewards.some((c) => c.kind === 'evolution');

  // Sonido de cada paso: sacudida, apertura, cada mejora (fanfarria si es una evolución) y el oro.
  useEffect(() => {
    if (shown < 0) play('chestShake');
    else if (shown === 0) play('chestOpen');
    else if (shown <= rewards.length) play(rewards[shown - 1].kind === 'evolution' ? 'evolution' : 'reward');
    else play('gold');
  }, [shown, rewards]);

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setShown((s) => s + 1), shown < 0 ? SHAKE_MS : shown === 0 ? OPEN_MS : STEP_MS);
    return () => clearTimeout(timer);
  }, [shown, done]);

  useLayoutEffect(() => {
    if (!open || origins[shown]) return;
    const layer = overlayRef.current?.getBoundingClientRect();
    const stage = stageRef.current?.getBoundingClientRect();
    if (!layer || !stage) return;
    const at = performance.now();
    const y = stage.top + stage.height / 2 - MOUTH - layer.top;
    setOrigins((prev) => ({
      ...prev,
      [shown]: { x: stage.left + stage.width / 2 - layer.left, y, fall: layer.height - y + 40, at },
    }));
  }, [open, shown, origins]);

  // Contador del oro: sube deprisa al principio y frena al llegar.
  useEffect(() => {
    if (!done) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      setCounted(Math.round(gold * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [done, gold]);

  const skip = () => {
    if (!done) setShown(total);
    else setCounted(gold);
  };

  const landed = done && counted >= gold;
  return (
    <div
      ref={overlayRef}
      className={`${shared.overlay} ${styles.overlay}`}
      onClick={skip}
      role="dialog"
      aria-label="Cofre"
    >
      {/* Solo se sacude el contenido: el fondo oscuro queda quieto y no deja ver la partida por los bordes. */}
      <div className={`${styles.content} ${open ? styles.shake : ''}`}>
        <div ref={stageRef} className={`${styles.stage} ${grand ? styles.grand : ''}`}>
          {!open && <div className={styles.charge} aria-hidden />}
          {open && <div className={styles.beam} aria-hidden />}
          {open && <div className={styles.rays} aria-hidden />}
          {open && <div className={`${styles.rays} ${styles.raysBack}`} aria-hidden />}
          {open && <div className={styles.flash} aria-hidden />}
          {open && <div className={styles.ring} aria-hidden />}
          {open &&
            Array.from({ length: SPARKS }, (_, i) => (
              <i
                key={i}
                className={styles.spark}
                style={
                  {
                    '--angle': `${(360 / SPARKS) * i + (i % 3) * 7}deg`,
                    '--dist': `${90 + (i % 5) * 28}px`,
                  } as React.CSSProperties
                }
                aria-hidden
              />
            ))}
          {/* Cofre: cerrado, tiembla; al abrirse, la tapa (mitad de arriba del cerrado) se encoge hacia la bisagra y aparece
              su parte de atrás (de la imagen abierta) mientras el cuerpo ya muestra el oro de dentro. */}
          <div className={`${styles.chest} ${open ? styles.opened : styles.shaking}`}>
            {open ? (
              <>
                <img className={styles.body} src={spriteDataUrl('i_chest_open')} alt="" draggable={false} />
                <img className={styles.lidBack} src={spriteDataUrl('i_chest_open')} alt="" draggable={false} />
                <img className={styles.lidFront} src={spriteDataUrl('i_chest')} alt="" draggable={false} />
              </>
            ) : (
              <img className={styles.closed} src={spriteDataUrl('i_chest')} alt="" draggable={false} />
            )}
          </div>
        </div>
        <h2 className={`${shared.title} ${open ? styles.titlePop : ''}`}>
          {open ? (rewards.length > 1 ? `¡${rewards.length} mejoras!` : '¡Mejora!') : '¡Cofre!'}
        </h2>
        <ul className={styles.rewards}>
          {rewards.slice(0, Math.max(0, shown)).map((c, i) => (
            <li key={i} className={`${styles.reward} ${c.kind === 'evolution' ? styles.evolution : ''}`}>
              <img src={spriteDataUrl(c.icon)} alt="" draggable={false} />
              <span>
                <b>{c.name}</b>
                <small>{rewardLine(c)}</small>
              </span>
            </li>
          ))}
        </ul>
        {done && (
          <p className={`${styles.gold} ${landed ? styles.goldLanded : ''}`}>
            <img src={spriteDataUrl('i_coin')} alt="" draggable={false} /> +{counted.toLocaleString('es-ES')} de oro
          </p>
        )}
        <button
          type="button"
          className={shared.primary}
          disabled={!done}
          style={{ visibility: done ? 'visible' : 'hidden' }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          Continuar
        </button>
      </div>
      {/* Lluvia de monedas: capa propia del tamaño de la pantalla que recorta lo que sale por los bordes. */}
      {open && (
        <div className={styles.coins} aria-hidden>
          {coins.map((c, i) => {
            // Paso de la presentación en que sale esta moneda; si se ha adelantado tocando, sale de donde está ahora.
            const step = stepAt(c.delay, total);
            if (step > shown) return null;
            const origin = origins[step] ?? origins[shown];
            if (!origin) return null;
            // La apertura es la medida del paso 0 (si se adelantó tocando antes de abrirse, la del paso actual).
            const openedAt = (origins[0] ?? origin).at;
            const delay = Math.max(0, openedAt + c.delay - origin.at);
            return (
              <img
                key={i}
                className={styles.coin}
                src={spriteDataUrl('i_coin')}
                alt=""
                draggable={false}
                style={
                  {
                    left: origin.x - c.size / 2,
                    top: origin.y - c.size / 2,
                    '--dx': `${c.dx}px`,
                    '--up': `${-c.up}px`,
                    '--fall': `${origin.fall}px`,
                    '--spin': `${c.spin}deg`,
                    width: c.size,
                    animationDelay: `${delay}ms`,
                    animationDuration: `${c.time}ms`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
