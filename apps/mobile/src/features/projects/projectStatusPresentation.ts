import { msg } from "gt-react-native";

import type { ProjectWorkStatus } from "@t3tools/client-runtime/state/project-coordinator";
import type { AppSymbolName } from "../../components/ui/AppSymbol";

type StatusPresentation = {
  readonly label: string;
  readonly icon: AppSymbolName;
  readonly tone: string;
};

/** How a worker's status reads in a list: one icon, one short word, one colour. */
export const PROJECT_STATUS_PRESENTATION = {
  approval: {
    label: msg("Approval needed"),
    icon: "exclamationmark.shield",
    tone: "text-warning-foreground",
  },
  question: {
    label: msg("Question open"),
    icon: "questionmark.bubble",
    tone: "text-warning-foreground",
  },
  blocked: {
    label: msg("Waiting on another thread"),
    icon: "pause",
    tone: "text-warning-foreground",
  },
  disconnected: {
    label: msg("Runner disconnected"),
    icon: "wifi.slash",
    tone: "text-foreground-muted",
  },
  failed: {
    label: msg("Run failed"),
    icon: "exclamationmark.triangle",
    tone: "text-danger-foreground",
  },
  running: {
    label: msg("Working"),
    icon: "arrow.clockwise",
    tone: "text-primary",
  },
  review: {
    label: msg("Ready for review"),
    icon: "checkmark.circle",
    tone: "text-adaptive-emerald-700-300",
  },
  stopped: {
    label: msg("Stopped"),
    icon: "stop.fill",
    tone: "text-foreground-muted",
  },
  idle: {
    label: msg("Idle"),
    icon: "circle.dashed",
    tone: "text-foreground-muted",
  },
} as const satisfies Readonly<Record<ProjectWorkStatus, StatusPresentation>>;
