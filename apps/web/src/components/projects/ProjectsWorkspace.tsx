import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { threadFamilyRead } from "@t3tools/client-runtime/state/threads";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  scopeProjectRef,
  scopedProjectKey,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/shell";
import {
  AuthOrchestrationOperateScope,
  projectCoordinatorId,
  type ScopedThreadRef,
  type ThreadId,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { Link, Navigate, useNavigate } from "@tanstack/react-router";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  FolderGit2Icon,
  Layers3Icon,
  MonitorIcon,
  PauseIcon,
  PlusIcon,
  WorkflowIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { openCommandPalette } from "../../commandPaletteBus";
import { isElectron } from "../../env";
import { useScratchProject } from "../../hooks/useScratchProject";
import { buildThreadRouteParams } from "../../threadRoutes";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import {
  useAllEnvironmentShellsBootstrapped,
  useProjects,
  useQuietThreadShells,
} from "../../state/entities";
import { useEnvironment, useEnvironments, usePrimaryEnvironmentId } from "../../state/environments";
import { useEnvironmentScope } from "../../state/session";
import { useEnvironmentShellStatus } from "../../state/shell";
import { threadEnvironment, threadFamilies } from "../../state/threads";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { useCoordinatorStart } from "./useCoordinatorStart";
import { useProjectThreadFamily } from "./useProjectThreadFamily";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import { Textarea } from "../ui/textarea";
import { ProjectStatus } from "./ProjectWorkList";
import {
  projectCoordinators,
  projectWorkStatus,
} from "@t3tools/client-runtime/state/project-coordinator";

function keyFor(project: EnvironmentProject) {
  return scopedProjectKey(scopeProjectRef(project.environmentId, project.id));
}

function addProject() {
  openCommandPalette({ open: "add-project", openProjectOverview: true });
}

export function ProjectsWorkspace({ projectKey }: { projectKey: string | undefined }) {
  const gt = useGT();
  const projects = useProjects()
    .filter((project) => project.archivedAt == null && !project.isScratch)
    .toSorted((first, second) => first.title.localeCompare(second.title));
  const loaded = useAllEnvironmentShellsBootstrapped();
  const primaryEnvironment = usePrimaryEnvironmentId();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const scratchTarget = scratchEnvironmentId(primaryEnvironment);
  const { environments } = useEnvironments();
  const coordinatorByProject = projectCoordinators(useQuietThreadShells());
  const hosts = new Map(environments.map((host) => [host.environmentId, host.label]));
  const selected = projects.find((project) => keyFor(project) === projectKey);
  const selectedCoordinator = selected ? coordinatorByProject.get(keyFor(selected)) : undefined;

  if (selectedCoordinator) {
    return (
      <Navigate
        to="/$environmentId/$threadId"
        params={buildThreadRouteParams(
          scopeThreadRef(selectedCoordinator.environmentId, selectedCoordinator.id),
        )}
        replace
      />
    );
  }

  return (
    <SidebarInset
      {...workspaceAreaProps("home", 1, gt("Projects"))}
      role="main"
      className="h-dvh min-h-0 overflow-hidden"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b border-border">
        {selected ? (
          <Button size="sm-touch" variant="ghost" render={<Link to="/" search={{}} />}>
            <ArrowLeftIcon aria-hidden />
            <T>Projects</T>
          </Button>
        ) : (
          <h1 className="flex items-center gap-2 text-sm font-medium">
            <Layers3Icon aria-hidden className="size-4 text-muted-foreground" />
            <T>Projects</T>
          </h1>
        )}
        {projects.length > 0 ? (
          <div className="ml-auto">
            <Button size="sm-touch" onClick={addProject}>
              <PlusIcon aria-hidden />
              <T>Add project</T>
            </Button>
          </div>
        ) : null}
      </WorkspacePageHeader>
      <div className="flex min-h-0 flex-1 overflow-auto bg-background scrollbar-gutter-both">
        {projects.length === 0 ? (
          <div className="m-auto w-full max-w-md px-6 py-12 text-center">
            <div className="mx-auto mb-5 grid size-12 place-items-center rounded-xl border border-border bg-muted">
              <WorkflowIcon aria-hidden className="size-6 text-foreground" />
            </div>
            <h2 className="text-2xl font-semibold tracking-tight">
              {loaded ? <T>Start with a project</T> : <T>Loading projects</T>}
            </h2>
            {loaded ? (
              <>
                <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
                  <T>
                    Add a repository or folder to give the coordinator a workspace for its tasks.
                  </T>
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Button onClick={addProject}>
                    <PlusIcon aria-hidden />
                    <T>Add project</T>
                  </Button>
                  {scratchTarget === null ? null : (
                    <Button
                      variant="outline"
                      onClick={() => void startScratchThread(scratchTarget)}
                    >
                      <T>Start without a project</T>
                    </Button>
                  )}
                </div>
              </>
            ) : null}
          </div>
        ) : selected ? (
          <ProjectSetup key={keyFor(selected)} project={selected} />
        ) : (
          <nav
            aria-label={gt("Project list")}
            className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-8 sm:py-9"
          >
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {projects.map((project) => (
                <ProjectListRow
                  key={keyFor(project)}
                  project={project}
                  coordinator={coordinatorByProject.get(keyFor(project))}
                  host={hosts.get(project.environmentId) ?? project.environmentId}
                />
              ))}
            </ul>
          </nav>
        )}
      </div>
    </SidebarInset>
  );
}

function ProjectListRow({
  project,
  coordinator,
  host,
}: {
  project: EnvironmentProject;
  coordinator: EnvironmentThreadShell | undefined;
  host: string;
}) {
  const resolve = useMessages();
  const { goal, paused } = useProjectOverview(project);
  const status = coordinator ? projectWorkStatus(coordinator) : null;
  const target = coordinator
    ? ({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(scopeThreadRef(coordinator.environmentId, coordinator.id)),
      } as const)
    : ({ to: "/", search: { project: keyFor(project) } } as const);
  return (
    <li>
      <Link
        {...target}
        className="group flex min-w-0 items-center gap-3 px-3 py-3 outline-none hover:bg-muted/55 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-4 sm:px-5 sm:py-4"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted/55 text-muted-foreground">
          <FolderGit2Icon aria-hidden className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-sm font-medium">{project.title}</span>
            {paused ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                <PauseIcon aria-hidden className="size-3" />
                <T>Paused</T>
              </span>
            ) : null}
          </span>
          {goal ? (
            <span className="mt-0.5 block truncate text-xs text-foreground/80">{goal}</span>
          ) : null}
          <span className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <span className="max-w-1/2 shrink-0 truncate">{host}</span>
            <span aria-hidden>·</span>
            <span className="truncate font-mono">{project.workspaceRoot}</span>
          </span>
          {status && status !== "idle" && status !== "review" ? (
            <ProjectStatus status={status} />
          ) : null}
        </span>
        <span className="hidden shrink-0 text-xs font-medium text-muted-foreground group-hover:text-foreground sm:inline sm:text-sm">
          {coordinator ? <T>Open conversation</T> : resolve(msg("Open project"))}
        </span>
        <ArrowRightIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
        />
      </Link>
    </li>
  );
}

