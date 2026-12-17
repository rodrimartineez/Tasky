import type { BossPattern, EnemyAi, EnemyDef, SpawnRule, StageDef, StageEvent } from '../sim/types';

/**
 * Los seis mundos de elemento, uno por bestia. Cada uno tiene sus propios enemigos (sprites en sprites/art/foes1.ts y
 * foes2.ts), de menos a más fuertes:
 * - 3 normales: bichos pequeños, cada uno con su mecánica de ataque propia (`ai`, sim/world.ts), que no se repite.
 * - 2 élites: con la vida y el tamaño de los gólems y guardianes de antes, también con mecánica propia; dan cofre.
 * - Crías (`extra`): solo salen al partirse otro enemigo al morir.
 * - Jefe de nivel (`boss` del escenario): sale hasta 7 veces por partida (sim/world.ts, `MAP_BOSSES`).
 * - Jefe de hito (`cycleBoss`): una vez en los niveles 7, 14, 28, 35… (content/bosses.ts, `cycleBossFor`).
 * - Jefe del mundo (`worldBoss`): solo en el nivel 21, el más duro de todos.
 * Suelos en sprites/worldGrounds.ts y decoración en sprites/art/worlds.ts.
 */
export type WorldElement = 'fire' | 'water' | 'electric' | 'stone' | 'plant' | 'wind';

const MIN = 60;

type Foe = [id: string, name: string, hp: number, speed: number, damage: number, radius: number, ai: EnemyAi, knockResist: number];

const foe = ([id, name, hp, speed, damage, radius, ai, knockResist]: Foe, xp: number): EnemyDef => ({
  id,
  name,
  sprite: `e_${id}`,
  hp,
  speed,
  damage,
  radius,
  xp,
  ai,
  knockResist,
});

/** Jefe de nivel: como los jefes de escenario de antes (≈ 20.000 de vida), con dos ataques propios. */
const levelBoss = (id: string, name: string, hp: number, attacks: BossPattern[], color: number, minion: string): EnemyDef => ({
  id,
  name,
  sprite: `e_${id}`,
  hp,
  speed: 22,
  damage: 28,
  radius: 18,
  xp: 150,
  ai: 'boss',
  knockResist: 1,
  attacks,
  minion,
  color,
});

/** Jefe de hito (niveles 7, 14, 28…) o del mundo (nivel 21): usa los ataques de los jefes de ciclo. */
const bigBoss = (
  id: string,
  name: string,
  hp: number,
  damage: number,
  radius: number,
  patterns: BossPattern[],
  advanced: BossPattern[],
  color: number,
  minion: string,
): EnemyDef => ({ id, name, sprite: `e_${id}`, hp, speed: 20, damage, radius, xp: 400, ai: 'boss', knockResist: 1, patterns, advanced, minion, color });

interface WorldFoes {
  normals: [Foe, Foe, Foe];
  elites: [Foe, Foe];
  /** Enemigos que no aparecen solos: las crías en que se parten otros al morir (`splitsInto`). */
  extra?: Foe[];
  level: EnemyDef;
  milestone: EnemyDef;
  world: EnemyDef;
}

/**
 * Vida de los jefes grandes (equilibrio del 2026-12-17): con la bestia y 4 armas, el bot no tumbaba a tiempo los
 * 330.000 y 480.000 de antes ni con una cuarta parte de la dureza de un nivel normal. Ahora un nivel de hito es algo
 * más duro que uno normal. El jefe del mundo sale en su vuelta 1 (+25 % de vida, +10 % de daño y ataques avanzados): con
 * menos vida de base ya es el más duro de su mundo.
 */
const MILESTONE_HP = 22_000;
const WORLD_HP = 18_000;

