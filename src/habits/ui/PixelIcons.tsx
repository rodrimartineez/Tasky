import type { ReactElement } from 'react';
import styles from './PixelIcons.module.css';

function renderRows(rows: string[], pal: Record<string, string>, keyPrefix = ''): ReactElement[] {
  const rects: ReactElement[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let w = 1;
      while (row[x + w] === c) w++;
      if (c !== '.') rects.push(<rect key={`${keyPrefix}${x}-${y}`} x={x} y={y} width={w} height={1} fill={pal[c]} />);
      x += w;
    }
  });
  return rects;
}

/** Iconos de píxeles: cada letra de la cuadrícula es un color de su paleta ('.' = vacío). */
function PixelIcon({ rows, pal, size }: { rows: string[]; pal: Record<string, string>; size: number }) {
  const w = rows[0]?.length ?? 16;
  const h = rows.length;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden="true">
      {renderRows(rows, pal)}
    </svg>
  );
}

const BOLT = [
  '........oooooo..',
  '.......owwcbbo..',
  '......owccbbo...',
  '.....owcbbao....',
  '....owcbbao.....',
  '...owcbbaao.....',
  '..owcbbbaaoooo..',
  '.owccbbbbbbbbao.',
  '.ooooooobbbbao..',
  '......obbbaao...',
  '.....obbbaao....',
  '.....obbaao.....',
  '....obbaao......',
  '....obaao.......',
  '...obao.........',
  '...ooo..........',
];

/** Rayo: la energía para jugar (la dan los hábitos). */
export const EnergyIcon = ({ size = 16 }: { size?: number }) => (
  <PixelIcon rows={BOLT} size={size} pal={{ o: '#7c2d12', a: '#ea580c', b: '#fb923c', c: '#fdba74', w: '#fff7ed' }} />
);

const HELIX = [
  '...TT......PP...',
  '...tTTrrrrPPp...',
  '....tTT..PPp....',
  '.....tTPPPp.....',
  '......PPPp......',
  '.....PPpTTT.....',
  '....PPp..tTT....',
  '...PPprrrrtTT...',
  '...PPp....tTT...',
  '....PPp..tTT....',
  '.....PPpTTt.....',
  '......TTTt......',
  '.....TTtPPp.....',
  '....TTt..PPp....',
  '...TTtrrrrPPp...',
  '...TT......PP...',
];

/** Hélice: el ADN (lo dan los hábitos y hace más fuerte a la bestia). */
export const DnaIcon = ({ size = 16 }: { size?: number }) => (
  <PixelIcon rows={HELIX} size={size} pal={{ T: '#2dd4bf', t: '#0f766e', P: '#f472b6', p: '#9d174d', r: '#d6d3d1' }} />
);

/** Pila de tres troncos de leña en perspectiva (24 × 24): 2 abajo + 1 arriba, corteza con relieve y anillos cálidos. */
const LOG_STACK = [
  '........................',
  '........................',
  '........................',
  '........................',
  '..............ooooo.....',
  '...........ooohhhhho....',
  '.......oooohhhhhLLhLo...',
  '......oegefoLLLhLBLLo...',
  '.....oegkkgohLLLdBBdo...',
  '.....ogkrkgfodBBBBbBo...',
  '.....ogkrkgfoBBbbbbohoo.',
  '.....oggkkgobbboooohhho.',
  '.....oogggfooooLLoLhLLLo',
  '...ooeeoooohLLhLLoLBBddo',
  '..oeggggoLLLLLLBBodBBBBo',
  '..ogkkkgoLBdBBBBbobbbbo.',
  '..ogkrrggoBBbBbdobdboo..',
  '..ogkkkgobbbbboooooo....',
  '..ofggggoboooooossss....',
  '..sooooooossssss........',
  '...sssssss..............',
  '........................',
  '........................',
  '........................',
];

