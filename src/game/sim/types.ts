import type { EliteTrait, RunEventKind } from '../content/variety';

/**
 * Tipos de la simulación. Todo el estado de una partida es datos planos (sin clases ni referencias a la pantalla):
 * se puede ejecutar sin render (tests, simulador de economía) y serializar (reanudar partidas, Fase 4).
 */

/** Estadísticas del personaje. Las mejoras permanentes (Fase 4) y las pasivas de la partida las modifican. */
export interface Stats {
  maxHp: number;
  /** Vida por segundo. */
  regen: number;
  /** Daño que se resta de cada golpe recibido. */
  armor: number;
  /** Píxeles por segundo. */
  moveSpeed: number;
  /** Multiplicador de daño. */
  might: number;
  /** Multiplicador de área de las armas. */
  area: number;
  /** Multiplicador del tiempo entre ataques (menos = más rápido). */
  cooldown: number;
  /** Multiplicador de velocidad de proyectiles. */
  projSpeed: number;
  /** Multiplicador de duración de los efectos. */
  duration: number;
  /** Proyectiles extra en cada arma. */
  amount: number;
  /** Radio de recogida, en píxeles. */
  pickup: number;
  /** Multiplicador de experiencia. */
  growth: number;
  /** Multiplicador de oro. */
  greed: number;
  critChance: number;
  critMult: number;
  /** Veces que se puede revivir en la partida (con media vida y 3 s de invulnerabilidad). */
  revival: number;
  /** Veces por partida que se pueden repetir las opciones de una subida de nivel. */
  rerolls: number;
  /** Opciones que se pueden descartar para siempre en la partida. */
  banishes: number;
  /** Fracción del daño causado que se recupera como vida. */
  leech: number;
  /** Maldición: multiplica la vida, la velocidad y el número de enemigos (las partidas guardadas antiguas no la tienen). */
  curse: number;
  /** Probabilidad de que un enemigo abatido estalle (Corazón volátil; las partidas guardadas antiguas no la tienen). */
  volatile: number;
  /** Multiplicador de la duración de la furia (las partidas guardadas antiguas no lo tienen). */
  furyTime: number;
}

export const BASE_STATS: Stats = {
  maxHp: 110,
  regen: 0,
  armor: 0,
  moveSpeed: 62,
  might: 1,
  area: 1,
  cooldown: 1,
  projSpeed: 1,
  duration: 1,
  amount: 0,
  pickup: 30,
  growth: 1,
  greed: 1,
  critChance: 0.05,
  critMult: 2,
  revival: 0,
  rerolls: 0,
  banishes: 0,
  leech: 0,
  curse: 1,
  volatile: 0,
  furyTime: 1,
};

/** Valores de un arma en su nivel actual (cada comportamiento usa los que necesita). */
export interface WeaponStats {
  damage: number;
  /** Segundos entre ataques. */
  cooldown: number;
  amount: number;
  /** Enemigos que atraviesa cada proyectil (o saltos de un rayo). */
  pierce: number;
  /** Radio o alcance, en píxeles. */
  area: number;
  speed: number;
  /** Segundos que dura el efecto. */
  duration: number;
  knockback: number;
}

export interface WeaponLevel {
  /** Texto de la mejora que se muestra al subir de nivel. */
  text: string;
  mods: Partial<WeaponStats>;
}

export interface WeaponDef {
  id: string;
  name: string;
  description: string;
  /** Tipo de ataque para el catálogo (p. ej. «Órbita»). Obligatorio en las armas base; las evoluciones heredan el de su base. */
  attack?: string;
  /** Sprite del icono (game/sprites). */
  icon: string;
  base: WeaponStats;
  /** Niveles 2…8: cada uno suma sus `mods` a los valores anteriores (vacío en las evoluciones). */
  levels: WeaponLevel[];
  /** Sprite del proyectil, si no es el de siempre del comportamiento. */
  proj?: string;
  /** Color (0xRRGGBB) de los destellos de la propia arma. */
  color?: number;
  /** Evoluciones: id del arma base, de la que heredan el comportamiento. */
  evolvedFrom?: string;
  /** Segundos entre proyectiles de una misma ráfaga (sin esto, salen todos a la vez). */
  interval?: number;
  /** Probabilidad de crítico propia del arma (se suma a la del jugador). */
  crit?: number;
  /** Regalo: se añade junto al arma base, que se conserva, y no ocupa hueco. */
}

