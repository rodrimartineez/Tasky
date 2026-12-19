import { GENERAL_IDEAS_ID } from './ideas';
import { SCHEMA_VERSION, taskyDataSchema, type TaskyData, type Timestamp } from './model';

const TOMBSTONE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const emptyData = (): TaskyData => ({
  schemaVersion: SCHEMA_VERSION,
  projects: [],
  projectGroups: [],
  phases: [],
  tasks: [],
  ideas: [],
  ideaGroups: [],
});

export class DataError extends Error {}

/**
 * Convierte lo leído del almacenamiento en datos válidos: aplica migraciones, valida
 * y purga lápidas antiguas. Lanza DataError si el contenido no es utilizable,
 * para que nunca se sobrescriba un archivo que no se ha entendido.
 */
export function parseData(raw: unknown, now: Timestamp): TaskyData {
  if (raw === null || raw === undefined) return emptyData();

  const version = (raw as { schemaVersion?: unknown }).schemaVersion;
  if (typeof version !== 'number') throw new DataError('El archivo de datos no tiene versión.');
  if (version > SCHEMA_VERSION) {
    throw new DataError('Los datos se guardaron con una versión más reciente de Tasky. Actualiza la aplicación.');
  }
  // Las migraciones de versiones anteriores se añadirán aquí cuando cambie SCHEMA_VERSION.

  const result = taskyDataSchema.safeParse(raw);
  if (!result.success) throw new DataError('El archivo de datos está dañado o incompleto.');
  return purgeTombstones(result.data, now);
}

/** Elimina definitivamente los registros borrados hace más de 30 días. */
function purgeTombstones(data: TaskyData, now: Timestamp): TaskyData {
  const limit = Date.parse(now) - TOMBSTONE_TTL_MS;
  const keep = (r: { deletedAt: Timestamp | null }) => r.deletedAt === null || Date.parse(r.deletedAt) > limit;
  return {
    ...data,
    projects: data.projects.filter(keep),
    projectGroups: data.projectGroups.filter(keep),
    phases: data.phases.filter(keep),
    tasks: data.tasks.filter(keep),
    ideas: data.ideas.filter(keep),
    ideaGroups: data.ideaGroups.filter(keep),
  };
}

/**
 * Devuelve una copia sin registros eliminados ni referencias colgantes a padres eliminados.
 * Conserva `deletedAt: null` en los registros vivos para mantener compatibilidad con `parseData` al importar.
 */
export function stripDeleted(data: TaskyData): TaskyData {
  const projects = data.projects.filter((p) => p.deletedAt === null);
  const liveProjects = new Set(projects.map((p) => p.id));

  const projectGroups = data.projectGroups.filter((g) => g.deletedAt === null && liveProjects.has(g.projectId));
  const liveGroups = new Set(projectGroups.map((g) => g.id));

  const phases = data.phases
    .filter((f) => f.deletedAt === null && liveProjects.has(f.projectId))
    .map((f) => {
      const groupId = f.groupId && liveGroups.has(f.groupId) ? f.groupId : null;
      return groupId === f.groupId ? f : { ...f, groupId };
    });
  const livePhases = new Set(phases.map((f) => f.id));

  const tasks = data.tasks
    .filter((t) => t.deletedAt === null && liveProjects.has(t.projectId))
    .map((t) => {
      const phaseId = t.phaseId && livePhases.has(t.phaseId) ? t.phaseId : null;
      const groupId = phaseId === null && t.groupId && liveGroups.has(t.groupId) ? t.groupId : null;
      return phaseId === t.phaseId && groupId === t.groupId ? t : { ...t, phaseId, groupId };
    });

  const ideaGroups = data.ideaGroups.filter((g) => g.deletedAt === null);
  const liveIdeaGroups = new Set(ideaGroups.map((g) => g.id));

  const ideas = data.ideas
    .filter((i) => i.deletedAt === null && (i.projectId === GENERAL_IDEAS_ID || liveProjects.has(i.projectId)))
    .map((i) => {
      const groupId = i.projectId === GENERAL_IDEAS_ID && i.groupId && liveIdeaGroups.has(i.groupId) ? i.groupId : null;
      return groupId === i.groupId ? i : { ...i, groupId };
    });

  return {
    schemaVersion: data.schemaVersion,
    projects,
    projectGroups,
    phases,
    tasks,
    ideas,
    ideaGroups,
  };
}
