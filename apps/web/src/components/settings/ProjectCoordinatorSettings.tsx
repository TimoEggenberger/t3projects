import {
  scopedProjectKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import {
  type ModelSelection,
  PROJECT_GOAL_MAX_LENGTH,
  PROJECT_INSTRUCTIONS_MAX_LENGTH,
  PROJECT_MEMORY_MAX_LENGTH,
  isProjectCoordinator,
  projectCoordinatorId,
} from "@t3tools/contracts";
import { createModelSelection, pickModelSelection } from "@t3tools/shared/model";
import { formatTokens } from "@t3tools/shared/usageFormat";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages, Var } from "gt-react";
import { useState } from "react";

import { persistClientSettingsUpdate, useClientSettings } from "../../hooks/useSettings";
import { getCustomModelOptionsByInstance } from "../../modelSelection";
import { providerInstanceEntriesFor } from "../../providerInstances";
import { useEnvironmentProviders } from "../../state/environments";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { orchestrationEnvironment } from "../../state/orchestration";
import { useEnvironmentShellStatus } from "../../state/shell";
import { useEnvironmentQuery } from "../../state/query";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { EMPTY_SERVER_PROVIDERS } from "../../state/server";
import { buildThreadRouteParams } from "../../threadRoutes";
import { ProviderModelPicker } from "../chat/ProviderModelPicker";
import { TraitsPicker } from "../chat/TraitsPicker";
import { projectCoordinators } from "@t3tools/client-runtime/state/project-coordinator";
import { useCoordinatorStart } from "../projects/useCoordinatorStart";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Switch } from "../ui/switch";
import { Textarea } from "../ui/textarea";
import { resolveDefaultModelSettingsPresentation } from "./ProjectDefaultsSettings.logic";
import {
  SETTINGS_PICKER_TRIGGER_CLASSNAME,
  SettingResetButton,
  SettingsRow,
  SettingsSection,
} from "./settingsLayout";
import { useSearchableSetting } from "./settingsSearch";
import { useSettingsScope } from "./SettingsScopeContext";
import { useScopedModelDisabledReason } from "./useScopedModelAvailability";
import {
  useScopedSettings,
  useScopedSettingsMixed,
  useUpdateScopedSettings,
} from "./useScopedSettings";

const RESTART_BRIEF =
  "The earlier coordinator conversation was restarted. Check this project's open threads and pull requests, then report where the work stands and what needs me.";

function useScopeKey() {
  const { targets } = useSettingsScope();
  return targets.map((target) => `${target.environmentId}:${target.projectId}`).join(",");
}

