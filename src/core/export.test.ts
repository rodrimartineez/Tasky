import { describe, expect, it } from 'vitest';
import { emptyData } from './data';
import { buildIdeaGroupExport, buildProjectExport, exportFileName } from './export';
import { createIdea, createIdeaGroup, deleteIdea, deleteIdeaGroup, GENERAL_IDEAS_ID } from './ideas';
import { createPhase, deletePhase } from './phases';
import { createProjectGroup, deleteProjectGroup } from './projectGroups';
import { createProject, deleteProject } from './projects';
import { createTask, deleteTask, setDailyDay, updateTask } from './tasks';

const NOW = '2026-12-19T10:00:00.000Z';
const LATER = '2026-12-19T12:00:00.000Z';

describe('exportFileName', () => {
  it('genera nombres seguros quitando acentos, signos y mayúsculas', () => {
    expect(exportFileName('tasky-proyecto', 'Diseño Web / UI & UX: Año 2026!', '2026-12-19')).toBe(
      'tasky-proyecto-diseno-web-ui-ux-ano-2026-2026-12-19.json',
    );
    expect(exportFileName('tasky-ideas', '!!! / ???', '2026-12-19')).toBe('tasky-ideas-sin-nombre-2026-12-19.json');
  });
});

describe('buildProjectExport', () => {
  it('exporta jerarquía completa y limpia del proyecto sin elementos eliminados ni ajenos', () => {
    let data = createProject(emptyData(), { name: 'Universidad', description: 'Curso 2026', status: 'active' }, 'p1', NOW);
    data = createProject(data, { name: 'Otro proyecto', description: '' }, 'p2', NOW);
    data = createProject(data, { name: 'Borrado', description: '' }, 'p-del', NOW);

    data = createProjectGroup(data, 'p1', { name: 'Cálculo', description: 'Asignatura troncal' }, 'g1', NOW);
    data = createProjectGroup(data, 'p1', { name: 'Grupo borrado', description: '' }, 'g-del', NOW);

    data = createPhase(data, 'p1', { name: 'Tema 1', description: 'Límites' }, 'f1', NOW, [], 'g1');
    data = createPhase(data, 'p1', { name: 'Fase suelta', description: 'Logística' }, 'f2', NOW);
    data = createPhase(data, 'p1', { name: 'Fase borrada', description: '' }, 'f-del', NOW);

    // Tarea en fase de grupo, abierta con programación semanal.
    data = createTask(
      data,
      'p1',
      {
        title: 'Estudiar apuntes',
        description: 'Capítulos 1-2',
        dueDate: '2026-12-25',
        timeSlot: 'morning',
        scheduledDays: ['2026-12-20', '2026-12-22'],
        repeatWeekly: true,
        phaseId: 'f1',
      },
      't1',
      NOW,
    );
    // Tarea suelta en grupo, diaria con progreso.
    data = createTask(
      data,
      'p1',
      { title: 'Ejercicios diarios', description: '15 min', dueDate: null, dailyGoal: 5, dailyStart: '2026-12-18', groupId: 'g1' },
      't2',
      NOW,
    );
    data = setDailyDay(data, 't2', '2026-12-18', true, '2026-12-19', NOW);
    // Tarea en fase suelta, completada.
    data = createTask(data, 'p1', { title: 'Comprar libro', description: '', dueDate: null, phaseId: 'f2' }, 't3', NOW);
    data = updateTask(data, 't3', { status: 'done' }, LATER);
    // Tarea suelta en primer nivel, en curso.
    data = createTask(data, 'p1', { title: 'Revisar calendario', description: 'Fechas clave', dueDate: '2026-12-21' }, 't4', NOW);
    data = updateTask(data, 't4', { status: 'in_progress' }, NOW);
    // Tarea eliminada y tarea de otro proyecto.
    data = createTask(data, 'p1', { title: 'Tarea borrada', description: '', dueDate: null, phaseId: 'f1' }, 't-del', NOW);
    data = createTask(data, 'p2', { title: 'Ajena', description: '', dueDate: null }, 't-other', NOW);

    // Ideas del proyecto, borrada, de otro proyecto y general.
    data = createIdea(data, 'p1', { title: 'Usar tarjetas', description: 'Repaso activo' }, 'i1', NOW);
    data = createIdea(data, 'p1', { title: 'Idea borrada', description: '' }, 'i-del', NOW);
    data = createIdea(data, 'p2', { title: 'Idea ajena', description: '' }, 'i-other', NOW);
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Idea general', description: '' }, 'i-gen', NOW);

    data = deleteProject(data, 'p-del', LATER);
    data = deleteProjectGroup(data, 'g-del', LATER);
    data = deletePhase(data, 'f-del', LATER);
    data = deleteTask(data, 't-del', LATER);
    data = deleteIdea(data, 'i-del', LATER);

    const exported = buildProjectExport(data, 'p1', LATER);

    expect(exported).toEqual({
      type: 'tasky-project',
      exportedAt: LATER,
      project: {
        name: 'Universidad',
        description: 'Curso 2026',
        status: 'active',
        summary: {
          groups: 1,
          phases: 2,
          tasks: { total: 4, pending: 3, completed: 1 },
          ideas: 1,
        },
        groups: [
          {
            name: 'Cálculo',
            description: 'Asignatura troncal',
            phases: [
              {
                name: 'Tema 1',
                description: 'Límites',
                tasks: [
                  {
                    title: 'Estudiar apuntes',
                    description: 'Capítulos 1-2',
                    status: 'todo',
                    dueDate: '2026-12-25',
                    timeSlot: 'morning',
                    scheduledDays: ['2026-12-20', '2026-12-22'],
                    repeatWeekly: true,
                  },
                ],
              },
            ],
            looseTasks: [
              {
                title: 'Ejercicios diarios',
                description: '15 min',
                status: 'todo',
                daily: {
                  goal: 5,
                  start: '2026-12-18',
                  done: 1,
                  log: ['2026-12-18'],
                },
              },
            ],
          },
        ],
        ungroupedPhases: [
          {
            name: 'Fase suelta',
            description: 'Logística',
            tasks: [
              {
                title: 'Comprar libro',
                description: '',
                status: 'done',
                completedAt: LATER,
              },
            ],
          },
        ],
        looseTasks: [
          {
            title: 'Revisar calendario',
            description: 'Fechas clave',
            status: 'in_progress',
            dueDate: '2026-12-21',
          },
        ],
        ideas: [
          {
            title: 'Usar tarjetas',
            description: 'Repaso activo',
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      },
    });
  });

  it('lanza error si el proyecto no existe o está eliminado', () => {
    const data = deleteProject(createProject(emptyData(), { name: 'A', description: '' }, 'p1', NOW), 'p1', LATER);
    expect(() => buildProjectExport(data, 'p1', LATER)).toThrow('El proyecto no existe.');
    expect(() => buildProjectExport(data, 'missing', LATER)).toThrow('El proyecto no existe.');
  });
});

describe('buildIdeaGroupExport', () => {
  it('exporta nombre, descripción e ideas vivas del grupo sin eliminadas ni de otros grupos', () => {
    let data = createIdeaGroup(emptyData(), { name: 'Apps', description: 'Ideas de productos' }, 'ig1', NOW);
    data = createIdeaGroup(data, { name: 'Otro', description: '' }, 'ig2', NOW);
    data = createIdeaGroup(data, { name: 'Borrado', description: '' }, 'ig-del', NOW);

    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Primera', description: 'Desc 1' }, 'i1', NOW, 'ig1');
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Segunda', description: 'Desc 2' }, 'i2', LATER, 'ig1');
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Borrada', description: '' }, 'i-del', NOW, 'ig1');
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'De otro grupo', description: '' }, 'i-other', NOW, 'ig2');
    data = createIdea(data, GENERAL_IDEAS_ID, { title: 'Suelta', description: '' }, 'i-loose', NOW);

    data = deleteIdea(data, 'i-del', LATER);
    data = deleteIdeaGroup(data, 'ig-del', LATER);

    expect(buildIdeaGroupExport(data, 'ig1', LATER)).toEqual({
      type: 'tasky-idea-group',
      exportedAt: LATER,
      group: {
        name: 'Apps',
        description: 'Ideas de productos',
        ideasCount: 2,
        ideas: [
          { title: 'Segunda', description: 'Desc 2', createdAt: LATER, updatedAt: LATER },
          { title: 'Primera', description: 'Desc 1', createdAt: NOW, updatedAt: NOW },
        ],
      },
    });
  });

  it('lanza error si el grupo de ideas no existe o está eliminado', () => {
    const data = deleteIdeaGroup(createIdeaGroup(emptyData(), { name: 'A', description: '' }, 'ig1', NOW), 'ig1', LATER);
    expect(() => buildIdeaGroupExport(data, 'ig1', LATER)).toThrow('El grupo de ideas no existe.');
    expect(() => buildIdeaGroupExport(data, 'missing', LATER)).toThrow('El grupo de ideas no existe.');
  });
});
