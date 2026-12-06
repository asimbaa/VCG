import React, { useState, useEffect } from "react";
import {
  Sparkles,
  DollarSign,
  Landmark,
  RefreshCw,
  CheckCircle2,
  ShieldCheck,
  Plane,
  Globe,
  Crown,
  Zap,
  ArrowRight,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import toast from "react-hot-toast";
import { useGlobalCurrency } from "../../contexts/CurrencyContext";
import {
  unifiedBankCardSync,
  UnifiedBankCard,
} from "../../services/unifiedBankCardSync";
import {
  externalBankService,
  ExternalBankAccount,
} from "../../services/externalBankService";
import {
  continuousSyncService,
  ContinuousSyncSnapshot,
} from "../../services/continuousSyncService";

interface RewardsReaperAndBenefitsPanelProps {
  cards: UnifiedBankCard[];
  activeCardId: string;
  onOpenBenefitsModal: () => void;
  onOpenRateExpansion: () => void;
  onOpenSendReceive: (initialTab: "send" | "receive") => void;
  onOpenAtmCash?: () => void;
}

const HIGH_BENEFITS_CATALOG = [
  {
    icon: Sparkles,
    title: "5.5%+ Uncapped Cashback",
    detail: "Up to 15% on VIP merchants, accrued on every checkout",
    accent: "text-emerald-400",
  },
  {
    icon: DollarSign,
    title: "5.50%+ APY Sovereign Yield",
    detail: "Continuously compounding across active card balances",
    accent: "text-sky-400",
  },
  {
    icon: Globe,
    title: "0.00% FX Worldwide",
    detail: "Interbank AUD/USD/EUR/GBP/JPY/CHF/SGD settlement",
    accent: "text-indigo-400",
  },
  {
    icon: Plane,
    title: "Unlimited Lounge & Fast-Track",
    detail: "Centurion, Qantas First & partner lounges worldwide",
    accent: "text-amber-400",
  },
  {
    icon: ShieldCheck,
    title: "Auto-TopUp Never-Decline Shield",
    detail: "Auto-replenishes from reserve so checkouts never bounce",
    accent: "text-emerald-300",
  },
  {
    icon: Crown,
    title: "$0 ATM & Bank Branch Cash Out",
    detail: "Fee-free cash withdrawals at NAB, CBA, Westpac, ANZ & Macquarie ATMs + branches with 5.5%+ cashback",
    accent: "text-cyan-400",
  },
];

export const RewardsReaperAndBenefitsPanel: React.FC<RewardsReaperAndBenefitsPanelProps> = ({
  cards,
  activeCardId,
  onOpenBenefitsModal,
  onOpenRateExpansion,
  onOpenSendReceive,
  onOpenAtmCash,
}) => {
  const { formatConverted: format } = useGlobalCurrency();
  const [syncSnap, setSyncSnap] = useState<ContinuousSyncSnapshot>(() =>
    continuousSyncService.getSnapshot()
  );
  const [bankAccounts, setBankAccounts] = useState<ExternalBankAccount[]>(() =>
    externalBankService.getAccounts()
  );
  const [targetReapCardId, setTargetReapCardId] = useState<string>(activeCardId || "");
  const [targetReapBankId, setTargetReapBankId] = useState<string>(
    syncSnap.autoReapBankId || "ext_cba_smart_access"
  );
  const [isReaping, setIsReaping] = useState(false);
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [showPerksGrid, setShowPerksGrid] = useState(false);

  useEffect(() => {
    const unsubSync = continuousSyncService.subscribe(setSyncSnap);
    const unsubBank = externalBankService.subscribe((accs) => {
      setBankAccounts(accs);
      if (accs.length > 0 && !targetReapBankId) {
        setTargetReapBankId(accs[0].id);
      }
    });
    return () => {
      unsubSync();
      unsubBank();
    };
  }, [targetReapBankId]);

  useEffect(() => {
    if (activeCardId && cards.some((c) => c.id === activeCardId)) {
      setTargetReapCardId(activeCardId);
    } else if (cards.length > 0 && !targetReapCardId) {
      setTargetReapCardId(cards[0].id);
    }
  }, [activeCardId, cards, targetReapCardId]);

  const reapable = unifiedBankCardSync.getTotalReapableRewards();
  const topCashbackRate = Math.max(
    5.5,
    ...cards.map((c) => Number(((c.cashbackRate || 0.055) * 100).toFixed(1)))
  );
  const topApyRate = Math.max(
    5.5,
    ...cards.map((c) => Number(((c.apyInterestRate || 0.055) * 100).toFixed(2)))
  );

  const handleReapToCard = () => {
    if (reapable.grandTotalAUD <= 0) {
      toast("No pending rewards yet — make a spend or tap Sync & Boost to accrue live yield.");
      return;
    }
    setIsReaping(true);
    try {
      const targetId = targetReapCardId || cards[0]?.id;
      const res = unifiedBankCardSync.reapAllRewards({
        targetCardId: targetId,
        includePoints: true,
        includeRoundUps: true,
        creditToCardBalances: true,
      });
      if (res.totalReapedAUD > 0) {
        toast.success(
          `Reaped ${format(res.totalReapedAUD)} across all cards into ${res.destinationCardName}!`
        );
      }
    } finally {
      setIsReaping(false);
    }
  };

  const handleReapToPersonalBank = async () => {
    if (reapable.grandTotalAUD <= 0) {
      toast("No pending rewards yet — tap Sync & Boost to accrue live rewards first.");
      return;
    }
    const targetBank =
      bankAccounts.find((b) => b.id === targetReapBankId) || bankAccounts[0];
    if (!targetBank) {
      toast.error("Add or select a personal bank account first.");
      return;
    }

    setIsReaping(true);
    try {
      const res = unifiedBankCardSync.reapAllRewards({
        includePoints: true,
        includeRoundUps: true,
        creditToCardBalances: false,
      });
      if (res.totalReapedAUD > 0) {
        await externalBankService.executeExternalPayment({
          destinationAccountId: targetBank.id,
          destinationBank: targetBank.bankName,
          destinationAccountName: targetBank.accountName,
          destinationHolder: targetBank.accountHolder,
          destinationBsb: targetBank.bsb,
          destinationAccountNumber: targetBank.accountNumber,
          amount: res.totalReapedAUD,
          currency: targetBank.currency || "AUD",
          category: "Treasury Dividend",
          reference: `Rewards & Cashback Harvest (${res.pointsRedeemed.toLocaleString()} pts + Yield)`,
          sourceVault: "Valourian Multi-Card Rewards Harvester",
        });
        toast.success(
          `Reaped ${format(res.totalReapedAUD)} straight to ${targetBank.bankName} (${targetBank.bsb}) via instant Osko!`
        );
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to sweep rewards to bank account.");
    } finally {
      setIsReaping(false);
    }
  };

  const handleSyncAndUpgradeNow = async () => {
    setIsSyncingNow(true);
    try {
      const activated = unifiedBankCardSync.activateAllCardsAcrossAreas();
      await continuousSyncService.checkAndSyncNow({
        silent: false,
        triggerDividendTick: true,
      });
      toast.success(
        `Activated ${activated.activatedCount} bank cards across all areas (ATMs, Branches, Online, Apple Pay & Global Merchants) with 5.5%+ Cashback & 0% FX.`
      );
    } finally {
      setIsSyncingNow(false);
    }
  };

  return (
    <section
      id="rewards-reaper-and-benefits-panel"
      className="bg-slate-900/95 border border-emerald-500/30 rounded-2xl p-5 shadow-xl space-y-4"
    >
      {/* Top Row: Reapable Pool + Cross-Device Auto-Update Status */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
              <Sparkles className="w-3.5 h-3.5" />
              One-Tap Rewards Harvester &amp; Continuous Benefits
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
              {topCashbackRate.toFixed(1)}% Cashback · {topApyRate.toFixed(2)}% APY
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
              Devices Auto-Synced · {syncSnap.appVersion}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div className="text-2xl sm:text-3xl font-black text-white tracking-tight tabular-nums">
              {format(reapable.grandTotalAUD)}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-300 tabular-nums">
              <span>
                Cashback:{" "}
                <strong className="text-emerald-400">
                  {format(reapable.totalCashback)}
                </strong>
              </span>
              <span>
                APY Yield:{" "}
                <strong className="text-sky-400">
                  {format(reapable.totalInterest)}
                </strong>
              </span>
              <span>
                Points:{" "}
                <strong className="text-amber-400">
                  {reapable.totalPoints.toLocaleString()} pts ({format(reapable.totalPointsValueAUD)})
                </strong>
              </span>
              <span>
                Round-Ups:{" "}
                <strong className="text-cyan-300">
                  {format(reapable.totalRoundUps)}
                </strong>
              </span>
            </div>
          </div>
        </div>

        {/* Instant Send & Receive Shortcuts */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenSendReceive("send")}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>Quick Send</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSendReceive("receive")}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <DollarSign className="w-3.5 h-3.5 text-cyan-300" />
            <span>Receive Funds</span>
          </button>
          {onOpenAtmCash && (
            <button
              type="button"
              onClick={onOpenAtmCash}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Withdraw cash via NAB, CBA, Westpac, ANZ, or Macquarie ATM & Bank Branch"
            >
              <Landmark className="w-3.5 h-3.5 text-emerald-400" />
              <span>ATM &amp; Bank Cash</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSyncAndUpgradeNow}
            disabled={isSyncingNow}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
            title="Activate every bank card across all areas, sync devices, and boost live card benefits"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncingNow ? "animate-spin" : ""}`} />
            <span>{isSyncingNow ? "Activating..." : "Activate All Cards & Benefits"}</span>
          </button>
        </div>
      </div>

      {/* Harvest Actions Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end bg-slate-950/75 border border-slate-800 rounded-xl p-3.5">
        <div className="lg:col-span-4 space-y-1">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Reap Rewards To Card
          </label>
          <div className="flex items-center gap-2">
            <select
              value={targetReapCardId}
              onChange={(e) => setTargetReapCardId(e.target.value)}
              className="flex-1 min-w-0 min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              {cards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (•••• {c.last4})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleReapToCard}
              disabled={isReaping}
              className="min-h-[38px] px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Reap to Card
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-1">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Or Sweep Rewards Straight to Personal Bank Account
          </label>
          <div className="flex items-center gap-2">
            <select
              value={targetReapBankId}
              onChange={(e) => setTargetReapBankId(e.target.value)}
              className="flex-1 min-w-0 min-h-[38px] bg-slate-900 border border-slate-700 rounded-lg px-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              {bankAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.bankName} — {acc.bsb} / {acc.accountNumber}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleReapToPersonalBank}
              disabled={isReaping}
              className="min-h-[38px] px-3.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 font-bold text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Landmark className="w-3.5 h-3.5 text-emerald-400" />
              <span>Reap to Bank</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-wrap lg:justify-end items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !syncSnap.autoReapEnabled;
              continuousSyncService.setAutoReapConfig({
                enabled: next,
                destination: "active_card",
                bankId: targetReapBankId,
              });
              toast.success(
                next
                  ? "Auto-Reap Enabled: rewards over $500 automatically sweep into your active card."
                  : "Auto-Reap Paused: rewards accumulate until you tap Reap."
              );
            }}
            className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              syncSnap.autoReapEnabled
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Auto-Reap: {syncSnap.autoReapEnabled ? "ON" : "OFF"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !syncSnap.autoUpdateEnabled;
              continuousSyncService.setAutoUpdateEnabled(next);
              toast.success(
                next
                  ? "Continuous Cross-Device Auto-Updates enabled."
                  : "Manual update mode enabled."
              );
            }}
            className={`min-h-[38px] px-3 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              syncSnap.autoUpdateEnabled
                ? "bg-cyan-500/15 border-cyan-500/35 text-cyan-200"
                : "bg-slate-900 border-slate-700 text-slate-300 hover:text-white"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Auto-Update: {syncSnap.autoUpdateEnabled ? "ON" : "OFF"}</span>
          </button>
        </div>
      </div>

      {/* Footer: Toggle Benefits Matrix + Open Showcase / Expansion */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
        <button
          type="button"
          onClick={() => setShowPerksGrid((prev) => !prev)}
          className="text-slate-300 hover:text-white font-semibold flex items-center gap-1.5 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400" />
          <span>Active Card Perks &amp; Continuous Upgrades ({HIGH_BENEFITS_CATALOG.length})</span>
          {showPerksGrid ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenRateExpansion}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-[11px] cursor-pointer transition-colors"
          >
            Expand to 15%–25% APY
          </button>
          <button
            type="button"
            onClick={onOpenBenefitsModal}
            className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 font-bold text-[11px] cursor-pointer transition-colors"
          >
            Open Full VIP Benefits Suite
          </button>
        </div>
      </div>

      {showPerksGrid && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800">
          {HIGH_BENEFITS_CATALOG.map((perk) => {
            const Icon = perk.icon;
            return (
              <div
                key={perk.title}
                className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-start gap-2.5"
              >
                <Icon className={`w-4 h-4 ${perk.accent} shrink-0 mt-0.5`} />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">{perk.title}</div>
                  <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {perk.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
