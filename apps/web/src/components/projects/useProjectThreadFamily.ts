import type { ScopedThreadRef } from "@t3tools/contracts";
import { useEffect } from "react";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { threadFamilies } from "../../state/threads";

export function useProjectThreadFamily({ environmentId, threadId }: ScopedThreadRef) {
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keep completed workers omitted by the live shell available while Projects is visible
  useEffect(
    () => threadFamilies.mount(appAtomRegistry, environmentId, threadId),
    [environmentId, threadId],
  );
}
