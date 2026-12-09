import { EnvironmentId, type ServerProvider } from "@t3tools/contracts";
import * as Schema from "effect/Schema";
import { mFallback, msg } from "gt-i18n";
import type { M } from "gt-i18n";

export const ENVIRONMENT_PROFILE_NAME_MAX_LENGTH = 40;

/** A named set of environments, such as one organization's machines, shown together. */
export const EnvironmentProfile = Schema.Struct({
  id: Schema.String.check(Schema.isMinLength(1)),
  name: Schema.String.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(ENVIRONMENT_PROFILE_NAME_MAX_LENGTH),
  ),
  environmentIds: Schema.Array(EnvironmentId),
  /**
   * Per environment, the provider instances (accounts) this profile uses there. An environment
   * missing here uses all of them, including accounts added later.
   */
  providerInstanceIds: Schema.optionalKey(
    Schema.Record(Schema.String, Schema.Array(Schema.String)),
  ),
  /**
   * Logical project keys this profile shows; threads without a project always show. Missing shows
   * every project (profiles saved before projects could be picked).
   */
  projectKeys: Schema.optionalKey(Schema.Array(Schema.String)),
});
export type EnvironmentProfile = typeof EnvironmentProfile.Type;

export const EnvironmentProfiles = Schema.Struct({
  profiles: Schema.Array(EnvironmentProfile),
  /** null shows every environment. */
  activeProfileId: Schema.NullOr(Schema.String),
});
export type EnvironmentProfiles = typeof EnvironmentProfiles.Type;

export const EMPTY_ENVIRONMENT_PROFILES: EnvironmentProfiles = {
  profiles: [],
  activeProfileId: null,
};

export function activeEnvironmentProfile(state: EnvironmentProfiles): EnvironmentProfile | null {
  return state.profiles.find((profile) => profile.id === state.activeProfileId) ?? null;
}

export interface EnvironmentProfileSwitch {
  readonly environmentId: EnvironmentId;
  readonly enabled: boolean;
}

/**
 * The enable/disable calls that leave exactly the profile's environments switched on; a null
 * profile switches every environment on. Enables come first so the client always keeps at least
 * one connection, and a profile naming no known environment changes nothing rather than hiding all.
 */
export function environmentProfileSwitches(
  entries: ReadonlyMap<EnvironmentId, { readonly enabled: boolean }>,
  profile: EnvironmentProfile | null,
): ReadonlyArray<EnvironmentProfileSwitch> {
  const wanted = profile === null ? null : new Set(profile.environmentIds);
  if (wanted !== null && ![...entries.keys()].some((id) => wanted.has(id))) return [];
  const switches = [...entries].flatMap(([environmentId, entry]) => {
    const enabled = wanted === null || wanted.has(environmentId);
    return entry.enabled === enabled ? [] : [{ environmentId, enabled }];
  });
  return [
    ...switches.filter((change) => change.enabled),
    ...switches.filter((change) => !change.enabled),
  ];
}

/** The provider instances a profile limits an environment to, or null when it uses all of them. */
export function profileProviderInstanceIds(
  profile: EnvironmentProfile | null,
  environmentId: EnvironmentId,
): ReadonlyArray<string> | null {
  if (profile === null || !profile.environmentIds.includes(environmentId)) return null;
  return profile.providerInstanceIds?.[environmentId] ?? null;
}

/**
 * The profile with one account on an environment switched on or off. Switching every account
 * back on drops the limit, so accounts added later are used too.
 */
export function withProfileProviderInstance(
  profile: Pick<EnvironmentProfile, "providerInstanceIds">,
  environmentId: EnvironmentId,
  allInstanceIds: ReadonlyArray<string>,
  instanceId: string,
  included: boolean,
): Pick<EnvironmentProfile, "providerInstanceIds"> {
  const current = profile.providerInstanceIds?.[environmentId] ?? allInstanceIds;
  const next = included
    ? [...new Set([...current, instanceId])]
    : current.filter((id) => id !== instanceId);
  const { [environmentId]: _previous, ...others } = profile.providerInstanceIds ?? {};
  const coversAll = allInstanceIds.every((id) => next.includes(id));
  const providerInstanceIds = coversAll ? others : { ...others, [environmentId]: next };
  return Object.keys(providerInstanceIds).length > 0 ? { providerInstanceIds } : {};
}

export function profileShowsProject(
  profile: Pick<EnvironmentProfile, "projectKeys"> | null,
  projectKey: string,
): boolean {
  return profile?.projectKeys === undefined || profile.projectKeys.includes(projectKey);
}

/** A thread without a project shows in the profiles that allow the account it runs on. */
export function profileShowsUnscopedThread(
  profile: EnvironmentProfile | null,
  environmentId: EnvironmentId,
  instanceId: string,
): boolean {
  if (profile === null) return true;
  if (!profile.environmentIds.includes(environmentId)) return false;
  const instanceIds = profileProviderInstanceIds(profile, environmentId);
  return instanceIds === null || instanceIds.includes(instanceId);
}

