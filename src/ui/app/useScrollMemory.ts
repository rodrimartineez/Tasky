import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/** ¿Es `parent` la pantalla de la que cuelga `child`? (`/` → `/project/x` → `/project/x/phase/y`). */
const isParent = (parent: string, child: string) =>
  parent !== child && (parent === '/' ? child.startsWith('/project/') : child.startsWith(`${parent}/`));

/**
 * Al entrar en una pantalla nueva (proyecto, grupo, fase…) la deja arriba; al volver a la pantalla de la que se
 * venía (atrás del sistema o botón «volver» de la app) recupera el scroll que tenía al salir de ella.
 */
export function useScrollMemory() {
  const { pathname } = useLocation();
  const navType = useNavigationType();
  const positions = useRef(new Map<string, number>());
  const current = useRef(pathname);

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
    const from = current.current;
    current.current = pathname;
    const restore = navType === 'POP' || isParent(pathname, from);
    window.scrollTo(0, restore ? (positions.current.get(pathname) ?? 0) : 0);
  }, [pathname, navType]);
}
