import { EnvironmentId, ProviderInstanceId, RunId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { removeLocalStorageItem } from "../../hooks/useLocalStorage";
import { selectActiveRightPanelSurface, useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadShells } from "../../state/entities";
import { makeThreadFixture } from "../../test-fixtures";
import { ProjectThreadsPanel } from "./ProjectWorkList";

vi.mock("../../state/entities", { spy: true });
vi.mock("../../state/environments", () => ({
  useEnvironments: () => ({ environments: [] }),
}));
vi.mock("./useProjectThreadFamily", () => ({ useProjectThreadFamily: () => {} }));
vi.mock("../chat/ChildThreadApprovals", () => ({ ChildThreadApprovals: () => null }));

it("shows a standalone launch under Working and opens it beside its coordinator", async () => {
  const coordinator = {
    environmentId: EnvironmentId.make("local"),
    threadId: ThreadId.make("coordinator"),
  };
  const worker = makeThreadFixture({
    environmentId: coordinator.environmentId,
    id: ThreadId.make("audit"),
    title: "Audit checkout",
    launchedByThreadId: coordinator.threadId,
    runtime: {
      status: "preparing",
      activeRunId: RunId.make("audit-run"),
      providerInstanceId: ProviderInstanceId.make("codex"),
      providerName: null,
      lastError: null,
      updatedAt: "2026-11-30T20:12:45Z",
    },
  });
  vi.mocked(useQuietThreadShells).mockReturnValue([worker]);

  using cleanup = new DisposableStack();
  cleanup.defer(() => useRightPanelStore.getState().removeThread(coordinator));
  removeLocalStorageItem("t3projects:open-thread-groups:local:coordinator");
  cleanup.defer(() => removeLocalStorageItem("t3projects:open-thread-groups:local:coordinator"));
  await using screen = await render(<ProjectThreadsPanel coordinator={coordinator} />, {
    router: "/local/coordinator",
  });

  const working = screen.getByRole("region", { name: "Working" });
  const groupToggle = working.getByRole("button", { name: /^Working/ });
  const workerLink = working.getByRole("link", { name: /Audit checkout/ });
  await groupToggle.click();
  await expect.element(groupToggle).toHaveAttribute("aria-expanded", "false");
  await expect.element(workerLink).not.toBeInTheDocument();
  await groupToggle.click();
  await workerLink.click();
  expect(
    selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, coordinator),
  ).toMatchObject({ kind: "thread", threadId: worker.id });
  expect(screen.router?.state.location.pathname).toBe("/local/coordinator");
});
