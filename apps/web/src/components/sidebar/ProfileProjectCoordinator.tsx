import {
  activeEnvironmentProfile,
  withActiveProfileProjects,
} from "@t3tools/client-runtime/environment-profiles";
import { useEffect, useState } from "react";

import { useAllSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import { useEnvironmentProfiles, writeEnvironmentProfiles } from "../../state/environmentProfiles";

// Allows for a server clock a little behind this one.
const CLOCK_SKEW_MS = 2 * 60_000;

/**
 * Adds a project created while a profile is active to that profile, so it does not vanish
 * from the sidebar. Only projects no profile lists yet, created since this window opened.
 */
export function ProfileProjectCoordinator() {
  const [openedAt] = useState(() => Date.now() - CLOCK_SKEW_MS);
  const groups = useAllSidebarProjectGroups();
  const [state] = useEnvironmentProfiles();
  const active = activeEnvironmentProfile(state);
  const newProjectKeys =
    active?.projectKeys === undefined
      ? []
      : groups
          .filter(
            (group) =>
              !group.isScratch &&
              !group.archived &&
              !state.profiles.some((profile) => profile.projectKeys?.includes(group.projectKey)) &&
              group.memberProjects.some((member) => Date.parse(member.createdAt) >= openedAt),
          )
          .map((group) => group.projectKey);
  const newProjectKeysSignature = newProjectKeys.join("\n");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes newly created projects into the stored profiles in localStorage
  useEffect(() => {
    if (newProjectKeysSignature === "") return;
    writeEnvironmentProfiles((current) =>
      withActiveProfileProjects(current, newProjectKeysSignature.split("\n")),
    );
  }, [newProjectKeysSignature]);
  return null;
}
