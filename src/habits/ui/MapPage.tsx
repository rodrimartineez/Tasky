import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Egg, Footprints, Skull } from 'lucide-react';
import { STAGES } from '../../game/content/stages';
import { stagePreviewUrl } from '../../game/sprites/preview';
import { bossEggs, mapOf, MAP_TILES, ZONE_TILES } from '../core/map';
import { EGG_INFO } from '../core/beast';
import { useEconomy, useHabits } from '../state/store';
import { BeastScene } from './BeastScene';
import { useBeast } from './useBeast';
import styles from './MapPage.module.css';

const n = (x: number) => x.toLocaleString('es-ES');

/** Pestaña Mapa (fase 5): los pasos mueven a la bestia por las zonas; cada zona acaba en un jefe que guarda un huevo. */
export function MapPage() {
  const eco = useEconomy();
  const data = useHabits((s) => s.data);
  const { choice, beast } = useBeast();
  const map = useMemo(() => mapOf(eco, data, choice), [eco, data, choice]);
  const here = useRef<HTMLDivElement>(null);
  useEffect(() => {
    here.current?.scrollIntoView({ block: 'center' });
  }, []);

  if (!choice)
    return (
      <div className={styles.empty}>
        <p>Elige tu huevo en la pestaña Bestia para empezar a recorrer el mapa.</p>
        <Link to="/habits/bestia">Ir a Bestia</Link>
      </div>
    );

  const eggs = bossEggs(choice.egg);
  const mist = map.zone >= STAGES.length;
  const zoneName = mist ? 'Bruma profunda' : STAGES[map.zone].name;
  const marker = (
    <div className={styles.beast} ref={here}>
      <BeastScene form={beast.stage} egg={choice.egg} aura={beast.aura} progress={beast.stage === 'egg' ? beast.progress : 0} crop bare />
    </div>
  );

  return (
    <div className={styles.page}>
      <header className={styles.status}>
        <div>
          <b>{zoneName}</b>
          <small>{mist ? `Casilla ${map.tile - MAP_TILES + 1} de la bruma` : `Casilla ${(map.tile % ZONE_TILES) + 1} de ${ZONE_TILES}`}</small>
        </div>
        {map.atBoss ? (
          <p>
            <Skull size={14} /> El jefe te cierra el paso: <b>gana una partida</b> en Jugar para vencerle. Llevas {n(map.toward)}{' '}
            pasos guardados.
          </p>
        ) : (
          <p>
            <Footprints size={14} /> {n(map.toward)} / {n(map.cost)} pasos hasta la siguiente casilla
          </p>
        )}
        {!map.atBoss && (
          <span className={styles.bar}>
            <span style={{ width: `${Math.min(100, (map.toward / map.cost) * 100)}%` }} />
          </span>
        )}
      </header>

      <ol className={styles.zones}>
        {STAGES.map((stage, z) => {
          const fog = z > map.zone;
          return (
            <li key={stage.id} className={`${styles.zone} ${fog ? styles.fog : ''}`} style={{ backgroundImage: `url(${stagePreviewUrl(stage)})` }}>
              <h2>{fog && z > map.zone + 1 ? '???' : stage.name}</h2>
              <ol className={styles.tiles}>
                {Array.from({ length: ZONE_TILES }, (_, k) => {
                  const i = z * ZONE_TILES + k;
                  const boss = k === ZONE_TILES - 1;
                  const beaten = boss && map.bossesBeaten > z;
                  const state = i < map.tile ? styles.done : i === map.tile ? styles.current : '';
                  return (
                    <li key={k} className={`${styles.tile} ${boss ? styles.boss : ''} ${state}`}>
                      {i === map.tile && marker}
                      {boss && (beaten && z < eggs.length ? <Egg size={18} /> : <Skull size={18} />)}
                    </li>
                  );
                })}
              </ol>
              {z < eggs.length && (
                <small className={styles.reward}>
                  {map.bossesBeaten > z ? `Huevo encontrado: ${EGG_INFO[eggs[z]].label.toLowerCase()}` : 'Su jefe guarda un huevo'}
                </small>
              )}
            </li>
          );
        })}
        <li className={`${styles.zone} ${styles.mist} ${mist ? '' : styles.fog}`}>
          <h2>Bruma profunda</h2>
          <p>Sin final: cada casilla cuesta más que la anterior.</p>
          {mist && marker}
        </li>
      </ol>

      {map.eggs.length > 0 && (
        <footer className={styles.found}>
          <b>Huevos encontrados</b>
          <div>
            {map.eggs.map((k) => (
              <span key={k} className={styles.egg} title={EGG_INFO[k].label}>
                <BeastScene form="egg" egg={k} crop bare />
              </span>
            ))}
          </div>
          <small>Podrás criarlos más adelante.</small>
        </footer>
      )}
    </div>
  );
}
