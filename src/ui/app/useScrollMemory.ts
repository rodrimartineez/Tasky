import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Al entrar en una pantalla nueva (proyecto, grupo, fase…) la deja arriba; al volver atrás recupera el scroll
 * que tenía esa pantalla cuando se salió de ella.
 */
export function useScrollMemory() {
  const { key } = useLocation();
  const navType = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const current = useRef(key);

  useEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const onScroll = () => positions.current.set(current.current, window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.history.scrollRestoration = previous;
    };
  }, []);

  useLayoutEffect(() => {
    current.current = key;
    window.scrollTo(0, navType === 'POP' ? (positions.current.get(key) ?? 0) : 0);
  }, [key, navType]);
}
