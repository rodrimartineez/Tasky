import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { EGG_INFO, EGG_KINDS } from '../../core/beast';
import { BeastScene } from '../BeastScene';
import styles from './NoBeast.module.css';

/** Mapa sin bestia elegida: un archipiélago entre la niebla, seis huevos misteriosos y una invitación a elegir el primero. */
export function NoBeast() {
  return (
    <div className={styles.root}>
      <div className={styles.fog} aria-hidden="true" />
      <svg className={styles.isles} viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 120V84l30-22 24 12 34-34 30 30 22-10 40 40z" />
        <path d="M120 120V90l34-26 30 20 40-40 36 36 28-14 40 34z" opacity="0.8" />
        <path d="M250 120V80l28-24 22 16 38-38 34 36 28-12v62z" />
      </svg>
      <div className={styles.stars} aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <div className={styles.content}>
        <h2>Un mundo te espera</h2>
        <p>Seis huevos duermen entre la niebla. Elige el tuyo para despertar el mapa y empezar a recorrerlo.</p>
        <div className={styles.eggs} aria-hidden="true">
          {EGG_KINDS.map((k, i) => (
            <span key={k} title={EGG_INFO[k].label} style={{ ['--i' as string]: i }}>
              <BeastScene form="egg" egg={k} crop bare />
            </span>
          ))}
        </div>
        <Link to="/habits/bestia" className={styles.cta}>
          <Sparkles size={18} aria-hidden="true" /> Elegir mi primer huevo
        </Link>
      </div>
    </div>
  );
}
