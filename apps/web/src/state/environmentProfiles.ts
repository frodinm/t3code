import type { EnvironmentId, ProviderInstanceId, ScopedProjectRef } from "@t3tools/contracts";
import {
  activeEnvironmentProfile,
  profileProviderInstanceIds,
  projectEnvironmentProfile,
  profileShowsProject,
  profileShowsUnscopedThread,
  type EnvironmentProfile,
  EMPTY_ENVIRONMENT_PROFILES,
  EnvironmentProfiles,
  environmentProfileSwitches,
} from "@t3tools/client-runtime/environment-profiles";
import {
  deriveLogicalProjectKeyFromSettings,
  type ProjectGroupingSettings,
  selectProjectGroupingSettings,
} from "@t3tools/client-runtime/state/project-grouping";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";

import { environmentCatalog } from "../connection/catalog";
import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";
import { useClientSettings } from "../hooks/useSettings";
import { appAtomRegistry } from "../rpc/atomRegistry";

const STORAGE_KEY = "t3code:environment-profiles:v1";

export function useEnvironmentProfiles() {
  return useLocalStorage(STORAGE_KEY, EMPTY_ENVIRONMENT_PROFILES, EnvironmentProfiles);
}

export function writeEnvironmentProfiles(
  update: (current: EnvironmentProfiles) => EnvironmentProfiles,
) {
  writeLocalStorageValue(STORAGE_KEY, update, EMPTY_ENVIRONMENT_PROFILES, EnvironmentProfiles);
}

/**
 * Switching a profile only switches this client's connections: environments outside it disconnect
 * here while their servers and agents keep running, and reconnect when switched back.
 */
export function readEnvironmentProfiles(): EnvironmentProfiles {
  return readLocalStorageValue(STORAGE_KEY, EMPTY_ENVIRONMENT_PROFILES, EnvironmentProfiles);
}

/** The projects a profile works in: its environments' projects it shows, plus no-project threads. */
export function profileProjects<TProject extends ProfileProject>(
  projects: ReadonlyArray<TProject>,
  profile: EnvironmentProfile | null,
  settings: ProjectGroupingSettings,
): ReadonlyArray<TProject> {
  if (profile === null) return projects;
  return projects.filter(
    (project) =>
      profile.environmentIds.includes(project.environmentId) &&
      (project.isScratch ||
        profileShowsProject(
          profile,
          deriveLogicalProjectKeyFromSettings(project, settings, { groupScratchProjects: true }),
        )),
  );
}

export async function applyActiveEnvironmentProfile() {
  const state = readLocalStorageValue(STORAGE_KEY, EMPTY_ENVIRONMENT_PROFILES, EnvironmentProfiles);
  const catalog = appAtomRegistry.get(environmentCatalog.catalogValueAtom);
  for (const change of environmentProfileSwitches(
    catalog.entries,
    activeEnvironmentProfile(state),
  )) {
    await runAtomCommand(appAtomRegistry, environmentCatalog.setEnabled, change);
  }
}

export async function switchEnvironmentProfile(profileId: string | null) {
  writeEnvironmentProfiles((current) => ({ ...current, activeProfileId: profileId }));
  await applyActiveEnvironmentProfile();
}

export async function deleteEnvironmentProfile(profileId: string) {
  const wasActive =
    readLocalStorageValue(STORAGE_KEY, EMPTY_ENVIRONMENT_PROFILES, EnvironmentProfiles)
      .activeProfileId === profileId;
  writeEnvironmentProfiles((current) => ({
    profiles: current.profiles.filter((profile) => profile.id !== profileId),
    activeProfileId: wasActive ? null : current.activeProfileId,
  }));
  if (wasActive) await applyActiveEnvironmentProfile();
}

type ProfileProject = Parameters<typeof deriveLogicalProjectKeyFromSettings>[0];

/** The key profiles store for a project: its sidebar group, so every checkout of it matches. */
function useProfileProjectKey(project: ProfileProject | null): string | null {
  const settings = useClientSettings(selectProjectGroupingSettings);
  return project
    ? deriveLogicalProjectKeyFromSettings(project, settings, { groupScratchProjects: true })
    : null;
}

/** The profile threads in this project run under; without a project, the active profile. */
export function useProjectEnvironmentProfile(
  project: ProfileProject | null,
): EnvironmentProfile | null {
  const [state] = useEnvironmentProfiles();
  const projectKey = useProfileProjectKey(project);
  // Threads without a project belong to every profile, so they run under the active one.
  return projectKey === null || project?.isScratch
    ? activeEnvironmentProfile(state)
    : projectEnvironmentProfile(state, projectKey);
}

/** The accounts the project's profile limits this environment to, or null for all of them. */
export function useProfileProviderInstanceIds(
  environmentId: EnvironmentId,
  project: ProfileProject | null,
): ReadonlyArray<string> | null {
  return profileProviderInstanceIds(useProjectEnvironmentProfile(project), environmentId);
}

/**
 * Which threads the profile lists: those in its projects, and those without a project that run
 * on one of its accounts. Null when every thread shows.
 */
export function profileThreadFilter(
  profile: EnvironmentProfile | null,
  groups: ReadonlyArray<{
    readonly isScratch?: boolean | undefined;
    readonly projectKey: string;
    readonly memberProjectRefs: ReadonlyArray<ScopedProjectRef>;
  }>,
) {
  if (profile === null) return null;
  const refKey = (ref: { environmentId: EnvironmentId; projectId: string }) =>
    `${ref.environmentId}:${ref.projectId}`;
  const scratchRefs = new Set<string>();
  const shownRefs = new Set<string>();
  for (const group of groups) {
    const refs = group.isScratch ? scratchRefs : shownRefs;
    if (group.isScratch || profileShowsProject(profile, group.projectKey)) {
      for (const ref of group.memberProjectRefs) refs.add(refKey(ref));
    }
  }
  return (thread: {
    readonly environmentId: EnvironmentId;
    readonly projectId: string;
    readonly modelSelection: { readonly instanceId: ProviderInstanceId };
  }) => {
    const key = refKey(thread);
    if (scratchRefs.has(key)) {
      return profileShowsUnscopedThread(
        profile,
        thread.environmentId,
        thread.modelSelection.instanceId,
      );
    }
    return profile.projectKeys === undefined || shownRefs.has(key);
  };
}
