import { ChevronDown } from 'lucide-react';
import { AFFINITY, WEAPON_ELEMENT } from '../../game/content/elements';
import { WEAPONS } from '../../game/content/weapons';
import { spriteDataUrl } from '../../game/sprites/atlas';
import type { EggKind } from '../core/beast';
import styles from './Affinity.module.css';

const OF: Record<EggKind, string> = {
  fire: 'del fuego',
  water: 'del agua',
  electric: 'eléctrica',
  stone: 'de la piedra',
  plant: 'de la planta',
  wind: 'del viento',
};

/** Sección desplegable de afinidad elemental: al abrirla muestra el bono (+25 % de daño) y las armas que lo reciben. */
export function Affinity({ egg, className }: { egg: EggKind; className?: string }) {
  const weapons = WEAPONS.filter((w) => WEAPON_ELEMENT[w.id] === egg);
  const bonus = Math.round((AFFINITY - 1) * 100);

  return (
    <details
      className={className ? `${styles.section} ${className}` : styles.section}
      data-element={egg}
      aria-label={`Afinidad ${OF[egg]}`}
    >
      <summary className={styles.head}>
        <span className={styles.title}>
          <img className={styles.elemIcon} src={spriteDataUrl(`w_beast_${egg}`)} alt="" draggable={false} />
          <span>Afinidad {OF[egg]}</span>
        </span>
        <ChevronDown className={styles.chevron} aria-hidden />
      </summary>
      <div className={styles.body}>
        <div className={styles.bonusRow}>
          <span className={styles.bonus}>+{bonus} % de daño</span>
          <small className={styles.bonusHint}>con estas armas en partida</small>
        </div>
        <ul className={styles.weapons}>
          {weapons.map((w) => (
            <li key={w.id} className={styles.weapon} title={w.description}>
              <img src={spriteDataUrl(w.icon)} alt="" draggable={false} />
              <span>{w.name}</span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
