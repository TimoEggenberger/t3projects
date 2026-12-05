import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { AuthOrchestrationOperateScope, type ThreadId } from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useNavigate } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";

import { newMessageId } from "../../lib/utils";
import {
  providerInstanceEntriesFor,
  resolveProjectDefaultProviderModelSelection,
} from "../../providerInstances";
import { useEnvironment, useEnvironmentProviders } from "../../state/environments";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { buildThreadRouteParams } from "../../threadRoutes";
import { projectBrief } from "@t3tools/client-runtime/state/project-coordinator";

/** Starts a project's coordinator thread with the project's coordinator model and permissions. */
export function useCoordinatorStart(project: EnvironmentProject, connected: boolean) {
  const gt = useGT();
  const resolve = useMessages();
  const navigate = useNavigate();
  const environment = useEnvironment(project.environmentId);
  const settings = environment?.serverConfig?.settings;
  const providers = useEnvironmentProviders().get(project.environmentId) ?? [];
  const canOperate = useEnvironmentScope(project.environmentId, AuthOrchestrationOperateScope);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  const defaults = settings ? resolveProjectSettings(settings, project.id, project).settings : null;
  const enabled = settings ? providerInstanceEntriesFor(providers, settings, project.id) : [];
  const usable = (selection: typeof preferred) =>
    selection != null &&
    enabled.some(
      (entry) => entry.instanceId === selection.instanceId && entry.enabled && entry.isAvailable,
    );
  const preferred = defaults?.coordinatorModelSelection ?? defaults?.defaultModelSelection;
  const modelSelection = usable(preferred)
    ? preferred
    : settings
      ? resolveProjectDefaultProviderModelSelection(providers, settings, project.id)
      : null;
  const modelProvider = enabled.find((entry) => entry.instanceId === modelSelection?.instanceId);
  const unavailable = !connected
    ? gt("Connect to this project’s runner to start a conversation.")
    : !canOperate
      ? gt("This connection has read-only access.")
      : defaults?.projectPaused
        ? gt("This project is paused. Resume it in its project settings to start work.")
        : !modelSelection
          ? gt("Enable a model in Provider Settings to start a conversation.")
          : null;

  /** Resolves to an error message, or null once the new coordinator is open. */
  const start = async (threadId: ThreadId, text: string): Promise<string | null> => {
    if (unavailable || !modelSelection) return unavailable;
    const runtimeMode = defaults?.defaultRuntimeMode ?? "approval-required";
    const createdAt = new Date().toISOString();
    const result = await startTurn({
      environmentId: project.environmentId,
      input: {
        threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text: projectBrief(text),
          attachments: [],
        },
        modelSelection,
        runtimeMode,
        interactionMode: "default",
        bootstrap: {
          createThread: {
            projectId: project.id,
            title: gt("Project coordinator"),
            modelSelection,
            runtimeMode,
            interactionMode: "default",
            branch: null,
            worktreePath: null,
            createdAt,
          },
        },
        createdAt,
      },
    });
    if (result._tag === "Failure") {
      return (
        thrownErrorMessage(squashAtomCommandFailure(result), resolve) ??
        gt("Could not start the coordinator.")
      );
    }
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(project.environmentId, threadId)),
      replace: true,
    });
    return null;
  };

  return { modelSelection, modelProvider, unavailable, start };
}
