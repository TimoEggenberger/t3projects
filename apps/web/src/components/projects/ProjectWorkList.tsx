import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { Link } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { msg, useGT, useMessages } from "gt-react";
import {
  ArrowUpRightIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleHelpIcon,
  CirclePauseIcon,
  GitBranchIcon,
  LoaderCircleIcon,
  PanelRightIcon,
  ShieldCheckIcon,
  WifiOffIcon,
} from "lucide-react";

import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadShells } from "../../state/entities";
import { useEnvironments } from "../../state/environments";
import { buildThreadRouteParams } from "../../threadRoutes";
import { cn } from "../../lib/utils";
import { ChildThreadApprovals } from "../chat/ChildThreadApprovals";
import { useProjectThreadFamily } from "./useProjectThreadFamily";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import {
  projectThreadGroup,
  projectWorkers,
  projectWorkStatus,
  type ProjectThreadGroup,
  type ProjectWorkStatus,
} from "@t3tools/client-runtime/state/project-coordinator";

const statusPresentation = {
  approval: {
    label: msg("Approval needed"),
    icon: ShieldCheckIcon,
    className: "text-warning-foreground",
  },
  question: {
    label: msg("Question open"),
    icon: CircleHelpIcon,
    className: "text-warning-foreground",
  },
  blocked: {
    label: msg("Waiting on dependency"),
    icon: CirclePauseIcon,
    className: "text-warning-foreground",
  },
  disconnected: {
    label: msg("Runner disconnected"),
    icon: WifiOffIcon,
    className: "text-muted-foreground",
  },
  failed: { label: msg("Run failed"), icon: CircleAlertIcon, className: "text-destructive" },
  running: {
    label: msg("In progress"),
    icon: LoaderCircleIcon,
    className: "text-info-foreground",
  },
  review: {
    label: msg("Run completed"),
    icon: CircleCheckIcon,
    className: "text-success-foreground",
  },
  stopped: { label: msg("Stopped"), icon: CirclePauseIcon, className: "text-muted-foreground" },
  idle: { label: msg("Idle"), icon: CircleDashedIcon, className: "text-muted-foreground" },
} satisfies Record<
  ProjectWorkStatus,
  { label: string; icon: typeof CircleCheckIcon; className: string }
>;

export function ProjectStatus({ status }: { status: ProjectWorkStatus }) {
  const resolve = useMessages();
  const { icon: Icon, label, className } = statusPresentation[status];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1.5 text-xs font-medium", className)}
    >
      <Icon aria-hidden className="size-3.5" />
      {resolve(label)}
    </span>
  );
}

const groups = [
  { id: "attention", label: msg("Needs you") },
  { id: "working", label: msg("Working") },
  { id: "inactive", label: msg("Inactive") },
  { id: "resolved", label: msg("Resolved") },
] as const satisfies readonly { id: ProjectThreadGroup; label: string }[];

const openGroupsSchema = Schema.Array(Schema.Literals(groups.map(({ id }) => id)));
const defaultOpenGroups: readonly ProjectThreadGroup[] = ["attention", "working"];

export function ProjectThreadsPanel({ coordinator }: { coordinator: ScopedThreadRef }) {
  useProjectThreadFamily(coordinator);
  const [openGroups, setOpenGroups] = useLocalStorage(
    `t3projects:open-thread-groups:${scopedThreadKey(coordinator)}`,
    defaultOpenGroups,
    openGroupsSchema,
  );
  const allThreads = useQuietThreadShells();
  const threads = projectWorkers(allThreads, coordinator);
  const childKeys = new Set(
    threads.map((thread) => scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))),
  );
  const resolve = useMessages();
  const { environments } = useEnvironments();
  const hosts = new Map(environments.map((host) => [host.environmentId, host.label]));
  const entries = threads.map((thread) => {
    const status = projectWorkStatus(thread);
    return { thread, status, group: projectThreadGroup(status) };
  });

  return (
    <div className="h-full min-h-0 space-y-3 overflow-auto p-3">
      {groups.map(({ id, label }) => {
        const title = resolve(label);
        const rows = entries
          .filter((entry) => entry.group === id)
          .toSorted((a, b) => b.thread.updatedAt.localeCompare(a.thread.updatedAt));
        return (
          <section
            key={id}
            aria-label={title}
            className="overflow-hidden rounded-lg border border-border"
          >
            <Collapsible
              open={openGroups.includes(id)}
              onOpenChange={(open) =>
                setOpenGroups((current) =>
                  open ? [...current, id] : current.filter((group) => group !== id),
                )
              }
            >
              <h2>
                <CollapsibleTrigger className="group flex w-full items-center gap-2 bg-muted/25 px-3 py-2.5 text-start text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <ChevronRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground group-data-panel-open:rotate-90"
                  />
                  <span className="flex-1">{title}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
                </CollapsibleTrigger>
              </h2>
              <CollapsiblePanel animate={false}>
                {id === "attention" && childKeys.size > 0 ? (
                  <div className="px-3 empty:hidden has-[section]:pt-2">
                    <ChildThreadApprovals threadRef={coordinator} childKeys={childKeys} />
                  </div>
                ) : null}
                {rows.length > 0 ? (
                  <ul className="divide-y divide-border border-t border-border">
                    {rows.map(({ thread, status }) => (
                      <ProjectWorkRow
                        key={scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))}
                        thread={thread}
                        status={status}
                        host={hosts.get(thread.environmentId)}
                        coordinator={coordinator}
                      />
                    ))}
                  </ul>
                ) : null}
              </CollapsiblePanel>
            </Collapsible>
          </section>
        );
      })}
    </div>
  );
}

function ProjectWorkRow({
  thread,
  status,
  host,
  coordinator,
}: {
  thread: EnvironmentThreadShell;
  status: ProjectWorkStatus;
  host: string | undefined;
  coordinator: ScopedThreadRef;
}) {
  const gt = useGT();
  const pr = thread.linkedPullRequest ?? thread.branchPullRequest;
  const canOpenBesideCoordinator = thread.environmentId === coordinator.environmentId;
  const OpenIcon = canOpenBesideCoordinator ? PanelRightIcon : ArrowUpRightIcon;
  return (
    <li className="flex min-w-0 items-center gap-2 bg-background pr-2">
      <Link
        to="/$environmentId/$threadId"
        params={buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id))}
        onClick={(event) => {
          if (
            !canOpenBesideCoordinator ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          ) {
            return;
          }
          event.preventDefault();
          useRightPanelStore.getState().openThread(coordinator, thread.id);
        }}
        className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="min-w-0 flex-1 basis-36">
          <div className="truncate text-sm font-medium">{thread.title}</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">{host ?? thread.environmentId}</span>
            {thread.branch ? <GitBranchIcon aria-hidden className="size-3 shrink-0" /> : null}
            {thread.branch ? <span className="truncate">{thread.branch}</span> : null}
          </div>
          {status === "failed" && thread.runtime?.lastError ? (
            <p className="mt-1 line-clamp-2 text-xs wrap-anywhere text-destructive">
              {thread.runtime.lastError}
            </p>
          ) : null}
        </div>
        <ProjectStatus status={status} />
        <OpenIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      </Link>
      {pr && /^https?:\/\//i.test(pr.url) ? (
        <a
          href={pr.url}
          target="_blank"
          rel="noreferrer"
          aria-label={gt("Open linked pull request")}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <PullRequestGlyph.pullRequest aria-hidden className="size-4" />
        </a>
      ) : null}
    </li>
  );
}
