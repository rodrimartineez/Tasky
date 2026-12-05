import { lazy, Suspense, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AnimatePresence, MotionConfig } from 'motion/react';
import { useTasky } from '../../state/store';
import { useSync } from '../../state/sync';
import { ConsentPage } from '../sync/ConsentPage';
import { LoginPage } from '../sync/LoginPage';
import { PasswordPage } from '../sync/PasswordPage';
import { AppLayout } from './AppLayout';
import { HistoryTracker } from './backNavigation';
import { LoadError } from './LoadError';
import { Splash } from './Splash';
import { HomePage } from '../projects/HomePage';
import { ProjectPage } from '../projects/ProjectPage';
import { IdeasPage } from '../ideas/IdeasPage';

/** Modo Hábitos: se descarga solo al entrar en él (Proyectos no carga nada del juego). */
const HabitsApp = lazy(() => import('../../habits/ui/HabitsApp'));

/** Autorización OAuth de asistentes (Claude): ruta real, fuera del enrutado por # de la app. */
const isConsentRoute = () => window.location.pathname.replace(/\/$/, '') === '/oauth/consent';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function App() {
  const status = useTasky((s) => s.status);
  const requireAuth = useSync((s) => s.requireAuth);
  const syncStatus = useSync((s) => s.status);
  const mustChangePassword = useSync((s) => s.mustChangePassword);
  // Web: sin sesión no se muestra ningún dato (ni mientras se comprueba la sesión).
  // Con contraseña provisional tampoco (en ningún modo): hasta cambiarla solo se ve la pantalla de cambio.
  const locked = (requireAuth && (syncStatus === 'checking' || syncStatus === 'signed_out')) || mustChangePassword;
  const [splash, setSplash] = useState(() => !prefersReducedMotion());

  return (
    <MotionConfig reducedMotion="user">
      {requireAuth && syncStatus === 'signed_out' && <LoginPage />}
      {mustChangePassword && <PasswordPage />}
      {!locked && status === 'ready' && isConsentRoute() && (
        <ConsentPage authorizationId={new URLSearchParams(window.location.search).get('authorization_id')} />
      )}
      {!locked && status === 'ready' && !isConsentRoute() && (
        <HashRouter>
          <HistoryTracker />
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<HomePage />} />
              <Route path="ideas" element={<IdeasPage />} />
              <Route path="ideas/:groupId" element={<IdeasPage />} />
              <Route path="project/:projectId" element={<ProjectPage />} />
              <Route path="project/:projectId/phase/:phaseId" element={<ProjectPage />} />
              <Route path="project/:projectId/group/:groupId" element={<ProjectPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
            <Route
              path="habits/*"
              element={
                <Suspense fallback={null}>
                  <HabitsApp />
                </Suspense>
              }
            />
          </Routes>
        </HashRouter>
      )}
      {!locked && status === 'error' && <LoadError />}
      <AnimatePresence>{splash && <Splash onDone={() => setSplash(false)} />}</AnimatePresence>
    </MotionConfig>
  );
}