export interface PassiveDef {
  id: string;
  name: string;
  icon: string;
  /** Texto de cada nivel, p. ej. «+10 % de daño». */
  text: string;
  maxLevel: number;
  /** Aplica `level` niveles de la pasiva a las estadísticas. */
  apply(stats: Stats, level: number): void;
}

export type EnemyAi = 'chase' | 'charger' | 'waver' | 'shooter' | 'volley' | 'boss' | 'reaper' | 'egg';

export interface EnemyDef {
  id: string;
  name: string;
  sprite: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xp: number;
  ai: EnemyAi;
  /** 0 = el retroceso le afecta entero; 1 = inmune. */
  knockResist: number;
  /** Al morir se divide en este enemigo (×2). */
  splitsInto?: string;
  /** Jefes: esbirros que invoca (por defecto, osamentas). */
  minion?: string;
  /** Jefes de ciclo (content/bosses.ts): sus ataques, en orden. Sin esto es un jefe de escenario (`attacks`). */
  patterns?: BossPattern[];
  /** Jefes de ciclo: ataques que añaden a partir de la segunda vuelta de la rotación. */
  advanced?: BossPattern[];
  /** Jefes de escenario (content/enemies.ts): sus ataques, en orden, además de invocar esbirros. */
  attacks?: BossPattern[];
  /** Color de los avisos y destellos del jefe. */
  color?: number;
}

/** Ataques de los jefes de ciclo y de escenario (sim/bosses.ts): cada uno es exclusivo de un jefe. */
export type BossPattern =
  // Guardián del Umbral
  | 'portcullis'
  | 'cage'
  | 'slam'
  | 'summon'
  // Madre de la Nidada
  | 'eggs'
  | 'spit'
  | 'brood'
  | 'nest'
  // Coloso de Piedra
  | 'quake'
  | 'stomp'
  | 'wall'
  | 'fist'
  // Mago de las Sombras
  | 'clones'
  | 'blink'
  | 'snipe'
  | 'pentagram'
  // Hidra del Pantano
  | 'heads'
  | 'lash'
  | 'dive'
  | 'fangs'
  // Señor de la Plaga
  | 'pools'
  | 'infect'
  | 'miasma'
  | 'spores'
  // Caballero Espectral
  | 'sweep'
  | 'lunge'
  | 'swords'
  | 'cross'
  // Fauces del Abismo
  | 'gravity'
  | 'spiral'
  | 'bite'
  | 'tentacles'
  // Tejedora del Tiempo
  | 'slow'
  | 'clockwork'
  | 'echo'
  | 'rewind'
  // Jefes de escenario: Roble Anciano, Rey del Pantano, Señor de los Huesos, Titán de Cristal y Señor de la Ceniza
  | 'roots'
  | 'acorn'
  | 'bubbles'
  | 'tide'
  | 'ossuary'
  | 'corridor'
  | 'prism'
  | 'shards'
  | 'firewall'
  | 'eruption'
  // Dragón del Eclipse
  | 'laser'
  | 'meteors'
  | 'flame'
  | 'embers';

/**
 * Modificadores de la partida (HABITS_GUIDE §11), independientes y combinables:
 * - `infinite`: sin La Muerte ni final; la dificultad sigue creciendo. Llegar al minuto 15 (y vencer al jefe en los
 *   niveles de jefe) supera el nivel; la partida acaba al morir o al salir.
 * - `mirror`: enemigos con el doble de vida y de daño, que dan el doble de oro.
 * Sin ninguno: 15 minutos y aparece La Muerte; superarla es llegar al minuto 15 (y vencer al jefe en los niveles de jefe).
 */
export interface RunMods {
  infinite: boolean;
  mirror: boolean;
}

/** Aparición continua de un enemigo entre dos minutos, con ritmo (por segundo) interpolado. */
export interface SpawnRule {
  enemy: string;
  from: number;
  to: number;
  rateStart: number;
  rateEnd: number;
}

export interface StageEvent {
  /** Segundo de la partida en el que ocurre. */
  at: number;
  kind: 'ring' | 'elite';
  enemy: string;
  count: number;
}

