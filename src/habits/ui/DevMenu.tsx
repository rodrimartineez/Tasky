import { FlaskConical } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useHabits } from '../state/store';
import styles from './HabitsLayout.module.css';

/** Menú del modo desarrollador (solo con GAME_BUILD.devTools): todo desbloqueado y hábitos de demostración. */
export function DevMenu() {
  const testMode = useHabits((s) => s.testMode);
  const demo = useHabits((s) => s.demo);
  const setTestMode = useHabits((s) => s.setTestMode);
  const setDemo = useHabits((s) => s.setDemo);
  const on = testMode || demo;
  return (
    <details className={styles.devMenu}>
      <summary className={`${styles.dev} ${on ? styles.devOn : ''}`} title="Modo desarrollador">
        <FlaskConical /> Dev
      </summary>
      <div className={styles.devPanel}>
        <label>
          <input type="checkbox" checked={testMode} onChange={(e) => setTestMode(e.target.checked)} />
          <span>
            <b>Todo desbloqueado</b>
            <small>Sin requisitos: energía y ADN infinitos. Las partidas no cuentan.</small>
          </span>
        </label>
        <label>
          <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
          <span>
            <b>Hábitos de demostración</b>
            <small>5 hábitos con 40 días de historial. Tus datos reales no se tocan ni se sincroniza nada.</small>
          </span>
        </label>
        <Link to="/habits/sprites">
          <span>
            <b>Catálogo de sprites</b>
            <small>Bestias, armas, pasivas, enemigos y el resto de sprites del juego.</small>
          </span>
        </Link>
      </div>
    </details>
  );
}
