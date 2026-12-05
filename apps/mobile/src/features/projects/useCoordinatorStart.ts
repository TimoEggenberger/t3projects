import { errorDisplayMessage } from "@t3tools/client-runtime/errors";
import { projectBrief } from "@t3tools/client-runtime/state/project-coordinator";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  AuthOrchestrationOperateScope,
  DEFAULT_SERVER_SETTINGS,
  MessageId,
  projectCoordinatorId,
  type RuntimeMode,
  type ThreadId,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { msg, useGT } from "gt-react-native";

import { m } from "../../i18n/messages";
import { buildModelOptions, resolveNewTaskModelSelection } from "../../lib/modelOptions";
import { uuidv4 } from "../../lib/uuid";
import { useEnvironmentServerConfig, useProjects } from "../../state/entities";
import { useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useAtomCommand } from "../../state/use-atom-command";

/** A project's resolved settings, with the coordinator's model falling back to its thread default. */
export function useProjectCoordinatorSettings(project: EnvironmentProject | null) {
  const projects = useProjects();
  const config = useEnvironmentServerConfig(project?.environmentId ?? null);
  const settings = resolveProjectSettings(
    config?.settings ?? DEFAULT_SERVER_SETTINGS,
    project?.id ?? null,
    projects.find(
      (candidate) =>
        candidate.environmentId === project?.environmentId && candidate.id === project?.id,
    ) ?? null,
  ).settings;
  const preferred = settings.coordinatorModelSelection ?? settings.defaultModelSelection;
  const modelSelection = resolveNewTaskModelSelection({
    draftSelection: preferred,
    projectDefaultSelection: preferred,
    stickySelection: null,
    modelOptions: buildModelOptions(config, preferred, undefined, project?.id ?? null),
  });
  return { config, settings, modelSelection };
}

/**
 * Starts a project's coordinator with the project's coordinator model and permission mode.
 * Resolves to the reason it could not start, or null once the turn was sent.
 */
export function useCoordinatorStart(project: EnvironmentProject | null) {
  const gt = useGT();
  const { settings, modelSelection } = useProjectCoordinatorSettings(project);
  const canOperate = useEnvironmentScope(
    project?.environmentId ?? null,
    AuthOrchestrationOperateScope,
  );
  const startTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });
  const unavailable =
    project === null
      ? null
      : !canOperate
        ? gt("This connection has read-only access.")
        : settings.projectPaused
          ? gt("This project is paused. Resume it in its project settings to start work.")
          : !modelSelection
            ? gt("Enable a model in Provider Settings to start a conversation.")
            : null;

  const start = async (threadId: ThreadId, brief: string): Promise<string | null> => {
    if (project === null || unavailable || !modelSelection) return unavailable;
    const runtimeMode: RuntimeMode = settings.defaultRuntimeMode ?? "approval-required";
    const createdAt = new Date().toISOString();
    const result = await startTurn({
      environmentId: project.environmentId,
      input: {
        threadId,
        message: {
          messageId: MessageId.make(uuidv4()),
          role: "user",
          text: projectBrief(brief),
          attachments: [],
        },
        modelSelection,
        runtimeMode,
        interactionMode: "default",
        bootstrap: {
          createThread: {
            projectId: project.id,
            title: m(msg("Project coordinator")),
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
      if (isAtomCommandInterrupted(result)) return null;
      const error = squashAtomCommandFailure(result);
      return errorDisplayMessage(error, m) ?? gt("Could not start the coordinator.");
    }
    return null;
  };

  return { modelSelection, unavailable, start };
}

/** Archives the project's coordinator so the next start opens a fresh conversation. */
export function useArchiveCoordinator(project: EnvironmentProject | null) {
  const archive = useAtomCommand(threadEnvironment.archive, { reportFailure: false });
  return async (threadId: ThreadId): Promise<boolean> => {
    if (project === null) return true;
    const result = await archive({ environmentId: project.environmentId, input: { threadId } });
    return result._tag !== "Failure" || isAtomCommandInterrupted(result);
  };
}

/** The thread a project's coordinator conversation lives in. */
export function coordinatorThreadId(project: EnvironmentProject): ThreadId {
  return projectCoordinatorId(project.id);
}
