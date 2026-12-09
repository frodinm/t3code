import { PROFILE_SWITCH_KEYBINDING_COMMANDS } from "@t3tools/contracts";
import type { AnyRouter } from "@tanstack/react-router";

import { createNewThreadHandler } from "../hooks/useHandleNewThread";
import { createShowEnvironmentProfile } from "../hooks/useShowEnvironmentProfile";
import { readEnvironmentProfiles } from "../state/environmentProfiles";
import { type CommandHandler, isInsideKeybindingCapture, registerCommands } from "./dispatcher";

/** Mod+Alt+1…9 switch to the profiles in the switcher's order, Mod+Alt+0 to all profiles. */
export function installProfileCommands(router: AnyRouter): () => void {
  const showProfile = createShowEnvironmentProfile(router, createNewThreadHandler(router));
  const switchTo =
    (pick: () => string | null | undefined): CommandHandler =>
    (event) => {
      const profileId = pick();
      if (profileId === undefined) return false;
      event.preventDefault();
      event.stopPropagation();
      if (profileId !== readEnvironmentProfiles().activeProfileId) void showProfile(profileId);
    };
  return registerCommands(
    {
      "profile.switch.all": switchTo(() =>
        readEnvironmentProfiles().profiles.length > 0 ? null : undefined,
      ),
      ...Object.fromEntries(
        PROFILE_SWITCH_KEYBINDING_COMMANDS.map((command, index) => [
          command,
          switchTo(() => readEnvironmentProfiles().profiles[index]?.id),
        ]),
      ),
    },
    { when: (event) => !isInsideKeybindingCapture(event.target) },
  );
}
