export function workspaceStorageKey(email: string) {
  return `racik-workspace-v2:${email.trim().toLowerCase()}`;
}

export function onboardingSeedKey(email: string) {
  return `racik-onboarding-seed-v1:${email.trim().toLowerCase()}`;
}
