import { describe, expect, it } from 'vitest';
import { createProject, deleteProject } from '../core/projects';
import { emptyData } from '../core/data';
import { createPhase } from '../core/phases';
import { noRecords, type SyncRecords } from '../core/sync';
import { createTaskyService, ToolError, type TaskyRepository } from './service';

/** Repositorio en memoria con la regla del servidor: una versión más antigua no sustituye a la guardada. */
function memoryRepo(initial: SyncRecords) {
  const state: SyncRecords = structuredClone(initial);
  const saves: SyncRecords[] = [];
  const repo: TaskyRepository = {
    load: async () => structuredClone(state),
    async save(records) {
      saves.push(records);
      const newer = noRecords();
      for (const table of ['projects', 'projectGroups', 'phases', 'tasks', 'ideas', 'ideaGroups'] as const) {
        const list = state[table] as { id: string; updatedAt: string }[];
        for (const rec of records[table] as { id: string; updatedAt: string }[]) {
          const i = list.findIndex((r) => r.id === rec.id);
          if (i === -1) list.push(rec);
          else if (rec.updatedAt > list[i].updatedAt) list[i] = rec;
          else (newer[table] as unknown[]).push(list[i]);
        }
      }
      return newer;
    },
  };
  return { repo, state, saves };
}

const T0 = '2026-11-01T10:00:00.000Z';
let tick = 0;
let ids = 0;
const env = {
  now: () => new Date(Date.UTC(2026, 10, 6, 10) + ++tick * 1000).toISOString(),
  today: () => '2026-11-06',
  newId: () => `id-${++ids}`,
};

function setup() {
  let d = createProject(emptyData(), { name: 'Wynot', description: 'App de fotos' }, 'wynot', T0);
  d = createProject(d, { name: 'Deep Lake', description: '' }, 'deep', T0);
  d = createProject(d, { name: 'Borrado', description: '' }, 'gone', T0);
  d = deleteProject(d, 'gone', T0);
  const mem = memoryRepo({ projects: d.projects, projectGroups: d.projectGroups, phases: d.phases, tasks: d.tasks, ideas: d.ideas, ideaGroups: d.ideaGroups });
  return { ...mem, service: createTaskyService(mem.repo, env) };
}

