import { useAtomValue } from "@effect/atom-react";
import {
  environmentAccounts,
  ENVIRONMENT_PROFILE_NAME_MAX_LENGTH,
  withProfileProject,
  withProfileProviderInstance,
  environmentProfileNameError,
  type EnvironmentProfile,
} from "@t3tools/client-runtime/environment-profiles";
import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import {
  foldSearchQuery,
  projectSearchPathTerm,
  scoreSearchTerms,
} from "@t3tools/shared/paletteSearch";
import { SearchIcon, UserRoundIcon } from "lucide-react";
import { useId, useState } from "react";

import { groupIconFallbacks } from "@t3tools/client-runtime/state/project-grouping";
import { useAllSidebarProjectGroups } from "../../hooks/useSidebarProjectGroups";
import type { SidebarProjectSnapshot } from "../../sidebarProjectGrouping";
import { ProjectFavicon } from "../ProjectFavicon";
import { randomUUID } from "../../lib/utils";
import { useEnvironments } from "../../state/environments";
import { writeEnvironmentProfiles } from "../../state/environmentProfiles";
import { providersIgnoringCheckedAtAtom } from "../../state/server";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Label } from "../ui/label";

export interface ProfileDraft {
  readonly id?: string;
  readonly name: string;
  readonly environmentIds: ReadonlyArray<EnvironmentId>;
  readonly providerInstanceIds?: NonNullable<EnvironmentProfile["providerInstanceIds"]>;
  readonly projectKeys?: NonNullable<EnvironmentProfile["projectKeys"]>;
}

/** A new profile starts with the environments shown right now. */
export function useNewProfileDraft(): () => ProfileDraft {
  const { environments } = useEnvironments();
  return () => ({
    name: "",
    projectKeys: [],
    environmentIds: environments
      .filter((environment) => environment.entry.enabled)
      .map((environment) => environment.environmentId),
  });
}

