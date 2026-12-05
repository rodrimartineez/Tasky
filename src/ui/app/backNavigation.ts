import { useCallback, useLayoutEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Ruta de cada entrada del historial, por su índice (react-router lo guarda en `history.state.idx`).
 * Permite saber si la entrada anterior es la pantalla a la que lleva «volver».
 */
const paths: string[] = [];

const currentIndex = (): number => (window.history.state?.idx as number | undefined) ?? 0;

/** Registra la ruta de cada entrada. Va una vez, dentro del enrutador. */
export function HistoryTracker() {
  const { pathname, key } = useLocation();
  useLayoutEffect(() => {
    const idx = currentIndex();
    paths.length = idx;
    paths[idx] = pathname;
  }, [pathname, key]);
  return null;
}

/**
 * «Volver» de la app (enlace superior, Esc): si la entrada anterior es `to`, retrocede en el historial, así el
 * atrás del sistema no vuelve a la pantalla que se acaba de dejar; si no, reemplaza la actual por `to`.
 */
export function useGoBack() {
  const navigate = useNavigate();
  return useCallback(
    (to: string) => {
      const idx = currentIndex();
      if (idx > 0 && paths[idx - 1] === to) navigate(-1);
      else navigate(to, { replace: true });
    },
    [navigate],
  );
}
