import { EnvironmentId, RunId, ThreadId, type ScopedThreadRef } from "@t3tools/contracts";
import { expect, it } from "vite-plus/test";

import { projectThreadGroup, projectWorkers, projectWorkStatus } from "./projectCoordinator.ts";

const local = EnvironmentId.make("local");
const remote = EnvironmentId.make("remote");
const coordinator = { environmentId: local, threadId: ThreadId.make("coordinator") };

function worker(
  id: string,
  environmentId: EnvironmentId,
  parent: ScopedThreadRef,
  overrides?: Partial<Parameters<typeof projectWorkers>[0][number]>,
) {
  return {
    id: ThreadId.make(id),
    environmentId,
    archivedAt: null,
    deletedAt: null,
    delegatedFrom: environmentId === parent.environmentId ? null : { ...parent, title: "Parent" },
    lineage: {
      rootThreadId: coordinator.threadId,
      parentThreadId: environmentId === parent.environmentId ? parent.threadId : null,
      relationshipToParent: "subagent" as const,
    },
    ...overrides,
  };
}

it("includes only direct workers across hosts and skips coincident IDs and archived rows", () => {
  const forwarded = worker("forwarded", remote, coordinator);
  const nested = worker("nested", remote, { environmentId: remote, threadId: forwarded.id });
  const unrelated = worker("unrelated", remote, { ...coordinator, environmentId: remote });
  const archived = worker("archived", local, coordinator, { archivedAt: "2026-11-29T12:00:00Z" });
  expect(projectWorkers([nested, unrelated, archived, forwarded], coordinator)).toEqual([
    forwarded,
  ]);
});

it("lists standalone launches attributed to the coordinator as workers", () => {
  const standalone = worker("launched", local, coordinator, {
    lineage: {
      rootThreadId: ThreadId.make("launched"),
      parentThreadId: null,
      relationshipToParent: null,
    },
    launchedByThreadId: coordinator.threadId,
  });
  const unrelated = {
    ...standalone,
    id: ThreadId.make("unrelated"),
    launchedByThreadId: ThreadId.make("different"),
  };
  expect(projectWorkers([unrelated, standalone], coordinator)).toEqual([standalone]);
});

it("shows an approval before a dependency wait and keeps a completed worker available for review", () => {
  const base = {
    runtime: null,
    pendingBackgroundTasks: [],
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    latestRun: null,
  };
  expect(projectWorkStatus({ ...base, blockedOnThreadWait: true })).toBe("blocked");
  expect(projectWorkStatus({ ...base, blockedOnThreadWait: true, hasPendingApprovals: true })).toBe(
    "approval",
  );
  expect(
    projectWorkStatus({
      ...base,
      pendingBackgroundTasks: [{ kind: "command", taskId: "dev-server" }],
      latestRun: {
        runId: RunId.make("run"),
        status: "completed",
        requestedAt: null,
        startedAt: null,
        completedAt: "2026-11-29T12:00:00Z",
        assistantMessageId: null,
      },
    }),
  ).toBe("review");
});

it("keeps attention, active, inactive and resolved threads mutually exclusive", () => {
  expect(
    (
      [
        "approval",
        "question",
        "failed",
        "disconnected",
        "running",
        "blocked",
        "idle",
        "stopped",
        "review",
      ] as const
    ).map(projectThreadGroup),
  ).toEqual([
    "attention",
    "attention",
    "attention",
    "attention",
    "working",
    "inactive",
    "inactive",
    "inactive",
    "resolved",
  ]);
});
