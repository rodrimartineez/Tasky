import { Input } from './input/input';
import { Renderer } from './render/renderer';
import type { RunConfig, RunResult, UpgradeChoice, World } from './sim/types';
import { GameAudio } from './audio/listener';
import { FURY_ACTIVE, inWave, modifierOf, timeHpScale } from './sim/core';
import { SHRINE_BY_ID, type ShrineOffer } from './content/variety';
import { chooseShrine } from './sim/variety';
import { banishChoice, evolutionReady, rerollChoices } from './sim/upgrades';
import { chooseUpgrade, createWorld, migrateWorld, purgeItems, runResult, skipUpgrade, step } from './sim/world';

/**
 * Partida en pantalla: une la simulación, el render y los controles con un bucle de paso fijo.
 * La interfaz (React) solo usa esta clase: no conoce la simulación ni PixiJS.
 */

/** Datos que la interfaz muestra durante la partida (se envían varias veces por segundo). */
export interface Hud {
  time: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNext: number;
  kills: number;
  gold: number;
  /** `ready`: al nivel máximo y con la pasiva de su evolución (el próximo cofre la evoluciona). */
  weapons: { id: string; level: number; ready: boolean }[];
  passives: { id: string; level: number }[];
  bossAlive: boolean;
  /** Jefe de ciclo en pantalla: nombre y vida que le queda (0–1). */
  cycleBoss: { name: string; hp: number } | null;
  /** Ha llegado el minuto 15: La Muerte está en camino. */
  reaper: boolean;
  /** Oleada en curso. */
  wave: boolean;
  /** Amenaza: cuánto ha subido la vida de los enemigos desde el minuto 0 (escalada de la partida). */
  threat: number;
  /** Multiplicador de velocidad de la partida. */
  speed: number;
  /** Repeticiones y descartes que quedan en la partida. */
  rerolls: number;
  banishes: number;
  fps: number;
  /** Motor gráfico en uso («webgl», «canvas»…). */
  graphics: string;
  /** Racha: bajas seguidas sin pasar `COMBO_WINDOW` segundos sin abatir a nadie (solo se muestra). */
  combo: number;
  /** Escalón de la racha alcanzado (índice en `COMBO_TIERS`, −1 ninguno). */
  comboTier: number;
  /** Variedad (content/variety.ts): modificador de la partida, aviso en curso, furia y mercader. */
  modifier: { name: string; text: string } | null;
  notice: string | null;
  /** Barra de furia (0–1) y si la furia está activa. */
  fury: number;
  furyActive: boolean;
  merchant: { price: number; afford: boolean } | null;
}

/** Ventana de la racha y escalones con su nombre: momentos de celebración, sin efecto en la partida. */
const COMBO_WINDOW = 3;
export const COMBO_TIERS: { at: number; name: string }[] = [
  { at: 50, name: '¡Buena racha!' },
  { at: 150, name: '¡Masacre!' },
  { at: 300, name: '¡Imparable!' },
  { at: 600, name: '¡Devastador!' },
  { at: 1000, name: '¡Leyenda!' },
];
const COMBO_COLORS = [0x7fe3ff, 0x5ee08a, 0xffc93d, 0xff9f3a, 0xff7ac3];
const comboTierOf = (combo: number) => COMBO_TIERS.filter((t) => combo >= t.at).length - 1;

const shrineOffers = (w: World) => (w.shrineOffers ?? []).map((id) => SHRINE_BY_ID.get(id)).filter((o): o is ShrineOffer => !!o);

function cycleBossHud(w: World): Hud['cycleBoss'] {
  const boss = w.cycleBoss === 1 ? w.enemies.find((e) => !e.dead && e.def.patterns) : undefined;
  return boss ? { name: boss.def.name, hp: Math.max(0, boss.hp / boss.maxHp) } : null;
}

export interface GameCallbacks {
  onHud(hud: Hud): void;
  onLevelUp(choices: UpgradeChoice[]): void;
  /** Se eligió la mejora de eliminar: hay que mostrar el inventario para elegir qué quitar. */
  onPurge(): void;
  /** Santuario: la partida espera a que se elija una de sus ofertas con `shrine()`. */
  onShrine(offers: ShrineOffer[]): void;
  /** Cofre abierto: la partida queda detenida hasta llamar a `closeChest()`. */
  onChest(rewards: UpgradeChoice[], gold: number): void;
  onPause(paused: boolean): void;
  onEnd(result: RunResult): void;
}

