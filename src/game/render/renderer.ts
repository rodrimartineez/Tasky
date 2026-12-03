// La CSP de producción (public/_headers) prohíbe eval; este módulo hace que PixiJS genere sus shaders sin él.
import 'pixi.js/unsafe-eval';
import { Application, Container, Rectangle, Sprite, Texture, TilingSprite, type ApplicationOptions } from 'pixi.js';
import { behaviourOf, hitFxOf, WEAPON_BY_ID } from '../content/weapons';
import { OVER_TIER_COLORS, overLevels, overTier } from '../sim/upgrades';
import { COLUMN_HALF, DICE, MIRROR, WRAITH, emberRadius } from '../sim/weapons';
import { VOLLEY } from '../sim/world';
import { FURY_ACTIVE, modifierOf } from '../sim/core';
import { ECLIPSE, ELITE_TRAITS, METEORS, SHRINES } from '../content/variety';
import type { Fx, Hazard, Projectile, World } from '../sim/types';
import { buildAtlas, buildGroundTile, CIRCLE_RADIUS, WHITE } from '../sprites/atlas';
import { GROUNDS } from '../sprites/grounds';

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
/** Partículas de ambiente en pantalla (estilos en sprites/grounds.ts). */
const AMBIENT_COUNT = 28;
/** Niebla y eclipse (variedad): radio despejado de la textura de penumbra, en px de la textura (lado `SHADE_SIZE`). */
const SHADE_SIZE = 256;
const SHADE_CLEAR = 52;

/** Altura en pantalla de los jefes (de ciclo y del escenario), sea cual sea el tamaño de su sprite. */
const BOSS_HEIGHT = { cycle: 64, stage: 54 };
/** Destello de golpe de los jefes: cada cuánto puede repetirse, cuánto dura, su intensidad y su sacudida (px). */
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

/** Color del brillo de cada familia de armas (ARTE_GUIA.md). */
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
const DIE_COLORS = [0xffffff, 0xffffff, 0x9fe6ff, 0x9fe6ff, 0xd0a8ff, 0xffd75e];