const FOES: Record<WorldElement, WorldFoes> = {
  fire: {
    normals: [
      ['f_cinder', 'Chispa de ceniza', 7, 50, 4, 5, 'kamikaze', 0],
      ['f_lavaslug', 'Babosa de lava', 26, 20, 8, 6, 'trail', 0.4],
      ['f_spitter', 'Escupebrasas', 22, 30, 8, 6, 'lobber', 0.2],
    ],
    elites: [
      ['f_hound', 'Sabueso de magma', 110, 34, 14, 9, 'pounce', 0.5],
      ['f_obsidian', 'Gólem de obsidiana', 180, 18, 18, 10, 'nova', 0.9],
    ],
    level: levelBoss('f_pyrelord', 'Señor de la Pira', 19_500, ['firewall', 'eruption'], 0xff7a3c, 'f_cinder'),
    milestone: bigBoss('f_phoenix', 'Fénix Ceniciento', MILESTONE_HP, 28, 18, ['phoenixdive', 'embers', 'rebirth'], ['flame'], 0xff9a3c, 'f_cinder'),
    world: bigBoss('f_magmarca', 'Magmarca, el Volcán Vivo', WORLD_HP, 36, 22, ['meteors', 'lavafloor', 'geyser'], ['fissure'], 0xff5a1c, 'f_spitter'),
  },
  water: {
    normals: [
      ['wa_droplet', 'Gotita', 5, 50, 5, 5, 'splitter', 0],
      ['wa_crab', 'Cangrejo de río', 24, 32, 9, 6, 'sidestep', 0.3],
      ['wa_puffer', 'Pez globo', 26, 22, 9, 6, 'puffer', 0.2],
    ],
    elites: [
      ['wa_shark', 'Tiburón de río', 110, 38, 14, 9, 'diver', 0.5],
      ['wa_turtle', 'Tortuga de coral', 180, 16, 16, 10, 'shell', 0.9],
    ],
    extra: [['wa_dropling', 'Gotita pequeña', 2, 58, 3, 3.5, 'waver', 0]],
    level: levelBoss('wa_kraken', 'Kraken del Lago', 20_000, ['tentacles', 'bubbles'], 0x5fb8ff, 'wa_droplet'),
    milestone: bigBoss('wa_hydra', 'Hidra de las Mareas', MILESTONE_HP, 26, 18, ['heads', 'lash', 'dive'], ['fangs'], 0x3d9bff, 'wa_crab'),
    world: bigBoss('wa_leviaria', 'Leviaria, la Reina del Lago', WORLD_HP, 34, 22, ['tide', 'gravity', 'spiral'], ['rain'], 0x7fd8ff, 'wa_puffer'),
  },
  electric: {
    normals: [
      ['el_spark', 'Chispita', 6, 56, 5, 5, 'blinker', 0],
      ['el_beetle', 'Escarabajo bobina', 26, 30, 10, 6, 'zigzag', 0.3],
      ['el_orb', 'Orbe estático', 22, 26, 8, 6, 'pulse', 0.4],
    ],
    elites: [
      ['el_hawk', 'Halcón del trueno', 100, 50, 13, 9, 'swoop', 0.4],
      ['el_tesla', 'Gólem tesla', 170, 18, 18, 10, 'beam', 0.85],
    ],
    level: levelBoss('el_sentinel', 'Centinela Voltio', 20_500, ['prism', 'arc'], 0xffd23d, 'el_spark'),
    milestone: bigBoss('el_stormmage', 'Mago de la Tormenta', MILESTONE_HP, 26, 18, ['clones', 'blink', 'snipe'], ['chain'], 0xc8a0ff, 'el_spark'),
    world: bigBoss('el_voltarca', 'Voltarca, el Ojo de la Tormenta', WORLD_HP, 34, 22, ['laser', 'clockwork', 'thunder'], ['echo'], 0xfff06a, 'el_orb'),
  },
  stone: {
    normals: [
      ['st_pebble', 'Guijarro', 12, 28, 6, 5, 'roller', 0.3],
      ['st_mole', 'Topo minero', 28, 28, 10, 6, 'burrow', 0.3],
      ['st_bat', 'Murciélago de cuarzo', 7, 54, 5, 5, 'hitrun', 0],
    ],
    elites: [
      ['st_geode', 'Geoda viviente', 120, 18, 14, 9, 'crystal', 0.9],
      ['st_golem', 'Gólem de roca', 200, 18, 20, 10, 'stomper', 0.9],
    ],
    level: levelBoss('st_gargoyle', 'Rey Gárgola', 21_500, ['wall', 'corridor'], 0xc9b38a, 'st_pebble'),
    milestone: bigBoss('st_colossus', 'Coloso de Granito', MILESTONE_HP, 32, 19, ['quake', 'stomp', 'fist'], ['cage'], 0xc9b38a, 'st_pebble'),
    world: bigBoss('st_golmorak', 'Gólmorak, el Coloso de Cuarzo', WORLD_HP, 38, 22, ['shards', 'rockfall', 'spire'], ['boulder'], 0xe9c6ff, 'st_mole'),
  },
  plant: {
    normals: [
      ['pl_sprout', 'Brote', 8, 32, 7, 5, 'ambush', 0],
      ['pl_beetle', 'Escarabajo hoja', 20, 30, 9, 6, 'charger', 0.3],
      ['pl_pod', 'Vaina espinosa', 26, 20, 8, 6, 'spore', 0.4],
    ],
    elites: [
      ['pl_treant', 'Ent joven', 180, 18, 18, 10, 'snare', 0.85],
      ['pl_flytrap', 'Planta carnívora', 130, 14, 16, 9, 'lure', 1],
    ],
    extra: [['pl_larva', 'Larva', 4, 34, 4, 4, 'chase', 0]],
    level: levelBoss('pl_warden', 'Guardián del Bosque', 20_000, ['roots', 'acorn'], 0x9fd16b, 'pl_sprout'),
    milestone: bigBoss('pl_sporemother', 'Madre Espora', MILESTONE_HP, 26, 18, ['pools', 'infect', 'miasma'], ['spores'], 0xb06bff, 'pl_sprout'),
    world: bigBoss('pl_silvaterra', 'Silvaterra, el Árbol Madre', WORLD_HP, 34, 22, ['eggs', 'brood', 'thornring'], ['nest'], 0x5cc24a, 'pl_beetle'),
  },
  wind: {
    normals: [
      ['wi_puff', 'Nubecilla', 6, 50, 2, 5, 'gust', 0],
      ['wi_gull', 'Gaviota picotazo', 20, 40, 9, 6, 'strafe', 0.1],
      ['wi_feather', 'Plumilla arquera', 22, 30, 8, 6, 'boomerang', 0.2],
    ],
    elites: [
      ['wi_cyclone', 'Ciclón vivo', 110, 40, 12, 9, 'tornado', 0.8],
      ['wi_griffin', 'Grifo', 160, 30, 17, 10, 'leap', 0.7],
    ],
    level: levelBoss('wi_galelord', 'Señor del Vendaval', 20_500, ['sweep', 'cross'], 0xe6f2ff, 'wi_puff'),
    milestone: bigBoss('wi_zephyr', 'Caballero del Céfiro', MILESTONE_HP, 28, 18, ['lunge', 'swords', 'cyclone'], ['downdraft'], 0xbfe8ff, 'wi_puff'),
    world: bigBoss('wi_aeloria', 'Aeloria, la Tempestad Blanca', WORLD_HP, 34, 22, ['tempest', 'gale', 'slow'], ['rewind'], 0xffffff, 'wi_feather'),
  },
};