/**
 * The profile a project's threads run under: the active profile when it shows the project,
 * otherwise the first profile the project is assigned to, or null for no limits.
 */
export function projectEnvironmentProfile(
  state: EnvironmentProfiles,
  projectKey: string,
): EnvironmentProfile | null {
  const active = activeEnvironmentProfile(state);
  if (active && profileShowsProject(active, projectKey)) return active;
  return state.profiles.find((profile) => profile.projectKeys?.includes(projectKey)) ?? null;
}

/** A thread as far as profiles can tell before and after its shell loads. */
export type ProfileThreadPlacement =
  | { readonly kind: "unknown"; readonly environmentId: EnvironmentId }
  | { readonly kind: "project"; readonly environmentId: EnvironmentId; readonly projectKey: string }
  | {
      readonly kind: "unscoped";
      readonly environmentId: EnvironmentId;
      readonly instanceId: string;
    };

function profileShowsThreadPlacement(
  profile: EnvironmentProfile,
  thread: ProfileThreadPlacement,
): boolean {
  if (!profile.environmentIds.includes(thread.environmentId)) return false;
  if (thread.kind === "project") return profileShowsProject(profile, thread.projectKey);
  if (thread.kind === "unscoped") {
    return profileShowsUnscopedThread(profile, thread.environmentId, thread.instanceId);
  }
  return true;
}

/**
 * The profile to switch to so a thread opened from outside the active profile, such as from a
 * notification, shows under its own profile. Null keeps the active one: it already shows the
 * thread, it is "All profiles", or no profile shows the thread.
 */
export function profileToShowThread(
  state: EnvironmentProfiles,
  thread: ProfileThreadPlacement,
): EnvironmentProfile | null {
  const active = activeEnvironmentProfile(state);
  if (active === null || profileShowsThreadPlacement(active, thread)) return null;
  return state.profiles.find((profile) => profileShowsThreadPlacement(profile, thread)) ?? null;
}

/** The active profile with these projects added, so projects made while it is active stay in it. */
export function withActiveProfileProjects(
  state: EnvironmentProfiles,
  projectKeys: ReadonlyArray<string>,
): EnvironmentProfiles {
  const active = activeEnvironmentProfile(state);
  const current = active?.projectKeys;
  if (!active || current === undefined) return state;
  const missing = projectKeys.filter((key) => !current.includes(key));
  if (missing.length === 0) return state;
  return {
    ...state,
    profiles: state.profiles.map((profile) =>
      profile.id === active.id ? { ...profile, projectKeys: [...current, ...missing] } : profile,
    ),
  };
}

/**
 * The profile with one project added or removed. A profile that showed every project starts
 * from the projects listed now, and keeps an explicit list from then on.
 */
export function withProfileProject(
  profile: Pick<EnvironmentProfile, "projectKeys">,
  allProjectKeys: ReadonlyArray<string>,
  projectKey: string,
  included: boolean,
): Pick<EnvironmentProfile, "projectKeys"> {
  const current = profile.projectKeys ?? allProjectKeys;
  return {
    projectKeys: included
      ? [...new Set([...current, projectKey])]
      : current.filter((key) => key !== projectKey),
  };
}

/** Profile names that show this environment, in the user's order. */
export function environmentProfileNames(
  profiles: ReadonlyArray<EnvironmentProfile>,
  environmentId: EnvironmentId,
): ReadonlyArray<string> {
  return profiles
    .filter((profile) => profile.environmentIds.includes(environmentId))
    .map((profile) => profile.name);
}

export interface EnvironmentAccount {
  readonly instanceId: string;
  readonly provider: string;
  readonly email: string;
}

/** The signed-in accounts an environment's enabled providers report, such as its Claude subscription. */
export function environmentAccounts(
  providers: ReadonlyArray<
    Pick<ServerProvider, "instanceId" | "driver" | "displayName" | "enabled" | "auth">
  >,
): ReadonlyArray<EnvironmentAccount> {
  return providers.flatMap((provider) =>
    provider.enabled && provider.auth.status === "authenticated" && provider.auth.email
      ? [
          {
            instanceId: provider.instanceId,
            provider: provider.displayName ?? provider.driver,
            email: provider.auth.email,
          },
        ]
      : [],
  );
}

export function environmentProfileNameError(
  name: string,
  profiles: ReadonlyArray<EnvironmentProfile>,
  editingId?: string,
  resolve: M = mFallback,
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return resolve(msg("Enter a name for this profile."));
  if (trimmed.length > ENVIRONMENT_PROFILE_NAME_MAX_LENGTH) {
    return resolve(msg`Use ${{ max: ENVIRONMENT_PROFILE_NAME_MAX_LENGTH }} characters or fewer.`);
  }
  return profiles.some(
    (profile) => profile.id !== editingId && profile.name.toLowerCase() === trimmed.toLowerCase(),
  )
    ? resolve(msg("A profile with this name already exists."))
    : null;
}
