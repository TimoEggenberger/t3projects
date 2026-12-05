import { CommandId, type ProjectId, type ServerSettings } from "@t3tools/contracts";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import * as Stream from "effect/Stream";

import { forkParked } from "../serverActivation.ts";
import * as ServerSettingsService from "../serverSettings.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ThreadManagement from "./ThreadManagementService.ts";

export function pausedProjectIds(
  settings: Pick<ServerSettings, "projectSettingsOverrides">,
): ReadonlySet<ProjectId> {
  const paused = new Set<ProjectId>();
  for (const [projectId, entry] of Object.entries(settings.projectSettingsOverrides)) {
    if (entry?.projectPaused === true) paused.add(projectId as ProjectId);
  }
  return paused;
}

/**
 * Pausing a project stops the work already running in it; the orchestrator refuses new work.
 * Watching Settings covers every way to pause: the app, mobile, and agents.
 */
export const layer = Layer.effectDiscard(
  Effect.gen(function* () {
    const settings = yield* ServerSettingsService.ServerSettingsService;
    const projections = yield* ProjectionStore.ProjectionStoreV2;
    const threads = yield* ThreadManagement.ThreadManagementService;
    const paused = yield* Ref.make(pausedProjectIds(yield* settings.getSettings));

    const interruptProject = Effect.fn("ProjectPauseReactor.interruptProject")(function* (
      projectId: ProjectId,
    ) {
      const at = DateTime.toEpochMillis(yield* DateTime.now);
      for (const thread of yield* projections.listActiveThreads(projectId)) {
        yield* threads
          .interruptThread({
            projectId,
            threadId: thread.id,
            commandId: CommandId.make(`project-pause:${projectId}:${thread.id}:${at}`),
            reason: "The project was paused.",
          })
          .pipe(
            Effect.catchCause((cause) =>
              Effect.logWarning("orchestration-v2.project-pause.interrupt-failed", {
                projectId,
                threadId: thread.id,
                cause,
              }),
            ),
          );
      }
    });

    yield* forkParked(
      Stream.runForEach(settings.streamChanges, (next) =>
        Effect.gen(function* () {
          const now = pausedProjectIds(next);
          const before = yield* Ref.getAndSet(paused, now);
          for (const projectId of now) {
            if (before.has(projectId)) continue;
            yield* interruptProject(projectId).pipe(
              Effect.catchCause((cause) =>
                Effect.logWarning("orchestration-v2.project-pause.failed", { projectId, cause }),
              ),
            );
          }
        }),
      ),
    );
  }),
);
