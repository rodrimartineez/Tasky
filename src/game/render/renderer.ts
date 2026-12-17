// La CSP de producción (public/_headers) prohíbe eval; este módulo hace que PixiJS genere sus shaders sin él.
import 'pixi.js/unsafe-eval';
import { Application, CanvasSource, Container, Rectangle, Sprite, Texture, TilingSprite, type ApplicationOptions } from 'pixi.js';
import { behaviourOf, hitFxOf, WEAPON_BY_ID } from '../content/weapons';
import { OVER_TIER_COLORS, overLevels, overTier } from '../sim/upgrades';
import { COLUMN_HALF, DICE, MIRROR, WRAITH, emberRadius } from '../sim/weapons';
import { VOLLEY } from '../sim/world';
import { FURY_ACTIVE, modifierOf } from '../sim/core';
import { ECLIPSE, ELITE_TRAITS, METEORS, SHRINES } from '../content/variety';
import type { Enemy, Fx, Hazard, Projectile, World } from '../sim/types';
import { buildAtlas, buildGroundTile, CIRCLE_RADIUS, WHITE } from '../sprites/atlas';
import { GROUNDS } from '../sprites/grounds';
import { BEAST_RES, BEAST_SIZE, beastFrames, isBeastSprite, RUN_FRAMES } from '../beast/runSprite';
import { drawArcBolt } from '../fx/arcBolt';
import { drawBlackHole, HOLE_LOOP } from '../fx/blackHole';
import { drawFlame } from '../fx/flame';
import { drawFlameRing } from '../fx/flameRing';
import { drawManaBeam } from '../fx/manaBeam';
import { drawFury, drawSurge, surgeHeight } from '../fx/surge';
import { drawAimFan, drawBossBeam, drawEliteShield, drawMeteorRock, drawShrineSeal, drawTelegraph } from '../fx/threat';
import { drawShieldOrbit } from '../fx/shieldOrbit';
import { drawSwordSweep } from '../fx/swordSweep';
import { drawLeaf } from '../fx/leaf';
import { FOE_ART, FOE_WALK, foeFrames, whiten } from '../foes/art';
import { hiCanvas, hiSize } from '../hires';
import { drawLaser } from '../fx/laser';
import { drawDiceImpact } from '../fx/diceImpact';
import { drawGust } from '../fx/gust';
import { drawRuneCharge } from '../fx/runeCharge';
import { drawWaterOrb } from '../fx/waterOrb';
import { drawSoul } from '../fx/soul';
import { drawCrystalArc } from '../fx/crystalArc';
import { drawSparkBolt } from '../fx/sparkBolt';
import { drawHolyPillar } from '../fx/holyPillar';
import { drawStinger } from '../fx/stinger';
import { drawFireBurst } from '../fx/fireBurst';
import { drawGroundPool, POOL_LOOP, type PoolKind } from '../fx/groundPool';
import { drawLashSlash } from '../fx/lashSlash';
import { drawLightningStrike } from '../fx/lightningStrike';
import { drawSeismicWave } from '../fx/seismicWave';
import { drawBreath } from '../fx/emberBreath';
import { drawTide } from '../fx/tideWave';
import { drawCage } from '../fx/teslaCage';
import { drawQuartzSpike } from '../fx/quartzSpike';
import { drawRoots } from '../fx/rootTangle';
import { drawEye, drawTwister } from '../fx/typhoon';
import { PixelfxCanvas, type Painted } from './pixelfxCanvas';
import type { Painter } from '../fx/pixelfx/painter.js';

/**
 * Dibuja el estado de la simulación con PixiJS. No contiene reglas del juego: solo lee el mundo
 * y consume sus efectos visuales (`world.fx`). Todos los sprites salen de reservas reutilizadas.
 */

/** Lado corto de la pantalla, en píxeles del juego (decide el zoom). */
const VIEW_SHORT = 260;
/** Lado largo máximo: más allá aparecerían los enemigos dentro de la pantalla. */
const VIEW_LONG = 580;
const PROP_CELL = 56;
/** Altura (px CSS bajo el margen seguro superior) de las flechas de cofres de arriba: la del tiempo de partida. */
const ARROW_TOP = 30;
/** Color de los aguijones de ámbar clavados en un enemigo. */
const STUCK_STING = 0xf5a623;
/** Fotogramas del escudo del élite acorazado y de la puntería de los arqueros (y escalones de tensión del arco). */
const SHIELD_FRAMES = 12;
const AIM_FRAMES = 6;
const AIM_STEPS = 10;
/** Insignia de los indicadores de borde (unidades del mundo): radio, grosor del aro y grosor y largo de la flecha. */
const BADGE = { radius: 10, rim: 1.8, arrow: 2.6, arrowLength: 7 };
/** Partículas de ambiente en pantalla (estilos en sprites/grounds.ts). */
const AMBIENT_COUNT = 28;
/** Niebla y eclipse (variedad): radio despejado de la textura de penumbra, en px de la textura (lado `SHADE_SIZE`). */
const SHADE_SIZE = 256;
/** Opacidad de las capas de armas y efectos. */
const EFFECTS_ALPHA = 0.82;
/** Lado (px) de las texturas de degradado del Aura. */
const GLOW_SIZE = 256;
const SHADE_CLEAR = 52;

/** Altura en pantalla de los jefes (de ciclo y del escenario), sea cual sea el tamaño de su sprite. */
/** El pájaro eléctrico pasa sus fotogramas de carrera más despacio: un aleteo lento (1,5 s) en vez de un paso. */
const FLAP_FPS = 4;
/** Escala de las gemas de experiencia en el suelo. */
const XP_SCALE = 0.7;
const BOSS_HEIGHT = { cycle: 64, stage: 54 };
/** Destello de golpe de los jefes: cada cuánto puede repetirse, cuánto dura, su intensidad y su sacudida (px). */
/** Tinte de los enemigos ocultos: aleta azul, montículo de tierra, sombra en el aire, brote, caparazón. */
const HIDDEN_TINT: Partial<Record<string, number>> = { diver: 0x6fb8ff, burrow: 0x8a6a4a, leap: 0x202020, ambush: 0x5cc24a, shell: 0xffb08a };
const BOSS_HIT = { every: 0.22, length: 0.12, alpha: 0.6, shake: 1.5 };

/** Reserva de sprites: se piden en orden cada fotograma y los que sobran se ocultan. */
class Pool {
  private sprites: Sprite[] = [];
  private used = 0;
  constructor(private parent: Container) {}

  begin() {
    this.used = 0;
  }

  next(texture: Texture): Sprite {
    let s = this.sprites[this.used];
    if (!s) {
      s = new Sprite(texture);
      s.anchor.set(0.5);
      this.sprites.push(s);
      this.parent.addChild(s);
    }
    this.used += 1;
    s.texture = texture;
    s.anchor.set(0.5);
    s.visible = true;
    s.alpha = 1;
    s.tint = 0xffffff;
    s.rotation = 0;
    s.scale.set(1);
    s.skew.set(0, 0);
    s.blendMode = 'normal';
    return s;
  }

  end() {
    for (let i = this.used; i < this.sprites.length; i++) this.sprites[i].visible = false;
  }
}

interface FloatingNumber {
  x: number;
  y: number;
  value: number;
  life: number;
  color: number;
  big: boolean;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
  /** Chispa: disco aditivo de este tamaño (px) en lugar de un píxel. */
  size?: number;
  /** Estela: se estira en la dirección de su velocidad. */
  streak?: boolean;
  /** Frenado (por segundo) y gravedad (px/s²). */
  drag?: number;
  grav?: number;
}

/** Columna de luz de una subida de poder (nivel, sobremejora, evolución). */
interface Surge {
  x: number;
  y: number;
  color: number;
  power: number;
  life: number;
}
const SURGE_LIFE = 0.7;
const SURGE_FRAMES = 14;

/** Color del brillo de cada familia de armas. */
const FAMILY_GLOW: Record<string, number> = { fire: 0xff8a3a, lightning: 0x9fe6ff, arcane: 0xb58cff, poison: 0x9be06a, steel: 0xe8eeff };
/** Proyectiles con sprite propio que reciben brillo de familia y, con sobremejora, halo de su tramo. */
const GLOWING = new Set(['bolt', 'lance', 'orbit', 'bomb', 'bounce', 'meteor', 'critter', 'leap', 'flare', 'sting']);

