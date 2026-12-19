import { describe, expect, it, vi } from 'vitest';
import { GENERAL_IDEAS_ID } from '../core/ideas';
import type { TaskyData } from '../core/model';
import type { Storage } from '../core/ports';
import { useTasky } from './store';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('store + persistencia', () => {
  it('no guarda nunca si la carga falla (protege el archivo existente)', async () => {
    const save = vi.fn();
    await useTasky.getState().load({ load: async () => ({ basura: true }), save });
    expect(useTasky.getState().status).toBe('error');
    useTasky.getState().createProject({ name: 'X', description: '' });
    await flush();
    expect(save).not.toHaveBeenCalled();
  });

  it('carga, aplica cambios y guarda siempre la última versión', async () => {
    const saved: TaskyData[] = [];
    let release!: () => void;
    const storage: Storage = {
      load: async () => null,
      save: (d) => {
        saved.push(d);
        return new Promise<void>((r) => (release = r));
      },
    };
    await useTasky.getState().load(storage);
    const { createProject, updateProject } = useTasky.getState();

    const id = createProject({ name: 'A', description: '' }); // inicia la 1.ª escritura
    updateProject(id, { name: 'B' }); // se encola
    updateProject(id, { name: 'C' }); // sustituye a la encolada
    release();
    await flush();
    release();
    await flush();

    expect(saved.map((d) => d.projects[0].name)).toEqual(['A', 'C']);
    expect(useTasky.getState().saveError).toBeNull();
  });

  it('restaura la copia válida más reciente tras un error de carga, apartando el archivo ilegible', async () => {
    const good = { schemaVersion: 1, projects: [], tasks: [], ideas: [] };
    const quarantine = vi.fn(async () => {});
    const save = vi.fn(async () => {});
    await useTasky.getState().load({
      load: async () => ({ roto: true }),
      save,
      quarantine,
      listBackups: async () => [
        { name: 'tasky-2026-11-05.json', date: '2026-11-05', raw: { tambien: 'roto' } },
        { name: 'tasky-2026-11-04.json', date: '2026-11-04', raw: good },
      ],
    });
    expect(useTasky.getState().status).toBe('error');
    expect(await useTasky.getState().restoreLatestBackup()).toBe('tasky-2026-11-04.json');
    expect(quarantine).toHaveBeenCalledOnce();
    expect(useTasky.getState().status).toBe('ready');
    await flush();
    expect(save).toHaveBeenCalledOnce();
  });

  it('al importar guarda antes una copia de los datos actuales', async () => {
    const calls: string[] = [];
    await useTasky.getState().load({
      load: async () => null,
      save: async () => void calls.push('save'),
      snapshot: async (label) => void calls.push(`snapshot:${label}`),
    });
    await useTasky.getState().importData({ schemaVersion: 1, projects: [], projectGroups: [], phases: [], tasks: [], ideas: [], ideaGroups: [] });
    await flush();
    expect(calls).toEqual(['snapshot:antes-de-importar', 'save']);
  });

  it('exportData excluye registros eliminados sin borrar las lápidas del estado local', async () => {
    let exportedText = '';
    let exportedFile = '';
    await useTasky.getState().load(
      { load: async () => null, save: async () => {} },
      {
        exportText: async (fileName, text) => {
          exportedFile = fileName;
          exportedText = text;
          return fileName;
        },
      },
    );

    const store = useTasky.getState();
    const pLive = store.createProject({ name: 'Activo', description: '' });
    const pDel = store.createProject({ name: 'Borrado', description: '' });
    const gDel = store.createProjectGroup(pLive, { name: 'Grupo borrado', description: '' }, []);
    const phDel = store.createPhase(pLive, { name: 'Fase borrada', description: '' }, []);
    const tLive = store.createTask(pLive, { title: 'Viva', description: '', dueDate: null });
    const tDel = store.createTask(pLive, { title: 'Borrada', description: '', dueDate: null });
    const igDel = store.createIdeaGroup({ name: 'Grupo ideas borrado', description: '' });
    const iLive = store.createIdea(GENERAL_IDEAS_ID, { title: 'Idea general viva', description: '' });
    const iDel = store.createIdea(pLive, { title: 'Idea borrada', description: '' });

    store.deleteProject(pDel);
    store.deleteProjectGroup(gDel);
    store.deletePhase(phDel);
    store.deleteTask(tDel);
    store.deleteIdeaGroup(igDel);
    store.deleteIdea(iDel);

    await store.exportData();

    expect(exportedFile).toMatch(/^tasky-copia-\d{4}-\d{2}-\d{2}\.json$/);
    const exported = JSON.parse(exportedText) as TaskyData;
    expect(exported.projects.map((p) => p.id)).toEqual([pLive]);
    expect(exported.projectGroups).toEqual([]);
    expect(exported.phases).toEqual([]);
    expect(exported.tasks.map((t) => t.id)).toEqual([tLive]);
    expect(exported.ideaGroups).toEqual([]);
    expect(exported.ideas.map((i) => i.id)).toEqual([iLive]);

    // El estado local conserva las lápidas para poder sincronizar los borrados.
    const local = useTasky.getState().data;
    expect(local.projects.some((p) => p.id === pDel && p.deletedAt !== null)).toBe(true);
    expect(local.projectGroups.some((g) => g.id === gDel && g.deletedAt !== null)).toBe(true);
    expect(local.phases.some((f) => f.id === phDel && f.deletedAt !== null)).toBe(true);
    expect(local.tasks.some((t) => t.id === tDel && t.deletedAt !== null)).toBe(true);
    expect(local.ideaGroups.some((g) => g.id === igDel && g.deletedAt !== null)).toBe(true);
    expect(local.ideas.some((i) => i.id === iDel && i.deletedAt !== null)).toBe(true);
  });

  it('exportProject y exportIdeaGroup generan archivos JSON limpios con nombres seguros', async () => {
    const exported: { fileName: string; text: string }[] = [];
    await useTasky.getState().load(
      { load: async () => null, save: async () => {} },
      {
        exportText: async (fileName, text) => {
          exported.push({ fileName, text });
          return fileName;
        },
      },
    );

    const store = useTasky.getState();
    const projectId = store.createProject({ name: 'Mi Proyecto Ágil', description: 'Objetivo principal' });
    store.createTask(projectId, { title: 'Primera tarea', description: 'Detalle', dueDate: null });
    const groupId = store.createIdeaGroup({ name: 'Negocios', description: 'Cosas por explorar' });
    store.createIdea(GENERAL_IDEAS_ID, { title: 'SaaS nicho', description: 'Idea inicial' }, groupId);

    await store.exportProject(projectId);
    await store.exportIdeaGroup(groupId);

    expect(exported).toHaveLength(2);
    expect(exported[0].fileName).toMatch(/^tasky-proyecto-mi-proyecto-agil-\d{4}-\d{2}-\d{2}\.json$/);
    const projectDoc = JSON.parse(exported[0].text);
    expect(projectDoc.type).toBe('tasky-project');
    expect(projectDoc.project.name).toBe('Mi Proyecto Ágil');
    expect(projectDoc.project.looseTasks.map((t: { title: string }) => t.title)).toEqual(['Primera tarea']);

    expect(exported[1].fileName).toMatch(/^tasky-ideas-negocios-\d{4}-\d{2}-\d{2}\.json$/);
    const groupDoc = JSON.parse(exported[1].text);
    expect(groupDoc.type).toBe('tasky-idea-group');
    expect(groupDoc.group.name).toBe('Negocios');
    expect(groupDoc.group.ideas.map((i: { title: string }) => i.title)).toEqual(['SaaS nicho']);
  });
});
