import {
  activeEnvironmentProfile,
  profileProviderInstanceIds,
  type EnvironmentProfile,
} from "@t3tools/client-runtime/environment-profiles";
import { T, useGT } from "gt-react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import { useEnvironments } from "../../state/environments";
import {
  applyActiveEnvironmentProfile,
  deleteEnvironmentProfile,
  switchEnvironmentProfile,
  useEnvironmentProfiles,
} from "../../state/environmentProfiles";
import {
  EnvironmentAccountsLine,
  ProfileEditorDialog,
  useNewProfileDraft,
  type ProfileDraft,
} from "../sidebar/ProfileEditorDialog";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { SettingsPageContainer, SettingsRow, SettingsSection } from "./settingsLayout";

export function ProfilesSettings() {
  const gt = useGT();
  const [state] = useEnvironmentProfiles();
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const newDraft = useNewProfileDraft();
  const active = activeEnvironmentProfile(state);

  return (
    <SettingsPageContainer>
      <SettingsSection
        id="profiles"
        title={gt`Profiles`}
        description={gt`A profile is a set of environments shown together on this device, such as one organization's machines and the accounts signed in on them.`}
        headerAction={
          <Button size="sm" variant="outline" onClick={() => setDraft(newDraft())}>
            <PlusIcon aria-hidden />
            <T>New profile</T>
          </Button>
        }
      >
        {state.profiles.length === 0 ? (
          <SettingsRow
            devicePreference
            title={gt`No profiles yet`}
            description={gt`Create one to switch between groups of environments from the sidebar.`}
          />
        ) : (
          state.profiles.map((profile) => (
            <ProfileRow
              key={profile.id}
              profile={profile}
              active={profile.id === active?.id}
              onEdit={() => setDraft(profile)}
            />
          ))
        )}
      </SettingsSection>
      <ProfileEditorDialog
        draft={draft}
        profiles={state.profiles}
        onChange={setDraft}
        onSaved={() => {
          setDraft(null);
          void applyActiveEnvironmentProfile();
        }}
      />
    </SettingsPageContainer>
  );
}

function ProfileRow({
  profile,
  active,
  onEdit,
}: {
  profile: EnvironmentProfile;
  active: boolean;
  onEdit: () => void;
}) {
  const gt = useGT();
  return (
    <SettingsRow
      devicePreference
      title={
        <span className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate">{profile.name}</span>
          {active ? (
            <Badge variant="outline">
              <T>Active</T>
            </Badge>
          ) : null}
        </span>
      }
      description={<ProfileEnvironments profile={profile} />}
      control={
        <div className="flex items-center gap-1">
          {active ? null : (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void switchEnvironmentProfile(profile.id)}
            >
              <T>Switch to</T>
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Edit ${{ profile: profile.name }}`}
            onClick={onEdit}
          >
            <PencilIcon aria-hidden />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={gt`Delete ${{ profile: profile.name }}`}
            onClick={() => void deleteEnvironmentProfile(profile.id)}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </div>
      }
    />
  );
}

function ProfileEnvironments({ profile }: { profile: EnvironmentProfile }) {
  const { environments } = useEnvironments();
  const members = environments.filter((environment) =>
    profile.environmentIds.includes(environment.environmentId),
  );
  return (
    <span className="flex flex-col gap-1 pt-1">
      {members.map((environment) => (
        <span key={environment.environmentId} className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 text-foreground/80">{environment.label}</span>
          <EnvironmentAccountsLine
            environmentId={environment.environmentId}
            allowedInstanceIds={profileProviderInstanceIds(profile, environment.environmentId)}
          />
        </span>
      ))}
    </span>
  );
}
