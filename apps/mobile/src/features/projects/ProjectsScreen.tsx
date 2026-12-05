import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { useNavigation } from "@react-navigation/native";
import { part, plural, useGT, useMessages } from "gt-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { AppBar } from "../../components/ui/AppBar";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { RowPressable } from "../../components/ui/RowPressable";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { ProjectFavicon } from "../../components/ProjectFavicon";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { useProjectsReady } from "./useProjectsReady";
import { useProjectSummaries, type ProjectSummary } from "./useProjectSummaries";
import { PROJECT_STATUS_PRESENTATION } from "./projectStatusPresentation";

export function projectKeyOf(project: Pick<EnvironmentProject, "environmentId" | "id">) {
  return scopedProjectKey({ environmentId: project.environmentId, projectId: project.id });
}

/**
 * The Projects tab: one row per project, carrying what the coordinator and its workers are doing.
 * A project with a coordinator opens that conversation; one without opens its setup page.
 */
export function ProjectsScreen() {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const summaries = useProjectSummaries();
  const ready = useProjectsReady();
  const selectDetail = useSelectWorkspaceDetail();

  const openProject = (summary: ProjectSummary) => {
    const coordinator = summary.coordinator;
    if (coordinator !== undefined) {
      selectDetail({
        name: "Thread",
        params: {
          environmentId: String(coordinator.environmentId),
          threadId: String(coordinator.id),
        },
      });
      return;
    }
    navigation.navigate("ProjectSetup", { projectKey: projectKeyOf(summary.project) });
  };
  const addProject = () => navigation.navigate("AddProject");

  return (
    <View className="flex-1 bg-screen">
      <AppBar
        title={gt`Projects`}
        actions={[{ accessibilityLabel: gt`Add project`, icon: "plus", onPress: addProject }]}
      />
      <ScreenContent>
        {summaries.length === 0 && !ready ? (
          <View className="items-center py-16">
            <AppActivityIndicator colorClassName="accent-icon" />
          </View>
        ) : summaries.length === 0 ? (
          <ScrollView contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 24 }}>
            <View className="px-6 py-12">
              <EmptyState
                title={gt`Start with a project`}
                detail={gt`Add a repository or folder to give the coordinator a workspace for its tasks.`}
                actionLabel={gt`Add project`}
                onAction={addProject}
              />
            </View>
          </ScrollView>
        ) : (
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 96 }}
          >
            <View className="px-4 pt-1">
              <View className="overflow-hidden rounded-[22px] border-continuous bg-grouped-card">
                {summaries.map((summary, index) => (
                  <ProjectRow
                    key={projectKeyOf(summary.project)}
                    summary={summary}
                    separated={index > 0}
                    onPress={() => openProject(summary)}
                  />
                ))}
              </View>
              <View className="items-center pt-5">
                <Button
                  label={gt`Add project`}
                  accessibilityLabel={gt`Add project`}
                  onPress={addProject}
                />
              </View>
            </View>
          </ScrollView>
        )}
      </ScreenContent>
    </View>
  );
}

function ProjectRow(props: {
  readonly summary: ProjectSummary;
  readonly separated: boolean;
  readonly onPress: () => void;
}) {
  const m = useMessages();
  const gt = useGT();
  const { project, coordinator, status, workers, attentionCount } = props.summary;
  const presentation = status === null ? null : PROJECT_STATUS_PRESENTATION[status];
  const workersLine =
    workers.length === 0
      ? null
      : attentionCount > 0
        ? gt`${plural(
            { count: attentionCount },
            {
              one: part`${{ count: attentionCount }} thread needs you`,
              other: part`${{ count: attentionCount }} threads need you`,
            },
          )}`
        : gt`${plural(
            { count: workers.length },
            {
              one: part`${{ count: workers.length }} worker`,
              other: part`${{ count: workers.length }} workers`,
            },
          )}`;
  return (
    <RowPressable
      accessibilityRole="button"
      accessibilityLabel={[project.title, presentation ? m(presentation.label) : null, workersLine]
        .filter(Boolean)
        .join(", ")}
      onPress={props.onPress}
      className={props.separated ? "border-t border-border-subtle" : undefined}
    >
      <View className="min-h-18 flex-row items-center gap-3 px-4 py-3">
        <ProjectFavicon
          environmentId={project.environmentId}
          projectTitle={project.title}
          workspaceRoot={project.workspaceRoot}
          faviconPath={project.faviconPath}
          projectIcon={project.projectIcon}
          size={38}
        />
        <View className="min-w-0 flex-1">
          <Text className="font-t3-medium text-base text-foreground" numberOfLines={1}>
            {project.title}
          </Text>
          <View className="mt-0.5 flex-row items-center gap-1.5">
            {coordinator === undefined ? (
              <Text className="text-xs text-primary">{gt`Start a conversation`}</Text>
            ) : presentation === null ? null : (
              <>
                <SymbolView
                  name={presentation.icon}
                  size={12}
                  tintColorClassName={presentation.tone}
                />
                <Text className={`text-xs font-t3-medium ${presentation.tone}`}>
                  {m(presentation.label)}
                </Text>
              </>
            )}
            {workersLine === null ? null : (
              <>
                <Text className="text-xs text-foreground-muted">·</Text>
                <Text className="text-xs text-foreground-muted" numberOfLines={1}>
                  {workersLine}
                </Text>
              </>
            )}
          </View>
          <Text className="mt-0.5 text-xs text-foreground-muted" numberOfLines={1}>
            {project.workspaceRoot}
          </Text>
        </View>
        <SymbolView name="chevron.right" size={14} tintColorClassName="accent-chevron" />
      </View>
    </RowPressable>
  );
}
