import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import {
  DEFAULT_SERVER_SETTINGS,
  PROJECT_GOAL_MAX_LENGTH,
  PROJECT_INSTRUCTIONS_MAX_LENGTH,
  PROJECT_MEMORY_MAX_LENGTH,
  type ServerSettingsPatch,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useNavigation } from "@react-navigation/native";
import { T, useGT } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText as Text, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import * as Dialog from "../../components/ui/Dialog";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { ProjectFavicon } from "../../components/ProjectFavicon";
import { useEnvironmentServerConfig, useThreadShell } from "../../state/entities";
import { coordinatorThreadId } from "../projects/useCoordinatorStart";
import { projectKeyOf } from "../projects/ProjectsScreen";
import { useProjectThreadFamily } from "../projects/useProjectSummaries";
import { SettingsScreen } from "./components/SettingsScreen";
import { SettingsSection } from "./components/SettingsSection";
import {
  planMobileScopedSettingsPatch,
  resolveMobileSettingsTargets,
} from "./settings-scoped-server";
import { useSettingsEnvironmentFilter, type SettingsTarget } from "./settings-environment-filter";
import { useSettingsWriter } from "./useSettingsWriter";

type ProjectTextSetting = "projectGoal" | "projectInstructions" | "projectMemory";

/**
 * What a project's coordinator receives: its goal, standing instructions and memory, plus the
 * pause switch. The Settings scope filter has already chosen the project.
 */
export function SettingsProjectCoordinatorRouteScreen() {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const { availableTargets, selectedTargets, projectGroups, selectedProjectKey } =
    useSettingsEnvironmentFilter();
  const selectedEnvironmentIds = new Set(selectedTargets.map((entry) => entry.environmentId));
  const group = projectGroups.find((entry) => entry.key === selectedProjectKey);
  const members =
    group?.members
      .map((entry) => entry.project)
      .filter((project) => selectedEnvironmentIds.has(project.environmentId)) ?? [];

  return (
    <SettingsScreen title={gt("Coordinator")}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerClassName="gap-6 px-5 pt-4"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 18 }}
      >
        {members.length === 0 ? (
          <Text className="px-2 text-base text-foreground-muted">
            <T>Choose a project with the filter above to edit what its coordinator receives.</T>
          </Text>
        ) : (
          <ProjectCoordinatorContent
            key={`${selectedProjectKey}:${members.map((member) => member.id).join(",")}`}
            members={members}
            targets={availableTargets}
          />
        )}
      </ScrollView>
    </SettingsScreen>
  );
}

