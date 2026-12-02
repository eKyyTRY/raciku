"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { useData } from "@/lib/store";

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

export function OfflineBanner() {
  const pathname = usePathname();
  const { offlineQueue, syncQueue } = useData();
  const online = useSyncExternalStore(
    subscribeOnline,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  if (pathname.startsWith("/kasir")) return null;
  if (online && offlineQueue.length === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[10.5px] font-semibold text-amber-800 print:hidden">
      <WifiOff size={14} />
      {online
        ? `${offlineQueue.length} transaksi menunggu sinkronisasi.`
        : "Mode offline — kasir tetap bisa mencatat transaksi."}
      {online && offlineQueue.length > 0 ? (
        <button
          type="button"
          onClick={syncQueue}
          className="ml-auto flex items-center gap-1 rounded-full bg-amber-800 px-2.5 py-1 text-[9px] font-bold text-white"
        >
          <RefreshCw size={10} />
          Sinkronkan
        </button>
      ) : null}
    </div>
  );
}
