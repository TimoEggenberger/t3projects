import {
  DEFAULT_SERVER_SETTINGS,
  isProjectCoordinator,
  type EnvironmentId,
  type ProjectId,
  type ThreadId,
} from "@t3tools/contracts";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useNavigation } from "@react-navigation/native";
import { part, plural, T, useGT } from "gt-react-native";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { RowPressable } from "../../components/ui/RowPressable";
import { SymbolView } from "../../components/ui/AppSymbol";
import { useEnvironmentServerConfig, useProject } from "../../state/entities";
import { useSelectWorkspaceTab } from "../layout/workspace/useSelectWorkspaceTab";
import { openSettings } from "../settings/settings-navigation";
import { useSettingsEnvironmentFilter } from "../settings/settings-environment-filter";
import { projectKeyOf } from "./ProjectsScreen";
import { useProjectSummaries } from "./useProjectSummaries";

/**
 * The bar above a project coordinator's conversation: back to Projects, its workers, and the
 * project's settings. A paused project says so here, because new work silently waits otherwise.
 */
export function CoordinatorThreadBar(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly projectId: ProjectId;
}) {
  const project = useProject({
    environmentId: props.environmentId,
    projectId: props.projectId,
  });
  const summaries = useProjectSummaries();
  const config = useEnvironmentServerConfig(props.environmentId);
  if (!isProjectCoordinator(props.projectId, props.threadId) || project === null) return null;
  const key = projectKeyOf(project);
  const summary = summaries.find((entry) => projectKeyOf(entry.project) === key) ?? null;
  const settings = resolveProjectSettings(
    config?.settings ?? DEFAULT_SERVER_SETTINGS,
    props.projectId,
    project,
  ).settings;
  return (
    <CoordinatorThreadBarContent
      projectKey={key}
      workerCount={summary?.workers.length ?? 0}
      attentionCount={summary?.attentionCount ?? 0}
      paused={settings.projectPaused}
    />
  );
}

function CoordinatorThreadBarContent(props: {
  readonly projectKey: string;
  readonly workerCount: number;
  readonly attentionCount: number;
  readonly paused: boolean;
}) {
  const gt = useGT();
  const navigation = useNavigation();
  const selectTab = useSelectWorkspaceTab();
  const { selectProject } = useSettingsEnvironmentFilter();
  const openProjectSettings = () => {
    selectProject(props.projectKey);
    openSettings(navigation, "SettingsProjectOverview");
  };
  return (
    <View className="border-b border-border-subtle bg-muted/40">
      <View className="flex-row items-center gap-1.5 px-3 py-1.5">
        <RowPressable
          accessibilityRole="button"
          accessibilityLabel={gt`Projects`}
          onPress={() => selectTab("projects")}
          className="rounded-lg"
        >
          <View className="flex-row items-center gap-1 px-2 py-1">
            <SymbolView name="chevron.left" size={13} tintColorClassName="accent-primary" />
            <Text className="font-t3-medium text-sm text-primary">{gt`Projects`}</Text>
          </View>
        </RowPressable>
        <View className="flex-1" />
        <RowPressable
          accessibilityRole="button"
          accessibilityLabel={gt`Project workers`}
          onPress={() => navigation.navigate("ProjectWorkers", { projectKey: props.projectKey })}
          className="rounded-full"
        >
          <View className="flex-row items-center gap-1.5 rounded-full bg-card px-3 py-1">
            <SymbolView name="text.alignleft" size={13} tintColorClassName="accent-icon-muted" />
            <Text className="text-sm text-foreground">{gt`Workers`}</Text>
            <Text className="text-xs tabular-nums text-foreground-muted">{props.workerCount}</Text>
            {props.attentionCount === 0 ? null : (
              <Text className="text-xs font-t3-medium text-warning-foreground">
                {gt`${plural(
                  { count: props.attentionCount },
                  {
                    one: part`${{ count: props.attentionCount }} needs you`,
                    other: part`${{ count: props.attentionCount }} need you`,
                  },
                )}`}
              </Text>
            )}
          </View>
        </RowPressable>
        <RowPressable
          accessibilityRole="button"
          accessibilityLabel={gt`Project settings`}
          onPress={openProjectSettings}
          className="rounded-lg"
        >
          <View className="px-2 py-1">
            <SymbolView name="slider.horizontal.3" size={17} tintColorClassName="accent-icon" />
          </View>
        </RowPressable>
      </View>
      {props.paused ? (
        <View
          accessibilityRole="alert"
          className="flex-row items-center gap-2 border-t border-border-subtle bg-warning/15 px-3 py-2"
        >
          <SymbolView name="pause" size={13} tintColorClassName="accent-warning" />
          <Text className="min-w-0 flex-1 text-xs text-warning-foreground">
            <T>This project is paused. New messages and workers wait until you resume it.</T>
          </Text>
          <Button
            label={gt`Resume in settings`}
            accessibilityLabel={gt`Resume the project in its settings`}
            size="compact"
            onPress={openProjectSettings}
          />
        </View>
      ) : null}
    </View>
  );
}
