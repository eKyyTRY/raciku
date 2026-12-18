import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { migrateToStoreSnapshot } from "@/lib/repository";
import { getSupabaseConfig } from "@/lib/security/server-env";
import type { StoreSnapshot } from "@/types/racik";

const SUPABASE_TIMEOUT_MS = 5_000;

export interface StoredWorkspaceRecord {
  workspaceKey: string;
  snapshot: StoreSnapshot;
  updatedAt: string;
  updatedBy: string;
}

function assertServerContext(): void {
  if (typeof window !== "undefined") {
    throw new Error("Workspace store hanya dapat diakses di server.");
  }
}

function resolveWorkspacesDir(): string {
  const custom = process.env.RACIK_WORKSPACES_DIR?.trim();
  if (custom) return custom;
  return path.join(process.cwd(), ".racik-data", "workspaces");
}

function localWorkspaceFilePath(workspaceKey: string): string {
  const digest = createHash("sha256")
    .update(workspaceKey.trim().toLowerCase())
    .digest("hex")
    .slice(0, 32);
  return path.join(resolveWorkspacesDir(), `${digest}.json`);
}

function supabaseHeaders(serverKey: string): Record<string, string> {
  return {
    apikey: serverKey,
    ...(serverKey.startsWith("eyJ")
      ? { Authorization: `Bearer ${serverKey}` }
      : {}),
    "Content-Type": "application/json",
  };
}

export async function loadWorkspaceSnapshot(
  workspaceKey: string,
): Promise<{
  record: StoredWorkspaceRecord | null;
  mode: "supabase" | "local-file";
}> {
  assertServerContext();
  const cleanKey = workspaceKey.trim().toLowerCase();
  if (!cleanKey) return { record: null, mode: "local-file" };

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const res = await fetch(
        `${cfg.url}/rest/v1/racik_workspaces?workspace_key=eq.${encodeURIComponent(cleanKey)}&select=workspace_key,snapshot,updated_at,updated_by&limit=1`,
        {
          method: "GET",
          headers: supabaseHeaders(cfg.serverKey),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          workspace_key?: string;
          snapshot?: unknown;
          updated_at?: string;
          updated_by?: string;
        }>;
        const row = Array.isArray(rows) ? rows[0] : null;
        if (!row) return { record: null, mode: "supabase" };
        const migrated = migrateToStoreSnapshot(row.snapshot);
        if (!migrated) return { record: null, mode: "supabase" };
        return {
          record: {
            workspaceKey: cleanKey,
            snapshot: migrated,
            updatedAt: row.updated_at ?? new Date().toISOString(),
            updatedBy: row.updated_by ?? cleanKey,
          },
          mode: "supabase",
        };
      }
      return { record: null, mode: "supabase" };
    } catch {
      return { record: null, mode: "supabase" };
    }
  }

  const filePath = localWorkspaceFilePath(cleanKey);
  if (!existsSync(/*turbopackIgnore: true*/ filePath)) {
    return { record: null, mode: "local-file" };
  }

  try {
    const raw = JSON.parse(
      readFileSync(/*turbopackIgnore: true*/ filePath, "utf8"),
    ) as {
      workspaceKey?: string;
      snapshot?: unknown;
      updatedAt?: string;
      updatedBy?: string;
    };
    const migrated = migrateToStoreSnapshot(raw.snapshot);
    if (!migrated) return { record: null, mode: "local-file" };
    return {
      record: {
        workspaceKey: cleanKey,
        snapshot: migrated,
        updatedAt: raw.updatedAt ?? new Date().toISOString(),
        updatedBy: raw.updatedBy ?? cleanKey,
      },
      mode: "local-file",
    };
  } catch {
    return { record: null, mode: "local-file" };
  }
}

export async function saveWorkspaceSnapshot(
  workspaceKey: string,
  snapshot: StoreSnapshot,
  updatedBy: string,
  expectedUpdatedAt: string | null,
): Promise<{
  ok: boolean;
  conflict?: boolean;
  updatedAt: string;
  mode: "supabase" | "local-file";
}> {
  assertServerContext();
  const cleanKey = workspaceKey.trim().toLowerCase();
  const updatedAt = new Date().toISOString();

  const cfg = getSupabaseConfig();
  if (cfg) {
    try {
      const isUpdate = expectedUpdatedAt !== null;
      const query = isUpdate
        ? `workspace_key=eq.${encodeURIComponent(cleanKey)}&updated_at=eq.${encodeURIComponent(expectedUpdatedAt)}`
        : "";
      const res = await fetch(
        `${cfg.url}/rest/v1/racik_workspaces${isUpdate ? `?${query}` : ""}`,
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: {
            ...supabaseHeaders(cfg.serverKey),
            Prefer: "return=representation",
          },
          body: JSON.stringify({
            workspace_key: cleanKey,
            snapshot,
            updated_at: updatedAt,
            updated_by: updatedBy.trim().toLowerCase(),
          }),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (res.ok) {
        const rows = await res.json() as unknown[];
        if (isUpdate && rows.length === 0) {
          return { ok: false, conflict: true, updatedAt, mode: "supabase" };
        }
        return { ok: true, updatedAt, mode: "supabase" };
      }
      if (res.status === 409 || res.status === 412) {
        return { ok: false, conflict: true, updatedAt, mode: "supabase" };
      }
      return { ok: false, updatedAt, mode: "supabase" };
    } catch {
      return { ok: false, updatedAt, mode: "supabase" };
    }
  }

  try {
    const filePath = localWorkspaceFilePath(cleanKey);
    const dir = path.dirname(filePath);
    mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const tmpFile = `${filePath}.${process.pid}.tmp`;
    writeFileSync(
      /*turbopackIgnore: true*/ tmpFile,
      JSON.stringify(
        {
          workspaceKey: cleanKey,
          snapshot,
          updatedAt,
          updatedBy: updatedBy.trim().toLowerCase(),
        },
        null,
        2,
      ),
      "utf8",
    );
    renameSync(/*turbopackIgnore: true*/ tmpFile, /*turbopackIgnore: true*/ filePath);
    return { ok: true, updatedAt, mode: "local-file" };
  } catch {
    return { ok: false, updatedAt, mode: "local-file" };
  }
}
