import { describe, expect, it } from 'vitest';
import { DataError, emptyData, parseData, stripDeleted } from './data';
import { createIdea, createIdeaGroup, deleteIdea, deleteIdeaGroup, GENERAL_IDEAS_ID } from './ideas';
import { createPhase, deletePhase } from './phases';
import { createProjectGroup, deleteProjectGroup } from './projectGroups';
import { createProject, deleteProject } from './projects';
import { createTask, deleteTask } from './tasks';

const NOW = '2026-11-05T10:00:00.000Z';

describe('parseData', () => {
  it('devuelve datos vacíos si no hay nada guardado', () => {
    expect(parseData(null, NOW)).toEqual(emptyData());
  });

  it('acepta datos válidos (ida y vuelta por JSON)', () => {
    const data = createProject(emptyData(), { name: 'A', description: '' }, 'p1', NOW);
    expect(parseData(JSON.parse(JSON.stringify(data)), NOW)).toEqual(data);
  });

  it('rechaza datos dañados o de una versión futura', () => {
    expect(() => parseData({ foo: 1 }, NOW)).toThrow(DataError);
    expect(() => parseData({ schemaVersion: 1, projects: [{ id: 1 }], tasks: [], ideas: [] }, NOW)).toThrow(DataError);
    expect(() => parseData({ ...emptyData(), schemaVersion: 99 }, NOW)).toThrow(DataError);
  });

  it('purga lápidas de más de 30 días y conserva las recientes', () => {
    let data = createProject(emptyData(), { name: 'Viejo', description: '' }, 'old', NOW);
    data = createProject(data, { name: 'Reciente', description: '' }, 'new', NOW);
    data = deleteProject(data, 'old', '2026-09-01T00:00:00.000Z');
    data = deleteProject(data, 'new', '2026-11-01T00:00:00.000Z');
    expect(parseData(data, NOW).projects.map((p) => p.id)).toEqual(['new']);
  });
});

