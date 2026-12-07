import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { environmentProfileNames } from "@t3tools/client-runtime/environment-profiles";
import { BriefcaseIcon } from "lucide-react";

import { useProject } from "../../state/entities";
import {
  useEnvironmentProfiles,
  useProjectEnvironmentProfile,
} from "../../state/environmentProfiles";
import type { SidebarThreadSummary } from "../../types";

export function ThreadProfileLine({
  thread,
}: {
  thread: Pick<SidebarThreadSummary, "environmentId" | "projectId">;
}) {
  const [state] = useEnvironmentProfiles();
  const project = useProject(scopeProjectRef(thread.environmentId, thread.projectId));
  const projectProfile = useProjectEnvironmentProfile(project);
  const names = projectProfile
    ? [projectProfile.name]
    : environmentProfileNames(state.profiles, thread.environmentId);
  if (names.length === 0) return null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <BriefcaseIcon aria-hidden className="size-3 shrink-0 stroke-muted-foreground" />
      <div className="min-w-0 truncate text-foreground/75">{names.join(", ")}</div>
    </div>
  );
}
