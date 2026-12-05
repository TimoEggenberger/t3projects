import { assert, it } from "@effect/vitest";
import {
  CommandId,
  MessageId,
  ProjectId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as ProviderAdapter from "@t3tools/provider-core/server/ProviderAdapter";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import { CodexProviderCapabilitiesV2 } from "./Adapters/CodexAdapterV2.ts";
import * as Orchestrator from "./Orchestrator.ts";
import { pausedProjectIds } from "./ProjectPauseReactor.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import * as ProviderAdapterRegistry from "./ProviderAdapterRegistry.ts";
import * as ProviderReplayHarness from "./testkit/ProviderReplayHarness.ts";

const instanceId = ProviderInstanceId.make("codex");
const pausedProject = ProjectId.make("project:paused");
const openProject = ProjectId.make("project:open");
const adapter = {
  instanceId,
  driver: ProviderDriverKind.make("codex"),
  getCapabilities: () => Effect.succeed(CodexProviderCapabilitiesV2),
  planSelectionTransition: () => Effect.succeed({ type: "apply_on_next_turn" as const }),
  openSession: () => Effect.die("No provider process needed for these commands"),
} as ProviderAdapter.ProviderAdapterV2["Service"];
const layerDatabase = SqlitePersistence.layerMemory;
const layerTest = Layer.mergeAll(
  layerDatabase,
  ProjectionStore.layer.pipe(Layer.provide(NodeCrypto.layerDigest), Layer.provide(layerDatabase)),
  ProviderReplayHarness.layerWithRegistry(
    { name: "project-pause" },
    ProviderAdapterRegistry.layerFromAdapters([adapter]),
    {
      databaseLayer: layerDatabase,
      runEffectWorker: false,
      serverSettings: { projectSettingsOverrides: { [pausedProject]: { projectPaused: true } } },
    },
  ),
);

const createThread = (threadId: ThreadId, projectId: ProjectId) =>
  Effect.gen(function* () {
    const orchestrator = yield* Orchestrator.OrchestratorV2;
    yield* orchestrator.dispatch({
      type: "thread.create",
      commandId: CommandId.make(`create:${threadId}`),
      threadId,
      projectId,
      title: "Worker",
      modelSelection: { instanceId, model: "gpt-5" },
      runtimeMode: "approval-required",
      interactionMode: "default",
      branch: null,
      worktreePath: null,
      createdBy: "user",
      creationSource: "web",
    });
  });

const sendMessage = (threadId: ThreadId, id: string) => ({
  type: "message.dispatch" as const,
  commandId: CommandId.make(`send:${id}`),
  threadId,
  messageId: MessageId.make(`message:${id}`),
  text: id,
  attachments: [],
  dispatchMode: { type: "start_immediately" as const },
  createdBy: "user" as const,
  creationSource: "web" as const,
});

it.layer(layerTest)("paused project", (it) => {
  it.effect("refuses new work in a paused project and leaves other projects running", () =>
    Effect.gen(function* () {
      const orchestrator = yield* Orchestrator.OrchestratorV2;
      const paused = ThreadId.make("thread:paused");
      const open = ThreadId.make("thread:open");
      // Creating a thread starts no work, so it stays open while the project is paused.
      yield* createThread(paused, pausedProject);
      yield* createThread(open, openProject);

      const refused = yield* orchestrator.dispatch(sendMessage(paused, "paused")).pipe(Effect.flip);
      assert.equal(refused._tag, "OrchestratorProjectPausedError");
      assert.lengthOf((yield* orchestrator.getThreadRecords(paused, ["runs"])).runs, 0);
      // A refusal records no receipt, so the same command is refused again rather than replayed.
      const retried = yield* orchestrator.dispatch(sendMessage(paused, "paused")).pipe(Effect.flip);
      assert.equal(retried._tag, "OrchestratorProjectPausedError");

      yield* orchestrator.dispatch(sendMessage(open, "open"));
      assert.lengthOf((yield* orchestrator.getThreadRecords(open, ["runs"])).runs, 1);
    }),
  );
});

it("lists only projects whose own override pauses them", () => {
  assert.deepEqual(
    [
      ...pausedProjectIds({
        projectSettingsOverrides: {
          [pausedProject]: { projectPaused: true },
          [openProject]: { projectPaused: false },
        },
      }),
    ],
    [pausedProject],
  );
});