export interface StageDef {
  id: string;
  name: string;
  /** Oro para desbloquearlo (0 = disponible desde el principio). */
  price: number;
  /** Clave del suelo (colores en render/renderer.ts) y sprites de la decoración. */
  ground: string;
  props: string[];
  spawns: SpawnRule[];
  /** Jefe del escenario: aparece `MAP_BOSSES.count` veces por partida en momentos al azar (sim/world.ts). */
  boss: string;
  events: StageEvent[];
}

export interface RunConfig {
  seed: number;
  /** Nivel de la partida (1 = la primera que juega el usuario). Ver sim/difficulty.ts. */
  level: number;
  stage: StageDef;
  /** Estadísticas iniciales (personaje + mejoras permanentes). */
  stats: Stats;
  startingWeapon: string;
  /** Armas adicionales con las que se empieza (personajes especiales). */
  bonusWeapons?: string[];
  /** Sprite base del personaje elegido (`<sprite>_0` y `<sprite>_1`). */
  sprite: string;
  /** Modificadores de la partida (por defecto, ninguno). */
  infinite?: boolean;
  mirror?: boolean;
  /** Multiplicador de dificultad sobre la del nivel (arcanos y estudios de equilibrio; el reflejo va aparte). Por defecto 1. */
  difficultyScale?: number;
  /** Jefe de ciclo de esta partida (niveles múltiplos de 7) y vuelta de la rotación (0 = primera). */
  cycleBoss?: { id: string; round: number };
  /** Rasgo del Oráculo: cada carga del Laurel que se rompe estalla en luz (sim/core.ts `SHIELD_BURST`). */
  shieldBurst?: boolean;
  /** Arcanas y darkanas elegidas (hasta dos): sus efectos van en `stats` o los aplica sim/arcana.ts. */
  arcana?: string[];
  /** Multiplicador del oro de la partida (estudios de equilibrio). Por defecto 1. */
  goldScale?: number;
  /**
   * Variedad (content/variety.ts): modificador, sucesos, santuarios, variantes de jefe, rasgos de élite y furia. Solo en
   * las partidas reales; sin ella, la partida es la de siempre (tests y estudios de equilibrio).
   */
  variety?: boolean;
}

export interface WeaponState {
  id: string;
  level: number;
  /** Arma de un santuario: no ocupa ninguno de los huecos de arma. */
  bonus?: boolean;
  stats: WeaponStats;
  /** Segundos hasta el próximo ataque. */
  timer: number;
  /** Daño total causado en la partida (resumen final). */
  dealt: number;
  /** Contador propio de algunas armas (Laurel: bajas hacia la próxima carga; Espada: tajos del combo; Aguijones: aguijones sembrados). */
  step?: number;
  /** Ráfaga en curso: proyectiles que faltan y segundos hasta el siguiente. */
  burst?: number;
  burstT?: number;
  /** Espada de la Victoria: segundo del último contraataque. */
  comboT?: number;
  /** Laurel: bajas ya contadas para recuperar cargas (`step` = las acumuladas desde la última carga). */
  seen?: number;
  /** Atún Cambiante: mejoras de nivel heredadas de las formas anteriores, evoluciones hechas y formas usadas. */
  carry?: Partial<WeaponStats>;
  evos?: number;
  forms?: string[];
  /** Milagro: cronómetro de cada forma. */
  timers?: number[];
  /** Mecha Detonante: granos esparcidos al caminar, en grupos de tres (x, y, segundo en que se dejó). */
  trail?: number[];
  /** Gran Jackpot: caras de los dados de la tirada en curso. */
  rolls?: number[];
}

