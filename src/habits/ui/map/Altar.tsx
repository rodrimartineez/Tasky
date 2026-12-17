import type { ComponentProps } from 'react';
import { BeastScene } from '../BeastScene';
import styles from './Altar.module.css';

type SceneProps = ComponentProps<typeof BeastScene>;

/**
 * Isla del Infinito: un templo celeste, blanco y dorado, con la bestia flotando sobre el altar. El altar muestra los
 * niveles superados en un sello dorado (src/game/content/island.ts para cómo es cada nivel).
 */
export function Altar({
  level,
  form,
  egg,
  aura,
  className,
}: {
  /** Niveles del altar ya superados. */
  level: number;
  form: SceneProps['form'];
  egg: SceneProps['egg'];
  aura: number;
  className: string;
}) {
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

      <div className={styles.temple}>
        <span className={styles.column} />
        <div className={styles.shrine}>
          <div className={styles.halo} aria-hidden="true" />
          <div className={styles.beast}>
            <BeastScene form={form} egg={egg} aura={aura} crop bare />
          </div>
          <div className={styles.altar}>
            <div className={styles.seal} aria-label={`Nivel ${level} del altar`}>
              <span className={styles.ring} aria-hidden="true" />
              <small>Nivel</small>
              <b key={level}>{level}</b>
            </div>
          </div>
        </div>
        <span className={styles.column} />
      </div>
    </div>
  );
}