describe('servicio MCP', () => {
  it('muestra las fases y mueve las tareas dentro de su fase', async () => {
    const { service, state } = setup();
    await service.createTasks('wynot', [{ title: 'Uno' }, { title: 'Dos' }, { title: 'Tres' }]);
    const [uno, dos, tres] = state.tasks.map((t) => t.id);
    const withPhase = createPhase({ ...emptyData(), ...state }, 'wynot', { name: 'Diseño', description: '' }, 'fase', T0, [dos, tres]);
    state.phases = withPhase.phases;
    state.tasks = withPhase.tasks;

    const project = await service.getProject('wynot');
    expect(project.phases.map((f) => [f.id, f.name, f.tasks.map((t) => t.title)])).toEqual([['fase', 'Diseño', ['Dos', 'Tres']]]);
    expect(project.open_tasks.map((t) => [t.title, t.phase])).toEqual([
      ['Uno', null],
      ['Dos', 'Diseño'],
      ['Tres', 'Diseño'],
    ]);
    const moved = await service.moveTask(tres, 1);
    expect(moved.open_tasks).toEqual(['Uno', 'Tres', 'Dos']);
    expect((await service.moveTask(uno, 3)).open_tasks).toEqual(['Uno', 'Tres', 'Dos']);
  });

  it('lista proyectos vivos con sus contadores', async () => {
    const { service } = setup();
    const { projects } = await service.getProjects();
    expect(projects.map((p) => p.name).sort()).toEqual(['Deep Lake', 'Wynot']);
    expect(projects[0]).toMatchObject({ status: 'activo', pending_tasks: 0, ideas: 0 });
  });

  it('busca por nombre sin distinguir mayúsculas ni acentos, y avisa si no está seguro', async () => {
    const { service } = setup();
    expect(await service.getProjectByName('wynot')).toMatchObject({ certain: true, matches: [{ id: 'wynot', score: 1 }] });
    expect((await service.getProjectByName('deep')).matches[0]).toMatchObject({ id: 'deep' });
    const none = await service.getProjectByName('Proyecto inexistente');
    expect(none).toMatchObject({ certain: false, matches: [] });
    expect(none.all_projects?.sort()).toEqual(['Deep Lake', 'Wynot']);
    expect((await service.getProjectByName('Borrado')).matches).toEqual([]);
  });

  it('crea tareas e ideas con la lógica de core y guarda solo lo nuevo', async () => {
    const { service, state, saves } = setup();
    const { created } = await service.createTask('wynot', { title: '  Implementar compresión de fotos ', description: 'Reducir peso' });
    expect(created).toMatchObject({
      project: 'Wynot',
      title: 'Implementar compresión de fotos',
      status: 'todo',
      due_date: null,
      time_slot: 'all_day',
    });
    await service.createIdea('wynot', { title: 'Investigar formatos de imagen' });
    expect(state.tasks).toHaveLength(1);
    expect(state.ideas).toHaveLength(1);
    expect(saves.map((s) => s.tasks.length + s.ideas.length + s.projects.length)).toEqual([1, 1]);
  });

  it('nunca crea en un proyecto inexistente o borrado', async () => {
    const { service, state } = setup();
    await expect(service.createTask('inventado', { title: 'X' })).rejects.toBeInstanceOf(ToolError);
    await expect(service.createIdea('gone', { title: 'X' })).rejects.toThrow(/No existe ningún proyecto/);
    await expect(service.createTask('wynot', { title: '   ' })).rejects.toThrow(/obligatorio/);
    expect(state.tasks).toHaveLength(0);
  });

  it('actualiza, completa y elimina tareas (borrado lógico)', async () => {
    const { service, state } = setup();
    const a = (await service.createTask('wynot', { title: 'A' })).created!.id;
    const b = (await service.createTask('wynot', { title: 'B', dueDate: '2026-11-10' })).created!.id;
    await service.updateTask(a, { title: 'A2', dueDate: '2026-11-01', timeSlot: 'afternoon' });
    expect((await service.getTasks('wynot', 'open')).tasks[0]).toMatchObject({ title: 'A2', time_slot: 'afternoon' });
    expect((await service.getProjects()).projects.find((p) => p.id === 'wynot')).toMatchObject({
      pending_tasks: 2,
      overdue_tasks: 1,
      next_due_date: '2026-11-01',
      next_task: 'A2',
    });

    const done = await service.completeTask(a);
    expect(done.updated).toMatchObject({ status: 'done' });
    expect(done.updated.completed_at).not.toBeNull();
    expect((await service.getTasks('wynot', 'open')).tasks.map((t) => t.title)).toEqual(['B']);
    expect((await service.getTasks(undefined, 'all')).tasks.map((t) => t.title)).toEqual(['B', 'A2']);

    await service.deleteTask(b);
    expect(state.tasks.find((t) => t.id === b)?.deletedAt).not.toBeNull();
    await expect(service.updateTask(b, { title: 'Z' })).rejects.toThrow(/No existe ninguna tarea/);
  });

  it('edita y elimina ideas conservando lo que no se cambia', async () => {
    const { service } = setup();
    const id = (await service.createIdea('deep', { title: 'Idea', description: 'Detalle' })).created!.id;
    expect((await service.updateIdea(id, { title: 'Idea mejor' })).updated).toMatchObject({ title: 'Idea mejor', description: 'Detalle' });
    expect((await service.getIdeas('deep')).ideas).toHaveLength(1);
    await service.deleteIdea(id);
    expect((await service.getIdeas(undefined)).ideas).toHaveLength(0);
  });

  it('guarda ideas generales sin proyecto y las lista aparte o junto a las demás', async () => {
    const { service } = setup();
    const created = (await service.createIdea(undefined, { title: 'App de recetas' })).created!;
    expect(created).toMatchObject({ project_id: null });
    expect((await service.createIdea(undefined, { title: 'app de RECETAS' })).already_existed?.id).toBe(created.id);
    await service.createIdea('deep', { title: 'De proyecto' });
    expect((await service.getIdeas(undefined, true)).ideas.map((i) => i.title)).toEqual(['App de recetas']);
    expect((await service.getIdeas(undefined)).ideas).toHaveLength(2);
    expect((await service.getProjects()).general_ideas).toBe(1);
    await service.deleteIdea(created.id);
    expect((await service.getIdeas(undefined, true)).ideas).toHaveLength(0);
  });

  it('organiza las ideas generales en grupos', async () => {
    const { service } = setup();
    const group = (await service.createIdeaGroup({ name: 'Viajes' })).created!;
    expect((await service.createIdeaGroup({ name: 'viajes' })).already_existed?.id).toBe(group.id);
    const idea = (await service.createIdea(undefined, { title: 'Japón' }, group.id)).created!;
    expect(idea).toMatchObject({ group_id: group.id, group: 'Viajes' });
    await service.createIdea(undefined, { title: 'Suelta' });
    expect((await service.getIdeas(undefined, false, group.id)).ideas.map((i) => i.title)).toEqual(['Japón']);
    expect(await service.getIdeaGroups()).toMatchObject({ groups: [{ name: 'Viajes', ideas: 1 }], ungrouped_ideas: 1 });
    await expect(service.createIdea('deep', { title: 'X' }, group.id)).rejects.toThrow('solo para ideas generales');

    const moved = (await service.updateIdea(idea.id, { groupId: null })).updated;
    expect(moved.group_id).toBeNull();
    await service.updateIdea(idea.id, { groupId: group.id });
    expect(await service.deleteIdeaGroup(group.id)).toMatchObject({ ideas_left_ungrouped: 1 });
    expect((await service.getIdeas(undefined, true)).ideas.every((i) => i.group_id === null)).toBe(true);
  });

  it('si otro dispositivo cambió lo mismo a la vez, avisa en vez de pisarlo', async () => {
    const { service, repo } = setup();
    const id = (await service.createTask('wynot', { title: 'A' })).created!.id;
    const original = repo.save;
    repo.save = async (records) => {
      await original(records);
      return { ...noRecords(), tasks: records.tasks };
    };
    await expect(service.updateTask(id, { title: 'B' })).rejects.toThrow(/Otro dispositivo/);
  });
});