export interface Player {
  x: number;
  y: number;
  hp: number;
  /** Última dirección de movimiento (para armas direccionales y para orientar el sprite). */
  dirX: number;
  dirY: number;
  moving: boolean;
  /** Segundos de invulnerabilidad tras un golpe. */
  hurtTimer: number;
  /** Segundos de protección exclusiva tras revivir (también protege del tajo de La Muerte). */
  reviveTimer?: number;
  /** Resurrecciones ya gastadas (recomputeStats las descuenta de las que dan las pasivas). */
  revivalsUsed?: number;
  /** Pasivas agotadas (el Tiramisú tras su última resurrección): ya no ocupan hueco ni se ofrecen, pero siguen contando para las evoluciones. */
  spentPassives?: string[];
  /** Sarabanda de la curación: vida recuperada que aún no se ha convertido en daño a los enemigos cercanos. */
  healBlast?: number;
  /** Heredero del destino: bajas con fuego sin canjear y escalones ya ganados. */
  heirKills?: number;
  heirSteps?: number;
  /** Cargas del escudo (Laurel): cada una absorbe un golpe entero. */
  shield?: number;
  /** Segundos seguidos en movimiento (Viento Sacro). */
  moveTime?: number;
  /** Curación de las armas que aún puede aplicarse este segundo (tope por segundo, como el robo de vida). */
  healPool?: number;
  /** Robo de vida que aún puede curar este segundo (tope: 1 % de la vida máxima por segundo). */
  leechPool?: number;
  level: number;
  xp: number;
  xpNext: number;
  stats: Stats;
  weapons: WeaponState[];
  /** `bonus`: pasiva de un santuario; no ocupa hueco de pasiva. */
  passives: { id: string; level: number; bonus?: boolean }[];
  /** Repeticiones y descartes que quedan en la partida (las partidas guardadas antiguas no los tienen). */
  rerolls: number;
  banishes: number;
  /** Ids de armas y pasivas descartadas: no vuelven a ofrecerse. */
  banished: string[];
}

export interface Enemy {
  uid: number;
  def: EnemyDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  speed: number;
  radius: number;
  elite: boolean;
  /** Veterano (Fase 8): aparición normal reforzada, cada vez más frecuente con los minutos. */
  champion?: boolean;
  /** Élite poseído por un ánima (Almas en Pena): lucha por el jugador contra los enemigos. */
  ally?: boolean;
  /** Retroceso pendiente. */
  kx: number;
  ky: number;
  /** Segundos de destello tras un golpe. */
  flash: number;
  /** Temporizadores del comportamiento. */
  t1: number;
  t2: number;
  /** Estado del comportamiento (p. ej. 0 acercarse, 1 preparar, 2 embestir). */
  state: number;
  vx: number;
  vy: number;
  /** Segundos congelado (no se mueve ni hace daño). */
  freeze?: number;
  /** Segundos ralentizado (mitad de velocidad). */
  chill?: number;
  /** Reloj de Escarcha: daño recibido dentro del tiempo detenido, que se le devuelve al reanudarse. */
  echo?: number;
  /** Segundos aterrado por un ánima: huye del jugador (los jefes y los huevos no). */
  fear?: number;
  /** Multiplicador permanente de velocidad (Himno Estelar: −5 % por golpe, hasta 0,2). */
  sap?: number;
  /** Segundos hasta que un arma de contacto continuo (orbes, aura) puede volver a golpearlo. */
  contactCd: number;
  /** Égida Espejo: hasta qué segundo no vuelve a recibir su empujón (así puede cruzarla). */
  shoveT?: number;
  /** Anillo Infernal: segundos que le quedan ardiendo, hasta el próximo daño, arma que lo prendió y daño por tick. */
  burn?: number;
  burnT?: number;
  burnW?: number;
  burnD?: number;
  /** Aguijones de Ámbar clavados (al llegar al tope estalla) y segundos hasta que se caen. */
  stings?: number;
  stingT?: number;
  /** Marca de la última consulta espacial que lo devolvió (evita repetidos). */
  stamp: number;
  dead: boolean;
  /** Jefes de ciclo: ataque en curso (índice), su cronómetro interno y un ángulo de trabajo. */
  pattern?: number;
  sub?: number;
  aim?: number;
  /** Jefes de ciclo: punto de destino o de referencia del ataque en curso. */
  tx?: number;
  ty?: number;
  /** Élites (variedad): rasgo y su cronómetro. */
  trait?: EliteTrait;
  traitT?: number;
  /** Jefes del escenario (variedad): enfurecido o con escolta. */
  variant?: 'enraged' | 'escort';
}

