import { AnimatePresence, motion } from 'motion/react';
import styles from './PointsBadge.module.css';

/** Gema de píxeles: icono original de los puntos de habilidad. */
export function GemIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#5b3fd6" d="M2 1h4v1h1v2H6v1H5v1H3V5H2V4H1V2h1z" />
      <path fill="#9d7bff" d="M2 2h4v2H5v1H3V4H2z" />
      <path fill="#d9ccff" d="M2 2h2v1H2z" />
      <path fill="#2a1c73" d="M3 6h2v1H3z" />
    </svg>
  );
}

/** Moneda de píxeles: icono del oro (se gana jugando). */
export function CoinIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#8a5a12" d="M2 0h4v1h1v1h1v4H7v1H6v1H2V7H1V6H0V2h1V1h1z" />
      <path fill="#f6c945" d="M2 1h4v1h1v4H6v1H2V6H1V2h1z" />
      <path fill="#fff1a8" d="M2 2h1v3H2zM3 1h2v1H3z" />
      <path fill="#c9901f" d="M4 3h1v2H4z" />
    </svg>
  );
}

/** Rayo de píxeles: la energía para jugar (la dan los hábitos). */
export function EnergyIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#9a3412" d="M4 0h3v1H6v1H5v1h2v1H6v1H5v1H4v1H3v1H2V6h1V5H1V4h1V3h1V2h1z" />
      <path fill="#fb923c" d="M4 1h2v1H5v1H4v1h2v1H5v1H4V5H2V4h1V3h1z" />
      <path fill="#fde68a" d="M4 1h1v1H4zM3 3h1v1H3z" />
    </svg>
  );
}

/** Hélice de píxeles: el ADN (lo dan los hábitos y hace más fuerte a la bestia). */
export function DnaIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#2dd4bf" d="M1 0h1v1h1v1h1v1H3V2H2V1H1zM5 4h1v1h1v1h1v1H7V6H6V5H5zM4 3h1v1H4z" />
      <path fill="#f472b6" d="M6 0h1v1H6v1H5v1H4V2h1V1h1zM3 4h1v1H3v1H2v1H1V6h1V5h1z" />
      <path fill="#e7e5e4" d="M2 1h4v1H2zM2 6h4v1H2z" />
    </svg>
  );
}

const CURRENCIES = {
  energy: { icon: EnergyIcon, one: 'de energía', many: 'de energía', title: 'Energía: 1 por hábito cumplido (máx. 3). Cada partida gasta 1' },
  dna: { icon: DnaIcon, one: 'de ADN', many: 'de ADN', title: 'ADN: 1 por hábito cumplido. Hace más fuerte a tu bestia (Jugar)' },
  points: { icon: GemIcon, one: 'punto de habilidad', many: 'puntos de habilidad', title: 'Puntos de habilidad: 1 por cada paso que caminas' },
  gold: { icon: CoinIcon, one: 'moneda de oro', many: 'monedas de oro', title: 'Oro: se consigue jugando partidas' },
};

/** Saldo de una moneda: energía, ADN, puntos (pasos) u oro (personajes y escenarios). */
export function PointsBadge({ value, currency = 'points' }: { value: number; currency?: keyof typeof CURRENCIES }) {
  const c = CURRENCIES[currency];
  const Icon = c.icon;
  return (
    <div className={`${styles.badge} ${styles[currency]}`} title={c.title} aria-label={`${value} ${value === 1 ? c.one : c.many}`}>
      <Icon />
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className={styles.value}
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 10, opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {value.toLocaleString('es-ES')}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}