export function ProjectCoordinatorSettings() {
  const gt = useGT();
  const m = useMessages();
  const searchableSetting = useSearchableSetting();
  const navigate = useNavigate();
  const { target } = useSettingsScope();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const scopeKey = useScopeKey();
  const mixedGoal = useScopedSettingsMixed(["projectGoal"]);
  const mixedModel = useScopedSettingsMixed(["coordinatorModelSelection"]);
  const mixedAutoResume = useScopedSettingsMixed(["autoResumeLimitedThreads"]);
  const providersByEnvironment = useEnvironmentProviders();
  const providers =
    (target ? providersByEnvironment.get(target.environmentId) : undefined) ??
    EMPTY_SERVER_PROVIDERS;
  const entries = providerInstanceEntriesFor(providers, settings, target?.projectId ?? null);
  const inherited = resolveDefaultModelSettingsPresentation(
    { entries, providers, settings, projectId: target?.projectId ?? null },
    m,
  ).selection;
  const selection = settings.coordinatorModelSelection ?? inherited;
  const activeEntry = entries.find((entry) => entry.instanceId === selection?.instanceId);
  const modelOptions = getCustomModelOptionsByInstance(
    settings,
    providers,
    selection?.instanceId,
    selection?.model,
  );
  const modelDisabledReason = useScopedModelDisabledReason(settings, entries);
  const setModel = (value: ModelSelection | null) => {
    updateSettings({ coordinatorModelSelection: value });
  };

  return (
    <SettingsSection id="project-coordinator" title={gt("Coordinator")}>
      <SettingsRow
        serverScoped
        settingKeys={["projectGoal"]}
        mixed={mixedGoal}
        {...searchableSetting("project-goal")}
        description={gt("One line every thread in this project sees, and the project list shows.")}
        resetAction={
          !mixedGoal && settings.projectGoal !== "" ? (
            <SettingResetButton
              ariaLabel={gt("Clear the project goal")}
              onClick={() => updateSettings({ projectGoal: "" })}
            />
          ) : null
        }
      >
        <div className="mt-3 max-w-2xl pb-3.5">
          <Input
            key={`${scopeKey}:${mixedGoal}:${settings.projectGoal}`}
            aria-label={gt("Project goal")}
            defaultValue={mixedGoal ? "" : settings.projectGoal}
            maxLength={PROJECT_GOAL_MAX_LENGTH}
            placeholder={
              mixedGoal
                ? gt("Mixed. Enter a goal to apply to all selected targets.")
                : gt("Ship the billing API v2 across backend, web and iOS")
            }
            onBlur={(event) => {
              const value = event.target.value.trim();
              if (mixedGoal ? value !== "" : value !== settings.projectGoal) {
                updateSettings({ projectGoal: value });
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        </div>
      </SettingsRow>
      <SettingsRow
        serverScoped
        settingKeys={["coordinatorModelSelection"]}
        mixed={mixedModel}
        {...searchableSetting("coordinator-model")}
        description={
          settings.coordinatorModelSelection === null
            ? gt(
                "Model for the project conversation. Uses the model for new threads until you choose one.",
              )
            : gt("Model for the project conversation. Applies when the coordinator next starts.")
        }
        resetAction={
          settings.coordinatorModelSelection !== null ? (
            <SettingResetButton
              ariaLabel={gt("Use the model for new threads")}
              onClick={() => setModel(null)}
            />
          ) : null
        }
        control={
          selection ? (
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              <ProviderModelPicker
                environmentId={target?.environmentId ?? null}
                activeInstanceId={selection.instanceId}
                model={selection.model}
                lockedProvider={null}
                instanceEntries={entries}
                modelOptionsByInstance={modelOptions}
                triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
                {...(mixedModel
                  ? { triggerLabel: gt("Mixed", { $context: "values differ across targets" }) }
                  : {})}
                getModelDisabledReason={modelDisabledReason}
                onOpenProviderSetup={(instanceId) => {
                  if (target)
                    void navigate({
                      to: "/settings/providers",
                      search: { environmentId: target.environmentId, instanceId },
                    });
                }}
                onInstanceModelChange={(instanceId, model) =>
                  setModel(pickModelSelection(mixedModel ? null : selection, instanceId, model))
                }
              />
              {!mixedModel && activeEntry ? (
                <TraitsPicker
                  provider={activeEntry.driverKind}
                  models={activeEntry.models}
                  model={selection.model}
                  modelOptions={selection.options ?? []}
                  allowPromptInjectedEffort={false}
                  triggerClassName={SETTINGS_PICKER_TRIGGER_CLASSNAME}
                  onModelOptionsChange={(options) =>
                    setModel(createModelSelection(selection.instanceId, selection.model, options))
                  }
                />
              ) : null}
            </div>
          ) : (
            <span className="text-sm text-muted-foreground">
              <T>No providers available</T>
            </span>
          )
        }
      />
      <SettingsRow
        serverScoped
        settingKeys={["autoResumeLimitedThreads"]}
        mixed={mixedAutoResume}
        {...searchableSetting("project-auto-resume")}
        description={gt(
          "A thread or the coordinator stopped by a usage limit continues where it left off once the limit resets.",
        )}
        control={
          <Switch
            checked={!mixedAutoResume && settings.autoResumeLimitedThreads}
            onCheckedChange={(checked) => updateSettings({ autoResumeLimitedThreads: checked })}
            aria-label={gt("Continue threads automatically when usage limits reset")}
          />
        }
      />
      <ProjectNotificationsSettings />
    </SettingsSection>
  );
}

export function ProjectAdvancedSettings() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const mixedPaused = useScopedSettingsMixed(["projectPaused"]);
  const paused = !mixedPaused && settings.projectPaused;
  return (
    <SettingsSection id="project-advanced" title={gt("Advanced")}>
      <SettingsRow
        serverScoped
        settingKeys={["projectPaused"]}
        mixed={mixedPaused}
        {...searchableSetting("project-pause")}
        description={
          paused
            ? gt(
                "Paused. Running threads were stopped, and new messages, threads and scheduled runs wait until you resume.",
              )
            : gt(
                "Stops the coordinator and every running thread in this project, and holds new work until you resume.",
              )
        }
        control={
          <Button
            size="sm"
            variant={paused ? "default" : "outline"}
            onClick={() => updateSettings({ projectPaused: !paused })}
          >
            {paused ? <T>Resume</T> : <T>Pause</T>}
          </Button>
        }
      />
      <RestartCoordinatorRow />
    </SettingsSection>
  );
}

// A device preference, as notifications are: each device chooses what may interrupt it.
function ProjectNotificationsSettings() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { targets } = useSettingsScope();
  const keys = targets.flatMap((target) =>
    target.projectId === null
      ? []
      : [scopedProjectKey(scopeProjectRef(target.environmentId, target.projectId))],
  );
  const muted = useClientSettings((settings) => settings.mutedNotificationProjects);
  const quietCompletions = useClientSettings((settings) => settings.quietCompletionProjects);
  const allMuted = keys.length > 0 && keys.every((key) => muted[key] === true);
  const completionsEnabled = keys.some((key) => !muted[key] && !quietCompletions[key]);
  const setQuiet = (
    setting: "mutedNotificationProjects" | "quietCompletionProjects",
    quiet: boolean,
  ) => {
    persistClientSettingsUpdate((current) => {
      const next = { ...current[setting] };
      for (const key of keys) {
        if (quiet) next[key] = true;
        else delete next[key];
      }
      return { ...current, [setting]: next };
    }).catch((error: unknown) => console.error("Failed to save project notifications", error));
  };
  return (
    <>
      <SettingsRow
        {...searchableSetting("project-notifications")}
        description={gt(
          "Sounds, toasts and desktop notifications when a thread in this project finishes or needs you. Saved on this device.",
        )}
        control={
          <Switch
            checked={!allMuted}
            disabled={keys.length === 0}
            onCheckedChange={(checked) => setQuiet("mutedNotificationProjects", !checked)}
            aria-label={gt("Notifications for this project")}
          />
        }
      />
      <SettingsRow
        {...searchableSetting("project-completion-notifications")}
        description={gt(
          "Turn off completion alerts to hear only when a thread needs your attention.",
        )}
        control={
          <Switch
            checked={completionsEnabled}
            disabled={keys.length === 0 || allMuted}
            onCheckedChange={(checked) => setQuiet("quietCompletionProjects", !checked)}
            aria-label={gt("Notify when threads finish")}
          />
        }
      />
    </>
  );
}

function RestartCoordinatorRow() {
  const gt = useGT();
  const resolve = useMessages();
  const searchableSetting = useSearchableSetting();
  const { target, targets } = useSettingsScope();
  const project = useProjects().find(
    (candidate) =>
      candidate.environmentId === target?.environmentId && candidate.id === target.projectId,
  );
  const coordinators = projectCoordinators(useQuietThreadShells());
  const coordinator = [...coordinators.values()].find(
    (thread) => thread.environmentId === project?.environmentId && thread.projectId === project?.id,
  );
  const connected = useEnvironmentShellStatus(project?.environmentId ?? null) === "live";
  const archive = useOrchestrationCommand(threadEnvironment.archive, { reportFailure: false });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!project) return null;
  return (
    <RestartCoordinatorControl
      key={`${project.environmentId}:${project.id}`}
      project={project}
      connected={connected}
      disabledReason={
        targets.length > 1
          ? gt("Choose one environment to restart its coordinator.")
          : coordinator === undefined
            ? gt("This project has no open coordinator conversation.")
            : null
      }
      pending={pending}
      error={error}
      title={searchableSetting("project-restart")}
      onRestart={async (start) => {
        if (!coordinator) return;
        setPending(true);
        setError(null);
        const archived = await archive({
          environmentId: coordinator.environmentId,
          input: { threadId: coordinator.id },
        });
        if (archived._tag === "Failure") {
          setPending(false);
          setError(
            thrownErrorMessage(squashAtomCommandFailure(archived), resolve) ??
              gt("Could not archive the current conversation."),
          );
          return;
        }
        // A generation newer than any earlier one, so the archived conversation stays restorable.
        const failure = await start(projectCoordinatorId(project.id, Date.now()), RESTART_BRIEF);
        setPending(false);
        setError(failure);
      }}
    />
  );
}

