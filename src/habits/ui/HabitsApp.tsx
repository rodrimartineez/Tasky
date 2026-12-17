import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import '@fontsource/pixelify-sans/latin-500.css';
import '@fontsource/pixelify-sans/latin-700.css';
import './theme.css';
import { SpritesPage } from './SpritesPage';
import { BeastLab } from './BeastLab';
import { BeastPage } from './BeastPage';
import { MapPage } from './MapPage';
import { GAME_BUILD } from '../core/release';
import { HabitPage } from './HabitPage';
import { HabitsHome } from './HabitsHome';
import { HabitsLayout } from './HabitsLayout';
import { UpgradesPage } from './UpgradesPage';
import { ProgressPage } from './ProgressPage';

/** Fondo de la cabecera (igual que --hb-header-bg en theme.css). */
const HABITS_HEADER_BG = '#0d0b1a';

/** Entrada del modo Hábitos (se carga en diferido desde ui/app/App.tsx). */
export default function HabitsApp() {
  // Mientras el modo está abierto, toda la página (también diálogos y avisos) usa su identidad visual.
  useEffect(() => {
    document.documentElement.dataset.mode = 'habits';
    // La barra de estado del móvil toma el color de la cabecera de Hábitos (y vuelve al de Proyectos al salir).
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const previous = meta?.content;
    if (meta) meta.content = HABITS_HEADER_BG;
    return () => {
      delete document.documentElement.dataset.mode;
      if (meta && previous) meta.content = previous;
    };
  }, []);

  return (
    <Routes>
      <Route element={<HabitsLayout />}>
        <Route index element={<HabitsHome />} />
        <Route path="mejoras" element={<UpgradesPage />} />
        {/* Antes «Jugar»: ahora se juega desde el mapa y aquí quedan las mejoras. */}
        <Route path="play" element={<Navigate to="/habits/mejoras" replace />} />
        <Route path="progress" element={<ProgressPage />} />
        {/* Antes «Recompensas»: los enlaces antiguos llevan a Progreso. */}
        <Route path="rewards" element={<Navigate to="/habits/progress" replace />} />
        {GAME_BUILD.devTools && <Route path="sprites" element={<SpritesPage />} />}
        <Route path="bestia" element={<BeastPage />} />
        <Route path="bestia-lab" element={<BeastLab />} />
        <Route path="map" element={<MapPage />} />
        <Route path="habit/:habitId" element={<HabitPage />} />
        <Route path="*" element={<Navigate to="/habits" replace />} />
      </Route>
    </Routes>
  );
}
