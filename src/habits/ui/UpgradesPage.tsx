import { BeastPower } from './BeastPower';
import { SoundSettings } from './play/SoundControls';
import styles from './UpgradesPage.module.css';

/** Mejoras: lo que se compra con ADN para hacer más fuerte a la bestia en las partidas (se juega desde el mapa). */
export function UpgradesPage() {
  return (
    <div className={styles.page}>
      <section className={styles.section}>
        <h2 className={styles.heading}>Mejoras de ADN</h2>
        <BeastPower />
      </section>
      <section className={styles.section}>
        <h2 className={styles.heading}>Sonido</h2>
        <SoundSettings />
      </section>
      <p className={styles.note}>
        Móvil: arrastra el dedo por la pantalla · Teclado: WASD o flechas, Esc para pausar y 1–4 para elegir mejora.
      </p>
    </div>
  );
}
