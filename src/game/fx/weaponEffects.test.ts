import { describe, expect, it } from 'vitest';
import { Painter } from './pixelfx/painter.js';
import { clearFrame, composite, createFrame } from './frame';
import { drawBlackHole } from './blackHole';
import { drawArcBolt } from './arcBolt';
import { drawFireBurst } from './fireBurst';
import { drawAura } from './aura';
import { drawFlame } from './flame';
import { drawFlameRing } from './flameRing';
import { drawGroundPool } from './groundPool';
import { drawLashSlash } from './lashSlash';
import { drawManaBeam } from './manaBeam';
import { drawSparkBolt } from './sparkBolt';
import { drawStinger } from './stinger';
import { drawFury, drawSurge } from './surge';
import { drawBossBeam, drawEnemyOrb, drawMeteorRock, drawShrineSeal, drawTelegraph } from './threat';
import { drawShieldOrbit } from './shieldOrbit';
import { drawSwordSweep } from './swordSweep';
import { drawBullet } from './bullet';
import { drawLaser } from './laser';
import { drawDiceImpact } from './diceImpact';
import { drawGust } from './gust';
import { drawRuneCharge } from './runeCharge';
import { drawHolyBook } from './holyBook';
import { drawSoul } from './soul';
import { drawCrystalArc } from './crystalArc';
import { drawLightningStrike } from './lightningStrike';

const SIZE = 200;
const EFFECTS: Record<string, (p: Painter, u: number) => void> = {
  látigo: (p, u) => drawLashSlash(p, u, { reach: 60, body: 0x6e2c12, hot: 0xff7a24, tip: 0xffe08a, seed: 3 }),
  arco: (p, u) => drawArcBolt(p, u, { dx: 60, dy: -20, color: 0x9fe6ff, seed: 2 }),
  charco: (p, u) => drawGroundPool(p, u * 3, { radius: 40, color: 0x6bc5ff, kind: 'water', fade: 1, seed: 4 }),
  lava: (p, u) => drawGroundPool(p, u * 3, { radius: 40, color: 0xff5a1f, kind: 'magma', fade: 1, seed: 4 }),
  explosión: (p, u) => drawFireBurst(p, u, { radius: 30, color: 0xff8a3a, seed: 6 }),
  llama: (p, u) => drawFlame(p, u, { height: 36, color: 0xff8a3a, seed: 1 }),
  anillo: (p, u) => drawFlameRing(p, u, { radius: 50, thickness: 12, color: 0xff6a2a, seed: 1, time: u * 2 }),
  aura: (p, u) => drawAura(p, u * 3, { radius: 40, color: 0xdff0b0, evolved: true, seed: 2 }),
  haz: (p, u) => drawManaBeam(p, u * 3, { halfWidth: 12, halfHeight: 80, evolved: true, fade: 1, seed: 3 }),
  orbe: (p, u) => drawSparkBolt(p, u, { color: 0x9fd8ff, star: false, seed: 1 }),
  estrella: (p, u) => drawSparkBolt(p, u, { color: 0xfff0a0, star: true, seed: 1 }),
  aguijón: (p, u) => drawStinger(p, u, { color: 0xf5a623, swarm: true }),
  cristal: (p, u) => drawCrystalArc(p, u * 2, { radius: 50, angle: -0.5, arc: 0.75, color: 0xbfe8ff, fade: 1, prism: true, seed: 1 }),
  ánima: (p, u) => drawSoul(p, u, { color: 0x9fc4ff, ghost: false }),
  espectro: (p, u) => drawSoul(p, u, { color: 0x9fc4ff, ghost: true }),
  libro: (p, u) => drawHolyBook(p, u, { color: 0xb58cff, rite: true }),
  runas: (p, u) => drawRuneCharge(p, u, { radius: 12, color: 0xffc46a }),
  ráfaga: (p, u) => drawGust(p, u, { reach: 50, crimson: false, seed: 1 }),
  dado: (p, u) => drawDiceImpact(p, u, { radius: 30, color: 0xffd75e, face: 6 }),
  láser: (p, u) => drawLaser(p, u, { length: 150, half: 6, color: 0x7fe3ff, seed: 1 }),
  bala: (p, u) => drawBullet(p, u, { color: 0xffb347, slug: false }),
  tajo: (p, u) => drawSwordSweep(p, u, { radius: 40, angle: 0, heat: 0.8 }),
  escudo: (p, u) => drawShieldOrbit(p, u * 3, { charges: 2, slots: 3, next: 0.5, shroud: true }),
  aviso: (p, u) => drawTelegraph(p, u, { radius: 30, color: 0xff3c2e }),
  roca: (p, u) => drawMeteorRock(p, u, { t: 0.5 }),
  sello: (p, u) => drawShrineSeal(p, u, { radius: 40 }),
  orbe_enemigo: (p, u) => drawEnemyOrb(p, u),
  rayo_jefe: (p, u) => drawBossBeam(p, u, { length: 200, half: 8, color: 0xff3c2e, armed: true, u: 1, seed: 3 }),
  columna: (p, u) => drawSurge(p, u, { color: 0xffe08a, power: 3, seed: 8 }),
  furia: (p, u) => drawFury(p, u, { seed: 3 }),
  rayo: (p, u) => drawLightningStrike(p, u, { height: 160, topDx: 6, color: 0xbfe8ff, seed: 9, reach: 24 }),
  vórtice: (p, u) => drawBlackHole(p, u * 2, { radius: 40, color: 0xb58cff, accent: 0xffffff, arms: 3, angle: 0.4, fade: 1, collapse: 0, seed: 5 }),
};

function render(draw: (p: Painter, u: number) => void, u: number) {
  const frame = createFrame(SIZE);
  clearFrame(frame);
  draw(new Painter(frame).place(SIZE / 2, SIZE / 2 + 40), u);
  const bytes = new Uint8ClampedArray(SIZE * SIZE * 4);
  composite(frame, bytes);
  return bytes;
}
const opaque = (b: Uint8ClampedArray) => b.reduce((n, v, i) => n + (i % 4 === 3 && v > 0 ? 1 : 0), 0);

describe.each(Object.entries(EFFECTS))('efecto de pixelfx: %s', (_name, draw) => {
  it('pinta algo a mitad de camino', () => {
    expect(opaque(render(draw, 0.3))).toBeGreaterThan(30);
  });

  it('es determinista: el mismo instante da siempre el mismo dibujo', () => {
    expect(render(draw, 0.45)).toEqual(render(draw, 0.45));
  });
});
