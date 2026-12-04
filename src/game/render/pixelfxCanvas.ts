import { Texture } from 'pixi.js';
import { clearFrame, composite, createFrame } from '../fx/frame';
import { Painter, type Frame } from '../fx/pixelfx/painter.js';

/** Lienzos reutilizables donde se pintan los efectos de pixelfx: cada uno es una textura de Pixi que se vuelve a subir cada fotograma. */
interface Slot {
  size: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  image: ImageData;
  frame: Frame;
  painter: Painter;
  texture: Texture;
}

const STEP = 32;

function createSlot(size: number): Slot {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'nearest';
  const frame = createFrame(size);
  return { size, canvas, ctx, image: ctx.createImageData(size, size), frame, painter: new Painter(frame), texture };
}

export class PixelfxCanvas {
  private slots: Slot[] = [];
  private used = 0;

  /** Empieza un fotograma: los lienzos se piden en orden y se reutilizan. */
  begin() {
    this.used = 0;
  }

  /** Pinta un efecto centrado en un lienzo de al menos `radius`×2 y devuelve su textura (se dibuja con ancla en el centro). */
  paint(radius: number, draw: (p: Painter) => void): Texture {
    const size = Math.ceil((radius * 2) / STEP) * STEP;
    let slot = this.slots[this.used];
    if (!slot || slot.size < size) {
      slot?.texture.destroy(true);
      slot = this.slots[this.used] = createSlot(size);
    }
    this.used += 1;
    clearFrame(slot.frame);
    slot.painter.reset().place(slot.size / 2, slot.size / 2);
    draw(slot.painter);
    composite(slot.frame, slot.image.data);
    slot.ctx.putImageData(slot.image, 0, 0);
    slot.texture.source.update();
    return slot.texture;
  }

  destroy() {
    for (const s of this.slots) s.texture.destroy(true);
    this.slots = [];
  }
}
