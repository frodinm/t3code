import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  profileToShowThread,
  type ProfileThreadPlacement,
} from "@t3tools/client-runtime/environment-profiles";
import {
  deriveLogicalProjectKeyFromSettings,
  selectProjectGroupingSettings,
} from "@t3tools/client-runtime/state/project-grouping";
import { useParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { useClientSettings } from "../../hooks/useSettings";
import { useProject, useQuietThreadShell } from "../../state/entities";
import { readEnvironmentProfiles, switchEnvironmentProfile } from "../../state/environmentProfiles";
import { resolveThreadRouteTarget } from "../../threadRoutes";

/**
 * Keeps the profile switcher on the open thread's profile when the thread was opened from outside
 * the active profile, such as from a notification. Only opening a thread switches; switching
 * profile while a thread is open must not switch back.
 */
export function ProfileThreadCoordinator() {
  const target = resolveThreadRouteTarget(useParams({ strict: false }));
  const threadRef = target?.kind === "server" ? target.threadRef : null;
  const thread = useQuietThreadShell(threadRef);
  const project = useProject(
    thread ? scopeProjectRef(thread.environmentId, thread.projectId) : null,
  );
  const settings = useClientSettings(selectProjectGroupingSettings);
  const placement: ProfileThreadPlacement | null =
    threadRef === null
      ? null
      : thread === null || project === null
        ? { kind: "unknown", environmentId: threadRef.environmentId }
        : project.isScratch
          ? {
              kind: "unscoped",
              environmentId: thread.environmentId,
              instanceId: thread.modelSelection.instanceId,
            }
          : {
              kind: "project",
              environmentId: thread.environmentId,
              projectKey: deriveLogicalProjectKeyFromSettings(project, settings, {
                groupScratchProjects: true,
              }),
            };
  const threadKey = threadRef ? scopedThreadKey(threadRef) : null;
  // Per open thread: whether its profile was decided from where it lives (true) or only from its
  // environment while it loads (false).
  const decided = useRef<{ threadKey: string; known: boolean } | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- switches the stored profile and this client's environment connections to match the thread just opened
  useEffect(() => {
    if (threadKey === null || placement === null) {
      decided.current = null;
      return;
    }
    const known = placement.kind !== "unknown";
    const previous = decided.current?.threadKey === threadKey ? decided.current : null;
    // A loaded thread is decided once; its shell dropping during a profile switch changes nothing.
    if (previous && (previous.known || !known)) return;
    decided.current = { threadKey, known };
    const profile = profileToShowThread(readEnvironmentProfiles(), placement);
    if (profile) void switchEnvironmentProfile(profile.id);
  }, [threadKey, placement]);
  return null;
}
