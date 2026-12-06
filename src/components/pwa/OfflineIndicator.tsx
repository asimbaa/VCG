import React, { useEffect, useState } from "react";
import { WifiOff, RefreshCw, CheckCircle2 } from "lucide-react";

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [justRestored, setJustRestored] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setJustRestored(true);
      const t = setTimeout(() => setJustRestored(false), 3500);
      return () => clearTimeout(t);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setJustRestored(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline && !justRestored) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 md:bottom-5 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl border shadow-2xl backdrop-blur-xl flex items-center gap-2 text-xs font-bold whitespace-nowrap transition-all ${
        !isOnline
          ? "bg-amber-950/95 border-amber-500/40 text-amber-200"
          : "bg-emerald-950/95 border-emerald-500/40 text-emerald-200"
      }`}
    >
      {!isOnline ? (
        <>
          <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>Offline Resilience Active · Cards &amp; Balances Cached Locally</span>
        </>
      ) : (
        <>
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Connection Restored · Devices &amp; Ledger Auto-Synced</span>
          <RefreshCw className="w-3 h-3 text-emerald-400 animate-spin shrink-0" />
        </>
      )}
    </div>
  );
};
