import { Texture } from 'pixi.js';
import { clearFrame, composite, createFrame } from '../fx/frame';
import { Painter, type Frame } from '../fx/pixelfx/painter.js';

/** Lienzos reutilizables donde se pintan los efectos de pixelfx: cada uno es una textura de Pixi que se vuelve a subir cada fotograma. */
interface Slot {
  w: number;
  h: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  image: ImageData;
  frame: Frame;
  painter: Painter;
  texture: Texture;
}

/** Textura pintada y el ancla (0–1) donde queda el origen del efecto. */
export interface Painted {
  texture: Texture;
  anchorX: number;
  anchorY: number;
}

const STEP = 16;
/** Máximo de dibujos guardados con `bake` (al llenarse se vacía y se vuelve a pintar lo que haga falta). */
const BAKE_LIMIT = 400;

function createSlot(w: number, h: number): Slot {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  const frame = createFrame(w, h);
  return { w, h, canvas, ctx, image: ctx.createImageData(w, h), frame, painter: new Painter(frame), texture };
}

const round = (n: number) => Math.ceil(n / STEP) * STEP;

export class PixelfxCanvas {
  private slots: Slot[] = [];
  private used = 0;
  private baked = new Map<string, { slot: Slot; painted: Painted }>();

  /** Empieza un fotograma: los lienzos se piden en orden y se reutilizan. */
  begin() {
    this.used = 0;
  }

  /**
   * Pinta un efecto en un lienzo de al menos `width`×`height`, con su origen en (`ax`, `ay`) y, si `flip`, reflejado
   * en horizontal (deja sitio a ambos lados del origen). Un lienzo solo crece (nunca se vuelve a crear a menos tamaño), así que conviene un `PixelfxCanvas` por efecto.
   */
  paint(width: number, height: number, ax: number, ay: number, draw: (p: Painter) => void, flip = false): Painted {
    let slot = this.slots[this.used];
    if (!slot || slot.w < width || slot.h < height) {
      slot?.texture.destroy(true);
      slot = this.slots[this.used] = createSlot(round(Math.max(width, slot?.w ?? 0)), round(Math.max(height, slot?.h ?? 0)));
    }
    this.used += 1;
    clearFrame(slot.frame);
    slot.painter.reset().place(ax, ay, flip);
    draw(slot.painter);
    composite(slot.frame, slot.image.data);
    slot.ctx.putImageData(slot.image, 0, 0);
    slot.texture.source.update();
    return { texture: slot.texture, anchorX: ax / slot.w, anchorY: ay / slot.h };
  }

  /**
   * Como `paint`, pero el resultado se guarda con su `key` y se reutiliza: para efectos que se repiten muchas veces (explosiones),
   * que así se pintan una sola vez en lugar de en cada fotograma.
   */
  bake(key: string, width: number, height: number, ax: number, ay: number, draw: (p: Painter) => void): Painted {
    const hit = this.baked.get(key);
    if (hit) {
      // Se marca como usado el último: al llenarse, se descartan solo los más antiguos.
      this.baked.delete(key);
      this.baked.set(key, hit);
      return hit.painted;
    }
    if (this.baked.size >= BAKE_LIMIT) {
      let drop = BAKE_LIMIT >> 2;
      for (const [k, b] of this.baked) {
        if (drop-- <= 0) break;
        b.slot.texture.destroy(true);
        this.baked.delete(k);
      }
    }
    const slot = createSlot(round(width), round(height));
    slot.painter.reset().place(ax, ay);
    draw(slot.painter);
    composite(slot.frame, slot.image.data);
    slot.ctx.putImageData(slot.image, 0, 0);
    slot.texture.source.update();
    const painted = { texture: slot.texture, anchorX: ax / slot.w, anchorY: ay / slot.h };
    this.baked.set(key, { slot, painted });
    return painted;
  }

  destroy() {
    for (const s of this.slots) s.texture.destroy(true);
    for (const b of this.baked.values()) b.slot.texture.destroy(true);
    this.slots = [];
    this.baked.clear();
  }
}
