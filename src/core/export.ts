import { findIdeaGroup } from './ideas';
import type { Idea, LocalDate, Phase, ProjectStatus, Task, TaskStatus, TaskyData, TimeSlot, Timestamp } from './model';
import { compareRank } from './rank';
import { findProject, groupIdeas, phaseTasks, projectGroups, projectIdeas } from './selectors';
import { looseTasksIn, phasesIn } from './tasks';

export interface ExportedTask {
  title: string;
  description: string;
  status: TaskStatus;
  dueDate?: LocalDate;
  timeSlot?: TimeSlot;
  scheduledDays?: LocalDate[];
  repeatWeekly?: true;
  daily?: {
    goal: number;
    start: LocalDate;
    done: number;
    log: LocalDate[];
  };
  completedAt?: Timestamp;
}

export interface ExportedIdea {
  title: string;
  description: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ExportedPhase {
  name: string;
  description: string;
  tasks: ExportedTask[];
}

export interface ExportedProjectGroup {
  name: string;
  description: string;
  phases: ExportedPhase[];
  looseTasks: ExportedTask[];
}

export interface ProjectExport {
  type: 'tasky-project';
  exportedAt: Timestamp;
  project: {
    name: string;
    description: string;
    status: ProjectStatus;
    summary: {
      groups: number;
      phases: number;
      tasks: {
        total: number;
        pending: number;
        completed: number;
      };
      ideas: number;
    };
    groups: ExportedProjectGroup[];
    ungroupedPhases: ExportedPhase[];
    looseTasks: ExportedTask[];
    ideas: ExportedIdea[];
  };
}

export interface IdeaGroupExport {
  type: 'tasky-idea-group';
  exportedAt: Timestamp;
  group: {
    name: string;
    description: string;
    ideasCount: number;
    ideas: ExportedIdea[];
  };
}

const byCompletion = (a: Task, b: Task) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '');

function orderTasks(tasks: Task[]): Task[] {
  const open = tasks.filter((t) => t.status !== 'done').sort(compareRank);
  const done = tasks.filter((t) => t.status === 'done').sort(byCompletion);
  return [...open, ...done];
}

function formatTask(t: Task): ExportedTask {
  const task: ExportedTask = {
    title: t.title,
    description: t.description,
    status: t.status,
  };
  if (t.dueDate !== null) task.dueDate = t.dueDate;
  if (t.timeSlot !== 'all_day') task.timeSlot = t.timeSlot;
  if (t.scheduledDays.length > 0) task.scheduledDays = t.scheduledDays;
  if (t.repeatWeekly) task.repeatWeekly = true;
  if (t.dailyGoal !== null && t.dailyStart !== null) {
    task.daily = {
      goal: t.dailyGoal,
      start: t.dailyStart,
      done: t.dailyLog.length,
      log: t.dailyLog,
    };
  }
  if (t.completedAt !== null) task.completedAt = t.completedAt;
  return task;
}

function formatIdea(i: Idea): ExportedIdea {
  return {
    title: i.title,
    description: i.description,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
  };
}

function formatPhase(data: TaskyData, phase: Phase): ExportedPhase {
  const { open, done } = phaseTasks(data, phase.id);
  return {
    name: phase.name,
    description: phase.description,
    tasks: [...open, ...done].map(formatTask),
  };
}

/** Genera un nombre de archivo seguro y legible para la exportación. */
export function exportFileName(prefix: string, name: string, date: LocalDate): string {
  const slug =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/g, '') || 'sin-nombre';
  return `${prefix}-${slug}-${date}.json`;
}

/** Exporta un proyecto vivo en formato jerárquico legible (sin elementos eliminados ni metadatos internos). */
export function buildProjectExport(data: TaskyData, projectId: string, exportedAt: Timestamp): ProjectExport {
  const project = findProject(data, projectId);
  if (!project) throw new Error('El proyecto no existe.');

  const groups: ExportedProjectGroup[] = projectGroups(data, project.id).map((g) => ({
    name: g.name,
    description: g.description,
    phases: phasesIn(data, project.id, g.id).map((f) => formatPhase(data, f)),
    looseTasks: orderTasks(looseTasksIn(data, project.id, g.id)).map(formatTask),
  }));

  const ungroupedPhases = phasesIn(data, project.id, null).map((f) => formatPhase(data, f));
  const looseTasks = orderTasks(looseTasksIn(data, project.id, null)).map(formatTask);
  const ideas = projectIdeas(data, project.id).map(formatIdea);

  const allPhases = [...groups.flatMap((g) => g.phases), ...ungroupedPhases];
  const allTasks = [...allPhases.flatMap((f) => f.tasks), ...groups.flatMap((g) => g.looseTasks), ...looseTasks];
  const completed = allTasks.filter((t) => t.status === 'done').length;

  return {
    type: 'tasky-project',
    exportedAt,
    project: {
      name: project.name,
      description: project.description,
      status: project.status,
      summary: {
        groups: groups.length,
        phases: allPhases.length,
        tasks: {
          total: allTasks.length,
          pending: allTasks.length - completed,
          completed,
        },
        ideas: ideas.length,
      },
      groups,
      ungroupedPhases,
      looseTasks,
      ideas,
    },
  };
}

/** Exporta un grupo de ideas generales vivo con sus ideas vivas (sin elementos eliminados ni metadatos internos). */
export function buildIdeaGroupExport(data: TaskyData, groupId: string, exportedAt: Timestamp): IdeaGroupExport {
  const group = findIdeaGroup(data, groupId);
  if (!group) throw new Error('El grupo de ideas no existe.');

  const ideas = groupIdeas(data, group.id).map(formatIdea);

  return {
    type: 'tasky-idea-group',
    exportedAt,
    group: {
      name: group.name,
      description: group.description,
      ideasCount: ideas.length,
      ideas,
    },
  };
}