export function ProfileEditorDialog({
  draft,
  profiles,
  onChange,
  onSaved,
}: {
  draft: ProfileDraft | null;
  profiles: ReadonlyArray<EnvironmentProfile>;
  onChange: (draft: ProfileDraft | null) => void;
  onSaved: (profileId: string) => void;
}) {
  const gt = useGT();
  const messages = useMessages();
  const { environments } = useEnvironments();
  const nameId = useId();
  const errorId = useId();
  const nameError = draft
    ? environmentProfileNameError(draft.name, profiles, draft.id, messages)
    : null;
  const canSave = draft !== null && nameError === null && draft.environmentIds.length > 0;

  const save = () => {
    if (!draft || !canSave) return;
    const profile: EnvironmentProfile = {
      id: draft.id ?? randomUUID(),
      name: draft.name.trim(),
      environmentIds: draft.environmentIds,
      ...(draft.providerInstanceIds ? { providerInstanceIds: draft.providerInstanceIds } : {}),
      ...(draft.projectKeys ? { projectKeys: draft.projectKeys } : {}),
    };
    writeEnvironmentProfiles((current) => ({
      profiles: current.profiles.some((existing) => existing.id === profile.id)
        ? current.profiles.map((existing) => (existing.id === profile.id ? profile : existing))
        : [...current.profiles, profile],
      activeProfileId: current.activeProfileId,
    }));
    onSaved(profile.id);
  };

  return (
    <Dialog
      open={draft !== null}
      onOpenChange={(open) => {
        if (!open) onChange(null);
      }}
    >
      <DialogPopup className="max-w-3xl">
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <DialogHeader>
            <DialogTitle>{draft?.id ? gt`Edit profile` : gt`New profile`}</DialogTitle>
            <DialogDescription>
              <T>
                Switching to a profile shows only its environments on this device. The others stay
                running and reconnect when you switch back.
              </T>
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <Label htmlFor={nameId}>
                  <T>Profile name</T>
                </Label>
                <Input
                  id={nameId}
                  autoFocus
                  value={draft?.name ?? ""}
                  maxLength={ENVIRONMENT_PROFILE_NAME_MAX_LENGTH}
                  placeholder={gt({ context: "example profile name" })`Work`}
                  aria-invalid={Boolean(draft?.name && nameError)}
                  aria-describedby={nameError && draft?.name ? errorId : undefined}
                  onChange={(event) => draft && onChange({ ...draft, name: event.target.value })}
                />
                {nameError && draft?.name ? (
                  <p id={errorId} className="text-sm text-destructive-foreground">
                    {nameError}
                  </p>
                ) : null}
              </div>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">
                  <T>Environments</T>
                </legend>
                {environments.map((environment) => (
                  <ProfileEnvironmentRow
                    key={environment.environmentId}
                    environment={{
                      environmentId: environment.environmentId,
                      label: environment.label,
                      detail: environment.displayUrl,
                    }}
                    checked={draft?.environmentIds.includes(environment.environmentId) ?? false}
                    onCheckedChange={(checked) => {
                      if (!draft) return;
                      const others = draft.environmentIds.filter(
                        (id) => id !== environment.environmentId,
                      );
                      onChange({
                        ...draft,
                        environmentIds: checked ? [...others, environment.environmentId] : others,
                      });
                    }}
                    allowedInstanceIds={
                      draft?.providerInstanceIds?.[environment.environmentId] ?? null
                    }
                    onToggleAccount={(allInstanceIds, instanceId, included) => {
                      if (!draft) return;
                      const { providerInstanceIds: _previous, ...rest } = draft;
                      onChange({
                        ...rest,
                        ...withProfileProviderInstance(
                          draft,
                          environment.environmentId,
                          allInstanceIds,
                          instanceId,
                          included,
                        ),
                      });
                    }}
                  />
                ))}
              </fieldset>
              {draft ? (
                <ProfileProjectsFieldset
                  projectKeys={draft.projectKeys ?? null}
                  onToggle={(allProjectKeys, projectKey, included) => {
                    const { projectKeys: _previous, ...rest } = draft;
                    onChange({
                      ...rest,
                      ...withProfileProject(draft, allProjectKeys, projectKey, included),
                    });
                  }}
                />
              ) : null}
            </div>
          </DialogPanel>
          <DialogFooter>
            <Button variant="outline" onClick={() => onChange(null)}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={!canSave}>
              <T>Save</T>
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}

function ProfileEnvironmentRow({
  environment,
  checked,
  onCheckedChange,
  allowedInstanceIds,
  onToggleAccount,
}: {
  environment: {
    readonly environmentId: EnvironmentId;
    readonly label: string;
    readonly detail: string | null;
  };
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  allowedInstanceIds: ReadonlyArray<string> | null;
  onToggleAccount: (
    allInstanceIds: ReadonlyArray<string>,
    instanceId: string,
    included: boolean,
  ) => void;
}) {
  const checkboxId = useId();
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environment.environmentId));
  const instances = providers.filter((provider) => provider.enabled);
  const allInstanceIds = instances.map((provider) => provider.instanceId);
  const included = (instanceId: string) =>
    allowedInstanceIds === null || allowedInstanceIds.includes(instanceId);
  const includedCount = allInstanceIds.filter(included).length;
  return (
    <div className="flex items-start gap-2">
      <span className="flex h-5 items-center">
        <Checkbox id={checkboxId} checked={checked} onCheckedChange={onCheckedChange} />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <Label htmlFor={checkboxId}>
          <span className="min-w-0 truncate">{environment.label}</span>
          {environment.detail ? (
            <span className="min-w-0 truncate text-muted-foreground">{environment.detail}</span>
          ) : null}
        </Label>
        {checked && instances.length > 1 ? (
          <div className="flex flex-col gap-1.5 pt-1">
            {instances.map((provider) => (
              <ProfileAccountOption
                key={provider.instanceId}
                label={
                  provider.auth.email
                    ? `${provider.displayName ?? provider.driver} · ${provider.auth.email}`
                    : (provider.displayName ?? provider.driver)
                }
                checked={included(provider.instanceId)}
                // The last account stays on, or the profile would leave this environment no provider.
                disabled={included(provider.instanceId) && includedCount === 1}
                onCheckedChange={(next) =>
                  onToggleAccount(allInstanceIds, provider.instanceId, next)
                }
              />
            ))}
          </div>
        ) : (
          <EnvironmentAccountsLine environmentId={environment.environmentId} />
        )}
      </div>
    </div>
  );
}

