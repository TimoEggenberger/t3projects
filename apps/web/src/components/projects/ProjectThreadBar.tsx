import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { ArrowLeftIcon, PauseIcon, Settings2Icon } from "lucide-react";
import { useState } from "react";

import { reportProjectFailure } from "../../hooks/useProjectGroupUpdate";
import { projectEnvironment } from "../../state/projects";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { Button } from "../ui/button";

export function ProjectThreadBar({
  project,
  settingsSearch,
  paused,
}: {
  project: EnvironmentProject | null;
  /** This coordinator's own checkout, so its settings act on this project alone. */
  settingsSearch: { project: string; machine: string; checkout: string } | null;
  paused: boolean;
}) {
  const gt = useGT();
  return (
    <div className="shrink-0 border-y border-border bg-muted/30">
      <div className="flex items-center justify-between gap-2 px-3 py-1 sm:px-5">
        <Button size="sm-touch" variant="ghost" render={<Link to="/" search={{}} />}>
          <ArrowLeftIcon aria-hidden />
          <T>Project overview</T>
        </Button>
        {settingsSearch ? (
          <Button
            size="sm-touch"
            variant="ghost"
            render={<Link to="/settings/projects" search={settingsSearch} />}
            aria-label={gt("Project settings")}
          >
            <Settings2Icon aria-hidden />
            <span className="max-sm:sr-only">
              <T>Project settings</T>
            </span>
          </Button>
        ) : null}
      </div>
      {paused && project ? <PausedNotice project={project} /> : null}
    </div>
  );
}

function PausedNotice({ project }: { project: EnvironmentProject }) {
  const gt = useGT();
  const updateProject = useOrchestrationCommand(projectEnvironment.update, {
    reportFailure: false,
  });
  const [pending, setPending] = useState(false);
  const resume = async () => {
    setPending(true);
    const result = await updateProject({
      environmentId: project.environmentId,
      input: { projectId: project.id, paused: false },
    });
    setPending(false);
    if (result._tag === "Failure") reportProjectFailure(gt("Could not resume the project"), result);
  };
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-sm sm:px-5"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 text-muted-foreground">
        <PauseIcon aria-hidden className="size-4 shrink-0" />
        <T>
          This project is paused. New messages, threads and scheduled runs wait until you resume.
        </T>
      </span>
      <Button size="sm" disabled={pending} onClick={() => void resume()}>
        <T>Resume</T>
      </Button>
    </div>
  );
}