const STEP = 1 / 60;
/** Tras un tirón (pestaña en segundo plano, recolector de basura) no se intenta recuperar todo el tiempo perdido. */
const MAX_STEPS = 5;
/** Velocidades de partida (las rápidas se desbloquean al superar el nivel 20). La simulación no cambia: solo se dan más pasos por fotograma. */
export const SPEEDS = [1, 1.5, 2];
const HUD_INTERVAL = 0.1;
/** Duración de la animación de muerte: más larga y solemne si La Muerte cierra un nivel completado. */
const deathDuration = (w: World) => (w.completed ? 2.4 : 1.6);

export class Game {
  private world: World;
  private input: Input;
  private frame = 0;
  private last = 0;
  private acc = 0;
  private speed = 1;
  private hudTimer = 0;
  private fps = 60;
  private paused = false;
  /** Presentación de un cofre en curso: la simulación espera sin mostrar la pausa. */
  private chestOpen = false;
  private announced: World['phase'] = 'playing';
  /** Segundos de la animación de muerte ya mostrados (null mientras se juega). */
  private dying: number | null = null;
  private destroyed = false;
  private ended = false;
  private sound: GameAudio;
  private combo = 0;
  private comboTimer = 0;
  private lastKills = 0;

  private constructor(
    host: HTMLElement,
    config: RunConfig,
    private renderer: Renderer,
    private callbacks: GameCallbacks,
    resume: World | null,
  ) {
    this.world = resume ? migrateWorld(resume) : createWorld(config);
    this.lastKills = this.world.kills;
    // Una partida reanudada empieza en pausa: el jugador decide cuándo seguir.
    if (resume && resume.phase === 'playing') this.paused = true;
    this.sound = new GameAudio(this.world);
    this.input = new Input(host, () => this.togglePause());
    document.addEventListener('visibilitychange', this.onVisibility);
    this.frame = requestAnimationFrame(this.loop);
  }

  /** `resume`: estado guardado con `snapshot()` para continuar una partida interrumpida. */
  static async start(host: HTMLElement, config: RunConfig, callbacks: GameCallbacks, resume: World | null = null): Promise<Game> {
    const game = new Game(host, config, await Renderer.create(host), callbacks, resume);
    if (game.paused) callbacks.onPause(true);
    return game;
  }

  /** Termina la partida ya (modo infinito pasado el minuto 15: «Salir» no deja volver a ella). */
  finish() {
    if (this.ended || this.world.phase === 'dead') return;
    this.ended = true;
    this.paused = false;
    this.input.release();
    this.callbacks.onEnd(runResult(this.world));
  }

  /** Copia del estado para reanudar la partida más tarde (null si ya ha terminado). Es JSON puro. */
  snapshot(): World | null {
    const w = this.world;
    if (this.ended || w.phase === 'dead') return null;
    return JSON.parse(JSON.stringify({ ...w, fx: [] })) as World;
  }

  private onVisibility = () => {
    if (document.visibilityState === 'hidden') this.setPaused(true);
  };

  private loop = (now: number) => {
    if (this.destroyed) return;
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.25, this.last ? (now - this.last) / 1000 : STEP);
    this.last = now;
    this.fps += (1 / Math.max(dt, 1e-3) - this.fps) * 0.05;
    const w = this.world;

    if (!this.paused && !this.chestOpen && !this.ended && w.phase === 'playing') {
      // Pausa de impacto (jefes, evoluciones, hitos): unos instantes a cámara lenta.
      this.acc += dt * this.speed * this.renderer.timeScale();
      for (let i = 0; i < MAX_STEPS * Math.ceil(this.speed) && this.acc >= STEP && w.phase === 'playing'; i++) {
        step(w, STEP, this.input.x, this.input.y);
        this.acc -= STEP;
      }
      if (this.acc > STEP) this.acc = 0;
      this.updateCombo(dt);
    }

