import { useState } from 'react';
import { AFFINITY, WEAPON_ELEMENT } from '../../game/content/elements';
import { WEAPONS } from '../../game/content/weapons';
import { spriteDataUrl } from '../../game/sprites/atlas';
import type { EggKind } from '../core/beast';
import styles from './Affinity.module.css';

const OF: Record<EggKind, string> = { fire: 'del fuego', water: 'del agua', electric: 'eléctrica', stone: 'de la piedra', plant: 'de la planta', wind: 'del viento' };

/** Botón con el icono del elemento de la bestia: abre una ficha con la afinidad (+25 % de daño) y las armas que la reciben. */
export function Affinity({ egg }: { egg: EggKind }) {
  const [open, setOpen] = useState(false);
  const weapons = WEAPONS.filter((w) => WEAPON_ELEMENT[w.id] === egg);
  return (
    <div className={styles.wrap}>
      <button type="button" className={styles.badge} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`Afinidad ${OF[egg]}`}>
        <img src={spriteDataUrl(`w_beast_${egg}`)} alt="" draggable={false} />
      </button>
      {open && (
        <>
          <button type="button" className={styles.backdrop} aria-label="Cerrar" onClick={() => setOpen(false)} />
          <div className={styles.card} role="dialog" aria-label={`Afinidad ${OF[egg]}`}>
            <strong>Afinidad {OF[egg]}</strong>
            <b>+{Math.round((AFFINITY - 1) * 100)} % de daño</b>
            <div className={styles.row}>
              {weapons.map((w) => (
                <img key={w.id} src={spriteDataUrl(w.icon)} alt={w.name} title={w.name} draggable={false} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