describe('gestión de proyectos de principio a fin (Claude Code)', () => {
  it('crea un proyecto y repetir la creación no lo duplica', async () => {
    const { service, state } = setup();
    const first = await service.createProject({ name: 'Wynot Web', description: 'PWA' });
    expect(first.created).toMatchObject({ name: 'Wynot Web', status: 'activo', pending_tasks: 0 });
    const again = await service.createProject({ name: '  wynot web ' });
    expect(again.already_existed?.id).toBe(first.created!.id);
    expect(state.projects.filter((p) => p.name === 'Wynot Web')).toHaveLength(1);
    expect((await service.createProject({ name: 'Más tarde', status: 'on_hold' })).created).toMatchObject({ status: 'en espera' });
  });

  it('modifica nombre y estado, y no permite dos proyectos con el mismo nombre', async () => {
    const { service } = setup();
    expect((await service.updateProject('deep', { status: 'done' })).updated).toMatchObject({ status: 'finalizado' });
    expect((await service.updateProject('deep', { name: 'Deep Lake 2' })).updated).toMatchObject({ name: 'Deep Lake 2' });
    await expect(service.updateProject('deep', { name: 'WYNOT' })).rejects.toThrow(/Ya existe otro proyecto/);
    await expect(service.updateProject('gone', { status: 'active' })).rejects.toThrow(/No existe ningún proyecto/);
  });

  it('desglosa un proyecto en varias tareas en una sola escritura, en orden y sin duplicar', async () => {
    const { service, saves } = setup();
    const { created: project } = await service.createProject({ name: 'Nuevo' });
    const pid = project!.id;
    const before = saves.length;
    const plan = [
      { title: 'Preparar entorno', status: 'in_progress' as const },
      { title: 'Diseñar datos', description: 'Hecho cuando haya esquema', dueDate: '2026-11-07', timeSlot: 'morning' as const },
      { title: 'Implementar API' },
      { title: 'diseñar datos' }, // repetida dentro del mismo lote
    ];
    const first = await service.createTasks(pid, plan);
    expect(saves.length - before).toBe(1);
    expect(first.created.map((t) => t.title)).toEqual(['Preparar entorno', 'Diseñar datos', 'Implementar API']);
    expect(first.created[0]).toMatchObject({ status: 'in_progress' });
    expect(first.created[1]).toMatchObject({ due_date: '2026-11-07', time_slot: 'morning', description: 'Hecho cuando haya esquema' });
    expect(first.already_existed.map((t) => t.title)).toEqual(['Diseñar datos']);

    const retry = await service.createTasks(pid, plan);
    expect(retry.created).toHaveLength(0);
    expect((await service.getTasks(pid, 'open')).tasks.map((t) => t.title)).toEqual([
      'Preparar entorno',
      'Diseñar datos',
      'Implementar API',
    ]);
    expect((await service.getProjects()).projects.find((p) => p.id === pid)).toMatchObject({
      next_task: 'Preparar entorno',
      pending_tasks: 3,
    });
  });

  it('una tarea completada no impide crear otra con el mismo título', async () => {
    const { service } = setup();
    const a = (await service.createTask('wynot', { title: 'Revisar' })).created!.id;
    expect((await service.createTask('wynot', { title: 'revisar' })).already_existed?.id).toBe(a);
    await service.completeTask(a);
    expect((await service.createTask('wynot', { title: 'Revisar' })).created).toBeDefined();
  });

  it('reordena tareas abiertas y actualiza la siguiente tarea del proyecto', async () => {
    const { service } = setup();
    const { created } = await service.createTasks('wynot', [{ title: 'A' }, { title: 'B' }, { title: 'C' }]);
    const c = created[2].id;
    expect((await service.moveTask(c, 1)).open_tasks).toEqual(['C', 'A', 'B']);
    expect((await service.moveTask(c, 99)).open_tasks).toEqual(['A', 'B', 'C']);
    expect((await service.getProjects()).projects.find((p) => p.id === 'wynot')).toMatchObject({ next_task: 'A' });
    await service.completeTask(created[0].id);
    await expect(service.moveTask(created[0].id, 1)).rejects.toThrow(/completadas no tienen orden/);
  });

  it('las ideas tampoco se duplican al repetir la creación', async () => {
    const { service, state } = setup();
    const first = await service.createIdea('wynot', { title: 'Modo offline' });
    expect((await service.createIdea('wynot', { title: 'modo OFFLINE' })).already_existed?.id).toBe(first.created!.id);
    expect(state.ideas).toHaveLength(1);
  });
});

