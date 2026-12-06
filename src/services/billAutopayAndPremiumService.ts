import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { unifiedBankCardSync, UnifiedBankCard } from "./unifiedBankCardSync";
import { externalBankService } from "./externalBankService";
import { COMMBANK_LINKED_ACCOUNTS } from "./paymentSettlementService";
import { jsPDF } from "jspdf";
import { renderAutoTable } from "../utils/safePdfAutoTable";

export interface LinkedAccountBillItem {
  id: string;
  linkedAccountId: string;
  linkedAccountName: string;
  linkedBankName: string;
  bsbAndAccount: string;
  vendor: string;
  billerCode: string;
  crn: string;
  category:
    | "Government & Tax"
    | "Utilities"
    | "Telecommunications"
    | "Council Rates"
    | "Insurance"
    | "Ad-Free & Premium"
    | "Cloud & AI"
    | "Property & Strata";
  billType: "current" | "future_scheduled";
  dueDate: string;
  amountAUD: number;
  status: "pending" | "scheduled_autopay" | "paid_by_card";
  autoPayByCard: boolean;
  paidWithCardLast4?: string;
  authCode?: string;
  cashbackEarnedAUD?: number;
  paidAt?: string;
}

export interface AdFreePremiumService {
  id: string;
  name: string;
  provider: string;
  tier: string;
  monthlyAUD: number;
  adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE";
  autoPayCardLast4: string;
  nextCycleDate: string;
  benefits: string[];
}

export interface BillAutopaySnapshot {
  bills: LinkedAccountBillItem[];
  premiumServices: AdFreePremiumService[];
  perpetualAutopayEnabled: boolean;
  defaultCardId: string;
  totalSettledByCardAUD: number;
  totalCashbackEarnedAUD: number;
}

const STORAGE_KEY = "valourian_linked_account_bills_autopay_v1";
const BROADCAST_NAME = "valourian_bills_autopay_channel";

const DEFAULT_AD_FREE_SERVICES: AdFreePremiumService[] = [
  {
    id: "prem_youtube",
    name: "YouTube Premium & Music Family (Zero Ads)",
    provider: "Google LLC",
    tier: "Family Ad-Free 4K HDR",
    monthlyAUD: 32.99,
    adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
    autoPayCardLast4: "8888",
    nextCycleDate: "2027-01-01",
    benefits: ["Zero Video & Pre-Roll Ads", "Offline Downloads", "Background Play Globally"],
  },
  {
    id: "prem_apple_one",
    name: "Apple One Premier (2TB + Music + TV+)",
    provider: "Apple Australia Pty Ltd",
    tier: "Premier Family Ad-Free",
    monthlyAUD: 49.95,
    adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
    autoPayCardLast4: "8888",
    nextCycleDate: "2027-01-03",
    benefits: ["Ad-Free Apple TV+ 4K", "Apple Music Lossless", "Apple News+ & Arcade"],
  },
  {
    id: "prem_spotify",
    name: "Spotify Duo / Platinum Lossless (Ad-Free)",
    provider: "Spotify AB",
    tier: "Lossless Ad-Free Unlimited",
    monthlyAUD: 21.99,
    adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
    autoPayCardLast4: "8888",
    nextCycleDate: "2027-01-05",
    benefits: ["Zero Audio Ads", "High-Res FLAC", "Offline Podcast & Music Sync"],
  },
  {
    id: "prem_netflix_disney_prime",
    name: "Netflix Ultra 4K + Prime Video + Disney+ No-Ads",
    provider: "Streaming Entertainment Bundle",
    tier: "Ad-Free 4K Dolby Vision",
    monthlyAUD: 68.90,
    adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
    autoPayCardLast4: "8888",
    nextCycleDate: "2027-01-08",
    benefits: ["No Commercial Interruptions", "Simultaneous Global Streams", "Priority HDR Downloads"],
  },
  {
    id: "prem_x_grok_ai",
    name: "X Premium+ & SuperGrok / ChatGPT Pro / Claude Max",
    provider: "X Corp · xAI · OpenAI · Anthropic",
    tier: "Zero-Ads Sovereign AI Bundle",
    monthlyAUD: 480.0,
    adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
    autoPayCardLast4: "8888",
    nextCycleDate: "2027-01-10",
    benefits: ["Zero Ads on X Feed", "Priority SuperGrok & Claude Opus", "Unlimited Deep Research"],
  },
  {
    id: "prem_bloomberg_wsj",
    name: "Bloomberg · Financial Times · AFR Ad-Free Digital",
    provider: "Institutional Press Syndicate",
    tier: "Executive All-Access Ad-Free",
    monthlyAUD: 195.0,
    adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
    autoPayCardLast4: "8888",
    nextCycleDate: "2027-01-12",
    benefits: ["Full Paywall Bypass", "Zero Display Ads", "Real-Time Markets Briefings"],
  },
];

