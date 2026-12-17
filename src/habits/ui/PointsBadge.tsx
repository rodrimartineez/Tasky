import { AnimatePresence, motion } from 'motion/react';
import styles from './PointsBadge.module.css';
import { DnaIcon, EnergyIcon } from './PixelIcons';

const CURRENCIES = {
  energy: { icon: EnergyIcon, one: 'de energía', many: 'de energía', title: 'Energía: 1 por hábito cumplido (máx. 3). Cada partida gasta 1' },
  dna: { icon: DnaIcon, one: 'de ADN', many: 'de ADN', title: 'ADN: 1 por hábito cumplido. Hace más fuerte a tu bestia (Jugar)' },
};

/** Saldo de una moneda: energía o ADN. */
export function PointsBadge({ value, currency }: { value: number; currency: keyof typeof CURRENCIES }) {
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
