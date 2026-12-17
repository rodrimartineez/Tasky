import { useEffect, useState, type ComponentProps, type CSSProperties } from 'react';
import { BeastScene } from '../BeastScene';
import styles from './Altar.module.css';

type SceneProps = ComponentProps<typeof BeastScene>;

const SEEN_KEY = 'tasky.altar.seen';
const RANK_SPAN = 50;
const RANKS = [
  'Iniciado', 'Aspirante', 'Devoto', 'Guardián', 'Custodio', 'Centinela', 'Paladín', 'Templario', 'Vidente', 'Celeste',
  'Astral', 'Arconte', 'Virtud', 'Trono', 'Serafín', 'Querubín', 'Eterno', 'Divino', 'Ascendido', 'Infinito',
];
/** Tono del acento de cada rango: del oro inicial pasa por los colores del cielo y vuelve al oro y blanco del final. */
const HUES = [45, 48, 38, 28, 12, 350, 330, 305, 275, 250, 225, 200, 182, 160, 135, 95, 62, 48, 44, 46];
const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ';

const rankOf = (level: number) => Math.min(RANKS.length - 1, Math.floor(level / RANK_SPAN));

const readSeen = (level: number) => {
  try {
    const v = Number(localStorage.getItem(SEEN_KEY));
    return localStorage.getItem(SEEN_KEY) !== null && v >= 0 && v <= level ? v : level;
  } catch {
    return level;
  }
};

