import type { Habit } from '../habits/core/model';
import type { Project, Task } from '../core/model';

/**
 * Textos de las notificaciones. Cada aviso tiene varias formas de decirse; la elegida depende de la clave del aviso
 * (estable durante el día), así no se repite siempre la misma frase y un reintento dice lo mismo.
 */

export interface Message {
  title: string;
  body: string;
}

export interface TaskItem {
  task: Task;
  project: Project;
}

/** FNV-1a de 32 bits: un número estable a partir de un texto. */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const pick = <T>(seed: string, options: T[]): T => options[hash(seed) % options.length];

const quote = (t: Task) => `«${t.title}»`;

/** «A», «B» y «C» · «A», «B» y 2 más. */
function list(items: TaskItem[], max = 2): string {
  const names = items.slice(0, max).map((i) => quote(i.task));
  const rest = items.length - names.length;
  if (rest > 0) return `${names.join(', ')} y ${rest} más`;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

/** Proyectos distintos, en el orden en que aparecen. */
const projectsOf = (items: TaskItem[]) => [...new Map(items.map((i) => [i.project.id, i.project.name])).values()];

// ── Tareas de hoy (mediodía) ────────────────────────────────────────────────────────────────────

export function todayReminder(seed: string, items: TaskItem[], today: string): Message {
  const dueToday = items.filter((i) => i.task.dueDate === today);
  if (items.length === 1) {
    const { task, project } = items[0];
    if (dueToday.length === 1) {
      return pick(seed, [
        { title: `Hoy vence ${quote(task)}`, body: `Es el último día para esta tarea de ${project.name}. Mejor quitártela pronto de encima.` },
        { title: `${project.name}: hoy es el día`, body: `${quote(task)} vence hoy. Un rato ahora y te olvidas.` },
      ]);
    }
    return pick(seed, [
      { title: `Hoy toca: ${task.title}`, body: `${project.name} te está esperando. Un empujón y lo tienes.` },
      { title: `${project.name} te espera`, body: `Recuerda que hoy tienes ${quote(task)}. ¿Le das un rato antes de comer?` },
      { title: 'Tu tarea de hoy', body: `${quote(task)} (${project.name}) está en tu lista de hoy. ¡A por ella!` },
      { title: `¿Empezamos con ${quote(task)}?`, body: `Es lo que tienes para hoy en ${project.name}. Paso a paso.` },
    ]);
  }

  const projects = projectsOf(items);
  const where = projects.length === 1 ? ` de ${projects[0]}` : '';
  const urgent = dueToday.length > 0 ? ` Ojo: ${list(dueToday, 1)} vence hoy.` : '';
  return pick(seed, [
    { title: `Hoy tienes ${items.length} tareas${where}`, body: `${list(items)}.${urgent} Vamos poco a poco.` },
    { title: 'Tu lista de hoy', body: `Te esperan ${list(items)}.${urgent} ¿Por cuál empiezas?` },
    {
      title: projects.length > 1 ? `${projects.slice(0, 2).join(' y ')} te esperan` : `${projects[0]} te espera`,
      body: `Para hoy: ${list(items)}.${urgent}`,
    },
  ]);
}

// ── Tareas de hoy aún pendientes (tarde) ────────────────────────────────────────────────────────

export function eveningReminder(seed: string, pending: TaskItem[], doneToday: number): Message {
  const total = pending.length + doneToday;
  const progress = doneToday > 0 ? `Llevas ${doneToday} de ${total} hechas hoy. ` : '';
  if (pending.length === 1) {
    const { task, project } = pending[0];
    return pick(seed, [
      { title: `¿Se te ha pasado ${quote(task)}?`, body: `${progress}Sigue pendiente para hoy en ${project.name}. Aún estás a tiempo.` },
      { title: `Hey, falta ${quote(task)}`, body: `${progress}Es lo único que te queda de hoy (${project.name}). ¡Ciérralo y a descansar!` },
      { title: `${project.name} sigue esperando`, body: `${progress}${quote(task)} era para hoy. ¿Le dedicas un rato?` },
    ]);
  }
  return pick(seed, [
    { title: `Te quedan ${pending.length} tareas de hoy`, body: `${progress}Faltan ${list(pending)}. Aún puedes cerrar bien el día.` },
    { title: 'Se te han quedado cosas de hoy', body: `${progress}${list(pending)} siguen pendientes. ¿Le das un último empujón?` },
    { title: 'Último empujón del día', body: `${progress}Queda ${list(pending)}. Aunque sea una, ¡ya suma!` },
  ]);
}

// ── Fecha límite mañana ─────────────────────────────────────────────────────────────────────────

export function dueTomorrowReminder(seed: string, items: TaskItem[]): Message {
  if (items.length === 1) {
    const { task, project } = items[0];
    return pick(seed, [
      { title: `Mañana vence ${quote(task)}`, body: `Mañana es el último día (${project.name}). Acuérdate de hacerla hoy y vas sobrado.` },
      { title: `${project.name}: mañana es el límite`, body: `${quote(task)} vence mañana. Si la haces hoy, mañana te lo ahorras.` },
      { title: 'Que no te pille el toro', body: `${quote(task)} de ${project.name} vence mañana. ¿Te pones con ella hoy?` },
    ]);
  }
  return pick(seed, [
    { title: `${items.length} tareas vencen mañana`, body: `${list(items)}. Acuérdate de hacerlas hoy, que mañana es el último día.` },
    { title: 'Mañana es el último día', body: `Para ${list(items)}. Mejor adelantarlas hoy.` },
  ]);
}

// ── Hábitos ─────────────────────────────────────────────────────────────────────────────────────

const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });

/** «vasos» → «vaso» cuando la cantidad es 1 (solo los plurales sencillos; el resto se deja igual). */
function unitFor(unit: string, n: number): string {
  if (n !== 1) return unit;
  if (unit === 'veces') return 'vez';
  return /[ao]s$/i.test(unit) ? unit.slice(0, -1) : unit;
}

/** «3 vasos», o «3 más» si el hábito no tiene unidad. */
const amount = (n: number, unit: string, fallback = '') => (unit ? `${fmt(n)} ${unitFor(unit, n)}` : `${fmt(n)}${fallback}`);

interface HabitContext {
  name: string;
  /** Lo que falta, con unidad. */
  left: string;
  /** Lo que suma un registro, con unidad. */
  step: string;
  done: string;
  target: string;
  when: string;
  started: boolean;
}

type Templates = (c: HabitContext) => Message[];

/** Temas reconocibles por el nombre del hábito, con frases propias. */
const THEMES: { match: RegExp; build: Templates }[] = [
  {
    match: /agua|beber|hidrat|vaso/,
    build: (c) => [
      { title: '💧 ¿Un vasito más?', body: `Te faltan ${c.left} de «${c.name}» ${c.when}. Tu cuerpo te lo agradecerá.` },
      { title: '💧 Hora de hidratarse', body: `Llevas ${c.done} de ${c.target}. Sírvete ${c.step} y apúntalo.` },
      { title: '💧 Un trago de agua', body: `${c.when === 'hoy' ? 'Hoy' : 'Esta semana'} te quedan ${c.left}. ¡Ve a por ese vaso!` },
    ],
  },
  {
    match: /le(e|er|ctura)|libro|pagina/,
    build: (c) => [
      { title: '📖 Un ratito de lectura', body: `Te faltan ${c.left} de «${c.name}» ${c.when}. ¿Unas páginas ahora?` },
      { title: '📖 Tu libro te espera', body: `Llevas ${c.done} de ${c.target}. Busca un rincón tranquilo y a leer.` },
      { title: '📖 Hora de leer', body: `${c.started ? 'Vas bien' : 'Aún no has empezado'}: quedan ${c.left} ${c.when}.` },
    ],
  },
  {
    match: /corr|camin|andar|\bpaso|ejercicio|gym|gimnas|entren|deporte|flexion|abdomin|sentadilla|bici|nadar|yoga|estira/,
    build: (c) => [
      { title: '🏃 Toca moverse', body: `«${c.name}»: te faltan ${c.left} ${c.when}. ¡Vamos, que tú puedes!` },
      { title: '💪 ¿Te pones en marcha?', body: `Llevas ${c.done} de ${c.target}. Un esfuerzo más y cumplido.` },
      { title: `🏃 ${c.name}`, body: `${c.started ? 'Ya has empezado, ahora a rematar' : 'Aún no has empezado'}: quedan ${c.left} ${c.when}.` },
    ],
  },
  {
    match: /medit|respir|mindful|relaj/,
    build: (c) => [
      { title: '🧘 Un momento para ti', body: `«${c.name}»: te faltan ${c.left} ${c.when}. Para un poco y respira.` },
      { title: '🧘 Pausa consciente', body: `Llevas ${c.done} de ${c.target}. Unos minutos de calma te sentarán bien.` },
    ],
  },
  {
    match: /estudi|repas|idioma|ingles|aprend|practic|curso|apuntes|deberes/,
    build: (c) => [
      { title: '📚 Ratito de estudio', body: `«${c.name}»: te faltan ${c.left} ${c.when}. Poco a poco se llega lejos.` },
      { title: '📚 ¿Abrimos los libros?', body: `Llevas ${c.done} de ${c.target}. Un bloque más y lo tienes.` },
    ],
  },
  {
    match: /dorm|acost|cama|sueño/,
    build: (c) => [
      { title: '🌙 Hora de ir pensando en dormir', body: `«${c.name}»: ${c.left} pendientes ${c.when}. Descansar también es cumplir.` },
    ],
  },
  {
    match: /fruta|verdura|comer|comida|cocina|proteina|vitamina|pastilla|medic/,
    build: (c) => [
      { title: `🍎 ${c.name}`, body: `Te faltan ${c.left} ${c.when}. ¿Lo apuntas ya?` },
      { title: '🍎 Un recordatorio rápido', body: `«${c.name}»: llevas ${c.done} de ${c.target}.` },
    ],
  },
];

