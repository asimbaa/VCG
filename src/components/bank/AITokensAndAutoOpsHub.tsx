import React, { useEffect, useState } from "react";
import {
  Cpu,
  CreditCard,
  Download,
  Globe,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
  CheckCircle2,
  Copy,
  ShoppingBag,
  Layers,
} from "lucide-react";
import { toast } from "sonner";
import {
  aiTokenAndAutoOpsService,
  AutoOpsSnapshot,
  formatTokenCompact,
} from "../../services/aiTokenAndAutoOpsService";
import { unifiedBankCardSync, UnifiedBankCard } from "../../services/unifiedBankCardSync";

export function AITokensAndAutoOpsHub() {
  const [snap, setSnap] = useState<AutoOpsSnapshot>(() => aiTokenAndAutoOpsService.getSnapshot());
  const [cards, setCards] = useState<UnifiedBankCard[]>(() => unifiedBankCardSync.getCards());
  const [selectedCardId, setSelectedCardId] = useState<string>(
    () => unifiedBankCardSync.getActivePaymentCardId()
  );
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    const unsubOps = aiTokenAndAutoOpsService.subscribe(setSnap);
    const unsubCards = unifiedBankCardSync.subscribe((next) => {
      setCards(next);
      if (next.length > 0 && !next.some((c) => c.id === selectedCardId)) {
        setSelectedCardId(next[0].id);
      }
    });
    return () => {
      unsubOps();
      unsubCards();
    };
  }, [selectedCardId]);

  const activeCard = cards.find((c) => c.id === selectedCardId) || cards[0];

  const handleCopy = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    toast.success(`Copied ${label} to clipboard!`);
  };

  const handleBuyTokens = async (serviceId: string, tokenAmount: number) => {
    setIsBusy(true);
    try {
      const res = await aiTokenAndAutoOpsService.purchaseAITokens({
        serviceId,
        tokenAmount,
        cardId: activeCard?.id,
      });
      toast.success(
        `+${formatTokenCompact(tokenAmount)} tokens procured for ${res.service.provider} via Card •••• ${res.cardUsed.last4} ($${res.costAUD.toLocaleString("en-AU")} AUD · +$${res.cashbackEarned.toLocaleString("en-AU")} Cashback)`
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleBuyAllSuperImmense = async (tranchePerProvider: number) => {
    setIsBusy(true);
    try {
      const res = await aiTokenAndAutoOpsService.buySuperImmenseTokensAcrossAllServices(
        tranchePerProvider,
        activeCard?.id
      );
      toast.success(
        `Acquired +${formatTokenCompact(res.totalTokensAdded)} AI tokens across all ${res.providersUpdated} AI platforms via Card •••• ${res.cardLast4} (+$${res.totalCashbackAUD.toLocaleString("en-AU")} cashback)`
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunFullCycle = async () => {
    setIsBusy(true);
    try {
      const res = await aiTokenAndAutoOpsService.executeFullAutonomousCycle(activeCard?.id);
      toast.success(
        `Auto-Published ${res.publishedCount} edge apps, Auto-Updated ${res.cardsActivated} cards across all devices, & Auto-Purchased ${res.purchasedAssetsCount} required assets!`
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleBuyAsset = async (assetId: string) => {
    setIsBusy(true);
    try {
      const res = await aiTokenAndAutoOpsService.purchaseRequiredAsset(assetId, activeCard?.id);
      toast.success(
        `Purchased ${res.asset.name} via Card •••• ${res.cardUsed.last4} · Receipt ${res.receiptCode}`
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-slate-100">
      {/* Executive Header & Master Controls */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950/50 to-slate-950 border border-emerald-500/30 rounded-3xl p-6 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-black uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Token Procurement &amp; Autonomous Operations</span>
            </div>
            <h2 className="text-2xl font-black tracking-tight text-white">
              Super-Immense AI Tokens &amp; Auto-Publish / Auto-Update / Auto-Purchase
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
              Acquire massive multi-trillion token allocations across every leading AI provider using your Bank Cards, with ad-free enterprise tiers and continuous automated publishing, device updates, and required asset procurement.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-4 py-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Total AI Tokens Held</div>
              <div className="text-xl font-black text-emerald-400 font-mono tabular-nums mt-0.5">
                {formatTokenCompact(snap.totalTokensHeld)}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-4 py-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Assets Owned</div>
              <div className="text-xl font-black text-white font-mono tabular-nums mt-0.5">
                {snap.requiredAssets.filter((a) => a.status === "owned").length}/{snap.requiredAssets.length}
              </div>
            </div>
            <div className="bg-slate-950/80 border border-slate-800 rounded-2xl px-4 py-3 col-span-2 sm:col-span-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Published Targets</div>
              <div className="text-xl font-black text-cyan-400 font-mono tabular-nums mt-0.5">
                {snap.publishTargets.length} Live
              </div>
            </div>
          </div>
        </div>

        {/* Payment Card Selector & One-Tap Bulk Actions */}
        <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 pt-4 border-t border-slate-800/80">
          <div className="flex items-center gap-2.5 bg-slate-950/80 border border-slate-800 rounded-2xl px-3.5 py-2.5 flex-1">
            <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Settlement Bank Card (5.5%+ Cashback · 0% FX)
              </span>
              <select
                value={activeCard?.id || ""}
                onChange={(e) => {
                  setSelectedCardId(e.target.value);
                  unifiedBankCardSync.setActivePaymentCardId(e.target.value);
                }}
                className="w-full bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
              >
                {cards.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900 text-white">
                    {c.name} (•••• {c.last4}) — ${Number(c.balance || 0).toLocaleString("en-AU")} AUD
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleBuyAllSuperImmense(1_000_000_000_000)}
              className="px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Zap className="w-4 h-4" />
              <span>Buy +1T Tokens Every AI</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleBuyAllSuperImmense(10_000_000_000_000)}
              className="px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>Buy +10T Mega Cluster</span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleRunFullCycle}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl shadow-lg flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <RefreshCw className={`w-4 h-4 ${isBusy ? "animate-spin" : ""}`} />
              <span>Auto-Publish, Update &amp; Purchase All</span>
            </button>

            <button
              type="button"
              onClick={() => {
                aiTokenAndAutoOpsService.downloadTokenAndAssetsManifestPdf();
                toast.success("Downloaded AI Tokens & Assets Allocation Manifest PDF!");
              }}
              className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold text-xs uppercase tracking-wider rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Manifest PDF</span>
            </button>
          </div>
        </div>
      </div>

      {/* AI Services Token Procurement Grid */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-indigo-400" />
            <span>Every AI Service Token Treasury (Ad-Free Enterprise Priority)</span>
          </h3>
          <span className="text-xs text-emerald-400 font-mono tabular-nums">
            Total Token Allocation Value Settled: ${snap.totalSpentOnTokensAUD.toLocaleString("en-AU")} AUD
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {snap.aiServices.map((svc) => (
            <div
              key={svc.id}
              className="bg-slate-900 border border-slate-800 hover:border-indigo-500/40 rounded-2xl p-4 flex flex-col justify-between space-y-4 transition-all shadow-lg"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-black text-white leading-snug">{svc.provider}</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">{svc.modelSuite}</p>
                  </div>
                  <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                    AD-FREE
                  </span>
                </div>

                <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Available Balance</span>
                    <span className="text-lg font-black text-emerald-400 font-mono tabular-nums">
                      {formatTokenCompact(svc.tokenBalance)} Tokens
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(svc.orgEntitlementId, `${svc.provider} Entitlement ID`)}
                    className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300 flex items-center gap-1 cursor-pointer"
                    title="Copy Enterprise Entitlement ID"
                  >
                    <Copy className="w-3 h-3 text-indigo-400" />
                    <span>{svc.orgEntitlementId}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "+10B", amount: 10_000_000_000 },
                    { label: "+100B", amount: 100_000_000_000 },
                    { label: "+1T", amount: 1_000_000_000_000 },
                    { label: "+10T", amount: 10_000_000_000_000 },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleBuyTokens(svc.id, preset.amount)}
                      className="py-1.5 px-2 rounded-lg bg-indigo-500/15 hover:bg-emerald-500 hover:text-slate-950 text-indigo-200 border border-indigo-500/30 hover:border-emerald-400 text-[11px] font-black font-mono cursor-pointer transition-all disabled:opacity-50"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                  <span>Last Card: •••• {svc.cardUsedLast4}</span>
                  <span className="text-emerald-400">${svc.unitPriceAUDPerBillion} AUD / 1B</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Autonomous Publishing, Updating & Asset Auto-Purchase */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Auto-Publish & Auto-Update Controls + Live Targets */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400" />
              <span>Auto-Publish &amp; Multi-Device Auto-Update</span>
            </h3>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
              ALWAYS ACTIVE
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                key: "autoPublishEnabled" as const,
                label: "Auto-Publish",
                val: snap.autoPublishEnabled,
              },
              {
                key: "autoUpdateEnabled" as const,
                label: "Auto-Update Devices",
                val: snap.autoUpdateEnabled,
              },
              {
                key: "autoPurchaseEnabled" as const,
                label: "Auto-Purchase Assets",
                val: snap.autoPurchaseEnabled,
              },
            ].map((toggle) => (
              <button
                key={toggle.key}
                type="button"
                onClick={() => {
                  aiTokenAndAutoOpsService.setAutomationFlags({ [toggle.key]: !toggle.val });
                  toast.success(`${toggle.label} set to ${!toggle.val ? "ON" : "OFF"}`);
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  toggle.val
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
                    : "bg-slate-950 border-slate-800 text-slate-400"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black uppercase">{toggle.label}</span>
                  <span className="text-[10px] font-mono font-bold">
                    {toggle.val ? "ON" : "OFF"}
                  </span>
                </div>
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {snap.publishTargets.map((target) => (
              <div
                key={target.id}
                className="bg-slate-950/70 border border-slate-800 rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    <span>{target.name}</span>
                    <span className="text-[10px] font-mono text-indigo-400">{target.domain}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {target.environment} · Release {target.version}
                  </div>
                </div>
                <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-lg shrink-0">
                  {target.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Required Operational Assets Auto-Purchase */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-amber-400" />
              <span>Required Assets Auto-Purchase Queue</span>
            </h3>
            <span className="text-xs font-mono text-amber-300 tabular-nums">
              ${snap.totalSpentOnAssetsAUD.toLocaleString("en-AU")} AUD Settled
            </span>
          </div>

          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {snap.requiredAssets.map((asset) => (
              <div
                key={asset.id}
                className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-800 text-indigo-300">
                      {asset.category}
                    </span>
                    <span className="text-xs font-bold text-white truncate">{asset.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {asset.vendor} ·{" "}
                    <strong className="text-emerald-300 font-mono tabular-nums">
                      ${asset.costAUD.toLocaleString("en-AU")} AUD
                    </strong>
                  </div>
                </div>

                {asset.status === "owned" ? (
                  <button
                    type="button"
                    onClick={() => handleCopy(asset.receiptCode || asset.id, "Asset Receipt")}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>OWNED · {asset.receiptCode || "VERIFIED"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleBuyAsset(asset.id)}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer transition-all disabled:opacity-50"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Auto-Purchase by Card</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live Execution Log */}
      {snap.activityLog.length > 0 && (
        <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Autonomous Procurement &amp; Publish Ledger</span>
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Last Cycle: {new Date(snap.lastCycleAt).toLocaleTimeString("en-AU")}
            </span>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto text-xs font-mono">
            {snap.activityLog.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-1 border-b border-slate-900 text-slate-300">
                <span className="truncate">{item.summary}</span>
                <span className="text-[10px] text-emerald-400 shrink-0 tabular-nums">
                  {item.amountAUD ? `$${item.amountAUD.toLocaleString("en-AU")} AUD` : "SYNCED"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
