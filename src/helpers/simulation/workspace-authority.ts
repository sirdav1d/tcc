import type { WorkspaceAuthority } from "@/types/simulation-ui";

export function canAdoptWorkspaceAuthority(current: WorkspaceAuthority, incoming: WorkspaceAuthority) {
  if (incoming.journey.version < current.journey.version) return false;
  if (!current.attempt) return true;
  if (!incoming.attempt) return incoming.journey.version > current.journey.version;
  if (incoming.attempt.id === current.attempt.id) {
    return incoming.attempt.stateVersion >= current.attempt.stateVersion && incoming.attempt.crmVersion >= current.attempt.crmVersion;
  }
  return incoming.journey.version > current.journey.version || Date.parse(incoming.attempt.serverNow) > Date.parse(current.attempt.serverNow);
}
