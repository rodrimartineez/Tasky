import { Link } from 'react-router-dom';
import { BeastScene, formName } from './BeastScene';
import { FlameIcon, SnowflakeIcon } from './PixelIcons';
import { useBeast } from './useBeast';
import { useBeasts } from './useMap';
import styles from './BeastMini.module.css';

/** Mascota pequeña en Hoy: racha a la derecha y llamas del reto diario, con enlace a su pantalla. */
export function BeastMini() {
  const { beast: b, choice } = useBeast();
  const { egg, name } = useBeasts();
  const extraTotal = Math.max(0, b.today.total - b.today.needed);

  return (
    <Link to="/habits/bestia" className={styles.card}>
      <div className={styles.scene}>
        <BeastScene egg={egg} form={b.stage} aura={b.aura} progress={b.stage === 'egg' ? b.progress : 0} res={128} crop fixedRes />
      </div>
      <div className={styles.body}>
        <div className={styles.head}>
          <div className={styles.title}>
            <b>{choice ? name : 'Elige tu huevo'}</b>
            <small>{formName(b.stage, egg)}</small>
          </div>
          <div className={styles.streak} title={`Racha: ${b.streak} · Mejor: ${b.best}`} aria-label={`Racha: ${b.streak}`}>
            <FlameIcon size={24} animated />
            <b>{b.streak}</b>
          </div>
        </div>
        {b.today.mark === 'busy' ? (
          <span className={styles.busyTag}>
            <SnowflakeIcon size={14} /> Día ocupado
          </span>
        ) : b.today.needed === 0 ? (
          <small className={styles.empty}>Crea un hábito diario para que crezca</small>
        ) : (
          <div className={styles.flames} aria-label={`${b.today.done} de ${b.today.total} hábitos (${b.today.needed} para el reto)`}>
            {Array.from({ length: b.today.needed }, (_, i) => (
              <i key={`b-${i}`} data-on={i < b.today.done}>
                <FlameIcon size={18} />
              </i>
            ))}
            {extraTotal > 0 && (
              <>
                <span className={styles.flameSep} aria-hidden />
                {Array.from({ length: extraTotal }, (_, i) => (
                  <i key={`e-${i}`} data-extra="true" data-on={b.today.needed + i < b.today.done}>
                    <FlameIcon size={18} />
                  </i>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </Link>
  );
}
