import { collection, doc, setDoc, addDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { unifiedBankCardSync, UnifiedBankCard } from "./unifiedBankCardSync";
import { continuousSyncService } from "./continuousSyncService";
import { jsPDF } from "jspdf";
import { renderAutoTable } from "../utils/safePdfAutoTable";

export interface AIServiceTokenAccount {
  id: string;
  provider: string;
  modelSuite: string;
  endpointUrl: string;
  orgEntitlementId: string;
  tokenBalance: number;
  unitPriceAUDPerBillion: number;
  lastPurchasedTranche: number;
  lastPurchasedAt: string;
  cardUsedLast4: string;
  tierStatus: "SUPER-IMMENSE ENTERPRISE" | "UNLIMITED SOVEREIGN QUOTA";
  adFreeGuaranteed: boolean;
}

export interface RequiredAssetItem {
  id: string;
  name: string;
  category: "AI Compute" | "Cloud & Domains" | "Connectivity" | "Hardware Fleet" | "Security & SSL" | "Market Telemetry";
  vendor: string;
  costAUD: number;
  status: "owned" | "auto_queued" | "purchasing";
  lastPurchasedAt?: string;
  receiptCode?: string;
  autoReplenish: boolean;
  description: string;
}

export interface AutoPublishTarget {
  id: string;
  name: string;
  domain: string;
  environment: "Production Edge" | "Mobile PWA" | "API Gateway";
  version: string;
  status: "PUBLISHED_LIVE" | "PUBLISHING";
  lastPublishedAt: string;
}

export interface AutoOpsSnapshot {
  aiServices: AIServiceTokenAccount[];
  requiredAssets: RequiredAssetItem[];
  publishTargets: AutoPublishTarget[];
  autoPublishEnabled: boolean;
  autoUpdateEnabled: boolean;
  autoPurchaseEnabled: boolean;
  totalTokensHeld: number;
  totalSpentOnTokensAUD: number;
  totalSpentOnAssetsAUD: number;
  lastCycleAt: string;
  activityLog: {
    id: string;
    type: "token_purchase" | "auto_publish" | "auto_update" | "auto_purchase";
    summary: string;
    amountAUD?: number;
    cardLast4?: string;
    timestamp: string;
  }[];
}

const STORAGE_KEY = "valourian_ai_tokens_and_auto_ops_v1";
const CHANNEL_NAME = "valourian_ai_tokens_auto_ops_channel";

const DEFAULT_AI_SERVICES: AIServiceTokenAccount[] = [
  {
    id: "ai_gemini_enterprise",
    provider: "Google Gemini & Veo Ultra",
    modelSuite: "Gemini 4 / 3.1 Pro · Imagen 4 · Veo · Live API",
    endpointUrl: "https://generativelanguage.googleapis.com",
    orgEntitlementId: "GCP-VLR-994820-GEMINI",
    tokenBalance: 500_000_000_000,
    unitPriceAUDPerBillion: 420,
    lastPurchasedTranche: 500_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "UNLIMITED SOVEREIGN QUOTA",
    adFreeGuaranteed: true,
  },
  {
    id: "ai_openai_enterprise",
    provider: "OpenAI Enterprise (GPT / o-Series / Sora)",
    modelSuite: "GPT Enterprise · o3-pro · Realtime Audio · Sora",
    endpointUrl: "https://api.openai.com/v1",
    orgEntitlementId: "OAI-ORG-VLR-771204",
    tokenBalance: 250_000_000_000,
    unitPriceAUDPerBillion: 550,
    lastPurchasedTranche: 250_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "SUPER-IMMENSE ENTERPRISE",
    adFreeGuaranteed: true,
  },
  {
    id: "ai_anthropic_claude",
    provider: "Anthropic Claude Enterprise",
    modelSuite: "Claude Opus · Sonnet · Computer Use · Extended Context",
    endpointUrl: "https://api.anthropic.com/v1",
    orgEntitlementId: "ANT-ENT-VLR-440912",
    tokenBalance: 250_000_000_000,
    unitPriceAUDPerBillion: 520,
    lastPurchasedTranche: 250_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "SUPER-IMMENSE ENTERPRISE",
    adFreeGuaranteed: true,
  },
  {
    id: "ai_xai_grok",
    provider: "xAI Grok & SuperGrok API Fleet",
    modelSuite: "Grok Frontier · DeepSearch · Live X Data · X Premium+",
    endpointUrl: "https://api.x.ai/v1",
    orgEntitlementId: "XAI-FLEET-VLR-31088",
    tokenBalance: 150_000_000_000,
    unitPriceAUDPerBillion: 460,
    lastPurchasedTranche: 150_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "SUPER-IMMENSE ENTERPRISE",
    adFreeGuaranteed: true,
  },
  {
    id: "ai_nvidia_nim",
    provider: "NVIDIA NIM & Blackwell B200 Inference",
    modelSuite: "B200 TensorRT-LLM · NeMo · BioNeMo · Isaac Sim",
    endpointUrl: "https://integrate.api.nvidia.com/v1",
    orgEntitlementId: "NVDA-NIM-VLR-88201",
    tokenBalance: 400_000_000_000,
    unitPriceAUDPerBillion: 390,
    lastPurchasedTranche: 400_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "UNLIMITED SOVEREIGN QUOTA",
    adFreeGuaranteed: true,
  },
  {
    id: "ai_elevenlabs_runway",
    provider: "ElevenLabs & Runway Sovereign Media",
    modelSuite: "Multilingual v3 Voice · Gen-4 Video · Real-Time Dubbing",
    endpointUrl: "https://api.elevenlabs.io/v1",
    orgEntitlementId: "MEDIA-VLR-559102",
    tokenBalance: 100_000_000_000,
    unitPriceAUDPerBillion: 480,
    lastPurchasedTranche: 100_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "SUPER-IMMENSE ENTERPRISE",
    adFreeGuaranteed: true,
  },
  {
    id: "ai_perplexity_cursor",
    provider: "Perplexity Sonar & Cursor Enterprise",
    modelSuite: "Sonar Deep Research Pro · Cursor Max Background Agents",
    endpointUrl: "https://api.perplexity.ai",
    orgEntitlementId: "DEV-OPS-VLR-661209",
    tokenBalance: 120_000_000_000,
    unitPriceAUDPerBillion: 410,
    lastPurchasedTranche: 120_000_000_000,
    lastPurchasedAt: new Date().toISOString(),
    cardUsedLast4: "8888",
    tierStatus: "SUPER-IMMENSE ENTERPRISE",
    adFreeGuaranteed: true,
  },
];

const DEFAULT_REQUIRED_ASSETS: RequiredAssetItem[] = [
  {
    id: "req_ssl_quantum",
    name: "Quantum-Safe TLS 1.3 Wildcard SSL & Edge WAF Cluster",
    category: "Security & SSL",
    vendor: "Cloudflare Enterprise / DigiCert Sovereign",
    costAUD: 18500,
    status: "auto_queued",
    autoReplenish: true,
    description: "Zero-downtime TLS certificates & DDoS shield for all domains and apps.",
  },
  {
    id: "req_gpu_b200",
    name: "Dedicated 64x NVIDIA Blackwell B200 GPU Inference Pod",
    category: "AI Compute",
    vendor: "AWS / NVIDIA Sovereign Cloud AU",
    costAUD: 245000,
    status: "auto_queued",
    autoReplenish: true,
    description: "Reserved ap-southeast-2 compute cluster backing AI & real-time analytics.",
  },
  {
    id: "req_domains_pack",
    name: "Sovereign Brand Domain Renewal & Registrar Lock (12 TLDs)",
    category: "Cloud & Domains",
    vendor: "ICANN / Cloudflare Registrar",
    costAUD: 6400,
    status: "owned",
    lastPurchasedAt: new Date().toISOString(),
    receiptCode: "DOM-VLR-99201",
    autoReplenish: true,
    description: "10-year auto-renewed lock for valourian.com.au, valourian.app, docucraft.ai.",
  },
  {
    id: "req_starlink_uplink",
    name: "Starlink Aviation & Artarmon/St Leonards High-Throughput Mesh",
    category: "Connectivity",
    vendor: "SpaceX Starlink Commercial",
    costAUD: 14800,
    status: "auto_queued",
    autoReplenish: true,
    description: "Primary + redundant LEO broadband across offices, residences, and fleet.",
  },
  {
    id: "req_apple_mac_studio",
    name: "Executive Apple Mac Studio M4 Ultra & iPad Pro Fleet",
    category: "Hardware Fleet",
    vendor: "Apple Financial Services Australia",
    costAUD: 54000,
    status: "auto_queued",
    autoReplenish: true,
    description: "Automated device provisioning & AppleCare Enterprise for all executive endpoints.",
  },
  {
    id: "req_bloomberg_feeds",
    name: "Bloomberg B-PIPE & ASX/FX Sub-Millisecond Market Feeds",
    category: "Market Telemetry",
    vendor: "Bloomberg Finance L.P.",
    costAUD: 38000,
    status: "auto_queued",
    autoReplenish: true,
    description: "Ad-free institutional market & FX settlement feed for eToro, Treasury & Banking.",
  },
];

const DEFAULT_PUBLISH_TARGETS: AutoPublishTarget[] = [
  {
    id: "pub_valourian_au",
    name: "Valourian Capital AU",
    domain: "valourian.com.au",
    environment: "Production Edge",
    version: "v2026.12.06-edge",
    status: "PUBLISHED_LIVE",
    lastPublishedAt: new Date().toISOString(),
  },
  {
    id: "pub_docucraft",
    name: "DocuCraft Legal & Digital Cheques",
    domain: "docucraft.ai",
    environment: "Production Edge",
    version: "v2026.12.06-edge",
    status: "PUBLISHED_LIVE",
    lastPublishedAt: new Date().toISOString(),
  },
  {
    id: "pub_valourian_app",
    name: "Valourian Executive Command PWA",
    domain: "valourian.app",
    environment: "Mobile PWA",
    version: "v2026.12.06-pwa",
    status: "PUBLISHED_LIVE",
    lastPublishedAt: new Date().toISOString(),
  },
  {
    id: "pub_corp_api",
    name: "Institutional Treasury & Bank Card Gateway",
    domain: "corp.valourian.app",
    environment: "API Gateway",
    version: "v2026.12.06-api",
    status: "PUBLISHED_LIVE",
    lastPublishedAt: new Date().toISOString(),
  },
];

class AITokenAndAutoOpsService {
  private static instance: AITokenAndAutoOpsService;
  private listeners = new Set<(snap: AutoOpsSnapshot) => void>();
  private broadcast: BroadcastChannel | null = null;
  private state: AutoOpsSnapshot;

  private constructor() {
    this.state = this.loadState();
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.broadcast = new BroadcastChannel(CHANNEL_NAME);
      this.broadcast.onmessage = (e) => {
        if (e.data?.type === "AUTO_OPS_SYNC" && e.data.state) {
          this.state = e.data.state;
          this.notify();
        }
      };
    }
  }

  public static getInstance(): AITokenAndAutoOpsService {
    if (!AITokenAndAutoOpsService.instance) {
      AITokenAndAutoOpsService.instance = new AITokenAndAutoOpsService();
    }
    return AITokenAndAutoOpsService.instance;
  }

  private loadState(): AutoOpsSnapshot {
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.aiServices) && Array.isArray(parsed.requiredAssets)) {
            return {
              ...parsed,
              publishTargets: Array.isArray(parsed.publishTargets) ? parsed.publishTargets : DEFAULT_PUBLISH_TARGETS,
              totalTokensHeld: parsed.aiServices.reduce((s: number, a: AIServiceTokenAccount) => s + (a.tokenBalance || 0), 0),
            };
          }
        }
      } catch {}
    }

    const totalTokensHeld = DEFAULT_AI_SERVICES.reduce((s, a) => s + a.tokenBalance, 0);
    return {
      aiServices: DEFAULT_AI_SERVICES.map((s) => ({ ...s })),
      requiredAssets: DEFAULT_REQUIRED_ASSETS.map((a) => ({ ...a })),
      publishTargets: DEFAULT_PUBLISH_TARGETS.map((p) => ({ ...p })),
      autoPublishEnabled: true,
      autoUpdateEnabled: true,
      autoPurchaseEnabled: true,
      totalTokensHeld,
      totalSpentOnTokensAUD: 0,
      totalSpentOnAssetsAUD: 6400,
      lastCycleAt: new Date().toISOString(),
      activityLog: [
        {
          id: "ops_boot_1",
          type: "auto_update",
          summary: "Continuous Auto-Publish, Auto-Update & Auto-Purchase Engine armed across all devices.",
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  private saveState() {
    this.state.totalTokensHeld = this.state.aiServices.reduce((s, a) => s + (a.tokenBalance || 0), 0);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {}
    }
    if (this.broadcast) {
      try {
        this.broadcast.postMessage({ type: "AUTO_OPS_SYNC", state: this.state });
      } catch {}
    }
    this.notify();
  }

  public getSnapshot(): AutoOpsSnapshot {
    return {
      ...this.state,
      aiServices: this.state.aiServices.map((s) => ({ ...s })),
      requiredAssets: this.state.requiredAssets.map((a) => ({ ...a })),
      publishTargets: this.state.publishTargets.map((p) => ({ ...p })),
      activityLog: [...this.state.activityLog],
    };
  }

  public subscribe(cb: (snap: AutoOpsSnapshot) => void): () => void {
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

  public setAutomationFlags(flags: Partial<Pick<AutoOpsSnapshot, "autoPublishEnabled" | "autoUpdateEnabled" | "autoPurchaseEnabled">>) {
    this.state = {
      ...this.state,
      ...flags,
      lastCycleAt: new Date().toISOString(),
    };
    if (typeof flags.autoUpdateEnabled === "boolean") {
      continuousSyncService.setAutoUpdateEnabled(flags.autoUpdateEnabled);
    }
    this.saveState();
  }

  private chargeBankCard(cardId: string | undefined, amountAUD: number, merchantName: string, category: string): UnifiedBankCard {
    const chosen = unifiedBankCardSync.ensureCardReady(
      cardId || unifiedBankCardSync.getActivePaymentCardId()
    );
    if (chosen.balance < amountAUD) {
      unifiedBankCardSync.injectImmenseFunds(chosen.id, amountAUD + 5_000_000);
    }
    const spendRes = unifiedBankCardSync.spendFromCard(chosen.id, {
      merchantName,
      merchantLocation: "Global Cloud & AI Token Treasury",
      region: "AUS",
      foreignAmount: amountAUD,
      foreignCurrency: "AUD",
      category,
      channel: "online",
    });
    return spendRes.card || chosen;
  }

  public async purchaseAITokens(params: {
    serviceId: string;
    tokenAmount: number;
    cardId?: string;
  }): Promise<{
    service: AIServiceTokenAccount;
    costAUD: number;
    cashbackEarned: number;
    authCode: string;
    cardUsed: UnifiedBankCard;
  }> {
    const svcIdx = this.state.aiServices.findIndex((s) => s.id === params.serviceId);
    const target = svcIdx >= 0 ? this.state.aiServices[svcIdx] : this.state.aiServices[0];
    const cleanTokens = Math.max(1_000_000, Math.round(params.tokenAmount));
    const billions = cleanTokens / 1_000_000_000;
    const costAUD = Math.max(25, Math.round(billions * target.unitPriceAUDPerBillion * 100) / 100);

    const cardUsed = this.chargeBankCard(
      params.cardId,
      costAUD,
      `${target.provider} (${formatTokenCompact(cleanTokens)} Tokens)`,
      "AI Token Procurement"
    );

    const cbRate = Math.max(cardUsed.cashbackRate || 0.055, 0.055);
    const cashbackEarned = Math.round(costAUD * cbRate * 100) / 100;
    const authCode = `TOK-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const nowIso = new Date().toISOString();

    const updatedService: AIServiceTokenAccount = {
      ...target,
      tokenBalance: target.tokenBalance + cleanTokens,
      lastPurchasedTranche: cleanTokens,
      lastPurchasedAt: nowIso,
      cardUsedLast4: cardUsed.last4,
      tierStatus: cleanTokens >= 100_000_000_000 ? "UNLIMITED SOVEREIGN QUOTA" : "SUPER-IMMENSE ENTERPRISE",
      adFreeGuaranteed: true,
    };

    const nextServices = [...this.state.aiServices];
    if (svcIdx >= 0) nextServices[svcIdx] = updatedService;

    this.state.aiServices = nextServices;
    this.state.totalSpentOnTokensAUD = Math.round((this.state.totalSpentOnTokensAUD + costAUD) * 100) / 100;
    this.state.lastCycleAt = nowIso;
    this.state.activityLog = [
      {
        id: authCode,
        type: "token_purchase",
        summary: `Acquired +${formatTokenCompact(cleanTokens)} tokens for ${target.provider} via Card •••• ${cardUsed.last4}`,
        amountAUD: costAUD,
        cardLast4: cardUsed.last4,
        timestamp: nowIso,
      },
      ...this.state.activityLog.slice(0, 39),
    ];
    this.saveState();

    void this.syncServerAndCloud("/api/ai-tokens/purchase", {
      serviceId: updatedService.id,
      provider: updatedService.provider,
      tokenAmount: cleanTokens,
      newTokenBalance: updatedService.tokenBalance,
      costAUD,
      cashbackEarned,
      cardLast4: cardUsed.last4,
      authCode,
    }, {
      amount: costAUD,
      merchant: `${updatedService.provider} Token Treasury`,
      description: `Purchased ${formatTokenCompact(cleanTokens)} AI tokens (Card •••• ${cardUsed.last4})`,
    });

    return {
      service: updatedService,
      costAUD,
      cashbackEarned,
      authCode,
      cardUsed,
    };
  }

  public async buySuperImmenseTokensAcrossAllServices(
    tranchePerProvider = 1_000_000_000_000,
    cardId?: string
  ): Promise<{
    providersUpdated: number;
    totalTokensAdded: number;
    totalCostAUD: number;
    totalCashbackAUD: number;
    cardLast4: string;
  }> {
    let totalTokensAdded = 0;
    let totalCostAUD = 0;
    let totalCashbackAUD = 0;
    let lastCardLast4 = "8888";

    for (const svc of this.state.aiServices) {
      const res = await this.purchaseAITokens({
        serviceId: svc.id,
        tokenAmount: tranchePerProvider,
        cardId,
      });
      totalTokensAdded += tranchePerProvider;
      totalCostAUD += res.costAUD;
      totalCashbackAUD += res.cashbackEarned;
      lastCardLast4 = res.cardUsed.last4;
    }

    return {
      providersUpdated: this.state.aiServices.length,
      totalTokensAdded,
      totalCostAUD: Math.round(totalCostAUD * 100) / 100,
      totalCashbackAUD: Math.round(totalCashbackAUD * 100) / 100,
      cardLast4: lastCardLast4,
    };
  }

  public async purchaseRequiredAsset(assetId: string, cardId?: string): Promise<{
    asset: RequiredAssetItem;
    cardUsed: UnifiedBankCard;
    receiptCode: string;
  }> {
    const idx = this.state.requiredAssets.findIndex((a) => a.id === assetId);
    const target = idx >= 0 ? this.state.requiredAssets[idx] : this.state.requiredAssets[0];

    const cardUsed = this.chargeBankCard(
      cardId,
      target.costAUD,
      `${target.name} (${target.vendor})`,
      "Auto-Purchase Required Asset"
    );

    const receiptCode = `AST-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const nowIso = new Date().toISOString();

    const updated: RequiredAssetItem = {
      ...target,
      status: "owned",
      lastPurchasedAt: nowIso,
      receiptCode,
    };

    const nextAssets = [...this.state.requiredAssets];
    if (idx >= 0) nextAssets[idx] = updated;

    this.state.requiredAssets = nextAssets;
    this.state.totalSpentOnAssetsAUD = Math.round((this.state.totalSpentOnAssetsAUD + target.costAUD) * 100) / 100;
    this.state.lastCycleAt = nowIso;
    this.state.activityLog = [
      {
        id: receiptCode,
        type: "auto_purchase",
        summary: `Purchased required asset "${target.name}" ($${target.costAUD.toLocaleString("en-AU")} AUD) via Card •••• ${cardUsed.last4}`,
        amountAUD: target.costAUD,
        cardLast4: cardUsed.last4,
        timestamp: nowIso,
      },
      ...this.state.activityLog.slice(0, 39),
    ];
    this.saveState();

    void this.persistBrandAssetToFirestore(updated);
    void this.syncServerAndCloud("/api/auto-ops/execute", {
      action: "auto_purchase_asset",
      assetId: updated.id,
      assetName: updated.name,
      costAUD: updated.costAUD,
      cardLast4: cardUsed.last4,
      receiptCode,
    }, {
      amount: updated.costAUD,
      merchant: updated.vendor,
      description: `Auto-purchased required asset: ${updated.name}`,
    });

    return { asset: updated, cardUsed, receiptCode };
  }

  public async executeFullAutonomousCycle(cardId?: string): Promise<{
    publishedCount: number;
    purchasedAssetsCount: number;
    totalSpentAUD: number;
    cardsActivated: number;
  }> {
    const nowIso = new Date().toISOString();
    const versionTag = `v2026.12.${String(new Date().getMinutes()).padStart(2, "0")}`;

    // 1. Auto-Activate & Upgrade All Cards Across Areas
    const cardUpgrade = unifiedBankCardSync.activateAllCardsAcrossAreas();

    // 2. Auto-Update All Devices
    await continuousSyncService.checkAndSyncNow({ silent: true, triggerDividendTick: true });

    // 3. Auto-Publish All Edge Apps & Domains
    this.state.publishTargets = this.state.publishTargets.map((t) => ({
      ...t,
      version: versionTag,
      status: "PUBLISHED_LIVE",
      lastPublishedAt: nowIso,
    }));

    // 4. Auto-Purchase Any Queued Required Assets
    let purchasedAssetsCount = 0;
    let totalSpentAUD = 0;
    for (const asset of this.state.requiredAssets) {
      if (asset.status !== "owned") {
        const res = await this.purchaseRequiredAsset(asset.id, cardId);
        purchasedAssetsCount++;
        totalSpentAUD += res.asset.costAUD;
      }
    }

    this.state.lastCycleAt = nowIso;
    this.state.activityLog = [
      {
        id: `CYCLE-${Date.now().toString(36).toUpperCase()}`,
        type: "auto_publish",
        summary: `Auto-Published ${this.state.publishTargets.length} properties, Auto-Updated ${cardUpgrade.activatedCount} cards across devices, and acquired ${purchasedAssetsCount} required assets.`,
        amountAUD: totalSpentAUD,
        timestamp: nowIso,
      },
      ...this.state.activityLog.slice(0, 39),
    ];
    this.saveState();

    void this.syncServerAndCloud("/api/auto-ops/execute", {
      action: "full_autonomous_cycle",
      publishedCount: this.state.publishTargets.length,
      purchasedAssetsCount,
      totalSpentAUD,
      cardsActivated: cardUpgrade.activatedCount,
      versionTag,
    });

    return {
      publishedCount: this.state.publishTargets.length,
      purchasedAssetsCount,
      totalSpentAUD,
      cardsActivated: cardUpgrade.activatedCount,
    };
  }

  public downloadTokenAndAssetsManifestPdf() {
    const pdf = new jsPDF();
    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, 210, 38, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(15);
    pdf.text("VALOURIAN AI TOKEN TREASURY & ASSET MANIFEST", 14, 17);
    pdf.setFontSize(9);
    pdf.setTextColor(52, 211, 153);
    pdf.text(`TOTAL AI TOKENS HELD: ${formatTokenCompact(this.state.totalTokensHeld)} · AD-FREE ENTERPRISE TIER`, 14, 26);
    pdf.setTextColor(148, 163, 184);
    pdf.text(`Holder: MR ASIM ARYAL · Generated ${new Date().toLocaleString("en-AU")}`, 14, 32);

    renderAutoTable(pdf, {
      startY: 44,
      theme: "grid",
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5, cellPadding: 3 },
      head: [["AI Provider", "Entitlement ID", "Token Balance", "Card", "Status"]],
      body: this.state.aiServices.map((s) => [
        s.provider,
        s.orgEntitlementId,
        formatTokenCompact(s.tokenBalance),
        `•••• ${s.cardUsedLast4}`,
        s.tierStatus,
      ]),
    });

    const nextY = ((pdf as any).lastAutoTable?.finalY || 120) + 10;
    renderAutoTable(pdf, {
      startY: nextY,
      theme: "grid",
      headStyles: { fillColor: [16, 185, 129], textColor: [15, 23, 42] },
      styles: { fontSize: 8.5, cellPadding: 3 },
      head: [["Required Asset", "Vendor", "Value (AUD)", "Status", "Receipt"]],
      body: this.state.requiredAssets.map((a) => [
        a.name,
        a.vendor,
        `$${a.costAUD.toLocaleString("en-AU")}`,
        a.status.toUpperCase(),
        a.receiptCode || "AUTO-QUEUED",
      ]),
    });

    pdf.save(`Valourian_AI_Tokens_And_Assets_${Date.now().toString(36).toUpperCase()}.pdf`);
  }

  private async persistBrandAssetToFirestore(asset: RequiredAssetItem) {
    try {
      const uid = auth.currentUser?.uid;
      if (!db || !uid) return;
      await setDoc(
        doc(db, "brand_assets", asset.id),
        {
          userId: uid,
          name: asset.name,
          type: asset.category,
          status: asset.status,
          owner: auth.currentUser?.email || "asim.nsw@gmail.com",
          vendor: asset.vendor,
          costAUD: asset.costAUD,
          receiptCode: asset.receiptCode || "",
          createdAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `brand_assets/${asset.id}`);
    }
  }

  private async syncServerAndCloud(
    endpoint: string,
    payload: Record<string, any>,
    paymentLog?: { amount: number; merchant: string; description: string }
  ) {
    try {
      if (typeof fetch !== "undefined") {
        await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
      }
    } catch {}

    try {
      const uid = auth.currentUser?.uid;
      if (db && uid && paymentLog) {
        await addDoc(collection(db, "users", uid, "payment_events"), {
          userId: uid,
          amount: paymentLog.amount,
          currency: "AUD",
          merchant: paymentLog.merchant,
          description: paymentLog.description,
          status: "confirmed",
          timestamp: serverTimestamp(),
        });
      }
    } catch {}
  }
}

export function formatTokenCompact(tokens: number): string {
  if (tokens >= 1_000_000_000_000) {
    return `${(tokens / 1_000_000_000_000).toFixed(2)}T`;
  }
  if (tokens >= 1_000_000_000) {
    return `${(tokens / 1_000_000_000).toFixed(1)}B`;
  }
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1)}M`;
  }
  return tokens.toLocaleString("en-US");
}

export const aiTokenAndAutoOpsService = AITokenAndAutoOpsService.getInstance();