export type ProjKind =
  | 'bolt'
  | 'lance'
  | 'orbit'
  | 'bomb'
  | 'enemyShot'
  /** Látigo y tajos: daño instantáneo en un sector; el proyectil es solo el destello. */
  | 'slash'
  /** Cae del cielo (o en diagonal) y, al llegar, estalla o deja un charco. */
  | 'meteor'
  /** Zona en el suelo que daña cada cierto tiempo a lo que hay dentro. */
  | 'cloud'
  /** Atraviesa y rebota en los bordes de la pantalla. */
  | 'bounce'
  /** Remolino que persigue enemigos y daña al tocar. */
  | 'critter'
  /** Columna vertical de luz que sigue al jugador. */
  | 'column'
  /** Haz o rayo instantáneo (el daño ya se ha hecho): solo se dibuja de (sx, sy) a (tx, ty). */
  | 'ray'
  /** Llamarada que avanza, crece y se apaga. */
  | 'flare'
  /** Atún que salta desde abajo, rebota en los lados y luego se queda junto al jugador. */
  | 'leap'
  /** Ánima (Almas en Pena) que posee a un enemigo y salta de uno a otro, o espectro aliado de la Legión de Ánimas. */
  | 'wisp'
  /** Galaxia que gira sobre toda la pantalla. */
  | 'galaxy'
  /** Onda expansiva (Martillo Sísmico): crece desde (sx, sy) hasta `orbitR` y golpea una vez a cada enemigo. */
  | 'wave'
  /** Esfera que viaja a (tx, ty) y se abre en un vórtice de radio `orbitR` que atrae y daña (Singularidad). */
  | 'vortex'
  /** Esfera de tiempo detenido (Reloj de Escarcha): congela lo que entra en `radius` y `life` s después le devuelve el eco del daño recibido. */
  | 'dial'
  /** Aguijón de Ámbar: recto (o buscando presa en la Colmena) y se clava en el primer enemigo que toca. */
  | 'sting'
  /** Ariete Rúnico: embiste en línea recta apartando a los enemigos; en la Prensa de Runas, dos bloques los juntan (`sx` = 1: el que aplasta). */
  | 'ram'
  /** Dado del Destino: vuela en arco de (sx, sy) a (tx, ty) y, al caer, saca una cara (`orbitR`, 1–6). */
  | 'die'
  /** Chispa de la Mecha Detonante: recorre `path` (x, y, …) haciendo estallar cada grano. */
  | 'fuse'
  /** Espejo de la Égida: arco alrededor del jugador que refleja los proyectiles enemigos (`orbitR` = radio). */
  | 'mirror';

export interface Projectile {
  kind: ProjKind;
  sprite: string;
  weapon: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  life: number;
  pierce: number;
  knockback: number;
  /** Ángulo de dibujo (y de órbita). */
  angle: number;
  /** Órbita: radio alrededor del jugador. */
  orbitR: number;
  /** Bomba, meteorito y mina: origen, destino y duración total (en nubes y haces, `total` es el cronómetro del daño). */
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  total: number;
  /** Enemigos ya golpeados por este proyectil. */
  hit: number[];
  /** Rebotes que le quedan hacia otro enemigo cercano (Vals de perlas, Voluntad azul de hierro). */
  bounces?: number;
  /** Color del haz (rayos) o del charco. */
  color?: number;
  /** Al golpear o al caer deja un charco de este radio (formas del atún). */
  splash?: number;
  /** Disparo enemigo que los ataques del jugador pueden destruir (flechas y espinas de enemigos normales). */
  soft?: boolean;
  /** Recorrido de la chispa de la Mecha Detonante: pares (x, y). */
  path?: number[];
  dead: boolean;
}

export type PickupKind = 'xp' | 'coin' | 'heart' | 'chest' | 'magnet';

export interface Pickup {
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
  /** Ya vuela hacia el jugador. */
  pulled: boolean;
  dead: boolean;
}

/** Efectos visuales que la simulación emite y el render consume (sin efecto en el juego). */
export type Fx =
  /** `boss`: golpe a un jefe de ciclo o del escenario (el render pone la cifra sobre su cabeza). */
  | { type: 'number'; x: number; y: number; value: number; crit: boolean; player: boolean; boss?: 'cycle' | 'stage' }
  | { type: 'puff'; x: number; y: number; color: number; count: number }
  /** Impacto animado de un arma: sprites `<sprite>_0`, `_1` y `_2` (anticipación, impacto, disipación). */
  | { type: 'hit'; x: number; y: number; sprite: string }
  /** `fire`: explosión de un arma de fuego (el render la dibuja como bola de fuego). */
  | { type: 'ring'; x: number; y: number; radius: number; color: number; fire?: boolean }
  | { type: 'line'; x: number; y: number; x2: number; y2: number; color: number }
  | { type: 'shake'; power: number }
  /** Resurrección: el render anima al héroe y un halo dorado mientras la simulación hace una pausa breve. */
  | { type: 'revive'; x: number; y: number }
  /** Muerte de un enemigo: 0 normal, 1 élite o veterano, 2 jefe (destello, chispas y, en los grandes, onda). */
  | { type: 'death'; x: number; y: number; size: 0 | 1 | 2 }
  /** Subida de poder en el jugador (nivel, sobremejora, evolución): columna de luz y chispas; `power` 1–3. */
  | { type: 'surge'; x: number; y: number; color: number; power: number }
  /** Destello de toda la pantalla (`power` 0–1). */
  | { type: 'flash'; color: number; power: number }
  /** Pausa de impacto: la partida va a cámara lenta unos instantes (solo con pantalla; la simulación no cambia). */
  | { type: 'hitstop'; seconds: number };

