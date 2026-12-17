import type { GroundStyle } from './atlas';

/** Partículas de ambiente del escenario (hojas, luciérnagas, polvo, destellos, brasas). */
export interface Ambient {
  colors: number[];
  vx: number;
  vy: number;
  /** Amplitud del vaivén lateral. */
  sway: number;
  alpha: number;
  /** Parpadeo (luces) en vez de brillo fijo. */
  twinkle?: boolean;
  /** Sprite de la partícula (por defecto, un píxel): hojas, burbujas, plumas… Se tiñe con `colors`. */
  sprite?: string;
  /** Escala del sprite (por defecto 0,5 para el píxel y 1 para un sprite). */
  scale?: number;
  /** Giro continuo en rad/s (hojas, plumas). */
  spin?: number;
  /** Mezcla aditiva: chispas y brasas brillan sobre el suelo. */
  additive?: boolean;
  /** Otras clases de partícula que conviven con la principal (se reparten por turnos). */
  more?: Omit<Ambient, 'more' | 'lightning'>[];
  /** Relámpagos: segundos medios entre destellos de pantalla. */
  lightning?: number;
}

/** Velo de color sobre toda la escena (niebla, penumbra…): da el ambiente propio del escenario. */
export interface Tint {
  color: number;
  alpha: number;
}

/** Suelo de cada escenario (`StageDef.ground`): dibujo de la baldosa, fondo, velo, densidad de decoración y partículas. */
export const GROUNDS: Record<string, GroundStyle & { background: number; ambient: Ambient; tint: Tint; density: number }> = {
  // Bosque: hierba esmeralda y luz cálida, con hojas y polen a la deriva.
  t_grass: {
    base: '#1f3d28',
    light: '#2c5636',
    dark: '#15291b',
    accent: '#e0c24f',
    pattern: 'grass',
    background: 0x12201a,
    ambient: { colors: [0x9fd45a, 0xe0c24f], vx: 6, vy: 9, sway: 10, alpha: 0.55 },
    tint: { color: 0xffe9a0, alpha: 0.03 },
    density: 0.42,
  },

  // ── Mundos de elemento (escenarios de exploración libre, content/worlds.ts) ──
  // Fuego: basalto con grietas de lava, brasas que suben y humo.
  w_fire: {
    base: '#1c1412',
    light: '#2a1d19',
    dark: '#0e0807',
    accent: '#ff5a1a',
    extra: '#ffd25e',
    pattern: 'lava',
    background: 0x0a0605,
    ambient: {
      colors: [0xff7a2a, 0xffc35e],
      sprite: 'wp_ember',
      additive: true,
      twinkle: true,
      vx: 5,
      vy: -22,
      sway: 6,
      alpha: 0.9,
      more: [{ colors: [0x4a4440, 0x6a625c], sprite: 'wp_smoke', scale: 1.4, vx: 8, vy: -9, sway: 8, alpha: 0.32 }],
    },
    tint: { color: 0x8a2200, alpha: 0.12 },
    density: 0.4,
  },
  // Agua: arena mojada con charcas, burbujas y destellos de luz.
  w_water: {
    base: '#8a8266',
    light: '#a39a78',
    dark: '#625b46',
    accent: '#6fd0d4',
    extra: '#2a86ad',
    tertiary: '#4f9a4f',
    pattern: 'shallows',
    background: 0x2a3a3a,
    ambient: {
      colors: [0xbfeeff, 0x8fd8f0],
      sprite: 'wp_bubble',
      vx: 0,
      vy: -9,
      sway: 6,
      alpha: 0.65,
      more: [{ colors: [0xffffff, 0xbff4ff], sprite: 'wp_glint', twinkle: true, vx: 0, vy: 0, sway: 1, alpha: 0.95 }],
    },
    tint: { color: 0x3aa0c8, alpha: 0.08 },
    density: 0.4,
  },
  // Electricidad: pizarra con circuitos luminosos, chispas y relámpagos.
  w_electric: {
    base: '#1b2230',
    light: '#273248',
    dark: '#0d121b',
    accent: '#38d8ff',
    extra: '#e8fbff',
    tertiary: '#ffe066',
    pattern: 'circuit',
    background: 0x080b12,
    ambient: {
      colors: [0xffe066, 0x9ff0ff],
      sprite: 'wp_spark',
      additive: true,
      twinkle: true,
      vx: 0,
      vy: 0,
      sway: 16,
      alpha: 0.95,
      lightning: 7,
    },
    tint: { color: 0x2a3aa8, alpha: 0.12 },
    density: 0.36,
  },
  // Piedra: roca partida con guijarros y cuarzo, polvo en suspensión y destellos de cristal.
  w_stone: {
    base: '#4a4540',
    light: '#5e5850',
    dark: '#2e2a27',
    accent: '#ffd6ee',
    extra: '#b07cff',
    pattern: 'quartz',
    background: 0x1c1a18,
    ambient: {
      colors: [0xcfc6b8, 0xa89f92],
      vx: 7,
      vy: 1,
      sway: 3,
      alpha: 0.38,
      more: [{ colors: [0xffffff, 0xd6b0ff], sprite: 'wp_glint', twinkle: true, vx: 0, vy: 0, sway: 1, alpha: 0.95 }],
    },
    tint: { color: 0x6a5a8a, alpha: 0.07 },
    density: 0.38,
  },
  // Planta: prado con flores y raíces, hojas y pétalos que caen y luciérnagas.
  w_plant: {
    base: '#2c5a30',
    light: '#3a7a3c',
    dark: '#1b3a22',
    accent: '#ff8fc8',
    extra: '#6a4528',
    tertiary: '#ffe27a',
    pattern: 'meadow',
    background: 0x142a18,
    ambient: {
      colors: [0x8fd45a, 0xe0b050, 0x5ab04a],
      sprite: 'wp_leaf',
      spin: 1.5,
      vx: 8,
      vy: 12,
      sway: 14,
      alpha: 0.85,
      more: [
        { colors: [0xffa0d0, 0xffffff], sprite: 'wp_petal', spin: 2, vx: 6, vy: 10, sway: 12, alpha: 0.85 },
        { colors: [0xf4ff8a], sprite: 'wp_firefly', additive: true, twinkle: true, vx: 0, vy: -2, sway: 9, alpha: 1 },
      ],
    },
    tint: { color: 0xfff0a0, alpha: 0.04 },
    density: 0.44,
  },
  // Viento: césped pálido sobre una nube, con estelas de aire, plumas y jirones.
  w_wind: {
    base: '#a4cdc9',
    light: '#cfe9e5',
    dark: '#7ba9aa',
    accent: '#ffffff',
    extra: '#e6f7f5',
    tertiary: '#8fc08a',
    pattern: 'cloud',
    background: 0x7ba9aa,
    ambient: {
      colors: [0xffffff, 0xdff8ff],
      sprite: 'wp_streak',
      vx: 70,
      vy: 5,
      sway: 2,
      alpha: 0.6,
      more: [
        { colors: [0xffffff, 0xeaf6ff], sprite: 'wp_feather', spin: 0.9, vx: 14, vy: 6, sway: 10, alpha: 0.9 },
        { colors: [0xffffff], sprite: 'wp_wisp', scale: 1.3, vx: 22, vy: -2, sway: 4, alpha: 0.4 },
      ],
    },
    tint: { color: 0xc8f0ff, alpha: 0.08 },
    density: 0.4,
  },
};