/** Normales que al morir se parten en dos crías (las de `extra`). */
const SPLITS: Record<string, string> = { wa_droplet: 'wa_dropling', pl_beetle: 'pl_larva' };

/** Enemigos normales, élites y jefes de nivel de los seis mundos (content/enemies.ts los suma a `ENEMY_BY_ID`). */
export const WORLD_ENEMIES: EnemyDef[] = Object.values(FOES).flatMap((f) => [
  ...f.normals.map((n) => ({ ...foe(n, n[2] >= 20 ? 2 : 1), ...(SPLITS[n[0]] ? { splitsInto: SPLITS[n[0]] } : {}) })),
  ...(f.extra ?? []).map((n) => foe(n, 1)),
  ...f.elites.map((e) => foe(e, 10)),
  f.level,
]);

/** Jefes de hito y del mundo (content/bosses.ts los suma a `CYCLE_BOSS_BY_ID`). */
export const WORLD_BOSSES: EnemyDef[] = Object.values(FOES).flatMap((f) => [f.milestone, f.world]);

// ── Tablas de aparición (minutos de tabla: la partida real dura la mitad) ──────────────────────────
const spawn = (enemy: string, from: number, to: number, rateStart: number, rateEnd: number): SpawnRule => ({ enemy, from, to, rateStart, rateEnd });
const ring = (minute: number, enemy: string, count: number): StageEvent => ({ at: minute * MIN, kind: 'ring', enemy, count });