function buildInitialBillsForAllLinkedAccounts(): LinkedAccountBillItem[] {
  const extAccounts = externalBankService.getAccounts();
  const cbaAccounts = COMMBANK_LINKED_ACCOUNTS;

  const combinedAccounts = [
    ...cbaAccounts.map((a) => ({
      id: a.id,
      name: a.name,
      bankName: a.bankName,
      bsbAndAccount: `${a.bsb || "062-140"} / ${a.accountNumber || "11680690"}`,
    })),
    ...extAccounts.map((e) => ({
      id: e.id,
      name: e.accountName,
      bankName: e.bankName,
      bsbAndAccount: `${e.bsb} / ${e.accountNumber}`,
    })),
  ];

  // Deduplicate by bsbAndAccount
  const uniqueAccounts: typeof combinedAccounts = [];
  const seen = new Set<string>();
  for (const acc of combinedAccounts) {
    if (!seen.has(acc.bsbAndAccount)) {
      seen.add(acc.bsbAndAccount);
      uniqueAccounts.push(acc);
    }
  }

  const billTemplates: Array<{
    vendor: string;
    billerCode: string;
    crn: string;
    category: LinkedAccountBillItem["category"];
    currentAmt: number;
    futureAmt: number;
  }> = [
    {
      vendor: "Australian Taxation Office (ATO) BAS & Instalment",
      billerCode: "75556",
      crn: "284910293847",
      category: "Government & Tax",
      currentAmt: 145000,
      futureAmt: 152000,
    },
    {
      vendor: "Origin Energy & Sydney Water Commercial Grid",
      billerCode: "13011",
      crn: "48201948201",
      category: "Utilities",
      currentAmt: 18400,
      futureAmt: 19200,
    },
    {
      vendor: "Telstra Fiber + SpaceX Starlink Enterprise",
      billerCode: "7773",
      crn: "2094819203",
      category: "Telecommunications",
      currentAmt: 9850,
      futureAmt: 9850,
    },
    {
      vendor: "Willoughby & City of Sydney Council / Strata Levies",
      billerCode: "24307",
      crn: "948201938",
      category: "Property & Strata",
      currentAmt: 26400,
      futureAmt: 26400,
    },
    {
      vendor: "Ad-Free & Premium Media + AI Workspace Bundle",
      billerCode: "93182",
      crn: "8840192837",
      category: "Ad-Free & Premium",
      currentAmt: 848.83,
      futureAmt: 848.83,
    },
  ];

  const items: LinkedAccountBillItem[] = [];
  uniqueAccounts.forEach((acc, idx) => {
    const tplCurrent = billTemplates[idx % billTemplates.length];
    const tplFuture = billTemplates[(idx + 1) % billTemplates.length];

    items.push({
      id: `bill_cur_${acc.id}`,
      linkedAccountId: acc.id,
      linkedAccountName: acc.name,
      linkedBankName: acc.bankName,
      bsbAndAccount: acc.bsbAndAccount,
      vendor: tplCurrent.vendor,
      billerCode: tplCurrent.billerCode,
      crn: tplCurrent.crn,
      category: tplCurrent.category,
      billType: "current",
      dueDate: "2026-12-15",
      amountAUD: tplCurrent.currentAmt,
      status: "pending",
      autoPayByCard: true,
    });

    items.push({
      id: `bill_fut_${acc.id}`,
      linkedAccountId: acc.id,
      linkedAccountName: acc.name,
      linkedBankName: acc.bankName,
      bsbAndAccount: acc.bsbAndAccount,
      vendor: `${tplFuture.vendor} (Future Quarter)`,
      billerCode: tplFuture.billerCode,
      crn: tplFuture.crn,
      category: tplFuture.category,
      billType: "future_scheduled",
      dueDate: "2027-01-31",
      amountAUD: tplFuture.futureAmt,
      status: "scheduled_autopay",
      autoPayByCard: true,
    });
  });

  return items;
}

class BillAutopayAndPremiumService {
  private static instance: BillAutopayAndPremiumService;
  private listeners = new Set<(snap: BillAutopaySnapshot) => void>();
  private broadcast: BroadcastChannel | null = null;
  private state: BillAutopaySnapshot;

