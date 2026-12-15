import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Flame } from 'lucide-react';
import { beastOf } from '../core/beast';
import { useHabits } from '../state/store';
import { BeastScene, FORM_NAMES } from './BeastScene';
import { useGoalShare } from './goalShare';
import styles from './BeastMini.module.css';

/** Mascota pequeña en Hoy: cómo va la racha y el reto del día, con enlace a su pantalla. */
export function BeastMini() {
  const data = useHabits((s) => s.data);
  const today = useHabits((s) => s.today);
  const [share] = useGoalShare();
  const b = useMemo(() => beastOf(data, today, share), [data, today, share]);
  return (
    <Link to="/habits/bestia" className={styles.card}>
      <div className={styles.scene}>
        <BeastScene form={b.stage} aura={b.aura} progress={b.stage === 'egg' ? b.progress : 0} fit={0.95} ground={0.86} />
      </div>
      <div className={styles.text}>
        <b>{FORM_NAMES[b.stage]}</b>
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
