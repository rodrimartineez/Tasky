import type { ReactElement } from 'react';

/** Iconos de píxeles de 16 × 16: cada letra de la cuadrícula es un color de su paleta ('.' = vacío). */
function PixelIcon({ rows, pal, size }: { rows: string[]; pal: Record<string, string>; size: number }) {
  const rects: ReactElement[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let w = 1;
      while (row[x + w] === c) w++;
      if (c !== '.') rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={w} height={1} fill={pal[c]} />);
      x += w;
    }
  });
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      {rects}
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

const LOG = [
  '................',
  '..........gG....',
  '...........g....',
  '..oooooooooooo..',
  '.oheeeoLLLLLLLo.',
  'oheffeeoLBLLBLLo',
  'oeffkfeoBBBBBBBo',
  'oefkkfeoBdBBBdBo',
  'oefkkfeoBBBBBBBo',
  'oeffffeoBBdBBBBo',
  '.oeffeoddddddddo',
  '..oeeoddddddddo.',
  '...ooooooooooo..',
  '...ssssssssss...',
];

/** Leña: salva un día fallado sin romper la racha. */
export const WoodIcon = ({ size = 16 }: { size?: number }) => (
  <PixelIcon
    rows={LOG}
    size={size}
    pal={{
      o: '#3b1d0e',
      d: '#6b3a1c',
      B: '#8b5a2b',
      L: '#b07a44',
      e: '#e8c48a',
      f: '#c9955a',
      k: '#8b5a2b',
      h: '#f6dcae',
      g: '#4d7c0f',
      G: '#84cc16',
      s: 'rgba(0,0,0,0.3)',
    }}
  />
);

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

/** Llama: un día con el reto cumplido. */
export const FlameIcon = ({ size = 16 }: { size?: number }) => (
  <PixelIcon rows={FLAME} size={size} pal={{ o: '#7c2d12', R: '#ea580c', Y: '#fbbf24', W: '#fef3c7' }} />
);
