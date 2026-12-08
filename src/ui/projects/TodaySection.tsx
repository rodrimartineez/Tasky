import type { CSSProperties } from 'react';
import { isDaily, isDoneOn } from '../../core/daily';
import type { LocalDate, Task } from '../../core/model';
import type { TodayGroup } from '../../core/selectors';
import { useTasky } from '../../state/store';
import { DailyBadge } from '../tasks/daily';
import { TaskCheckbox } from '../tasks/TaskCheckbox';
import { TIME_SLOT_INFO } from '../tasks/timeSlot';
import { projectColor } from './projectColor';
import home from './HomePage.module.css';
import styles from './TodaySection.module.css';

/**
 * Tareas abiertas programadas para hoy o que vencen hoy, y las diarias en curso (con su casilla de hoy), por franja
 * horaria. Solo se muestra si hay alguna.
 */
export function TodaySection({ groups, today, onOpen }: { groups: TodayGroup[]; today: LocalDate; onOpen: (task: Task) => void }) {
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);
  const pending = groups.reduce((sum, g) => sum + g.items.filter(({ task }) => !isDoneToday(task, today)).length, 0);

  return (
    <section className={home.section} aria-labelledby="section-today">
      <header className={home.sectionHeader}>
        <span className={`${home.sectionDot} ${home.active}`} />
        <h2 id="section-today" className={home.sectionTitle}>
          Hoy
        </h2>
        <span className={home.sectionCount}>{pending < total ? `${pending}/${total}` : total}</span>
      </header>

      <div className={styles.groups}>
        {groups.map(({ slot, items }) => (
          <div key={slot} className={styles.group}>
            <h3 className={styles.groupTitle}>
              {TIME_SLOT_INFO[slot].icon}
              {TIME_SLOT_INFO[slot].label}
              <span className={styles.groupCount}>{items.filter(({ task }) => !isDoneToday(task, today)).length}</span>
            </h3>
            <ul className={styles.list}>
              {items.map(({ task, project }) => (
                <li
                  key={task.id}
                  className={`${styles.row} ${isDoneToday(task, today) ? styles.doneToday : ''}`}
                  style={{ '--project': projectColor(project.id) } as CSSProperties}
                >
                  {isDaily(task) && <DailyCheck task={task} today={today} />}
                  <button type="button" className={styles.item} onClick={() => onOpen(task)}>
                    {!isDaily(task) && <span className={styles.dot} aria-hidden />}
                    <span className={styles.title}>{task.title}</span>
                    {task.status === 'in_progress' && <span className={styles.progress}>En curso</span>}
                    <DailyBadge task={task} today={today} />
                    <span className={styles.project}>{project.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Una diaria hecha hoy sigue en «Hoy» (para poder desmarcarla), pero ya no cuenta como pendiente. */
const isDoneToday = (task: Task, today: LocalDate) => isDaily(task) && isDoneOn(task, today);

/** Casilla de hoy de una tarea diaria: marcarla suma un día; al llegar al objetivo, la tarea se completa. */
function DailyCheck({ task, today }: { task: Task; today: LocalDate }) {
  const setDailyDay = useTasky((s) => s.setDailyDay);
  const done = isDoneOn(task, today);
  return (
    <TaskCheckbox
      checked={done}
      label={done ? `Desmarcar «${task.title}» de hoy` : `Marcar «${task.title}» como hecha hoy`}
      onToggle={() => setDailyDay(task.id, !done)}
    />
  );
}
