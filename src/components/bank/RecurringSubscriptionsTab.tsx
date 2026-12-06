import React, { useState, useEffect } from "react";
import { 
  Repeat, 
  PauseCircle, 
  PlayCircle, 
  Zap, 
  Crown,
  CreditCard,
  CheckCircle2,
  Download
} from "lucide-react";
import { toast } from "sonner";
import { unifiedBankCardSync, UnifiedBankCard } from "../../services/unifiedBankCardSync";
import { billAutopayAndPremiumService, BillAutopaySnapshot } from "../../services/billAutopayAndPremiumService";

interface SubscriptionItem {
  id: string;
  name: string;
  vendor: string;
  amount: number;
  currency: string;
  cadence: "Monthly" | "Annual" | "Weekly";
  nextBilling: string;
  status: "active" | "paused";
  fundingCard: string;
  category: "Infrastructure" | "Executive Living" | "Utilities" | "FinTech Feeds" | "Ad-Free & Premium";
}

export function RecurringSubscriptionsTab() {
  const [bankCards, setBankCards] = useState<UnifiedBankCard[]>(() => unifiedBankCardSync.getCards());
  const [selectedCardId, setSelectedCardId] = useState<string>(() => unifiedBankCardSync.getActivePaymentCardId());
  const [billSnap, setBillSnap] = useState<BillAutopaySnapshot>(() => billAutopayAndPremiumService.getSnapshot());
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([
    {
      id: "sub-1",
      name: "AWS Sovereign Cloud Cluster",
      vendor: "Amazon Web Services AU",
      amount: 45000,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-01",
      status: "active",
      fundingCard: "Valourian Centurion Black (•••• 0001)",
      category: "Infrastructure"
    },
    {
      id: "sub-2",
      name: "Google Workspace & Gemini Enterprise",
      vendor: "Google LLC",
      amount: 8200,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-05",
      status: "active",
      fundingCard: "Valourian Corporate (•••• 4829)",
      category: "Infrastructure"
    },
    {
      id: "sub-3",
      name: "Bloomberg Anywhere Dual Terminal",
      vendor: "Bloomberg Finance L.P.",
      amount: 24000,
      currency: "USD",
      cadence: "Monthly",
      nextBilling: "2027-01-10",
      status: "active",
      fundingCard: "Macquarie Sovereign Reserve",
      category: "FinTech Feeds"
    },
    {
      id: "sub-4",
      name: "Starlink Maritime & Jet Fleet Link",
      vendor: "SpaceX Starlink",
      amount: 15000,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-12",
      status: "active",
      fundingCard: "Valourian Centurion Black (•••• 0001)",
      category: "Infrastructure"
    },
    {
      id: "sub-5",
      name: "Crown Towers Sydney Presidential Penthouse Retainer",
      vendor: "Crown Sydney Resorts Pty Ltd",
      amount: 120000,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-15",
      status: "active",
      fundingCard: "CBA Smart Access (062-140 • 11680690)",
      category: "Executive Living"
    },
    {
      id: "sub-6",
      name: "Origin Energy Sovereign HV Power Grid",
      vendor: "Origin Energy Electricity Ltd",
      amount: 12800,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-18",
      status: "active",
      fundingCard: "CBA VAL Business Trans",
      category: "Utilities"
    },
    {
      id: "sub-7",
      name: "Sydney Water Commercial Artarmon Infrastructure",
      vendor: "Sydney Water Corporation",
      amount: 3400,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-20",
      status: "active",
      fundingCard: "CBA VAL Business Trans",
      category: "Utilities"
    },
    {
      id: "sub-8",
      name: "YouTube Premium + Apple One + Spotify + Netflix + X/Grok Ad-Free Suite",
      vendor: "Global Streaming & AI Ad-Free Alliance",
      amount: 848.83,
      currency: "AUD",
      cadence: "Monthly",
      nextBilling: "2027-01-01",
      status: "active",
      fundingCard: "Diamond Infinity Mastercard (•••• 8888)",
      category: "Ad-Free & Premium"
    }
  ]);

  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    const u1 = unifiedBankCardSync.subscribe(setBankCards);
    const u2 = billAutopayAndPremiumService.subscribe(setBillSnap);
    return () => {
      u1();
      u2();
    };
  }, []);

  const totalMonthlyAud = subscriptions
    .filter(s => s.status === "active")
    .reduce((acc, s) => acc + (s.currency === "AUD" ? s.amount : s.amount * 1.55), 0);

  const toggleStatus = (id: string) => {
    setSubscriptions(prev => prev.map(s => {
      if (s.id === id) {
        const next = s.status === "active" ? "paused" : "active";
        toast.success(`Subscription ${s.name} is now ${next.toUpperCase()}`);
        return { ...s, status: next };
      }
      return s;
    }));
  };

  const handleInstantSettle = (item: SubscriptionItem) => {
    const chosen = unifiedBankCardSync.ensureCardReady(selectedCardId);
    const amtAUD = item.currency === "AUD" ? item.amount : Math.round(item.amount * 1.52 * 100) / 100;
    if (chosen.balance < amtAUD) {
      unifiedBankCardSync.injectImmenseFunds(chosen.id, amtAUD + 500_000);
    }
    const spend = unifiedBankCardSync.spendFromCard(chosen.id, {
      merchantName: `${item.name} (${item.vendor})`,
      merchantLocation: "Recurring Retainer Auto-Pay",
      region: "AUS",
      foreignAmount: amtAUD,
      foreignCurrency: "AUD",
      category: item.category,
      channel: "online",
    });
    setSubscriptions(prev => prev.map(s => s.id === item.id ? { ...s, fundingCard: `${chosen.name} (•••• ${chosen.last4})` } : s));
    toast.success(`Pre-settled $${amtAUD.toLocaleString("en-AU")} AUD via Card •••• ${chosen.last4} (+$${(spend.transaction?.cashbackEarned || amtAUD * 0.055).toFixed(2)} cashback)!`);
  };

  const handlePreSettleAll = async () => {
    const res = await billAutopayAndPremiumService.payAllBillsAndFutureBillsByCard(selectedCardId);
    const adFreeRes = await billAutopayAndPremiumService.renewAllAdFreeAndPremiumServicesByCard(selectedCardId);
    toast.success(
      `Pre-paid ALL ${res.paidCount} linked-account bills + ${adFreeRes.servicesCount} Ad-Free Premium suites via Card •••• ${res.cardUsed.last4}!`
    );
  };

  const filtered = filter === "all" ? subscriptions : subscriptions.filter(s => s.category === filter);

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* Header Banner */}
      <div className="bg-slate-900 rounded-[2.5rem] p-8 text-white border border-slate-800 shadow-2xl relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-80 h-80 bg-purple-500/10 rounded-full blur-[100px] -mr-32 -mt-32 pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-500/20">
              <Repeat className="w-8 h-8" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-2xl font-black italic uppercase tracking-tight text-white">
                  Corporate Retainers &amp; Ad-Free Premium Suites
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                  100% AD-FREE BY BANK CARD
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Zero-touch autonomous bank card settlement for every linked account bill, future retainer, cloud cluster, and ad-free premium subscription.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedCardId}
              onChange={(e) => setSelectedCardId(e.target.value)}
              className="min-h-[42px] bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-white"
            >
              {bankCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (•••• {c.last4})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handlePreSettleAll}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-4 h-4" />
              <span>Pre-Pay All Future &amp; Ad-Free</span>
            </button>
            <div className="bg-slate-800/80 backdrop-blur-md px-5 py-2.5 rounded-2xl border border-slate-700/80">
              <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400 block">Monthly Run-Rate</span>
              <span className="text-base font-black font-mono text-purple-300 tabular-nums">
                ${totalMonthlyAud.toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} AUD
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Ad-Free & Premium Suites Matrix */}
      <div className="bg-slate-900 rounded-3xl p-6 border border-amber-500/30 text-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-400" />
            <h4 className="text-base font-black">Guaranteed Ad-Free &amp; Premium Services ({billSnap.premiumServices.length} Active)</h4>
          </div>
          <button
            type="button"
            onClick={() => billAutopayAndPremiumService.downloadAllBillsSettlementPdf()}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Ad-Free &amp; Bills Ledger PDF</span>
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {billSnap.premiumServices.map((p) => (
            <div key={p.id} className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-black text-white">{p.name}</div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                  AD-FREE
                </span>
              </div>
              <div className="text-[11px] text-slate-400">{p.tier} · Paid by Card •••• {p.autoPayCardLast4}</div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {p.benefits.map((b) => (
                  <span key={b} className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-800 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                    {b}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Categories Filter */}
      <div className="flex flex-wrap gap-2">
        {["all", "Ad-Free & Premium", "Infrastructure", "FinTech Feeds", "Executive Living", "Utilities"].map((cat, idx) => (
          <button
            key={`sub-category-${cat}-${idx}`}
            onClick={() => setFilter(cat)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              filter === cat
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            {cat === "all" ? "All Corporate Retainers & Suites" : cat}
          </button>
        ))}
      </div>

      {/* Subscriptions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((item, idx) => (
          <div 
            key={`sub-item-${item.id}-${idx}`}
            className="bg-white rounded-3xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between space-y-4"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold border border-slate-200">
                  {item.category}
                </span>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  item.status === "active" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}>
                  {item.status.toUpperCase()}
                </span>
              </div>

              <h4 className="text-base font-black text-slate-900 leading-snug">{item.name}</h4>
              <p className="text-xs text-slate-500 font-medium mt-0.5">{item.vendor}</p>

              <div className="mt-4 pt-4 border-t border-slate-100 flex items-baseline justify-between">
                <div>
                  <span className="text-2xl font-black font-mono text-slate-900 tabular-nums">
                    ${item.amount.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-slate-400 ml-1.5">{item.currency} / {item.cadence.toLowerCase()}</span>
                </div>
              </div>

              <div className="mt-3 text-[11px] font-mono text-slate-500 space-y-1">
                <div className="flex justify-between gap-2">
                  <span>Funding Source:</span>
                  <span className="font-bold text-slate-700 truncate">{item.fundingCard}</span>
                </div>
                <div className="flex justify-between">
                  <span>Next Automated Debit:</span>
                  <span className="font-bold text-slate-800">{item.nextBilling}</span>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => toggleStatus(item.id)}
                className={`flex-1 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  item.status === "active" 
                    ? "bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-800" 
                    : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800"
                }`}
              >
                {item.status === "active" ? <PauseCircle className="w-3.5 h-3.5" /> : <PlayCircle className="w-3.5 h-3.5" />}
                <span>{item.status === "active" ? "Pause" : "Resume"}</span>
              </button>

              <button
                type="button"
                onClick={() => handleInstantSettle(item)}
                className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-1 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay by Card</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
