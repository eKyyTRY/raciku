import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  applyWorkspaceDelta,
  emptyStoreSnapshot,
  migrateToStoreSnapshot,
  type WorkspaceDelta,
} from "@/lib/repository";
import { getSupabaseConfig } from "@/lib/security/server-env";
import type { StoreSnapshot } from "@/types/racik";

const SUPABASE_TIMEOUT_MS = 5_000;

export interface StoredWorkspaceRecord {
  workspaceKey: string;
  snapshot: StoreSnapshot;
  updatedAt: string | null;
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

async function logSupabaseSaveFailure(
  response: Response,
  workspaceKey: string,
  updatedBy: string,
): Promise<void> {
  let upstreamCode = "unknown";
  let upstreamMessage = "";
  try {
    const body = (await response.json()) as {
      code?: unknown;
      message?: unknown;
      error?: unknown;
    };
    if (typeof body.code === "string") upstreamCode = body.code.slice(0, 80);
    const message = typeof body.message === "string"
      ? body.message
      : typeof body.error === "string"
        ? body.error
        : "";
    upstreamMessage = message
      .replaceAll(workspaceKey, "[workspace]")
      .replaceAll(updatedBy, "[user]")
      .replace(/[\r\n\t]/g, " ")
      .slice(0, 180);
  } catch {
    // Do not log raw upstream response bodies.
  }
  console.error("[Racik Workspace] Supabase save failed", {
    status: response.status,
    upstreamCode,
    upstreamMessage,
  });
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
      const relational = await fetch(
        `${cfg.url}/rest/v1/rpc/racik_read_workspace`,
        {
          method: "POST",
          headers: supabaseHeaders(cfg.serverKey),
          body: JSON.stringify({ p_workspace_key: cleanKey }),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (relational.ok) {
        const loaded = await relational.json() as {
          workspace?: unknown;
          updatedAt?: string | null;
          updatedBy?: string | null;
          hasData?: boolean;
        } | null;
        if (loaded === null) return { record: null, mode: "supabase" };
        if (loaded.hasData === false) return { record: null, mode: "supabase" };
        const migrated = loaded.workspace
          ? migrateToStoreSnapshot(loaded.workspace)
          : null;
        if (!migrated) {
          console.error("[Racik Workspace] Relational workspace has an invalid shape");
          throw new Error("Supabase relational workspace is invalid");
        }
        return {
          record: {
            workspaceKey: cleanKey,
            snapshot: migrated,
            updatedAt: loaded.updatedAt ?? null,
            updatedBy: loaded.updatedBy ?? cleanKey,
          },
          mode: "supabase",
        };
      } else {
        let upstreamCode = "unknown";
        try {
          const body = await relational.json() as { code?: unknown };
          if (typeof body.code === "string") upstreamCode = body.code;
        } catch {
          // Do not log raw upstream response bodies.
        }
        console.error("[Racik Workspace] Relational load failed", {
          status: relational.status,
          upstreamCode,
        });
        throw new Error("Supabase relational workspace load failed");
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Supabase ")) {
        throw error;
      }
      const cause = error instanceof Error
        ? (error.cause as { code?: unknown } | undefined)
        : undefined;
      console.error("[Racik Workspace] Supabase load request failed", {
        code:
          typeof cause?.code === "string"
            ? cause.code
            : error instanceof Error
              ? error.name
              : "unknown",
      });
      throw new Error("Supabase workspace load unavailable");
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

export async function saveWorkspaceDelta(
  workspaceKey: string,
  delta: WorkspaceDelta,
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
      const res = await fetch(
        `${cfg.url}/rest/v1/rpc/racik_apply_workspace_delta`,
        {
          method: "POST",
          headers: supabaseHeaders(cfg.serverKey),
          body: JSON.stringify({
            p_workspace_key: cleanKey,
            p_delta: delta,
            p_expected_updated_at: expectedUpdatedAt,
            p_updated_by: updatedBy.trim().toLowerCase(),
          }),
          signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
        },
      );
      if (res.ok) {
        const body = await res.json() as { updatedAt?: unknown };
        const persistedUpdatedAt = typeof body?.updatedAt === "string" ? body.updatedAt : updatedAt;
        return { ok: true, updatedAt: persistedUpdatedAt, mode: "supabase" };
      }
      let upstreamCode = "unknown";
      try {
        const body = await res.clone().json() as { code?: unknown };
        if (typeof body.code === "string") upstreamCode = body.code;
      } catch {
        // Do not log raw upstream response bodies.
      }
      if (res.status === 409 || res.status === 412 || upstreamCode === "40001") {
        return { ok: false, conflict: true, updatedAt, mode: "supabase" };
      }
      await logSupabaseSaveFailure(
        res,
        cleanKey,
        updatedBy.trim().toLowerCase(),
      );
      return { ok: false, updatedAt, mode: "supabase" };
    } catch (error) {
      const cause = error instanceof Error
        ? (error.cause as { code?: unknown } | undefined)
        : undefined;
      console.error("[Racik Workspace] Supabase save request failed", {
        code:
          typeof cause?.code === "string"
            ? cause.code
            : error instanceof Error
              ? error.name
              : "unknown",
      });
      return { ok: false, updatedAt, mode: "supabase" };
    }
  }

  try {
    const current = await loadWorkspaceSnapshot(cleanKey);
    const currentVersion = current.record?.updatedAt ?? null;
    const expectedTime = expectedUpdatedAt ? Date.parse(expectedUpdatedAt) : Number.NaN;
    const currentTime = currentVersion ? Date.parse(currentVersion) : Number.NaN;
    if (
      currentVersion === null
        ? expectedUpdatedAt !== null
        : !Number.isFinite(expectedTime) || expectedTime !== currentTime
    ) {
      return { ok: false, conflict: true, updatedAt, mode: "local-file" };
    }
    const next = applyWorkspaceDelta(current.record?.snapshot ?? emptyStoreSnapshot(), delta);
    if (!next) return { ok: false, updatedAt, mode: "local-file" };
    const filePath = localWorkspaceFilePath(cleanKey);
    const dir = path.dirname(filePath);
    mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    const tmpFile = `${filePath}.${process.pid}.tmp`;
    writeFileSync(
      /*turbopackIgnore: true*/ tmpFile,
      JSON.stringify(
        {
          workspaceKey: cleanKey,
          snapshot: next,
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
