import { EnvironmentId, ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import {
  environmentAccounts,
  environmentProfileNameError,
  environmentProfileNames,
  profileProviderInstanceIds,
  profileShowsUnscopedThread,
  projectEnvironmentProfile,
  profileToShowThread,
  withActiveProfileProjects,
  withProfileProject,
  withProfileProviderInstance,
  environmentProfileSwitches,
  type EnvironmentProfile,
} from "./environmentProfiles.ts";

const acme = EnvironmentId.make("acme");
const northwind = EnvironmentId.make("northwind");
const laptop = EnvironmentId.make("laptop");

const entries = (enabled: Record<string, boolean>) =>
  new Map(Object.entries(enabled).map(([id, on]) => [EnvironmentId.make(id), { enabled: on }]));

const profile = (environmentIds: ReadonlyArray<EnvironmentId>): EnvironmentProfile => ({
  id: "p",
  name: "Profile",
  environmentIds,
});

describe("environmentProfileSwitches", () => {
  it("switches on the profile's environments before switching the rest off", () => {
    expect(
      environmentProfileSwitches(
        entries({ acme: true, northwind: false, laptop: true }),
        profile([northwind]),
      ),
    ).toEqual([
      { environmentId: northwind, enabled: true },
      { environmentId: acme, enabled: false },
      { environmentId: laptop, enabled: false },
    ]);
  });

  it("switches every environment on for no profile", () => {
    expect(environmentProfileSwitches(entries({ acme: false, northwind: true }), null)).toEqual([
      { environmentId: acme, enabled: true },
    ]);
  });

  it("changes nothing when the profile names no known environment", () => {
    expect(
      environmentProfileSwitches(entries({ acme: true }), profile([EnvironmentId.make("gone")])),
    ).toEqual([]);
  });

  it("changes nothing when the environments already match", () => {
    expect(
      environmentProfileSwitches(entries({ acme: true, northwind: false }), profile([acme])),
    ).toEqual([]);
  });
});

describe("environmentProfileNameError", () => {
  const existing = [{ ...profile([laptop]), id: "a", name: "Acme" }];

  it("rejects empty and duplicate names, ignoring case", () => {
    expect(environmentProfileNameError("  ", existing)).toBe("Enter a name for this profile.");
    expect(environmentProfileNameError("acme", existing)).toBe(
      "A profile with this name already exists.",
    );
  });

  it("allows keeping the edited profile's own name", () => {
    expect(environmentProfileNameError("Acme", existing, "a")).toBeNull();
  });
});

describe("environmentAccounts", () => {
  it("lists only enabled providers signed in with an account", () => {
    const provider = (
      instanceId: string,
      enabled: boolean,
      auth: { status: "authenticated" | "unauthenticated"; email?: string },
    ) => ({
      instanceId: ProviderInstanceId.make(instanceId),
      driver: ProviderDriverKind.make("claudeAgent"),
      displayName: "Claude",
      enabled,
      auth,
    });
    expect(
      environmentAccounts([
        provider("work", true, { status: "authenticated", email: "dana@acme.dev" }),
        provider("off", false, { status: "authenticated", email: "old@acme.dev" }),
        provider("signedOut", true, { status: "unauthenticated" }),
        provider("apiKey", true, { status: "authenticated" }),
      ]),
    ).toEqual([{ instanceId: "work", provider: "Claude", email: "dana@acme.dev" }]);
  });
});

describe("environmentProfileNames", () => {
  it("names every profile that shows the environment", () => {
    expect(
      environmentProfileNames(
        [
          { id: "a", name: "Acme", environmentIds: [acme, laptop] },
          { id: "b", name: "Northwind", environmentIds: [northwind] },
          { id: "c", name: "Everything", environmentIds: [acme, northwind] },
        ],
        acme,
      ),
    ).toEqual(["Acme", "Everything"]);
  });
});

describe("profile accounts", () => {
  const all = ["claudeAgent", "claudeAgent_2"];

  it("limits an environment to the accounts left on, and drops the limit when all are back on", () => {
    const limited = withProfileProviderInstance({}, laptop, all, "claudeAgent_2", false);
    expect(limited).toEqual({ providerInstanceIds: { laptop: ["claudeAgent"] } });
    expect(withProfileProviderInstance(limited, laptop, all, "claudeAgent_2", true)).toEqual({});
  });

  it("uses every account where the profile sets no limit or does not show the environment", () => {
    const work: EnvironmentProfile = {
      id: "w",
      name: "Work",
      environmentIds: [laptop],
      providerInstanceIds: { laptop: ["claudeAgent"] },
    };
    expect(profileProviderInstanceIds(work, laptop)).toEqual(["claudeAgent"]);
    expect(profileProviderInstanceIds(work, acme)).toBeNull();
    expect(profileProviderInstanceIds(null, laptop)).toBeNull();
  });
});

describe("profile projects", () => {
  const work: EnvironmentProfile = {
    id: "w",
    name: "Work",
    environmentIds: [laptop],
    projectKeys: ["acme-api"],
  };
  const personal: EnvironmentProfile = { id: "p", name: "Personal", environmentIds: [laptop] };

  it("keeps an explicit project list, starting from every project for an unlimited profile", () => {
    const all = ["acme-api", "blog"];
    const limited = withProfileProject({}, all, "blog", false);
    expect(limited).toEqual({ projectKeys: ["acme-api"] });
    expect(withProfileProject(limited, all, "blog", true)).toEqual({
      projectKeys: ["acme-api", "blog"],
    });
    expect(withProfileProject({ projectKeys: [] }, all, "blog", true)).toEqual({
      projectKeys: ["blog"],
    });
  });

  it("runs a project under the active profile when it shows it, else under its assigned profile", () => {
    const profiles = [work, personal];
    expect(projectEnvironmentProfile({ profiles, activeProfileId: "p" }, "acme-api")).toBe(
      personal,
    );
    expect(projectEnvironmentProfile({ profiles, activeProfileId: null }, "acme-api")).toBe(work);
    expect(projectEnvironmentProfile({ profiles, activeProfileId: null }, "blog")).toBeNull();
    expect(
      projectEnvironmentProfile({ profiles: [work], activeProfileId: "w" }, "blog"),
    ).toBeNull();
  });

  it("lists a thread without a project in the profiles that allow its account", () => {
    const split: EnvironmentProfile = {
      ...work,
      providerInstanceIds: { [laptop]: ["claudeAgent"] },
    };
    expect(profileShowsUnscopedThread(split, laptop, "claudeAgent")).toBe(true);
    expect(profileShowsUnscopedThread(split, laptop, "claudeAgent_2")).toBe(false);
    expect(profileShowsUnscopedThread(personal, laptop, "claudeAgent_2")).toBe(true);
    expect(profileShowsUnscopedThread(split, acme, "claudeAgent")).toBe(false);
    expect(profileShowsUnscopedThread(null, acme, "claudeAgent")).toBe(true);
  });

  it("switches to the profile that shows a thread opened from outside the active one", () => {
    const orgA: EnvironmentProfile = {
      id: "a",
      name: "Org A",
      environmentIds: [laptop],
      projectKeys: ["acme-api"],
      providerInstanceIds: { [laptop]: ["claudeAgent"] },
    };
    const orgB: EnvironmentProfile = {
      id: "b",
      name: "Org B",
      environmentIds: [laptop, acme],
      projectKeys: ["blog"],
      providerInstanceIds: { [laptop]: ["claudeAgent_2"] },
    };
    const inB = { profiles: [orgA, orgB], activeProfileId: "b" };
    const inA = { ...inB, activeProfileId: "a" };
    const acmeApi = { kind: "project", environmentId: laptop, projectKey: "acme-api" } as const;

    expect(profileToShowThread(inB, acmeApi)).toBe(orgA);
    expect(profileToShowThread(inA, acmeApi)).toBeNull();
    expect(profileToShowThread({ ...inB, activeProfileId: null }, acmeApi)).toBeNull();
    expect(
      profileToShowThread(inB, { kind: "project", environmentId: laptop, projectKey: "other" }),
    ).toBeNull();
    expect(
      profileToShowThread(inA, {
        kind: "unscoped",
        environmentId: laptop,
        instanceId: "claudeAgent_2",
      }),
    ).toBe(orgB);
    expect(profileToShowThread(inA, { kind: "unknown", environmentId: acme })).toBe(orgB);
    expect(profileToShowThread(inB, { kind: "unknown", environmentId: laptop })).toBeNull();
  });

  it("adds new projects to the active profile only when it lists its projects", () => {
    const state = { profiles: [work, personal], activeProfileId: "w" };
    expect(withActiveProfileProjects(state, ["blog", "acme-api"]).profiles[0]?.projectKeys).toEqual(
      ["acme-api", "blog"],
    );
    expect(withActiveProfileProjects(state, ["acme-api"])).toBe(state);
    const legacy = { profiles: [work, personal], activeProfileId: "p" };
    expect(withActiveProfileProjects(legacy, ["blog"])).toBe(legacy);
  });
});
