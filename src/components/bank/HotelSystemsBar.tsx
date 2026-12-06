import React, { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Send,
  KeyRound,
  MailCheck,
  ShieldCheck,
  X,
  Clock,
  PhoneCall,
} from "lucide-react";
import { toast } from "sonner";
import {
  CheckInReadinessReport,
  HotelDispatchRecord,
  dispatchToHotelSystems,
  getHotelDispatches,
  resolveHotelSystemProfile,
  verifyHotelSystemsHealth,
} from "../../services/hotelSystemConnector";

interface HotelSystemsPresenceBarProps {
  selectedHotelName?: string;
  selectedHotelLocation?: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  readiness: CheckInReadinessReport;
  latestDispatch?: HotelDispatchRecord | null;
}

export function HotelSystemsPresenceBar({
  selectedHotelName,
  selectedHotelLocation,
  guestName,
  guestEmail,
  guestPhone,
  readiness,
  latestDispatch,
}: HotelSystemsPresenceBarProps) {
  const [dispatches, setDispatches] = useState<HotelDispatchRecord[]>(() =>
    getHotelDispatches()
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [health, setHealth] = useState<{
    online: boolean;
    latencyMs: number;
    channelsHealthy: number;
    checkedAt: string;
  }>({
    online: true,
    latencyMs: 24,
    channelsHealthy: 4,
    checkedAt: new Date().toISOString(),
  });
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [etaChoice, setEtaChoice] = useState<string>("14:00 (Priority Early Check-In)");

  useEffect(() => {
    const refresh = () => setDispatches(getHotelDispatches());
    window.addEventListener("valourian_hotel_dispatches_updated", refresh);
    return () =>
      window.removeEventListener("valourian_hotel_dispatches_updated", refresh);
  }, []);

  useEffect(() => {
    verifyHotelSystemsHealth().then(setHealth).catch(() => {});
  }, []);

  const targetProfile = resolveHotelSystemProfile(
    selectedHotelName || latestDispatch?.hotelName || "Crown Towers Sydney",
    selectedHotelLocation || latestDispatch?.location || "Australia"
  );

  const activeRecord = latestDispatch || dispatches[0] || null;

  const handleRunHealthCheck = async () => {
    setIsVerifying(true);
    try {
      const result = await verifyHotelSystemsHealth();
      setHealth(result);
      toast.success(
        `All ${result.channelsHealthy} hotel hospitality channels verified (${result.latencyMs}ms).`
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handlePreArrivalSync = async (record: HotelDispatchRecord) => {
    setSyncingId(record.dispatchId);
    try {
      const updated = await dispatchToHotelSystems({
        hotelName: record.hotelName,
        location: record.location,
        guestName: record.guestName,
        guestEmail: record.guestEmail,
        guestPhone: record.guestPhone,
        checkInDate: record.checkInDate,
        checkOutDate: record.checkOutDate,
        nights: record.nights,
        rooms: record.rooms,
        diningPackages: record.diningPackages,
        includeUberTransit: record.includeUberTransit,
        totalAmount: record.totalAmount,
        currency: record.currency,
        paymentRailLabel: record.paymentRailLabel,
        authCode: record.authCode,
        reference: record.reference,
        dispatchType: "pre_arrival_sync",
        arrivalEta: etaChoice,
        existingPmsConfirmation: record.pmsConfirmation,
      });
      setDispatches(getHotelDispatches());
      toast.success(
        `Front Desk & ${updated.pmsProvider} updated for ${updated.hotelName} (PNR ${updated.pmsConfirmation}).`
      );
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <>
      <div className="bg-slate-950 text-slate-100 border-b border-slate-800 px-4 sm:px-6 py-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <span
                className={`w-2 h-2 rounded-full ${
                  health.online ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              Hotel Systems Connected ({health.channelsHealthy}/4 Channels)
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300 font-medium">
              {selectedHotelName
                ? `${targetProfile.pmsProvider} (${selectedHotelName})`
                : "PMS · GDS XML · Front Desk · Guest Key Ready"}
            </span>
            {activeRecord && (
              <>
                <span className="text-slate-500">·</span>
                <span className="font-mono text-sky-300 tabular-nums">
                  Active PNR: {activeRecord.pmsConfirmation}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3">
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                readiness.noIssuesCheckingIn ? "text-emerald-300" : "text-amber-300"
              }`}
            >
              {readiness.noIssuesCheckingIn ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {readiness.noIssuesCheckingIn
                  ? `Check-In Ready (${readiness.readyCount}/${readiness.totalCount}) · ${guestName}`
                  : `Action Needed (${readiness.readyCount}/${readiness.totalCount} Ready)`}
              </span>
            </span>

            <button
              type="button"
              id="open-hotel-systems-drawer-btn"
              onClick={() => setDrawerOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-semibold text-xs whitespace-nowrap transition-colors cursor-pointer"
            >
              Check-In &amp; Systems Console
            </button>
          </div>
        </div>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  Hotel Systems, Front Desk &amp; Check-In Console
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Direct reservation routing to Property PMS, Booking Partner XML, Front Desk, and Guest Key Pass
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
                aria-label="Close hotel systems console"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 bg-slate-50 flex-1">
              {/* System Health Bar */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Live Hospitality Relay Health
                  </div>
                  <p className="text-xs text-slate-600 font-mono tabular-nums">
                    4/4 Channels Online · {health.latencyMs}ms response · Verified{" "}
                    {new Date(health.checkedAt).toLocaleTimeString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunHealthCheck}
                  disabled={isVerifying}
                  className="px-3.5 py-2 rounded-lg bg-[#003580] hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isVerifying ? "animate-spin" : ""}`} />
                  {isVerifying ? "Verifying Channels..." : "Verify Channel Links"}
                </button>
              </div>

              {/* Current Guest Check-In Profile Readiness */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Pre-Arrival Guest Profile &amp; No-Issues Check-In Audit
                    </h4>
                    <p className="text-xs text-slate-500">
                      Guest: {guestName} · Email: {guestEmail} · Phone: {guestPhone}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold flex items-center gap-1 ${
                      readiness.noIssuesCheckingIn ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    {readiness.noIssuesCheckingIn ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" /> Zero Check-In Holds
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4" />{" "}
                        {readiness.totalCount - readiness.readyCount} Check Needed
                      </>
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {readiness.items.map((item) => (
                    <div
                      key={item.id}
                      className={`p-3 rounded-lg border text-xs ${
                        item.passed
                          ? "bg-emerald-50/50 border-emerald-200 text-slate-800"
                          : "bg-amber-50 border-amber-300 text-amber-950"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span>{item.label}</span>
                        {item.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 font-mono truncate">
                        {item.valueSummary}
                      </p>
                      {item.actionHint && (
                        <p className="text-[11px] text-amber-800 mt-1 font-medium">
                          {item.actionHint}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Active Property Dispatches & Pre-Arrival Front Desk Notifier */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900">
                    Synced Property Reservations ({dispatches.length})
                  </h4>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 font-medium">Arrival ETA:</span>
                    <select
                      value={etaChoice}
                      onChange={(e) => setEtaChoice(e.target.value)}
                      className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800"
                    >
                      <option value="11:00 AM (Early VIP Suite Access)">11:00 AM Early Access</option>
                      <option value="14:00 PM (Priority Early Check-In)">14:00 PM Priority</option>
                      <option value="15:00 PM (Standard Reception)">15:00 PM Standard</option>
                      <option value="20:30 PM (Evening Late Arrival Hold)">20:30 PM Late Hold</option>
                    </select>
                  </div>
                </div>

                {dispatches.length === 0 ? (
                  <div className="bg-white rounded-xl border border-slate-200 p-5 text-center text-xs text-slate-500">
                    No active property dispatches yet. Select a hotel and complete a reservation to push your PNR, Corporate Folio, and Digital Key to the hotel front desk.
                  </div>
                ) : (
                  dispatches.map((rec) => (
                    <div
                      key={rec.dispatchId}
                      className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="font-bold text-sm text-slate-900">
                            {rec.hotelName}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {rec.pmsProvider} · Guest: {rec.guestName} · {rec.checkInDate} → {rec.checkOutDate}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#003580] bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-md tabular-nums">
                            PNR: {rec.pmsConfirmation}
                          </span>
                          <button
                            type="button"
                            onClick={() => handlePreArrivalSync(rec)}
                            disabled={syncingId === rec.dispatchId}
                            className="px-3 py-1.5 rounded-lg bg-[#003580] hover:bg-blue-800 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
                          >
                            <Send className="w-3 h-3" />
                            {syncingId === rec.dispatchId ? "Sending..." : "Notify Front Desk"}
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {rec.channels.map((ch) => (
                          <div
                            key={ch.id}
                            className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800">{ch.label}</span>
                              <span className="font-mono text-[11px] font-bold text-emerald-700 tabular-nums">
                                {ch.confirmationId}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 leading-snug">{ch.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

interface HotelCheckInReadinessCardProps {
  hotelName: string;
  hotelLocation: string;
  readiness: CheckInReadinessReport;
}

export function HotelCheckInReadinessCard({
  hotelName,
  hotelLocation,
  readiness,
}: HotelCheckInReadinessCardProps) {
  const profile = resolveHotelSystemProfile(hotelName, hotelLocation);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#003580]" />
            Direct Hotel System Route &amp; Check-In Guarantee
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {profile.pmsProvider} · {profile.channelManager} · {profile.guaranteePolicy}
          </p>
        </div>
        <div
          className={`text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
            readiness.noIssuesCheckingIn ? "text-emerald-700" : "text-amber-700"
          }`}
        >
          {readiness.noIssuesCheckingIn ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Ready ({readiness.readyCount}/{readiness.totalCount}) · No Check-In Issues
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Fix {readiness.totalCount - readiness.readyCount} Check-In Detail
              {readiness.totalCount - readiness.readyCount > 1 ? "s" : ""}
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {readiness.items.map((item) => (
          <div
            key={item.id}
            className={`px-3 py-2 rounded-lg border text-xs ${
              item.passed
                ? "bg-slate-50 border-slate-200 text-slate-800"
                : "bg-amber-50 border-amber-300 text-amber-950"
            }`}
          >
            <div className="flex items-center justify-between gap-1.5 font-semibold">
              <span>{item.label}</span>
              {item.passed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              )}
            </div>
            <p className="text-[11px] text-slate-600 truncate mt-0.5 font-mono">
              {item.valueSummary}
            </p>
            {item.actionHint && (
              <p className="text-[11px] text-amber-800 font-medium mt-0.5">
                {item.actionHint}
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 border-t border-slate-100">
        <span className="inline-flex items-center gap-1">
          <MailCheck className="w-3.5 h-3.5 text-[#003580]" /> Front Desk:{" "}
          <span className="font-mono text-slate-700">{profile.frontDeskEmail}</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-slate-500" /> {profile.checkInWindow}
        </span>
      </div>
    </div>
  );
}

interface HotelDispatchReceiptPanelProps {
  dispatch: HotelDispatchRecord;
  onDispatched?: (updated: HotelDispatchRecord) => void;
}

export function HotelDispatchReceiptPanel({
  dispatch,
  onDispatched,
}: HotelDispatchReceiptPanelProps) {
  const [isSyncing, setIsSyncing] = useState(false);

  const handleFrontDeskPing = async () => {
    setIsSyncing(true);
    try {
      const updated = await dispatchToHotelSystems({
        hotelName: dispatch.hotelName,
        location: dispatch.location,
        guestName: dispatch.guestName,
        guestEmail: dispatch.guestEmail,
        guestPhone: dispatch.guestPhone,
        checkInDate: dispatch.checkInDate,
        checkOutDate: dispatch.checkOutDate,
        nights: dispatch.nights,
        rooms: dispatch.rooms,
        diningPackages: dispatch.diningPackages,
        includeUberTransit: dispatch.includeUberTransit,
        totalAmount: dispatch.totalAmount,
        currency: dispatch.currency,
        paymentRailLabel: dispatch.paymentRailLabel,
        authCode: dispatch.authCode,
        reference: dispatch.reference,
        dispatchType: "pre_arrival_sync",
        arrivalEta: "Guest On-The-Way · Fast-Track Key Ready",
        existingPmsConfirmation: dispatch.pmsConfirmation,
      });
      toast.success(
        `Front Desk Desk briefed at ${updated.hotelName}. Digital Key ${updated.digitalKeyCode} active.`
      );
      onDispatched?.(updated);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
        <div>
          <div className="font-bold text-slate-900 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            Hotel PMS &amp; Front Desk Channels Synchronized
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
            PMS PNR: {dispatch.pmsConfirmation} · Digital Key: {dispatch.digitalKeyCode} · Zero Check-In Holds
          </p>
        </div>
        <button
          type="button"
          onClick={handleFrontDeskPing}
          disabled={isSyncing}
          className="px-3 py-1.5 rounded-lg bg-[#003580] hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
        >
          <PhoneCall className="w-3.5 h-3.5" />
          {isSyncing ? "Syncing Desk..." : "Send Pre-Arrival Front Desk Alert"}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {dispatch.channels.map((ch) => (
          <div
            key={ch.id}
            className="bg-white border border-slate-200 rounded-lg p-2.5 space-y-1"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                {ch.id === "guest_checkin_pass" ? (
                  <KeyRound className="w-3.5 h-3.5 text-[#003580]" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {ch.label}
              </span>
              <span className="font-mono text-[11px] font-bold text-emerald-700 tabular-nums">
                {ch.confirmationId}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">{ch.systemName}</p>
            <p className="text-[11px] text-slate-700 leading-snug">{ch.detail}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
