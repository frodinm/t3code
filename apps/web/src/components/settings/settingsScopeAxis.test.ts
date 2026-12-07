import { EnvironmentId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";

import type { ResolvedSettingsScope } from "./settingsScope";
import {
  selectEnvironmentAxis,
  selectProjectAxis,
  selectSingleEnvironmentScope,
} from "./settingsScopeAxis";

describe("settings scope axes", () => {
  it("drops a checkout narrowing from older links when either axis changes", () => {
    const checkout = { project: "app", checkout: "app@first", machine: "first" };
    expect(selectEnvironmentAxis(checkout, "second")).toEqual({
      project: "app",
      machine: "second",
    });
    expect(selectProjectAxis(checkout, "app")).toEqual({ project: "app", machine: "first" });
  });

  it("opens a connected environment when this device's own one is switched off", () => {
    const environments = [
      {
        environmentId: EnvironmentId.make("local"),
        connection: { phase: "available" as const },
      },
      { environmentId: EnvironmentId.make("remote"), connection: { phase: "connected" as const } },
    ];
    const scope: ResolvedSettingsScope = {
      kind: "all",
      label: "All",
      members: [],
      environmentIds: [EnvironmentId.make("local"), EnvironmentId.make("remote")],
    };
    expect(selectSingleEnvironmentScope({}, scope, environments, "local")).toEqual({
      machine: "remote",
    });
  });
});