/** Puntos de cada cara del dado de oro del Gran Jackpot (en una rejilla de 3 × 3, de −1 a 1). */
const PIPS: [number, number][][] = [
  [[0, 0]],
  [[-1, -1], [1, 1]],
  [[-1, -1], [0, 0], [1, 1]],
  [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
];
/** Opacidad de los círculos grandes de las armas cuando tapan a un jefe o a la zona de uno de sus ataques. */
const BOSS_YIELD = 0.35;
/** Dados del Destino en el aire: fotogramas del cubo dando vueltas (sprites/art/arsenal.ts). */
const DIE_TUMBLE = ['x_die', 'x_die2', 'x_die3'];
/** Brillo de cada cara del dado al caer: blanco las bajas, celeste las medias, violeta el 5 y oro el 6. */
const DIE_COLORS = [0x9fe6ff, 0x9fe6ff, 0x7fc8ff, 0x7fc8ff, 0xfff27a, 0xffe14a];
/** Pseudoaleatorio fijo en [0, 1) a partir de una semilla (para que un dibujo no tiemble entre fotogramas). */
const rand01 = (seed: number) => {
  const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
/**
 * Transformación de la furia de cada bestia: tamaño, color del pulso (`tint`, alterna con `base` `pulse` veces por
 * segundo), deformación (`wobble`: se estira y encoge como el agua; `lean`: se inclina hacia donde corre) y
 * probabilidad por fotograma de soltar una chispa de su color.
 */
const FURY_LOOK: Record<string, { scale: number; tint: number; base: number; pulse: number; wobble?: number; lean?: number; spark: number }> = {
  fire: { scale: 1.45, tint: 0xffb070, base: 0xffe0c0, pulse: 8, spark: 0.5 },
  water: { scale: 1.4, tint: 0x8fd0ff, base: 0xd8f0ff, pulse: 3, wobble: 0.08, spark: 0.3 },
  electric: { scale: 1.35, tint: 0xfff6a0, base: 0xa8e8ff, pulse: 14, spark: 0.7 },
  stone: { scale: 1.6, tint: 0xc8a878, base: 0xa89880, pulse: 2, spark: 0.15 },
  plant: { scale: 1.45, tint: 0xa8f070, base: 0xd8ffc0, pulse: 4, wobble: 0.04, spark: 0.35 },
  wind: { scale: 1.35, tint: 0xc8fff6, base: 0xffffff, pulse: 6, lean: 0.25, spark: 0.45 },
};
/** Color del halo de los disparos del ataque de bestia, por elemento. */
/** Tono del cuerpo de los Dados Voltaicos: acero azulado. */
const DIE_TINT = 0xbfdcff;

interface Ring {
  x: number;
  y: number;
  radius: number;
  life: number;
  color: number;
  fire?: boolean;
}
/** Impacto animado (3 fotogramas). */
interface Hit {
  x: number;
  y: number;
  sprite: string;
  life: number;
}
const HIT_LIFE = 0.24;
const MAX_HITS = 60;

interface Bolt {
  points: number[];
  life: number;
  color: number;
}

const NUMBER_LIFE = 0.6;
const RING_LIFE = 0.3;
/** Duración de la bola de fuego de una explosión de fuego. */
/** Fotogramas precalculados de un ciclo de los charcos, del agujero negro y del aura. */
const POOL_FRAMES = 10;
const HOLE_FRAMES = 10;
const INFERNAL_FRAMES = 12;
const TELEGRAPH_FRAMES = 8;
const GUST_FRAMES = 12;
const FIRE_LIFE = 0.45;
/** Fotogramas con que se precalcula esa bola de fuego. */
const FIRE_FRAMES = 9;
/** Duración de la animación de resurrección (algo mayor que la pausa de la simulación). */
const REVIVE_ANIM = 1.1;
const BOLT_LIFE = 0.24;
const MAX_NUMBERS = 70;
const MAX_PARTICLES = 360;
/**
 * Calidad automática de los efectos: si el dispositivo se queda por debajo de ~48 fps durante 2 s, los topes de
 * partículas, impactos, cifras y ambiente bajan a la mitad; vuelven al completo tras 8 s por encima de ~57 fps.
 */
const QUALITY = { slowFrame: 1 / 48, fastFrame: 1 / 57, lowAfter: 2, highAfter: 8, low: 0.5 };

/** Azar solo visual (no afecta a la simulación). */
const clampUnit = (v: number) => Math.min(1, Math.max(0, v));

function hash(a: number, b: number) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Renderer {
  private textures = new Map<string, Texture>();
  private garlicHalo: Texture = Texture.WHITE;
  private garlicRipple: Texture = Texture.WHITE;
  private world = new Container();
  private ground!: TilingSprite;
  /** Velo de color del escenario (niebla, penumbra), por encima de todo lo dibujado. */
  private veil!: Sprite;
  /** Niebla y eclipse (variedad): círculo despejado alrededor del jugador y penumbra en el resto de la pantalla. */
  private shade = new Container();
  private shadeHole!: Sprite;
  private shadeEdges: Sprite[] = [];
  private groundKey = '';
  private props: Pool;
  private under: Pool;
  /** Charcos del jugador (agua bendita, magma…): sobre el aura, bajo los charcos de los élites. */
  private floor: Pool;
  /** Charcos de los élites: encima de los efectos del jugador en el suelo, pero bajo enemigos y personaje. */
  private puddles: Pool;
  private pickups: Pool;
  private enemies: Pool;
  private actors: Pool;
  private shots: Pool;
  /** Lienzos donde se pintan los efectos de pixelfx: uno por efecto (cada uno reutiliza sus lienzos de un fotograma al siguiente). */
  private pixelfx = { wave: new PixelfxCanvas(), lash: new PixelfxCanvas(), bolt: new PixelfxCanvas(), hole: new PixelfxCanvas(), arc: new PixelfxCanvas(), pool: new PixelfxCanvas(), fire: new PixelfxCanvas(), flame: new PixelfxCanvas(), flameRing: new PixelfxCanvas(), beam: new PixelfxCanvas(), proj: new PixelfxCanvas(), surge: new PixelfxCanvas(), threat: new PixelfxCanvas(), shield: new PixelfxCanvas(), sweep: new PixelfxCanvas(), laser: new PixelfxCanvas(), dice: new PixelfxCanvas(), gust: new PixelfxCanvas(), crystal: new PixelfxCanvas(), aegis: new PixelfxCanvas(), pillar: new PixelfxCanvas(), aim: new PixelfxCanvas(), breath: new PixelfxCanvas(), tide: new PixelfxCanvas(), cage: new PixelfxCanvas(), quartz: new PixelfxCanvas(), roots: new PixelfxCanvas(), typhoon: new PixelfxCanvas(), twister: new PixelfxCanvas() };
  /** Anillos de fuego ya dibujados en este fotograma (un anillo = varias llamas que salen a la vez del mismo punto). */
  private ringsDrawn = new Set<string>();
  private effects: Pool;
  /** Ataques enemigos (proyectiles, avisos de jefe, arcos tensos): encima de los efectos del jugador para que se lean. */
  /** Jefes (de escenario y de nivel): encima de armas y efectos para que se vean siempre; sus ataques, aún más arriba. */
  private bosses: Pool;
  private threats: Pool;
  /** Recolectables que importan por encima de los efectos: gemas atraídas, cofres, corazones, imanes y monedas. */
  private lifted: Pool;
  private labels: Pool;
  private numbers: FloatingNumber[] = [];
  private particles: Particle[] = [];
  private rings: Ring[] = [];
  private bolts: Bolt[] = [];
  private hits: Hit[] = [];
  private surges: Surge[] = [];
  /** Dados que ya han soltado sus chispas al caer. */
  private landed = new WeakSet<Projectile>();
  /** Jefes y zonas de sus ataques en este fotograma: los círculos grandes de las armas se atenúan sobre ellos. */
  private spotlight: { x: number; y: number; r: number }[] = [];
  private zones: { x: number; y: number; r: number }[] = [];

  /**
   * Opacidad de un círculo grande de arma (charcos del Agua Bendita y la Marea Sagrada, vórtices de la Singularidad y el
   * Horizonte de Sucesos): baja si tapa a un jefe o la zona de uno de sus ataques, para que se lea dónde está y dónde va a
   * golpear. Lejos de ellos el efecto queda igual.
   */
  private yieldTo(x: number, y: number, radius: number): number {
    for (const list of [this.spotlight, this.zones])
      for (const o of list) if (Math.hypot(o.x - x, o.y - y) < radius + o.r) return BOSS_YIELD;
    return 1;
  }
  /** Destello de pantalla y pausa de impacto pendientes. */
  private flash!: Sprite;
  private flashAlpha = 0;
  private hitstop = 0;
  /** Por arma del jugador (índice): id, tramo de sobremejora y color de brillo; se recalculan en cada fotograma. */
  /** Enemigos de 128 px ya horneados (o sin dibujo). */
  private baked = new Set<string>();
  private weaponIds: string[] = [];
  /** Elemento de cada arma si es el ataque de la bestia (para sus partículas propias), o `undefined`. */
  private tiers: number[] = [];
  private glows: number[] = [];
  private heroAt = { x: 0, y: 0 };
  /** Partículas de ambiente: posición en el mundo, fase del vaivén y color. */
  private motes: { x: number; y: number; phase: number; color: number; kind: number }[] = [];
  private shake = 0;
  /** Segundos que quedan de la animación de resurrección (0 = ninguna). */
  private reviveAnim = 0;
  private clock = 0;
  /** Último destello de golpe de cada jefe (por `uid`), para espaciarlos. */
  private bossHits = new Map<number, number>();
  private deathBurst = false;
  /** Márgenes seguros de la pantalla (muesca, isla, barra de inicio) en px CSS, medidos con `insetProbe`. */
  private insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private insetsFor = '';

  private constructor(
    private app: Application,
    private insetProbe: HTMLElement,
  ) {
    const layer = (alpha = 1) => new Pool(this.world.addChild(new Container({ alpha })));
    this.props = layer();
    this.under = layer();
    this.floor = layer();
    this.puddles = layer();
    this.pickups = layer();
    this.enemies = layer();
    // Armas y efectos algo translúcidos: con la pantalla llena se sigue viendo el mapa (enemigos, gemas, cofres).
    this.shots = layer(EFFECTS_ALPHA);
    this.effects = layer(EFFECTS_ALPHA);
    this.bosses = layer();
    this.threats = layer();
    this.lifted = layer();
    // El personaje y su barra de vida van siempre encima: las armas salen desde detrás de él y nada lo tapa.
    this.actors = layer();
    // Cifras de daño encima de todo (también de los jefes, que tienen su propia capa).
    this.labels = layer();
  }

  /**
   * Arranca el motor gráfico probando de más a menos exigente: WebGL a la resolución de la pantalla (hasta 2×,
   * de sobra para pixel art), WebGL a 1× y en bajo consumo, y por último el dibujado con Canvas 2D, que funciona
   * en cualquier navegador aunque WebGL esté desactivado o falle (iOS en modo de bajo consumo o con el modo de
   * aislamiento, contextos perdidos…). `localStorage['tasky-game-renderer'] = 'canvas'` fuerza el último (pruebas).
   */
  static async create(host: HTMLElement): Promise<Renderer> {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const attempts: Partial<ApplicationOptions>[] = [
      { preference: 'webgl', resolution: dpr },
      { preference: 'webgl', resolution: 1, powerPreference: 'low-power' },
      { preference: 'canvas', resolution: 1 },
    ];
    let forced: string | null = null;
    try {
      forced = localStorage.getItem('tasky-game-renderer');
    } catch {
      // Sin almacenamiento: se usa el orden normal.
    }
    const errors: string[] = [];
    for (const attempt of forced === 'canvas' ? attempts.slice(-1) : attempts) {
      const app = new Application();
      try {
        await app.init({
          ...attempt,
          resizeTo: host,
          background: 0x12201a,
          antialias: false,
          autoStart: false,
          autoDensity: true,
        });
        host.appendChild(app.canvas);
        // Elemento invisible con los márgenes seguros como relleno: así el render sabe dónde tapa el sistema.
        const probe = document.createElement('div');
        probe.style.cssText =
          'position:absolute;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
        host.appendChild(probe);
        const renderer = new Renderer(app, probe);
        renderer.loadTextures();
        return renderer;
      } catch (e) {
        errors.push(`${attempt.preference}@${attempt.resolution}: ${e instanceof Error ? e.message : String(e)}`);
        try {
          app.destroy({ removeView: true });
        } catch {
          // Si ni siquiera llegó a crearse, no hay nada que liberar.
        }
      }
    }
    throw new Error(`No se pudo iniciar ningún motor gráfico (${errors.join(' · ')})`);
  }

  /** Motor gráfico en uso (para el aviso de rendimiento y los diagnósticos). */
  get kind(): string {
    return this.app.renderer.name + (this.quality < 1 ? ' · efectos reducidos' : '');
  }

  private quality = 1;
  private frameAvg = 1 / 60;
  private qualityTimer = 0;

  /** Ajusta `quality` según el tiempo medio de fotograma (ver QUALITY). */
  private adapt(dt: number) {
    if (dt <= 0) return;
    this.frameAvg += (Math.min(dt, 0.1) - this.frameAvg) * 0.1;
    const wants = this.quality === 1 ? this.frameAvg > QUALITY.slowFrame : this.frameAvg < QUALITY.fastFrame;
    this.qualityTimer = wants ? this.qualityTimer + dt : 0;
    if (this.qualityTimer >= (this.quality === 1 ? QUALITY.lowAfter : QUALITY.highAfter)) {
      this.quality = this.quality === 1 ? QUALITY.low : 1;
      this.qualityTimer = 0;
    }
  }

  /** Tope de efectos según la calidad actual. */
  private cap(max: number) {
    return Math.floor(max * this.quality);
  }

  private loadTextures() {
    const atlas = buildAtlas();
    const source = Texture.from(atlas.canvas).source;
    source.scaleMode = 'nearest';
    for (const [name, f] of atlas.frames) {
      this.textures.set(name, new Texture({ source, frame: new Rectangle(f.x, f.y, f.w, f.h) }));
    }
    this.ground = new TilingSprite({ texture: this.groundTexture('t_grass'), width: 16, height: 16 });
    this.veil = new Sprite(Texture.WHITE);
    this.flash = new Sprite(Texture.WHITE);
    this.flash.blendMode = 'add';
    this.flash.alpha = 0;
    // Penumbra: degradado radial (transparente en el centro) y cuatro rectángulos opacos que cubren el resto.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SHADE_SIZE;
    const ctx = canvas.getContext('2d')!;
    const half = SHADE_SIZE / 2;
    const gradient = ctx.createRadialGradient(half, half, SHADE_CLEAR, half, half, half);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(1, 'rgba(255,255,255,1)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, SHADE_SIZE, SHADE_SIZE);
    this.shadeHole = new Sprite(Texture.from(canvas));
    // Aura: halo y onda suaves (degradados con filtrado lineal, sin pixelar), blancos para teñirlos con el color del arma.
    this.garlicHalo = this.radialTexture([[0, 0.1], [0.55, 0.13], [0.8, 0.24], [0.93, 0.5], [0.975, 0.32], [1, 0]]);
    this.garlicRipple = this.radialTexture([[0.7, 0], [0.9, 0.45], [0.97, 0.7], [1, 0]]);
    this.shadeHole.anchor.set(0.5);
    this.shadeEdges = Array.from({ length: 4 }, () => new Sprite(Texture.WHITE));
    this.shade.addChild(this.shadeHole, ...this.shadeEdges);
    this.shade.visible = false;
    this.app.stage.addChild(this.ground, this.world, this.shade, this.veil, this.flash);
  }

  /**
   * Niebla del modificador y oscuridad del eclipse: solo se ve un círculo de `radius` px del mundo alrededor del jugador
   * (centro de la pantalla).
   */
  private drawShade(w: World, width: number, height: number, zoom: number) {
    const eclipse = (w.eclipseUntil ?? 0) > w.time;
    const fog = modifierOf(w)?.fog;
    this.shade.visible = eclipse || !!fog;
    if (!this.shade.visible) return;
    const radius = Math.min(fog ?? Infinity, eclipse ? ECLIPSE.vision : Infinity) * zoom;
    const scale = radius / SHADE_CLEAR;
    const size = SHADE_SIZE * scale;
    const cx = width / 2;
    const cy = height / 2;
    this.shadeHole.position.set(cx, cy);
    this.shadeHole.scale.set(scale);
    const left = cx - size / 2;
    const top = cy - size / 2;
    // Arriba, abajo, izquierda y derecha del degradado.
    const rects = [
      [0, 0, width, Math.max(0, top)],
      [0, top + size, width, Math.max(0, height - top - size)],
      [0, top, Math.max(0, left), size],
      [left + size, top, Math.max(0, width - left - size), size],
    ];
    rects.forEach(([x, y, rw, rh], i) => {
      const s = this.shadeEdges[i];
      s.position.set(x, y);
      s.width = rw;
      s.height = rh;
    });
    const color = eclipse ? 0x0a0614 : 0xa8b4c4;
    for (const s of [this.shadeHole, ...this.shadeEdges]) s.tint = color;
    this.shade.alpha = eclipse ? 0.9 : 0.88;
  }

  /** Cambia el suelo al del escenario (solo se recalcula cuando cambia). */
  private setGround(key: string) {
    if (key === this.groundKey) return;
    this.ground.texture.destroy(true);
    this.ground.texture = this.groundTexture(key);
  }

  private groundTexture(key: string): Texture {
    const g = GROUNDS[key] ?? GROUNDS.t_grass;
    this.groundKey = key in GROUNDS ? key : 't_grass';
    this.motes = [];
    this.app.renderer.background.color = g.background;
    const tile = Texture.from(buildGroundTile(g));
    tile.source.scaleMode = 'nearest';
    return tile;
  }

  /** Disco blanco de GLOW_SIZE px con un degradado radial de opacidad: pares [distancia 0‒1, alfa]. */
  private radialTexture(stops: [number, number][]): Texture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = GLOW_SIZE;
    const ctx = canvas.getContext('2d')!;
    const half = GLOW_SIZE / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
    return Texture.from(canvas);
  }

  /** Fotograma del personaje; los de la bestia se dibujan la primera vez que se piden. */
  private heroTex(sprite: string, frame: number): Texture {
    const name = `${sprite}_${frame}`;
    if (isBeastSprite(sprite) && !this.textures.has(name))
      // se dibuja a 128 px y se muestra al tamaño de los personajes: la resolución reparte esos píxeles en el mismo hueco
      beastFrames(sprite, BEAST_RES).forEach((canvas, i) => {
        const source = new CanvasSource({ resource: canvas, resolution: BEAST_RES / BEAST_SIZE, scaleMode: 'linear' });
        this.textures.set(`${sprite}_${i}`, new Texture({ source }));
      });
    return this.tex(name);
  }

  private tex(name: string, white = false): Texture {
    const key = name + (white ? WHITE : '');
    // Los enemigos de 128 px sustituyen la primera vez a su sprite de 16 px del atlas.
    if (!this.baked.has(name)) this.bake(name);
    return this.textures.get(key) ?? Texture.WHITE;
  }

  /**
   * Enemigo dibujado a 128 px (game/foes): se guardan su reposo (`e_<id>`, y en blanco para el destello) y sus pasos
   * (`e_<id>~1`…), con la resolución que lo deja a su alto de partida. Sustituye al sprite de 16 px del mismo nombre.
   */
  private bake(name: string) {
    this.baked.add(name);
    const hi = hiCanvas(name);
    if (hi) {
      // Sprite de 128 px: a la resolución que lo deja del tamaño del de 16 px.
      const texture = (canvas: HTMLCanvasElement) =>
        new Texture({ source: new CanvasSource({ resource: canvas, resolution: hi.height / hiSize(name)[1], scaleMode: 'linear' }) });
      this.textures.set(name, texture(hi));
      this.textures.set(name + WHITE, texture(whiten(hi)));
      return;
    }
    if (!name.startsWith('e_')) return;
    const id = name.slice(2);
    const frames = foeFrames(id);
    if (!frames) return;
    const resolution = frames[0].height / FOE_ART[id].height;
    const texture = (canvas: HTMLCanvasElement) => new Texture({ source: new CanvasSource({ resource: canvas, resolution, scaleMode: 'linear' }) });
    frames.forEach((canvas, i) => this.textures.set(i === 0 ? name : `${name}~${i}`, texture(canvas)));
    this.textures.set(name + WHITE, texture(whiten(frames[0])));
  }

  /** Textura de un enemigo al andar: sus pasos si está dibujado a 128 px; si no, su sprite. */
  private foeTex(e: Enemy, white: boolean): Texture {
    const base = this.tex(e.def.sprite, white);
    if (white) return base;
    return this.textures.get(`${e.def.sprite}~${1 + (Math.floor(this.clock * 8 + e.uid * 0.37) % FOE_WALK)}`) ?? base;
  }

  /** Incorpora los efectos emitidos por la simulación desde el último fotograma. */
  private consume(fx: Fx[]) {
    for (const f of fx) {
      if (f.type === 'number') {
        if (this.numbers.length >= this.cap(MAX_NUMBERS)) this.numbers.shift();
        this.numbers.push({
          x: f.x + (Math.random() - 0.5) * (f.boss ? 16 : 8),
          // Jefes: sobre la cabeza (su sprite mide BOSS_HEIGHT y se dibuja 4 px por encima de su posición).
          y: f.boss ? f.y - 4 - BOSS_HEIGHT[f.boss] / 2 - 4 : f.y,
          value: f.value,
          life: NUMBER_LIFE,
          color: f.player ? 0xff6b6b : f.crit ? 0xffd75e : 0xffffff,
          big: f.crit || f.player,
        });
      } else if (f.type === 'puff') {
        for (let i = 0; i < f.count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 20 + Math.random() * 60;
          // Mitad polvo y mitad chispas que brillan y frenan.
          this.spark(f.x, f.y, Math.cos(angle) * speed, Math.sin(angle) * speed, 0.25 + Math.random() * 0.25, f.color, i % 2 ? { size: 1.5 + Math.random() * 1.5, drag: 4 } : {});
        }
      } else if (f.type === 'hit') {
        if (this.hits.length < this.cap(MAX_HITS)) {
          this.hits.push({ x: f.x, y: f.y, sprite: f.sprite, life: HIT_LIFE });
          // Dos chispas que salen disparadas del impacto.
          const family = f.sprite.slice(3, -4);
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * Math.PI * 2;
            const v = 70 + Math.random() * 70;
            this.spark(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v, 0.18 + Math.random() * 0.1, FAMILY_GLOW[family] ?? 0xffffff, { streak: true, drag: 6 });
          }
        }
      } else if (f.type === 'ring') {
        // Los granos de la mecha caen casi encima unos de otros: solo se dibuja la primera llamarada de cada zona.
        if (f.fire && this.rings.some((r) => r.fire && r.life > FIRE_LIFE * 0.55 && Math.hypot(r.x - f.x, r.y - f.y) < f.radius * 1.4)) continue;
        this.rings.push({ x: f.x, y: f.y, radius: f.radius, life: f.fire ? FIRE_LIFE : RING_LIFE, color: f.color, fire: f.fire });
        // Explosiones grandes: lluvia de chispas hacia fuera.
        if (f.radius >= 24 && !f.fire) {
          const n = Math.min(16, Math.round(f.radius / 5));
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
            const v = f.radius * (2.2 + Math.random() * 1.6);
            this.spark(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v, 0.22 + Math.random() * 0.15, i % 3 ? f.color : 0xffffff, { streak: true, drag: 5 });
          }
        }
      } else if (f.type === 'death') {
        // Muerte: destello, chispas con gravedad y, en élites y jefes, onda y temblor.
        const n = f.size === 2 ? 40 : f.size === 1 ? 14 : 5;
        if (this.hits.length < this.cap(MAX_HITS)) this.hits.push({ x: f.x, y: f.y, sprite: '', life: HIT_LIFE });
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const v = (f.size === 2 ? 90 : 45) + Math.random() * (f.size === 2 ? 140 : 70);
          const color = i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xffe08a : 0xff9f6a;
          this.spark(f.x, f.y, Math.cos(a) * v, Math.sin(a) * v - 30, 0.3 + Math.random() * 0.3, color, i % 2 ? { size: 1.2 + Math.random() * 1.6, drag: 3, grav: 160 } : { streak: true, drag: 4, grav: 120 });
        }
        if (f.size >= 1) {
          this.rings.push({ x: f.x, y: f.y, radius: f.size === 2 ? 70 : 26, life: RING_LIFE, color: 0xffe08a });
          this.shake = Math.min(8, this.shake + (f.size === 2 ? 6 : 1.2));
        }
        if (f.size === 2)
          for (let i = 1; i <= 3; i++) this.rings.push({ x: f.x, y: f.y, radius: 40 + i * 40, life: RING_LIFE * (1 + i * 0.5), color: i % 2 ? 0xffffff : 0xff7a5a });
      } else if (f.type === 'surge') {
        this.surges.push({ x: f.x, y: f.y, color: f.color, power: f.power, life: SURGE_LIFE });
        const n = 10 + f.power * 10;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const v = 40 + f.power * 25 + Math.random() * 40;
          this.spark(f.x, f.y - 4, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 50, 0.5 + Math.random() * 0.4, i % 2 ? f.color : 0xffffff, { size: 1.4 + Math.random() * 1.4, drag: 2.5, grav: -40 });
        }
        this.rings.push({ x: f.x, y: f.y, radius: 24 + f.power * 22, life: RING_LIFE * 1.4, color: f.color });
      } else if (f.type === 'flash') {
        this.flash.tint = f.color;
        this.flashAlpha = Math.max(this.flashAlpha, f.power);
      } else if (f.type === 'hitstop') {
        this.hitstop = Math.max(this.hitstop, f.seconds);
      } else if (f.type === 'line') {
        // Rayo quebrado: puntos intermedios desplazados al azar.
        const points = [f.x, f.y];
        const segments = 4;
        for (let i = 1; i < segments; i++) {
          const t = i / segments;
          points.push(f.x + (f.x2 - f.x) * t + (Math.random() - 0.5) * 12, f.y + (f.y2 - f.y) * t + (Math.random() - 0.5) * 12);
        }
        points.push(f.x2, f.y2);
        this.bolts.push({ points, life: BOLT_LIFE, color: f.color });
      } else if (f.type === 'revive') {
        this.reviveAnim = REVIVE_ANIM;
        for (let i = 0; i < 28 && this.particles.length < this.cap(MAX_PARTICLES); i++) {
          const angle = (i / 28) * Math.PI * 2;
          const speed = 70 + Math.random() * 90;
          this.particles.push({ x: f.x, y: f.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30, life: 0.5 + Math.random() * 0.4, color: i % 2 ? 0xffe08a : 0xffffff });
        }
      } else {
        this.shake = Math.min(8, this.shake + f.power);
      }
    }
    fx.length = 0;
  }

  /** Añade una partícula si cabe (tope según la calidad). */
  /** Tramo recto entre dos puntos con la textura de un píxel (líneas continuas: látigo, manecillas). */
  private segment(pool: Pool, x1: number, y1: number, x2: number, y2: number, width: number, tint: number, alpha: number, add = false) {
    const seg = pool.next(this.tex('px'));
    seg.position.set((x1 + x2) / 2, (y1 + y2) / 2);
    seg.rotation = Math.atan2(y2 - y1, x2 - x1);
    seg.scale.set(Math.hypot(x2 - x1, y2 - y1) / 2 + 0.35, width / 2);
    seg.tint = tint;
    seg.alpha = alpha;
    if (add) seg.blendMode = 'add';
  }

  /**
   * Reloj de Escarcha / Fin de los Tiempos: esfera de tiempo detenido que se abre, con sus doce marcas (se encienden al pasar
   * la manecilla), un segundo aro, copos que flotan y un destello al romperse; Fin de los Tiempos, violeta y dorada, con una
   * segunda manecilla al revés y un aro de engranajes.
   */
  private drawTimeDial(pool: Pool, shot: Projectile) {
    const t = 1 - Math.max(0, shot.life) / shot.total;
    const open = Math.min(1, t * 6);
    const fade = Math.min(open, (1 - t) * 5);
    const eternal = shot.orbitR === 1;
    const color = shot.color ?? 0x8fe3ff;
    const accent = eternal ? 0xf6c945 : 0xeafcff;
    const { x, y } = shot;
    const r = shot.radius * (0.6 + 0.4 * open);
    const tau = Math.PI * 2;
    const reach = Math.min(1, t / 0.8);
    const wash = pool.next(this.tex('disc'));
    wash.position.set(x, y);
    wash.scale.set(r / CIRCLE_RADIUS);
    wash.tint = color;
    wash.alpha = 0.1 * fade;
    wash.blendMode = 'add';
    const circle = (radius: number, width: number, alpha: number, tint: number, segments = 40) => {
      for (let k = 0; k < segments; k++) {
        const a1 = (k / segments) * tau;
        const a2 = ((k + 1) / segments) * tau;
        this.segment(pool, x + Math.cos(a1) * radius, y + Math.sin(a1) * radius, x + Math.cos(a2) * radius, y + Math.sin(a2) * radius, width, tint, alpha * fade, true);
      }
    };
    circle(r, 1.6, 0.7, color);
    circle(r * 0.82, 1, 0.3, color, 28);
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6 - Math.PI / 2;
      const major = k % 3 === 0;
      const passed = k / 12 < reach;
      const inner = r - (major ? 10 : 6);
      this.segment(pool, x + Math.cos(a) * inner, y + Math.sin(a) * inner, x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1), major ? 1.8 : 1.1, major || passed ? accent : color, (passed ? 0.95 : 0.45) * fade, true);
    }
    // Espirales que nacen en el centro y se abren hacia el borde, donde estallan: simétricas, en vez de una manecilla.
    const spiral = (arms: number, dir: number, width: number, tint: number, spin: number, size: number) => {
      const steps = 22;
      for (let arm = 0; arm < arms; arm++) {
        const base = (arm / arms) * tau + dir * t * tau * 0.6;
        let px = x;
        let py = y;
        for (let i = 1; i <= steps; i++) {
          const f = (i / steps) * reach;
          const a = base + dir * f * spin;
          const nx = x + Math.cos(a) * r * 0.92 * f * size;
          const ny = y + Math.sin(a) * r * 0.92 * f * size;
          const head = i / steps;
          this.segment(pool, px, py, nx, ny, width * (0.5 + head), tint, (0.25 + 0.7 * head) * fade, true);
          px = nx;
          py = ny;
        }
      }
    };
    spiral(2, 1, 1.4, accent, 3.2, 1);
    if (eternal) {
      spiral(2, -1, 1.2, color, 3.2, 0.8);
      circle(r * 1.06, 1, 0.45, accent, 36);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * tau + this.clock * 0.8;
        const cog = pool.next(this.tex('disc'));
        cog.position.set(x + Math.cos(a) * r * 1.06, y + Math.sin(a) * r * 1.06);
        cog.scale.set(2 / CIRCLE_RADIUS);
        cog.tint = accent;
        cog.alpha = 0.8 * fade;
        cog.blendMode = 'add';
      }
    }
    // Al llegar al borde, las espirales estallan en un destello que se abre.
    if (t > 0.8) {
      const k = (t - 0.8) / 0.2;
      circle(r * (1 + 0.15 * k), 2.2 * (1 - k * 0.6), 0.9 * (1 - k), accent, 48);
    }
    const hub = pool.next(this.tex('disc'));
    hub.position.set(x, y);
    hub.scale.set(3.4 / CIRCLE_RADIUS);
    hub.tint = accent;
    hub.alpha = fade;
    hub.blendMode = 'add';
    // Copos que flotan dentro de la esfera.
    for (let k = 0; k < 10; k++) {
      const a = k * 2.4 + shot.x;
      const d = (0.25 + 0.7 * ((k * 0.37) % 1)) * r * 0.85;
      const flake = pool.next(this.tex('disc'));
      flake.position.set(x + Math.cos(a + this.clock * 0.3) * d, y + Math.sin(a + this.clock * 0.3) * d * 0.9 - ((this.clock * 5 + k * 7) % 14));
      flake.scale.set(1.1 / CIRCLE_RADIUS);
      flake.tint = 0xffffff;
      flake.alpha = 0.7 * fade;
      flake.blendMode = 'add';
    }
    // Al reanudarse el tiempo: onda que se rompe hacia fuera.
    if (t > 0.85) {
      const k = (t - 0.85) / 0.15;
      circle(r * (1 + k * 0.25), 2.2, 1.2 * (1 - k), accent, 48);
    }
  }

  /**
   * Esfera del Géiser Orbital: estela de copias de agua que se alarga al lanzarse (`shot.tx` = 0–1), con un aro en el
   * suelo por el que salen y salpicaduras.
   */
  private drawRiteBook(pool: Pool, shot: Projectile) {
    const k = shot.tx;
    const { x: hx, y: hy } = this.heroAt;
    const r = Math.hypot(shot.x - hx, shot.y - hy);
    const a = Math.atan2(shot.y - hy, shot.x - hx);
    for (let j = 1; j <= 6; j++) {
      const ghost = pool.next(this.tex('disc'));
      const back = a - j * 0.13 * (0.7 + k);
      ghost.position.set(hx + Math.cos(back) * r, hy + Math.sin(back) * r);
      ghost.scale.set((7 - j * 0.8) / CIRCLE_RADIUS);
      ghost.tint = 0x4fc8ff;
      ghost.alpha = (0.4 - j * 0.055) * (0.5 + k);
      ghost.blendMode = 'add';
    }
    if (k > 0.02) {
      const ring = pool.next(this.tex('ring'));
      ring.position.set(hx, hy);
      ring.scale.set(r / CIRCLE_RADIUS);
      ring.tint = 0x4fc8ff;
      ring.alpha = 0.3 * k;
      ring.blendMode = 'add';
    }
    if (Math.random() < 0.25 + 0.5 * k) this.spark(shot.x, shot.y, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.4, Math.random() < 0.5 ? 0x4fc8ff : 0xe8fbff, { size: 1.2, drag: 3 });
  }

  /**
   * Almas en Pena y Legión de Ánimas: un ánima es una llama fantasmal con cara y cola ondulante; al poseer a un enemigo
   * se le posa encima, lo envuelve en un aro que late (y lo hace temblar de miedo) y deja un hilo de luz hasta él. El
   * espectro de la Legión es un fantasma grande con sábana, ojos brillantes y un aura que marca por dónde golpea.
   */
  private drawWisp(pool: Pool, shot: Projectile) {
    const color = shot.color ?? 0x9fc4ff;
    const disc = (x: number, y: number, size: number, tint: number, alpha: number, add = false) => {
      const d = pool.next(this.tex('disc'));
      d.position.set(x, y);
      d.scale.set(size / CIRCLE_RADIUS);
      d.tint = tint;
      d.alpha = alpha;
      if (add) d.blendMode = 'add';
    };
    const t = this.clock;
    if (shot.total === 2) {
      // Espectro aliado: aparece y se desvanece parpadeando al final.
      const fade = Math.min(1, shot.life * 1.5, 0.3 + (WRAITH.phantomLife - shot.life) * 4) * (shot.life < 0.8 && Math.sin(t * 30) > 0 ? 0.5 : 1);
      disc(shot.x, shot.y, shot.radius * 1.5, color, 0.12 * fade, true);
      this.drawSoulSprite(pool, shot.x, shot.y - 4, color, true, 0, fade);
      return;
    }
    const haunting = shot.total === 1;
    const x = shot.x;
    const y = shot.y;
    if (haunting) {
      // Aro que late alrededor del poseído y hilo de luz hasta el ánima.
      const pulse = 1 + Math.sin(t * 9) * 0.12;
      const ring = pool.next(this.tex('ring'));
      ring.position.set(shot.tx, shot.ty);
      ring.scale.set((10 * pulse) / CIRCLE_RADIUS);
      ring.tint = color;
      ring.alpha = 0.75;
      ring.blendMode = 'add';
      disc(shot.tx, shot.ty, 9 * pulse, color, 0.14, true);
      this.segment(pool, x, y + 3, shot.tx + Math.sin(t * 20) * 1.2, shot.ty, 1, color, 0.55, true);
      if (Math.random() < 0.1) this.spark(shot.tx, shot.ty - 6, (Math.random() - 0.5) * 20, -22, 0.35, 0xffffff, { size: 0.9, drag: 2 });
    }
    // Cola ondulante: al volar va tras el ánima y al poseer sube retorciéndose.
    const away = haunting ? -Math.PI / 2 : Math.atan2(shot.ty - shot.y, shot.tx - shot.x) + Math.PI;
    this.drawSoulSprite(pool, x, y, color, false, away + Math.PI, 1);
  }

  /** Ánima o espectro de pixelfx: ocho fotogramas precalculados por color y tipo. */
  private drawSoulSprite(pool: Pool, x: number, y: number, color: number, ghost: boolean, rotation: number, alpha: number) {
    const frame = Math.floor(this.clock * 14) % 16;
    const painted = this.pixelfx.proj.bake(`soul:${color}:${ghost}:${frame}`, 44, 40, 22, 20, (p) => drawSoul(p, frame / 16, { color, ghost }));
    const s = pool.next(painted.texture);
    s.anchor.set(painted.anchorX, painted.anchorY);
    s.position.set(x, y);
    s.rotation = rotation;
    s.alpha = alpha;
  }

  /**
   * Espada Triunfal. Tres lecturas distintas: el tajo de combo (media luna que barre en dos filos, de acero blanco
   * a oro según avanza el combo, con estrella de impacto y chispas), el contraataque (seis cuchillas radiales azul hielo
   * con onda expansiva, `orbitR` < 0) y el remate (una columna de luz dorada que cae del cielo, `x_finisher`).
   */
  private drawVictorySlash(pool: Pool, shot: Projectile, t: number) {
    const fade = (1 - t) ** 0.8;
    const { x, y } = shot;
    if (shot.sprite === 'x_finisher') {
      // Remate (pixelfx): columna de luz de bordes irregulares que cae con un filo en la punta y estalla en el suelo.
      const height = Math.round(shot.radius * 1.9);
      const half = Math.max(4, shot.radius * 0.22);
      const reach = Math.ceil(height * 0.5 + half * 3) + 8;
      const options = { height, half, color: 0x9ff0e6, seed: Math.floor(shot.sx * 3) & 0xffff };
      this.drawPixelfx(pool, this.pixelfx.pillar, x, y + 4, [reach * 2, height + reach * 0.6 + 12, reach, height + 6], (p) => drawHolyPillar(p, t, options));
      if (t < 0.5 && Math.random() < 0.8) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        this.spark(x, y, Math.cos(a) * 110, Math.sin(a) * 110, 0.4, Math.random() < 0.5 ? 0x9ff0e6 : 0xffffff, { streak: true, drag: 3, grav: 200 });
      }
      return;
    }
    const mark = shot.orbitR;
    if (mark < 0) {
      // Contraataque: cuchilla que sale disparada hacia fuera, con estela, y un núcleo de luz.
      const out = 1 - (1 - Math.min(1, t * 2.4)) ** 3;
      const len = shot.radius * 0.9;
      const c = Math.cos(shot.angle);
      const s = Math.sin(shot.angle);
      const x1 = x - c * len * 0.4 + c * len * out * 0.5;
      const y1 = y - s * len * 0.4 + s * len * out * 0.5;
      const x0 = x1 - c * len * (0.3 + 0.7 * out);
      const y0 = y1 - s * len * (0.3 + 0.7 * out);
      this.segment(pool, x0, y0, x1, y1, 8, 0x3fb8ff, 0.3 * fade, true);
      this.segment(pool, x0, y0, x1, y1, 3.5, 0x9ff0ff, 0.8 * fade, true);
      this.segment(pool, x0 + (x1 - x0) * 0.35, y0 + (y1 - y0) * 0.35, x1, y1, 1.6, 0xffffff, fade, true);
      const tip = pool.next(this.tex('disc'));
      tip.position.set(x1, y1);
      tip.scale.set(4.5 / CIRCLE_RADIUS);
      tip.tint = 0xffffff;
      tip.alpha = fade;
      tip.blendMode = 'add';
      if (t < 0.4 && Math.random() < 0.5) this.spark(x1, y1, c * 60 + (Math.random() - 0.5) * 60, s * 60 + (Math.random() - 0.5) * 60, 0.3, 0x9ff0ff, { streak: true, drag: 4 });
      return;
    }
    // Tajo de combo: la punta del arco avanza y la cola se apaga; más dorado y grande cuanto más alto el combo.
    const power = Math.min(5, Math.max(1, mark));
    const heat = (power - 1) / 4;
    const edge = heat > 0.5 ? 0x6fe8d8 : 0xe8fffc;
    const R = shot.radius * (1 + heat * 0.25);
    // Precalculado por tamaño, calor y fotograma; el ángulo se aplica girando el sprite.
    const radius = Math.max(12, Math.round(R / 4) * 4);
    const bh = Math.round(heat * 4) / 4;
    const bhalf = Math.ceil(radius * 1.4) + 14;
    const frame = Math.min(GUST_FRAMES - 1, Math.floor(clampUnit(t) * GUST_FRAMES));
    const painted = this.pixelfx.sweep.bake(`${radius}:${bh}:${frame}`, bhalf * 2, bhalf * 2, bhalf, bhalf, (p) =>
      drawSwordSweep(p, (frame + 0.5) / GUST_FRAMES, { radius, angle: 0, heat: bh }),
    );
    const slash = pool.next(painted.texture);
    slash.anchor.set(painted.anchorX, painted.anchorY);
    slash.position.set(x, y);
    slash.rotation = shot.angle;
    slash.scale.set(R / radius);
    // Chispas del impacto, en los primeros instantes.
    if (t < 0.35) {
      if (Math.random() < 0.5) {
        const a = shot.angle + (Math.random() - 0.5) * 2;
        this.spark(x, y, Math.cos(a) * 90, Math.sin(a) * 90, 0.3, edge, { streak: true, drag: 4 });
      }
    }
  }

  /**
   * Viento Cortante: media luna turquesa que barre rápida, con rachas de viento que salen disparadas por delante y un
   * filo cian; el Vendaval la vuelve carmesí y rosa.
   */
  private drawGust(pool: Pool, shot: Projectile, s: Sprite, t: number, crimson: boolean) {
    s.visible = false;
    // Precalculada por alcance, color, variante y fotograma de su vida (el dibujo solo depende de ese avance).
    const reach = Math.max(12, Math.round((shot.radius * 0.9) / 6) * 6);
    const w = Math.ceil(reach * 1.3) + 16;
    const h = Math.ceil(reach * 1.9) + 16;
    const frame = Math.min(GUST_FRAMES - 1, Math.floor(clampUnit(t) * GUST_FRAMES));
    const variant = Math.floor(shot.x * 3 + shot.y) & 1;
    const painted = this.pixelfx.gust.bake(`${reach}:${crimson}:${variant}:${frame}`, w, h, 8, h / 2, (p) =>
      drawGust(p, (frame + 0.5) / GUST_FRAMES, { reach, crimson, seed: 3 + variant * 5 }),
    );
    const g = pool.next(painted.texture);
    g.anchor.set(painted.anchorX, painted.anchorY);
    g.position.set(shot.x, shot.y);
    g.rotation = shot.angle;
    g.scale.set((shot.radius * 0.9) / reach);
  }

  private spark(x: number, y: number, vx: number, vy: number, life: number, color: number, opts: Partial<Particle> = {}) {
    if (this.particles.length < this.cap(MAX_PARTICLES)) this.particles.push({ x, y, vx, vy, life, color, ...opts });
  }

  /** Velocidad a la que debe avanzar la partida ahora: cámara lenta durante una pausa de impacto. */
  timeScale(): number {
    return this.hitstop > 0 ? 0.15 : 1;
  }

  /** Dibuja un fotograma. `dt` = segundos reales desde el anterior (anima los efectos). */
  /**
   * `dying`: avance de la animación de muerte (0–1), o null mientras se juega. Hay dos: derrota (cae, se tiñe de
   * rojo y se desvanece) y nivel completado por La Muerte (el alma asciende con un destello dorado).
   */
  draw(w: World, dt: number, dying: number | null = null) {
    this.clock += dt;
    this.reviveAnim = Math.max(0, this.reviveAnim - dt);
    this.hitstop = Math.max(0, this.hitstop - dt);
    this.adapt(dt);
    if (dying === null) this.deathBurst = false;
    else if (!this.deathBurst) {
      this.deathBurst = true;
      this.burstDeath(w);
    }
    this.consume(w.fx);
    const { width, height } = this.app.screen;
    const dpr = this.app.renderer.resolution;
    // Zoom en pasos de píxel de dispositivo: cada píxel del arte ocupa un número entero de píxeles reales.
    const ideal = Math.max(Math.min(width, height) / VIEW_SHORT, Math.max(width, height) / VIEW_LONG);
    const zoom = Math.max(1, Math.round(ideal * dpr)) / dpr;
    w.view = { hw: width / zoom / 2, hh: height / zoom / 2 };
    const p = w.player;
    this.setGround(w.config.stage.ground);

    this.shake *= Math.exp(-12 * dt);
    const shakeX = (Math.random() - 0.5) * this.shake;
    const shakeY = (Math.random() - 0.5) * this.shake;
    const snap = (v: number) => Math.round(v * dpr) / dpr;
    const camX = snap(width / 2 - (p.x + shakeX) * zoom);
    const camY = snap(height / 2 - (p.y + shakeY) * zoom);
    this.world.position.set(camX, camY);
    this.world.scale.set(zoom);
    this.ground.width = width;
    this.ground.height = height;
    this.ground.tileScale.set(zoom);
    this.ground.tilePosition.set(camX, camY);
    const style = GROUNDS[this.groundKey];
    this.veil.width = width;
    this.veil.height = height;
    this.veil.tint = style.tint.color;
    this.veil.alpha = style.tint.alpha;
    // Destello de pantalla (evoluciones, jefes) y, con poca vida, un latido rojo.
    this.flashAlpha *= Math.exp(-5 * dt);
    // Mundos de tormenta: relámpagos de pantalla a intervalos al azar.
    if (style.ambient.lightning && dying === null && Math.random() < dt / style.ambient.lightning) {
      this.flash.tint = 0xcfe6ff;
      this.flashAlpha = Math.max(this.flashAlpha, 0.45);
    }
    const danger = dying === null && p.hp / p.stats.maxHp < 0.25 ? 0.05 + 0.05 * Math.sin(this.clock * 6) : 0;
    this.flash.width = width;
    this.flash.height = height;
    if (this.flashAlpha < danger) {
      this.flash.tint = 0xff2030;
      this.flash.alpha = danger;
    } else this.flash.alpha = this.flashAlpha;

    const halfW = width / zoom / 2 + 24;
    const halfH = height / zoom / 2 + 24;
    const visible = (x: number, y: number) => Math.abs(x - p.x) < halfW && Math.abs(y - p.y) < halfH;

    // Decoración: la misma en cada celda del mapa infinito (depende solo de sus coordenadas).
    this.props.begin();
    const propNames = w.config.stage.props;
    for (let cy = Math.floor((p.y - halfH) / PROP_CELL); cy <= Math.floor((p.y + halfH) / PROP_CELL); cy++) {
      for (let cx = Math.floor((p.x - halfW) / PROP_CELL); cx <= Math.floor((p.x + halfW) / PROP_CELL); cx++) {
        const roll = hash(cx, cy);
        if (roll > GROUNDS[this.groundKey].density) continue;
        const s = this.props.next(this.tex(propNames[Math.floor(hash(cy, cx) * propNames.length)]));
        s.position.set(Math.round((cx + hash(cx + 7, cy)) * PROP_CELL), Math.round((cy + hash(cx, cy + 7)) * PROP_CELL));
        s.alpha = 0.9;
      }
    }
    // Ambiente: cuando una partícula sale de la vista reaparece por el borde opuesto.
    const amb = GROUNDS[this.groundKey].ambient;
    const kinds = [amb, ...(amb.more ?? [])];
    if (this.motes.length > this.cap(AMBIENT_COUNT)) this.motes.length = this.cap(AMBIENT_COUNT);
    while (this.motes.length < this.cap(AMBIENT_COUNT)) {
      const n = this.motes.length;
      const kind = n % kinds.length;
      this.motes.push({
        x: p.x + (Math.random() * 2 - 1) * halfW,
        y: p.y + (Math.random() * 2 - 1) * halfH,
        phase: Math.random() * Math.PI * 2,
        color: kinds[kind].colors[Math.floor(n / kinds.length) % kinds[kind].colors.length],
        kind,
      });
    }
    for (const m of this.motes) {
      const k = kinds[m.kind];
      m.phase += dt;
      m.x += (k.vx + Math.cos(m.phase * 1.3) * k.sway) * dt;
      m.y += k.vy * dt;
      if (m.x < p.x - halfW) m.x += halfW * 2;
      else if (m.x > p.x + halfW) m.x -= halfW * 2;
      if (m.y < p.y - halfH) m.y += halfH * 2;
      else if (m.y > p.y + halfH) m.y -= halfH * 2;
      const s = this.props.next(this.tex(k.sprite ?? 'px'));
      s.position.set(m.x, m.y);
      s.scale.set(k.scale ?? (k.sprite ? 1 : 0.5));
      if (k.spin) s.rotation = m.phase * k.spin;
      if (k.additive) s.blendMode = 'add';
      s.tint = m.color;
      s.alpha = k.twinkle ? k.alpha * (0.35 + 0.65 * Math.abs(Math.sin(m.phase * 2))) : k.alpha;
    }
    this.props.end();

    // Bajo los personajes: aura de ascuas.
    this.under.begin();
    const ember = p.weapons.find((ws) => behaviourOf(ws.id) === 'ember');
    if (ember) {
      const radius = emberRadius(w, ember);
      this.drawGarlicAura(p.x, p.y, radius, WEAPON_BY_ID.get(ember.id)?.color ?? 0xdff0b0, ember.id !== 'ember');
      // Sobremejora: corona del color de su tramo que gira por el borde.
      const tier = overTier(overLevels(ember.id, ember.level));
      if (tier > 0) this.drawTierCrown(this.under, p.x, p.y, radius, tier);
    }
    // Rastro de la Mecha Detonante: granos en el suelo que la chispa irá prendiendo.
    for (const ws of p.weapons) if (ws.trail?.length) this.drawPowder(ws.trail, ws.id === 'hellfire');
    // Zonas marcadas por los jefes: el relleno va en el suelo; bordes y rayos, en la capa de amenazas (sim/bosses.ts).
    this.threats.begin();
    this.puddles.begin();
    this.zones = (w.hazards ?? []).filter((h) => (h.kind ?? 'blast') !== 'beam').map((h) => ({ x: h.x, y: h.y, r: h.radius }));
    for (const h of w.hazards ?? []) {
      const kind = h.kind ?? 'blast';
      if (kind !== 'beam' && !visible(h.x, h.y)) continue;
      const left = Math.max(0, Math.min(1, h.at - w.time));
      const armed = w.time >= h.at;
      if (kind === 'beam') {
        // Rayo (pixelfx): línea de trazos de aviso y, al dispararse, un haz de bordes irregulares que crepita.
        const dx = (h.x2 ?? h.x) - h.x;
        const dy = (h.y2 ?? h.y) - h.y;
        const length = Math.hypot(dx, dy);
        const half = Math.max(2, h.radius);
        const box = Math.ceil(half * 3.2) + 12;
        const options = { length, half, color: h.color ?? 0xff3c2e, armed, u: 1 - left, seed: Math.floor(h.x * 3 + h.y) & 0xffff };
        const painted = this.pixelfx.beam.paint(Math.ceil(length) + 8, box * 2, 4, box, (p) => drawBossBeam(p, this.clock, options));
        const sprite = this.threats.next(painted.texture);
        sprite.anchor.set(painted.anchorX, painted.anchorY);
        sprite.position.set(h.x, h.y);
        sprite.rotation = Math.atan2(dy, dx);
        continue;
      }
      if (kind === 'ring') {
        // Onda sísmica: la corona que va a golpear. Suelo de lava (corona enorme con color): solo el círculo seguro.
        if (h.look === 'safe') {
          if (!armed) this.threatRing(h.x, h.y, h.inner ?? 0, h.color ?? 0x8aff8a, 0.7 + (1 - left) * 0.3);
          continue;
        }
        // La corona, del color de quien la lanza, se rellena de fuera adentro según se acerca el golpe.
        const color = h.color ?? 0xffb45a;
        for (const r of [h.inner ?? 0, h.radius]) this.threatRing(h.x, h.y, r, color, 0.7 + (1 - left) * 0.3);
        const fill = this.under.next(this.tex('ring'));
        fill.position.set(h.x, h.y);
        fill.scale.set((h.radius - (h.radius - (h.inner ?? 0)) * (1 - left)) / CIRCLE_RADIUS);
        fill.tint = color;
        fill.alpha = 0.35;
        continue;
      }
      const lasting = kind === 'zone' || kind === 'slow';
      if (h.enemyDamage) {
        if (!armed) this.drawMeteor(h, w.time);
        continue;
      }
      if (!lasting && !armed) {
        // Aviso de estallido: con la forma de su elemento o, sin ella, el clásico de pixelfx (rayado, borde de trazos
        // con contorno oscuro y un aro que crece hasta el borde).
        if (h.look) this.drawLook(h, 1 - left);
        else this.drawTelegraph(this.threats, h.x, h.y, h.radius, h.color ?? 0xff3c2e, 1 - left);
      } else {
        if (lasting) {
          // Charco de un élite (pixelfx): veneno que burbujea o escarcha que ondula, precalculado.
          const color = kind === 'zone' ? (h.color ?? 0x7fd94a) : (h.color ?? 0x6bf2e0);
          const radius = Math.max(8, Math.round(h.radius / 8) * 8);
          const half = radius + 16;
          const frame = Math.floor(((this.clock % POOL_LOOP) / POOL_LOOP) * POOL_FRAMES);
          const painted = this.pixelfx.pool.bake(`zone:${kind}:${radius}:${color}:${frame}`, half * 2, half * 2, half, half, (p) =>
            drawGroundPool(p, (frame / POOL_FRAMES) * POOL_LOOP, { radius, color, kind: kind === 'zone' ? 'bubble' : 'water', fade: 1, seed: 11 }),
          );
          const sprite = this.puddles.next(painted.texture);
          sprite.anchor.set(painted.anchorX, painted.anchorY);
          sprite.position.set(h.x, h.y);
          sprite.scale.set(h.radius / radius);
          sprite.alpha = armed ? 0.72 : 0.3;
        } else {
          const zone = this.under.next(this.tex('disc'));
          zone.position.set(h.x, h.y);
          zone.scale.set(h.radius / CIRCLE_RADIUS);
          zone.tint = 0xff3c2e;
          zone.alpha = 0.4;
        }
      }
      const rimTint = kind === 'zone' ? (h.color ?? 0x9fd94a) : kind === 'slow' ? 0xd8fffb : 0xff8a6a;
      if (lasting) {
        // Borde suave en el suelo, sin contorno negro: los enemigos y el personaje pasan por encima.
        const rim = this.puddles.next(this.tex('ring'));
        rim.position.set(h.x, h.y);
        rim.scale.set(h.radius / CIRCLE_RADIUS);
        rim.tint = rimTint;
        rim.alpha = armed ? 0.5 : 0.3;
      }
    }
    this.puddles.end();
    this.under.end();
    // Arqueros tensando: el abanico de sus tres flechas, cada vez más marcado (sim/world.ts, VOLLEY).
    // Estelas de luz con chevrones que avanzan (pixelfx), precalculadas por tensión y fotograma, giradas hacia su objetivo.
    for (const e of w.enemies) {
      if (e.def.ai !== 'volley' || e.state !== 1 || e.aim === undefined || !visible(e.x, e.y)) continue;
      const k = Math.round((1 - Math.max(0, e.t2) / VOLLEY.draw) * AIM_STEPS);
      const frame = Math.floor(this.clock * 8) % AIM_FRAMES;
      const painted = this.pixelfx.aim.bake(`${k}:${frame}`, 84, 48, 8, 24, (q) => drawAimFan(q, frame / AIM_FRAMES, { k: k / AIM_STEPS, spread: 0.22, color: 0xff6b4a }));
      const fan = this.threats.next(painted.texture);
      fan.anchor.set(painted.anchorX, painted.anchorY);
      fan.position.set(e.x, e.y);
      fan.rotation = e.aim;
    }

    this.pickups.begin();
    this.lifted.begin();
    this.drawShrine(w, dt);
    for (const item of w.pickups) {
      if (!visible(item.x, item.y)) continue;
      // Las gemas quietas, en el suelo; las que vuela hacia ti y todo lo demás (cofres, corazones…), sobre los efectos.
      const layer = item.kind === 'xp' && !item.pulled ? this.pickups : this.lifted;
      const name =
        item.kind === 'xp'
          ? item.value >= 10
            ? 'i_xp3'
            : item.value >= 3
              ? 'i_xp2'
              : 'i_xp1'
          : `i_${item.kind}`;
      // Gemas y cofres brillan (las atraídas dejan estela); el resto, tal cual.
      if (item.kind === 'xp' || item.kind === 'chest') {
        const glow = layer.next(this.tex('disc'));
        glow.position.set(item.x, item.y);
        const big = item.kind === 'chest' ? 12 : item.value >= 10 ? 7 : item.value >= 3 ? 5 : 3.5;
        glow.scale.set((big * (1 + Math.sin(this.clock * 5 + item.x) * 0.15)) / CIRCLE_RADIUS);
        glow.tint = item.kind === 'chest' ? 0xffd75e : item.value >= 10 ? 0xff7ac3 : item.value >= 3 ? 0x5ee08a : 0x6bc5ff;
        glow.alpha = item.kind === 'chest' ? 0.35 : 0.28;
        glow.blendMode = 'add';
        if (item.pulled) {
          const dx = p.x - item.x;
          const dy = p.y - item.y;
          const d = Math.hypot(dx, dy) || 1;
          const tail = layer.next(this.tex('px'));
          tail.position.set(item.x - (dx / d) * 4, item.y - (dy / d) * 4);
          tail.rotation = Math.atan2(dy, dx);
          tail.scale.set(4, 0.7);
          tail.tint = glow.tint;
          tail.alpha = 0.5;
          tail.blendMode = 'add';
        }
      }
      const s = layer.next(this.tex(name));
      // Gemas de experiencia algo más pequeñas que su sprite.
      s.scale.set(item.kind === 'xp' ? XP_SCALE : 1);
      s.position.set(item.x, item.y + (item.kind === 'chest' ? Math.sin(this.clock * 4) * 1.5 : item.kind === 'xp' ? Math.sin(this.clock * 4 + item.x) * 0.8 : 0));
    }
    this.pickups.end();
    this.lifted.end();

    this.enemies.begin();
    for (const e of w.enemies) {
      if (!visible(e.x, e.y) || e.def.ai === 'boss') continue;
      const s = this.enemies.next(this.foeTex(e, e.flash > 0));
      // Sombras y cabezas son copias pequeñas y oscuras de su jefe.
      const copy = e.def.id === 'clone' || e.def.id === 'head';
      // La Muerte se dibuja a ~48 px de alto, sea cual sea su sprite.
      const giant = e.def.ai === 'reaper' ? 1 : (modifierOf(w)?.enemySize ?? 1);
      const size = e.def.ai === 'reaper' ? 48 / s.texture.height : (e.elite ? 1.5 : e.champion ? 1.2 : copy ? 0.6 : 1) * giant;
      // Rebote al andar (aplastar y estirar) y orientación hacia el jugador.
      const bounce = 1 + Math.sin(this.clock * 9 + e.uid) * 0.07;
      // Chispa y pez globo a punto de estallar: hinchados.
      const swell = (e.def.ai === 'kamikaze' || e.def.ai === 'puffer') && e.state === 1 ? 1.35 : 1;
      s.scale.set((p.x < e.x ? -size : size) * (2 - bounce) * swell, size * bounce * swell);
      s.position.set(e.x, e.y);
      if (e.hidden) {
        // Oculto (bajo el agua, enterrado, en el aire o en su caparazón): una sombra en el suelo y el sprite apagado.
        const shade = this.enemies.next(this.tex('disc'));
        shade.position.set(e.x, e.y + e.radius * 0.6);
        shade.scale.set((e.radius * 1.2) / CIRCLE_RADIUS, (e.radius * 0.5) / CIRCLE_RADIUS);
        shade.tint = 0x000000;
        shade.alpha = 0.35;
        s.alpha = e.def.ai === 'shell' ? 0.6 : 0.22;
        s.tint = HIDDEN_TINT[e.def.ai] ?? 0x404040;
        if (e.def.ai === 'shell') s.rotation = this.clock * 14;
        continue;
      }
      if (e.def.id === 'phoenix_egg') s.tint = e.flash > 0 ? 0xffffff : 0xff9a3c;
      // Élites: tinte dorado, salvo los dibujados a 128 px (ya llevan su propio aspecto).
      if (e.elite && e.flash <= 0 && !FOE_ART[e.def.id]) s.tint = 0xffe08a;
      // Veteranos: más grandes y rojizos.
      else if (e.champion && e.flash <= 0) s.tint = 0xff9c8a;
      if (copy && e.flash <= 0) {
        s.tint = e.def.id === 'clone' ? 0x6a5a9a : 0x9adf9a;
        s.alpha = 0.85;
      }
      // Congelados, azul hielo y quietos; ralentizados, algo azulados.
      if ((e.freeze ?? 0) > 0) {
        s.tint = 0x9fd8ff;
        s.scale.set(p.x < e.x ? -size : size, size);
      } else if ((e.chill ?? 0) > 0 && e.flash <= 0) s.tint = 0xc8b8ff;
      // Reloj de Escarcha: aro que late mientras guarda el eco del daño recibido.
      if ((e.echo ?? 0) > 0) {
        const mark = this.enemies.next(this.tex('ring'));
        mark.position.set(e.x, e.y);
        mark.scale.set((e.radius + 4 + Math.sin(this.clock * 10 + e.uid)) / CIRCLE_RADIUS);
        mark.tint = 0xcfeeff;
        mark.alpha = 0.75;
        mark.blendMode = 'add';
      }
      if (e.trait) this.drawTrait(e, p.x, p.y);
    }
    // Jefes en su propia capa (encima de charcos, vórtices y efectos de las armas), mucho más grandes que el jugador y con
    // un aura de su color. Se apuntan sus posiciones para que los círculos grandes de las armas se atenúen sobre ellos.
    this.bosses.begin();
    this.spotlight = [];
    if (!w.bossAlive && this.bossHits.size > 0) this.bossHits.clear();
    for (const e of w.enemies) {
      // Dentro del huevo (renacer del fénix) no se dibuja: se ve el huevo.
      if (!visible(e.x, e.y) || e.def.ai !== 'boss' || e.hidden) continue;
      const color = e.def.color ?? 0xff5a5a;
      // Altura en pantalla fija (jefes de ciclo ~64 px, de escenario ~54 px), sea cual sea el tamaño de su sprite.
      const size = BOSS_HEIGHT[e.def.patterns ? 'cycle' : 'stage'] / this.tex(e.def.sprite).height;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4 + e.uid);
      const aura = this.bosses.next(this.tex('disc'));
      aura.position.set(e.x, e.y + 4);
      aura.scale.set(((e.radius + 10) * size * 0.6) / CIRCLE_RADIUS, ((e.radius + 10) * size * 0.3) / CIRCLE_RADIUS);
      aura.tint = color;
      aura.alpha = 0.22 + pulse * 0.12;
      const rim = this.bosses.next(this.tex('ring'));
      rim.position.copyFrom(aura.position);
      rim.scale.copyFrom(aura.scale);
      rim.tint = color;
      rim.alpha = 0.55 + pulse * 0.3;
      const bounce = 1 + Math.sin(this.clock * 5 + e.uid) * 0.04;
      const flip = p.x < e.x ? -size : size;
      // Resplandor del jefe: capas de luz aditiva y una silueta de su color que late detrás del sprite.
      for (let k = 0; k < 3; k++) {
        const glow = this.bosses.next(this.tex('disc'));
        glow.position.set(e.x, e.y - 4);
        glow.scale.set(((e.radius + 14) * size * (0.55 + k * 0.3)) / CIRCLE_RADIUS);
        glow.tint = color;
        glow.alpha = (0.1 - k * 0.025) * (0.8 + pulse * 0.4);
        glow.blendMode = 'add';
      }
      for (const grow of [1.2, 1.1]) {
        const halo = this.bosses.next(this.tex(e.def.sprite, true));
        halo.position.set(e.x, e.y - 4);
        halo.scale.set(flip * (2 - bounce) * grow, size * bounce * grow);
        halo.tint = color;
        halo.alpha = (grow > 1.15 ? 0.2 : 0.3) * (0.7 + pulse * 0.5);
        halo.blendMode = 'add';
      }
      // Runas del color del jefe que orbitan a su alrededor.
      for (let k = 0; k < 6; k++) {
        const a = this.clock * 1.3 + (k / 6) * Math.PI * 2 + e.uid;
        const orbit = (e.radius + 14) * size * 0.75;
        const spark = this.bosses.next(this.tex('disc'));
        spark.position.set(e.x + Math.cos(a) * orbit, e.y - 4 + Math.sin(a) * orbit * 0.55);
        spark.scale.set((2.2 + Math.sin(this.clock * 6 + k) * 0.8) / CIRCLE_RADIUS);
        spark.tint = k % 2 ? 0xffffff : color;
        spark.alpha = 0.8;
        spark.blendMode = 'add';
      }
      if (e.variant === 'enraged') {
        const rage = this.bosses.next(this.tex('disc'));
        rage.position.set(e.x, e.y - 4);
        rage.scale.set(((e.radius + 18) * size * (0.9 + 0.1 * Math.sin(this.clock * 12))) / CIRCLE_RADIUS);
        rage.tint = 0xff2a1a;
        rage.alpha = 0.3;
        rage.blendMode = 'add';
      }
      // Golpe: se enrojece y da un destello blanco breve con una sacudida. Los destellos se espacian (`BOSS_HIT.every`),
      // así un jefe que recibe daño sin parar parpadea pero nunca se queda tapado de blanco.
      const s = this.bosses.next(this.tex(e.def.sprite));
      if (e.flash > 0) s.tint = 0xff9090;
      else if (e.variant === 'enraged') s.tint = 0xffc0b0;
      s.scale.set(flip * (2 - bounce), size * bounce);
      s.position.set(e.x, e.y - 4);
      let since = this.clock - (this.bossHits.get(e.uid) ?? -Infinity);
      if (e.flash > 0 && since >= BOSS_HIT.every) {
        this.bossHits.set(e.uid, this.clock);
        since = 0;
      }
      const hit = 1 - since / BOSS_HIT.length;
      if (hit > 0) {
        s.x += (Math.random() - 0.5) * 2 * BOSS_HIT.shake * hit;
        const blink = this.bosses.next(this.tex(e.def.sprite, true));
        blink.position.copyFrom(s.position);
        blink.scale.copyFrom(s.scale);
        blink.alpha = BOSS_HIT.alpha * hit;
        blink.blendMode = 'add';
      }
      this.spotlight.push({ x: e.x, y: e.y - 4, r: (e.radius + 14) * size });
    }
    this.bosses.end();
    this.enemies.end();

    this.actors.begin();
    if (FURY_ACTIVE(w) && dying === null) {
      // Aura de la furia (pixelfx), del elemento de la bestia: ciclo precalculado.
      const element = w.config.beast?.element ?? 'fire';
      const frame = Math.floor(this.clock * 12) % 8;
      const painted = this.pixelfx.surge.bake(`fury:${element}:${frame}`, 64, 64, 32, 36, (q) => drawFury(q, frame / 8, { seed: 3, element }));
      const aura = this.actors.next(painted.texture);
      aura.anchor.set(painted.anchorX, painted.anchorY);
      aura.position.set(p.x, p.y - 2);
    }
    // Las partidas guardadas antes de existir los demás personajes no traen sprite: usan el del héroe base.
    const sprite = w.config.sprite ?? 'hero';
    // Corriendo, la bestia pasa por sus fotogramas de carrera; los personajes alternan dos.
    const frame = !p.moving ? 0 : isBeastSprite(sprite) ? 1 + (Math.floor(this.clock * (sprite.endsWith(':electric') ? FLAP_FPS : 12)) % RUN_FRAMES) : Math.floor(this.clock * 8) % 2;
    // Furia: la bestia se transforma a su manera (tamaño, forma, color y pulso de su elemento).
    const transformed = FURY_ACTIVE(w) && dying === null;
    const look = transformed ? (FURY_LOOK[w.config.beast?.element ?? 'fire'] ?? FURY_LOOK.fire) : null;
    // Doble del elemento detrás de la bestia: una silueta brillante que late.
    const ghost = look ? this.actors.next(this.heroTex(sprite, frame)) : null;
    const hero = this.actors.next(this.heroTex(sprite, frame));
    hero.position.set(p.x, p.y - 2);
    // Las bestias se dibujan con la cola a la derecha (miran a la izquierda): se giran al ir hacia la derecha.
    const faces = isBeastSprite(sprite) ? -1 : 1;
    const big = look ? look.scale : 1;
    // El agua se estira y encoge como una gota; el viento se inclina hacia donde va; la piedra pesa y no se mueve.
    const squash = look?.wobble ? 1 + Math.sin(this.clock * 9) * look.wobble : 1;
    hero.scale.set((p.dirX < 0 ? -1 : 1) * faces * big * squash, big / squash);
    if (look && ghost) {
      if (look.lean) hero.skew.x = -p.dirX * look.lean;
      hero.tint = Math.floor(this.clock * look.pulse) % 2 === 0 ? look.tint : look.base;
      ghost.position.set(p.x, p.y - 2);
      const g = 1.12 + Math.sin(this.clock * 6) * 0.05;
      ghost.scale.set(hero.scale.x * g, hero.scale.y * g);
      ghost.skew.x = hero.skew.x;
      ghost.tint = look.tint;
      ghost.alpha = 0.35;
      ghost.blendMode = 'add';
      if (Math.random() < look.spark) {
        const a = Math.random() * Math.PI * 2;
        this.spark(p.x + Math.cos(a) * 12, p.y - 2 + Math.sin(a) * 12, Math.cos(a) * 40, Math.sin(a) * 40 - 20, 0.4, look.tint, { size: 1.2, drag: 3 });
      }
    }
    // Al recibir daño destella en rojo, sin volverse transparente: el personaje se ve siempre.
    if (p.hurtTimer > 0 && dying === null && Math.floor(this.clock * 20) % 2 === 0) hero.tint = 0xff7a7a;
    // Resurrección: halo dorado que se expande y el héroe se alza con un destello blanco-dorado.
    if (this.reviveAnim > 0 && dying === null) {
      const t = 1 - this.reviveAnim / REVIVE_ANIM;
      const halo = this.actors.next(this.tex('disc'));
      halo.position.set(p.x, p.y - 2);
      halo.scale.set((18 + t * 60) / CIRCLE_RADIUS);
      halo.tint = 0xffe08a;
      halo.alpha = 0.55 * (1 - t);
      hero.position.y -= Math.sin(Math.min(1, t * 1.6) * Math.PI) * 10;
      hero.scale.set(hero.scale.x * (1 + 0.25 * Math.sin(t * Math.PI)), 1 + 0.25 * Math.sin(t * Math.PI));
      hero.tint = Math.floor(this.clock * 24) % 2 === 0 ? 0xffffff : 0xffe08a;
    }
    // Escudo del Laurel: una hoja por carga que orbita (las vacías, tenues; la próxima brilla al acercarse a recuperarse) y una burbuja
    // mientras quede alguna; con el Manto Escarlata, espinas rojas.
    const shield = p.shield ?? 0;
    const shieldWeapon = p.weapons.find((x) => x.id === 'thornmail' || x.id === 'laurel');
    if (shieldWeapon && dying === null) {
      const shroud = shieldWeapon.id === 'thornmail';
      const slots = Math.max(shield, shieldWeapon.stats.amount);
      const next = Math.min(1, (shieldWeapon.step ?? 0) / Math.max(1, shieldWeapon.stats.speed));
      this.drawPixelfx(this.actors, this.pixelfx.shield, p.x, p.y - 2, [52, 52, 26, 26], (q) => drawShieldOrbit(q, this.clock, { charges: shield, slots, next, shroud }));
    }
    if (dying !== null) {
      const fade = Math.max(0, 1 - dying * 1.15);
      if (w.completed) {
        // El alma sube, pálida, y se disuelve.
        hero.position.y -= dying * 26;
        hero.scale.y = 1 + dying * 0.3;
        hero.tint = 0xcfe9ff;
        hero.alpha = fade * (0.75 + 0.25 * Math.sin(this.clock * 30));
      } else {
        // Se desploma, se tiñe de rojo y se apaga.
        const fall = Math.min(1, dying * 2.5);
        hero.rotation = ((fall * Math.PI) / 2) * (p.dirX < 0 ? -1 : 1);
        hero.position.y += fall * 4;
        hero.tint = dying < 0.4 ? 0xff6b6b : 0x6a5a6a;
        hero.alpha = fade;
      }
    }
    // Barra de vida bajo el personaje.
    const barBack = this.actors.next(this.tex('px'));
    // Barra de vida justo bajo los pies, según la altura del sprite.
    const barY = p.y - 2 + hero.texture.height / 2 + 2;
    barBack.position.set(p.x, barY);
    barBack.scale.set(8, 1.5);
    barBack.tint = 0x0b0a14;
    const ratio = Math.max(0, p.hp / p.stats.maxHp);
    const bar = this.actors.next(this.tex('px'));
    bar.position.set(p.x - 7 + 7 * ratio, barY);
    bar.scale.set(7 * ratio, 0.75);
    bar.tint = ratio > 0.35 ? 0x5ee08a : 0xe5484d;
    if (dying !== null) barBack.alpha = bar.alpha = Math.max(0, 1 - dying * 2);
    if (dying === null) this.drawChestArrows(w, width, height, zoom);
    this.actors.end();

    this.weaponIds = p.weapons.map((ws) => ws.id);
    this.tiers = p.weapons.map((ws) => overTier(overLevels(ws.id, ws.level)));
    this.glows = p.weapons.map((ws) => WEAPON_BY_ID.get(ws.id)?.color ?? FAMILY_GLOW[hitFxOf(ws.id)?.slice(3, -4) ?? ''] ?? 0xffffff);
    this.heroAt = { x: p.x, y: p.y };
    this.shots.begin();
    this.floor.begin();
    this.ringsDrawn.clear();
    for (const canvas of Object.values(this.pixelfx)) canvas.begin();
    for (const shot of w.projectiles) {
      // Los haces y la galaxia empiezan fuera de la pantalla o la cubren entera.
      if (shot.kind !== 'ray' && shot.kind !== 'galaxy' && !visible(shot.x, shot.y)) continue;
      if (shot.kind === 'enemyShot') this.drawEnemyShot(shot);
      else this.drawShot(shot);
    }
    // Aguijones de Ámbar clavados: un dardo pequeño por aguijón, en abanico sobre el enemigo, que vibra.
    for (const e of w.enemies) {
      if (!e.stings || (e.stingT ?? 0) < w.time || !visible(e.x, e.y)) continue;
      const frame = Math.floor(this.clock * 14) % 6;
      const painted = this.pixelfx.proj.bake(`sting:${STUCK_STING}:${frame}`, 36, 24, 24, 12, (q) => drawStinger(q, frame / 6, { color: STUCK_STING, swarm: false }));
      for (let k = 0; k < e.stings; k++) {
        const spread = k - (e.stings - 1) / 2;
        const pin = this.shots.next(painted.texture);
        pin.anchor.set(painted.anchorX, painted.anchorY);
        pin.position.set(e.x + spread * 4, e.y - e.radius - 2 - Math.abs(spread));
        pin.rotation = Math.PI / 2 + spread * 0.35 + Math.sin(this.clock * 30 + k) * 0.05;
        pin.scale.set(0.5);
      }
    }
    this.shots.end();
    this.floor.end();
    this.threats.end();

    this.drawEffects(dt);
    this.drawShade(w, width, height, zoom);
    this.app.render();
  }

  /**
   * Santuario: altar con un cristal violeta flotante dentro de un círculo de runas que gira (su zona: entrar lo activa),
   * con un haz de luz, motas que suben y un parpadeo cuando está a punto de desaparecer.
   */
  private drawShrine(w: World, dt: number) {
    const shrine = w.shrine;
    if (!shrine) return;
    const layer = this.pickups;
    const { x, y } = shrine;
    const R = SHRINES.radius;
    const left = shrine.until - w.time;
    const fade = left < 5 ? 0.55 + 0.45 * Math.abs(Math.sin(this.clock * 8)) : 1;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3);
    const violet = 0xb58cff;
    // Sello (dos aros y runas): se pinta una vez y gira entero; el haz de luz sube desde el cristal.
    const painted = this.pixelfx.threat.bake(`shrine:${R}`, R * 3, R * 3, R * 1.5, R * 1.5, (p) => drawShrineSeal(p, 0, { radius: R }));
    const seal = layer.next(painted.texture);
    seal.anchor.set(painted.anchorX, painted.anchorY);
    seal.position.set(x, y);
    seal.rotation = this.clock * 0.7;
    seal.alpha = fade * (0.85 + pulse * 0.15);
    for (const [width, tint, alpha] of [
      [3.5 + pulse, violet, 0.22],
      [1, 0xffffff, 0.3],
    ] as const) {
      const beam = layer.next(this.tex('px'));
      beam.position.set(x, y - 48);
      beam.scale.set(width, 36);
      beam.tint = tint;
      beam.alpha = alpha * fade;
      beam.blendMode = 'add';
    }
    const altar = layer.next(this.tex(`o_shrine_${Math.floor(this.clock * 2.5) % 2}`));
    altar.position.set(x, y - 9);
    altar.alpha = fade;
    const crystal = layer.next(this.tex('disc'));
    crystal.position.set(x, y - 24);
    crystal.scale.set((7 + pulse * 3) / CIRCLE_RADIUS);
    crystal.tint = 0xd8c2ff;
    crystal.alpha = 0.5 * fade;
    crystal.blendMode = 'add';
    if (dt > 0 && Math.random() < dt * 10) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * R;
      this.spark(x + Math.cos(a) * r, y + Math.sin(a) * r, 0, -18 - Math.random() * 14, 1.1, Math.random() < 0.5 ? violet : 0xffffff, { size: 1, drag: 0.5 });
    }
  }

  /**
   * Meteorito (variedad): en el suelo, una diana roja que se cierra y una sombra que crece; en el cielo, una roca en
   * llamas que cae en picado con una estela de fuego y humo, cada vez más grande.
   */
  private drawMeteor(h: Hazard, now: number) {
    const t = Math.max(0, Math.min(1, 1 - (h.at - now) / METEORS.warn));
    this.drawTelegraph(this.under, h.x, h.y, h.radius, 0xff3c2e, t);
    // La roca baja en picado desde arriba a la derecha, cada vez más grande.
    const fall = (1 - t) * (1 - t);
    const tf = Math.min(7, Math.floor(t * 8));
    const spin = Math.floor(this.clock * 10) % 4;
    const painted = this.pixelfx.threat.bake(`rock:${tf}:${spin}`, 80, 96, 40, 82, (p) => drawMeteorRock(p, spin / 4, { t: (tf + 0.5) / 8 }));
    const rock = this.threats.next(painted.texture);
    rock.anchor.set(painted.anchorX, painted.anchorY);
    rock.position.set(h.x + 0.4 * 190 * fall, h.y - 190 * fall);
  }

  /** Trazo recto de `length` px desde (x, y) hacia `angle`, del grosor y color dados (avisos con forma). */
  private stroke(x: number, y: number, angle: number, length: number, width: number, color: number, alpha: number) {
    const line = this.threats.next(this.tex('px'));
    line.position.set(x + (Math.cos(angle) * length) / 2, y + (Math.sin(angle) * length) / 2);
    line.rotation = angle;
    line.scale.set(length, width);
    line.tint = color;
    line.alpha = alpha;
  }

  /**
   * Aviso con la forma del elemento (`Hazard.look`), siempre con su borde para que se lea dónde golpea; `u` va de 0
   * (recién avisado) a 1 (estalla).
   */
  private drawLook(h: Hazard, u: number) {
    const color = h.color ?? 0xff3c2e;
    const { x, y, radius } = h;
    const seed = (Math.floor(h.x * 7 + h.y * 13) & 0xff) / 40;
    this.threatRing(x, y, radius, color, 0.45 + u * 0.5);
    switch (h.look) {
      case 'shadow': {
        // Sombra que crece y, encima, lo que cae (roca, gota o bestia) acercándose desde lo alto.
        const shade = this.under.next(this.tex('disc'));
        shade.position.set(x, y);
        shade.scale.set((radius * (0.3 + 0.7 * u)) / CIRCLE_RADIUS);
        shade.tint = 0x000000;
        shade.alpha = 0.2 + u * 0.35;
        const fall = (1 - u) * (1 - u);
        const body = this.threats.next(this.tex('disc'));
        body.position.set(x, y - 150 * fall);
        body.scale.set(Math.max(3, radius * 0.22) / CIRCLE_RADIUS);
        body.tint = color;
        break;
      }
      case 'crack':
        // Grietas que se abren desde el centro hasta el borde.
        for (let i = 0; i < 6; i++) {
          const a = seed + i * 1.05 + Math.sin(i * 2.3) * 0.3;
          this.stroke(x, y, a, radius * u, 1.5, color, 0.9);
          this.stroke(x + Math.cos(a) * radius * u * 0.6, y + Math.sin(a) * radius * u * 0.6, a + 0.6, radius * u * 0.3, 1, color, 0.7);
        }
        break;
      case 'column': {
        // Columna de energía que sube del suelo, cada vez más gruesa y brillante.
        const beam = this.threats.next(this.tex('px'));
        beam.position.set(x, y - 45);
        beam.scale.set(2 + u * radius * 0.4, 90);
        beam.tint = color;
        beam.alpha = 0.25 + u * 0.45;
        beam.blendMode = 'add';
        break;
      }
      case 'bolt': {
        // Rayo en zigzag que baja del cielo y titila.
        if (Math.sin(this.clock * 40 + seed) < -0.3 && u < 0.8) break;
        let [bx, by] = [x + Math.sin(seed * 5) * 10, y - 110];
        for (let k = 0; k < 4; k++) {
          const [nx, ny] = [k === 3 ? x : x + Math.sin(seed * 3 + k * 2.1) * 12, by + 110 / 4];
          this.stroke(bx, by, Math.atan2(ny - by, nx - bx), Math.hypot(nx - bx, ny - by), 1 + u * 1.5, color, 0.4 + u * 0.6);
          [bx, by] = [nx, ny];
        }
        break;
      }
      case 'splash':
        // Ondas que se abren en el agua hasta el borde, una tras otra.
        for (let k = 0; k < 3; k++) {
          const r = ((this.clock * 0.9 + k / 3) % 1) * radius;
          const ripple = this.threats.next(this.tex('ring'));
          ripple.position.set(x, y);
          ripple.scale.set(Math.max(1, r) / CIRCLE_RADIUS);
          ripple.tint = color;
          ripple.alpha = 0.7 * (1 - r / radius);
        }
        break;
      case 'closing': {
        // Anillo que se cierra desde el doble de su radio hasta el borde.
        const ring = this.threats.next(this.tex('ring'));
        ring.position.set(x, y);
        ring.scale.set((radius * (2 - u)) / CIRCLE_RADIUS);
        ring.tint = color;
        ring.alpha = 0.5 + u * 0.4;
        break;
      }
      case 'claw':
        // Tres zarpazos paralelos que se marcan de un lado a otro.
        for (let k = -1; k <= 1; k++) {
          const a = seed + 0.7;
          const [ox, oy] = [Math.cos(a + Math.PI / 2) * k * radius * 0.4, Math.sin(a + Math.PI / 2) * k * radius * 0.4];
          this.stroke(x + ox - Math.cos(a) * radius, y + oy - Math.sin(a) * radius, a, radius * 2 * u, 2, color, 0.9);
        }
        break;
      case 'pincer':
        // Pinzas: dos tajos en aspa que se cierran.
        for (const a of [Math.PI / 4, -Math.PI / 4])
          this.stroke(x - Math.cos(a) * radius, y - Math.sin(a) * radius, a, radius * 2 * u, 2, color, 0.9);
        break;
      case 'shard':
        // Rombo de cristal que gira despacio y crece hasta el borde.
        for (let k = 0; k < 4; k++) {
          const a = this.clock * 0.8 + (k * Math.PI) / 2;
          const r = radius * (0.5 + 0.5 * u);
          const [ax, ay] = [x + Math.cos(a) * r, y + Math.sin(a) * r];
          const [bx, by] = [x + Math.cos(a + Math.PI / 2) * r, y + Math.sin(a + Math.PI / 2) * r];
          this.stroke(ax, ay, Math.atan2(by - ay, bx - ax), Math.hypot(bx - ax, by - ay), 1.5, color, 0.9);
        }
        break;
      case 'petals':
        // Pétalos (o dientes) en el borde que se cierran hacia el centro.
        for (let k = 0; k < 6; k++) {
          const a = seed + (k * Math.PI) / 3 + u * 0.8;
          const petal = this.threats.next(this.tex('disc'));
          petal.position.set(x + Math.cos(a) * radius * (1 - u * 0.6), y + Math.sin(a) * radius * (1 - u * 0.6));
          petal.scale.set(3 / CIRCLE_RADIUS);
          petal.tint = color;
        }
        break;
    }
  }

  /** Aviso de peligro de pixelfx: un fotograma precalculado por tamaño, color y avance. */
  private drawTelegraph(pool: Pool, x: number, y: number, radius: number, color: number, u: number) {
    const bucket = Math.max(12, Math.round(radius / 6) * 6);
    const half = bucket + 4;
    const frame = Math.min(TELEGRAPH_FRAMES - 1, Math.floor(clampUnit(u) * TELEGRAPH_FRAMES));
    const painted = this.pixelfx.threat.bake(`warn:${bucket}:${color}:${frame}`, half * 2, half * 2, half, half, (p) =>
      drawTelegraph(p, (frame + 0.5) / TELEGRAPH_FRAMES, { radius: bucket, color }),
    );
    const sprite = pool.next(painted.texture);
    sprite.anchor.set(painted.anchorX, painted.anchorY);
    sprite.position.set(x, y);
    sprite.scale.set(radius / bucket);
  }

  /** Rasgo de un élite (variedad): anillo de su color y, en los acorazados, el escudo de cara al jugador. */
  /** Borde de una zona de peligro: anillo claro sobre un contorno oscuro, legible sobre cualquier fondo o efecto. */
  private threatRing(x: number, y: number, radius: number, tint: number, alpha: number) {
    const outline = this.threats.next(this.tex('ring'));
    outline.position.set(x, y);
    outline.scale.set((radius + 1.5) / CIRCLE_RADIUS);
    outline.tint = 0x000000;
    outline.alpha = 0.5;
    const rim = this.threats.next(this.tex('ring'));
    rim.position.set(x, y);
    rim.scale.set(radius / CIRCLE_RADIUS);
    rim.tint = tint;
    rim.alpha = alpha;
  }

  private drawTrait(e: World['enemies'][number], px: number, py: number) {
    const color = ELITE_TRAITS[e.trait!].color;
    const ring = this.enemies.next(this.tex('ring'));
    ring.position.set(e.x, e.y + 2);
    ring.scale.set((e.radius + 5) / CIRCLE_RADIUS, (e.radius + 5) * 0.55 / CIRCLE_RADIUS);
    ring.tint = color;
    ring.alpha = 0.6 + 0.3 * Math.sin(this.clock * 5 + e.uid);
    if (e.trait !== 'armored') return;
    // Escudo frontal (pixelfx): arco de energía hacia el jugador, precalculado por tamaño y fotograma.
    const radius = Math.round(e.radius);
    const frame = Math.floor(this.clock * 10 + e.uid) % SHIELD_FRAMES;
    const half = radius + 12;
    const painted = this.pixelfx.aegis.bake(`${radius}:${color}:${frame}`, half * 2, half * 2, half, half, (q) =>
      drawEliteShield(q, frame / SHIELD_FRAMES, { radius, color }),
    );
    const shield = this.enemies.next(painted.texture);
    shield.anchor.set(painted.anchorX, painted.anchorY);
    shield.position.set(e.x, e.y);
    shield.rotation = Math.atan2(py - e.y, px - e.x);
  }

  /** Márgenes seguros actuales (solo se vuelven a medir al cambiar el tamaño de la pantalla). */
  private safeInsets(width: number, height: number) {
    const key = `${width}x${height}`;
    if (key !== this.insetsFor) {
      this.insetsFor = key;
      const css = getComputedStyle(this.insetProbe);
      const px = (v: string) => parseFloat(v) || 0;
      this.insets = { top: px(css.paddingTop), right: px(css.paddingRight), bottom: px(css.paddingBottom), left: px(css.paddingLeft) };
    }
    return this.insets;
  }

  /**
   * Indicadores en el borde de la pantalla hacia los cofres y el santuario que quedan fuera de ella (como en los juegos del género
   * Survivors): una insignia con fondo oscuro, aro y halo de su color que laten, su icono dentro y una flecha gruesa con
   * contorno que apunta al objetivo. Se quedan dentro de los márgenes seguros y, arriba, a la altura del tiempo de
   * partida (el desenfoque del sistema en el iPhone taparía el borde).
   */
  private drawChestArrows(w: World, width: number, height: number, zoom: number) {
    const p = w.player;
    const inset = this.safeInsets(width, height);
    const margin = 6;
    // Distancia en unidades del mundo desde el jugador (centro de la pantalla) hasta cada borde útil.
    const left = (width / 2 - inset.left) / zoom - margin;
    const right = (width / 2 - inset.right) / zoom - margin;
    const top = (height / 2 - inset.top - ARROW_TOP) / zoom;
    const bottom = (height / 2 - inset.bottom) / zoom - margin;
    // Cofres (dorado los de varias mejoras, ámbar el resto) y, con variedad, el santuario (violeta).
    const targets = w.pickups
      .filter((item) => item.kind === 'chest' && !item.dead)
      .map((item) => ({ x: item.x, y: item.y, color: item.value > 1 ? 0xffd25a : 0xf2a63c, icon: 'i_chest', scale: 1 }));
    if (w.shrine) targets.push({ x: w.shrine.x, y: w.shrine.y, color: 0xc49bff, icon: `o_shrine_${Math.floor(this.clock * 2.5) % 2}`, scale: 0.7 });
    for (const item of targets) {
      const dx = item.x - p.x;
      const dy = item.y - p.y;
      // Punto del borde útil en la dirección del objetivo; si está dentro de la pantalla, se ve y no lleva indicador.
      const k = Math.min(dx > 0 ? right / dx : dx < 0 ? left / -dx : Infinity, dy > 0 ? bottom / dy : dy < 0 ? top / -dy : Infinity);
      if (k >= 1) continue;
      const angle = Math.atan2(dy, dx);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const beat = 0.5 + 0.5 * Math.sin(this.clock * 6);
      const ex = p.x + dx * k;
      const ey = p.y + dy * k;
      // La insignia, hacia dentro; la flecha, entre ella y el borde.
      const bx = ex - cos * (BADGE.radius + 5);
      const by = ey - sin * (BADGE.radius + 5);
      const disc = (r: number, tint: number, alpha: number, add = false) => {
        const s = this.actors.next(this.tex('disc'));
        s.position.set(bx, by);
        s.scale.set(r / CIRCLE_RADIUS);
        s.tint = tint;
        s.alpha = alpha;
        if (add) s.blendMode = 'add';
      };
      disc(BADGE.radius * (1.55 + beat * 0.25), item.color, 0.25 + beat * 0.2, true);
      // Contorno oscuro, aro grueso del color y fondo oscuro dentro.
      disc(BADGE.radius + 1.5, 0x07060f, 0.95);
      disc(BADGE.radius, item.color, 1);
      disc(BADGE.radius - BADGE.rim, 0x1b1530, 0.95);
      const icon = this.actors.next(this.tex(item.icon));
      icon.position.set(bx, by);
      icon.scale.set(item.scale * (1 + beat * 0.08));
      // Flecha: contorno oscuro y, encima, las dos barras del color; avanza y vuelve con el latido.
      const tipX = ex - cos * (2 - beat * 1.5);
      const tipY = ey - sin * (2 - beat * 1.5);
      for (const [thick, long, tint] of [
        [BADGE.arrow + 1.6, BADGE.arrowLength + 1.2, 0x07060f],
        [BADGE.arrow, BADGE.arrowLength, item.color],
      ] as const)
        for (const side of [-1, 1]) {
          const bar = this.actors.next(this.tex('px'));
          bar.position.set(tipX + Math.cos(angle + side * 2.45) * long * 0.5, tipY + Math.sin(angle + side * 2.45) * long * 0.5);
          bar.rotation = angle - side * 0.7;
          bar.scale.set(long / 2, thick / 2);
          bar.tint = tint;
        }
    }
  }

  /** Estela: copias tenues del proyectil detrás de su trayectoria (dirección unitaria `dx, dy`). */
  private trail(shot: Projectile, dx: number, dy: number, rotation: number, steps = 3, gap = 4) {
    for (let i = steps; i >= 1; i--) {
      const t = this.shots.next(this.tex(shot.sprite));
      t.position.set(shot.x - dx * gap * i, shot.y - dy * gap * i);
      t.rotation = rotation;
      t.alpha = 0.5 - i * 0.12;
      t.scale.set(1 - i * 0.12);
      t.blendMode = 'add';
    }
  }

  /** Brillo bajo un proyectil del jugador: disco de su familia y, con sobremejora, halo de su silueta del color del tramo. */
  private glowUnder(shot: Projectile) {
    const tier = this.tiers[shot.weapon] ?? 0;
    const color = this.glows[shot.weapon] ?? 0xffffff;
    const size = Math.min(12, Math.max(4, shot.radius * 0.9)) * (1 + tier * 0.15);
    const glow = this.shots.next(this.tex('disc'));
    glow.position.set(shot.x, shot.y);
    glow.scale.set(size / CIRCLE_RADIUS);
    glow.tint = tier > 0 ? OVER_TIER_COLORS[tier] : color;
    glow.alpha = 0.2 + tier * 0.05;
    glow.blendMode = 'add';
    if (tier === 0) return;
    const halo = this.shots.next(this.tex(shot.sprite, true));
    halo.position.set(shot.x, shot.y);
    halo.rotation = shot.kind === 'orbit' ? 0 : shot.angle;
    halo.scale.set(1.3 + tier * 0.18 + Math.sin(this.clock * 10 + shot.x) * 0.06);
    // Tramo prismático: el color va cambiando.
    halo.tint = tier === 3 ? [0xff7ac3, 0xffd75e, 0x7fe3ff, 0x9bff8a][Math.floor(this.clock * 8 + shot.x * 0.1) % 4] : OVER_TIER_COLORS[tier];
    halo.alpha = 0.55;
    halo.blendMode = 'add';
  }

  /** Corona de sobremejora alrededor de un área (aura, ondas): anillo y destellos del color del tramo que giran. */
  private drawTierCrown(pool: Pool, x: number, y: number, radius: number, tier: number) {
    const color = OVER_TIER_COLORS[tier];
    const ring = pool.next(this.tex('ring'));
    ring.position.set(x, y);
    ring.scale.set((radius * 1.04) / CIRCLE_RADIUS);
    ring.tint = color;
    ring.alpha = 0.5;
    ring.blendMode = 'add';
    const beads = 6 + tier * 4;
    for (let k = 0; k < beads; k++) {
      const a = (k / beads) * Math.PI * 2 - this.clock * (0.8 + tier * 0.4);
      const bead = pool.next(this.tex('disc'));
      bead.position.set(x + Math.cos(a) * radius * 1.04, y + Math.sin(a) * radius * 1.04);
      bead.scale.set((2 + tier * 0.6) / CIRCLE_RADIUS);
      bead.tint = k % 2 ? 0xffffff : color;
      bead.alpha = 0.8;
      bead.blendMode = 'add';
    }
  }

  /** Columnas de luz de las subidas de poder (siguen al jugador mientras se apagan). */
  private drawSurges(pool: Pool) {
    const { x: px, y: py } = this.heroAt;
    for (const s of this.surges) {
      // Columna irregular (pixelfx), precalculada por potencia, color y fotograma de su vida.
      const t = 1 - s.life / SURGE_LIFE;
      const power = Math.min(3, Math.max(1, Math.round(s.power)));
      const H = surgeHeight(power);
      const frame = Math.min(SURGE_FRAMES - 1, Math.floor(clampUnit(t) * SURGE_FRAMES));
      const painted = this.pixelfx.surge.bake(`${power}:${s.color}:${frame}`, 72, H + 28, 36, H + 18, (p) =>
        drawSurge(p, (frame + 0.5) / SURGE_FRAMES, { color: s.color, power, seed: 5 + power }),
      );
      const column = pool.next(painted.texture);
      column.anchor.set(painted.anchorX, painted.anchorY);
      column.position.set(px, py + 2);
    }
  }

  /** Pinta un efecto de pixelfx y lo coloca en el mundo: `box` = [ancho, alto, origen x, origen y] del lienzo. */
  private drawPixelfx(pool: Pool, canvas: PixelfxCanvas, x: number, y: number, box: [number, number, number, number], draw: (p: Painter) => void, flip = false) {
    const painted: Painted = canvas.paint(box[0], box[1], box[2], box[3], draw, flip);
    const sprite = pool.next(painted.texture);
    sprite.anchor.set(painted.anchorX, painted.anchorY);
    sprite.position.set(x, y);
    return sprite;
  }

  private drawShot(shot: Projectile) {
    const pool = this.shots;
    if (shot.weapon >= 0 && GLOWING.has(shot.kind)) this.glowUnder(shot);
    switch (shot.kind) {
      case 'wave': {
        // Onda expansiva (pixelfx): se pinta en un lienzo propio centrado en el martillazo.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        const color = shot.color ?? 0xffc65a;
        const r = shot.radius;
        const seed = Math.floor(shot.sx * 7 + shot.sy * 13) & 0xffff;
        const half = shot.orbitR + 8;
        this.drawPixelfx(pool, this.pixelfx.wave, shot.sx, shot.sy, [half * 2, half * 2, half, half], (p) =>
          drawSeismicWave(p, t, { reach: shot.orbitR, color, seed }),
        );
        const tier = this.tiers[shot.weapon] ?? 0;
        if (tier > 0) this.drawTierCrown(pool, shot.sx, shot.sy, r, tier);
        return;
      }
      case 'vortex': {
        const color = shot.color ?? 0xb58cff;
        const tier = this.tiers[shot.weapon] ?? 0;
        if (shot.vx !== 0 || shot.vy !== 0) {
          // En vuelo: esfera oscura con borde brillante y estela.
          const speed = Math.hypot(shot.vx, shot.vy) || 1;
          for (let k = 4; k >= 0; k--) {
            const orb = pool.next(this.tex('disc'));
            orb.position.set(shot.x - (shot.vx / speed) * k * 4, shot.y - (shot.vy / speed) * k * 4);
            orb.scale.set((6 - k) / CIRCLE_RADIUS);
            orb.tint = k === 0 ? 0xffffff : color;
            orb.alpha = k === 0 ? 0.9 : 0.4 - k * 0.07;
            orb.blendMode = 'add';
          }
          const core = pool.next(this.tex('disc'));
          core.position.set(shot.x, shot.y);
          core.scale.set(3 / CIRCLE_RADIUS);
          core.tint = 0x0b0614;
          return;
        }
        // Abierto (pixelfx): disco de acreción con brazos en espiral, materia que cae y un núcleo negro. Se precalcula un ciclo
        // por tamaño, color y número de brazos; el giro de la partida, el desvanecido y el colapso se aplican al sprite.
        const r = shot.radius;
        const radius = Math.max(12, Math.round(r / 12) * 12);
        const half = radius + 16;
        const arms = 3 + tier;
        const accent = tier > 0 ? OVER_TIER_COLORS[tier] : 0xffffff;
        const frame = Math.floor(((this.clock % HOLE_LOOP) / HOLE_LOOP) * HOLE_FRAMES);
        const painted = this.pixelfx.hole.bake(`${radius}:${color}:${accent}:${arms}:${frame}`, half * 2, half * 2, half, half, (p) =>
          drawBlackHole(p, (frame / HOLE_FRAMES) * HOLE_LOOP, { radius, color, accent, arms, angle: 0, fade: 1, collapse: 0, seed: 5 }),
        );
        const collapse = Math.max(0, 1 - shot.life / 0.3);
        const sprite = pool.next(painted.texture);
        sprite.anchor.set(painted.anchorX, painted.anchorY);
        sprite.position.set(shot.x, shot.y);
        sprite.rotation = shot.angle;
        sprite.scale.set((r / radius) * (1 - 0.7 * collapse));
        sprite.alpha = Math.min(1, shot.life * 2.2 + 0.25) * this.yieldTo(shot.x, shot.y, r);
        return;
      }
      case 'bomb': {
        // Vuelo en arco: sube y baja, y gira.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y - Math.sin(t * Math.PI) * 34);
        s.rotation = t * 9;
        return;
      }
      case 'meteor': {
        // Cae del cielo: sombra en el suelo que se concreta al caer y el pez dando vueltas con su estela.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        const shadow = pool.next(this.tex('disc'));
        shadow.position.set(shot.tx, shot.ty);
        shadow.scale.set((shot.radius * (0.3 + 0.7 * t)) / CIRCLE_RADIUS);
        shadow.tint = 0x0b1a2a;
        shadow.alpha = 0.2 + 0.25 * t;
        const rot = Math.atan2(shot.ty - shot.sy, shot.tx - shot.sx);
        this.trail(shot, Math.cos(rot), Math.sin(rot), shot.angle, 3, 6);
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        s.rotation = shot.angle;
        return;
      }
      case 'bounce': {
        // Hoja (pixelfx) de las Hojas Cortantes o de la Tormenta de Hojas, o runa que rebota: gira con una estela larga.
        if (shot.sprite === 'x_bullet' || shot.sprite === 'x_slug') {
          const big = shot.sprite === 'x_slug';
          const color = shot.color ?? (big ? 0xa8f06a : 0x5ee08a);
          const frame = Math.floor(this.clock * 14 + shot.sx) % 8;
          const painted = this.pixelfx.proj.bake(`leaf:${color}:${big}:${frame}`, 32, 16, 20, 8, (p) => drawLeaf(p, frame / 8, { color, big }));
          const b = pool.next(painted.texture);
          b.anchor.set(painted.anchorX, painted.anchorY);
          b.position.set(shot.x, shot.y);
          b.rotation = Math.atan2(shot.vy, shot.vx);
          return;
        }
        const speed = Math.hypot(shot.vx, shot.vy) || 1;
        this.trail(shot, shot.vx / speed, shot.vy / speed, shot.angle, 4, 5);
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        s.rotation = shot.angle;
        return;
      }
      case 'cloud': {
        // Charco de zona (pixelfx): reflejos que derivan, ondas y motas que suben.
        const kind: PoolKind = shot.sprite === 'x_bubble' ? 'bubble' : shot.sprite === 'x_magma' ? 'magma' : 'water';
        // Cada tramo se pinta una vez por tamaño, color y fotograma (el dibujo es periódico) y se reutiliza.
        const radius = Math.max(8, Math.round(shot.radius / 8) * 8);
        const half = radius + 16;
        const color = shot.color ?? (kind === 'magma' ? 0xff5a1f : 0x6bc5ff);
        const variant = Math.floor(shot.x * 3 + shot.y) & 1;
        const frame = (Math.floor(((this.clock % POOL_LOOP) / POOL_LOOP) * POOL_FRAMES) + variant * 5) % POOL_FRAMES;
        const painted = this.pixelfx.pool.bake(`${kind}:${radius}:${color}:${variant}:${frame}`, half * 2, half * 2, half, half, (p) =>
          drawGroundPool(p, (frame / POOL_FRAMES) * POOL_LOOP, { radius, color, kind, fade: 1, seed: 3 + variant * 4 }),
        );
        // Va en el suelo: bajo los enemigos y bajo los charcos de los élites.
        const sprite = this.floor.next(painted.texture);
        sprite.anchor.set(painted.anchorX, painted.anchorY);
        sprite.position.set(shot.x, shot.y);
        sprite.scale.set(shot.radius / radius);
        sprite.alpha = (kind === 'magma' ? Math.min(1, shot.life / 1.4) : Math.min(1, shot.life * 2)) * this.yieldTo(shot.x, shot.y, shot.radius);
        return;
      }
      case 'slash': {
        // Destello del tajo: la media luna se estira y se desvanece.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        s.rotation = shot.angle;
        if (shot.sprite === 'x_finisher' || shot.sprite === 'x_victory') {
          s.visible = false;
          this.drawVictorySlash(pool, shot, t);
          return;
        } else {
          const id = this.weaponIds[shot.weapon];
          if (id === 'vento' || id === 'galedance') this.drawGust(pool, shot, s, t, id === 'galedance');
          else {
            const [body, hot, tip] = id === 'galewhip' ? [0x7a0c20, 0xff2f4a, 0xffc0c8] : [0x6e2c12, 0xff7a24, 0xffe08a];
            const options = { reach: shot.radius, body, hot, tip, seed: Math.floor(shot.x * 7 + shot.y * 3) & 0xffff };
            const half = shot.radius / 2 + 16;
            s.visible = false;
            this.drawPixelfx(pool, this.pixelfx.lash, shot.x, shot.y, [half * 2, 64, half, 32], (p) => drawLashSlash(p, t, options), Math.cos(shot.angle) < 0);
          }
          return;
        }
        return;
      }
      case 'dial':
        this.drawTimeDial(pool, shot);
        return;
      case 'breath':
        this.drawBreath(pool, shot);
        return;
      case 'tide':
        this.drawGreatWave(pool, shot);
        return;
      case 'cage':
        this.drawTeslaCage(pool, shot);
        return;
      case 'quartz':
        this.drawQuartzLine(pool, shot);
        return;
      case 'roots':
        this.drawRootTangle(pool, shot);
        return;
      case 'eye':
        this.drawWindEye(pool, shot);
        return;
      case 'twister':
        this.drawTwisterShot(pool, shot);
        return;
      case 'sting': {
        this.trail(shot, Math.cos(shot.angle), Math.sin(shot.angle), shot.angle, 2, 5);
        // Colmena: deja un rastro de motas que dibuja la curva con la que persigue a su presa.
        if (shot.total === 1 && this.weaponIds[shot.weapon] === 'dawnlance' && Math.random() < 0.6)
          this.spark(shot.x, shot.y, 0, 0, 0.3, 0xffd24a, { size: 0.8 });
        const swarm = this.weaponIds[shot.weapon] === 'dawnlance';
        const color = swarm ? 0xffd24a : 0xf5a623;
        const frame = Math.floor(this.clock * 14) % 6;
        const painted = this.pixelfx.proj.bake(`sting:${color}:${frame}`, 36, 24, 24, 12, (p) => drawStinger(p, frame / 6, { color, swarm }));
        const s = pool.next(painted.texture);
        s.anchor.set(painted.anchorX, painted.anchorY);
        s.position.set(shot.x, shot.y);
        s.rotation = shot.angle;
        return;
      }
      case 'ram':
        this.drawRam(pool, shot);
        return;
      case 'die': {
        if (this.weaponIds[shot.weapon] === 'boomerang') {
          this.drawDie(pool, shot);
          return;
        }
        const shadow = pool.next(this.tex('disc'));
        const flight = shot.life - DICE.linger;
        const t = flight > 0 ? 1 - flight / shot.total : 1;
        shadow.position.set(shot.sx + (shot.tx - shot.sx) * t, shot.sy + (shot.ty - shot.sy) * t + 5);
        shadow.scale.set(5 / CIRCLE_RADIUS, 2 / CIRCLE_RADIUS);
        shadow.tint = 0x000000;
        shadow.alpha = 0.3;
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        s.rotation = shot.angle;
        if (shot.orbitR === 0) return;
        // En el suelo: enseña la cara que ha salido (el seis brilla) y se desvanece.
        this.drawDiceHit(pool, shot, shot.color ?? 0xffd75e, DICE.linger - shot.life);
        const fade = Math.min(1, shot.life / 0.15);
        s.alpha = fade;
        s.scale.set(1.15);
        if (shot.orbitR === 6) {
          const halo = pool.next(this.tex('disc'));
          halo.position.set(shot.x, shot.y);
          halo.scale.set(12 / CIRCLE_RADIUS);
          halo.tint = 0xffd75e;
          halo.alpha = 0.5 * fade;
          halo.blendMode = 'add';
        }
        for (const [px, py] of PIPS[shot.orbitR - 1] ?? []) {
          const pip = pool.next(this.tex('px'));
          pip.position.set(shot.x + px * 3, shot.y + py * 3);
          pip.scale.set(1.5);
          pip.tint = shot.orbitR === 6 ? 0xc0392b : 0x2a1a10;
          pip.alpha = fade;
        }
        return;
      }
      case 'fuse': {
        // Chispa: recorre el reguero que queda por prender.
        const path = shot.path ?? [];
        if (this.weaponIds[shot.weapon] === 'firewand') {
          this.drawPowderLine(pool, path, shot.orbitR * 2, 2);
          if (shot.total >= 0) this.drawFuseSpark(pool, shot);
          return;
        }
        for (let i = shot.orbitR * 2; i < path.length; i += 2) this.grain(pool, path[i], path[i + 1], 0x4a3020, 0xffb347, i);
        if (shot.total < 0) return;
        const glow = pool.next(this.tex('disc'));
        glow.position.set(shot.x, shot.y);
        glow.scale.set((6 + Math.random() * 2) / CIRCLE_RADIUS);
        glow.tint = shot.color ?? 0xff8a3a;
        glow.alpha = 0.8;
        glow.blendMode = 'add';
        const core = pool.next(this.tex('disc'));
        core.position.set(shot.x, shot.y);
        core.scale.set(2 / CIRCLE_RADIUS);
        core.tint = 0xffffff;
        if (Math.random() < 0.6) {
          const a = Math.random() * Math.PI * 2;
          this.spark(shot.x, shot.y, Math.cos(a) * 50, Math.sin(a) * 50 - 20, 0.25, Math.random() < 0.5 ? 0xffd27a : 0xff5a1f, { size: 1, drag: 3, grav: 40 });
        }
        return;
      }
      case 'mirror': {
        if (this.weaponIds[shot.weapon] === 'ricochet') {
          this.drawCrystal(pool, shot, shot.color ?? 0xbfe8ff, 0.75, Math.min(1, shot.life / 0.2) * Math.min(1, (shot.total - shot.life) / 0.1 + 0.2), false);
          return;
        }
        // Espejo: arco de cristal alrededor del jugador con un brillo que lo recorre.
        const color = shot.color ?? 0xbfe8ff;
        // Un prisma del Bastión que se está recargando (`ty` > 0) se ve apagado: por ahí pasan los disparos.
        const fade = Math.min(1, shot.life / 0.2) * Math.min(1, (shot.total - shot.life) / 0.1 + 0.2) * (shot.ty > 0 ? 0.3 : 1);
        const arc = this.weaponIds[shot.weapon] === 'luckyblades' ? MIRROR.bastionArc : MIRROR.arc;
        this.drawCrystal(pool, shot, color, arc, fade, true);
        return;
      }
      case 'critter': {
        // Remolino: gira deformándose, con polvo en la base y un pez dando vueltas dentro.
        const base = pool.next(this.tex('disc'));
        base.position.set(shot.x, shot.y + 7);
        base.scale.set(9 / CIRCLE_RADIUS, 3 / CIRCLE_RADIUS);
        base.tint = 0xd8f0ff;
        base.alpha = 0.3;
        const s = pool.next(this.tex(shot.sprite));
        const size = Math.max(1, shot.radius / 8);
        s.position.set(shot.x + Math.sin(this.clock * 18) * 1.5, shot.y);
        s.scale.set((Math.sin(this.clock * 20) > 0 ? 1 : -1) * size, size);
        s.alpha = Math.min(1, shot.life * 3);
        const fish = pool.next(this.tex('x_tuna'));
        fish.position.set(shot.x + Math.cos(this.clock * 9) * 4, shot.y - 2 + Math.sin(this.clock * 9) * 2);
        fish.rotation = this.clock * 9;
        fish.scale.set(0.6);
        fish.alpha = s.alpha;
        return;
      }
      case 'column': {
        this.drawManaColumn(pool, shot);
        return;
      }
      case 'ray': {
        const id = this.weaponIds[shot.weapon];
        const strike = (id === 'storm' || id === 'tempest') && shot.radius === 2.5;
        if (strike || (id === 'sunquake' && shot.radius === 6)) {
          // Rayo del cielo (pixelfx): el origen del dibujo es el punto de impacto. La onda crece con el área del arma.
          const t = 1 - Math.max(0, shot.life) / shot.total;
          const height = shot.ty - shot.y;
          const reach = shot.orbitR || 24;
          const half = Math.ceil(reach) + 28;
          const options = { height, topDx: shot.x - shot.tx, color: shot.color ?? 0xbfe8ff, seed: Math.floor(shot.sx * 3) & 0xffff, reach };
          this.drawPixelfx(pool, this.pixelfx.bolt, shot.tx, shot.ty, [half * 2, height + half + 8, half, height + 8], (p) => drawLightningStrike(p, t, options));
          return;
        }
        if (id === 'phaser' || id === 'photonstorm') {
          // Haz láser (pixelfx): se pinta a lo largo de su eje y se gira hacia el destino.
          const length = Math.hypot(shot.tx - shot.x, shot.ty - shot.y);
          const half = Math.max(2, shot.radius);
          const h = Math.ceil(half * 2.4) + 12;
          const options = { length, half, color: shot.color ?? 0xffffff, seed: Math.floor(shot.sx * 3 + shot.sy) & 0xffff };
          const u = 1 - Math.max(0, shot.life) / shot.total;
          const painted = this.pixelfx.laser.paint(Math.ceil(length) + 8, h, 4, h / 2, (p) => drawLaser(p, u, options));
          const beam = pool.next(painted.texture);
          beam.anchor.set(painted.anchorX, painted.anchorY);
          beam.position.set(shot.x, shot.y);
          beam.rotation = Math.atan2(shot.ty - shot.y, shot.tx - shot.x);
          return;
        }
        // Haz o rayo: halo del color del arma y núcleo blanco que se estrechan al apagarse; los rayos finos, quebrados.
        const t = Math.max(0, shot.life) / shot.total;
        const color = shot.color ?? 0xffffff;
        const dx = shot.tx - shot.x;
        const dy = shot.ty - shot.y;
        const len = Math.hypot(dx, dy) || 1;
        const jagged = shot.radius < 3.5 && len > 30;
        const parts = jagged ? 5 : 1;
        let px = shot.x;
        let py = shot.y;
        for (let k = 1; k <= parts; k++) {
          const f = k / parts;
          const off = k < parts ? Math.sin(shot.sx * 0.37 + k * 2.3 + this.clock * 40) * 6 : 0;
          const nx = shot.x + dx * f - (dy / len) * off;
          const ny = shot.y + dy * f + (dx / len) * off;
          const sdx = nx - px;
          const sdy = ny - py;
          const glow = pool.next(this.tex('px'));
          glow.position.set(px + sdx / 2, py + sdy / 2);
          glow.rotation = Math.atan2(sdy, sdx);
          glow.scale.set(Math.hypot(sdx, sdy) / 2 + 0.5, shot.radius * (0.5 + t * 0.5));
          glow.tint = color;
          glow.alpha = (shot.radius > 6 ? 0.35 : 0.55) * t + 0.15;
          const core = pool.next(this.tex('px'));
          core.position.copyFrom(glow.position);
          core.rotation = glow.rotation;
          core.scale.set(glow.scale.x, Math.max(0.5, shot.radius * 0.35 * t));
          core.alpha = Math.min(1, t * 1.4);
          px = nx;
          py = ny;
        }
        if (jagged) {
          const spark = pool.next(this.tex('disc'));
          spark.position.set(shot.tx, shot.ty);
          spark.scale.set((6 * t + 2) / CIRCLE_RADIUS);
          spark.tint = color;
          spark.alpha = t;
        }
        return;
      }
      case 'flare': {
        if (shot.sprite === 'x_flare') {
          this.drawSpellFlame(shot);
          return;
        }
        // Llamarada: crece, sube un poco y se apaga.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        if (this.weaponIds[shot.weapon] === 'muspell') {
          this.drawInfernalRing(shot, t);
          return;
        }
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y - t * 4);
        s.rotation = Math.sin(shot.sx * 0.3) * 0.5;
        s.scale.set(Math.max(0.6, shot.radius / 5));
        s.alpha = 1 - t * t;
        return;
      }
      case 'leap': {
        // Pez saltarín: gira en el aire, se mece junto al jugador y suelta burbujas.
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        s.rotation = shot.total === 0 ? Math.atan2(shot.vy, shot.vx || 0.001) : Math.sin(this.clock * 6) * 0.3;
        s.scale.set(Math.max(1, shot.radius / 8));
        s.alpha = Math.min(1, shot.life * 3);
        const b = pool.next(this.tex('x_bubble'));
        const rise = (this.clock * 1.5 + shot.sx) % 1;
        b.position.set(shot.x - 5, shot.y - 4 - rise * 10);
        b.alpha = (1 - rise) * s.alpha;
        return;
      }
      case 'wisp':
        this.drawWisp(pool, shot);
        return;
      case 'galaxy': {
        // Ojo del Huracán: la pantalla se oscurece y un huracán gira alrededor del jugador, que dentro es intocable.
        const elapsed = shot.sx - shot.life;
        const fade = Math.min(1, shot.life, elapsed * 4 + 0.2);
        const warn = shot.life < 1.2 ? 0.6 + 0.4 * Math.sin(this.clock * 30) : 1;
        const veil = pool.next(this.tex('px'));
        veil.position.set(shot.x, shot.y);
        veil.scale.set(400, 300);
        veil.tint = 0x06262a;
        veil.alpha = 0.42 * fade;
        for (let k = 0; k < 3; k++) {
          const core = pool.next(this.tex('disc'));
          core.position.set(shot.x, shot.y);
          core.scale.set((60 + k * 55 + Math.sin(this.clock * 5 + k) * 6) / CIRCLE_RADIUS, (36 + k * 34) / CIRCLE_RADIUS);
          core.tint = [0xffffff, 0x9ff0e6, 0x3fb8c8][k];
          core.alpha = (0.32 - k * 0.08) * fade;
          core.blendMode = 'add';
        }
        for (let arm = 0; arm < 6; arm++)
          for (let k = 0; k < 22; k++) {
            const r = 10 + k * 11;
            const a = shot.angle + arm * (Math.PI / 3) + k * 0.28;
            const star = pool.next(this.tex(k % 2 === 0 ? 'disc' : 'px'));
            star.position.set(shot.x + Math.cos(a) * r, shot.y + Math.sin(a) * r * 0.62);
            star.scale.set(k % 2 === 0 ? (2.5 + (k % 3) * 1.2) / CIRCLE_RADIUS : 1.2);
            star.tint = [0xffffff, 0x9ff0e6, 0x6fe8d8, 0xd8fff8, 0x3fb8c8][(arm + k) % 5];
            star.alpha = fade * warn * (1 - k * 0.025);
            star.blendMode = 'add';
          }
        // Ondas que salen del jugador sin parar.
        for (let k = 0; k < 3; k++) {
          const t = (this.clock * 0.8 + k / 3) % 1;
          const ring = pool.next(this.tex('ring'));
          ring.position.set(shot.x, shot.y);
          ring.scale.set((20 + t * 300) / CIRCLE_RADIUS, ((20 + t * 300) * 0.62) / CIRCLE_RADIUS);
          ring.tint = k % 2 ? 0x9ff0e6 : 0xffffff;
          ring.alpha = (1 - t) * 0.5 * fade;
          ring.blendMode = 'add';
        }
        // Ojo en calma alrededor del jugador: escudo de invulnerabilidad.
        const shield = pool.next(this.tex('ring'));
        shield.position.set(shot.x, shot.y);
        shield.scale.set((15 + Math.sin(this.clock * 8) * 1.2) / CIRCLE_RADIUS);
        shield.tint = 0xe8fffc;
        shield.alpha = 0.9 * warn;
        shield.blendMode = 'add';
        const glow = pool.next(this.tex('disc'));
        glow.position.set(shot.x, shot.y);
        glow.scale.set(14 / CIRCLE_RADIUS);
        glow.tint = 0x9ff0e6;
        glow.alpha = 0.3 * warn;
        glow.blendMode = 'add';
        // Fogonazo blanco al activarse.
        if (elapsed < 0.4) {
          const flash = pool.next(this.tex('px'));
          flash.position.set(shot.x, shot.y);
          flash.scale.set(400, 300);
          flash.alpha = 0.85 * (1 - elapsed / 0.4);
          flash.blendMode = 'add';
        }
        return;
      }
      default: {
        const wandId = this.weaponIds[shot.weapon];
        if (shot.kind === 'bolt' && (wandId === 'spark' || wandId === 'constellation')) {
          const star = wandId === 'constellation';
          const color = shot.color ?? 0x9fd8ff;
          const frame = Math.floor(this.clock * 12 + shot.sx * 0.1) % 8;
          const painted = this.pixelfx.proj.bake(`wand:${color}:${star}:${frame}`, 40, 28, 28, 14, (p) => drawSparkBolt(p, frame / 8, { color, star, seed: 1 }));
          const w = pool.next(painted.texture);
          w.anchor.set(painted.anchorX, painted.anchorY);
          w.position.set(shot.x, shot.y);
          w.rotation = shot.angle;
          return;
        }
        if (shot.kind === 'bolt' || shot.kind === 'lance')
          this.trail(shot, Math.cos(shot.angle), Math.sin(shot.angle), shot.angle, 2, shot.kind === 'bolt' ? 4 : 8);
        if (shot.kind === 'orbit' && (this.weaponIds[shot.weapon] === 'eclipse' || this.weaponIds[shot.weapon] === 'orbs')) {
          // Esferas de Agua y Géiser Orbital (pixelfx): la bola de agua entera, sin sprite.
          const geyser = this.weaponIds[shot.weapon] === 'eclipse';
          if (geyser) this.drawRiteBook(pool, shot);
          const color = shot.color ?? (geyser ? 0x4fc8ff : 0x6bc5ff);
          const frame = Math.floor(this.clock * 12 + shot.angle * 2) % 12;
          const painted = this.pixelfx.proj.bake(`orb:${color}:${geyser}:${frame}`, 44, 44, 22, 22, (p) => drawWaterOrb(p, frame / 12, { color, geyser }));
          const orb = pool.next(painted.texture);
          orb.anchor.set(painted.anchorX, painted.anchorY);
          orb.position.set(shot.x, shot.y);
          return;
        }
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        if (shot.kind !== 'orbit') s.rotation = shot.angle;
        if (shot.kind === 'lance') s.scale.set(1, Math.max(1, shot.radius / 6));
        // Disparos reflejados por la Égida: del color del espejo.
        const id = this.weaponIds[shot.weapon];
        if (shot.color && (id === 'ricochet' || id === 'luckyblades')) s.tint = shot.color;
      }
    }
  }

  /**
   * Proyectil enemigo (capa de amenazas, encima de los efectos del jugador): sombra oscura que lo recorta sobre
   * cualquier fondo, halo rojo que late y estela; las flechas, más larga.
   */
  private drawEnemyShot(shot: Projectile) {
    const pool = this.threats;
    // Sombra oscura, halo rojo y estela sobre el sprite del proyectil (las flechas, con la estela más larga).
    const arrow = shot.sprite === 'x_arrow';
    const pulse = 1 + Math.sin(this.clock * 14 + shot.x) * 0.15;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const dx = shot.vx / speed;
    const dy = shot.vy / speed;
    const shade = pool.next(this.tex('disc'));
    shade.position.set(shot.x, shot.y);
    shade.scale.set(Math.max(6.5, shot.radius * 1.2) / CIRCLE_RADIUS);
    shade.tint = 0x000000;
    shade.alpha = 0.4;
    const halo = pool.next(this.tex('disc'));
    halo.position.set(shot.x, shot.y);
    halo.scale.set((Math.max(7, shot.radius * 1.3) * pulse) / CIRCLE_RADIUS);
    halo.tint = shot.color ?? 0xff3c4a;
    halo.alpha = 0.4;
    halo.blendMode = 'add';
    const tail = pool.next(this.tex('px'));
    const length = arrow ? 9 : 5;
    tail.position.set(shot.x - dx * length, shot.y - dy * length);
    tail.rotation = Math.atan2(shot.vy, shot.vx);
    tail.scale.set(length, 1.2);
    tail.tint = shot.color ?? 0xff7a5a;
    tail.alpha = 0.55;
    tail.blendMode = 'add';
    // Los sprites grandes (tajos, tornados) se encogen hasta el tamaño de su radio: las rocas rodantes, enormes.
    const texture = this.tex(shot.sprite);
    const sprite = pool.next(texture);
    sprite.position.set(shot.x, shot.y);
    sprite.rotation = shot.angle;
    sprite.scale.set(Math.min(Math.max(1.5, shot.radius / 4), (Math.max(5, shot.radius) * 5) / Math.max(texture.width, texture.height, 1)));
  }

  /** Grano de pólvora (o de lava) en el suelo, con un destello que titila. */
  private grain(pool: Pool, x: number, y: number, color: number, glint: number, seed: number) {
    const g = pool.next(this.tex('px'));
    g.position.set(x, y);
    g.scale.set(1.6);
    g.tint = color;
    if (Math.sin(this.clock * 7 + seed) > 0.7) {
      const spark = pool.next(this.tex('px'));
      spark.position.set(x, y - 1);
      spark.tint = glint;
      spark.blendMode = 'add';
    }
  }

  /** Rastro de la Mecha Detonante (y del Sendero Volcánico) que el jugador va dejando. */
  private drawPowder(trail: number[], volcano: boolean) {
    if (!volcano) {
      this.drawPowderLine(this.under, trail, 0, 3);
      return;
    }
    for (let i = 0; i < trail.length; i += 3)
      this.grain(this.under, trail[i], trail[i + 1], 0x6a2010, 0xff5a1f, i);
  }

  /** Ariete Rúnico y bloques de la Prensa: el sprite orientado a su avance, con sombra y un rastro corto de polvo. */
  private drawRam(pool: Pool, shot: Projectile) {
    const color = shot.color ?? 0xffc46a;
    const dx = Math.cos(shot.angle);
    const dy = Math.sin(shot.angle);
    const shadow = pool.next(this.tex('disc'));
    shadow.position.set(shot.x, shot.y + shot.radius * 0.7);
    shadow.scale.set((shot.radius * 1.2) / CIRCLE_RADIUS, (shot.radius * 0.45) / CIRCLE_RADIUS);
    shadow.tint = 0x000000;
    shadow.alpha = 0.3;
    const radius = Math.max(6, Math.round(shot.radius / 2) * 2);
    const half = Math.ceil(radius * 3) + 8;
    const frame = Math.floor(this.clock * 10) % 8;
    const painted = this.pixelfx.proj.bake(`ram:${radius}:${color}:${frame}`, half * 2, half * 2, half, half, (p) => drawRuneCharge(p, frame / 8, { radius, color }));
    const charge = pool.next(painted.texture);
    charge.anchor.set(painted.anchorX, painted.anchorY);
    charge.position.set(shot.x, shot.y);
    charge.rotation = shot.angle;
    const s = pool.next(this.tex(shot.sprite));
    s.position.set(shot.x, shot.y);
    s.rotation = shot.angle;
    s.scale.set(Math.max(1, shot.radius / 8));
    if (Math.random() < 0.5) this.spark(shot.x - dx * shot.radius, shot.y - dy * shot.radius, -dx * 12, -dy * 12 - 6, 0.25, color, { size: 1, drag: 3 });
  }

  /**
   * Dados Voltaicos: marca de caída, dado de acero que voltea en el aire chisporroteando y, al caer, un rayo del cielo y la
   * cara con una descarga del color de la tirada.
   */
  private drawDie(pool: Pool, shot: Projectile) {
    const flight = shot.life - DICE.linger;
    const t = flight > 0 ? 1 - flight / shot.total : 1;
    const gx = shot.sx + (shot.tx - shot.sx) * t;
    const gy = shot.sy + (shot.ty - shot.sy) * t;
    const shadow = pool.next(this.tex('disc'));
    shadow.position.set(gx, gy + 6);
    shadow.scale.set((3 + t * 4) / CIRCLE_RADIUS, (1.2 + t * 1.6) / CIRCLE_RADIUS);
    shadow.tint = 0x000000;
    shadow.alpha = 0.2 + t * 0.2;
    if (shot.orbitR === 0) {
      // Retícula donde va a caer: se cierra según se acerca.
      const mark = pool.next(this.tex('ring'));
      mark.position.set(shot.tx, shot.ty);
      mark.scale.set((shot.radius * (1.3 - t * 0.6)) / CIRCLE_RADIUS);
      mark.tint = 0xffe14a;
      mark.alpha = 0.15 + t * 0.35;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + this.clock * 3;
        const tick = pool.next(this.tex('px'));
        tick.position.set(shot.tx + Math.cos(a) * shot.radius * (1.3 - t * 0.6), shot.ty + Math.sin(a) * shot.radius * (1.3 - t * 0.6));
        tick.rotation = a;
        tick.scale.set(1.6, 0.6);
        tick.tint = 0xffffff;
        tick.alpha = mark.alpha + 0.2;
      }
      for (let k = 2; k >= 1; k--) {
        const ghost = pool.next(this.tex(DIE_TUMBLE[0]));
        const back = 1 - k * 0.07;
        ghost.position.set(shot.sx + (shot.tx - shot.sx) * t * back, shot.sy + (shot.ty - shot.sy) * t * back - Math.sin(Math.PI * t * back) * 28);
        ghost.rotation = shot.angle - k * 0.5;
        ghost.alpha = 0.22 / k;
        ghost.blendMode = 'add';
      }
      // Da vueltas: el cubo enseña caras distintas según gira.
      const s = pool.next(this.tex(DIE_TUMBLE[Math.floor(shot.angle / 1.3) % DIE_TUMBLE.length]));
      s.position.set(shot.x, shot.y);
      s.rotation = Math.sin(shot.angle * 0.5) * 0.5;
      s.scale.set(1.15);
      s.tint = DIE_TINT;
      // Chisporrotea: arcos cortos que saltan del dado.
      for (let k = 0; k < 2; k++) {
        const a = this.clock * 17 + k * 3.1 + shot.sx;
        const mx = shot.x + Math.cos(a) * 6;
        const my = shot.y + Math.sin(a) * 6;
        this.segment(pool, shot.x + Math.cos(a) * 3, shot.y + Math.sin(a) * 3, mx + Math.sin(a * 3) * 2, my, 1, 0xfff27a, 0.8, true);
        this.segment(pool, mx + Math.sin(a * 3) * 2, my, shot.x + Math.cos(a + 0.4) * 10, shot.y + Math.sin(a + 0.4) * 10, 1, 0x9fe6ff, 0.6, true);
      }
      return;
    }
    // En el suelo: aparece de golpe más grande y se asienta; el brillo es del color de la cara.
    const elapsed = DICE.linger - shot.life;
    const pop = 1.25 + 0.5 * Math.max(0, 1 - elapsed / 0.12);
    const fade = Math.min(1, shot.life / 0.15);
    const face = shot.orbitR;
    const color = DIE_COLORS[face - 1] ?? 0xffffff;
    const halo = pool.next(this.tex('disc'));
    halo.position.set(shot.x, shot.y);
    halo.scale.set((8 + face * 1.6) / CIRCLE_RADIUS);
    halo.tint = color;
    halo.alpha = (0.35 + face * 0.04) * fade;
    halo.blendMode = 'add';
    this.drawDiceHit(pool, shot, color, elapsed);
    // Sombra bajo el dado y la cara que ha salido (con sus puntos pintados).
    const base = pool.next(this.tex('disc'));
    base.position.set(shot.x + 1, shot.y + 7 * pop);
    base.scale.set((6 * pop) / CIRCLE_RADIUS, (2 * pop) / CIRCLE_RADIUS);
    base.tint = 0x000000;
    base.alpha = 0.35 * fade;
    // Rayo que cae sobre el dado al tocar el suelo: zigzag desde arriba que se apaga enseguida.
    if (elapsed < 0.16) {
      const k = 1 - elapsed / 0.16;
      let px = shot.x + (rand01(shot.sx) - 0.5) * 16;
      let py = shot.y - 90;
      for (let i = 1; i <= 6; i++) {
        const nx = i === 6 ? shot.x : shot.x + (rand01(shot.sx + i * 7.3) - 0.5) * 14 * (1 - i / 6);
        const ny = shot.y - 90 + i * 15;
        this.segment(pool, px, py, nx, ny, 5, color, 0.35 * k, true);
        this.segment(pool, px, py, nx, ny, 1.6, 0xffffff, k, true);
        px = nx;
        py = ny;
      }
    }
    const s = pool.next(this.tex(`x_dieface${face}`));
    s.position.set(shot.x, shot.y);
    s.scale.set(pop);
    s.alpha = fade;
    s.tint = DIE_TINT;
    if (!this.landed.has(shot)) {
      this.landed.add(shot);
      for (let k = 0; k < 6 + face * 2; k++) {
        const a = (k / (6 + face * 2)) * Math.PI * 2;
        const v = 40 + face * 8;
        this.spark(shot.x, shot.y, Math.cos(a) * v, Math.sin(a) * v - 10, 0.35, k % 2 ? color : 0xffffff, { size: 1.2, drag: 4, grav: 30 });
      }
    }
  }

  /** Aliento de Brasa / del Volcán: cono de fuego pegado a la bestia, con chispas y destellos de brasa. */
  private drawBreath(pool: Pool, shot: Projectile) {
    const reach = Math.max(24, Math.round(shot.orbitR / 6) * 6);
    const half = shot.tx;
    const left = shot.life;
    const options = {
      reach,
      half,
      volcano: shot.tx > 0.45,
      fade: Math.min(1, (shot.sx - left) / 0.12 + 0.2, left / 0.18),
      seed: 4,
    };
    const E = Math.ceil(reach * Math.tan(half)) + 14;
    const sprite = this.drawPixelfx(pool, this.pixelfx.breath, shot.x, shot.y - 2, [reach + 24, E * 2, 8, E], (p) => drawBreath(p, this.clock, options));
    sprite.rotation = shot.angle;
    sprite.scale.set(shot.orbitR / reach);
    if (Math.random() < 0.5) {
      const a = shot.angle + (Math.random() - 0.5) * half * 1.6;
      const d = shot.orbitR * (0.3 + Math.random() * 0.7);
      this.spark(shot.x + Math.cos(a) * d, shot.y + Math.sin(a) * d, Math.cos(a) * 30, Math.sin(a) * 30 - 30, 0.5, Math.random() < 0.5 ? 0xffd25a : 0xff6a2a, { size: 1.3, drag: 2 });
    }
  }

  /** Gran Ola / Maremoto: pared de agua con espuma en la cresta que cruza hacia delante. */
  private drawGreatWave(pool: Pool, shot: Projectile) {
    const evo = this.weaponIds[shot.weapon] === 'beast_water_evo';
    const half = Math.max(16, Math.round(shot.orbitR / 4) * 4);
    const depth = 40;
    const options = { half, depth, color: shot.color ?? 0x7fd0ff, foam: evo, fade: Math.min(1, shot.life * 5, (shot.sx - shot.life) * 8 + 0.3), seed: 5 };
    const W = depth + (evo ? 18 : 0) + 30;
    const sprite = this.drawPixelfx(pool, this.pixelfx.tide, shot.x, shot.y, [W + 24, half * 2 + 20, W, half + 10], (p) => drawTide(p, this.clock, options));
    sprite.rotation = shot.angle;
    sprite.scale.set(shot.orbitR / half);
    if (Math.random() < 0.6) {
      const across = (Math.random() * 2 - 1) * shot.orbitR;
      const [c, s] = [Math.cos(shot.angle), Math.sin(shot.angle)];
      this.spark(shot.x - s * across, shot.y + c * across, c * 50, s * 50 - 25, 0.45, Math.random() < 0.5 ? 0xffffff : 0x9fe0ff, { size: 1.2, drag: 2, grav: 120 });
    }
  }

  /** Jaula Tesla / de Tormenta: pilones, vallas de rayos y suelo cargado en un solo lienzo centrado en la jaula. */
  private drawTeslaCage(pool: Pool, shot: Projectile) {
    const R = shot.orbitR;
    const left = shot.life;
    const options = {
      radius: R,
      n: shot.pierce,
      angle: shot.angle,
      color: shot.color ?? 0xffe14a,
      fade: Math.min(1, (shot.ty - left) * 4 + 0.2, left * 3),
      charge: Math.max(0, 1 - left / 0.6),
      storm: this.weaponIds[shot.weapon] === 'beast_electric_evo',
      seed: 6,
    };
    const half = Math.ceil(R) + 24;
    this.drawPixelfx(pool, this.pixelfx.cage, shot.sx, shot.sy, [half * 2, half * 2, half, half], (p) => drawCage(p, this.clock, options));
    if (Math.random() < 0.4) this.spark(shot.sx + (Math.random() - 0.5) * R * 1.6, shot.sy + (Math.random() - 0.5) * R * 1.6, 0, -20, 0.3, 0xfff27a, { size: 1 });
  }

  /** Espinas de Cuarzo: un racimo de cristal en cada tramo que ya ha brotado (los cristales se pintan una vez por edad). */
  private drawQuartzLine(pool: Pool, shot: Projectile) {
    const evo = this.weaponIds[shot.weapon] === 'beast_stone_evo';
    const segs = Math.max(2, Math.round(shot.orbitR / 16));
    const elapsed = shot.total - shot.life;
    const height = evo ? 30 : 24;
    const color = shot.color ?? 0xc9a06a;
    const last = evo ? segs * 2 : segs;
    for (let k = 0; k < Math.min(shot.tx, last); k++) {
      const inward = k >= segs;
      const born = k * shot.vx + (inward ? 0.15 : 0);
      const age = elapsed - born;
      const seg = inward ? last - 1 - k : k;
      // Cada tramo se queda hasta el final de la línea y se apaga en el último cuarto de segundo.
      const fade = Math.min(1, shot.life / 0.25);
      const frame = Math.min(6, Math.floor(age / 0.03));
      const variant = (k * 7 + Math.floor(shot.sx)) & 3;
      const painted = this.pixelfx.quartz.bake(`${frame}:${variant}:${color}:${height}:${evo}`, 44, height * 1.6 + 10, 22, height * 1.5, (p) =>
        drawQuartzSpike(p, frame * 0.03 + (frame >= 6 ? 1 : 0), { height: height * (0.8 + variant * 0.1), color, star: evo, seed: variant }),
      );
      const d = (seg + 1) * 16;
      const s = pool.next(painted.texture);
      s.anchor.set(painted.anchorX, painted.anchorY);
      s.position.set(shot.sx + Math.cos(shot.angle) * d, shot.sy + Math.sin(shot.angle) * d);
      s.alpha = fade;
    }
  }

  /** Raíces Voraces: tendrones bajo el enemigo atrapado, con savia que sube; el Jardín florece al soltarlo. */
  private drawRootTangle(pool: Pool, shot: Projectile) {
    const blooming = shot.ty === 1;
    const age = blooming ? shot.tx : shot.tx - shot.life;
    const R = Math.max(10, Math.round(shot.radius / 4) * 4);
    const options = {
      radius: R,
      height: R * 1.7,
      grow: Math.min(1, age / 0.25),
      fade: blooming ? 1 : Math.min(1, shot.life / 0.3),
      color: shot.color ?? 0x7bd34a,
      bloom: blooming ? 1 - shot.life / 0.4 : 0,
      seed: Math.floor(shot.x * 3 + shot.y) & 7,
    };
    const half = Math.ceil(R * 3.2) + 20;
    this.drawPixelfx(pool, this.pixelfx.roots, shot.x, shot.y + 6, [half * 2, half * 2, half, half + R], (p) => drawRoots(p, this.clock, options));
    if (!blooming && Math.random() < 0.3) this.spark(shot.x + (Math.random() - 0.5) * R, shot.y, 0, -30, 0.5, 0xc8f06a, { size: 1.1, drag: 2 });
  }

  /** Ojo del Tifón / Huracán: la cúpula de viento alrededor de la bestia. */
  private drawWindEye(pool: Pool, shot: Projectile) {
    const R = Math.max(16, Math.round(shot.radius / 4) * 4);
    const options = {
      radius: R,
      color: shot.color ?? 0xe6f2ff,
      fade: Math.min(1, shot.life * 6 + 0.3),
      closing: Math.max(0, 1 - shot.life / 0.4),
      hurricane: this.weaponIds[shot.weapon] === 'beast_wind_evo',
      seed: 7,
    };
    const half = R + 10;
    this.drawPixelfx(pool, this.pixelfx.typhoon, shot.x, shot.y, [half * 2, half * 2, half, half], (p) => drawEye(p, this.clock, options));
  }

  /** Remolino del Corazón del Tifón. */
  private drawTwisterShot(pool: Pool, shot: Projectile) {
    const options = { height: 30, color: shot.color ?? 0xe6f2ff, fade: Math.min(1, shot.life * 3), seed: 8 };
    this.drawPixelfx(pool, this.pixelfx.twister, shot.x, shot.y + 6, [60, 52, 30, 40], (p) => drawTwister(p, this.clock, options));
  }

  /** Golpe de un dado al caer (pixelfx): onda y un rayo por punto de la cara; cada fotograma se precalcula una vez. */
  private drawDiceHit(pool: Pool, shot: Projectile, color: number, elapsed: number) {
    if (elapsed >= 0.25) return;
    const radius = Math.max(8, Math.round(shot.radius / 2) * 2);
    const half = radius + 10;
    const frame = Math.min(5, Math.floor((elapsed / 0.25) * 6));
    const face = shot.orbitR;
    const painted = this.pixelfx.dice.bake(`die:${radius}:${color}:${face}:${frame}`, half * 2, half * 2, half, half, (p) => drawDiceImpact(p, (frame + 0.5) / 6, { radius, color, face }));
    const hit = pool.next(painted.texture);
    hit.anchor.set(painted.anchorX, painted.anchorY);
    hit.position.set(shot.x, shot.y);
  }

  /** Mecha Detonante: el rastro como una línea de pólvora negra con montoncitos que brillan. */
  private drawPowderLine(pool: Pool, xs: number[], from: number, step: number) {
    let px = NaN;
    let py = NaN;
    for (let i = from; i + 1 < xs.length; i += step) {
      const x = xs[i];
      const y = xs[i + 1];
      if (!Number.isNaN(px)) {
        const dx = x - px;
        const dy = y - py;
        const len = Math.hypot(dx, dy) / 2 + 0.5;
        const rotation = Math.atan2(dy, dx);
        // Brasa tenue bajo la pólvora (se lee como «peligro» desde lejos) y la línea de pólvora encima.
        const ember = pool.next(this.tex('px'));
        ember.position.set(px + dx / 2, py + dy / 2);
        ember.rotation = rotation;
        ember.scale.set(len, 2.6);
        ember.tint = 0xff6a2a;
        ember.alpha = 0.13 + 0.06 * Math.sin(this.clock * 4 + i * 0.5);
        ember.blendMode = 'add';
        const line = pool.next(this.tex('px'));
        line.position.copyFrom(ember.position);
        line.rotation = rotation;
        line.scale.set(len, 1.5);
        line.tint = 0x2a1a10;
        line.alpha = 0.9;
      }
      const pile = pool.next(this.tex('x_grain'));
      pile.position.set(x, y);
      pile.rotation = (i % 7) * 0.4;
      pile.scale.set(1.5);
      if (Math.sin(this.clock * 6 + i) > 0.6) {
        const glint = pool.next(this.tex('px'));
        glint.position.set(x + 1, y - 1);
        glint.tint = 0xffd27a;
        glint.blendMode = 'add';
      }
      px = x;
      py = y;
    }
  }

  /** Chispa del Reguero: llama viva que chisporrotea, suelta humo y se ve desde lejos. */
  private drawFuseSpark(pool: Pool, shot: Projectile) {
    const flicker = 0.85 + Math.random() * 0.3;
    const glow = pool.next(this.tex('disc'));
    glow.position.set(shot.x, shot.y);
    glow.scale.set((11 * flicker) / CIRCLE_RADIUS);
    glow.tint = 0xff7a2a;
    glow.alpha = 0.45;
    glow.blendMode = 'add';
    const flame = pool.next(this.tex('x_flametongue'));
    flame.position.set(shot.x, shot.y - 5);
    flame.scale.set(0.55 * flicker, 0.7 * flicker);
    flame.tint = 0xffb347;
    flame.blendMode = 'add';
    const core = pool.next(this.tex('disc'));
    core.position.set(shot.x, shot.y);
    core.scale.set(2.6 / CIRCLE_RADIUS);
    core.tint = 0xffffff;
    for (let k = 0; k < 2; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = 50 + Math.random() * 50;
      this.spark(shot.x, shot.y, Math.cos(a) * v, Math.sin(a) * v, 0.3 + Math.random() * 0.2, Math.random() < 0.5 ? 0xffe08a : 0xff6a2a, { size: 1, drag: 2, grav: 120, streak: true });
    }
    if (Math.random() < 0.3) this.spark(shot.x, shot.y - 4, (Math.random() - 0.5) * 10, -18, 0.8, 0x5a5048, { size: 3, drag: 1, grav: -6 });
  }

  /** Égida Espejo y prismas del Bastión: arco de cristal de pixelfx alrededor del jugador. */
  private drawCrystal(pool: Pool, shot: Projectile, color: number, arc: number, fade: number, prism: boolean) {
    const R = shot.orbitR;
    const half = Math.ceil(R) + 14;
    const options = { radius: R, angle: shot.angle, arc, color, fade, prism, seed: Math.floor(shot.sx * 10) & 0xff };
    this.drawPixelfx(pool, this.pixelfx.crystal, this.heroAt.x, this.heroAt.y, [half * 2, half * 2, half, half], (p) => drawCrystalArc(p, this.clock, options));
  }

  /** Llamas Rúnicas: llamarada grande en capas (resplandor, lengua roja, cuerpo naranja, núcleo blanco) con brasas. */
  /** Círculo Infernal: cada llama es una llama de pixelfx y, una vez por anillo, se dibuja la corona de fuego que las une. */
  private drawInfernalRing(shot: Projectile, t: number) {
    const key = `${shot.sx},${shot.sy}`;
    if (!this.ringsDrawn.has(key)) {
      this.ringsDrawn.add(key);
      const r = Math.hypot(shot.x - shot.sx, shot.y - shot.sy);
      // La corona se precalcula por radio y fotograma del anillo (son pocos y se repiten en cada tanda).
      const radius = Math.max(16, Math.round(r / 8) * 8);
      const half = radius + 30;
      const frame = Math.min(INFERNAL_FRAMES - 1, Math.floor(clampUnit(t) * INFERNAL_FRAMES));
      const painted = this.pixelfx.flameRing.bake(`${radius}:${frame}`, half * 2, half * 2, half, half, (p) =>
        drawFlameRing(p, (frame + 0.5) / INFERNAL_FRAMES, { radius, thickness: 10, color: 0xff6a2a, seed: 7, time: ((frame + 0.5) / INFERNAL_FRAMES) * 2 }),
      );
      const crown = this.shots.next(painted.texture);
      crown.anchor.set(painted.anchorX, painted.anchorY);
      crown.position.set(shot.sx, shot.sy);
      crown.scale.set(r / radius);
    }
    this.drawBakedFlame(shot, Math.max(20, shot.radius * 3), 0xff4a1a, 1 - t * t);
  }

  /** Llama de pixelfx en bucle: pocos fotogramas precalculados por tamaño y color, reutilizados por todas las llamas. */
  private drawBakedFlame(shot: Projectile, height: number, color: number, alpha: number) {
    const H = Math.max(16, Math.round(height / 4) * 4);
    const frames = 8;
    const frame = Math.floor((this.clock * 11 + shot.sx * 0.37) % frames + frames) % frames;
    const half = Math.ceil(H * 0.55) + 4;
    const painted = this.pixelfx.flame.bake(`${H}:${color}:${frame}`, half * 2, H + 8, half, H + 3, (p) =>
      drawFlame(p, frame / frames, { height: H, color, seed: 1 + (frame & 1) }),
    );
    const sprite = this.shots.next(painted.texture);
    sprite.anchor.set(painted.anchorX, painted.anchorY);
    sprite.position.set(shot.x, shot.y + H * 0.2);
    sprite.alpha = alpha;
  }

  private drawSpellFlame(shot: Projectile) {
    const t = 1 - Math.max(0, shot.life) / shot.total;
    const R = shot.radius * 2.1 * (t > 0.8 ? 1 - (t - 0.8) * 2.5 : 1);
    const fade = 1 - t * t;
    this.drawBakedFlame(shot, R * 1.5, 0xff7a2a, fade);
    if (Math.random() < 0.3 * fade) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4;
      this.spark(shot.x + (Math.random() - 0.5) * R, shot.y - R * 0.5, Math.cos(a) * 30, Math.sin(a) * 40, 0.4 + Math.random() * 0.3, Math.random() < 0.5 ? 0xffb347 : 0xff5a1f, { size: 1 + Math.random(), drag: 2, grav: -40 });
    }
  }

  /** Estallido al morir: sangre y humo en la derrota; luz dorada y blanca al completar el nivel. */
  private burstDeath(w: World) {
    const p = w.player;
    const colors = w.completed ? [0xffffff, 0xf6c945, 0xcfe9ff] : [0xe5484d, 0x9b2335, 0x5a5670];
    for (let i = 0; i < 40 && this.particles.length < this.cap(MAX_PARTICLES); i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 70;
      this.particles.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (w.completed ? 40 : 0),
        life: 0.5 + Math.random() * 0.7,
        color: colors[i % colors.length],
      });
    }
    for (let i = 0; i < 3; i++) this.rings.push({ x: p.x, y: p.y, radius: 14 + i * 14, life: RING_LIFE * (1 + i * 0.6), color: colors[i] });
    this.shake = Math.max(this.shake, w.completed ? 6 : 10);
  }

  /**
   * Aura / Aura Devoradora: halo translúcido y suave (degradado, no pixelado) que respira, con un borde más claro y ondas
   * que salen del centro. La evolución es más intensa, brilla en aditivo y lanza dos ondas desfasadas.
   */
  private drawGarlicAura(x: number, y: number, radius: number, color: number, evolved: boolean) {
    const toScale = 2 / GLOW_SIZE;
    const breath = 1 + Math.sin(this.clock * 3) * 0.025;
    const halo = this.under.next(this.garlicHalo);
    halo.position.set(x, y);
    halo.scale.set(radius * breath * toScale);
    halo.tint = color;
    halo.alpha = evolved ? 0.7 : 0.6;
    if (evolved) {
      const glow = this.under.next(this.garlicHalo);
      glow.position.set(x, y);
      glow.scale.set(radius * breath * toScale);
      glow.tint = color;
      glow.alpha = 0.25;
      glow.blendMode = 'add';
    }
    const waves = evolved ? 2 : 1;
    for (let i = 0; i < waves; i++) {
      const u = (this.clock * 0.7 + i / waves) % 1;
      const ripple = this.under.next(this.garlicRipple);
      ripple.position.set(x, y);
      ripple.scale.set(radius * (0.3 + 0.7 * u) * toScale);
      ripple.tint = color;
      ripple.alpha = Math.sin(Math.PI * u) * (evolved ? 0.45 : 0.3);
      ripple.blendMode = 'add';
    }
  }

  /**
   * Corriente Ascendente / Tornado Celeste: columna de viento de bordes ondulantes que se afina hacia los extremos, con
   * núcleo brillante, rachas entrelazadas y destellos que suben. La hitbox sigue siendo la columna del arma.
   */
  private drawManaColumn(pool: Pool, shot: Projectile) {
    const options = {
      halfWidth: shot.radius * 1.3,
      halfHeight: COLUMN_HALF,
      evolved: shot.sprite !== 'x_mana',
      fade: Math.min(1, shot.life * 4),
      seed: 3,
    };
    const hw = Math.ceil(shot.radius * 3.4) + 8;
    this.drawPixelfx(pool, this.pixelfx.beam, shot.x, shot.y, [hw * 2, COLUMN_HALF * 2 + 4, hw, COLUMN_HALF + 2], (p) => drawManaBeam(p, this.clock, options));
  }

  private drawEffects(dt: number) {
    const fx = this.effects;
    fx.begin();
    this.drawSurges(fx);

    for (const ring of this.rings) {
      ring.life -= dt;
      if (ring.fire) {
        // Las explosiones de fuego son muchas: cada fotograma de cada tamaño se pinta una vez y se reutiliza.
        const radius = Math.max(12, Math.round(ring.radius / 6) * 6);
        const half = Math.ceil(radius * 1.4) + 8;
        const frame = Math.min(FIRE_FRAMES - 1, Math.floor(clampUnit(1 - ring.life / FIRE_LIFE) * FIRE_FRAMES));
        const variant = Math.floor(ring.x * 5 + ring.y * 3) & 1;
        const painted = this.pixelfx.fire.bake(`${radius}:${ring.color}:${variant}:${frame}`, half * 2, half * 2, half, half, (p) =>
          drawFireBurst(p, (frame + 0.5) / FIRE_FRAMES, { radius, color: ring.color, seed: variant * 7 + 3 }),
        );
        const sprite = fx.next(painted.texture);
        sprite.anchor.set(painted.anchorX, painted.anchorY);
        sprite.position.set(ring.x, ring.y);
        continue;
      }
      const t = 1 - ring.life / RING_LIFE;
      const s = fx.next(this.tex('ring'));
      s.position.set(ring.x, ring.y);
      s.scale.set((ring.radius * (0.4 + 0.6 * t)) / CIRCLE_RADIUS);
      s.tint = ring.color;
      s.alpha = 1 - t;
      s.blendMode = 'add';
      const wash = fx.next(this.tex('disc'));
      wash.position.set(ring.x, ring.y);
      wash.scale.set((ring.radius * (0.4 + 0.6 * t)) / CIRCLE_RADIUS);
      wash.tint = ring.color;
      wash.alpha = 0.16 * (1 - t);
      wash.blendMode = 'add';
      const inner = fx.next(this.tex('ring'));
      inner.position.set(ring.x, ring.y);
      inner.scale.set((ring.radius * (0.25 + 0.55 * t)) / CIRCLE_RADIUS);
      inner.tint = 0xffffff;
      inner.alpha = 0.7 * (1 - t) ** 2;
      inner.blendMode = 'add';
    }
    this.rings = this.rings.filter((r) => r.life > 0);

    for (const bolt of this.bolts) {
      bolt.life -= dt;
      // Arco (pixelfx) del primer al último punto; el origen del dibujo es el inicio.
      const pts = bolt.points;
      const dx = pts[pts.length - 2] - pts[0];
      const dy = pts[pts.length - 1] - pts[1];
      const pad = 16;
      const ax = pad + Math.max(0, -dx);
      const ay = pad + Math.max(0, -dy);
      const options = { dx, dy, color: bolt.color, seed: Math.floor(pts[0] * 3 + pts[1]) & 0xffff };
      const u = clampUnit(1 - bolt.life / BOLT_LIFE);
      this.drawPixelfx(fx, this.pixelfx.arc, pts[0], pts[1], [Math.abs(dx) + pad * 2, Math.abs(dy) + pad * 2, ax, ay], (p) => drawArcBolt(p, u, options));
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);

    // Impactos: anticipación, impacto y disipación, con mezcla aditiva.
    for (const hit of this.hits) {
      hit.life -= dt;
      const k = hit.life / HIT_LIFE;
      if (hit.sprite) {
        const frame = Math.min(2, Math.floor((1 - k) * 3));
        const s = fx.next(this.tex(`${hit.sprite}_${frame}`));
        s.position.set(hit.x, hit.y);
        s.blendMode = 'add';
        // Pequeño «pop»: el impacto nace grande y se asienta.
        s.scale.set(1.25 + 0.5 * k * k);
      }
      const flash = fx.next(this.tex('disc'));
      flash.position.set(hit.x, hit.y);
      flash.scale.set((hit.sprite ? 5 + 9 * (1 - k) : 9 + 12 * (1 - k)) / CIRCLE_RADIUS);
      flash.alpha = (hit.sprite ? 0.5 : 0.8) * k;
      flash.blendMode = 'add';
    }
    this.hits = this.hits.filter((h) => h.life > 0);

    for (const part of this.particles) {
      part.life -= dt;
      if (part.drag) {
        const k = Math.exp(-part.drag * dt);
        part.vx *= k;
        part.vy *= k;
      }
      if (part.grav) part.vy += part.grav * dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      const alpha = Math.min(1, part.life * 5);
      if (part.streak) {
        const speed = Math.hypot(part.vx, part.vy);
        const s = fx.next(this.tex('px'));
        s.position.set(part.x, part.y);
        s.rotation = Math.atan2(part.vy, part.vx);
        s.scale.set(Math.max(0.8, speed * 0.025), 0.6);
        s.tint = part.color;
        s.alpha = alpha;
        s.blendMode = 'add';
      } else if (part.size) {
        const s = fx.next(this.tex('disc'));
        s.position.set(part.x, part.y);
        s.scale.set((part.size * Math.min(1, part.life * 3)) / CIRCLE_RADIUS);
        s.tint = part.color;
        s.alpha = alpha;
        s.blendMode = 'add';
      } else {
        const s = fx.next(this.tex('px'));
        s.position.set(part.x, part.y);
        s.tint = part.color;
        s.alpha = alpha;
      }
    }
    for (const s of this.surges) s.life -= dt;
    this.surges = this.surges.filter((s) => s.life > 0);
    this.particles = this.particles.filter((q) => q.life > 0);

    fx.end();

    const labels = this.labels;
    labels.begin();
    for (const n of this.numbers) {
      n.life -= dt;
      n.y -= 22 * dt;
      const text = String(n.value);
      // Las cifras nacen grandes y se asientan («pop»); los críticos y los golpes enormes, más.
      const age = 1 - n.life / NUMBER_LIFE;
      const pop = age < 0.15 ? 1 + (n.big ? 0.8 : 0.35) * (1 - age / 0.15) : 1;
      const size = (n.big ? 1.5 : n.value >= 100 ? 1.2 : 1) * pop;
      // Cifras de 4 px más 1 de separación (los contornos se solapan).
      const startX = n.x - (text.length * 5 * size) / 2 + 2.5 * size;
      for (let i = 0; i < text.length; i++) {
        const s = labels.next(this.tex(`n${text[i]}`));
        s.position.set(startX + i * 5 * size, n.y);
        s.scale.set(size);
        s.tint = n.color;
        s.alpha = Math.min(1, n.life * 4);
      }
    }
    this.numbers = this.numbers.filter((n) => n.life > 0);
    labels.end();
  }

  destroy() {
    this.insetProbe.remove();
    for (const canvas of Object.values(this.pixelfx)) canvas.destroy();
    this.app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
  }
}
