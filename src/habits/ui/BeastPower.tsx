import { UPGRADES } from '../../game/content/upgrades';
import { spriteDataUrl } from '../../game/sprites/atlas';
import { toast } from '../../ui/components/Toaster';
import { EconomyError } from '../core/economy';
import { useEconomy, useHabits } from '../state/store';
import { DnaIcon } from './PixelIcons';
import styles from './BeastPower.module.css';

/** Fuerza de la bestia: mejoras para las partidas que se pagan con ADN (1 por hábito cumplido). */
export function BeastPower() {
  const eco = useEconomy();
  const buy = useHabits((s) => s.buyUpgrade);

  const purchase = (id: string) => {
    try {
      buy(id);
    } catch (e) {
      if (e instanceof EconomyError) toast(e.message, 'error');
      else throw e;
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.balance}>
        <DnaIcon size={40} />
        <div>
          <p className={styles.balanceValue}>{Number.isFinite(eco.dna) ? eco.dna.toLocaleString('es-ES') : '∞'}</p>
          <p className={styles.balanceLabel}>de ADN: cada hábito cumplido da 1 y cada nivel superado, 2 (más con jefe). Gástalo en hacer más fuerte a tu bestia.</p>
        </div>
      </div>
      <ul className={styles.grid}>
        {UPGRADES.map((u) => {
          const level = eco.upgrades[u.id] ?? 0;
          const maxed = level >= u.maxLevel;
          const cost = u.cost(level + 1);
          const affordable = !maxed && cost <= eco.dna;
          return (
            <li key={u.id} className={styles.item}>
              <img className={styles.icon} src={spriteDataUrl(u.icon)} alt="" draggable={false} />
              <div className={styles.body}>
                <p className={styles.name}>
                  {u.name} <span className={styles.level}>Nv {level}</span>
                </p>
                <p className={styles.effect}>{level > 0 ? u.effect(level) : 'Sin mejorar'}</p>
                <p className={styles.next}>{maxed ? 'Nivel máximo' : `Siguiente: ${u.effect(level + 1)}`}</p>
              </div>
              <button
                type="button"
                className={styles.buy}
                disabled={!affordable}
                onClick={() => purchase(u.id)}
                aria-label={maxed ? `${u.name} al máximo` : `Mejorar ${u.name} por ${cost} de ADN`}
              >
                {maxed ? (
                  'Máx.'
                ) : (
                  <>
                    <DnaIcon size={12} /> {cost.toLocaleString('es-ES')}
                  </>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
