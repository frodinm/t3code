import { activeEnvironmentProfile } from "@t3tools/client-runtime/environment-profiles";
import { selectProjectGroupingSettings } from "@t3tools/client-runtime/state/project-grouping";
import { useNavigate } from "@tanstack/react-router";

import { readProjects } from "../state/entities";
import {
  profileProjects,
  readEnvironmentProfiles,
  switchEnvironmentProfile,
} from "../state/environmentProfiles";
import { useUiStateStore } from "../uiStateStore";
import {
  readLastUsedProjectKey,
  resolveDefaultProjectRef,
  useNewThreadHandler,
} from "./useHandleNewThread";
import { getClientSettings } from "./useSettings";

/**
 * Switches profile and opens a new thread in that profile's last project (or its first one),
 * since the open thread may belong to the previous profile.
 */
export function useShowEnvironmentProfile() {
  const navigate = useNavigate();
  const handleNewThread = useNewThreadHandler();
  return async (profileId: string | null) => {
    await switchEnvironmentProfile(profileId);
    const settings = selectProjectGroupingSettings(getClientSettings());
    const projectRef = resolveDefaultProjectRef(
      profileProjects(
        readProjects(),
        activeEnvironmentProfile(readEnvironmentProfiles()),
        settings,
      ),
      useUiStateStore.getState().projectOrder,
      readLastUsedProjectKey(),
      true,
      settings,
    );
    if (projectRef) await handleNewThread(projectRef);
    else await navigate({ to: "/" });
  };
}
