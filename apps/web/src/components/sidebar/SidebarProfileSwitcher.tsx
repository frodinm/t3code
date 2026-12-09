import { useAtomValue } from "@effect/atom-react";
import { activeEnvironmentProfile } from "@t3tools/client-runtime/environment-profiles";
import { PROFILE_SWITCH_KEYBINDING_COMMANDS } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { BriefcaseIcon, ChevronsUpDownIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { environmentCatalog } from "../../connection/catalog";
import { shortcutLabelForCommand } from "../../keybindings";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { useEnvironments } from "../../state/environments";
import { useShowEnvironmentProfile } from "../../hooks/useShowEnvironmentProfile";
import {
  applyActiveEnvironmentProfile,
  deleteEnvironmentProfile,
  useEnvironmentProfiles,
} from "../../state/environmentProfiles";
import {
  Menu,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRadioItemIndicator,
  MenuSeparator,
  MenuShortcut,
  MenuTrigger,
} from "../ui/menu";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "../ui/sidebar";
import { ProfileEditorDialog, useNewProfileDraft, type ProfileDraft } from "./ProfileEditorDialog";

const ALL_PROFILES = "all";

let appliedSavedProfile = false;

export function SidebarProfileSwitcher() {
  const gt = useGT();
  const [state] = useEnvironmentProfiles();
  const { environments } = useEnvironments();
  const catalogReady = useAtomValue(environmentCatalog.catalogValueAtom).isReady;
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const newDraft = useNewProfileDraft();
  const navigate = useNavigate();
  const active = activeEnvironmentProfile(state);
  const showProfile = useShowEnvironmentProfile();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const allShortcut = shortcutLabelForCommand(keybindings, "profile.switch.all");

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- this machine's own environment comes back switched on at every launch, so the saved profile is reapplied once the connection catalog loads.
  useEffect(() => {
    if (!catalogReady || appliedSavedProfile) return;
    appliedSavedProfile = true;
    void applyActiveEnvironmentProfile();
  }, [catalogReady]);

  if (state.profiles.length === 0 && environments.length < 2) return null;

  const label = active?.name ?? gt`All profiles`;
  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <Menu>
          <MenuTrigger
            render={<SidebarMenuButton />}
            aria-label={gt`Switch profile, current: ${{ profile: label }}`}
          >
            <BriefcaseIcon aria-hidden />
            <span className="min-w-0 truncate">{label}</span>
            <ChevronsUpDownIcon aria-hidden className="ml-auto size-3 shrink-0 opacity-60" />
          </MenuTrigger>
          <MenuPopup align="start" side="top">
            <MenuRadioGroup
              value={active?.id ?? ALL_PROFILES}
              onValueChange={(next) => {
                const profileId = next === ALL_PROFILES ? null : String(next);
                if (profileId !== (active?.id ?? null)) void showProfile(profileId);
              }}
            >
              <MenuGroupLabel>
                <T>Profiles</T>
              </MenuGroupLabel>
              <MenuRadioItem value={ALL_PROFILES}>
                <span className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">
                    <T>All profiles</T>
                  </span>
                  <span className="flex size-3.5 shrink-0">
                    <MenuRadioItemIndicator />
                  </span>
                  {allShortcut ? <MenuShortcut>{allShortcut}</MenuShortcut> : null}
                </span>
              </MenuRadioItem>
              {state.profiles.map((profile, index) => {
                const shortcut = shortcutLabelForCommand(
                  keybindings,
                  PROFILE_SWITCH_KEYBINDING_COMMANDS[index] ?? null,
                );
                return (
                  <MenuRadioItem key={profile.id} value={profile.id}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="min-w-0 flex-1 truncate">{profile.name}</span>
                      <span className="flex size-3.5 shrink-0">
                        <MenuRadioItemIndicator />
                      </span>
                      {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
                    </span>
                  </MenuRadioItem>
                );
              })}
            </MenuRadioGroup>
            <MenuSeparator />
            <MenuItem onClick={() => setDraft(newDraft())}>
              <PlusIcon aria-hidden />
              <T>New profile…</T>
            </MenuItem>
            <MenuItem disabled={!active} onClick={() => active && setDraft(active)}>
              <PencilIcon aria-hidden />
              <T>Edit profile…</T>
            </MenuItem>
            <MenuItem
              variant="destructive"
              disabled={!active}
              onClick={() => {
                if (!active) return;
                void deleteEnvironmentProfile(active.id).then(() => navigate({ to: "/" }));
              }}
            >
              <Trash2Icon aria-hidden />
              <T>Delete profile</T>
            </MenuItem>
          </MenuPopup>
        </Menu>
        <ProfileEditorDialog
          draft={draft}
          profiles={state.profiles}
          onChange={setDraft}
          onSaved={(profileId) => {
            setDraft(null);
            void showProfile(profileId);
          }}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
