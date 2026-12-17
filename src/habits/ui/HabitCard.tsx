import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Check, Minus, Plus, Undo2 } from 'lucide-react';
import { useHabits } from '../state/store';
import { FlameIcon, ShieldIcon } from './icons';
import { formatAmount, withUnit, type HabitView } from './view';
import styles from './HabitCard.module.css';

/** Tarjeta de un hábito con su registro rápido. Tocar el nombre abre el detalle. */
export function HabitCard({ view, handle }: { view: HabitView; handle?: ReactNode }) {
  const log = useHabits((s) => s.log);
  const { habit, amount, target, met, remaining, over, fill, streak, reward, shield } = view;
  const build = habit.kind === 'build';
  const single = build && target === habit.step; // un solo toque completa el periodo
  const archived = habit.archivedAt !== null;
  const ratio = target / habit.step;
  const portions = build && habit.period === 'weekly' && Number.isInteger(ratio) && ratio >= 2 && ratio <= 10 ? ratio : 0;

  const bonus = build && over > 0;
  const overflow = !build && over > 0;
  // Fracción del tramo extra: en la barra de reducción, la parte de lo registrado que excede el límite.
  const overShare = overflow ? over / amount : 0;
  const ringOver = Math.min(1, over / target);

  const status = build
    ? met
      ? `${formatAmount(amount)} / ${withUnit(target, habit.unit)}${bonus ? ' · ¡de más!' : ' · ¡Cumplido!'}`
      : `${formatAmount(amount)} / ${withUnit(target, habit.unit)}`
    : overflow
      ? `${formatAmount(amount)} / ${withUnit(target, habit.unit)} · +${withUnit(over, habit.unit)}`
      : `${formatAmount(remaining)} / ${withUnit(target, habit.unit)} disponibles`;

  return (
    <motion.article
      layout={!handle}
      className={`${styles.card} ${build ? styles.build : styles.reduce} ${met ? styles.met : ''} ${overflow ? styles.over : ''} ${bonus ? styles.bonus : ''}`}
      style={{ '--fill': overflow ? 1 : fill, '--over': overShare } as CSSProperties}
    >
      {handle}
      <Link to={`/habits/habit/${habit.id}`} className={styles.main}>
        <div className={styles.titleRow}>
          <h3 className={styles.name}>{habit.name}</h3>
          {streak > 0 && (
            <span className={styles.streak} title={`Racha: ${streak} ${habit.period === 'daily' ? 'días' : 'semanas'}`}>
              <FlameIcon size={13} /> {streak}
              {shield && <ShieldIcon size={12} />}
            </span>
          )}
          {!archived && reward > 0 && (
            <span
              className={`${styles.reward} ${met ? styles.rewardSecured : ''}`}
              title={
                build
                  ? met
                    ? `Cumplido: +${reward} de energía y de ADN`
                    : `Cumplirlo da +${reward} de energía y de ADN`
                  : `+${reward} de energía y de ADN al cerrar el periodo si no pasas del límite`
              }
            >
              +{reward} ⚡
            </span>
          )}
        </div>
        {portions > 0 ? (
          <div className={styles.dots} aria-hidden="true">
            {Array.from({ length: portions }, (_, i) => (
              <span key={i} className={i < Math.floor(amount / habit.step + 1e-6) ? styles.dotOn : ''} />
            ))}
          </div>
        ) : (
          <div className={styles.bar} aria-hidden="true">
            <span className={styles.barFill} />
            {overflow && <span className={styles.barOver} />}
          </div>
        )}
        <p className={styles.status}>
          {status}
          {bonus && <span className={styles.bonusBadge}>+{formatAmount(over)}</span>}
        </p>
      </Link>

      {!archived && (
        <div className={styles.actions}>
          {single ? (
            <Ring fill={overflow ? 1 : fill} over={overflow ? ringOver : 0}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              className={`${styles.big} ${met ? styles.bigDone : ''}`}
              onClick={() => log(habit.id, met ? -1 : 1)}
              aria-label={met ? `Deshacer «${habit.name}»` : `Completar «${habit.name}»`}
            >
              {met ? <Undo2 /> : <Check />}
            </motion.button>
            </Ring>
          ) : (
            <>
              {/* Deshacer: en los de reducción devuelve una unidad al límite disponible (+), en los positivos resta (−). */}
              <button
                type="button"
                className={styles.small}
                onClick={() => log(habit.id, -1)}
                disabled={amount <= 0}
                aria-label={build ? `Deshacer un registro de «${habit.name}»` : `Devolver ${withUnit(habit.step, habit.unit)} al límite de «${habit.name}»`}
              >
                {build ? <Minus /> : <Plus />}
              </button>
              {/* Registrar: en los de reducción cada ocurrencia gasta límite disponible (−). */}
              <Ring fill={overflow ? 1 : fill} over={overflow ? ringOver : 0}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                className={`${styles.big} ${met ? styles.bigDone : ''}`}
                onClick={() => log(habit.id, 1)}
                aria-label={
                  build ? `Registrar ${withUnit(habit.step, habit.unit)} en «${habit.name}»` : `Registrar una vez «${habit.name}» (resta ${withUnit(habit.step, habit.unit)})`
                }
              >
                {build ? <Plus /> : <Minus />}
                <span className={styles.step}>{formatAmount(habit.step)}</span>
              </motion.button>
              </Ring>
            </>
          )}
        </div>
      )}
    </motion.article>
  );
}

/** Anillo de progreso (0-1) alrededor del botón principal; se rellena con una transición suave. */
function Ring({ fill, over, children }: { fill: number; over: number; children: ReactNode }) {
  return (
    <span className={styles.ring}>
      <svg className={styles.ringSvg} viewBox="0 0 44 44" aria-hidden="true">
        <circle className={styles.ringTrack} cx="22" cy="22" r="19" />
        <circle className={styles.ringFill} cx="22" cy="22" r="19" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - Math.min(1, Math.max(0, fill))} />
        {over > 0 && <circle className={styles.ringOver} cx="22" cy="22" r="15.5" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - over} />}
      </svg>
      {children}
    </span>
  );
}