describe('stripDeleted', () => {
  it('quita registros eliminados de las 6 colecciones y conserva los vivos e ideas generales', () => {
    let data = createProject(emptyData(), { name: 'Vivo', description: '' }, 'p-live', NOW);
    data = createProject(data, { name: 'Borrado', description: '' }, 'p-del', NOW);
    data = createProjectGroup(data, 'p-live', { name: 'Grupo vivo', description: '' }, 'pg-live', NOW);
    data = createProjectGroup(data, 'p-live', { name: 'Grupo borrado', description: '' }, 'pg-del', NOW);
    data = createPhase(data, 'p-live', { name: 'Fase viva', description: '' }, 'ph-live', NOW, [], 'pg-live');
    data = createPhase(data, 'p-live', { name: 'Fase borrada', description: '' }, 'ph-del', NOW);
    data = createTask(data, 'p-live', { title: 'Tarea viva', description: '', dueDate: null, phaseId: 'ph-live' }, 't-live', NOW);
    data = createTask(data, 'p-live', { title: 'Tarea borrada', description: '', dueDate: null }, 't-del', NOW);
    data = createIdeaGroup(data, { name: 'Grupo ideas vivo', description: '' }, 'ig-live', NOW);
    data = createIdeaGroup(data, { name: 'Grupo ideas borrado', description: '' }, 'ig-del', NOW);
    data = createIdea(data, 'p-live', { title: 'Idea proyecto viva', description: '' }, 'i-proj-live', NOW);
    data = createIdea(data, 'p-live', { title: 'Idea proyecto borrada', description: '' }, 'i-proj-del', NOW);
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Idea general viva', description: '' }, 'i-gen-live', NOW, 'ig-live');
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Idea general borrada', description: '' }, 'i-gen-del', NOW);

    data = deleteProject(data, 'p-del', NOW);
    data = deleteProjectGroup(data, 'pg-del', NOW);
    data = deletePhase(data, 'ph-del', NOW);
    data = deleteTask(data, 't-del', NOW);
    data = deleteIdeaGroup(data, 'ig-del', NOW);
    data = deleteIdea(data, 'i-proj-del', NOW);
    data = deleteIdea(data, 'i-gen-del', NOW);

    const snapshot = structuredClone(data);
    const cleaned = stripDeleted(data);

    expect(cleaned.projects.map((p) => p.id)).toEqual(['p-live']);
    expect(cleaned.projectGroups.map((g) => g.id)).toEqual(['pg-live']);
    expect(cleaned.phases.map((f) => f.id)).toEqual(['ph-live']);
    expect(cleaned.tasks.map((t) => t.id)).toEqual(['t-live']);
    expect(cleaned.ideaGroups.map((g) => g.id)).toEqual(['ig-live']);
    expect(cleaned.ideas.map((i) => i.id)).toEqual(['i-proj-live', 'i-gen-live']);
    expect(parseData(JSON.parse(JSON.stringify(cleaned)), NOW)).toEqual(cleaned);
    expect(data).toEqual(snapshot);
  });

  it('elimina hijos huérfanos de proyectos borrados y limpia referencias colgantes a padres borrados', () => {
    let data = createProject(emptyData(), { name: 'Vivo', description: '' }, 'p-live', NOW);
    data = createProject(data, { name: 'Borrado', description: '' }, 'p-del', NOW);
    data = createProjectGroup(data, 'p-live', { name: 'Grupo borrado', description: '' }, 'pg-del', NOW);
    data = createProjectGroup(data, 'p-del', { name: 'Grupo huérfano', description: '' }, 'pg-orphan', NOW);
    data = createPhase(data, 'p-live', { name: 'Fase en grupo borrado', description: '' }, 'ph-dangling', NOW, [], 'pg-del');
    data = createPhase(data, 'p-live', { name: 'Fase borrada', description: '' }, 'ph-del', NOW);
    data = createPhase(data, 'p-del', { name: 'Fase huérfana', description: '' }, 'ph-orphan', NOW);
    data = createTask(data, 'p-live', { title: 'Tarea en fase borrada', description: '', dueDate: null, phaseId: 'ph-del' }, 't-phase-del', NOW);
    data = createTask(data, 'p-live', { title: 'Tarea en grupo borrado', description: '', dueDate: null, groupId: 'pg-del' }, 't-group-del', NOW);
    data = createTask(data, 'p-del', { title: 'Tarea huérfana', description: '', dueDate: null }, 't-orphan', NOW);
    data = createIdeaGroup(data, { name: 'Grupo ideas borrado', description: '' }, 'ig-del', NOW);
    data = createIdea(data, 'p-del', { title: 'Idea huérfana', description: '' }, 'i-orphan', NOW);
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Idea general en grupo borrado', description: '' }, 'i-gen-dangling', NOW, 'ig-del');
    data = createIdea(data, 'p-live', { title: 'Idea proyecto con grupo raro', description: '' }, 'i-proj-dangling', NOW);

    // Simula un estado concurrente tras sincronizar: padres con deletedAt y registros hijos aún con deletedAt: null.
    data = {
      ...data,
      projects: data.projects.map((p) => (p.id === 'p-del' ? { ...p, deletedAt: NOW } : p)),
      projectGroups: data.projectGroups.map((g) => (g.id === 'pg-del' ? { ...g, deletedAt: NOW } : g)),
      phases: data.phases.map((f) => (f.id === 'ph-del' ? { ...f, deletedAt: NOW } : f)),
      ideaGroups: data.ideaGroups.map((g) => (g.id === 'ig-del' ? { ...g, deletedAt: NOW } : g)),
      ideas: data.ideas.map((i) => (i.id === 'i-proj-dangling' ? { ...i, groupId: 'ig-del' } : i)),
    };

    const snapshot = structuredClone(data);
    const cleaned = stripDeleted(data);

    expect(cleaned.projects.map((p) => p.id)).toEqual(['p-live']);
    expect(cleaned.projectGroups).toEqual([]);
    expect(cleaned.phases).toHaveLength(1);
    expect(cleaned.phases[0]).toMatchObject({ id: 'ph-dangling', groupId: null });
    expect(cleaned.tasks).toHaveLength(2);
    expect(cleaned.tasks.find((t) => t.id === 't-phase-del')).toMatchObject({ phaseId: null, groupId: null });
    expect(cleaned.tasks.find((t) => t.id === 't-group-del')).toMatchObject({ phaseId: null, groupId: null });
    expect(cleaned.ideaGroups).toEqual([]);
    expect(cleaned.ideas.map((i) => i.id)).toEqual(['i-gen-dangling', 'i-proj-dangling']);
    expect(cleaned.ideas.find((i) => i.id === 'i-gen-dangling')).toMatchObject({ groupId: null });
    expect(cleaned.ideas.find((i) => i.id === 'i-proj-dangling')).toMatchObject({ groupId: null });
    expect(parseData(JSON.parse(JSON.stringify(cleaned)), NOW)).toEqual(cleaned);
    expect(data).toEqual(snapshot);
  });
});