/**
 * Zona de peligro de los jefes. Se avisa hasta `at`; entonces:
 * - `blast` (por defecto): estalla una vez en su círculo. `ring`: estalla en la corona entre `inner` y `radius`.
 * - `zone`: hace daño mientras dura (hasta `until`). `slow`: ralentiza mientras dura.
 * - `beam`: rayo de (x, y) a (x2, y2) con grosor `radius`, activo hasta `until`.
 */
export interface Hazard {
  x: number;
  y: number;
  at: number;
  radius: number;
  damage: number;
  kind?: 'blast' | 'ring' | 'zone' | 'slow' | 'beam';
  until?: number;
  inner?: number;
  x2?: number;
  y2?: number;
  color?: number;
  /** Meteoritos (variedad): al estallar también hacen este daño a los enemigos del círculo. */
  enemyDamage?: number;
}

/** Elección fuera del inventario de un santuario: pasiva, arma nueva o evolución lista. */
export type PickKind = 'passive' | 'weapon' | 'evolution';

export interface UpgradeChoice {
  /** `form`: forma del Atún Cambiante que se elige tras su evolución. */
  kind: 'weapon' | 'passive' | 'gold' | 'heal' | 'evolution' | 'purge' | 'form';
  id: string;
  name: string;
  icon: string;
  /** Nivel que tendrá al elegirla (1 = nueva). */
  level: number;
  text: string;
  /** Si al elegirla se completa una evolución (arma al máximo + pasiva): nombre del arma evolucionada. */
  evolves?: string;
  /** Pasiva extra de un santuario: se elige fuera del inventario (no ocupa hueco). */
  bonus?: boolean;
}

/** `purge`: eligiendo qué armas y pasivas eliminar (mejora especial). `shrine`: eligiendo la oferta de un santuario. */
export type Phase = 'playing' | 'levelup' | 'purge' | 'shrine' | 'dead';