function ProfileProjectsFieldset({
  projectKeys,
  onToggle,
}: {
  /** null shows every project. */
  projectKeys: ReadonlyArray<string> | null;
  onToggle: (allProjectKeys: ReadonlyArray<string>, projectKey: string, included: boolean) => void;
}) {
  const gt = useGT();
  const projects = useAllSidebarProjectGroups().filter(
    (project) => !project.archived && !project.isScratch,
  );
  const allProjectKeys = projects.map((project) => project.projectKey);
  const included = (projectKey: string) => projectKeys === null || projectKeys.includes(projectKey);
  const [query, setQuery] = useState("");
  const normalizedQuery = foldSearchQuery(query);
  const shownProjects =
    normalizedQuery === ""
      ? projects
      : projects.filter(
          (project) =>
            scoreSearchTerms(normalizedQuery, [
              project.displayName,
              projectSearchPathTerm(project.workspaceRoot),
              ...project.remoteEnvironmentLabels,
            ]) !== null,
        );
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">
        <T>Projects</T>
      </legend>
      <p className="mb-1 text-muted-foreground text-xs">
        <T>
          New threads in these projects use this profile's accounts. Threads without a project show
          in the profiles that allow their account.
        </T>
      </p>
      {projects.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-muted-foreground text-sm">
          <T>No projects on the connected environments yet.</T>
        </p>
      ) : (
        <>
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            {/* Native search inputs clear on Escape even during IME composition. */}
            <InputGroupInput
              size="sm"
              type="text"
              role="searchbox"
              enterKeyHint="search"
              value={query}
              aria-label={gt`Filter projects`}
              placeholder={gt`Filter projects`}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                // Enter would submit the profile form; Escape clears before it closes the dialog.
                if (event.key === "Enter") event.preventDefault();
                else if (event.key === "Escape" && query !== "") {
                  event.preventDefault();
                  event.stopPropagation();
                  setQuery("");
                }
              }}
            />
          </InputGroup>
          {shownProjects.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-center text-muted-foreground text-sm">
              <T>No projects match this filter.</T>
            </p>
          ) : (
            <div className="flex max-h-64 flex-col overflow-y-auto rounded-lg border">
              {shownProjects.map((project) => (
                <ProfileProjectOption
                  key={project.projectKey}
                  project={project}
                  checked={included(project.projectKey)}
                  onCheckedChange={(next) => onToggle(allProjectKeys, project.projectKey, next)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}

function ProfileProjectOption({
  project,
  checked,
  onCheckedChange,
}: {
  project: SidebarProjectSnapshot;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  const where = [project.workspaceRoot, ...project.remoteEnvironmentLabels].join(" · ");
  return (
    <div className="flex items-center gap-3 px-3 py-2 not-last:border-b">
      <Checkbox id={id} checked={checked} onCheckedChange={onCheckedChange} />
      <Label htmlFor={id} className="min-w-0 flex-1">
        <ProjectFavicon
          project={project}
          fallbackProjects={groupIconFallbacks(project.memberProjects, project)}
          className="size-4 shrink-0"
        />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-sm">{project.displayName}</span>
          <span className="truncate font-normal text-muted-foreground text-xs">{where}</span>
        </span>
      </Label>
    </div>
  );
}

function ProfileAccountOption({
  label,
  checked,
  disabled,
  onCheckedChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs">
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={onCheckedChange} />
      <Label htmlFor={id}>
        <span className="min-w-0 truncate text-muted-foreground">{label}</span>
      </Label>
    </span>
  );
}

export function EnvironmentAccountsLine({
  environmentId,
  allowedInstanceIds = null,
}: {
  environmentId: EnvironmentId;
  /** A profile's limit on this environment's accounts; null shows all of them. */
  allowedInstanceIds?: ReadonlyArray<string> | null;
}) {
  const gt = useGT();
  const providers = useAtomValue(providersIgnoringCheckedAtAtom(environmentId));
  const accounts = environmentAccounts(providers).filter(
    (account) => allowedInstanceIds === null || allowedInstanceIds.includes(account.instanceId),
  );
  const text =
    accounts.length > 0
      ? accounts.map((account) => `${account.provider} · ${account.email}`).join(", ")
      : providers.length > 0
        ? gt`No signed-in account`
        : gt`Switch to this environment to see its accounts`;
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
      <UserRoundIcon aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0 truncate">{text}</span>
    </span>
  );
}