function useProjectOverview(project: EnvironmentProject) {
  const settings = useEnvironment(project.environmentId)?.serverConfig?.settings;
  const resolved = settings ? resolveProjectSettings(settings, project.id).settings : null;
  return { goal: resolved?.projectGoal ?? "", paused: resolved?.projectPaused ?? false };
}

function ProjectSetup({
  project,
  generation = 0,
}: {
  project: EnvironmentProject;
  generation?: number;
}) {
  const threadId = projectCoordinatorId(project.id, generation);
  const coordinatorRef = scopeThreadRef(project.environmentId, threadId);
  const shellLive = useEnvironmentShellStatus(project.environmentId) === "live";
  useProjectThreadFamily(coordinatorRef);
  const familyAtom = threadFamilies.familyAtom(project.environmentId, threadId);
  const family = useAtomValue(familyAtom);
  const subjectStatus = AsyncResult.isSuccess(family)
    ? family.value.familySubjectStatus
    : undefined;
  const familyLoading = threadFamilyRead(family) === "pending";
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- revalidate a cached coordinator when its project setup is opened
  useEffect(() => {
    if (shellLive && threadFamilyRead(appAtomRegistry.get(familyAtom)) === "settled") {
      threadFamilies.refresh(appAtomRegistry, project.environmentId, threadId);
    }
  }, [familyAtom, project.environmentId, shellLive, threadId]);
  const environment = useEnvironment(project.environmentId);

  if (subjectStatus === "deleted") {
    return <ProjectSetup project={project} generation={generation + 1} />;
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:px-8 sm:py-9">
      <div>
        <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">
          {project.title}
        </h1>
        <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <MonitorIcon aria-hidden className="size-3.5 shrink-0" />
          <span className="max-w-1/2 shrink-0 truncate">
            {environment?.label ?? project.environmentId}
          </span>
          <span aria-hidden>·</span>
          <span className="truncate font-mono">{project.workspaceRoot}</span>
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card">
        {subjectStatus === "archived" ? (
          <RestoreCoordinator coordinator={coordinatorRef} />
        ) : shellLive && familyLoading ? (
          <p role="status" className="px-4 py-3 text-sm text-muted-foreground">
            <T>Checking for an existing conversation…</T>
          </p>
        ) : (
          <StartCoordinator project={project} connected={shellLive} threadId={threadId} />
        )}
      </div>
    </div>
  );
}

