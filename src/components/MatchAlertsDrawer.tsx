import { useEffect } from "react";
import { CheckCircle2, Loader2, RefreshCw, ShieldCheck, Sparkles, X } from "lucide-react";
import type { CommunityItem, MatchAlert } from "../types";
import { formatRelativeTime } from "../utils/storage";
import { ItemVisual } from "./ItemVisual";

interface MatchAlertsDrawerProps {
  isOpen: boolean;
  alerts: MatchAlert[];
  itemsById: Map<string, CommunityItem>;
  isScanning: boolean;
  scanError: string | null;
  onClose: () => void;
  onScanAll: () => void;
  onStartVerification: (alert: MatchAlert) => void;
  onDismissAlert: (alertId: string) => void;
}

export function MatchAlertsDrawer({
  isOpen,
  alerts,
  itemsById,
  isScanning,
  scanError,
  onClose,
  onScanAll,
  onStartVerification,
  onDismissAlert,
}: MatchAlertsDrawerProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const visibleAlerts = alerts.filter((a) => a.status !== "dismissed");

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="alerts-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-[#E6E0D4] bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E6E0D4] bg-white px-6 py-4">
          <div>
            <h2
              id="alerts-drawer-title"
              className="font-display text-xl font-bold tracking-tight text-[#1C1917]"
            >
              Match Alerts
            </h2>
            <p className="text-xs text-[#57534E]">
              Quiet background matches connecting lost reports with found items.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close match alerts drawer"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE6] hover:text-[#1C1917]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between border-b border-[#EFE9D8] bg-[#F3EFE6]/60 px-6 py-3">
          <span className="text-xs font-medium text-[#57534E] tabular-nums">
            {visibleAlerts.length} active {visibleAlerts.length === 1 ? "match" : "matches"}
          </span>
          <button
            type="button"
            disabled={isScanning}
            onClick={onScanAll}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#D6CCB2] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#FBF9F5] disabled:opacity-60 whitespace-nowrap"
          >
            {isScanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5 text-[#2563EB]" />
            )}
            {isScanning ? "Scanning board…" : "Scan Open Reports"}
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {scanError && (
            <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-xs text-[#9F1239]">
              <p className="font-semibold">Background scan paused</p>
              <p className="mt-1">{scanError}</p>
            </div>
          )}

          {visibleAlerts.length === 0 ? (
            <div className="rounded-xl border border-[#E5DEC9] bg-white p-8 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-[#78716C]" aria-hidden="true" />
              <h3 className="mt-3 font-display text-base font-bold text-[#1C1917]">
                No pending match alerts right now
              </h3>
              <p className="mt-1 text-sm text-[#57534E]">
                Whenever a new Lost or Found item is posted, our background detective checks photos, descriptions, locations, and times automatically.
              </p>
            </div>
          ) : (
            visibleAlerts.map((alert) => {
              const lostItem = itemsById.get(alert.lostItemId);
              const foundItem = itemsById.get(alert.foundItemId);
              if (!lostItem || !foundItem) return null;

              const alreadyReunited =
                lostItem.status === "reunited" || foundItem.status === "reunited";

              return (
                <article
                  key={alert.id}
                  className="overflow-hidden rounded-2xl border border-[#E6E0D4] bg-white shadow-[0_1px_3px_rgba(28,25,23,0.04)]"
                >
                  <div className="flex items-center justify-between border-b border-[#EFEAE0] bg-[#FDF6F6] px-5 py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9F1239]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      {alreadyReunited ? "Reunited Match" : "Potential Match"}
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#1C1917] tabular-nums">
                      {alert.confidenceScore}% confidence · {formatRelativeTime(alert.createdAt)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 p-5 pb-3">
                    <div className="space-y-1.5">
                      <div className="aspect-[4/3] overflow-hidden rounded-lg border border-[#EFE9D8]">
                        <ItemVisual
                          imageUrl={lostItem.imageUrl}
                          title={lostItem.title}
                          category={lostItem.category}
                          className="h-full w-full"
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-[#B45309]">Lost Report</p>
                      <p className="line-clamp-1 text-xs font-semibold text-[#1C1917]">
                        {lostItem.title}
                      </p>
                      <p className="truncate text-[11px] text-[#78716C]">{lostItem.locationName}</p>
                    </div>

                    <div className="space-y-1.5">
                      <div className="aspect-[4/3] overflow-hidden rounded-lg border border-[#EFE9D8]">
                        <ItemVisual
                          imageUrl={foundItem.imageUrl}
                          title={foundItem.title}
                          category={foundItem.category}
                          className="h-full w-full"
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-[#047857]">Found Item</p>
                      <p className="line-clamp-1 text-xs font-semibold text-[#1C1917]">
                        {foundItem.title}
                      </p>
                      <p className="truncate text-[11px] text-[#78716C]">{foundItem.locationName}</p>
                    </div>
                  </div>

                  <div className="px-5 pb-4">
                    <p className="text-sm leading-relaxed text-[#1C1917]">{alert.matchSummary}</p>

                    <dl className="mt-3 grid grid-cols-1 gap-1.5 border-t border-[#F3EFE6] pt-3 text-xs text-[#57534E] sm:grid-cols-2">
                      <div>
                        <dt className="font-semibold text-[#1C1917]">Visual</dt>
                        <dd>{alert.matchingSignals.visual}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-[#1C1917]">Location &amp; Timing</dt>
                        <dd>
                          {alert.matchingSignals.location} · {alert.matchingSignals.timing}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#F3EFE6] bg-[#FBF9F5] px-5 py-3">
                    {alreadyReunited ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669]">
                        <CheckCircle2 className="h-4 w-4" />
                        Item marked as reunited
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onDismissAlert(alert.id)}
                          className="min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium text-[#57534E] hover:bg-[#EFE9D8] hover:text-[#1C1917]"
                        >
                          Not a Match
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartVerification(alert)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#3B5BDB] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#2F4AC0] whitespace-nowrap"
                        >
                          <ShieldCheck className="h-4 w-4" />
                          Verify Ownership &amp; Claim
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