export interface World {
  /** Mitad del ancho y del alto de lo que se ve en pantalla, en píxeles del juego (lo fija el dibujado; sin él, una vista por defecto). */
  view?: { hw: number; hh: number };
  config: RunConfig;
  rngState: number;
  phase: Phase;
  /** Segundos de partida. */
  time: number;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  pickups: Pickup[];
  fx: Fx[];
  nextUid: number;
  kills: number;
  gold: number;
  /** Subidas de nivel pendientes de elegir. */
  pendingLevels: number;
  /** Evoluciones del Atún Cambiante pendientes de elegir forma (índice del arma en `player.weapons`). */
  pendingForms?: number[];
  choices: UpgradeChoice[];
  /** Últimas mejoras concedidas por un cofre (la interfaz las muestra y las vacía). */
  chestRewards: UpgradeChoice[];
  /** Oro del último cofre (se muestra con sus mejoras). */
  chestGold?: number;
  /** Segundos de pausa de la simulación tras una resurrección (el render anima el momento). */
  reviveFreeze?: number;
  /** Oleadas ya empezadas (cada minuto, sim/core.ts WAVES). */
  waves?: number;
  /** Nivel del personaje desde el que se ofrece una vez la mejora de eliminar (solo en ~1 de cada 5 partidas). */
  purgeAt?: number;
  /** Elecciones fuera del inventario pendientes (santuarios), en orden. */
  pendingPicks?: PickKind[];
  /** Santuarios raros ya usados en esta partida (solo se ofrecen una vez). */
  rareShrinesUsed?: string[];
  /** Acumuladores de aparición por regla y siguiente evento del escenario. */
  spawnAcc: number[];
  nextEvent: number;
  /**
   * Segundos (reales) en que aparecen los jefes del escenario, cuántos han salido ya y el segundo del jefe de nivel. Se
   * sortean en cada partida (sim/world.ts `bossSchedule`).
   */
  bossTimes?: number[];
  bossesSpawned?: number;
  cycleBossAt?: number;
  bossAlive: boolean;
  /** Se llegó al minuto 15 (sin modo infinito): ha aparecido La Muerte. */
  completed?: boolean;
  /** Jefe de ciclo: 0 = no ha aparecido, 1 = vivo, 2 = vencido. */
  cycleBoss?: number;
  /** Se ha abierto el cofre del jefe de nivel: desde entonces (y a partir del minuto 15) puede llegar La Muerte. */
  levelChestOpened?: boolean;
  /** Modo infinito: vueltas completas a los eventos del escenario. */
  eventLoops?: number;
  /** Ataques de jefe retardados (zonas que estallan tras un aviso). */
  hazards?: Hazard[];
  /** El jugador pisa una zona que ralentiza (se recalcula en cada paso). */
  slowed?: boolean;
  /** Segundo en que la última andanada de flechas empezó a tensarse (los arqueros se turnan: sim/world.ts). */
  volleyAt?: number;
  /** Estallidos pendientes del Corazón volátil (sim/core.ts `detonateVolatile`). */
  volatile?: { x: number; y: number; power: number; big: boolean }[];
  // ── Variedad (content/variety.ts, sim/variety.ts); solo con `config.variety`.
  /** Modificador de la partida. */
  modifier?: string;
  /** Sucesos sorteados (segundos reales) y cuántos han empezado. */
  runEvents?: { at: number; kind: RunEventKind }[];
  runEventsDone?: number;
  /** Lluvia de meteoritos en curso: hasta cuándo y segundo del siguiente. */
  meteorsUntil?: number;
  meteorNext?: number;
  /** Eclipse en curso: hasta cuándo. */
  eclipseUntil?: number;
  /** Santuarios: momentos sorteados, cuántos han salido, el que está en el mapa y las ofertas que se eligen. */
  shrineTimes?: number[];
  shrinesSpawned?: number;
  shrine?: { x: number; y: number; until: number };
  shrineOffers?: string[];
  /** Huecos extra de santuario: un séptimo hueco de arma y/o de pasiva. */
  extraWeaponSlot?: boolean;
  extraPassiveSlot?: boolean;
  /** El último jefe del escenario salió con variante (el siguiente sale normal). */
  lastBossVariant?: boolean;
  /** Racha: bajas seguidas sin recibir daño, y segundo hasta el que dura la furia activa. */
  streak?: number;
  furyUntil?: number;
  /** Racha con la que acabó la última furia (o con la que se reinició): las bajas se cuentan desde ahí. */
  furyBase?: number;
  /** Furias seguidas en la racha actual (un golpe la reinicia): cada una dura más. */
  furyChain?: number;
  /** Aviso en pantalla (suceso, jefe enfurecido…) y hasta cuándo se muestra. */
  notice?: { text: string; until: number };
}

export interface RunResult {
  /** Nivel superado: llegó al minuto 15 en modo normal (y venció al jefe de ciclo, si lo había). */
  won: boolean;
  /** Llegó al minuto 15 (apareció La Muerte). */
  completed: boolean;
  mods: RunMods;
  time: number;
  level: number;
  kills: number;
  /** Oro total, incluida la bonificación por supervivencia. */
  gold: number;
  survivalBonus: number;
  weapons: { id: string; level: number; dealt: number }[];
}

/** Duración máxima de una partida (15 minutos desde el 12/11/2026; antes 30). */
export const RUN_SECONDS = 15 * 60;
/**
 * Las tablas de contenido (apariciones, eventos, jefe de ciclo, escalada) siguen escritas para 30 minutos: el
 * reloj de la partida avanza ×2 sobre ellas (`w.time * TIMELINE` = segundos de esas tablas).
 */
export const TIMELINE = 2;
export const MAX_WEAPONS = 6;
export const MAX_PASSIVES = 6;
/** Huecos de la partida: los seis de siempre más el extra que da un santuario. */
export const weaponLimit = (w: World) => MAX_WEAPONS + (w.extraWeaponSlot ? 1 : 0);
export const passiveLimit = (w: World) => MAX_PASSIVES + (w.extraPassiveSlot ? 1 : 0);
