import { useEffect, useState } from 'react';
import { play } from '../../../game/audio/sfx';
import type { UpgradeChoice } from '../../../game/sim/types';
import { spriteDataUrl } from '../../../game/sprites/atlas';
import shared from './GameScreen.module.css';
import styles from './ChestReveal.module.css';

/**
 * Tiempos de la presentación (ms): sacudida del cofre cerrado, apertura de la tapa hasta la primera mejora, aparición
 * y aparición de cada mejora.
 */
const SHAKE_MS = 1300;
const OPEN_MS = 1100;
const STEP_MS = 620;
const SPARKS = 24;

function rewardLine(c: UpgradeChoice): string {
  if (c.kind === 'evolution') return `¡Evolución! ${c.text}`;
  if (c.kind === 'weapon' || c.kind === 'passive') return `Nivel ${c.level}`;
  return c.text;
}

/**
 * Apertura de cofre a pantalla completa, al estilo de los juegos del género: el cofre cae y tiembla cada vez más fuerte
 * mientras brilla; luego la tapa se levanta y se abate hacia atrás y sale la luz con un fogonazo, rayos y chispas.
 * Las mejoras salen de una en una. Tocar adelanta la animación; con todo a la vista, «Continuar» devuelve a la partida.
 */
export function ChestReveal({
  rewards,
  dna = 0,
  onClose,
}: {
  rewards: UpgradeChoice[];
  /** ADN que trae el cofre (0 = ninguno). */
  dna?: number;
  onClose: () => void;
}) {
  // -1: cerrado; 0…n: mejoras ya mostradas (n: todo a la vista).
  const [shown, setShown] = useState(-1);
  const total = rewards.length;
  const done = shown >= total;
  const open = shown >= 0;
  const grand = rewards.length >= 3 || rewards.some((c) => c.kind === 'evolution');

  // Sonido de cada paso: sacudida, apertura y cada mejora (fanfarria si es una evolución).
  useEffect(() => {
    if (shown < 0) play('chestShake');
    else if (shown === 0) play('chestOpen');
    else play(rewards[shown - 1].kind === 'evolution' ? 'evolution' : 'reward');
  }, [shown, rewards]);

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(() => setShown((s) => s + 1), shown < 0 ? SHAKE_MS : shown === 0 ? OPEN_MS : STEP_MS);
    return () => clearTimeout(timer);
  }, [shown, done]);

  const skip = () => setShown(total);

  return (
    <div
      className={`${shared.overlay} ${styles.overlay}`}
      onClick={skip}
      role="dialog"
      aria-label="Cofre"
    >
      {/* Solo se sacude el contenido: el fondo oscuro queda quieto y no deja ver la partida por los bordes. */}
      <div className={`${styles.content} ${open ? styles.shake : ''}`}>
        <div className={`${styles.stage} ${grand ? styles.grand : ''}`}>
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
        {open && dna > 0 && <p className={styles.dna}>+{dna} ADN</p>}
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
    </div>
  );
}
