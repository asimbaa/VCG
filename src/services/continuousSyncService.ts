import { toast } from "sonner";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { unifiedBankCardSync } from "./unifiedBankCardSync";
import { externalBankService } from "./externalBankService";
import { scannedCardService } from "./scannedCardService";

export interface IncomingSettlementRecord {
  id: string;
  traceId: string;
  destinationId: string;
  destinationName: string;
  destinationType: "virtual_card" | "external_bank";
  senderName: string;
  reference: string;
  rail: string;
  amount: number;
  currency: string;
  status: string;
  receivedAt: string;
}

export interface ContinuousSyncSnapshot {
  appVersion: string;
  lastSyncedAt: string;
  lastBenefitUpgradeAt: string;
  autoUpdateEnabled: boolean;
  autoReapEnabled: boolean;
  autoReapDestination: "active_card" | "personal_bank";
  autoReapBankId: string;
  syncState: "live" | "syncing" | "offline";
  updateAvailable: boolean;
  updateNotice: string | null;
  activeCashbackFloor: number;
  activeApyFloor: number;
  upgradesAppliedCount: number;
  incomingSettlements: IncomingSettlementRecord[];
}

const PREFS_KEY = "valourian_continuous_sync_prefs_v1";
const RECEIVED_KEY = "valourian_incoming_settlements_v1";
const VERSION_KEY = "valourian_running_app_version_v1";

class ContinuousSyncService {
  private static instance: ContinuousSyncService;
  private listeners = new Set<(snap: ContinuousSyncSnapshot) => void>();
  private broadcast: BroadcastChannel | null = null;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private started = false;

  private snapshot: ContinuousSyncSnapshot = {
    appVersion: "v2026.11.perpetual",
    lastSyncedAt: new Date().toISOString(),
    lastBenefitUpgradeAt: new Date().toISOString(),
    autoUpdateEnabled: true,
    autoReapEnabled: false,
    autoReapDestination: "active_card",
    autoReapBankId: "ext_cba_smart_access",
    syncState: typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "live",
    updateAvailable: false,
    updateNotice: null,
    activeCashbackFloor: 0.055,
    activeApyFloor: 0.055,
    upgradesAppliedCount: 1,
    incomingSettlements: [],
  };

  private constructor() {
    if (typeof window !== "undefined") {
      try {
        const savedPrefs = localStorage.getItem(PREFS_KEY);
        if (savedPrefs) {
          const parsed = JSON.parse(savedPrefs);
          this.snapshot = {
            ...this.snapshot,
            autoUpdateEnabled: parsed.autoUpdateEnabled !== false,
            autoReapEnabled: Boolean(parsed.autoReapEnabled),
            autoReapDestination: parsed.autoReapDestination === "personal_bank" ? "personal_bank" : "active_card",
            autoReapBankId: parsed.autoReapBankId || "ext_cba_smart_access",
            upgradesAppliedCount: Number(parsed.upgradesAppliedCount || 1),
          };
        }
        const savedReceived = localStorage.getItem(RECEIVED_KEY);
        if (savedReceived) {
          const parsedRcv = JSON.parse(savedReceived);
          if (Array.isArray(parsedRcv)) {
            this.snapshot.incomingSettlements = parsedRcv;
          }
        }
        const storedVer = localStorage.getItem(VERSION_KEY);
        if (storedVer) {
          this.snapshot.appVersion = storedVer;
        }
      } catch {}

      if ("BroadcastChannel" in window) {
        this.broadcast = new BroadcastChannel("valourian_continuous_sync_v1");
        this.broadcast.onmessage = (event) => {
          const msg = event.data;
          if (!msg) return;
          if (msg.type === "SYNC_SNAPSHOT" && msg.snapshot) {
            this.snapshot = {
              ...this.snapshot,
              ...msg.snapshot,
              incomingSettlements: Array.isArray(msg.snapshot.incomingSettlements)
                ? msg.snapshot.incomingSettlements
                : this.snapshot.incomingSettlements,
            };
            this.notify();
          } else if (msg.type === "INCOMING_RECEIVED" && msg.settlement) {
            this.prependSettlementLocal(msg.settlement);
          } else if (msg.type === "SW_UPDATE_APPLIED") {
            this.snapshot.updateAvailable = false;
            this.snapshot.lastSyncedAt = new Date().toISOString();
            this.notify();
          }
        };
      }
    }
  }

  public static getInstance(): ContinuousSyncService {
    if (!ContinuousSyncService.instance) {
      ContinuousSyncService.instance = new ContinuousSyncService();
    }
    return ContinuousSyncService.instance;
  }

  public getSnapshot(): ContinuousSyncSnapshot {
    return {
      ...this.snapshot,
      incomingSettlements: [...this.snapshot.incomingSettlements],
    };
  }

