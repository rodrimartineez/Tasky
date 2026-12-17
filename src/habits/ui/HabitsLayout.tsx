import { useEffect, useLayoutEffect } from 'react';
import { NavLink, useLocation, useOutlet } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChartColumn, Dna, Egg, ListChecks, Map, TriangleAlert } from 'lucide-react';
import { TopBar } from '../../ui/app/TopBar';
import { toast, Toaster } from '../../ui/components/Toaster';
import { UPGRADES } from '../../game/content/upgrades';
import { GAME_BUILD } from '../core/release';
import { useEconomy, useHabits } from '../state/store';
import { useHabitsSync } from '../state/sync';
import { DevMenu } from './DevMenu';
import { PointsBadge } from './PointsBadge';
import styles from './HabitsLayout.module.css';

/** Pestañas de La Bestia (docs/ROADMAP_JUEGO.md). Mejoras, Logros y Catálogo siguen en sus rutas hasta que se retiren. */
const TABS = [
  { to: '/habits', label: 'Hoy', icon: <ListChecks />, end: true },
  { to: '/habits/bestia', label: 'Bestia', icon: <Egg />, end: false },
  { to: '/habits/map', label: 'Mapa', icon: <Map />, end: false },
  { to: '/habits/mejoras', label: 'Mejoras', icon: <Dna />, end: false },
  { to: '/habits/progress', label: 'Progreso', icon: <ChartColumn />, end: false },
];

const SEEN_KEY = 'tasky-habits-seen-dna';

/**
 * Aviso de ADN nuevo: al volver a la app (o al cumplir hábitos) dice cuánto ADN se ha ganado y si ya alcanza para
 * hacer más fuerte a la bestia. Lo ya avisado se recuerda en este dispositivo.
 */
function useDnaNotice(ready: boolean, earned: number, dna: number, upgrades: Record<string, number>) {
  useEffect(() => {
    if (!ready) return;
    let seen: number | null;
    try {
      const stored = localStorage.getItem(SEEN_KEY);
      seen = stored === null ? null : Number(stored);
      localStorage.setItem(SEEN_KEY, String(earned));
    } catch {
      return;
    }
    // La primera vez solo se toma la referencia; si el saldo baja (otro perfil, datos borrados) también.
    if (seen === null || !Number.isFinite(seen) || earned <= seen) return;
    const affordable = UPGRADES.filter((u) => u.cost((upgrades[u.id] ?? 0) + 1) <= dna).map((u) => u.name);
    const gained = earned - seen;
    toast(
      `+${gained} de ADN por tus hábitos.` +
        (affordable.length > 0 ? ` Ya puedes mejorar ${affordable.slice(0, 2).join(' o ')}.` : ''),
    );
  }, [ready, earned, dna, upgrades]);
}

export function HabitsLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const status = useHabits((s) => s.status);
  const loadError = useHabits((s) => s.loadError);
  const saveError = useHabits((s) => s.saveError);
  const economy = useEconomy();
  const syncError = useHabitsSync((s) => s.error);
  // Bestia usa el mismo flujo normal que Hoy, Mejoras y Progreso, a todo lo ancho y sin márgenes.
  // Mapa ocupa el alto de la pantalla sin márgenes ni scroll del documento.
  const isBeast = location.pathname === '/habits/bestia';
  const isMap = location.pathname === '/habits/map';
  const shellClass = `${styles.shell}${isBeast ? ` ${styles.bleed}` : isMap ? ` ${styles.immersive}` : ''}`;
  const demo = useHabits((s) => s.demo);
  useDnaNotice(status === 'ready' && !demo && !economy.testMode, economy.dnaEarned, economy.dna, economy.upgrades);
  // Hábitos vive fuera de AppLayout (sin useScrollMemory): cada pantalla nueva empieza arriba del todo.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className={shellClass}>
      <header className={styles.header}>
        <TopBar
          extra={
            <>
              <PointsBadge value={economy.energy} currency="energy" />
              <PointsBadge value={economy.dna} currency="dna" />
              {GAME_BUILD.devTools && <DevMenu />}
            </>
          }
        />
        <nav className={styles.tabs} aria-label="Secciones de Hábitos">
          <div className={styles.tabsInner}>
            {TABS.map((t) => (
              <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `${styles.tab} ${isActive ? styles.tabActive : ''}`}>
                {t.icon}
                {t.label}
              </NavLink>
            ))}
          </div>
        </nav>
      </header>

      {saveError && (
        <div className={styles.banner} role="alert">
          <TriangleAlert /> {saveError} Se reintentará con el próximo cambio.
        </div>
      )}
      {syncError && syncError !== 'Sin conexión.' && (
        <div className={styles.banner} role="status">
          <TriangleAlert /> No se pudieron sincronizar los hábitos ({syncError}). Siguen guardados en este dispositivo.
        </div>
      )}

      <main className={styles.main}>
        {status === 'error' ? (
          <p className={styles.loadError} role="alert">
            <TriangleAlert /> {loadError} Tus datos no se han modificado.
          </p>
        ) : (
          status === 'ready' && (
            <motion.div
              key={location.pathname}
              className={styles.view}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {outlet}
            </motion.div>
          )
        )}
      </main>
      <Toaster />
    </div>
  );
}
