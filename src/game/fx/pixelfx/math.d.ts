export const TAU: number;
export const clamp: (x: number, a?: number, b?: number) => number;
export const smooth: (e0: number, e1: number, x: number) => number;
export const ease: Record<'outCubic' | 'outQuad' | 'inQuad', (t: number) => number>;
export function rand(...ns: number[]): number;
export function noise2(x: number, y: number, seed?: number): number;