function RestoreCoordinator({ coordinator }: { coordinator: ScopedThreadRef }) {
  const gt = useGT();
  const resolve = useMessages();
  const canOperate = useEnvironmentScope(coordinator.environmentId, AuthOrchestrationOperateScope);
  const unarchive = useOrchestrationCommand(threadEnvironment.unarchive, { reportFailure: false });
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const restore = async () => {
    setPending(true);
    setError(null);
    const result = await unarchive({
      environmentId: coordinator.environmentId,
      input: { threadId: coordinator.threadId },
    });
    setPending(false);
    if (result._tag === "Failure") {
      setError(
        thrownErrorMessage(squashAtomCommandFailure(result), resolve) ??
          gt("Could not restore the coordinator."),
      );
      return;
    }
    await navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(coordinator),
      replace: true,
    });
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <p className="text-sm text-muted-foreground">
        <T>This conversation is archived.</T>
      </p>
      <Button
        variant="outline"
        size="sm-touch"
        disabled={!canOperate || pending}
        onClick={() => void restore()}
      >
        <T>Restore conversation</T>
      </Button>
      {error ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function StartCoordinator({
  project,
  connected,
  threadId,
}: {
  project: EnvironmentProject;
  connected: boolean;
  threadId: ThreadId;
}) {
  const gt = useGT();
  const labelId = useId();
  const { modelSelection, modelProvider, unavailable, start } = useCoordinatorStart(
    project,
    connected,
  );
  const [brief, setBrief] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const submitting = useRef(false);

  const send = async () => {
    const text = brief.trim();
    if (unavailable || !text || submitting.current) return;
    submitting.current = true;
    setSending(true);
    setError(null);
    const failure = await start(threadId, text);
    submitting.current = false;
    setSending(false);
    setError(failure);
  };

  return (
    <form
      className="space-y-3 p-4 sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <label htmlFor={labelId} className="block text-sm font-medium">
        <T>What should the project do first?</T>
      </label>
      <Textarea
        id={labelId}
        placeholder={gt("Give the coordinator a goal and how you’ll know it’s done…")}
        value={brief}
        rows={3}
        maxLength={24000}
        readOnly={sending}
        onChange={(event) => setBrief(event.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {unavailable ??
            (modelProvider && modelSelection ? (
              <T>
                <Var>{modelProvider.displayName}</Var> · <Var>{modelSelection.model}</Var>
              </T>
            ) : null)}
        </p>
        <Button type="submit" size="sm-touch" disabled={sending || !!unavailable || !brief.trim()}>
          {sending ? <T>Starting…</T> : <T>Start coordination</T>}
          <ArrowRightIcon aria-hidden />
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