function RestartCoordinatorControl({
  project,
  connected,
  disabledReason,
  pending,
  error,
  title,
  onRestart,
}: {
  project: Parameters<typeof useCoordinatorStart>[0];
  connected: boolean;
  disabledReason: string | null;
  pending: boolean;
  error: string | null;
  title: { readonly id: string; readonly title: string };
  onRestart: (start: ReturnType<typeof useCoordinatorStart>["start"]) => Promise<void>;
}) {
  const gt = useGT();
  const { start, unavailable } = useCoordinatorStart(project, connected);
  const reason = disabledReason ?? unavailable;
  return (
    <SettingsRow
      {...title}
      description={gt(
        "Archives the current coordinator conversation and starts a new one that reads the project's goal, instructions and memory.",
      )}
      status={error ?? reason}
      control={
        <Button
          size="sm"
          variant="outline"
          disabled={pending || reason !== null}
          onClick={() => void onRestart(start)}
        >
          {pending ? <T>Restarting…</T> : <T>Restart</T>}
        </Button>
      }
    />
  );
}

export function ProjectMemorySettings() {
  const gt = useGT();
  return (
    <SettingsSection id="project-instructions-section" title={gt("Instructions and memory")}>
      <ProjectTextSetting
        settingKey="projectInstructions"
        searchId="project-instructions"
        maxLength={PROJECT_INSTRUCTIONS_MAX_LENGTH}
        description={gt(
          "Standing rules every new thread in this project receives, including the coordinator. Rules for one repository belong in its AGENTS.md or CLAUDE.md.",
        )}
        placeholder={gt(
          "What the project is for, where work happens, how a thread checks its work, and what needs your go-ahead.",
        )}
        resetLabel={gt("Clear the project instructions")}
      />
      <ProjectTextSetting
        settingKey="projectMemory"
        searchId="project-memory"
        maxLength={PROJECT_MEMORY_MAX_LENGTH}
        description={gt(
          "Notes agents keep for later threads, such as decisions, requirements and pitfalls. Ask any thread in the project to remember or forget something.",
        )}
        placeholder={gt("Nothing saved yet.")}
        resetLabel={gt("Clear the project memory")}
      />
    </SettingsSection>
  );
}