describe('programación y estado «próximo»', () => {
  it('crea y modifica la programación de una tarea, independiente de la fecha límite', async () => {
    const { service } = setup();
    const { created } = await service.createTask('wynot', {
      title: 'Gimnasio',
      scheduledDays: ['2026-11-11', '2026-11-09'],
      repeatWeekly: true,
    });
    expect(created).toMatchObject({ scheduled_days: ['2026-11-09', '2026-11-11'], repeat_weekly: true, due_date: null });
    const { updated } = await service.updateTask(created!.id, { dueDate: '2026-11-30' });
    expect(updated).toMatchObject({ scheduled_days: ['2026-11-09', '2026-11-11'], repeat_weekly: true, due_date: '2026-11-30' });
    expect((await service.updateTask(created!.id, { scheduledDays: [] })).updated).toMatchObject({
      scheduled_days: [],
      repeat_weekly: false,
    });
  });

  it('acepta el estado próximo en proyectos', async () => {
    const { service } = setup();
    expect((await service.createProject({ name: 'Más adelante', status: 'upcoming' })).created).toMatchObject({ status: 'próximo' });
    expect((await service.getProjects()).projects.find((p) => p.name === 'Más adelante')).toMatchObject({ status: 'próximo' });
  });
});

describe('grupos de proyecto (MCP)', () => {
  it('crea grupo, fase dentro del grupo y tarea; get_project muestra la jerarquía', async () => {
    const { service } = setup();
    const group = (await service.createProjectGroup('wynot', { name: 'Matemáticas' })).created!;
    const phase = (await service.createPhase('wynot', { name: 'Tema 1', groupId: group.id })).created!;
    expect(phase).toMatchObject({ project_group_id: group.id, project_group: 'Matemáticas' });
    await service.createTask('wynot', { title: 'Hacer ejercicios', phaseId: phase.id });
    const project = await service.getProject('wynot');
    expect(project.project_groups).toEqual([
      { id: group.id, project_id: 'wynot', name: 'Matemáticas', description: '', phases: [{ id: phase.id, name: 'Tema 1' }], loose_tasks: [] },
    ]);
    expect(project.open_tasks[0]).toMatchObject({ title: 'Hacer ejercicios', phase: 'Tema 1', group: 'Matemáticas' });
    expect((await service.createProjectGroup('wynot', { name: 'matematicas' })).already_existed?.id).toBe(group.id);
  });

  it('mueve fases entre grupos y elimina un grupo sin borrar sus fases', async () => {
    const { service } = setup();
    const a = (await service.createProjectGroup('wynot', { name: 'A' })).created!;
    const b = (await service.createProjectGroup('wynot', { name: 'B' })).created!;
    const phase = (await service.createPhase('wynot', { name: 'F', groupId: a.id })).created!;
    await expect(service.updatePhase(phase.id, { groupId: b.id })).rejects.toThrow(ToolError);
    await service.updatePhase(phase.id, { groupId: null });
    expect((await service.updatePhase(phase.id, { groupId: b.id })).updated.project_group_id).toBe(b.id);
    expect((await service.moveProjectGroup(b.id, 1)).project_groups).toEqual(['B', 'A']);
    await service.deleteProjectGroup(b.id);
    const project = await service.getProject('wynot');
    expect(project.project_groups.map((g) => g.name)).toEqual(['A']);
    expect(project.phases).toMatchObject([{ id: phase.id, project_group_id: null }]);
    await expect(service.createPhase('deep', { name: 'X', groupId: a.id })).rejects.toThrow(ToolError);
  });
});

