import { useState, type CSSProperties } from 'react';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Plus } from 'lucide-react';
import { useHabits } from '../state/store';
import { Button } from '../../ui/components/Button';
import { Fab } from '../../ui/components/Fab';
import { useMediaQuery } from '../../ui/components/useMediaQuery';
import { BeastMini } from './BeastMini';
import { HabitCard } from './HabitCard';
import { HabitFormDialog } from './HabitFormDialog';
import { useHabitViews, type HabitView } from './view';
import cardStyles from './HabitCard.module.css';
import styles from './HabitsHome.module.css';

const daysLeftLabel = (n: number) => (n === 0 ? 'se cierra hoy' : n === 1 ? 'queda 1 día' : `quedan ${n} días`);

export function HabitsHome() {
  const views = useHabitViews();
  const [creating, setCreating] = useState(false);
  const isMobile = useMediaQuery('(max-width: 640px)');

  const activeViews = views.filter((v) => v.habit.archivedAt === null);
  const daily = activeViews.filter((v) => v.habit.period === 'daily');
  const weekly = activeViews.filter((v) => v.habit.period === 'weekly');
  const dailyDone = daily.filter((v) => v.met).length;

  return (
    <div className={styles.page}>
      <div className={styles.intro}>
        <div>
          <h1 className={styles.title}>Tus hábitos</h1>
        </div>
        {!isMobile && (
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            Nuevo hábito
          </Button>
        )}
      </div>

      <BeastMini />

      {activeViews.length === 0 ? (
        <div className={styles.empty}>
          <div className={styles.emptyArt} aria-hidden="true">
            <span className={styles.emptyGlow} />
            <svg viewBox="0 0 120 140" className={styles.emptyEgg}>
              <defs>
                <linearGradient id="hb-egg" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#ffe08a" />
                  <stop offset="0.55" stopColor="#ff9f3a" />
                  <stop offset="1" stopColor="#c4502a" />
                </linearGradient>
              </defs>
              <path d="M60 6C36 6 14 58 14 88c0 28 20 46 46 46s46-18 46-46C106 58 84 6 60 6z" fill="url(#hb-egg)" />
              <path d="M18 84l16-12 14 14 12-16 14 14 14-12 14 12" fill="none" stroke="#2a1608" strokeOpacity="0.55" strokeWidth="4" strokeLinejoin="round" />
              <ellipse cx="42" cy="46" rx="9" ry="16" fill="#fff" fillOpacity="0.28" transform="rotate(18 42 46)" />
            </svg>
            <span className={`${styles.spark} ${styles.s1}`} />
            <span className={`${styles.spark} ${styles.s2}`} />
            <span className={`${styles.spark} ${styles.s3}`} />
          </div>
          <p className={styles.emptyTitle}>Tu bestia espera su primer hábito</p>
          <p className={styles.emptyText}>
            Cada hábito cumplido da energía para jugar y ADN para hacer más fuerte a tu bestia. Empieza con uno pequeño: en un minuto
            lo tienes.
          </p>
          <Button variant="primary" icon={<Plus />} onClick={() => setCreating(true)}>
            Crear mi primer hábito
          </Button>
          <ul className={styles.chips} aria-label="Ideas para empezar">
            {['Beber agua', 'Leer 20 min', 'Menos móvil'].map((idea) => (
              <li key={idea}>
                <button type="button" className={styles.chip} onClick={() => setCreating(true)}>
                  {idea}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          {daily.length > 0 && (
            <Section title="Hoy" meta={`${dailyDone}/${daily.length} cumplidos`} views={daily} progress={dailyDone / daily.length} />
          )}
          {weekly.length > 0 && <Section title="Esta semana" meta={daysLeftLabel(weekly[0].daysLeft)} views={weekly} />}
        </>
      )}

      {isMobile && <Fab label="Nuevo hábito" onClick={() => setCreating(true)} />}
      <HabitFormDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

/** Tarjeta de hábito que se puede arrastrar por su asa para reordenarla. */
function SortableHabitCard({ view }: { view: HabitView }) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: view.habit.id });
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition, zIndex: isDragging ? 1 : undefined, position: 'relative' }}>
      <HabitCard
        view={view}
        handle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            className={cardStyles.handle}
            aria-label={`Mover el hábito «${view.habit.name}»`}
            {...attributes}
            {...listeners}
          >
            <GripVertical />
          </button>
        }
      />
    </div>
  );
}

function Section({ title, meta, views, progress }: { title: string; meta: string; views: HabitView[]; progress?: number }) {
  const reorder = useHabits((s) => s.reorderHabits);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const ids = views.map((v) => v.habit.id);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    reorder(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id))));
  };

  return (
    <section className={styles.section}>
      <header className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle}>{title}</h2>
        <span className={styles.sectionMeta}>{meta}</span>
        {progress !== undefined && (
          <span className={`${styles.sectionBar} ${progress >= 1 ? styles.sectionDone : ''}`} style={{ '--p': progress } as CSSProperties} aria-hidden="true">
            <span />
          </span>
        )}
      </header>
      <div className={styles.list}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {views.map((v) => (
              <SortableHabitCard key={v.habit.id} view={v} />
            ))}
          </SortableContext>
        </DndContext>
      </div>
    </section>
  );
}
