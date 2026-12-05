import { ThreadId, type ProjectId } from "./baseSchemas.ts";

export function projectCoordinatorId(projectId: ProjectId, generation = 0): ThreadId {
  return ThreadId.make(
    generation === 0 ? `t3projects:${projectId}` : `t3projects-next:${generation}:${projectId}`,
  );
}

export function isProjectCoordinator(projectId: ProjectId, threadId: ThreadId): boolean {
  return (
    threadId === projectCoordinatorId(projectId) ||
    (/^t3projects-next:[1-9]\d*:/.test(threadId) &&
      threadId.replace(/^t3projects-next:[1-9]\d*:/, "") === projectId)
  );
}
