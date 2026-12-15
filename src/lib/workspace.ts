export function workspaceStorageKey(email: string): string {
  return `racik-workspace-v3:${email.trim().toLowerCase()}`;
}

export function legacyWorkspaceStorageKeys(email: string): string[] {
  const normalized = email.trim().toLowerCase();
  return [
    `racik-workspace-v2:${normalized}`,
    `racik-workspace-v1:${normalized}`,
  ];
}

export function onboardingSeedKey(email: string): string {
  return `racik-onboarding-seed-v1:${email.trim().toLowerCase()}`;
}
