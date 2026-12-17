import type { ComponentProps } from 'react';
import { ArrowLeft, Dna, Skull } from 'lucide-react';
import { ISLAND_MAX } from '../../core/economy';
import { BeastScene } from '../BeastScene';
import styles from './Altar.module.css';

type SceneProps = ComponentProps<typeof BeastScene>;

/**
 * Isla del Infinito: un templo celeste, blanco y dorado, con la bestia sobre el altar. Cada nivel del altar (1–999) es
 * una partida en un mundo al azar (src/game/content/island.ts) y da de 2 a 5 de ADN; cada 7, jefes y ADN de más.
 */
export function Altar({
  level,
  form,
  egg,
  aura,
  onBack,
  className,
}: {
  /** Niveles del altar ya superados. */
  level: number;
  form: SceneProps['form'];
  egg: SceneProps['egg'];
  aura: number;
  onBack: () => void;
  className: string;
}) {
  const next = Math.min(ISLAND_MAX, level + 1);
  const done = level >= ISLAND_MAX;
  const bossLevel = next % 7 === 0;
  return (
    <div className={`${className} ${styles.sky}`}>
      <div className={styles.rays} aria-hidden="true" />
      <div className={styles.clouds} aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <div className={styles.motes} aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>

      <header className={styles.head}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="Volver al mapa">
          <ArrowLeft size={14} />
        </button>
        <div>
          <h2>Isla del Infinito</h2>
          <p>{done ? 'Has completado los 999 niveles del altar' : `Altar · nivel ${next} / ${ISLAND_MAX}`}</p>
        </div>
      </header>

      <div className={styles.temple}>
        <span className={styles.column} />
        <div className={styles.shrine}>
          <div className={styles.halo} aria-hidden="true" />
          <div className={styles.beast}>
            <BeastScene form={form} egg={egg} aura={aura} crop bare />
          </div>
          <div className={styles.altar}>
            <b>{level}</b>
          </div>
        </div>
        <span className={styles.column} />
      </div>

      {!done && (
        <div className={styles.reward}>
          <span>
            <Dna size={13} /> {bossLevel ? '7–10' : '2–5'} ADN
          </span>
          {bossLevel && (
            <span className={styles.boss}>
              <Skull size={13} /> Nivel de jefes
            </span>
          )}
          <small>Cada nivel, un mundo al azar · cada 7 niveles, más duro</small>
        </div>
      )}
    </div>
  );
}
