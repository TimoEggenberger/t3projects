import type { StaticScreenProps } from "@react-navigation/native";

import { ProjectSetupScreen } from "./ProjectSetupScreen";
import { ProjectWorkersScreen } from "./ProjectWorkersScreen";

type ProjectKeyParams = { readonly projectKey: string };

export function ProjectSetupRouteScreen({ route }: StaticScreenProps<ProjectKeyParams>) {
  return <ProjectSetupScreen projectKey={route.params.projectKey} />;
}

export function ProjectWorkersRouteScreen({ route }: StaticScreenProps<ProjectKeyParams>) {
  return <ProjectWorkersScreen projectKey={route.params.projectKey} />;
}
