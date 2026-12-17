import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast, useToasts } from './Toaster';

describe('Toaster', () => {
  afterEach(() => {
    useToasts.setState({ toasts: [] });
    vi.useRealTimers();
  });

  it('no duplica un aviso ya visible ni reinicia su tiempo en pantalla', () => {
    vi.useFakeTimers();

    toast('Tu huevo aún no se ha abierto.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(2000);
    toast('Tu huevo aún no se ha abierto.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(2000);
    toast('Tu huevo aún no se ha abierto.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(1999);
    expect(useToasts.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(useToasts.getState().toasts).toHaveLength(0);
  });

  it('vuelve a mostrar el aviso una vez que se ha ocultado', () => {
    vi.useFakeTimers();

    toast('Tu huevo aún no se ha abierto.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(1);

    vi.advanceTimersByTime(6000);
    expect(useToasts.getState().toasts).toHaveLength(0);

    toast('Tu huevo aún no se ha abierto.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(1);
  });

  it('permite avisos distintos a la vez sin duplicar ninguno visible', () => {
    vi.useFakeTimers();

    toast('Copia guardada.', 'success');
    toast('Tu huevo aún no se ha abierto.', 'error');
    toast('Copia guardada.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(3);

    toast('Copia guardada.', 'success');
    toast('Tu huevo aún no se ha abierto.', 'error');
    expect(useToasts.getState().toasts).toHaveLength(3);

    vi.advanceTimersByTime(4000);
    expect(useToasts.getState().toasts).toHaveLength(2);

    vi.advanceTimersByTime(2000);
    expect(useToasts.getState().toasts).toHaveLength(0);
  });
});