const GENERIC_BUILD: Templates = (c) => [
  { title: `✨ ${c.name}`, body: `Aún no lo has cumplido ${c.when}: te faltan ${c.left}. ¡Suma ${c.step} ahora!` },
  { title: `¿Qué tal «${c.name}»?`, body: `Llevas ${c.done} de ${c.target} ${c.when}. Un empujón y racha a salvo.` },
  { title: '🔥 Tu racha te necesita', body: `«${c.name}»: quedan ${c.left} ${c.when}. ¡Tú puedes!` },
];

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Recordatorio de un hábito sin cumplir. Positivo: lo que falta, con frases según el tema. Reducción: ánimo para no
 * pasar del límite (solo se avisa mientras no se ha pasado).
 */
export function habitReminder(seed: string, habit: Habit, done: number, target: number): Message {
  const when = habit.period === 'daily' ? 'hoy' : 'esta semana';
  if (habit.kind === 'reduce') {
    const room = target - done;
    if (room <= 0) {
      return pick(seed, [
        { title: `🛡️ ${habit.name}: has llegado al límite`, body: `Ya vas por ${amount(done, habit.unit)} de ${amount(target, habit.unit)} ${when}. Ni uno más y lo cumples.` },
        { title: '🛡️ Aguanta, que lo tienes', body: `«${habit.name}» está justo en el límite ${when}. Resiste un poco más.` },
      ]);
    }
    return pick(seed, [
      { title: `🛡️ ${habit.name}: vas bien`, body: `Llevas ${amount(done, habit.unit)} de un máximo de ${amount(target, habit.unit)} ${when}. Sigue así.` },
      { title: '🛡️ Mantente firme', body: `«${habit.name}»: te queda margen de ${amount(room, habit.unit)} ${when}. Mejor si no lo gastas.` },
    ]);
  }

  const context: HabitContext = {
    name: habit.name,
    left: amount(Math.max(0, target - done), habit.unit, ' más'),
    step: amount(habit.step, habit.unit),
    done: amount(done, habit.unit),
    target: amount(target, habit.unit),
    when,
    started: done > 0,
  };
  const name = normalize(habit.name + ' ' + habit.unit);
  const theme = THEMES.find((t) => t.match.test(name));
  return pick(seed, (theme?.build ?? GENERIC_BUILD)(context));
}