/** Leña: salva un día fallado sin romper la racha. */
export const WoodIcon = ({ size = 16 }: { size?: number }) => (
  <PixelIcon
    rows={LOG_STACK}
    size={size}
    pal={{
      o: '#241008',
      d: '#522813',
      b: '#6e381c',
      B: '#8d4c26',
      L: '#b36b39',
      h: '#cf8850',
      e: '#f5d79f',
      f: '#dfad67',
      g: '#c08241',
      k: '#925828',
      r: '#6b3b19',
      s: 'rgba(0,0,0,0.35)',
    }}
  />
);

const FLAME_PAL = { o: '#7c2d12', d: '#b91c1c', R: '#ea580c', Y: '#fbbf24', W: '#fef3c7' };

const FLAME = [
  '.......o........',
  '.......oo.......',
  '......oRo.......',
  '......oRRo......',
  '.....oRRRo..o...',
  '....oRRYRRo.oo..',
  '....oRYYRRooRo..',
  '...oRRYYYRRRRo..',
  '...oRYYWYYRRRo..',
  '..oRRYWWYYYRRRo.',
  '..oRYYWWWYYYRRo.',
  '..oRYWWWWWYYRRo.',
  '..oRYYWWWWYYRo..',
  '...oRYYWWYYRRo..',
  '....ooRRRRRoo...',
  '......ooooo.....',
];

const FLAME_FRAME_2 = [
  '........Y.......',
  '......o.o.......',
  '.....oRRo.......',
  '.....oRYYo..o...',
  '....oRRYRRo.oo..',
  '....oRYYRRooRo..',
  '...oRRYWYYRRRo..',
  '...oRYYWWYYRRo..',
  '..oRRYWWWWYRRo..',
  '..oRYYWWWWWYRRo.',
  '..oRRYWWWWYYRRo.',
  '..oRYYWWWWYYRRo.',
  '...oRYYWWYYRRo..',
  '...oRRYWWYYRo...',
  '....oodRRddoo...',
  '......ooooo.....',
];

const FLAME_FRAME_3 = [
  '....o...o.......',
  '....oo..oo......',
  '.....o..oRo.....',
  '.....o.oRRYo....',
  '....oRoRRYRRo...',
  '...oRRYRYYRRo...',
  '...oRRYYYYRRRo..',
  '..oRRYWYYYRRo...',
  '..oRYYWWYYYRRRo.',
  '..oRYYWWWWYYRRo.',
  '..oRYWWWWWYYRRo.',
  '..oRYYWWWWYYRRo.',
  '...oRYYWWYYRRo..',
  '...oRRYWWYRRo...',
  '....oodRRddoo...',
  '......ooooo.....',
];

/** Llama: un día con el reto cumplido. Con `animated`, parpadea en 3 fotogramas pixel-art. */
export const FlameIcon = ({ size = 16, animated = false }: { size?: number; animated?: boolean }) => {
  if (!animated) return <PixelIcon rows={FLAME} size={size} pal={FLAME_PAL} />;
  return (
    <svg
      className={styles.animatedFlame}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g className={styles.f1}>{renderRows(FLAME, FLAME_PAL, 'f1-')}</g>
      <g className={styles.f2}>{renderRows(FLAME_FRAME_2, FLAME_PAL, 'f2-')}</g>
      <g className={styles.f3}>{renderRows(FLAME_FRAME_3, FLAME_PAL, 'f3-')}</g>
    </svg>
  );
};

const SNOWFLAKE = [
  '.......w........',
  '.....b.w.b......',
  '......bbb.......',
  '..b....c....b...',
  '...b..ccc..b....',
  '.b..bccwccb..b..',
  '..b.cwwwwwc.b...',
  'wbc.cwWKWwc.cbw.',
  '..b.cwwwwwc.b...',
  '.b..bccwccb..b..',
  '...b..ccc..b....',
  '..b....c....b...',
  '......bbb.......',
  '.....b.w.b......',
  '.......w........',
  '................',
];

/** Copo de nieve: día ocupado (racha congelada). */
export const SnowflakeIcon = ({ size = 16 }: { size?: number }) => (
  <PixelIcon
    rows={SNOWFLAKE}
    size={size}
    pal={{ w: '#e0f2fe', W: '#f8fafc', K: '#bae6fd', c: '#38bdf8', b: '#0284c7' }}
  />
);
