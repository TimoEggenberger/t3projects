import { useConnectionsReady, useWorkspaceState } from "../../state/workspace";

/**
 * Whether every connected environment has delivered the snapshot a project list comes from.
 * Until it has, an empty list means "still loading" rather than "nothing here".
 */
export function useProjectsReady() {
  const ready = useConnectionsReady();
  const { state } = useWorkspaceState();
  return ready && state.hasLoadedShellSnapshot && !state.hasPendingShellSnapshot;
}