    if (w.chestRewards.length > 0) {
      this.chestOpen = true;
      this.input.release();
      this.callbacks.onChest(w.chestRewards, w.chestGold ?? 0);
      w.chestRewards = [];
    }
    if (w.phase !== this.announced) {
      this.announced = w.phase;
      if (w.phase === 'levelup') {
        this.input.release();
        this.callbacks.onLevelUp(w.choices);
      } else if (w.phase === 'purge') {
        this.input.release();
        this.callbacks.onPurge();
      } else if (w.phase === 'shrine') {
        this.input.release();
        this.callbacks.onShrine(shrineOffers(w));
      } else if (w.phase === 'dead') {
        // Breve pausa con la animación de muerte antes de la pantalla de resultado.
        this.input.release();
        this.sendHud();
        this.dying = 0;
      }
    }
    if (this.dying !== null && !this.ended) {
      this.dying += dt;
      if (this.dying >= deathDuration(w)) {
        this.ended = true;
        this.callbacks.onEnd(runResult(w));
      }
    }

    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.hudTimer = HUD_INTERVAL;
      this.sendHud();
    }
    const held = this.paused || this.chestOpen || w.phase === 'levelup' || w.phase === 'purge' || w.phase === 'shrine';
    this.sound.frame(w, held);
    // En pausa los efectos se congelan con el resto de la escena.
    this.renderer.draw(
      w,
      held ? 0 : dt,
      this.dying === null ? null : Math.min(1, this.dying / deathDuration(w)),
    );
  };

  /** Racha de bajas: al subir de escalón, una columna de luz celebra el momento (solo visual). */
  private updateCombo(dt: number) {
    const w = this.world;
    const gained = w.kills - this.lastKills;
    this.lastKills = w.kills;
    if (gained > 0) {
      const before = comboTierOf(this.combo);
      this.combo += gained;
      this.comboTimer = COMBO_WINDOW;
      const tier = comboTierOf(this.combo);
      if (tier > before) w.fx.push({ type: 'surge', x: w.player.x, y: w.player.y, color: COMBO_COLORS[tier], power: 1 + Math.min(2, tier) });
    } else if ((this.comboTimer -= dt) <= 0) this.combo = 0;
  }

  private sendHud() {
    const w = this.world;
    const p = w.player;
    this.callbacks.onHud({
      time: w.time,
      hp: p.hp,
      maxHp: p.stats.maxHp,
      level: p.level,
      xp: p.xp,
      xpNext: p.xpNext,
      kills: w.kills,
      gold: Math.floor(w.gold),
      weapons: p.weapons.map((x) => ({ id: x.id, level: x.level, ready: evolutionReady(w, x) !== null })),
      passives: p.passives.map((x) => ({ id: x.id, level: x.level })),
      bossAlive: w.bossAlive,
      cycleBoss: cycleBossHud(w),
      reaper: !!w.completed,
      wave: inWave(w) && !w.completed,
      threat: timeHpScale(w),
      speed: this.speed,
      rerolls: p.rerolls ?? 0,
      banishes: p.banishes ?? 0,
      fps: Math.round(this.fps),
      graphics: this.renderer.kind,
      combo: this.combo,
      comboTier: comboTierOf(this.combo),
      modifier: modifierOf(w) ? { name: modifierOf(w)!.name, text: modifierOf(w)!.text } : null,
      notice: w.notice && w.notice.until > w.time ? w.notice.text : null,
      fury: w.fury ?? 0,
      furyActive: FURY_ACTIVE(w),
      merchant: w.merchant ? { price: w.merchant.price, afford: w.gold >= w.merchant.price } : null,
    });
  }

  /** Elige una mejora de la subida de nivel. Si quedan más niveles pendientes, se vuelven a ofrecer opciones. */
  choose(index: number) {
    const w = this.world;
    chooseUpgrade(w, index);
    this.afterChoice();
  }

  /** Mejora de eliminar: quita las armas y pasivas de esas posiciones del inventario. */
  purge(weapons: number[], passives: number[]) {
    purgeItems(this.world, weapons, passives);
    this.afterChoice();
  }

  private afterChoice() {
    const w = this.world;
    if (w.phase === 'levelup') this.callbacks.onLevelUp(w.choices);
    else if (w.phase === 'purge') this.callbacks.onPurge();
    this.announced = w.phase;
    this.sendHud();
  }

  /** Elige la oferta `index` del santuario (−1: ninguna). */
  shrine(index: number) {
    chooseShrine(this.world, index);
    this.afterChoice();
  }

  /** Salta la subida de nivel sin elegir ninguna mejora. */
  skip() {
    skipUpgrade(this.world);
    this.afterChoice();
  }

  /** Repite las opciones de la subida de nivel (gasta una repetición). */
  reroll() {
    if (rerollChoices(this.world)) this.refreshChoices();
  }

  /** Descarta la opción `index` para el resto de la partida (gasta un descarte) y saca otras. */
  banish(index: number) {
    if (banishChoice(this.world, index)) this.refreshChoices();
  }

  private refreshChoices() {
    this.callbacks.onLevelUp(this.world.choices);
    this.sendHud();
  }

  /** Cambia la velocidad de la partida (1, 1,5 o 2). */
  setSpeed(speed: number) {
    this.speed = SPEEDS.includes(speed) ? speed : 1;
    this.sendHud();
  }

  setPaused(paused: boolean) {
    if (this.paused === paused || this.ended || this.world.phase === 'dead') return;
    this.paused = paused;
    this.input.release();
    this.callbacks.onPause(paused);
  }

  private togglePause() {
    if (this.world.phase === 'playing' && !this.chestOpen) this.setPaused(!this.paused);
  }

  /** Cierra la presentación del cofre y la partida continúa. */
  closeChest() {
    this.chestOpen = false;
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.frame);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.input.destroy();
    this.sound.destroy();
    this.renderer.destroy();
  }
}
