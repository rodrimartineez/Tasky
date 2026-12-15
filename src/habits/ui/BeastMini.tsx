import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { BeastScene, FORM_NAMES } from './BeastScene';
import { useBeast } from './useBeast';
import styles from './BeastMini.module.css';

/** Mascota pequeña en Hoy: cómo va la racha y el reto del día, con enlace a su pantalla. */
export function BeastMini() {
  const { beast: b, choice } = useBeast();
  return (
    <Link to="/habits/bestia" className={styles.card}>
      <div className={styles.scene}>
        <BeastScene egg={choice?.egg} form={b.stage} aura={b.aura} progress={b.stage === 'egg' ? b.progress : 0} fit={0.92} ground={0.9} />
      </div>
      <div className={styles.text}>
        <b>{choice?.name ?? 'Elige tu huevo'}</b>
        <small>{FORM_NAMES[b.stage]}</small>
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