/** Emblema del rango: medalla con una estrella que gana puntas al subir. */
function Emblem({ rank, size }: { rank: number; size: number }) {
  const n = 4 + Math.floor(rank / 3);
  const pts = Array.from({ length: n * 2 }, (_, i) => {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const r = i % 2 ? 9 : 19;
    return `${(24 + r * Math.cos(a)).toFixed(1)},${(24 + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');
  return (
    <svg className={styles.emblem} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id={`em${rank}`} cx="35%" cy="30%" r="80%">
          <stop offset="0" stopColor="#fffdf0" />
          <stop offset="0.45" stopColor="var(--acc-l)" />
          <stop offset="1" stopColor="var(--acc-d)" />
        </radialGradient>
      </defs>
      <circle cx="24" cy="24" r="22.5" fill="#fff6d8" stroke="var(--acc-d)" strokeWidth="1.5" />
      <circle cx="24" cy="24" r="19.5" fill={`url(#em${rank})`} stroke="#fff" strokeWidth="1" strokeDasharray="2 2" />
      <polygon points={pts} fill="#fffdf3" stroke="var(--acc-d)" strokeWidth="1" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Isla del Infinito: un templo celeste, blanco y dorado, con la bestia sobre el altar. Cada 50 niveles superados
 * sube el rango y el templo gana runas, rayos, corona y partículas (src/game/content/island.ts para los niveles).
 */
export function Altar({
  level,
  form,
  egg,
  aura,
  className,
}: {
  /** Niveles del altar ya superados. */
  level: number;
  form: SceneProps['form'];
  egg: SceneProps['egg'];
  aura: number;
  className: string;
}) {
  // Lo que este dispositivo ya había visto: si hay niveles nuevos, el número sube hasta ellos con una ráfaga de luz.
  const [from] = useState(() => readSeen(level));
  const [shown, setShown] = useState(from);
  const [ceremony, setCeremony] = useState(rankOf(level) > rankOf(from));
  const gained = from < level;

  useEffect(() => {
    try {
      localStorage.setItem(SEEN_KEY, String(level));
    } catch {
      /* sin almacenamiento: solo se pierde la celebración */
    }
    const instant = window.matchMedia('(prefers-reduced-motion: reduce)').matches || from >= level;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = instant ? 1 : Math.min(1, (now - t0) / 1600);
      setShown(Math.round(from + (level - from) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, level]);

  useEffect(() => {
    if (!ceremony) return;
    const id = window.setTimeout(() => setCeremony(false), 6000);
    return () => window.clearTimeout(id);
  }, [ceremony]);

  const rank = rankOf(shown);
  const hue = HUES[rank];
  const last = rank === RANKS.length - 1;
  const into = shown - rank * RANK_SPAN;
  const pct = last ? 100 : Math.min(100, (into / RANK_SPAN) * 100);
  const power = rank / (RANKS.length - 1);
  const motes = 14 + rank * 2;
  const beams = 2 + Math.floor(rank / 4);
  const vars = {
    '--acc': `hsl(${hue} 95% 58%)`,
    '--acc-l': `hsl(${hue} 100% 80%)`,
    '--acc-d': `hsl(${hue} 80% 32%)`,
    '--power': power,
  } as CSSProperties;

  return (
    <div className={`${className} ${styles.sky}`} style={vars}>
      <div className={styles.rays} aria-hidden="true" />
      <div className={styles.clouds} aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <div className={styles.motes} aria-hidden="true">
        {Array.from({ length: motes }, (_, i) => (
          <i key={i} style={{ ['--i' as string]: i, ['--n' as string]: motes }} />
        ))}
      </div>

      <div className={styles.wrap}>
        <div className={styles.stage}>
          {Array.from({ length: beams }, (_, i) => (
            <span key={i} className={styles.beam} style={{ ['--b' as string]: i, ['--bn' as string]: beams }} aria-hidden="true" />
          ))}
          {rank >= 2 && (
            <div className={styles.runes} aria-hidden="true">
              {Array.from({ length: 12 }, (_, i) => (
                <span key={i} style={{ ['--a' as string]: `${i * 30}deg` }}>
                  {RUNES[i]}
                </span>
              ))}
            </div>
          )}
          {rank >= 7 && <div className={`${styles.runes} ${styles.runesOuter}`} aria-hidden="true">
            {Array.from({ length: 16 }, (_, i) => (
              <span key={i} style={{ ['--a' as string]: `${i * 22.5}deg` }}>
                {RUNES[(i * 5) % 12]}
              </span>
            ))}
          </div>}

          <svg className={styles.temple} viewBox="0 0 360 380" aria-hidden="true">
            <defs>
              <linearGradient id="marble" x1="0" x2="1">
                <stop offset="0" stopColor="#e9dfc4" />
                <stop offset="0.3" stopColor="#fff" />
                <stop offset="0.7" stopColor="#f4ecd4" />
                <stop offset="1" stopColor="#cdbf94" />
              </linearGradient>
              <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fff3b0" />
                <stop offset="0.5" stopColor="#ffd24a" />
                <stop offset="1" stopColor="#b8780a" />
              </linearGradient>
              <linearGradient id="slab" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fffaf0" />
                <stop offset="1" stopColor="#d8c58c" />
              </linearGradient>
              <linearGradient id="arch" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#fffbe0" />
                <stop offset="0.5" stopColor="var(--acc-l)" />
                <stop offset="1" stopColor="#c99a3c" />
              </linearGradient>
            </defs>
            {/* Arco dorado entre las columnas */}
            <path d="M40 150A140 140 0 0 1 320 150" fill="none" stroke="#9a6408" strokeWidth="14" />
            <path d="M40 150A140 140 0 0 1 320 150" fill="none" stroke="url(#arch)" strokeWidth="10" />
            <path d="M54 150A126 126 0 0 1 306 150" fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="2 6" opacity="0.8" />
            <path d="M180 4l12 14-12 14-12-14z" fill="var(--acc)" stroke="#fff6d8" strokeWidth="2" />
            {/* Columnas de mármol acanaladas con capitel y base dorados */}
            {[26, 306].map((x) => (
              <g key={x}>
                <rect x={x} y="146" width="28" height="158" fill="url(#marble)" stroke="#b9a66a" strokeWidth="1" />
                {[7, 14, 21].map((d) => (
                  <line key={d} x1={x + d} y1="150" x2={x + d} y2="300" stroke="#c9b97f" strokeWidth="1" opacity="0.7" />
                ))}
                <rect x={x - 6} y="130" width="40" height="16" rx="3" fill="url(#gold)" stroke="#9a6408" strokeWidth="1.5" />
                <rect x={x - 3} y="146" width="34" height="5" fill="#c99a3c" />
                <rect x={x - 6} y="298" width="40" height="14" rx="3" fill="url(#gold)" stroke="#9a6408" strokeWidth="1.5" />
              </g>
            ))}
            {/* Plataforma de mármol flotante */}
            <path d="M24 318v18a156 26 0 0 0 312 0v-18a156 24 0 0 1-312 0z" fill="#b9a266" />
            <path d="M24 318a156 24 0 0 1 312 0 156 24 0 0 1-312 0z" fill="url(#slab)" stroke="#fff6d8" strokeWidth="2" />
            <path d="M24 318v18a156 26 0 0 0 312 0v-18" fill="none" stroke="url(#gold)" strokeWidth="3" />
            {/* Altar con la placa grabada */}
            <rect x="96" y="260" width="168" height="60" rx="4" fill="url(#marble)" stroke="#b9a66a" strokeWidth="1" />
            <rect x="90" y="252" width="180" height="12" rx="3" fill="url(#gold)" stroke="#9a6408" strokeWidth="1.5" />
            <rect x="90" y="314" width="180" height="9" rx="2" fill="url(#gold)" stroke="#9a6408" strokeWidth="1.5" />
            <path d="M120 366h120" stroke="#fff" strokeWidth="2" opacity="0.6" />
          </svg>

          <div className={styles.halo} aria-hidden="true" />
          {rank >= 13 && <div className={styles.angelRing} aria-hidden="true" />}
          <div className={styles.beast}>
            {rank >= 8 && (
              <svg className={styles.crown} viewBox="0 0 48 24" aria-hidden="true">
                <path d="M4 20l3-14 9 8 8-12 8 12 9-8 3 14z" fill="url(#gold)" stroke="#9a6408" strokeWidth="1.5" strokeLinejoin="round" />
                <circle cx="24" cy="10" r="2" fill="#fff" />
              </svg>
            )}
            <BeastScene form={form} egg={egg} aura={aura} res={128} fit={1} ground={0.9} bare />
          </div>

          <div className={styles.plaque} aria-label={`Nivel ${level} del altar`}>
            <small>Nivel</small>
            <b>{shown}</b>
          </div>

          {gained && (
            <div className={styles.burst} key={level} aria-hidden="true">
              <i className={styles.flash} />
              {Array.from({ length: 28 }, (_, i) => (
                <i key={i} style={{ ['--a' as string]: `${i * (360 / 28)}deg`, ['--d' as string]: `${90 + ((i * 37) % 70)}px` }} />
              ))}
            </div>
          )}
        </div>

        <div className={styles.rank}>
          <Emblem rank={rank} size={46} />
          <div className={styles.rankInfo}>
            <span className={styles.rankName}>{RANKS[rank]}</span>
            <div
              className={styles.bar}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
              aria-label="Progreso hacia el siguiente rango"
            >
              <i style={{ width: `${pct}%` }} />
            </div>
            <small>{last ? 'Rango máximo alcanzado' : `${RANK_SPAN - into} niveles para ${RANKS[rank + 1]}`}</small>
          </div>
        </div>
      </div>

      {ceremony && (
        <button type="button" className={styles.ceremony} onClick={() => setCeremony(false)}>
          <span className={styles.ceremonyRays} aria-hidden="true" />
          <Emblem rank={rankOf(level)} size={140} />
          <em>¡Nuevo rango!</em>
          <strong>{RANKS[rankOf(level)]}</strong>
          <small>Toca para continuar</small>
        </button>
      )}
    </div>
  );
}
