import {
  projectCoordinators,
  projectThreadGroup,
  projectWorkStatus,
  projectWorkers,
  type ProjectThreadGroup,
  type ProjectWorkStatus,
} from "@t3tools/client-runtime/state/project-coordinator";
import { scopeThreadRef, scopedProjectKey } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useEffect, useMemo } from "react";

import { appAtomRegistry } from "../../state/atom-registry";
import { useProjects, useThreadShells } from "../../state/entities";
import { threadFamilies } from "../../state/threads";

export interface ProjectWorkerRow {
  readonly thread: EnvironmentThreadShell;
  readonly status: ProjectWorkStatus;
  readonly group: ProjectThreadGroup;
}

export interface ProjectSummary {
  readonly project: EnvironmentProject;
  /** The project's open coordinator; its newest generation when older ones were archived. */
  readonly coordinator: EnvironmentThreadShell | undefined;
  readonly status: ProjectWorkStatus | null;
  readonly workers: ReadonlyArray<ProjectWorkerRow>;
  readonly attentionCount: number;
  readonly workingCount: number;
}

export function projectKeyOf(project: Pick<EnvironmentProject, "environmentId" | "id">) {
  return scopedProjectKey({
    environmentId: project.environmentId,
    projectId: project.id,
  });
}

function summarize(threads: readonly EnvironmentThreadShell[]) {
  const coordinators = projectCoordinators(threads);
  return (project: EnvironmentProject): ProjectSummary => {
    const coordinator = coordinators.get(projectKeyOf(project));
    if (coordinator === undefined) {
      return {
        project,
        coordinator: undefined,
        status: null,
        workers: [],
        attentionCount: 0,
        workingCount: 0,
      };
    }
    const workers = projectWorkers(
      threads,
      scopeThreadRef(coordinator.environmentId, coordinator.id),
    )
      .map((thread) => {
        const status = projectWorkStatus(thread);
        return { thread, status, group: projectThreadGroup(status) };
      })
      .sort((first, second) => second.thread.updatedAt.localeCompare(first.thread.updatedAt));
    return {
      project,
      coordinator,
      status: projectWorkStatus(coordinator),
      workers,
      attentionCount: workers.filter((row) => row.group === "attention").length,
      workingCount: workers.filter((row) => row.group === "working").length,
    };
  };
}

/**
 * Every project with the coordinator that speaks for it and the workers it started. Rows come
 * from the live shell, so a status changing inside a thread moves here too.
 */
export function useProjectSummaries(): ReadonlyArray<ProjectSummary> {
  const projects = useProjects();
  const threads = useThreadShells();
  return useMemo(() => {
    const rows = threads;
    return projects
      .filter((project) => project.archivedAt == null && !project.isScratch)
      .sort((first, second) => first.title.localeCompare(second.title))
      .map(summarize(rows));
  }, [projects, threads]);
}

/**
 * Keeps a coordinator's thread family mounted, so a settled worker the live shell paged out is
 * still listed. A server without families sends every worker in the shell and this reads nothing.
 */
export function useProjectThreadFamily(
  environmentId: EnvironmentId | null,
  threadId: ThreadId | null,
) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- holds settled workers the shell omits while a project's workers are on screen
  useEffect(() => {
    if (environmentId === null || threadId === null) return;
    return threadFamilies.mount(appAtomRegistry, environmentId, threadId);
  }, [environmentId, threadId]);
}
