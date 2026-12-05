import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { useNavigation } from "@react-navigation/native";
import { T, useGT } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppBar } from "../../components/ui/AppBar";
import { AppText as Text, AppTextInput } from "../../components/ui/AppText";
import { Button } from "../../components/ui/Button";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { ScreenScrollView as ScrollView } from "../../components/ui/ScreenScrollView";
import { useEnvironmentServerConfig, useProjects, useThreadShell } from "../../state/entities";
import { useEnvironments } from "../../state/environments";
import { useSelectWorkspaceDetail } from "../layout/workspace/useSelectWorkspaceDetail";
import { projectKeyOf } from "./ProjectsScreen";
import { coordinatorThreadId, useCoordinatorStart } from "./useCoordinatorStart";

/** The page a project without a coordinator opens: one brief, then the conversation starts. */
export function ProjectSetupScreen(props: { readonly projectKey: string }) {
  const project = useProjects().find((candidate) => projectKeyOf(candidate) === props.projectKey);
  if (project === undefined) return <MissingProject />;
  return <ProjectSetupContent project={project} />;
}

function MissingProject() {
  const gt = useGT();
  const navigation = useNavigation();
  return (
    <View className="flex-1 bg-screen">
      <AppBar title={gt("Project")} onBack={() => navigation.goBack()} />
      <ScreenContent>
        <View className="px-6 py-12">
          <Text className="text-center text-base text-foreground-muted">
            <T>This project is no longer available on a connected environment.</T>
          </Text>
        </View>
      </ScreenContent>
    </View>
  );
}

function ProjectSetupContent(props: { readonly project: EnvironmentProject }) {
  const gt = useGT();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const selectDetail = useSelectWorkspaceDetail();
  const { start, unavailable } = useCoordinatorStart(props.project);
  const { environments } = useEnvironments();
  const serverConfig = useEnvironmentServerConfig(props.project.environmentId);
  const environmentLabel =
    environments.find((entry) => entry.environmentId === props.project.environmentId)?.label ??
    props.project.environmentId;
  const [brief, setBrief] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadId = coordinatorThreadId(props.project);
  const existing = useThreadShell(scopeThreadRef(props.project.environmentId, threadId));
  void serverConfig;

  const openConversation = () =>
    selectDetail({
      name: "Thread",
      params: {
        environmentId: String(props.project.environmentId),
        threadId: String(threadId),
      },
    });

  const submit = async () => {
    const text = brief.trim();
    if (text === "" || sending || unavailable !== null) return;
    setSending(true);
    setError(null);
    const failure = await start(threadId, text);
    setSending(false);
    if (failure !== null) {
      setError(failure);
      return;
    }
    openConversation();
  };

  return (
    <View className="flex-1 bg-screen">
      <AppBar title={props.project.title} onBack={() => navigation.goBack()} />
      <ScreenContent>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 18) + 96 }}
        >
          <View className="gap-4 px-5 pt-4">
            <View>
              <Text className="font-t3-medium text-sm text-foreground-muted">
                <T>Environment</T>
              </Text>
              <Text className="text-base text-foreground">{environmentLabel}</Text>
              <Text className="mt-0.5 text-sm text-foreground-muted" selectable>
                {props.project.workspaceRoot}
              </Text>
            </View>

            {existing !== null ? (
              <View className="gap-3 rounded-[22px] border-continuous bg-grouped-card p-4">
                <Text className="font-t3-medium text-base text-foreground">
                  <T>This project already has a conversation</T>
                </Text>
                <Button
                  label={gt("Open conversation")}
                  accessibilityLabel={gt("Open conversation")}
                  onPress={openConversation}
                />
              </View>
            ) : (
              <>
                <View className="gap-2">
                  <Text className="font-t3-medium text-base text-foreground">
                    <T>What should the project do first?</T>
                  </Text>
                  <AppTextInput
                    accessibilityLabel={gt("What should the project do first?")}
                    className="min-h-28 rounded-xl border-continuous bg-card px-3 py-2 text-base text-foreground"
                    value={brief}
                    onChangeText={setBrief}
                    multiline
                    maxLength={24000}
                    editable={!sending}
                    placeholder={gt("Give the coordinator a goal and how you’ll know it’s done…")}
                    textAlignVertical="top"
                  />
                  <Text className="text-xs text-foreground-muted">
                    {unavailable ?? gt("The coordinator plans the work and starts worker threads.")}
                  </Text>
                </View>
                {error === null ? null : (
                  <Text accessibilityRole="alert" className="text-sm text-danger-foreground">
                    {error}
                  </Text>
                )}
                <Button
                  label={sending ? gt("Starting…") : gt("Start coordination")}
                  accessibilityLabel={gt("Start coordination")}
                  disabled={sending || unavailable !== null || brief.trim() === ""}
                  loading={sending}
                  onPress={() => void submit()}
                />
              </>
            )}
          </View>
        </ScrollView>
      </ScreenContent>
    </View>
  );
}