describe('convertir proyecto en grupo (MCP)', () => {
  it('mueve fases, tareas sueltas y completadas al grupo y elimina el origen', async () => {
    const { service } = setup();
    const phase = (await service.createPhase('deep', { name: 'Fase' })).created!;
    await service.createTasks('deep', [{ title: 'Suelta' }, { title: 'Hecha', phaseId: phase.id, status: 'done' }]);
    const before = (await service.getProject('deep')).completed_tasks[0];
    const result = await service.moveProjectIntoGroup('deep', 'wynot');
    expect(result.moved).toEqual({ phases: 1, tasks: 2, completed_tasks: 1, ideas: 0 });
    expect(result.created_group).toMatchObject({ name: 'Deep Lake', phases: [{ id: phase.id, name: 'Fase' }] });
    expect(result.created_group.loose_tasks.map((t) => t.title)).toEqual(['Suelta']);
    const wynot = await service.getProject('wynot');
    expect(wynot.completed_tasks[0]).toEqual({ ...before, project_id: 'wynot', project: 'Wynot', group: 'Deep Lake', project_group_id: result.created_group.id });
    expect((await service.getProjects()).projects.some((p) => p.id === 'deep')).toBe(false);
    const loose = await service.createTask('wynot', { title: 'Nueva en grupo', groupId: result.created_group.id });
    expect(loose.created).toMatchObject({ group: 'Deep Lake', phase: null });
  });

  it('crea tareas diarias (empiezan hoy) y log_daily_task marca los días y completa al llegar al objetivo', async () => {
    const { service } = setup();
    const { created } = await service.createTask('wynot', { title: 'Repasar vocabulario', dailyGoal: 2, scheduledDays: ['2026-11-09'] });
    expect(created).toMatchObject({
      daily_goal: 2,
      daily_start: '2026-11-06',
      daily_done: 0,
      daily_log: [],
      scheduled_days: [],
      status: 'todo',
    });
    const id = created!.id;
    const first = await service.logDailyTask(id, undefined, true);
    expect(first.updated).toMatchObject({ daily_done: 1, daily_log: ['2026-11-06'], status: 'todo' });
    expect((await service.logDailyTask(id, undefined, true)).updated.daily_done).toBe(1);
    await expect(service.logDailyTask(id, '2026-11-07', true)).rejects.toBeInstanceOf(ToolError);
    await expect(service.logDailyTask(id, '2026-11-05', true)).rejects.toBeInstanceOf(ToolError);
    const unmarked = await service.logDailyTask(id, '2026-11-06', false);
    expect(unmarked.updated.daily_done).toBe(0);
    const normal = (await service.createTask('wynot', { title: 'Normal' })).created!;
    await expect(service.logDailyTask(normal.id, undefined, true)).rejects.toBeInstanceOf(ToolError);

    const converted = await service.updateTask(normal.id, { dailyGoal: 1 });
    expect(converted.updated).toMatchObject({ daily_goal: 1, daily_start: '2026-11-06' });
    const done = await service.logDailyTask(normal.id, undefined, true);
    expect(done.updated).toMatchObject({ status: 'done', daily_done: 1 });
    expect((await service.updateTask(normal.id, { dailyGoal: null })).updated).toMatchObject({ daily_goal: null, daily_log: [] });
  });

  it('complete_task en una diaria solo marca hoy', async () => {
    const { service } = setup();
    const { created } = await service.createTask('wynot', { title: 'Leer', dailyGoal: 3 });
    const res = await service.completeTask(created!.id);
    expect(res.updated).toMatchObject({ status: 'todo', daily_done: 1 });
    expect(res).toHaveProperty('note');
  });
});

