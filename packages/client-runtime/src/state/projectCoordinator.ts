import { isProjectCoordinator, type ScopedThreadRef } from "@t3tools/contracts";
import { backgroundWorkHoldsCompletion } from "@t3tools/shared/orchestrationV2PendingBackgroundWork";

import { scopeProjectRef, scopedProjectKey } from "../environment/scoped.ts";
import {
  resolveThreadConnectionStatus,
  threadRuntimeIsActive,
  type EnvironmentThreadShell,
} from "./models.ts";

/**
 * The message that starts a project's coordinator. It is prompt text the agent reads, not UI
 * copy, so it stays English on every client: two clients wording it differently would give the
 * same project two different standing instructions.
 */
export function projectBrief(brief: string): string {
  return [
    "Coordinate this project in this conversation. Use T3's orchestration tools for project work.",
    "Break independently verifiable changes into async delegate_task calls with isolation: 'worktree'. Read orchestrator_capabilities before the first call. Pass each worker its relevant instructions, acceptance criteria, and only the context it needs. Ask workers to read the repository instructions in their checkout.",
    "Start independent tasks together. Keep dependent work in your plan and start it only after its prerequisite actually succeeds. Read a worker's result and verify its evidence before marking its work ready. Include its thread link, branch, and test results when available.",
    "For simple project questions, answer here. For follow-ups, use the existing worker when its task still applies. Surface questions, failed checks, blocked dependencies, and decisions promptly. Preserve decisions in this conversation and include relevant decisions in later worker briefs.",
    "Keep the project's root checkout for coordination. Do not merge, publish, or change permissions unless the user requests it.",
    "Every thread in this project already gets the project's goal, instructions and memory; leave them out of worker briefs. When the user asks to remember or forget something, update the project's memory with t3_project_update.",
    "",
    "Project request:",
    brief,
  ].join("\n");
}

/** Each project's newest open coordinator, by scoped project key. */
export function projectCoordinators<
  T extends Pick<
    EnvironmentThreadShell,
    "id" | "environmentId" | "projectId" | "archivedAt" | "deletedAt" | "createdAt"
  >,
>(threads: readonly T[]): Map<string, T> {
  const coordinators = new Map<string, T>();
  for (const thread of threads) {
    if (
      thread.archivedAt !== null ||
      thread.deletedAt !== null ||
      !isProjectCoordinator(thread.projectId, thread.id)
    ) {
      continue;
    }
    const key = scopedProjectKey(scopeProjectRef(thread.environmentId, thread.projectId));
    const current = coordinators.get(key);
    if (!current || current.createdAt < thread.createdAt) coordinators.set(key, thread);
  }
  return coordinators;
}

type WorkerLink = Pick<
  EnvironmentThreadShell,
  | "id"
  | "environmentId"
  | "delegatedFrom"
  | "launchedByThreadId"
  | "lineage"
  | "archivedAt"
  | "deletedAt"
>;

function threadParentRef(thread: WorkerLink): ScopedThreadRef | null {
  if (thread.delegatedFrom) return thread.delegatedFrom;
  const parentId =
    thread.lineage.relationshipToParent === "subagent"
      ? thread.lineage.parentThreadId
      : thread.lineage.relationshipToParent === null
        ? thread.launchedByThreadId
        : undefined;
  return parentId == null ? null : { environmentId: thread.environmentId, threadId: parentId };
}

/** The threads a coordinator started, across hosts, without the ones a worker started itself. */
export function projectWorkers<T extends WorkerLink>(
  threads: readonly T[],
  coordinator: ScopedThreadRef,
): T[] {
  return threads.filter((thread) => {
    if (
      thread.deletedAt !== null ||
      thread.archivedAt !== null ||
      thread.lineage.sideChat === true
    ) {
      return false;
    }
    const parent = threadParentRef(thread);
    return (
      parent?.environmentId === coordinator.environmentId &&
      parent.threadId === coordinator.threadId
    );
  });
}

export type ProjectWorkStatus =
  | "approval"
  | "blocked"
  | "disconnected"
  | "failed"
  | "idle"
  | "question"
  | "review"
  | "running"
  | "stopped";

type WorkState = Pick<
  EnvironmentThreadShell,
  | "connectionPhase"
  | "runtime"
  | "pendingBackgroundTasks"
  | "hasPendingApprovals"
  | "pendingSubagentRequest"
  | "hasPendingUserInput"
  | "blockedOnThreadWait"
  | "latestRun"
>;

export function projectWorkStatus(thread: WorkState): ProjectWorkStatus {
  if (resolveThreadConnectionStatus(thread)) return "disconnected";
  if (thread.hasPendingApprovals || thread.pendingSubagentRequest === "approval") return "approval";
  if (thread.hasPendingUserInput || thread.pendingSubagentRequest === "user_input")
    return "question";
  if (thread.blockedOnThreadWait) return "blocked";
  if (
    threadRuntimeIsActive(thread.runtime) ||
    backgroundWorkHoldsCompletion(thread.pendingBackgroundTasks)
  )
    return "running";
  if (thread.latestRun?.status === "failed") return "failed";
  if (thread.latestRun?.status === "completed") return "review";
  if (thread.latestRun?.status === "interrupted" || thread.latestRun?.status === "cancelled") {
    return "stopped";
  }
  return "idle";
}

export type ProjectThreadGroup = "attention" | "working" | "inactive" | "resolved";

export function projectThreadGroup(status: ProjectWorkStatus): ProjectThreadGroup {
  switch (status) {
    case "approval":
    case "question":
    case "disconnected":
    case "failed":
      return "attention";
    case "running":
      return "working";
    case "review":
      return "resolved";
    case "blocked":
    case "idle":
    case "stopped":
      return "inactive";
  }
}