interface Ring {
  x: number;
  y: number;
  radius: number;
  life: number;
  color: number;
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
/** Duración de la animación de resurrección (algo mayor que la pausa de la simulación). */
const REVIVE_ANIM = 1.1;
const BOLT_LIFE = 0.18;
const MAX_NUMBERS = 70;
const MAX_PARTICLES = 360;
/**
 * Calidad automática de los efectos: si el dispositivo se queda por debajo de ~48 fps durante 2 s, los topes de
 * partículas, impactos, cifras y ambiente bajan a la mitad; vuelven al completo tras 8 s por encima de ~57 fps.
 */
const QUALITY = { slowFrame: 1 / 48, fastFrame: 1 / 57, lowAfter: 2, highAfter: 8, low: 0.5 };

/** Azar solo visual (no afecta a la simulación). */
function hash(a: number, b: number) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class Renderer {
  private textures = new Map<string, Texture>();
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
  private pickups: Pool;
  private enemies: Pool;
  private actors: Pool;
  private shots: Pool;
  private effects: Pool;
  /** Ataques enemigos (proyectiles, avisos de jefe, arcos tensos): encima de los efectos del jugador para que se lean. */
  /** Jefes (de escenario y de nivel): encima de armas y efectos para que se vean siempre; sus ataques, aún más arriba. */
  private bosses: Pool;
  private threats: Pool;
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
   * Opacidad de un círculo grande de arma (charcos del Agua Bendita y el Brebaje Santo, vórtices de la Singularidad y el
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
  private weaponIds: string[] = [];
  private tiers: number[] = [];
  private glows: number[] = [];
  private heroAt = { x: 0, y: 0 };
  /** Partículas de ambiente: posición en el mundo, fase del vaivén y color. */
  private motes: { x: number; y: number; phase: number; color: number }[] = [];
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
    const layer = () => new Pool(this.world.addChild(new Container()));
    this.props = layer();
    this.under = layer();
    this.pickups = layer();
    this.enemies = layer();
    this.shots = layer();
    this.effects = layer();
    this.bosses = layer();
    this.threats = layer();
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

  private tex(name: string, white = false): Texture {
    const key = name + (white ? WHITE : '');
    return this.textures.get(key) ?? Texture.WHITE;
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
        this.rings.push({ x: f.x, y: f.y, radius: f.radius, life: RING_LIFE, color: f.color });
        // Explosiones grandes: lluvia de chispas hacia fuera.
        if (f.radius >= 24) {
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
   * Látigo: una cuerda continua de cuero que sale del héroe arqueada por encima, se estira de golpe ondulando y restalla
   * en la punta (estallido y chispas); se afina hacia la punta, al rojo, y deja un halo de brasas. El Látigo de Sangre
   * la tiñe de rojo sangre.
   */
  private drawLash(pool: Pool, shot: Projectile, s: Sprite, t: number, blood: boolean) {
    const [body, hot, tip] = blood ? [0x7a0c20, 0xff2f4a, 0xffc0c8] : [0x6e2c12, 0xff7a24, 0xffe08a];
    s.visible = false;
    const sweep = 1 - (1 - Math.min(1, t * 2.8)) ** 3;
    const fade = Math.min(1, (1 - t) * 2.2) * (shot.radius > 60 ? 0.8 : 1);
    const dir = Math.cos(shot.angle) < 0 ? -1 : 1;
    const x0 = shot.x - (dir * shot.radius) / 2;
    const length = shot.radius * sweep;
    const lift = (1 - sweep) * 12;
    const points = 22;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < points; i++) {
      const u = i / (points - 1);
      xs.push(x0 + dir * u * length);
      ys.push(shot.y - lift * Math.sin(Math.PI * u) + Math.sin(u * Math.PI * 2.5 - t * 18) * 5 * u * (1 - t));
    }
    // Halo de brasas y, encima, la cuerda: gruesa en el mango y fina en la punta.
    for (let i = 1; i < points; i++) {
      const u = i / (points - 1);
      this.segment(pool, xs[i - 1], ys[i - 1], xs[i], ys[i], 6 - 3 * u, hot, fade * 0.2, true);
    }
    for (let i = 1; i < points; i++) {
      const u = i / (points - 1);
      this.segment(pool, xs[i - 1], ys[i - 1], xs[i], ys[i], 2.6 - 1.8 * u, u > 0.75 ? tip : u > 0.3 ? hot : body, fade);
    }
    // Restallido: al estirarse del todo, un fogonazo en cruz y una onda pequeña en la punta.
    const tipX = xs[points - 1];
    const tipY = ys[points - 1];
    const crack = sweep > 0.92 ? Math.max(0, 1 - (t - 0.36) / 0.3) : 0;
    if (crack > 0) {
      const r = 3 + 5 * (1 - crack);
      this.segment(pool, tipX - r, tipY, tipX + r, tipY, 1.2, tip, crack, true);
      this.segment(pool, tipX, tipY - r, tipX, tipY + r, 1.2, tip, crack, true);
      const ring = pool.next(this.tex('ring'));
      ring.position.set(tipX, tipY);
      ring.scale.set((4 + 9 * (1 - crack)) / CIRCLE_RADIUS);
      ring.tint = hot;
      ring.alpha = crack * 0.8;
      ring.blendMode = 'add';
      if (Math.random() < 0.6) {
        const a = (Math.random() - 0.5) * 2.4 + (dir > 0 ? 0 : Math.PI);
        const v = 60 + Math.random() * 100;
        this.spark(tipX, tipY, Math.cos(a) * v, Math.sin(a) * v - 20, 0.25 + Math.random() * 0.2, Math.random() < 0.5 ? tip : hot, { streak: true, drag: 4, grav: 140 });
      }
    }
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
      const passed = (a + Math.PI / 2 + tau * 4) % tau < t * tau;
      const inner = r - (major ? 10 : 6);
      this.segment(pool, x + Math.cos(a) * inner, y + Math.sin(a) * inner, x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1), major ? 1.8 : 1.1, major || passed ? accent : color, (passed ? 0.95 : 0.45) * fade, true);
    }
    const hand = (angle: number, length: number, width: number, tint: number, dir: number) => {
      const tx = x + Math.cos(angle) * length;
      const ty = y + Math.sin(angle) * length;
      for (let i = 6; i >= 1; i--) {
        const a = angle - dir * i * 0.09;
        this.segment(pool, x, y, x + Math.cos(a) * length, y + Math.sin(a) * length, width * 1.6, tint, 0.22 * (1 - i / 7) * fade, true);
      }
      this.segment(pool, x, y, tx, ty, width * 2.4, tint, 0.3 * fade, true);
      this.segment(pool, x, y, tx, ty, width, 0xffffff, fade, true);
      const dot = pool.next(this.tex('disc'));
      dot.position.set(tx, ty);
      dot.scale.set(3 / CIRCLE_RADIUS);
      dot.tint = tint;
      dot.alpha = fade;
      dot.blendMode = 'add';
    };
    hand(-Math.PI / 2 + t * tau * (eternal ? 2 : 1), r * 0.92, 1.4, accent, 1);
    if (eternal) {
      hand(-Math.PI / 2 - t * tau, r * 0.62, 1.8, color, -1);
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
   * Libro de Ritos Impíos: resplandor violeta y estela de copias que se alarga en el rito (`shot.tx` = 0–1), con un aro en el
   * suelo por el que se lanzan y chispas sagradas.
   */
  private drawRiteBook(pool: Pool, shot: Projectile) {
    const k = shot.tx;
    const { x: hx, y: hy } = this.heroAt;
    const r = Math.hypot(shot.x - hx, shot.y - hy);
    const a = Math.atan2(shot.y - hy, shot.x - hx);
    const glow = pool.next(this.tex('disc'));
    glow.position.set(shot.x, shot.y);
    glow.scale.set((9 + 14 * k) / CIRCLE_RADIUS);
    glow.tint = 0xb58cff;
    glow.alpha = 0.25 + 0.4 * k;
    glow.blendMode = 'add';
    for (let j = 1; j <= 6; j++) {
      const ghost = pool.next(this.tex(shot.sprite));
      const back = a - j * 0.13 * (0.7 + k);
      ghost.position.set(hx + Math.cos(back) * r, hy + Math.sin(back) * r);
      ghost.scale.set(1 - j * 0.08);
      ghost.tint = 0xb58cff;
      ghost.alpha = (0.4 - j * 0.055) * (0.5 + k);
      ghost.blendMode = 'add';
    }
    if (k > 0.02) {
      const ring = pool.next(this.tex('ring'));
      ring.position.set(hx, hy);
      ring.scale.set(r / CIRCLE_RADIUS);
      ring.tint = 0xb58cff;
      ring.alpha = 0.3 * k;
      ring.blendMode = 'add';
    }
    if (Math.random() < 0.25 + 0.5 * k) this.spark(shot.x, shot.y, (Math.random() - 0.5) * 30, -10 - Math.random() * 20, 0.4, Math.random() < 0.5 ? 0xb58cff : 0xffe9a8, { size: 1.2, drag: 3 });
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
    const eyes = (x: number, y: number, gap: number, tint: number, add = false) => {
      for (const side of [-1, 1]) {
        const eye = pool.next(this.tex('px'));
        eye.position.set(x + side * gap, y);
        eye.scale.set(0.9, 1.3);
        eye.tint = tint;
        if (add) eye.blendMode = 'add';
      }
    };
    const t = this.clock;
    if (shot.total === 2) {
      // Espectro aliado: aparece y se desvanece parpadeando al final.
      const fade = Math.min(1, shot.life * 1.5, 0.3 + (WRAITH.phantomLife - shot.life) * 4) * (shot.life < 0.8 && Math.sin(t * 30) > 0 ? 0.5 : 1);
      const bob = Math.sin(t * 5 + shot.x) * 1.5;
      const x = shot.x;
      const y = shot.y + bob - 4;
      disc(shot.x, shot.y, shot.radius * 1.5, color, 0.12 * fade, true);
      disc(x, y, 11, color, 0.3 * fade, true);
      disc(x, y - 3, 5.5, 0xf3ecff, 0.85 * fade);
      for (const [dx, dy, size] of [[-3.5, 2, 4.5], [3.5, 2, 4.5], [0, 3, 6]]) disc(x + dx, y + dy, size, 0xf3ecff, 0.8 * fade);
      for (let k = -2; k <= 2; k++) disc(x + k * 2.6, y + 7 + Math.sin(t * 9 + k * 1.7) * 1.4, 2.4 - Math.abs(k) * 0.3, color, 0.75 * fade);
      eyes(x, y - 3, 2.1, 0x7ff6ff, true);
      if (Math.random() < 0.15) this.spark(x, y + 6, (Math.random() - 0.5) * 12, 14, 0.5, color, { size: 1.2, drag: 2 });
      return;
    }
    const haunting = shot.total === 1;
    const x = shot.x;
    const y = shot.y + Math.sin(t * 7 + shot.angle) * 1.2;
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
    // Cola: cuatro bolas que se afinan; al volar va tras el ánima y al poseer sube retorciéndose.
    const away = haunting ? -Math.PI / 2 : Math.atan2(shot.ty - shot.y, shot.tx - shot.x) + Math.PI;
    for (let k = 4; k >= 1; k--) {
      const wob = Math.sin(t * 12 - k * 1.3) * 2.2;
      const dist = k * 3.4;
      disc(x + Math.cos(away) * dist - Math.sin(away) * wob, y + Math.sin(away) * dist + Math.cos(away) * wob, 4.6 - k * 0.85, color, (0.65 - k * 0.1) * (haunting ? 1 : 0.9), true);
    }
    disc(x, y, 10, color, 0.32, true);
    disc(x, y, 5, 0xf3f8ff, 1);
    eyes(x, y - 0.5, 1.7, 0x1b1d3c);
  }

  /**
   * Espada de la Victoria. Tres lecturas distintas: el tajo de combo (media luna que barre en dos filos, de acero blanco
   * a oro según avanza el combo, con estrella de impacto y chispas), el contraataque (seis cuchillas radiales azul hielo
   * con onda expansiva, `orbitR` < 0) y el remate (una columna de luz dorada que cae del cielo, `x_finisher`).
   */
  private drawVictorySlash(pool: Pool, shot: Projectile, t: number) {
    const fade = (1 - t) ** 0.8;
    const { x, y } = shot;
    if (shot.sprite === 'x_finisher') {
      // Remate: columna de luz que cae y se ensancha al impactar, con ondas en el suelo.
      const drop = Math.min(1, t * 5);
      const h = shot.radius * 1.15;
      const w = shot.radius * 0.2 * (1 + t * 0.6);
      for (const [width, color, alpha] of [
        [w * 2.2, 0xffb02e, 0.22],
        [w * 1.2, 0xffe08a, 0.5],
        [w * 0.45, 0xffffff, 0.95],
      ] as const) this.segment(pool, x, y + h - h * 2 * drop, x, y + h, width, color, alpha * fade, true);
      const blade = pool.next(this.tex('px'));
      blade.position.set(x, y + h - h * 2 * drop);
      blade.rotation = Math.PI / 4;
      blade.scale.set(5, 5);
      blade.tint = 0xffffff;
      blade.alpha = fade;
      blade.blendMode = 'add';
      const ring = pool.next(this.tex('ring'));
      ring.position.set(x, y + 4);
      ring.scale.set((shot.radius * 0.55 * (0.4 + t * 1.4)) / CIRCLE_RADIUS, (shot.radius * 0.2 * (0.4 + t * 1.4)) / CIRCLE_RADIUS);
      ring.tint = 0xffd86a;
      ring.alpha = 0.9 * fade;
      ring.blendMode = 'add';
      if (t < 0.5 && Math.random() < 0.8) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        this.spark(x, y, Math.cos(a) * 110, Math.sin(a) * 110, 0.4, Math.random() < 0.5 ? 0xffe08a : 0xffffff, { streak: true, drag: 3, grav: 200 });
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
    const edge = heat > 0.5 ? 0xffd86a : 0xdff4ff;
    const body = heat > 0.5 ? 0xff9f1a : 0x4ab4ff;
    const R = shot.radius * (1 + heat * 0.25);
    const sweep = 1 - (1 - Math.min(1, t * 3)) ** 3;
    const half = 1.15;
    const steps = 14;
    const cx = x - Math.cos(shot.angle) * R * 0.35;
    const cy = y - Math.sin(shot.angle) * R * 0.35;
    let px = 0;
    let py = 0;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      if (u > sweep) break;
      const a = shot.angle - half + 2 * half * u;
      const nx = cx + Math.cos(a) * R;
      const ny = cy + Math.sin(a) * R;
      if (i > 0) {
        const thick = (3 + 5 * Math.sin(Math.PI * u)) * (1 + heat * 0.4);
        const tail = Math.max(0, 1 - (sweep - u) * 1.6) * fade;
        this.segment(pool, px, py, nx, ny, thick * 2.2, body, 0.28 * tail, true);
        this.segment(pool, px, py, nx, ny, thick, edge, 0.95 * tail);
        this.segment(pool, px, py, nx, ny, thick * 0.35, 0xffffff, tail, true);
      }
      px = nx;
      py = ny;
    }
    // Estrella de impacto en el centro del tajo, en los primeros instantes.
    if (t < 0.35) {
      const k = 1 - t / 0.35;
      for (const rot of [0.3, 0.3 + Math.PI / 2]) {
        const star = pool.next(this.tex('px'));
        star.position.set(x, y);
        star.rotation = rot;
        star.scale.set(R * 0.35 * k + 2, 0.7);
        star.tint = 0xffffff;
        star.alpha = k;
        star.blendMode = 'add';
      }
      if (Math.random() < 0.5) {
        const a = shot.angle + (Math.random() - 0.5) * 2;
        this.spark(x, y, Math.cos(a) * 90, Math.sin(a) * 90, 0.3, edge, { streak: true, drag: 4 });
      }
    }
  }

  /**
   * Viento Sacro: media luna turquesa que barre rápida, con rachas de viento que salen disparadas por delante y un
   * filo cian; el Vendaval la vuelve carmesí y rosa.
   */
  private drawGust(pool: Pool, shot: Projectile, s: Sprite, t: number, crimson: boolean) {
    const [body, edgeTint, streakTint] = crimson ? [0xff2d6e, 0xff8cc0, 0xffd0e4] : [0x1fb8b0, 0x6ff6ff, 0xc8fff6];
    const sweep = 1 - (1 - Math.min(1, t * 2.5)) ** 2;
    const fade = (1 - t) ** 0.7 * (shot.radius > 60 ? 0.55 : 1);
    const sx = (shot.radius * 1.2) / 20;
    s.scale.set(sx * (0.5 + 0.5 * sweep), sx * (1.1 - 0.4 * t));
    s.tint = body;
    s.alpha = fade * 0.8;
    s.blendMode = 'add';
    const edge = pool.next(this.tex(shot.sprite));
    edge.position.set(shot.x, shot.y);
    edge.rotation = shot.angle;
    edge.scale.set(s.scale.x * 1.15, s.scale.y * 0.7);
    edge.tint = edgeTint;
    edge.alpha = fade * 0.5;
    edge.blendMode = 'add';
    // Rachas: líneas finas que se adelantan al tajo y se estiran al irse.
    const cos = Math.cos(shot.angle);
    const sin = Math.sin(shot.angle);
    const r = shot.radius * 0.5;
    for (let i = 0; i < 4; i++) {
      const lane = (i - 1.5) * r * 0.32;
      const push = r * (0.1 + 0.9 * sweep) - Math.abs(lane) * 0.4 + (i % 2) * 6;
      const len = r * (0.35 + 0.4 * t) * (i % 2 ? 0.7 : 1);
      const line = pool.next(this.tex('px'));
      line.position.set(shot.x + cos * push - sin * lane, shot.y + sin * push + cos * lane);
      line.rotation = shot.angle;
      line.scale.set(len / 2, 0.5);
      line.tint = streakTint;
      line.alpha = fade * 0.7;
      line.blendMode = 'add';
    }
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
    if (this.motes.length > this.cap(AMBIENT_COUNT)) this.motes.length = this.cap(AMBIENT_COUNT);
    while (this.motes.length < this.cap(AMBIENT_COUNT)) {
      this.motes.push({
        x: p.x + (Math.random() * 2 - 1) * halfW,
        y: p.y + (Math.random() * 2 - 1) * halfH,
        phase: Math.random() * Math.PI * 2,
        color: amb.colors[this.motes.length % amb.colors.length],
      });
    }
    for (const m of this.motes) {
      m.phase += dt;
      m.x += (amb.vx + Math.cos(m.phase * 1.3) * amb.sway) * dt;
      m.y += amb.vy * dt;
      if (m.x < p.x - halfW) m.x += halfW * 2;
      else if (m.x > p.x + halfW) m.x -= halfW * 2;
      if (m.y < p.y - halfH) m.y += halfH * 2;
      else if (m.y > p.y + halfH) m.y -= halfH * 2;
      const s = this.props.next(this.tex('px'));
      s.position.set(m.x, m.y);
      s.scale.set(0.5);
      s.tint = m.color;
      s.alpha = amb.twinkle ? amb.alpha * (0.35 + 0.65 * Math.abs(Math.sin(m.phase * 2))) : amb.alpha;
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
    this.zones = (w.hazards ?? []).filter((h) => (h.kind ?? 'blast') !== 'beam').map((h) => ({ x: h.x, y: h.y, r: h.radius }));
    for (const h of w.hazards ?? []) {
      const kind = h.kind ?? 'blast';
      if (kind !== 'beam' && !visible(h.x, h.y)) continue;
      const left = Math.max(0, Math.min(1, h.at - w.time));
      const armed = w.time >= h.at;
      if (kind === 'beam') {
        // Rayo: línea fina de aviso y, al dispararse, ancho y brillante.
        const dx = (h.x2 ?? h.x) - h.x;
        const dy = (h.y2 ?? h.y) - h.y;
        // Contorno oscuro bajo el rayo: se distingue aunque pase por encima de efectos claros.
        const shade = this.threats.next(this.tex('px'));
        shade.position.set(h.x + dx / 2, h.y + dy / 2);
        shade.rotation = Math.atan2(dy, dx);
        shade.scale.set(Math.hypot(dx, dy) / 2, armed ? h.radius * 1.4 + 1.5 : 2.6);
        shade.tint = 0x000000;
        shade.alpha = armed ? 0.5 : 0.45;
        const line = this.threats.next(this.tex('px'));
        line.position.set(h.x + dx / 2, h.y + dy / 2);
        line.rotation = Math.atan2(dy, dx);
        line.scale.set(Math.hypot(dx, dy) / 2, armed ? h.radius : 1.2);
        line.tint = armed ? 0xffffff : (h.color ?? 0xff3c2e);
        line.alpha = armed ? 0.95 : 0.6 + (1 - left) * 0.4;
        if (armed) {
          const glow = this.threats.next(this.tex('px'));
          glow.position.copyFrom(line.position);
          glow.rotation = line.rotation;
          glow.scale.set(line.scale.x, h.radius * 1.8);
          glow.tint = h.color ?? 0xff3c2e;
          glow.alpha = 0.45;
        }
        continue;
      }
      if (kind === 'ring') {
        // Onda sísmica: la corona que va a golpear.
        for (const r of [h.inner ?? 0, h.radius]) {
          this.threatRing(h.x, h.y, r, 0xffb45a, 0.7 + (1 - left) * 0.3);
        }
        continue;
      }
      const lasting = kind === 'zone' || kind === 'slow';
      if (h.enemyDamage) {
        if (!armed) this.drawMeteor(h, w.time);
        continue;
      }
      if (!lasting && !armed) {
        // Aviso de estallido: relleno rojo bien visible sobre enemigos y efectos y, dentro, un disco que crece hasta el
        // borde justo cuando estalla.
        const base = this.threats.next(this.tex('disc'));
        base.position.set(h.x, h.y);
        base.scale.set(h.radius / CIRCLE_RADIUS);
        base.tint = h.color ?? 0xff3c2e;
        base.alpha = 0.2 + (1 - left) * 0.12;
        const fill = this.threats.next(this.tex('disc'));
        fill.position.set(h.x, h.y);
        fill.scale.set((h.radius * (1 - left)) / CIRCLE_RADIUS);
        fill.tint = h.color ?? 0xff3c2e;
        fill.alpha = 0.3 + (1 - left) * 0.2;
      } else {
        const zone = this.under.next(this.tex('disc'));
        zone.position.set(h.x, h.y);
        zone.scale.set(h.radius / CIRCLE_RADIUS);
        zone.tint = kind === 'zone' ? (h.color ?? 0x7fd94a) : kind === 'slow' ? (h.color ?? 0x6bf2e0) : 0xff3c2e;
        zone.alpha = lasting ? (armed ? 0.34 : 0.14) : 0.4;
      }
      const rimTint = kind === 'zone' ? (h.color ?? 0x9fd94a) : kind === 'slow' ? 0xd8fffb : 0xff8a6a;
      this.threatRing(h.x, h.y, h.radius, rimTint, lasting ? 0.8 : 0.85 + Math.sin(this.clock * 20) * 0.15);
    }
    this.under.end();
    // Arqueros tensando: el abanico de sus tres flechas, cada vez más marcado (sim/world.ts, VOLLEY).
    for (const e of w.enemies) {
      if (e.def.ai !== 'volley' || e.state !== 1 || e.aim === undefined || !visible(e.x, e.y)) continue;
      const k = 1 - Math.max(0, e.t2) / VOLLEY.draw;
      for (let i = -1; i <= 1; i++) {
        const a = e.aim + i * 0.22;
        const len = 26 + k * 34;
        const line = this.threats.next(this.tex('px'));
        line.position.set(e.x + Math.cos(a) * (len / 2 + 6), e.y + Math.sin(a) * (len / 2 + 6));
        line.rotation = a;
        line.scale.set(len / 2, 0.6);
        line.tint = 0xff6b4a;
        line.alpha = 0.15 + k * 0.4;
      }
    }

    this.pickups.begin();
    this.drawShrine(w, dt);
    for (const item of w.pickups) {
      if (!visible(item.x, item.y)) continue;
      const name =
        item.kind === 'xp'
          ? item.value >= 10
            ? 'i_xp3'
            : item.value >= 3
              ? 'i_xp2'
              : 'i_xp1'
          : item.kind === 'coin'
            ? 'i_coin'
            : `i_${item.kind}`;
      // Gemas y cofres brillan (las atraídas dejan estela); el resto, tal cual.
      if (item.kind === 'xp' || item.kind === 'chest') {
        const glow = this.pickups.next(this.tex('disc'));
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
          const tail = this.pickups.next(this.tex('px'));
          tail.position.set(item.x - (dx / d) * 4, item.y - (dy / d) * 4);
          tail.rotation = Math.atan2(dy, dx);
          tail.scale.set(4, 0.7);
          tail.tint = glow.tint;
          tail.alpha = 0.5;
          tail.blendMode = 'add';
        }
      }
      const s = this.pickups.next(this.tex(name));
      s.position.set(item.x, item.y + (item.kind === 'chest' ? Math.sin(this.clock * 4) * 1.5 : item.kind === 'xp' ? Math.sin(this.clock * 4 + item.x) * 0.8 : 0));
    }
    this.pickups.end();

    this.enemies.begin();
    for (const e of w.enemies) {
      if (!visible(e.x, e.y) || e.def.ai === 'boss') continue;
      const s = this.enemies.next(this.tex(e.def.sprite, e.flash > 0));
      // Sombras y cabezas son copias pequeñas y oscuras de su jefe.
      const copy = e.def.id === 'clone' || e.def.id === 'head';
      // La Muerte se dibuja a ~48 px de alto, sea cual sea su sprite.
      const giant = e.def.ai === 'reaper' ? 1 : (modifierOf(w)?.enemySize ?? 1);
      const size = e.def.ai === 'reaper' ? 48 / s.texture.height : (e.elite ? 1.5 : e.champion ? 1.2 : copy ? 0.6 : 1) * giant;
      // Rebote al andar (aplastar y estirar) y orientación hacia el jugador.
      const bounce = 1 + Math.sin(this.clock * 9 + e.uid) * 0.07;
      s.scale.set((p.x < e.x ? -size : size) * (2 - bounce), size * bounce);
      s.position.set(e.x, e.y);
      if (e.elite && e.flash <= 0) s.tint = 0xffe08a;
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
      if (!visible(e.x, e.y) || e.def.ai !== 'boss') continue;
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
      for (let k = 0; k < 2; k++) {
        const flame = this.actors.next(this.tex('disc'));
        flame.position.set(p.x, p.y - 2);
        flame.scale.set((14 + k * 6 + Math.sin(this.clock * 14 + k) * 2) / CIRCLE_RADIUS);
        flame.tint = k ? 0xff7a2e : 0xffd25a;
        flame.alpha = k ? 0.3 : 0.4;
        flame.blendMode = 'add';
      }
    }
    // Las partidas guardadas antes de existir los demás personajes no traen sprite: usan el del héroe base.
    const sprite = w.config.sprite ?? 'hero';
    const hero = this.actors.next(this.tex(`${sprite}_${p.moving && Math.floor(this.clock * 8) % 2 === 1 ? 1 : 0}`));
    hero.position.set(p.x, p.y - 2);
    hero.scale.x = p.dirX < 0 ? -1 : 1;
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
    // mientras quede alguna; con el Sudario Carmesí, espinas rojas.
    const shield = p.shield ?? 0;
    const shieldWeapon = p.weapons.find((x) => x.id === 'thornmail' || x.id === 'laurel');
    if (shieldWeapon && dying === null) {
      const shroud = shieldWeapon.id === 'thornmail';
      const tint = shroud ? 0xff5a6a : 0x9fe8a0;
      const slots = Math.max(shield, shieldWeapon.stats.amount);
      const next = Math.min(1, (shieldWeapon.step ?? 0) / Math.max(1, shieldWeapon.stats.speed));
      for (let i = 0; i < slots; i++) {
        const a = this.clock * 1.8 + (i / slots) * Math.PI * 2;
        const alpha = i < shield ? 1 : i === Math.floor(shield) ? 0.15 + 0.5 * next : 0.12;
        const leaf = this.actors.next(this.tex(shroud ? 'px' : 'disc'));
        leaf.position.set(p.x + Math.cos(a) * 14, p.y - 2 + Math.sin(a) * 11);
        leaf.rotation = shroud ? a : a + Math.PI / 2;
        if (shroud) leaf.scale.set(4, 1.2);
        else leaf.scale.set(4.2 / CIRCLE_RADIUS, 1.8 / CIRCLE_RADIUS);
        leaf.tint = tint;
        leaf.alpha = alpha;
        const glow = this.actors.next(this.tex('disc'));
        glow.position.copyFrom(leaf.position);
        glow.scale.set(5 / CIRCLE_RADIUS);
        glow.tint = tint;
        glow.alpha = 0.3 * alpha;
        glow.blendMode = 'add';
      }
      if (shield >= 1) {
        const bubble = this.actors.next(this.tex('ring'));
        bubble.position.set(p.x, p.y - 2);
        bubble.scale.set((18 + Math.sin(this.clock * 6)) / CIRCLE_RADIUS);
        bubble.tint = tint;
        bubble.alpha = 0.3 + 0.1 * Math.min(3, shield);
      }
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
    for (const shot of w.projectiles) {
      // Los haces y la galaxia empiezan fuera de la pantalla o la cubren entera.
      if (shot.kind !== 'ray' && shot.kind !== 'galaxy' && !visible(shot.x, shot.y)) continue;
      if (shot.kind === 'enemyShot') this.drawEnemyShot(shot);
      else this.drawShot(shot);
    }
    // Aguijones de Ámbar clavados: uno por aguijón, encima del enemigo.
    for (const e of w.enemies) {
      if (!e.stings || (e.stingT ?? 0) < w.time || !visible(e.x, e.y)) continue;
      for (let k = 0; k < e.stings; k++) {
        const pin = this.shots.next(this.tex('px'));
        pin.position.set(e.x + (k - (e.stings - 1) / 2) * 3, e.y - e.radius - 3);
        pin.scale.set(1, 2.5);
        pin.tint = 0xffb02e;
      }
    }
    this.shots.end();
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
    const glow = layer.next(this.tex('disc'));
    glow.position.set(x, y);
    glow.scale.set((R * 1.35) / CIRCLE_RADIUS);
    glow.tint = 0x6a44c9;
    glow.alpha = (0.18 + pulse * 0.1) * fade;
    glow.blendMode = 'add';
    for (const [r, tint, alpha] of [
      [R, 0xe0ccff, 0.85],
      [R * 0.74, violet, 0.55],
    ] as const) {
      const ring = layer.next(this.tex('ring'));
      ring.position.set(x, y);
      ring.scale.set(r / CIRCLE_RADIUS);
      ring.tint = tint;
      ring.alpha = alpha * fade;
      ring.blendMode = 'add';
    }
    // Runas que giran entre los dos anillos.
    for (let k = 0; k < 12; k++) {
      const a = this.clock * 0.7 + (k / 12) * Math.PI * 2;
      const rune = layer.next(this.tex('px'));
      rune.position.set(x + Math.cos(a) * R * 0.87, y + Math.sin(a) * R * 0.87);
      rune.rotation = a + (k % 2 ? Math.PI / 2 : Math.PI / 4);
      rune.scale.set(k % 3 === 0 ? 1.8 : 1.2, 0.5);
      rune.tint = k % 3 === 0 ? 0xffffff : 0xd8c2ff;
      rune.alpha = (0.6 + 0.4 * Math.sin(this.clock * 4 + k)) * fade;
      rune.blendMode = 'add';
    }
    // Haz de luz que sube desde el cristal.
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
    const R = h.radius;
    const scorch = this.under.next(this.tex('disc'));
    scorch.position.set(h.x, h.y);
    scorch.scale.set(R / CIRCLE_RADIUS);
    scorch.tint = 0x5a0a0a;
    scorch.alpha = 0.25 + t * 0.3;
    const heat = this.under.next(this.tex('disc'));
    heat.position.set(h.x, h.y);
    heat.scale.set((R * t) / CIRCLE_RADIUS);
    heat.tint = t > 0.8 ? 0xffd25a : 0xff6a2a;
    heat.alpha = 0.25 + t * 0.35;
    heat.blendMode = 'add';
    const shadow = this.under.next(this.tex('disc'));
    shadow.position.set(h.x, h.y);
    shadow.scale.set((R * (0.2 + 0.5 * t)) / CIRCLE_RADIUS, (R * (0.12 + 0.3 * t)) / CIRCLE_RADIUS);
    shadow.tint = 0x000000;
    shadow.alpha = 0.25 + 0.35 * t;
    // Borde que late cada vez más deprisa y anillo exterior que se cierra hasta el borde justo al caer.
    const rim = this.threats.next(this.tex('ring'));
    rim.position.set(h.x, h.y);
    rim.scale.set(R / CIRCLE_RADIUS);
    rim.tint = 0xff3c2e;
    rim.alpha = 0.6 + 0.4 * Math.sin(this.clock * (10 + t * 30));
    const closing = this.threats.next(this.tex('ring'));
    closing.position.set(h.x, h.y);
    closing.scale.set((R * (1 + (1 - t) * 1.4)) / CIRCLE_RADIUS);
    closing.tint = 0xffb05a;
    closing.alpha = 0.3 + t * 0.6;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      const tick = this.threats.next(this.tex('px'));
      tick.position.set(h.x + Math.cos(a) * R * 0.75, h.y + Math.sin(a) * R * 0.75);
      tick.rotation = a;
      tick.scale.set(2.5, 0.6);
      tick.tint = 0xffffff;
      tick.alpha = 0.5 + t * 0.5;
    }
    // La roca: baja en picado desde arriba a la derecha.
    const fall = (1 - t) * (1 - t);
    const dx = 0.4;
    const dy = -1;
    const height = 190;
    const rx = h.x + dx * height * fall;
    const ry = h.y + dy * height * fall;
    for (let k = 9; k >= 1; k--) {
      const d = k * (5 + t * 3);
      const smoke = k > 6;
      const puff = this.threats.next(this.tex('disc'));
      puff.position.set(rx + dx * d + Math.sin(this.clock * 20 + k) * 1.2, ry + dy * d);
      puff.scale.set((smoke ? 5 + k * 0.4 : 7 - k * 0.6 + t * 2) / CIRCLE_RADIUS);
      puff.tint = smoke ? 0x2a1a1a : k < 3 ? 0xffe08a : k < 5 ? 0xff9f3a : 0xff4a1a;
      puff.alpha = smoke ? 0.3 : 0.75 - k * 0.07;
      if (!smoke) puff.blendMode = 'add';
    }
    const halo = this.threats.next(this.tex('disc'));
    halo.position.set(rx, ry);
    halo.scale.set((10 + t * 8) / CIRCLE_RADIUS);
    halo.tint = 0xff7a2e;
    halo.alpha = 0.55;
    halo.blendMode = 'add';
    const rock = this.threats.next(this.tex(`x_meteor_${Math.floor(this.clock * 10) % 2}`));
    rock.position.set(rx, ry);
    rock.rotation = this.clock * 7;
    rock.scale.set(1.1 + t * 0.9);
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
    const a = Math.atan2(py - e.y, px - e.x);
    const shield = this.enemies.next(this.tex('px'));
    shield.position.set(e.x + Math.cos(a) * (e.radius + 3), e.y + Math.sin(a) * (e.radius + 3));
    shield.rotation = a + Math.PI / 2;
    shield.scale.set(e.radius * 0.9, 1.6);
    shield.tint = color;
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
   * Flechas en el borde de la pantalla hacia los cofres que quedan fuera de ella (como en Vampire Survivors). Se
   * quedan dentro de los márgenes seguros y, arriba, a la altura del tiempo de partida (el desenfoque del sistema
   * en el iPhone taparía el borde).
   */
  private drawChestArrows(w: World, width: number, height: number, zoom: number) {
    const p = w.player;
    const inset = this.safeInsets(width, height);
    const margin = 16;
    // Distancia en unidades del mundo desde el jugador (centro de la pantalla) hasta cada borde útil.
    const left = (width / 2 - inset.left) / zoom - margin;
    const right = (width / 2 - inset.right) / zoom - margin;
    const top = (height / 2 - inset.top - ARROW_TOP) / zoom;
    const bottom = (height / 2 - inset.bottom) / zoom - margin;
    // Cofres y, con variedad, el santuario (violeta).
    const targets = w.pickups.filter((item) => item.kind === 'chest' && !item.dead).map((item) => ({ x: item.x, y: item.y, gold: item.value > 1 ? 0xffd25a : 0xf2a63c, icon: true }));
    if (w.shrine) targets.push({ x: w.shrine.x, y: w.shrine.y, gold: 0xb58cff, icon: false });
    for (const item of targets) {
      const dx = item.x - p.x;
      const dy = item.y - p.y;
      // Punto del borde útil en la dirección del cofre; si el cofre está dentro, se ve y no lleva flecha.
      const k = Math.min(dx > 0 ? right / dx : dx < 0 ? left / -dx : Infinity, dy > 0 ? bottom / dy : dy < 0 ? top / -dy : Infinity);
      if (k >= 1) continue;
      const angle = Math.atan2(dy, dx);
      const pulse = 1 + Math.sin(this.clock * 6) * 0.12;
      const x = p.x + dx * k;
      const y = p.y + dy * k;
      const gold = item.gold;
      // Punta de flecha: dos barras en «>» apuntando al cofre, con el icono del cofre detrás.
      const icon = this.actors.next(this.tex(item.icon ? 'i_chest' : 'disc'));
      icon.position.set(x - Math.cos(angle) * 11, y - Math.sin(angle) * 11);
      icon.scale.set(item.icon ? pulse : (5 * pulse) / CIRCLE_RADIUS);
      if (!item.icon) icon.tint = gold;
      for (const side of [-1, 1]) {
        const bar = this.actors.next(this.tex('px'));
        bar.position.set(x + Math.cos(angle + side * 2.4) * 4, y + Math.sin(angle + side * 2.4) * 4);
        bar.rotation = angle - side * 0.75;
        bar.scale.set(4.5 * pulse, 1.4);
        bar.tint = gold;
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
      const t = 1 - s.life / SURGE_LIFE;
      const fade = (1 - t) ** 1.5;
      const width = (3 + s.power * 3) * (1 - t * 0.5);
      for (const [w, tint, alpha] of [
        [width * 2.4, s.color, 0.3],
        [width, s.color, 0.6],
        [width * 0.35, 0xffffff, 0.9],
      ] as const) {
        const beam = pool.next(this.tex('px'));
        beam.position.set(px, py - 60);
        beam.scale.set(w, 64 + s.power * 10);
        beam.tint = tint;
        beam.alpha = alpha * fade;
        beam.blendMode = 'add';
      }
      const base = pool.next(this.tex('disc'));
      base.position.set(px, py + 4);
      base.scale.set(((14 + s.power * 8) * (0.6 + t)) / CIRCLE_RADIUS, ((5 + s.power * 3) * (0.6 + t)) / CIRCLE_RADIUS);
      base.tint = s.color;
      base.alpha = 0.6 * fade;
      base.blendMode = 'add';
    }
  }

  private drawShot(shot: Projectile) {
    const pool = this.shots;
    if (shot.weapon >= 0 && GLOWING.has(shot.kind)) this.glowUnder(shot);
    switch (shot.kind) {
      case 'wave': {
        // Onda expansiva: frente brillante con polvo y rocas que saltan, y grietas en el suelo.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        const color = shot.color ?? 0xffc65a;
        const fade = 1 - t * t;
        const r = shot.radius;
        const wash = pool.next(this.tex('disc'));
        wash.position.set(shot.sx, shot.sy);
        wash.scale.set(r / CIRCLE_RADIUS);
        wash.tint = color;
        wash.alpha = 0.1 * fade;
        wash.blendMode = 'add';
        for (let k = 0; k < 3; k++) {
          const ring = pool.next(this.tex('ring'));
          ring.position.set(shot.sx, shot.sy);
          ring.scale.set((r * (1 - k * 0.07)) / CIRCLE_RADIUS);
          ring.tint = k === 0 ? 0xffffff : color;
          ring.alpha = fade * (0.95 - k * 0.28);
          ring.blendMode = 'add';
        }
        const rocks = 12;
        for (let i = 0; i < rocks; i++) {
          const a = (i / rocks) * Math.PI * 2 + shot.tx * 0.37;
          const lift = Math.sin(Math.min(1, t * 1.4) * Math.PI) * (4 + (i % 3) * 2);
          const rock = pool.next(this.tex('px'));
          rock.position.set(shot.sx + Math.cos(a) * r, shot.sy + Math.sin(a) * r - lift);
          rock.scale.set(1.2 + (i % 2));
          rock.tint = i % 3 ? 0xd8c8a8 : color;
          rock.alpha = fade;
        }
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + shot.tx * 0.11;
          const crack = pool.next(this.tex('px'));
          const len = Math.min(r, shot.orbitR * 0.6);
          crack.position.set(shot.sx + (Math.cos(a) * len) / 2, shot.sy + (Math.sin(a) * len) / 2);
          crack.rotation = a;
          crack.scale.set(len / 2, 0.6);
          crack.tint = color;
          crack.alpha = 0.45 * fade;
          crack.blendMode = 'add';
        }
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
        // Abierto: disco de acreción que gira, brazos en espiral que caen al centro y un núcleo negro.
        const r = shot.radius;
        const fade = Math.min(1, shot.life * 3) * this.yieldTo(shot.x, shot.y, r);
        const glow = pool.next(this.tex('disc'));
        glow.position.set(shot.x, shot.y);
        glow.scale.set((r * 1.15) / CIRCLE_RADIUS);
        glow.tint = color;
        glow.alpha = 0.1 * fade;
        glow.blendMode = 'add';
        for (let k = 0; k < 2; k++) {
          const ring = pool.next(this.tex('ring'));
          ring.position.set(shot.x, shot.y);
          ring.scale.set((r * (1 - k * 0.35) + Math.sin(this.clock * 8 + k) * 1.5) / CIRCLE_RADIUS);
          ring.tint = k ? 0xffffff : color;
          ring.alpha = (0.7 - k * 0.2) * fade;
          ring.blendMode = 'add';
        }
        const arms = 3 + tier;
        for (let arm = 0; arm < arms; arm++)
          for (let k = 0; k < 9; k++) {
            const f = 1 - ((k / 9 + this.clock * 0.9) % 1);
            const a = shot.angle + (arm / arms) * Math.PI * 2 + (1 - f) * 3.2;
            const dot = pool.next(this.tex('disc'));
            dot.position.set(shot.x + Math.cos(a) * r * f, shot.y + Math.sin(a) * r * f);
            dot.scale.set((1 + f * 1.8) / CIRCLE_RADIUS);
            dot.tint = k % 3 === 0 ? 0xffffff : tier > 0 ? OVER_TIER_COLORS[tier] : color;
            dot.alpha = fade * (0.35 + f * 0.6);
            dot.blendMode = 'add';
          }
        const hole = pool.next(this.tex('disc'));
        hole.position.set(shot.x, shot.y);
        hole.scale.set((r * 0.26 + Math.sin(this.clock * 12) * 0.6) / CIRCLE_RADIUS);
        hole.tint = 0x07040d;
        hole.alpha = 0.9 * fade;
        const rim = pool.next(this.tex('ring'));
        rim.position.copyFrom(hole.position);
        rim.scale.copyFrom(hole.scale);
        rim.tint = this.weaponIds[shot.weapon] === 'eventhorizon' ? 0xffe0f0 : color;
        rim.alpha = fade;
        rim.blendMode = 'add';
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
        // Cae del cielo: sombra en el suelo que se concreta al caer y el atún dando vueltas con su estela.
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
        // Runa o pistola que rebota: gira con una estela larga.
        const speed = Math.hypot(shot.vx, shot.vy) || 1;
        this.trail(shot, shot.vx / speed, shot.vy / speed, shot.angle, 4, 5);
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y);
        s.rotation = shot.angle;
        return;
      }
      case 'cloud': {
        // Charco: disco tenue del color del arma con un borde y bocanadas (o burbujas) que giran despacio.
        const pulse = 1 + Math.sin(this.clock * 3 + shot.x) * 0.04;
        const color = shot.color ?? 0x6bc5ff;
        const yieldAlpha = this.yieldTo(shot.x, shot.y, shot.radius);
        const fade = Math.min(1, shot.life * 2) * yieldAlpha;
        const base = pool.next(this.tex('disc'));
        base.position.set(shot.x, shot.y);
        base.scale.set((shot.radius * pulse) / CIRCLE_RADIUS);
        base.tint = color;
        // Varios charcos grandes se solapan: el disco va tenue para no teñir toda la pantalla.
        base.alpha = (shot.radius > 60 ? 0.12 : 0.22) * fade;
        const rim = pool.next(this.tex('ring'));
        rim.position.set(shot.x, shot.y);
        rim.scale.set((shot.radius * pulse) / CIRCLE_RADIUS);
        rim.tint = 0xffffff;
        rim.alpha = 0.3 * fade;
        const bubbles = shot.sprite === 'x_bubble';
        for (let i = 0; i < (bubbles ? 5 : 3); i++) {
          const a = this.clock * 0.8 + i * 2.1 + shot.x;
          const rise = bubbles ? (this.clock * 0.7 + i * 0.37) % 1 : 0;
          const puff = pool.next(this.tex(shot.sprite));
          puff.position.set(shot.x + Math.cos(a) * shot.radius * 0.5, shot.y + Math.sin(a) * shot.radius * 0.4 - rise * 10);
          // Con mucha área, las bocanadas no crecen más (se verían como bloques que tapan a los enemigos).
          puff.scale.set(bubbles ? 1 : Math.min(3, Math.max(1, shot.radius / 22)));
          puff.alpha = Math.min(0.55, shot.life * 0.8) * (1 - rise * 0.6) * yieldAlpha;
        }
        // Destellos que suben del charco.
        for (let i = 0; i < 4; i++) {
          const rise = (this.clock * 0.9 + i * 0.25 + shot.x * 0.01) % 1;
          const a = i * 2.4 + shot.x;
          const mote = pool.next(this.tex('disc'));
          mote.position.set(shot.x + Math.cos(a) * shot.radius * 0.6, shot.y + Math.sin(a) * shot.radius * 0.35 - rise * 16);
          mote.scale.set((1.8 * (1 - rise)) / CIRCLE_RADIUS);
          mote.tint = 0xffffff;
          mote.alpha = 0.7 * fade * (1 - rise);
          mote.blendMode = 'add';
        }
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
          else this.drawLash(pool, shot, s, t, id === 'galewhip');
          return;
        }
        return;
      }
      case 'dial':
        this.drawTimeDial(pool, shot);
        return;
      case 'sting': {
        this.trail(shot, Math.cos(shot.angle), Math.sin(shot.angle), shot.angle, 2, 5);
        // Colmena: deja un rastro de motas que dibuja la curva con la que persigue a su presa.
        if (shot.total === 1 && this.weaponIds[shot.weapon] === 'dawnlance' && Math.random() < 0.6)
          this.spark(shot.x, shot.y, 0, 0, 0.3, 0xffd24a, { size: 0.8 });
        const s = pool.next(this.tex(shot.sprite));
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
          this.drawAegis(pool, shot);
          return;
        }
        // Espejo: arco de cristal alrededor del jugador con un brillo que lo recorre.
        const color = shot.color ?? 0xbfe8ff;
        // Un prisma del Bastión que se está recargando (`ty` > 0) se ve apagado: por ahí pasan los disparos.
        const fade = Math.min(1, shot.life / 0.2) * Math.min(1, (shot.total - shot.life) / 0.1 + 0.2) * (shot.ty > 0 ? 0.3 : 1);
        const arc = this.weaponIds[shot.weapon] === 'luckyblades' ? MIRROR.bastionArc : MIRROR.arc;
        const parts = 6;
        const shine = (this.clock * 1.5 + shot.sx) % 1;
        for (let k = 0; k < parts; k++) {
          const a = shot.angle + (k / (parts - 1) - 0.5) * arc;
          const seg = pool.next(this.tex('px'));
          seg.position.set(this.heroAt.x + Math.cos(a) * shot.orbitR, this.heroAt.y + Math.sin(a) * shot.orbitR);
          seg.rotation = a + Math.PI / 2;
          seg.scale.set((shot.orbitR * arc) / (parts - 1) / 2 + 0.8, 2);
          seg.tint = Math.abs(k / (parts - 1) - shine) < 0.18 ? 0xffffff : color;
          seg.alpha = 0.9 * fade;
          const glow = pool.next(this.tex('px'));
          glow.position.copyFrom(seg.position);
          glow.rotation = seg.rotation;
          glow.scale.set(seg.scale.x, 4.5);
          glow.tint = color;
          glow.alpha = 0.25 * fade;
          glow.blendMode = 'add';
        }
        return;
      }
      case 'critter': {
        // Remolino: gira deformándose, con polvo en la base y un atún dando vueltas dentro.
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
          this.drawSpellFlame(pool, shot);
          return;
        }
        // Llamarada: crece, sube un poco y se apaga.
        const t = 1 - Math.max(0, shot.life) / shot.total;
        const s = pool.next(this.tex(shot.sprite));
        s.position.set(shot.x, shot.y - t * 4);
        s.rotation = Math.sin(shot.sx * 0.3) * 0.5;
        s.scale.set(Math.max(0.6, shot.radius / 5));
        s.alpha = 1 - t * t;
        return;
      }
      case 'leap': {
        // Atún saltarín: gira en el aire, se mece junto al jugador y suelta burbujas.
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
        // Solución Única: la pantalla se oscurece y se llena de una galaxia que gira; el jugador, dentro, es intocable.
        const elapsed = shot.sx - shot.life;
        const fade = Math.min(1, shot.life, elapsed * 4 + 0.2);
        const warn = shot.life < 1.2 ? 0.6 + 0.4 * Math.sin(this.clock * 30) : 1;
        const veil = pool.next(this.tex('px'));
        veil.position.set(shot.x, shot.y);
        veil.scale.set(400, 300);
        veil.tint = 0x120a35;
        veil.alpha = 0.42 * fade;
        for (let k = 0; k < 3; k++) {
          const core = pool.next(this.tex('disc'));
          core.position.set(shot.x, shot.y);
          core.scale.set((60 + k * 55 + Math.sin(this.clock * 5 + k) * 6) / CIRCLE_RADIUS, (36 + k * 34) / CIRCLE_RADIUS);
          core.tint = [0xffffff, 0xb8a4ff, 0xff7ac3][k];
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
            star.tint = [0xffffff, 0x8f7bff, 0x6bc5ff, 0xff7ac3, 0xffd75e][(arm + k) % 5];
            star.alpha = fade * warn * (1 - k * 0.025);
            star.blendMode = 'add';
          }
        // Ondas que salen del jugador sin parar.
        for (let k = 0; k < 3; k++) {
          const t = (this.clock * 0.8 + k / 3) % 1;
          const ring = pool.next(this.tex('ring'));
          ring.position.set(shot.x, shot.y);
          ring.scale.set((20 + t * 300) / CIRCLE_RADIUS, ((20 + t * 300) * 0.62) / CIRCLE_RADIUS);
          ring.tint = k % 2 ? 0xb8a4ff : 0xffffff;
          ring.alpha = (1 - t) * 0.5 * fade;
          ring.blendMode = 'add';
        }
        // Escudo dorado de invulnerabilidad alrededor del jugador.
        const shield = pool.next(this.tex('ring'));
        shield.position.set(shot.x, shot.y);
        shield.scale.set((15 + Math.sin(this.clock * 8) * 1.2) / CIRCLE_RADIUS);
        shield.tint = 0xffd75e;
        shield.alpha = 0.9 * warn;
        shield.blendMode = 'add';
        const glow = pool.next(this.tex('disc'));
        glow.position.set(shot.x, shot.y);
        glow.scale.set(14 / CIRCLE_RADIUS);
        glow.tint = 0xffe08a;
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
        if (shot.kind === 'bolt' || shot.kind === 'lance')
          this.trail(shot, Math.cos(shot.angle), Math.sin(shot.angle), shot.angle, 2, shot.kind === 'bolt' ? 4 : 8);
        if (shot.kind === 'orbit' && this.weaponIds[shot.weapon] === 'eclipse') this.drawRiteBook(pool, shot);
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
    const pulse = 1 + Math.sin(this.clock * 14 + shot.x) * 0.15;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    const dx = shot.vx / speed;
    const dy = shot.vy / speed;
    const arrow = shot.sprite === 'x_arrow';
    const shade = pool.next(this.tex('disc'));
    shade.position.set(shot.x, shot.y);
    shade.scale.set(6.5 / CIRCLE_RADIUS);
    shade.tint = 0x000000;
    shade.alpha = 0.4;
    const halo = pool.next(this.tex('disc'));
    halo.position.set(shot.x, shot.y);
    halo.scale.set((7 * pulse) / CIRCLE_RADIUS);
    halo.tint = 0xff3c4a;
    halo.alpha = 0.4;
    halo.blendMode = 'add';
    const length = arrow ? 9 : 5;
    const tail = pool.next(this.tex('px'));
    tail.position.set(shot.x - dx * length, shot.y - dy * length);
    tail.rotation = Math.atan2(shot.vy, shot.vx);
    tail.scale.set(length, 1.2);
    tail.tint = 0xff7a5a;
    tail.alpha = 0.55;
    tail.blendMode = 'add';
    const s = pool.next(this.tex(shot.sprite));
    s.position.set(shot.x, shot.y);
    s.rotation = shot.angle;
    s.scale.set(1.5);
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
    const s = pool.next(this.tex(shot.sprite));
    s.position.set(shot.x, shot.y);
    s.rotation = shot.angle;
    s.scale.set(Math.max(1, shot.radius / 8));
    if (Math.random() < 0.5) this.spark(shot.x - dx * shot.radius, shot.y - dy * shot.radius, -dx * 12, -dy * 12 - 6, 0.25, color, { size: 1, drag: 3 });
  }

  /** Dados del Destino: marca de caída, dado que voltea en el aire con estela y, al caer, la cara con un golpe de luz. */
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
      mark.tint = 0xfff0c8;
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
    if (elapsed < 0.2) {
      const wave = pool.next(this.tex('ring'));
      wave.position.set(shot.x, shot.y);
      wave.scale.set((shot.radius * (0.4 + elapsed * 4)) / CIRCLE_RADIUS);
      wave.tint = color;
      wave.alpha = 1 - elapsed / 0.2;
      wave.blendMode = 'add';
    }
    // Sombra bajo el dado y la cara que ha salido (con sus puntos pintados).
    const base = pool.next(this.tex('disc'));
    base.position.set(shot.x + 1, shot.y + 7 * pop);
    base.scale.set((6 * pop) / CIRCLE_RADIUS, (2 * pop) / CIRCLE_RADIUS);
    base.tint = 0x000000;
    base.alpha = 0.35 * fade;
    const s = pool.next(this.tex(`x_dieface${face}`));
    s.position.set(shot.x, shot.y);
    s.scale.set(pop);
    s.alpha = fade;
    if (!this.landed.has(shot)) {
      this.landed.add(shot);
      for (let k = 0; k < 6 + face * 2; k++) {
        const a = (k / (6 + face * 2)) * Math.PI * 2;
        const v = 40 + face * 8;
        this.spark(shot.x, shot.y, Math.cos(a) * v, Math.sin(a) * v - 10, 0.35, k % 2 ? color : 0xffffff, { size: 1.2, drag: 4, grav: 30 });
      }
    }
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

  /** Égida Espejo: espejo curvo de cristal con marco oscuro, reflejo interior, destello que lo recorre y puntas que brillan. */
  private drawAegis(pool: Pool, shot: Projectile) {
    const color = shot.color ?? 0xbfe8ff;
    const fade = Math.min(1, shot.life / 0.2) * Math.min(1, (shot.total - shot.life) / 0.1 + 0.2);
    const arc = 0.75;
    const parts = 9;
    const { x: hx, y: hy } = this.heroAt;
    const R = shot.orbitR;
    const at = (k: number, r: number) => {
      const a = shot.angle + (k / (parts - 1) - 0.5) * arc;
      return { a, x: hx + Math.cos(a) * r, y: hy + Math.sin(a) * r };
    };
    const halo = pool.next(this.tex('disc'));
    const mid = at((parts - 1) / 2, R);
    halo.position.set(mid.x, mid.y);
    halo.scale.set((R * arc * 0.6) / CIRCLE_RADIUS);
    halo.tint = color;
    halo.alpha = 0.16 * fade;
    halo.blendMode = 'add';
    const len = (R * arc) / (parts - 1) / 2 + 0.7;
    for (const [r, width, tint, alpha, add] of [
      [R, 3.4, 0x16223a, 0.85, false],
      [R, 2.2, color, 0.9, false],
      [R - 1, 0.7, 0xffffff, 0.85, true],
    ] as const) {
      for (let k = 0; k < parts; k++) {
        const p = at(k, r);
        const seg = pool.next(this.tex('px'));
        seg.position.set(p.x, p.y);
        seg.rotation = p.a + Math.PI / 2;
        seg.scale.set(len, width / 2);
        seg.tint = tint;
        seg.alpha = alpha * fade;
        if (add) seg.blendMode = 'add';
      }
    }
    // Destello que recorre el cristal.
    const shine = ((this.clock * 1.2 + shot.sx) % 1.4) / 1.4;
    const g = at(shine * (parts - 1), R);
    const glint = pool.next(this.tex('disc'));
    glint.position.set(g.x, g.y);
    glint.scale.set(3.2 / CIRCLE_RADIUS);
    glint.tint = 0xffffff;
    glint.alpha = 0.9 * fade;
    glint.blendMode = 'add';
    // Puntas: estrellitas que laten.
    for (const k of [0, parts - 1]) {
      const p = at(k, R);
      for (const rot of [0, Math.PI / 2]) {
        const star = pool.next(this.tex('px'));
        star.position.set(p.x, p.y);
        star.rotation = rot + Math.PI / 4;
        star.scale.set(1.6 + Math.sin(this.clock * 8 + k) * 0.5, 0.35);
        star.tint = 0xffffff;
        star.alpha = fade;
        star.blendMode = 'add';
      }
    }
  }

  /** Llamas de Hechizografía: llamarada grande en capas (resplandor, lengua roja, cuerpo naranja, núcleo blanco) con brasas. */
  private drawSpellFlame(pool: Pool, shot: Projectile) {
    const t = 1 - Math.max(0, shot.life) / shot.total;
    const R = shot.radius * 2.1 * (t > 0.8 ? 1 - (t - 0.8) * 2.5 : 1);
    const fade = 1 - t * t;
    const speed = Math.hypot(shot.vx, shot.vy) || 1;
    // La llama apunta hacia arriba y se inclina hacia atrás según avanza.
    const lean = Math.max(-0.7, Math.min(0.7, (-shot.vx / speed) * 0.6));
    const seed = shot.sx * 0.37 + shot.sy * 0.11;
    const glow = pool.next(this.tex('disc'));
    glow.position.set(shot.x, shot.y - R * 0.2);
    glow.scale.set((R * 1.25) / CIRCLE_RADIUS);
    glow.tint = 0xff4a1a;
    glow.alpha = 0.3 * fade;
    glow.blendMode = 'add';
    for (const [size, tint, alpha, lift, wob] of [
      [1, 0xd8301a, 0.85, 0.15, 18],
      [0.78, 0xff8a2a, 0.9, 0.22, 23],
      [0.52, 0xffd35a, 0.95, 0.3, 29],
      [0.28, 0xfff4d0, 1, 0.36, 35],
    ] as const) {
      const f = pool.next(this.tex('x_flametongue'));
      const flick = 1 + Math.sin(this.clock * wob + seed) * 0.12;
      f.position.set(shot.x + Math.sin(this.clock * wob * 0.5 + seed) * R * 0.05, shot.y - R * lift);
      f.rotation = lean + Math.sin(this.clock * 9 + seed + size) * 0.12;
      f.scale.set((R * size * (2 - flick)) / 6, (R * size * flick) / 7);
      f.tint = tint;
      f.alpha = alpha * fade;
      f.blendMode = 'add';
    }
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
   * Ajo / Engullealmas: aura que late como un halo suave (discos concentrales aditivos, borde ondulante y destellos
   * que giran), no un disco plano. La evolución añade un segundo anillo y volutas que orbitan.
   */
  private drawGarlicAura(x: number, y: number, radius: number, color: number, evolved: boolean) {
    const layer = this.under;
    const pulse = 1 + Math.sin(this.clock * 4) * 0.035;
    const r = radius * pulse;
    const glow = (scale: number, alpha: number, tint = color) => {
      const d = layer.next(this.tex('disc'));
      d.position.set(x, y);
      d.scale.set((r * scale) / CIRCLE_RADIUS);
      d.tint = tint;
      d.alpha = alpha;
      d.blendMode = 'add';
    };
    for (let i = 0; i < 4; i++) glow(1 - i * 0.2, 0.05 + i * 0.015);
    if (evolved) glow(0.45, 0.14, 0xffffff);
    for (let k = 0; k < 2; k++) {
      const ring = layer.next(this.tex('ring'));
      ring.position.set(x, y);
      ring.scale.set((r * (1 - k * 0.07 + Math.sin(this.clock * 5 + k * 2) * 0.012)) / CIRCLE_RADIUS);
      ring.tint = color;
      ring.alpha = 0.34 - k * 0.14;
      ring.blendMode = 'add';
    }
    // Borde ondulante: destellos que respiran sobre el perímetro.
    const beads = evolved ? 24 : 16;
    for (let k = 0; k < beads; k++) {
      const a = (k / beads) * Math.PI * 2 + this.clock * (evolved ? 0.9 : 0.4);
      const wob = 1 + Math.sin(this.clock * 6 + k * 1.9) * 0.035;
      const bead = layer.next(this.tex('disc'));
      bead.position.set(x + Math.cos(a) * r * wob, y + Math.sin(a) * r * wob);
      bead.scale.set((1.6 + Math.sin(this.clock * 7 + k) * 0.7) / CIRCLE_RADIUS);
      bead.tint = k % 3 === 0 ? 0xffffff : color;
      bead.alpha = 0.5;
      bead.blendMode = 'add';
    }
    if (evolved) {
      // Volutas que orbitan por dentro, con estela.
      for (let k = 0; k < 6; k++) {
        for (let t = 0; t < 4; t++) {
          const a = this.clock * 1.6 + (k / 6) * Math.PI * 2 - t * 0.16;
          const wisp = layer.next(this.tex('disc'));
          wisp.position.set(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62);
          wisp.scale.set((4.5 - t) / CIRCLE_RADIUS);
          wisp.tint = t === 0 ? 0xffffff : color;
          wisp.alpha = 0.55 - t * 0.12;
          wisp.blendMode = 'add';
        }
      }
    }
  }

  /**
   * Canción de Maná / Himno Estelar: haz vertical de bordes ondulantes que se afina hacia los extremos, con núcleo
   * brillante, hebras de energía entrelazadas y notas que suben. La hitbox sigue siendo la columna del arma.
   */
  private drawManaColumn(pool: Pool, shot: Projectile) {
    const evolved = shot.sprite !== 'x_mana';
    const fade = Math.min(1, shot.life * 4);
    const color = evolved ? 0xffc86b : 0x8fb8ff;
    const slices = 18;
    const sliceHalf = COLUMN_HALF / slices;
    const spread = evolved ? 1.05 : 1;
    for (let i = 0; i < slices; i++) {
      const t = (i + 0.5) / slices;
      const taper = Math.pow(Math.sin(Math.PI * t), 0.45);
      const wave = 1 + Math.sin(this.clock * 9 + i * 0.8) * 0.13;
      const half = shot.radius * spread * taper * wave;
      const y = shot.y - COLUMN_HALF + (i + 0.5) * sliceHalf * 2;
      const strip = (width: number, tint: number, alpha: number, dx = 0) => {
        const s = pool.next(this.tex('px'));
        s.position.set(shot.x + dx, y);
        s.scale.set(Math.max(0.3, width), sliceHalf + 0.4);
        s.tint = tint;
        s.alpha = alpha * fade * Math.min(1, taper * 1.4);
        s.blendMode = 'add';
      };
      strip(half * 1.6, color, 0.09);
      strip(half, color, 0.2);
      strip(half * 0.32 * (1 + Math.sin(this.clock * 13 - i * 0.7) * 0.25), 0xffffff, 0.5);
      // Bordes brillantes que ondulan: rompen la forma de rectángulo.
      for (const side of [-1, 1]) strip(0.9, 0xffffff, 0.45, side * half);
      if (evolved) {
        // Dos hebras de energía que se trenzan a lo largo del haz.
        for (const side of [-1, 1]) strip(1.4, 0xfff0c0, 0.7, Math.sin(this.clock * 6 + i * 0.55) * half * 0.7 * side);
      }
    }
    if (evolved) {
      // Himno Estelar: polvo dorado que fluye hacia el centro (la atracción) y un halo que late a los pies de la columna.
      for (let i = 0; i < 14; i++) {
        const phase = (this.clock * 0.9 + i / 14) % 1;
        const side = i % 2 ? 1 : -1;
        const dust = pool.next(this.tex('px'));
        dust.position.set(shot.x + side * shot.radius * 2.4 * (1 - phase), shot.y + Math.sin(i * 12.9) * COLUMN_HALF * 0.8);
        dust.scale.set(3 + phase * 2, 1);
        dust.tint = 0xffe08a;
        dust.alpha = fade * Math.sin(Math.PI * phase) * 0.9;
        dust.blendMode = 'add';
      }
      const halo = pool.next(this.tex('ring'));
      halo.position.set(shot.x, shot.y + 4);
      halo.scale.set((shot.radius * (2 + Math.sin(this.clock * 5) * 0.25)) / CIRCLE_RADIUS, (shot.radius * 0.7) / CIRCLE_RADIUS);
      halo.tint = 0xffd27a;
      halo.alpha = fade * 0.7;
      halo.blendMode = 'add';
    }
    // Notas que suben por el haz.
    for (let i = 0; i < (evolved ? 7 : 4); i++) {
      const rise = (this.clock * 0.6 + i * (evolved ? 0.143 : 0.25)) % 1;
      const rune = pool.next(this.tex(shot.sprite));
      rune.position.set(shot.x + Math.sin(this.clock * 3 + i * 1.7) * shot.radius * 0.55, shot.y + COLUMN_HALF * 0.85 - rise * COLUMN_HALF * 1.7);
      rune.alpha = fade * Math.sin(Math.PI * rise);
    }
  }

  private drawEffects(dt: number) {
    const fx = this.effects;
    fx.begin();
    this.drawSurges(fx);

    for (const ring of this.rings) {
      ring.life -= dt;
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
      const pts = bolt.points;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const dx = pts[i + 2] - pts[i];
        const dy = pts[i + 3] - pts[i + 1];
        const s = fx.next(this.tex('px'));
        s.position.set(pts[i] + dx / 2, pts[i + 1] + dy / 2);
        s.rotation = Math.atan2(dy, dx);
        const len = Math.hypot(dx, dy) / 2;
        const k = bolt.life / BOLT_LIFE;
        s.scale.set(len, 3.2);
        s.tint = bolt.color;
        s.alpha = 0.35 * k;
        s.blendMode = 'add';
        const core = fx.next(this.tex('px'));
        core.position.copyFrom(s.position);
        core.rotation = s.rotation;
        core.scale.set(len, 1);
        core.alpha = k;
        core.blendMode = 'add';
        const flash = fx.next(this.tex('disc'));
        flash.position.set(pts[i], pts[i + 1]);
        flash.scale.set((2.5 + 2.5 * k) / CIRCLE_RADIUS);
        flash.tint = bolt.color;
        flash.alpha = 0.45 * k;
        flash.blendMode = 'add';
      }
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
    this.app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
  }
}