describe('agenda y orden de proyectos (MCP)', () => {
  it('get_agenda junta programadas, que vencen, diarias y vencidas, día a día', async () => {
    const { service } = setup();
    await service.createTask('wynot', { title: 'Programada mañana', scheduledDays: ['2026-11-07'], dueDate: '2026-11-10' });
    await service.createTask('wynot', { title: 'Vence hoy', dueDate: '2026-11-06' });
    await service.createTask('wynot', { title: 'Vencida', dueDate: '2026-11-01' });
    await service.createTask('deep', { title: 'Diaria', dailyGoal: 5 });
    await service.createTask('deep', { title: 'Los sábados', scheduledDays: ['2026-11-07'], repeatWeekly: true });
    await service.createTask('gone', { title: 'De proyecto borrado', dueDate: '2026-11-01' }).catch(() => undefined);

    const agenda = await service.getAgenda(undefined, 9);
    const titles = (i: number) => agenda.days[i].tasks.map((t) => [t.title, t.reason]);
    expect(agenda.days.map((d) => d.date)).toEqual(Array.from({ length: 9 }, (_, i) => `2026-11-${String(6 + i).padStart(2, '0')}`));
    expect(titles(0)).toEqual(expect.arrayContaining([['Vence hoy', 'due'], ['Diaria', 'daily']]));
    expect(titles(0)).toHaveLength(2);
    expect(titles(1)).toEqual(expect.arrayContaining([['Programada mañana', 'scheduled'], ['Los sábados', 'scheduled'], ['Diaria', 'daily']]));
    expect(titles(8).map(([t]) => t)).toContain('Los sábados');
    expect(agenda.overdue.map((t) => t.title)).toEqual(['Vencida']);
    expect((await service.getAgenda('2026-11-07', 1)).overdue).toEqual([]);
  });

  it('move_project reordena dentro de su sección', async () => {
    const { service } = setup();
    const res = await service.moveProject('deep', 1);
    expect(res.order).toEqual(['Deep Lake', 'Wynot']);
    expect((await service.moveProject('deep', 9)).order).toEqual(['Wynot', 'Deep Lake']);
  });
});