/** Élites cada 75 s de tabla; cada tercera tanda, de a dos (desde el minuto 4). Se alternan las dos del mundo. */
function elites(a: string, b: string): StageEvent[] {
  const out: StageEvent[] = [];
  for (let i = 1, at = 60; at < 30 * MIN; i++, at += 75) {
    out.push({ at, kind: 'elite', enemy: at < 6 * MIN || (at >= 14 * MIN && at < 22 * MIN) ? a : b, count: i % 3 === 0 && at >= 4 * MIN ? 2 : 1 });
  }
  return out;
}

/**
 * Dureza de cada mundo (equilibrio del 2026-12-17). Sus enemigos no cuestan lo mismo: los guijarros que ruedan, los topos
 * que salen bajo los pies o los brotes emboscados matan mucho antes que las chispas de ceniza. Medido con el bot (la
 * frontera de cada mundo frente a la del fuego), se compensa el 70 % de la diferencia: el mundo sigue notándose.
 */
const HARDNESS: Record<WorldElement, number> = { fire: 1, water: 0.81, electric: 0.49, stone: 0.37, plant: 0.42, wind: 0.77 };

function world(id: string, name: string, props: string[], f: WorldFoes, hardness: number): StageDef {
  const [n1, n2, n3] = f.normals.map((n) => n[0]);
  const [e1, e2] = f.elites.map((e) => e[0]);
  return {
    id,
    name,
    price: 0,
    ground: id,
    props,
    spawns: [
      spawn(n1, 0, 10, 0.8, 1.7),
      spawn(n2, 2, 18, 0.3, 1.5),
      spawn(n3, 5, 30, 0.15, 0.8),
      spawn(n1, 10, 30, 1.7, 3),
      spawn(n2, 18, 30, 1.5, 2.6),
      spawn(e2, 14, 30, 0.05, 0.3),
    ],
    boss: f.level.id,
    cycleBoss: f.milestone.id,
    worldBoss: f.world.id,
    hardness,
    events: [
      ring(2.5, n1, 16),
      ring(5, n2, 30),
      ring(8, n3, 24),
      ring(12, n1, 40),
      ring(16, n2, 36),
      ring(22, n3, 40),
      ring(25, n1, 60),
      ...elites(e1, e2),
    ].sort((a, b) => a.at - b.at),
  };
}

export const WORLD_STAGES: Record<WorldElement, StageDef> = {
  fire: world('w_fire', 'Tierras de Ceniza', ['wd_fire_cone', 'wd_fire_vent', 'wd_fire_tree', 'wd_fire_obsidian', 'wd_fire_pool'], FOES.fire, HARDNESS.fire),
  water: world('w_water', 'Lagos Cantores', ['wd_water_lily', 'wd_water_reeds', 'wd_water_stone', 'wd_water_coral', 'wd_water_falls'], FOES.water, HARDNESS.water),
  electric: world('w_electric', 'Cumbres de Tormenta', ['wd_elec_tesla', 'wd_elec_crystal', 'wd_elec_pylon', 'wd_elec_rod', 'wd_elec_plate'], FOES.electric, HARDNESS.electric),
  stone: world('w_stone', 'Picos de Cuarzo', ['wd_stone_boulder', 'wd_stone_quartz', 'wd_stone_amethyst', 'wd_stone_pillar', 'wd_stone_vein'], FOES.stone, HARDNESS.stone),
  plant: world('w_plant', 'Bosque Raíz', ['wd_plant_tree', 'wd_plant_bush', 'wd_plant_mushroom', 'wd_plant_fern', 'wd_plant_roots'], FOES.plant, HARDNESS.plant),
  wind: world('w_wind', 'Islas del Viento', ['wd_wind_bush', 'wd_wind_rock', 'wd_wind_pinwheel', 'wd_wind_windmill', 'wd_wind_cloud'], FOES.wind, HARDNESS.wind),
};