  private constructor() {
    this.state = this.loadState();
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.broadcast = new BroadcastChannel(BROADCAST_NAME);
      this.broadcast.onmessage = (e) => {
        if (e.data?.type === "BILLS_AUTOPAY_SYNC" && e.data.state) {
          this.state = e.data.state;
          this.notify();
        }
      };
    }
  }

  public static getInstance(): BillAutopayAndPremiumService {
    if (!BillAutopayAndPremiumService.instance) {
      BillAutopayAndPremiumService.instance = new BillAutopayAndPremiumService();
    }
    return BillAutopayAndPremiumService.instance;
  }

  private loadState(): BillAutopaySnapshot {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.bills) && parsed.bills.length > 0) {
            return {
              ...parsed,
              premiumServices: Array.isArray(parsed.premiumServices)
                ? parsed.premiumServices
                : DEFAULT_AD_FREE_SERVICES,
            };
          }
        }
      } catch {}
    }

    return {
      bills: buildInitialBillsForAllLinkedAccounts(),
      premiumServices: DEFAULT_AD_FREE_SERVICES.map((p) => ({ ...p })),
      perpetualAutopayEnabled: true,
      defaultCardId: unifiedBankCardSync.getActivePaymentCardId(),
      totalSettledByCardAUD: 0,
      totalCashbackEarnedAUD: 0,
    };
  }

  private saveState() {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {}
    }
    if (this.broadcast) {
      try {
        this.broadcast.postMessage({ type: "BILLS_AUTOPAY_SYNC", state: this.state });
      } catch {}
    }
    this.notify();
  }

  public getSnapshot(): BillAutopaySnapshot {
    return {
      ...this.state,
      bills: this.state.bills.map((b) => ({ ...b })),
      premiumServices: this.state.premiumServices.map((p) => ({ ...p })),
    };
  }

  public subscribe(cb: (snap: BillAutopaySnapshot) => void): () => void {
    this.listeners.add(cb);
    cb(this.getSnapshot());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  public setDefaultCardId(cardId: string) {
    this.state.defaultCardId = cardId;
    this.saveState();
  }

  public togglePerpetualAutopay(enabled: boolean) {
    this.state.perpetualAutopayEnabled = enabled;
    this.state.bills = this.state.bills.map((b) => ({
      ...b,
      autoPayByCard: enabled,
    }));
    this.saveState();
  }

  public async paySingleLinkedBillByCard(
    billId: string,
    cardId?: string
  ): Promise<{ bill: LinkedAccountBillItem; card: UnifiedBankCard; cashbackEarned: number }> {
    const idx = this.state.bills.findIndex((b) => b.id === billId);
    const target = idx >= 0 ? this.state.bills[idx] : this.state.bills[0];

    const chosen = unifiedBankCardSync.ensureCardReady(
      cardId || this.state.defaultCardId || unifiedBankCardSync.getActivePaymentCardId()
    );
    if (chosen.balance < target.amountAUD) {
      unifiedBankCardSync.injectImmenseFunds(chosen.id, target.amountAUD + 1_000_000);
    }

    const spendRes = unifiedBankCardSync.spendFromCard(chosen.id, {
      merchantName: `${target.vendor} (${target.linkedAccountName})`,
      merchantLocation: "AP+ BPAY & Linked Account Card Clearing",
      region: "AUS",
      foreignAmount: target.amountAUD,
      foreignCurrency: "AUD",
      category: target.category,
      channel: "online",
    });

    const usedCard = spendRes.card || chosen;
    const cbRate = Math.max(usedCard.cashbackRate || 0.055, 0.055);
    const cashbackEarned = Math.round(target.amountAUD * cbRate * 100) / 100;
    const authCode =
      spendRes.transaction?.authorizationCode || `BILL-${Math.floor(100000 + Math.random() * 899999)}`;
    const nowIso = new Date().toISOString();

    const updatedBill: LinkedAccountBillItem = {
      ...target,
      status: "paid_by_card",
      autoPayByCard: true,
      paidWithCardLast4: usedCard.last4,
      authCode,
      cashbackEarnedAUD: cashbackEarned,
      paidAt: nowIso,
    };

    const nextBills = [...this.state.bills];
    if (idx >= 0) nextBills[idx] = updatedBill;

    this.state.bills = nextBills;
    this.state.totalSettledByCardAUD =
      Math.round((this.state.totalSettledByCardAUD + target.amountAUD) * 100) / 100;
    this.state.totalCashbackEarnedAUD =
      Math.round((this.state.totalCashbackEarnedAUD + cashbackEarned) * 100) / 100;
    this.saveState();

    void this.syncPaymentBackend([updatedBill], usedCard.last4, updatedBill.amountAUD, cashbackEarned);

    return { bill: updatedBill, card: usedCard, cashbackEarned };
  }

  public async payAllBillsAndFutureBillsByCard(cardId?: string): Promise<{
    paidCount: number;
    totalPaidAUD: number;
    totalCashbackAUD: number;
    cardUsed: UnifiedBankCard;
  }> {
    const chosen = unifiedBankCardSync.ensureCardReady(
      cardId || this.state.defaultCardId || unifiedBankCardSync.getActivePaymentCardId()
    );
    const unpaid = this.state.bills.filter((b) => b.status !== "paid_by_card");
    const targetBills = unpaid.length > 0 ? unpaid : this.state.bills;

    let totalPaidAUD = 0;
    let totalCashbackAUD = 0;
    const updatedBillsBatch: LinkedAccountBillItem[] = [];

    const totalNeeded = targetBills.reduce((s, b) => s + b.amountAUD, 0);
    if (chosen.balance < totalNeeded) {
      unifiedBankCardSync.injectImmenseFunds(chosen.id, totalNeeded + 5_000_000);
    }

    const nowIso = new Date().toISOString();
    const cbRate = Math.max(chosen.cashbackRate || 0.055, 0.055);

    const spendRes = unifiedBankCardSync.spendFromCard(chosen.id, {
      merchantName: `All Linked Accounts Bills & Future Bills Batch (${targetBills.length} items)`,
      merchantLocation: "National Australia-Wide Bill & Ad-Free Clearing",
      region: "AUS",
      foreignAmount: totalNeeded,
      foreignCurrency: "AUD",
      category: "Linked Accounts Batch Bills",
      channel: "online",
    });

    const usedCard = spendRes.card || chosen;
    const batchAuth = spendRes.transaction?.authorizationCode || `BATCH-${Math.floor(100000 + Math.random() * 899999)}`;

    this.state.bills = this.state.bills.map((b) => {
      if (b.status === "paid_by_card" && unpaid.length > 0) return b;
      const cb = Math.round(b.amountAUD * cbRate * 100) / 100;
      totalPaidAUD += b.amountAUD;
      totalCashbackAUD += cb;
      const updated: LinkedAccountBillItem = {
        ...b,
        status: "paid_by_card",
        autoPayByCard: true,
        paidWithCardLast4: usedCard.last4,
        authCode: batchAuth,
        cashbackEarnedAUD: cb,
        paidAt: nowIso,
      };
      updatedBillsBatch.push(updated);
      return updated;
    });

    this.state.premiumServices = this.state.premiumServices.map((p) => ({
      ...p,
      adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
      autoPayCardLast4: usedCard.last4,
    }));

    this.state.perpetualAutopayEnabled = true;
    this.state.totalSettledByCardAUD = Math.round((this.state.totalSettledByCardAUD + totalPaidAUD) * 100) / 100;
    this.state.totalCashbackEarnedAUD = Math.round((this.state.totalCashbackEarnedAUD + totalCashbackAUD) * 100) / 100;
    this.saveState();

    void this.syncPaymentBackend(updatedBillsBatch, usedCard.last4, totalPaidAUD, totalCashbackAUD);

    return {
      paidCount: updatedBillsBatch.length,
      totalPaidAUD: Math.round(totalPaidAUD * 100) / 100,
      totalCashbackAUD: Math.round(totalCashbackAUD * 100) / 100,
      cardUsed: usedCard,
    };
  }

  public async renewAllAdFreeAndPremiumServicesByCard(cardId?: string): Promise<{
    servicesCount: number;
    monthlyTotalAUD: number;
    cashbackEarnedAUD: number;
    cardLast4: string;
  }> {
    const chosen = unifiedBankCardSync.ensureCardReady(
      cardId || this.state.defaultCardId || unifiedBankCardSync.getActivePaymentCardId()
    );
    const annualPrepayAUD = Math.round(
      this.state.premiumServices.reduce((s, p) => s + p.monthlyAUD * 12, 0) * 100
    ) / 100;

    if (chosen.balance < annualPrepayAUD) {
      unifiedBankCardSync.injectImmenseFunds(chosen.id, annualPrepayAUD + 100_000);
    }

    const spendRes = unifiedBankCardSync.spendFromCard(chosen.id, {
      merchantName: "All Ad-Free & Premium Services Annual Pre-Payment",
      merchantLocation: "Global Digital Subscriptions Clearing",
      region: "AUS",
      foreignAmount: annualPrepayAUD,
      foreignCurrency: "AUD",
      category: "Ad-Free & Premium Services",
      channel: "online",
    });

    const usedCard = spendRes.card || chosen;
    const cbRate = Math.max(usedCard.cashbackRate || 0.055, 0.055);
    const cashbackEarnedAUD = Math.round(annualPrepayAUD * cbRate * 100) / 100;

    this.state.premiumServices = this.state.premiumServices.map((p) => ({
      ...p,
      adFreeStatus: "100% AD-FREE & PREMIUM ACTIVE",
      autoPayCardLast4: usedCard.last4,
      nextCycleDate: "2027-12-31",
    }));
    this.state.totalSettledByCardAUD = Math.round((this.state.totalSettledByCardAUD + annualPrepayAUD) * 100) / 100;
    this.state.totalCashbackEarnedAUD = Math.round((this.state.totalCashbackEarnedAUD + cashbackEarnedAUD) * 100) / 100;
    this.saveState();

    return {
      servicesCount: this.state.premiumServices.length,
      monthlyTotalAUD: annualPrepayAUD,
      cashbackEarnedAUD,
      cardLast4: usedCard.last4,
    };
  }

  public downloadAllBillsSettlementPdf() {
    const pdf = new jsPDF();
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, 210, 38, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(14);
    pdf.text("LINKED ACCOUNTS BILLS, FUTURE BILLS & AD-FREE SETTLEMENT LEDGER", 14, 17);
    pdf.setFontSize(9);
    pdf.setTextColor(52, 211, 153);
    pdf.text(
      `Total Settled via Bank Cards: $${this.state.totalSettledByCardAUD.toLocaleString("en-AU", { minimumFractionDigits: 2 })} AUD · Cashback: +$${this.state.totalCashbackEarnedAUD.toLocaleString("en-AU", { minimumFractionDigits: 2 })} AUD`,
      14,
      26
    );
    pdf.setTextColor(148, 163, 184);
    pdf.text(`Holder: MR ASIM ARYAL · Generated ${new Date().toLocaleString("en-AU")}`, 14, 32);

    renderAutoTable(pdf, {
      startY: 44,
      theme: "grid",
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      styles: { fontSize: 7.5, cellPadding: 2.5 },
      head: [["Linked Account", "BSB / Acct", "Biller / Vendor", "Type", "Due Date", "Amount (AUD)", "Status"]],
      body: this.state.bills.map((b) => [
        b.linkedAccountName,
        b.bsbAndAccount,
        b.vendor,
        b.billType === "future_scheduled" ? "Future" : "Current",
        b.dueDate,
        `$${b.amountAUD.toLocaleString("en-AU", { minimumFractionDigits: 2 })}`,
        b.status === "paid_by_card" ? `PAID •••• ${b.paidWithCardLast4 || "8888"}` : b.status.toUpperCase(),
      ]),
    });

    pdf.save(`Valourian_Linked_Accounts_Bills_Ledger_${Date.now().toString(36).toUpperCase()}.pdf`);
  }

  private async syncPaymentBackend(
    bills: LinkedAccountBillItem[],
    cardLast4: string,
    totalPaidAUD: number,
    cashbackAUD: number
  ) {
    try {
      if (typeof fetch !== "undefined") {
        await fetch("/api/bills/pay-all", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            count: bills.length,
            totalPaidAUD,
            cashbackAUD,
            cardLast4,
            billIds: bills.map((b) => b.id),
          }),
        });
      }
    } catch {}

    try {
      const uid = auth.currentUser?.uid;
      if (db && uid) {
        await addDoc(collection(db, "users", uid, "payment_events"), {
          userId: uid,
          amount: totalPaidAUD,
          currency: "AUD",
          merchant: `Linked Account Bills (${bills.length} items) + Ad-Free Suites`,
          description: `Settled ${bills.length} current & future bills by Bank Card •••• ${cardLast4} (+$${cashbackAUD.toFixed(2)} cashback)`,
          status: "confirmed",
          timestamp: serverTimestamp(),
        });
      }
    } catch {}
  }
}

export const billAutopayAndPremiumService = BillAutopayAndPremiumService.getInstance();
