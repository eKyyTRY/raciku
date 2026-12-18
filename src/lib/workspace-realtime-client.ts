"use client";

import { createClient } from "@supabase/supabase-js";

interface RealtimeBootstrap {
  topic?: string;
  token?: string;
  supabaseUrl?: string;
  anonKey?: string;
}

export async function subscribeToWorkspaceChanges(
  onChange: () => void,
  onConnectionChange: (connected: boolean) => void,
): Promise<() => void> {
  try {
    const response = await fetch("/api/workspace?realtime=1", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) return () => {};
    const bootstrap = (await response.json()) as RealtimeBootstrap;
    if (!bootstrap.topic || !bootstrap.token || !bootstrap.supabaseUrl || !bootstrap.anonKey) {
      return () => {};
    }

    const client = createClient(bootstrap.supabaseUrl, bootstrap.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      realtime: { params: { eventsPerSecond: 5 } },
    });
    await client.realtime.setAuth(bootstrap.token);
    const channel = client
      .channel(bootstrap.topic, { config: { private: true, broadcast: { self: false } } })
      .on("broadcast", { event: "workspace_changed" }, () => onChange())
      .subscribe((status) => {
        onConnectionChange(status === "SUBSCRIBED");
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.warn("[Racik Realtime] Kanal tidak tersambung; sinkronisasi berkala tetap aktif.");
        }
      });

    let closed = false;
    let refreshTimer: number;
    const refreshToken = async () => {
      if (closed) return;
      try {
        const refreshResponse = await fetch("/api/workspace?realtime=1", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });
        if (refreshResponse.ok) {
          const refreshed = (await refreshResponse.json()) as RealtimeBootstrap;
          if (refreshed.token) await client.realtime.setAuth(refreshed.token);
        }
      } catch {
        // Keep the current token until it expires; API polling remains the fallback.
      }
      if (!closed) refreshTimer = window.setTimeout(() => void refreshToken(), 7 * 60_000);
    };
    refreshTimer = window.setTimeout(() => void refreshToken(), 7 * 60_000);

    return () => {
      closed = true;
      window.clearTimeout(refreshTimer);
      void client.removeChannel(channel);
    };
  } catch {
    return () => {};
  }
}