function ProjectCoordinatorContent(props: {
  readonly members: readonly EnvironmentProject[];
  readonly targets: ReadonlyArray<SettingsTarget>;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const write = useSettingsWriter();
  const member = props.members[0]!;
  const config = useEnvironmentServerConfig(member.environmentId);
  const coordinatorThread = useThreadShell(
    scopeThreadRef(member.environmentId, coordinatorThreadId(member)),
  );
  useProjectThreadFamily(
    member.environmentId,
    coordinatorThread === null ? null : coordinatorThread.id,
  );
  const settings = resolveProjectSettings(
    config?.settings ?? DEFAULT_SERVER_SETTINGS,
    member.id,
    member,
  ).settings;
  const settingsTargets = resolveMobileSettingsTargets(props.targets, props.members);
  const [pending, setPending] = useState(false);
  const projectKey = projectKeyOf(member);

  // Each project keeps its own text, so the write lands in that project's settings overrides.
  const save = async (patch: ServerSettingsPatch) => {
    setPending(true);
    await write(settingsTargets, planMobileScopedSettingsPatch(settingsTargets, true, patch));
    setPending(false);
  };

  const openCoordinator = () => {
    if (coordinatorThread === null) {
      navigation.navigate("ProjectSetup", { projectKey });
      return;
    }
    navigation.navigate("ProjectWorkers", { projectKey });
  };

  return (
    <>
      <View className="flex-row items-center gap-4 px-2">
        <ProjectFavicon
          environmentId={member.environmentId}
          projectTitle={member.title}
          workspaceRoot={member.workspaceRoot}
          faviconPath={member.faviconPath}
          projectIcon={member.projectIcon}
          size={44}
        />
        <View className="min-w-0 flex-1">
          <Text className="text-xl font-t3-semibold text-foreground" numberOfLines={2}>
            {member.title}
          </Text>
          <Text className="text-sm text-foreground-muted" numberOfLines={1}>
            {member.workspaceRoot}
          </Text>
        </View>
      </View>

      <SettingsSection title={gt("Conversation")}>
        <ListActionRow
          icon="text.bubble"
          label={
            coordinatorThread === null ? gt("Start the coordinator") : gt("Open the coordinator")
          }
          description={
            coordinatorThread === null
              ? gt("Give the project a first goal, and its coordinator starts the work.")
              : gt("The conversation that plans this project's work and starts its threads.")
          }
          onPress={openCoordinator}
        />
        <ListActionRow
          icon="arrow.clockwise"
          label={gt("Restart the conversation")}
          description={gt(
            "Starts a fresh conversation that reads the goal, instructions and memory. The current one is archived.",
          )}
          disabled={pending || coordinatorThread === null}
          onPress={() =>
            Dialog.confirm({
              title: gt("Restart the conversation"),
              message: gt(
                "The current conversation is archived and a new one starts with the project's context. Archived chats stay available.",
              ),
              confirmText: gt("Restart"),
              destructive: true,
              onConfirm: () => navigation.navigate("ProjectSetup", { projectKey }),
            })
          }
        />
        <ListActionRow
          icon={settings.projectPaused ? "play" : "pause"}
          label={settings.projectPaused ? gt("Resume the project") : gt("Pause the project")}
          description={
            settings.projectPaused
              ? gt(
                  "Paused. New messages, threads and scheduled runs wait until you resume, and running threads were stopped.",
                )
              : gt(
                  "Stops the coordinator and every running thread, and holds new work until you resume.",
                )
          }
          disabled={pending}
          onPress={() => void save({ projectPaused: !settings.projectPaused })}
        />
      </SettingsSection>

      <ProjectTextSetting
        title={gt("Goal")}
        description={gt("One line every thread sees, and the project list shows.")}
        setting="projectGoal"
        value={settings.projectGoal}
        maxLength={PROJECT_GOAL_MAX_LENGTH}
        placeholder={gt("Ship the billing API v2 across backend, web and iOS")}
        onSave={(value) => void save({ projectGoal: value })}
      />
      <ProjectTextSetting
        title={gt("Instructions")}
        description={gt(
          "Standing rules every new thread receives, including the coordinator. Rules for one repository belong in its AGENTS.md.",
        )}
        setting="projectInstructions"
        value={settings.projectInstructions}
        maxLength={PROJECT_INSTRUCTIONS_MAX_LENGTH}
        multiline
        placeholder={gt(
          "What the project is for, where work happens, how a thread checks its work, and what needs your go-ahead.",
        )}
        onSave={(value) => void save({ projectInstructions: value })}
      />
      <ProjectTextSetting
        title={gt("Memory")}
        description={gt(
          "Notes agents keep for later threads: decisions, requirements and pitfalls. Ask any thread in the project to remember or forget something.",
        )}
        setting="projectMemory"
        value={settings.projectMemory}
        maxLength={PROJECT_MEMORY_MAX_LENGTH}
        multiline
        placeholder={gt("Nothing saved yet.")}
        onSave={(value) => void save({ projectMemory: value })}
      />
    </>
  );
}

function ProjectTextSetting(props: {
  readonly title: string;
  readonly description: string;
  readonly setting: ProjectTextSetting;
  readonly value: string;
  readonly maxLength: number;
  readonly placeholder: string;
  readonly multiline?: boolean;
  readonly onSave: (value: string) => void;
}) {
  const gt = useGT();
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? props.value;
  const dirty = draft !== null && text.trim() !== props.value;
  return (
    <SettingsSection title={props.title}>
      <View className="gap-2 p-4">
        <Text className="text-sm leading-normal text-foreground-muted">{props.description}</Text>
        <AppTextInput
          accessibilityLabel={props.title}
          className={
            props.multiline
              ? "min-h-32 rounded-xl border-continuous bg-card px-3 py-2 text-base text-foreground"
              : "min-h-11 rounded-xl border-continuous bg-card px-3 text-base text-foreground"
          }
          value={text}
          onChangeText={setDraft}
          multiline={props.multiline ?? false}
          maxLength={props.maxLength}
          textAlignVertical={props.multiline ? "top" : undefined}
          placeholder={props.placeholder}
        />
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xs tabular-nums text-foreground-muted">
            {gt("{used} of {max} characters", {
              used: text.length.toLocaleString(),
              max: props.maxLength.toLocaleString(),
            })}
          </Text>
          {dirty ? (
            <View className="flex-row gap-2">
              <Button label={gt("Discard")} size="compact" onPress={() => setDraft(null)} />
              <Button
                label={gt("Save")}
                size="compact"
                tone="primary"
                onPress={() => {
                  props.onSave(text.trim());
                  setDraft(null);
                }}
              />
            </View>
          ) : null}
        </View>
      </View>
    </SettingsSection>
  );
}
