import { useState, type CSSProperties } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Ellipsis, GripVertical, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { LocalDate, Task } from '../../core/model';
import { isDaily, isDoneOn } from '../../core/daily';
import { useTasky } from '../../state/store';
import { Authorship } from '../collab/Authorship';
import { Menu } from '../components/Menu';
import { previewText } from '../components/RichText';
import { SwipeToDelete } from '../components/SwipeToDelete';
import { toast } from '../components/Toaster';
import { useLongPressMenu } from '../components/useLongPressMenu';
import { DailyBadge } from './daily';
import { DueBadge } from './DueBadge';
import { ScheduleBadge } from './schedule';
import { TaskCheckbox } from './TaskCheckbox';
import { TIME_SLOT_INFO } from './timeSlot';
import styles from './TaskItem.module.css';

/** Tocar la tarea abre su detalle; el menú «···» edita o elimina. */
export interface TaskActions {
  onOpen: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

interface TaskItemProps extends TaskActions {
  task: Task;
  today: LocalDate;
}

/** Tiempo para ver el check dibujarse antes de que la tarea pase a «Completadas». */
const COMPLETE_DELAY_MS = 260;

/** Fila de una tarea abierta: se arrastra desde cualquier punto (ratón) o desde el asa (teclado y táctil). */
export function SortableTaskItem({ task, today, ...actions }: TaskItemProps) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: task.id,
  });
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition };
  const { menu, press } = useLongPressMenu();

  return (
    <div ref={setNodeRef} style={style} className={isDragging ? styles.lifted : undefined}>
      <SwipeToDeleteTask task={task}>
        <div
          className={`${styles.row} ${isDragging ? styles.dragging : ''}`}
          onMouseDown={listeners?.onMouseDown as React.MouseEventHandler | undefined}
          {...press}
        >
          <button
            ref={setActivatorNodeRef}
            type="button"
            className={styles.handle}
            aria-label={`Mover «${task.title}»`}
            data-swipe-ignore
            {...attributes}
            {...listeners}
          >
            <GripVertical />
          </button>
          <TaskBody task={task} today={today} menu={menu} {...actions} />
        </div>
      </SwipeToDeleteTask>
    </div>
  );
}

/** Fila de una tarea completada (sin arrastre). */
export function DoneTaskItem({ task, today, ...actions }: TaskItemProps) {
  const { menu, press } = useLongPressMenu();
  return (
    <SwipeToDeleteTask task={task}>
      <div className={`${styles.row} ${styles.done}`} {...press}>
        <span className={styles.handleSpacer} />
        <TaskBody task={task} today={today} menu={menu} {...actions} />
      </div>
    </SwipeToDeleteTask>
  );
}

/** En táctil, deslizar la fila a la izquierda la elimina. */
function SwipeToDeleteTask({ task, children }: { task: Task; children: React.ReactNode }) {
  const deleteTask = useTasky((s) => s.deleteTask);
  return (
    <SwipeToDelete
      label={`Eliminar «${task.title}»`}
      className={styles.swipe}
      onDelete={() => {
        deleteTask(task.id);
        toast('Tarea eliminada.');
      }}
    >
      {children}
    </SwipeToDelete>
  );
}

function TaskBody({ task, today, menu, onOpen, onEdit, onDelete }: TaskItemProps & { menu: ReturnType<typeof useLongPressMenu>['menu'] }) {
  const updateTask = useTasky((s) => s.updateTask);
  const setDailyDay = useTasky((s) => s.setDailyDay);
  const [completing, setCompleting] = useState(false);
  const done = task.status === 'done';
  const inProgress = task.status === 'in_progress';
  // Una tarea diaria se marca por días: la casilla es la de hoy y solo se completa al llegar al objetivo.
  const daily = isDaily(task) && !done;
  const doneToday = daily && isDoneOn(task, today);
  const startsLater = daily && task.dailyStart !== null && task.dailyStart > today;

  const toggleDone = () => {
    if (done) {
      updateTask(task.id, { status: 'todo' });
      return;
    }
    if (daily) {
      if (doneToday || task.dailyLog.length + 1 < task.dailyGoal!) return setDailyDay(task.id, !doneToday);
      setCompleting(true);
      setTimeout(() => setDailyDay(task.id, true), COMPLETE_DELAY_MS);
      return;
    }
    setCompleting(true);
    setTimeout(() => updateTask(task.id, { status: 'done' }), COMPLETE_DELAY_MS);
  };
  const checkLabel = done
    ? `Reabrir «${task.title}»`
    : daily
      ? doneToday
        ? `Desmarcar «${task.title}» de hoy`
        : `Marcar «${task.title}» como hecha hoy`
      : `Completar «${task.title}»`;

  return (
    <>
      <TaskCheckbox
        checked={done || completing || doneToday}
        inProgress={inProgress}
        disabled={startsLater}
        label={startsLater ? `«${task.title}» empieza más adelante` : checkLabel}
        onToggle={toggleDone}
      />
      <button
        type="button"
        className={`${styles.content} ${completing ? styles.completing : ''} ${doneToday ? styles.doneToday : ''}`}
        onClick={() => onOpen(task)}
      >
        <span className={styles.title}>{task.title}</span>
        {task.description && <span className={styles.description}>{previewText(task.description)}</span>}
      </button>
      <span className={styles.meta}>
        <span className={styles.badges}>
          <Authorship record={task} projectId={task.projectId} />
          {inProgress && <span className={styles.progressChip}>En curso</span>}
          {!done && task.timeSlot !== 'all_day' && (
            <span className={styles.slot} title={`Franja: ${TIME_SLOT_INFO[task.timeSlot].label.toLowerCase()}`}>
              {TIME_SLOT_INFO[task.timeSlot].icon}
              <span className={styles.slotLabel}>{TIME_SLOT_INFO[task.timeSlot].label}</span>
            </span>
          )}
          <ScheduleBadge task={task} today={today} muted={done} />
          <DailyBadge task={task} today={today} muted={done} />
          {task.dueDate && <DueBadge due={task.dueDate} today={today} muted={done} />}
        </span>
        <span className={styles.actions}>
          {!done && (
            <button
              type="button"
              className={styles.quickAction}
              title={inProgress ? 'Volver a pendiente' : 'Marcar en curso'}
              aria-label={inProgress ? `Volver «${task.title}» a pendiente` : `Marcar «${task.title}» en curso`}
              onClick={() => updateTask(task.id, { status: inProgress ? 'todo' : 'in_progress' })}
            >
              {inProgress ? <Pause /> : <Play />}
            </button>
          )}
          <Menu
            label={`Acciones de «${task.title}»`}
            trigger={<Ellipsis />}
            triggerClassName={styles.menuTrigger}
            {...menu}
            items={[
              { label: 'Editar', icon: <Pencil />, onSelect: () => onEdit(task) },
              { label: 'Eliminar', icon: <Trash2 />, danger: true, onSelect: () => onDelete(task) },
            ]}
          />
        </span>
      </span>
    </>
  );
}