  public subscribe(cb: (snap: ContinuousSyncSnapshot) => void): () => void {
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

  private persistPrefs() {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({
          autoUpdateEnabled: this.snapshot.autoUpdateEnabled,
          autoReapEnabled: this.snapshot.autoReapEnabled,
          autoReapDestination: this.snapshot.autoReapDestination,
          autoReapBankId: this.snapshot.autoReapBankId,
          upgradesAppliedCount: this.snapshot.upgradesAppliedCount,
        })
      );
      localStorage.setItem(VERSION_KEY, this.snapshot.appVersion);
    } catch {}
  }

  private broadcastState() {
    if (this.broadcast) {
      try {
        this.broadcast.postMessage({ type: "SYNC_SNAPSHOT", snapshot: this.snapshot });
      } catch {}
    }
  }

  private prependSettlementLocal(settlement: IncomingSettlementRecord) {
    const deduped = [
      settlement,
      ...this.snapshot.incomingSettlements.filter((s) => s.id !== settlement.id),
    ].slice(0, 30);
    this.snapshot.incomingSettlements = deduped;
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(RECEIVED_KEY, JSON.stringify(deduped));
      } catch {}
    }
    this.notify();
  }

  public start(): () => void {
    if (this.started || typeof window === "undefined") return () => {};
    this.started = true;

    // Initial benefit floor & Luhn health synchronization
    unifiedBankCardSync.applyContinuousBenefitBoost({
      minCashbackRate: this.snapshot.activeCashbackFloor,
      minApyRate: this.snapshot.activeApyFloor,
      accrueInstantDividend: false,
    });

    const onOnline = () => {
      this.snapshot.syncState = "live";
      this.notify();
      void this.checkAndSyncNow({ silent: true, triggerDividendTick: true });
    };

    const onOffline = () => {
      this.snapshot.syncState = "offline";
      this.notify();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible" && this.snapshot.autoUpdateEnabled) {
        void this.checkAndSyncNow({ silent: true, triggerDividendTick: false });
      }
    };

    const onSwUpdateEvent = (e: any) => {
      const detail = e?.detail || {};
      this.snapshot.updateAvailable = false;
      this.snapshot.lastSyncedAt = new Date().toISOString();
      this.snapshot.updateNotice = detail.message || "Latest Sovereign OS update applied across this device.";
      this.notify();
      this.broadcastState();
    };

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("valourian_sw_updated", onSwUpdateEvent);

    // Hydrate incoming settlements from server quietly
    void this.fetchServerIncomingSettlements();

    // Run continuous device sync & benefit pulse every 60 seconds
    this.intervalId = setInterval(() => {
      if (this.snapshot.autoUpdateEnabled && navigator.onLine) {
        void this.checkAndSyncNow({ silent: true, triggerDividendTick: true });
      }
    }, 60000);

    // Run initial check shortly after boot
    setTimeout(() => {
      void this.checkAndSyncNow({ silent: true, triggerDividendTick: true });
    }, 1800);

    return () => {
      this.started = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("valourian_sw_updated", onSwUpdateEvent);
      if (this.intervalId) clearInterval(this.intervalId);
    };
  }

  public setAutoUpdateEnabled(enabled: boolean) {
    this.snapshot.autoUpdateEnabled = enabled;
    this.persistPrefs();
    this.broadcastState();
    this.notify();
  }

  public setAutoReapConfig(config: {
    enabled?: boolean;
    destination?: "active_card" | "personal_bank";
    bankId?: string;
  }) {
    if (config.enabled !== undefined) this.snapshot.autoReapEnabled = config.enabled;
    if (config.destination !== undefined) this.snapshot.autoReapDestination = config.destination;
    if (config.bankId !== undefined) this.snapshot.autoReapBankId = config.bankId;
    this.persistPrefs();
    this.broadcastState();
    this.notify();
  }

  public async fetchServerIncomingSettlements(): Promise<void> {
    if (typeof window === "undefined" || !navigator.onLine) return;
    try {
      const res = await fetch("/api/payments/receive");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success && Array.isArray(data.settlements)) {
        const merged = new Map<string, IncomingSettlementRecord>();
        data.settlements.forEach((s: IncomingSettlementRecord) => merged.set(s.id, s));
        this.snapshot.incomingSettlements.forEach((s) => {
          if (!merged.has(s.id)) merged.set(s.id, s);
        });
        this.snapshot.incomingSettlements = Array.from(merged.values())
          .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
          .slice(0, 30);
        try {
          localStorage.setItem(RECEIVED_KEY, JSON.stringify(this.snapshot.incomingSettlements));
        } catch {}
        this.notify();
      }
    } catch {}
  }

  public async checkAndSyncNow(opts?: {
    silent?: boolean;
    triggerDividendTick?: boolean;
  }): Promise<{
    versionChanged: boolean;
    upgradedCards: number;
    accruedDividendAUD: number;
    syncedCloudCards: number;
    autoReapedAUD: number;
  }> {
    this.snapshot.syncState = typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "syncing";
    this.notify();

    let versionChanged = false;
    let floorCb = this.snapshot.activeCashbackFloor;
    let floorApy = this.snapshot.activeApyFloor;

    if (typeof navigator !== "undefined" && navigator.onLine) {
      try {
        const res = await fetch("/api/app/version", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data?.version) {
            if (data.version !== this.snapshot.appVersion) {
              versionChanged = true;
              this.snapshot.appVersion = data.version;
              this.snapshot.updateNotice = `Synced to live build ${data.version} with continuous high benefits.`;
            }
          }
          if (data?.benefitsBaseline) {
            floorCb = Math.max(floorCb, Number(data.benefitsBaseline.cashbackFloor || 0.055));
            floorApy = Math.max(floorApy, Number(data.benefitsBaseline.apyFloor || 0.055));
            this.snapshot.activeCashbackFloor = floorCb;
            this.snapshot.activeApyFloor = floorApy;
          }
        }
      } catch {}

      // Ask Service Worker to check for updates & refresh cache tokens
      if ("serviceWorker" in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update().catch(() => {});
            if (reg.waiting) {
              reg.waiting.postMessage({ type: "SKIP_WAITING" });
            }
          }
          unifiedBankCardSync.syncTokensWithServiceWorker();
        } catch {}
      }
    }

    // Apply continuous benefits & optional dividend tick
    const boostRes = unifiedBankCardSync.applyContinuousBenefitBoost({
      minCashbackRate: floorCb,
      minApyRate: floorApy,
      accrueInstantDividend: opts?.triggerDividendTick !== false,
    });

    // Optional Auto-Reap Sweep if enabled and threshold met ($500+)
    let autoReapedAUD = 0;
    if (this.snapshot.autoReapEnabled) {
      const pool = unifiedBankCardSync.getTotalReapableRewards();
      if (pool.grandTotalAUD >= 500) {
        if (this.snapshot.autoReapDestination === "personal_bank") {
          const reaped = unifiedBankCardSync.reapAllRewards({
            includePoints: true,
            includeRoundUps: true,
            creditToCardBalances: false,
          });
          if (reaped.totalReapedAUD > 0) {
            autoReapedAUD = reaped.totalReapedAUD;
            const targetBank =
              externalBankService.getAccounts().find((a) => a.id === this.snapshot.autoReapBankId) ||
              externalBankService.getAccounts()[0];
            if (targetBank) {
              await externalBankService
                .executeExternalPayment({
                  destinationAccountId: targetBank.id,
                  destinationBank: targetBank.bankName,
                  destinationAccountName: targetBank.accountName,
                  destinationHolder: targetBank.accountHolder,
                  destinationBsb: targetBank.bsb,
                  destinationAccountNumber: targetBank.accountNumber,
                  amount: reaped.totalReapedAUD,
                  currency: targetBank.currency || "AUD",
                  category: "Treasury Dividend",
                  reference: "Auto-Reap Continuous Rewards Sweep",
                })
                .catch(() => {});
            }
          }
        } else {
          const reaped = unifiedBankCardSync.reapAllRewards({
            targetCardId: unifiedBankCardSync.getActivePaymentCardId(),
            includePoints: true,
            includeRoundUps: true,
            creditToCardBalances: true,
          });
          autoReapedAUD = reaped.totalReapedAUD;
        }
      }
    }

    // Sync to Firestore if user is verified & signed in
    let syncedCloudCards = 0;
    try {
      syncedCloudCards = await unifiedBankCardSync.syncVaultToFirestore();
      await externalBankService.fetchAccountsFromServer().catch(() => {});
      void scannedCardService.getScannedCards();
    } catch {}

    this.snapshot.lastSyncedAt = new Date().toISOString();
    this.snapshot.lastBenefitUpgradeAt = this.snapshot.lastSyncedAt;
    this.snapshot.upgradesAppliedCount += 1;
    this.snapshot.syncState = typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "live";
    this.persistPrefs();
    this.broadcastState();
    this.notify();

    if (!opts?.silent) {
      toast.success(
        `All ${boostRes.upgradedCards} cards synced & boosted (+$${boostRes.accruedDividendAUD.toLocaleString("en-AU", { minimumFractionDigits: 2 })} accrued${autoReapedAUD > 0 ? `, auto-reaped $${autoReapedAUD.toLocaleString("en-AU", { minimumFractionDigits: 2 })}` : ""}).`
      );
    }

    return {
      versionChanged,
      upgradedCards: boostRes.upgradedCards,
      accruedDividendAUD: boostRes.accruedDividendAUD,
      syncedCloudCards,
      autoReapedAUD,
    };
  }

  public async receiveIncomingFunds(params: {
    destinationType: "virtual_card" | "external_bank";
    destinationId: string;
    amountAUD: number;
    senderName?: string;
    reference?: string;
    rail?: string;
  }): Promise<{ success: boolean; settlement?: IncomingSettlementRecord; error?: string }> {
    const cleanAmt = Math.round(Number(params.amountAUD) * 100) / 100;
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      return { success: false, error: "Incoming amount must be greater than $0.00." };
    }

    let destinationName = "Valourian Account";
    if (params.destinationType === "virtual_card") {
      const card = unifiedBankCardSync.getCardById(params.destinationId) || unifiedBankCardSync.getActivePaymentCard();
      if (!card) return { success: false, error: "Target card not found." };
      destinationName = `${card.name} (•••• ${card.last4})`;
      unifiedBankCardSync.injectImmenseFunds(card.id, cleanAmt);
      unifiedBankCardSync.syncVaultToFirestore().catch(() => {});
    } else {
      const acc = externalBankService.getAccounts().find((a) => a.id === params.destinationId);
      if (!acc) return { success: false, error: "Target personal bank account not found." };
      destinationName = `${acc.bankName} — ${acc.accountName}`;
      await externalBankService.executeExternalPayment({
        destinationAccountId: acc.id,
        destinationBank: acc.bankName,
        destinationAccountName: acc.accountName,
        destinationHolder: acc.accountHolder,
        destinationBsb: acc.bsb,
        destinationAccountNumber: acc.accountNumber,
        amount: cleanAmt,
        currency: acc.currency || "AUD",
        category: "General Interbank Transfer",
        reference: params.reference || `Incoming Credit from ${params.senderName || "Counterparty"}`,
        sourceVault: params.senderName || "External NPP / PayID Payer",
      });
    }

    let settlement: IncomingSettlementRecord = {
      id: `RCV-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`,
      traceId: `NPP-IN-${Math.floor(100000 + Math.random() * 900000)}`,
      destinationId: params.destinationId,
      destinationName,
      destinationType: params.destinationType,
      senderName: params.senderName?.trim() || "External PayID / Osko Sender",
      reference: params.reference?.trim() || "Instant Funds Received",
      rail: params.rail || "NPP / Osko Instant Receive",
      amount: cleanAmt,
      currency: "AUD",
      status: "Received & Settled",
      receivedAt: new Date().toISOString(),
    };

    try {
      const res = await fetch("/api/payments/receive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationId: params.destinationId,
          destinationName,
          destinationType: params.destinationType,
          senderName: settlement.senderName,
          reference: settlement.reference,
          rail: settlement.rail,
          amount: cleanAmt,
          currency: "AUD",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.settlement) {
          settlement = data.settlement;
        }
      }
    } catch {}

    // Log into unified transaction history
    const activeCard =
      params.destinationType === "virtual_card"
        ? unifiedBankCardSync.getCardById(params.destinationId)
        : unifiedBankCardSync.getActivePaymentCard();

    if (activeCard) {
      unifiedBankCardSync.recordMerchantTransaction({
        id: settlement.id,
        cardId: activeCard.id,
        cardName: destinationName,
        cardLast4: activeCard.last4,
        merchantName: `Received from ${settlement.senderName}`,
        merchantLocation: settlement.reference,
        region: "AUS",
        foreignAmount: cleanAmt,
        foreignCurrency: "AUD",
        convertedAUD: cleanAmt,
        exchangeRate: 1,
        cashbackEarned: 0,
        timestamp: settlement.receivedAt,
        status: "approved_instant",
        authorizationCode: settlement.traceId,
        arqcToken: `IN-${settlement.id}`,
        rail: settlement.rail,
        preArrivalApproved: true,
      });
    }

    // Best-effort Firestore notification for cross-device alert when signed in
    const cu = auth?.currentUser;
    if (cu?.uid && (!cu.email || cu.emailVerified)) {
      const notifId = `notif_${Date.now().toString(36)}_${Math.floor(100 + Math.random() * 899)}`;
      setDoc(doc(db, "notifications", notifId), {
        userId: cu.uid,
        title: `Funds Received: +$${cleanAmt.toLocaleString("en-AU", { minimumFractionDigits: 2 })} AUD`,
        message: `${settlement.senderName} credited ${destinationName} (${settlement.traceId}).`,
        type: "incoming_funds",
        read: false,
        createdAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
      });
    }

    this.prependSettlementLocal(settlement);
    if (this.broadcast) {
      try {
        this.broadcast.postMessage({ type: "INCOMING_RECEIVED", settlement });
      } catch {}
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("valourian_funds_received", { detail: { settlement } }));
    }

    return { success: true, settlement };
  }
}

export const continuousSyncService = ContinuousSyncService.getInstance();
