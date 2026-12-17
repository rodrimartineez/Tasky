import { FORMS, type EggColor, type FormId } from './forms';
import { PixelCanvas } from './pixel';

/** Sprite de la bestia en las partidas (va en `RunConfig.sprite`). */
export const beastSpriteId = (form: FormId, egg: EggColor) => `beast:${form}:${egg}`;
export const isBeastSprite = (sprite: string) => sprite.startsWith('beast:');

/** Píxeles con los que se dibuja la bestia en partida (por las 96 unidades de diseño), como en la página de la bestia. */
export const BEAST_RES = 128;
/** Tamaño al que se muestra en el mundo: con 26 la cría mide como los personajes (unos 16×20). */
export const BEAST_SIZE = 26;

/** Fotogramas de la carrera (después del de reposo). */
export const RUN_FRAMES = 6;

/**
 * Fotogramas de la bestia en partida, recortados al mismo cuadro: el 0 en reposo y del 1 al `RUN_FRAMES` corriendo
 * (rebote, patas alternas, cola y alas al ritmo). `res`: píxeles por las 96 unidades de diseño.
 */
export function beastFrames(sprite: string, res = BEAST_RES): HTMLCanvasElement[] {
  const [, form, egg] = sprite.split(':') as [string, FormId, EggColor];
  const pc = new PixelCanvas(res, undefined, 16);
  const n = pc.size;
  const runs = [undefined, ...Array.from({ length: RUN_FRAMES }, (_, i) => i / RUN_FRAMES)];
  const shots = runs.map((run) => {
    pc.clear();
    (FORMS[form] ?? FORMS.cria)(pc, 0.4, { egg, poke: Infinity, still: true, run });
    const c = document.createElement('canvas');
    c.width = c.height = n;
    c.getContext('2d')!.drawImage(pc.finish(), 0, 0);
    return c;
  });
  let [x0, y0, x1, y1] = [n, n, 0, 0];
  for (const c of shots) {
    const d = c.getContext('2d')!.getImageData(0, 0, n, n).data;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (d[(y * n + x) * 4 + 3]) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
  }
  return shots.map((c) => {
    const out = document.createElement('canvas');
    out.width = x1 - x0;
    out.height = y1 - y0;
    out.getContext('2d')!.drawImage(c, -x0, -y0);
    return out;
  });
}