function ProjectTextSetting({
  settingKey,
  searchId,
  maxLength,
  description,
  placeholder,
  resetLabel,
}: {
  settingKey: "projectInstructions" | "projectMemory";
  searchId: "project-instructions" | "project-memory";
  maxLength: number;
  description: string;
  placeholder: string;
  resetLabel: string;
}) {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const settings = useScopedSettings();
  const updateSettings = useUpdateScopedSettings();
  const mixed = useScopedSettingsMixed([settingKey]);
  const scopeKey = useScopeKey();
  const saved = mixed ? "" : settings[settingKey];
  // A draft belongs to the scope and saved text it was typed over, so either changing drops it.
  const draftKey = `${scopeKey}:${mixed}:${saved}`;
  const [draft, setDraft] = useState<{ readonly key: string; readonly text: string } | null>(null);
  const text = draft?.key === draftKey ? draft.text : saved;
  const dirty = text.trim() !== saved;
  const write = (value: string) =>
    updateSettings(
      settingKey === "projectInstructions"
        ? { projectInstructions: value }
        : { projectMemory: value },
    );
  const save = () => {
    write(text.trim());
    setDraft(null);
  };
  return (
    <SettingsRow
      serverScoped
      settingKeys={[settingKey]}
      mixed={mixed}
      {...searchableSetting(searchId)}
      description={description}
      resetAction={
        !mixed && saved !== "" ? (
          <SettingResetButton
            ariaLabel={resetLabel}
            onClick={() => {
              write("");
              setDraft(null);
            }}
          />
        ) : null
      }
    >
      <div className="mt-3 max-w-2xl space-y-2 pb-3.5">
        <Textarea
          aria-label={searchableSetting(searchId).title}
          value={text}
          rows={6}
          maxLength={maxLength}
          placeholder={
            mixed ? gt("Mixed. Text you save here applies to all selected targets.") : placeholder
          }
          onChange={(event) => setDraft({ key: draftKey, text: event.target.value })}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            <T>
              <Var>{text.length.toLocaleString()}</Var> of <Var>{maxLength.toLocaleString()}</Var>{" "}
              characters
            </T>
          </span>
          {dirty ? (
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                <T>Discard</T>
              </Button>
              <Button size="sm" onClick={save}>
                <T>Save changes</T>
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </SettingsRow>
  );
}

export function ProjectUsageSettings() {
  const gt = useGT();
  const searchableSetting = useSearchableSetting();
  const { target, targets } = useSettingsScope();
  const projectId = target?.projectId ?? null;
  const usage = useEnvironmentQuery(
    target && projectId
      ? orchestrationEnvironment.projectUsage({
          environmentId: target.environmentId,
          input: { projectId },
        })
      : null,
  );
  const threads = usage.data?.threads ?? [];
  const total = threads.reduce((sum, thread) => sum + thread.inputTokens + thread.outputTokens, 0);
  const coordinatorTotal = threads
    .filter((thread) => projectId !== null && isProjectCoordinator(projectId, thread.threadId))
    .reduce((sum, thread) => sum + thread.inputTokens + thread.outputTokens, 0);
  return (
    <SettingsSection id="project-usage-section" title={gt("Usage")}>
      <SettingsRow
        {...searchableSetting("project-usage")}
        description={
          targets.length > 1
            ? gt("Token use in {environment}. Choose an environment to see another.", {
                environment: target?.label ?? "",
              })
            : gt("Token use by thread, as the providers reported it.")
        }
        status={
          usage.error
            ? gt("Could not load usage.")
            : usage.isPending && threads.length === 0
              ? gt("Loading usage…")
              : threads.length === 0
                ? gt("No reported token use yet.")
                : total === 0
                  ? null
                  : gt("{share} of it went to the coordinator conversation.", {
                      share: `${Math.round((coordinatorTotal / total) * 100)}%`,
                    })
        }
        control={
          threads.length > 0 ? (
            <span className="text-sm font-medium tabular-nums">{formatTokens(total)}</span>
          ) : null
        }
      >
        {threads.length > 0 && target ? (
          <ul className="mt-2 max-w-2xl divide-y divide-border rounded-lg border border-border pb-0 text-sm">
            {threads.slice(0, 50).map((thread) => (
              <li key={thread.threadId} className="flex min-w-0 items-center gap-3 px-3 py-2">
                <Link
                  to="/$environmentId/$threadId"
                  params={buildThreadRouteParams(
                    scopeThreadRef(target.environmentId, thread.threadId),
                  )}
                  className="min-w-0 flex-1 truncate hover:underline"
                >
                  {thread.title}
                </Link>
                {thread.archived ? (
                  <span className="shrink-0 text-xs text-muted-foreground">
                    <T>Archived</T>
                  </span>
                ) : null}
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  <T>
                    <Var>{formatTokens(thread.inputTokens)}</Var> in ·{" "}
                    <Var>{formatTokens(thread.outputTokens)}</Var> out
                  </T>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </SettingsRow>
    </SettingsSection>
  );
}
