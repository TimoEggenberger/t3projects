import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { ProjectThreadGroup } from "@t3tools/client-runtime/state/project-coordinator";
import { useNavigation } from "@react-navigation/native";
import { msg, useGT, useMessages } from "gt-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SymbolView, type AppSymbolName } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { EmptyState } from "../../components/ui/EmptyState";
import { RowPressable } from "../../components/ui/RowPressable";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { useEnvironments } from "../../state/environments";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { PROJECT_STATUS_PRESENTATION } from "./projectStatusPresentation";
import { projectKeyOf } from "./ProjectsScreen";
import { useProjectSummaries, useProjectThreadFamily } from "./useProjectSummaries";

const GROUPS = [
  { id: "attention", label: msg("Needs you") },
  { id: "working", label: msg("Working", { $context: "group of threads under way" }) },
  { id: "inactive", label: msg("Inactive") },
  { id: "resolved", label: msg("Ready to review") },
] as const satisfies ReadonlyArray<{ readonly id: ProjectThreadGroup; readonly label: string }>;

/**
 * A project's workers, grouped by what they need from a person, newest first inside a group.
 * Tapping one opens it in the detail column beside the coordinator.
 */
export function ProjectWorkersScreen(props: { readonly projectKey: string }) {
  const gt = useGT();
  const m = useMessages();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const selectDetail = useSelectWorkspaceDetail();
  const { environments } = useEnvironments();
  const summary =
    useProjectSummaries().find((entry) => projectKeyOf(entry.project) === props.projectKey) ?? null;
  const hosts = new Map(environments.map((entry) => [entry.environmentId, entry.label]));
  const workers = summary?.workers ?? [];
  // A settled worker can be paged out of the live shell; its coordinator's family still has the row.
  useProjectThreadFamily(
    summary?.coordinator?.environmentId ?? null,
    summary?.coordinator?.id ?? null,
  );

  return (
    <View className="flex-1 bg-sheet">
      <SheetHeader title={gt("Workers")} onClose={() => navigation.goBack()} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
      >
        {workers.length === 0 ? (
          <View className="px-6 py-10">
            <EmptyState
              title={gt("No workers yet")}
              detail={gt(
                "When the coordinator starts a thread for a piece of the work, it appears here with what it needs from you.",
              )}
              variant="plain"
            />
          </View>
        ) : (
          <View className="gap-4 px-4 pt-2">
            {GROUPS.map((group) => {
              const rows = workers.filter((row) => row.group === group.id);
              if (rows.length === 0) return null;
              return (
                <View key={group.id} className="gap-2">
                  <View className="flex-row items-center justify-between px-1">
                    <Text className="font-t3-medium text-sm text-foreground-muted">
                      {m(group.label)}
                    </Text>
                    <Text className="text-xs tabular-nums text-foreground-muted">
                      {rows.length}
                    </Text>
                  </View>
                  <View className="overflow-hidden rounded-[22px] border-continuous bg-grouped-card">
                    {rows.map((row, index) => {
                      const presentation = PROJECT_STATUS_PRESENTATION[row.status];
                      return (
                        <WorkerRow
                          key={scopedThreadKey(
                            scopeThreadRef(row.thread.environmentId, row.thread.id),
                          )}
                          thread={row.thread}
                          host={hosts.get(row.thread.environmentId) ?? row.thread.environmentId}
                          separated={index > 0}
                          statusLabel={m(presentation.label)}
                          statusIcon={presentation.icon}
                          statusTone={presentation.tone}
                          onPress={() =>
                            selectDetail({
                              name: "Thread",
                              params: {
                                environmentId: String(row.thread.environmentId),
                                threadId: String(row.thread.id),
                              },
                            })
                          }
                        />
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function WorkerRow(props: {
  readonly thread: EnvironmentThreadShell;
  readonly host: string;
  readonly separated: boolean;
  readonly statusLabel: string;
  readonly statusIcon: AppSymbolName;
  readonly statusTone: string;
  readonly onPress: () => void;
}) {
  const failed = props.thread.latestRun?.status === "failed";
  return (
    <RowPressable
      accessibilityRole="button"
      accessibilityLabel={`${props.thread.title}, ${props.statusLabel}`}
      onPress={props.onPress}
      className={props.separated ? "border-t border-border-subtle" : undefined}
    >
      <View className="gap-1 px-4 py-3">
        <Text className="font-t3-medium text-base text-foreground" numberOfLines={2}>
          {props.thread.title}
        </Text>
        <View className="flex-row items-center gap-1.5">
          <Text className="text-xs text-foreground-muted" numberOfLines={1}>
            {props.host}
          </Text>
          {props.thread.branch === null ? null : (
            <>
              <Text className="text-xs text-foreground-muted">·</Text>
              <SymbolView
                name="arrow.triangle.branch"
                size={11}
                tintColorClassName="accent-icon-muted"
              />
              <Text className="min-w-0 shrink text-xs text-foreground-muted" numberOfLines={1}>
                {props.thread.branch}
              </Text>
            </>
          )}
        </View>
        <View className="flex-row items-center gap-1.5">
          <SymbolView name={props.statusIcon} size={12} tintColorClassName={props.statusTone} />
          <Text className={`text-xs font-t3-medium ${props.statusTone}`}>{props.statusLabel}</Text>
        </View>
        {failed && props.thread.runtime?.lastError ? (
          <Text className="text-xs text-danger-foreground" numberOfLines={2}>
            {props.thread.runtime.lastError}
          </Text>
        ) : null}
      </View>
    </RowPressable>
  );
}
