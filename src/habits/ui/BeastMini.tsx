import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { BeastScene, formName } from './BeastScene';
import { useBeast } from './useBeast';
import { useBeasts } from './useMap';
import styles from './BeastMini.module.css';

/** Mascota pequeña en Hoy: cómo va la racha y el reto del día, con enlace a su pantalla. */
export function BeastMini() {
  const { beast: b, choice } = useBeast();
  const { egg, name } = useBeasts();
  return (
    <Link to="/habits/bestia" className={styles.card}>
      <div className={styles.scene}>
        <BeastScene egg={egg} form={b.stage} aura={b.aura} progress={b.stage === 'egg' ? b.progress : 0} crop />
      </div>
      <div className={styles.text}>
        <b>{choice ? name : 'Elige tu huevo'}</b>
        <small>{formName(b.stage, egg)}</small>
        <span>
          <Flame aria-hidden /> {b.streak} {b.streak === 1 ? 'día' : 'días'} de racha
        </span>
        <small>
          {b.today.needed === 0
            ? 'Crea un hábito diario para que crezca'
            : b.today.mark === 'met'
              ? 'Reto de hoy cumplido'
              : `Reto de hoy: ${b.today.done}/${b.today.needed}`}
        </small>
      </div>
    </Link>
  );
}
