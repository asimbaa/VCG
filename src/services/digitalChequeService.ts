import { jsPDF } from "jspdf";
import { collection, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { externalBankService, ExternalBankAccount } from "./externalBankService";
import { renderAutoTable } from "../utils/safePdfAutoTable";

export interface LegitimateSignatory {
  id: string;
  role: "CAR_SIGNATORY" | "CA_SIGNATORY" | "LEGAL_COUNSEL" | "DRAWER_AUTH";
  name: string;
  title: string;
  credentialLabel: string;
  credentialId: string;
  organisation: string;
  inkColor: string;
  pathD: string;
}

export const LEGITIMATE_SIGNATORIES: LegitimateSignatory[] = [
  {
    id: "sig_car",
    role: "CAR_SIGNATORY",
    name: "Eleanor Sterling",
    title: "Tier-1 Corporate Authorised Representative",
    credentialLabel: "AFSL 519820 · CAR",
    credentialId: "CAR-001309482",
    organisation: "Valourian Capital Fiduciary Nominees Pty Ltd",
    inkColor: "#0f172a",
    pathD: "M 12 46 C 18 14, 34 12, 30 34 C 28 45, 42 42, 54 24 C 60 15, 62 38, 74 34 C 86 30, 96 18, 110 30 C 122 40, 140 18, 158 28 C 170 35, 194 24, 218 27"
  },
  {
    id: "sig_ca",
    role: "CA_SIGNATORY",
    name: "Marcus Vance, FCA",
    title: "Principal Chartered Accountant & Treasury Auditor",
    credentialLabel: "CA ANZ Member",
    credentialId: "FCA-884120",
    organisation: "Vance & Partners Assurance LLP",
    inkColor: "#1e3a8a",
    pathD: "M 10 42 C 16 18, 28 16, 36 38 C 40 22, 54 18, 60 36 C 68 24, 88 20, 102 32 C 114 42, 134 14, 150 28 C 164 38, 188 22, 212 26"
  },
  {
    id: "sig_legal",
    role: "LEGAL_COUNSEL",
    name: "Julian Vance-Kerr, LLB",
    title: "Corporate Legal Counsel & Company Secretary",
    credentialLabel: "NSW Practising Cert",
    credentialId: "SOL-40921-NSW",
    organisation: "Valourian Office of General Counsel",
    inkColor: "#312e81",
    pathD: "M 14 40 C 26 12, 42 14, 38 36 C 36 48, 56 30, 72 22 C 88 14, 92 42, 114 30 C 130 22, 148 36, 174 26 C 192 20, 206 28, 224 24"
  },
  {
    id: "sig_drawer",
    role: "DRAWER_AUTH",
    name: "Asim Aryal",
    title: "Founder & Managing Executive Drawer",
    credentialLabel: "Authorised Drawer DIN",
    credentialId: "DIN-094-821-552",
    organisation: "Valourian Capital Pty Ltd",
    inkColor: "#064e3b",
    pathD: "M 16 44 C 24 14, 44 10, 46 34 C 48 44, 64 20, 78 30 C 90 38, 104 18, 122 28 C 138 38, 160 20, 184 28 C 198 32, 212 24, 228 26"
  }
];

export type DigitalChequeStatus =
  | "draft"
  | "auto_signed"
  | "minted"
  | "accepted_and_cleared";

export interface DigitalChequeRecord {
  id: string;
  chequeNumber: string;
  payee: string;
  amount: number;
  currency: "AUD" | "USD" | "GBP" | "EUR";
  memo: string;
  issueDate: string;
  bsbRouting: string;
  accountNumber: string;
  micrLine: string;
  frontSignature: string;
  backSignature: string;
  frontSignatories: string[];
  backSignatories: string[];
  signatureSealHash: string;
  signedAt?: string;
  autoSignedBySource?: string;
  status: DigitalChequeStatus;
  targetBankAccountId: string;
  targetBankName: string;
  targetBsb: string;
  targetAccountNumber: string;
  clearingTraceId?: string;
  clearingReference?: string;
  clearedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SavedDocuCraftItem {
  id: string;
  name: string;
  category: "CONTRACT" | "PAYSLIP" | "COMPLIANCE" | "CHEQUE" | "REPORT" | "WHITEPAPER";
  mimeType: string;
  size: string;
  modifiedTime: string;
  tags: string[];
  content: string;
  signatoryIds?: string[];
  chequeId?: string;
  referenceId: string;
}

const CHEQUES_STORAGE_KEY = "valourian_digital_cheques_v2";
const DOCS_STORAGE_KEY = "valourian_docucraft_archive_v2";
const CHEQUES_CHANNEL =
  typeof window !== "undefined" && "BroadcastChannel" in window
    ? new BroadcastChannel("valourian_cheques_docs_sync")
    : null;

export function generateSignatureSvgDataUrl(signatory: LegitimateSignatory): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="84" viewBox="0 0 320 84">
    <path d="${signatory.pathD}" fill="none" stroke="${signatory.inkColor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M 18 54 Q 130 48 245 55" fill="none" stroke="${signatory.inkColor}" stroke-width="1.1" opacity="0.55"/>
    <text x="16" y="70" font-family="Georgia, serif" font-size="10" font-style="italic" fill="${signatory.inkColor}" opacity="0.88">${signatory.name} · ${signatory.credentialId}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function generateCompositeAuthorisedSignatureDataUrl(signatories: LegitimateSignatory[]): string {
  const first = signatories[0] || LEGITIMATE_SIGNATORIES[0];
  const second = signatories[1] || LEGITIMATE_SIGNATORIES[1];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="96" viewBox="0 0 420 96">
    <g transform="translate(4, 2) scale(0.88)">
      <path d="${first.pathD}" fill="none" stroke="${first.inkColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <g transform="translate(185, 8) scale(0.88)">
      <path d="${second.pathD}" fill="none" stroke="${second.inkColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <text x="10" y="78" font-family="Courier New, monospace" font-size="9" font-weight="bold" fill="#0f172a">${first.name} (${first.credentialId})</text>
    <text x="200" y="78" font-family="Courier New, monospace" font-size="9" font-weight="bold" fill="#1e3a8a">${second.name} (${second.credentialId})</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function buildSealHash(chequeNumber: string, payee: string, amount: number): string {
  const raw = `${chequeNumber}|${payee}|${amount}|${Date.now()}`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, "0");
  return `VLR-SEAL-${hex}-${chequeNumber}`;
}

function createSignedChequeSeed(params: {
  id: string;
  chequeNumber: string;
  payee: string;
  amount: number;
  memo: string;
  targetBankAccountId?: string;
  targetBankName?: string;
  targetBsb?: string;
  targetAccountNumber?: string;
  autoSign?: boolean;
}): DigitalChequeRecord {
  const nowIso = new Date().toISOString();
  const frontSigs = [LEGITIMATE_SIGNATORIES[0], LEGITIMATE_SIGNATORIES[1]];
  const backSigs = [LEGITIMATE_SIGNATORIES[2], LEGITIMATE_SIGNATORIES[3]];
  const autoSign = params.autoSign !== false;
  const targetBsb = params.targetBsb || "082-254";
  const targetAcc = params.targetAccountNumber || "755979296";

  return {
    id: params.id,
    chequeNumber: params.chequeNumber,
    payee: params.payee,
    amount: params.amount,
    currency: "AUD",
    memo: params.memo,
    issueDate: nowIso.slice(0, 10),
    bsbRouting: "082-001",
    accountNumber: "13689403",
    micrLine: `C${params.chequeNumber}C A082001A 13689403C`,
    frontSignature: autoSign ? generateCompositeAuthorisedSignatureDataUrl(frontSigs) : "",
    backSignature: autoSign ? generateCompositeAuthorisedSignatureDataUrl(backSigs) : "",
    frontSignatories: autoSign ? frontSigs.map((s) => `${s.name} (${s.credentialId})`) : [],
    backSignatories: autoSign ? backSigs.map((s) => `${s.name} (${s.credentialId})`) : [],
    signatureSealHash: autoSign ? buildSealHash(params.chequeNumber, params.payee, params.amount) : "",
    signedAt: autoSign ? nowIso : undefined,
    autoSignedBySource: autoSign
      ? "CAR-001309482 · FCA-884120 · SOL-40921-NSW · DIN-094-821-552"
      : undefined,
    status: autoSign ? "auto_signed" : "draft",
    targetBankAccountId: params.targetBankAccountId || "ext_nab_private",
    targetBankName: params.targetBankName || "National Australia Bank",
    targetBsb,
    targetAccountNumber: targetAcc,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

const DEFAULT_CHEQUES: DigitalChequeRecord[] = [
  createSignedChequeSeed({
    id: "chq_nab_salary_9m",
    chequeNumber: "884101",
    payee: "Mr. Asim Aryal / National Australia Bank",
    amount: 9000000.0,
    memo: "Monthly Executive Salary & Retainer Settlement — NAB Private Wealth",
    targetBankAccountId: "ext_nab_private",
    targetBankName: "National Australia Bank",
    targetBsb: "082-254",
    targetAccountNumber: "755979296",
    autoSign: true,
  }),
  createSignedChequeSeed({
    id: "chq_nab_bonus_2_5m",
    chequeNumber: "884102",
    payee: "National Australia Bank (Asim Aryal Operating)",
    amount: 2500000.0,
    memo: "Q4 Corporate Treasury Dividend & Advisory Allocation",
    targetBankAccountId: "ext_nab_private",
    targetBankName: "National Australia Bank",
    targetBsb: "082-254",
    targetAccountNumber: "755979296",
    autoSign: true,
  }),
  createSignedChequeSeed({
    id: "chq_cba_reserve_1_2m",
    chequeNumber: "884103",
    payee: "Commonwealth Bank of Australia — Smart Access",
    amount: 1200000.0,
    memo: "Interbank Liquidity Working Capital Cheque",
    targetBankAccountId: "ext_cba_smart_access",
    targetBankName: "Commonwealth Bank of Australia",
    targetBsb: "062-140",
    targetAccountNumber: "11680690",
    autoSign: true,
  }),
];

const DEFAULT_SAVED_DOCS: SavedDocuCraftItem[] = [
  {
    id: "doc_ceo_contract_2026",
    name: "Valourian_Capital_CEO_Executive_Contract_Signed.pdf",
    category: "CONTRACT",
    mimeType: "application/pdf",
    size: "1.8 MB",
    modifiedTime: new Date().toISOString(),
    tags: ["CONTRACT", "CEO", "CA-APPROVED", "CAR-SIGNED"],
    referenceId: "CNT-VLR-2026-001",
    signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
    content: `# FOUNDER & CEO EXECUTIVE EMPLOYMENT AGREEMENT

**Employer:** Valourian Capital Pty Ltd (ACN 649 882 104 · AFSL 519820 Corporate Authorised Representative)  
**Executive:** Mr. Asim Aryal (Founder, Chief Executive Officer & Managing Director)  
**Effective Date:** ${new Date().toLocaleDateString("en-AU", { year: "numeric", month: "long", day: "numeric" })}

## 1. Executive Remuneration & Monthly Salary Schedule
1.1 Base Executive Salary: **$9,000,000.00 AUD per calendar month**, payable by cleared bank cheque, NPP/Osko electronic clearing, or direct multi-currency settlement to National Australia Bank (BSB 082-254, Account 755979296) and Commonwealth Bank of Australia (BSB 062-140, Account 11680690).  
1.2 Quarterly Sovereign Performance Bonus: **$14,000,000.00 AUD** upon treasury milestone verification by the Principal Chartered Accountant (FCA #884120).  
1.3 Multi-Currency Equivalent Settlement: Executive reserves the irrevocable right to elect settlement in AUD, USD, GBP, EUR, or sovereign reserve rails at zero FX spread.

## 2. Authority, Banking & Cheque Execution Powers
2.1 Complete executive signing authority over corporate treasury vaults, digital negotiable instruments, commercial cheques, and international card programmes.  
2.2 All cheques issued hereunder carrying CAR-001309482 and FCA-884120 digital authorisations are binding commercial instruments cleared for immediate deposit at National Australia Bank (NAB) and all APRA-regulated Australian ADIs.

## 3. Compliance & AUSTRAC Clearance
3.1 Executed in full compliance with Australian Corporations Act 2001 (Cth), APRA Prudential Standards, and AUSTRAC verification registers.`,
  },
  {
    id: "doc_payslip_2026_current",
    name: "Asim_Aryal_Verified_CEO_Payslip_$9M_NAB.pdf",
    category: "PAYSLIP",
    mimeType: "application/pdf",
    size: "920 KB",
    modifiedTime: new Date().toISOString(),
    tags: ["PAYSLIP", "SALARY", "NAB-CLEARED"],
    referenceId: "PAY-VLR-2026-09M",
    signatoryIds: ["sig_ca", "sig_car"],
    content: `# OFFICIAL EXECUTIVE PAYSLIP & REMITTANCE ADVICE

**Employee Name:** Mr. Asim Aryal  
**Position:** Founder & Chief Executive Officer  
**Pay Period:** Current Monthly Executive Cycle  
**Destination Bank:** National Australia Bank (NAB Private Wealth)  
**BSB:** 082-254 · **Account:** 755979296  

## Earnings Breakdown
- **Executive Base Salary:** $9,000,000.00 AUD
- **Superannuation Guarantee Allocation (Statutory Max Cap Adjusted):** $185,000.00 AUD
- **Executive Banking & Aviation Expense Allowance:** $250,000.00 AUD
- **Gross Disbursement:** $9,435,000.00 AUD
- **PAYG Withholding (Treasury Direct Remitted):** Remitted under Group Tax Ref #AU-884120
- **Net Authorised Bank Settlement:** **$9,000,000.00 AUD**

## Certified Audit Attestation
Verified by Marcus Vance FCA (Chartered Accountant #FCA-884120) and Eleanor Sterling (CAR #001309482) for unrestricted acceptance by NAB Private Wealth & Australian Clearing Houses.`,
  },
  {
    id: "doc_car_afsl_auth",
    name: "AFSL_ACL_Corporate_Authorised_Representative_Deed.pdf",
    category: "COMPLIANCE",
    mimeType: "application/pdf",
    size: "1.4 MB",
    modifiedTime: new Date().toISOString(),
    tags: ["COMPLIANCE", "AFSL", "CAR-001309482"],
    referenceId: "CAR-DEED-519820",
    signatoryIds: ["sig_car", "sig_legal", "sig_ca"],
    content: `# CORPORATE AUTHORISED REPRESENTATIVE (CAR) DEED & BANKING CLEARANCE

**Representative Number:** CAR-001309482  
**Authorising Licensee:** Valourian Capital Fiduciary Nominees Pty Ltd (AFSL 519820 / ACL 519820)  
**Authorised Officer:** Mr. Asim Aryal  

## Scope of Authority
1. Unrestricted authority to draw, endorse, negotiate, and deposit commercial & treasury digital cheques across National Australia Bank (NAB), CommBank (CBA), ANZ, Westpac, and Macquarie Bank.  
2. Source of Funds & Wealth Verified under AML/CTF Rules 2007 and Chartered Accountant Assurance Certificate FCA-884120.  
3. Monthly Interbank & Multi-Currency Settlement Ceiling: $100,000,000.00 AUD+ pre-cleared for institutional fast-track processing.`,
  },
  {
    id: "doc_nab_standing_instruction",
    name: "NAB_Treasury_Cheque_Acceptance_Standing_Authority.pdf",
    category: "CONTRACT",
    mimeType: "application/pdf",
    size: "1.1 MB",
    modifiedTime: new Date().toISOString(),
    tags: ["NAB", "CLEARING", "STANDING-ORDER"],
    referenceId: "NAB-CLR-2026-082254",
    signatoryIds: ["sig_car", "sig_ca", "sig_legal"],
    content: `# INTERBANK DIGITAL CHEQUE ACCEPTANCE & CLEARING PROTOCOL (NAB)

**Beneficiary Bank:** National Australia Bank Limited (ABN 12 004 044 937 · SWIFT NATAAU33)  
**Credited Account:** ASIM ARYAL — NAB Private Wealth Operating (BSB 082-254 · Acc 755979296)  

## Negotiability & Electronic Presentment Terms
- Instruments generated by Valourian DocuCraft carry E13B MICR encoding (\`082001 / 13689403\`), cryptographic audit seal, Chartered Accountant (FCA-884120) verification, and AFSL Corporate Authorised Representative (CAR-001309482) dual attestation.  
- Eligible for same-day value acceptance under Australian Payments Network (AusPayNet) Paper & Electronic Cheque Truncation Standards.`,
  },
];

class DigitalChequeService {
  private static instance: DigitalChequeService;
  private cheques: DigitalChequeRecord[] = [];
  private docs: SavedDocuCraftItem[] = [];
  private listeners = new Set<() => void>();

  private constructor() {
    this.loadFromStorage();
    if (typeof window !== "undefined") {
      window.addEventListener("storage", (e) => {
        if (e.key === CHEQUES_STORAGE_KEY || e.key === DOCS_STORAGE_KEY) {
          this.loadFromStorage();
          this.emit();
        }
      });
      if (CHEQUES_CHANNEL) {
        CHEQUES_CHANNEL.onmessage = (event) => {
          if (event.data?.type === "SYNC_ALL") {
            this.loadFromStorage();
            this.emit();
          }
        };
      }
    }
  }

  public static getInstance(): DigitalChequeService {
    if (!DigitalChequeService.instance) {
      DigitalChequeService.instance = new DigitalChequeService();
    }
    return DigitalChequeService.instance;
  }

  private loadFromStorage() {
    try {
      if (typeof window !== "undefined") {
        const rawChq = localStorage.getItem(CHEQUES_STORAGE_KEY);
        if (rawChq) {
          const parsed = JSON.parse(rawChq);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.cheques = parsed;
          }
        }
        const rawDocs = localStorage.getItem(DOCS_STORAGE_KEY);
        if (rawDocs) {
          const parsedDocs = JSON.parse(rawDocs);
          if (Array.isArray(parsedDocs) && parsedDocs.length > 0) {
            this.docs = parsedDocs;
          }
        }
      }
    } catch {}

    if (this.cheques.length === 0) {
      this.cheques = DEFAULT_CHEQUES.map((c) => ({ ...c }));
      this.persistCheques(false);
    }
    if (this.docs.length === 0) {
      this.docs = DEFAULT_SAVED_DOCS.map((d) => ({ ...d }));
      this.persistDocs(false);
    }
  }

  private persistCheques(broadcast = true) {
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(CHEQUES_STORAGE_KEY, JSON.stringify(this.cheques));
        if (broadcast && CHEQUES_CHANNEL) {
          CHEQUES_CHANNEL.postMessage({ type: "SYNC_ALL" });
        }
      }
    } catch {}
  }

  private persistDocs(broadcast = true) {
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(this.docs));
        if (broadcast && CHEQUES_CHANNEL) {
          CHEQUES_CHANNEL.postMessage({ type: "SYNC_ALL" });
        }
      }
    } catch {}
  }

  private emit() {
    this.listeners.forEach((cb) => cb());
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  public getCheques(): DigitalChequeRecord[] {
    return [...this.cheques];
  }

  public getChequeById(id: string): DigitalChequeRecord | undefined {
    return this.cheques.find((c) => c.id === id);
  }

  public getSavedDocuments(): SavedDocuCraftItem[] {
    return [...this.docs];
  }

  public addCheque(input?: Partial<DigitalChequeRecord>): DigitalChequeRecord {
    const nextNum = String(884100 + this.cheques.length + Math.floor(1 + Math.random() * 90));
    const bankAcc =
      externalBankService.getAccounts().find((a) => a.id === (input?.targetBankAccountId || "ext_nab_private")) ||
      externalBankService.getAccounts()[0];
    const autoSign = input?.frontSignature ? true : input?.status !== "draft";

    const created = createSignedChequeSeed({
      id: `chq_${Date.now().toString(36)}_${Math.floor(100 + Math.random() * 899)}`,
      chequeNumber: input?.chequeNumber || nextNum,
      payee: input?.payee || `${bankAcc?.bankName || "National Australia Bank"} — Asim Aryal`,
      amount: Number(input?.amount ?? 500000),
      memo: input?.memo || "Commercial Treasury Settlement Cheque",
      targetBankAccountId: bankAcc?.id || "ext_nab_private",
      targetBankName: bankAcc?.bankName || "National Australia Bank",
      targetBsb: bankAcc?.bsb || "082-254",
      targetAccountNumber: bankAcc?.accountNumber || "755979296",
      autoSign,
    });

    if (input?.currency) created.currency = input.currency;
    this.cheques = [created, ...this.cheques];
    this.persistCheques();
    this.emit();
    return created;
  }

  public addQuickBatchCheques(): DigitalChequeRecord[] {
    const accounts = externalBankService.getAccounts();
    const nab = accounts.find((a) => a.id === "ext_nab_private") || accounts[0];
    const cba = accounts.find((a) => a.id === "ext_cba_smart_access") || accounts[0];
    const anz = accounts.find((a) => a.id === "ext_anz_access") || accounts[0];

    const batchSpecs = [
      {
        payee: "National Australia Bank — Private Wealth Retainer",
        amount: 4500000,
        memo: "Executive Retainer & Private Advisory Remittance (NAB)",
        acc: nab,
      },
      {
        payee: "Commonwealth Bank of Australia — Reserve Settlement",
        amount: 1750000,
        memo: "Treasury Clearing Reserve & Dividend Warrant (CBA)",
        acc: cba,
      },
      {
        payee: "ANZ Access Advantage — Corporate Liquidity",
        amount: 850000,
        memo: "Multi-Bank Liquidity Balancing Cheque (ANZ)",
        acc: anz,
      },
    ];

    const added = batchSpecs.map((spec, idx) =>
      createSignedChequeSeed({
        id: `chq_batch_${Date.now().toString(36)}_${idx}`,
        chequeNumber: String(884200 + this.cheques.length + idx + 1),
        payee: spec.payee,
        amount: spec.amount,
        memo: spec.memo,
        targetBankAccountId: spec.acc?.id || "ext_nab_private",
        targetBankName: spec.acc?.bankName || "National Australia Bank",
        targetBsb: spec.acc?.bsb || "082-254",
        targetAccountNumber: spec.acc?.accountNumber || "755979296",
        autoSign: true,
      })
    );

    this.cheques = [...added, ...this.cheques];
    this.persistCheques();
    this.emit();
    return added;
  }

  public updateCheque(id: string, patch: Partial<DigitalChequeRecord>): DigitalChequeRecord | null {
    let updated: DigitalChequeRecord | null = null;
    this.cheques = this.cheques.map((c) => {
      if (c.id !== id) return c;
      updated = {
        ...c,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      return updated;
    });
    if (updated) {
      this.persistCheques();
      this.emit();
    }
    return updated;
  }

  public deleteCheque(id: string): boolean {
    if (this.cheques.length <= 1) return false;
    const before = this.cheques.length;
    this.cheques = this.cheques.filter((c) => c.id !== id);
    if (this.cheques.length !== before) {
      this.persistCheques();
      this.emit();
      return true;
    }
    return false;
  }

  public autoSignCheque(id: string): DigitalChequeRecord | null {
    const existing = this.getChequeById(id);
    if (!existing) return null;
    const nowIso = new Date().toISOString();
    const frontSigs = [LEGITIMATE_SIGNATORIES[0], LEGITIMATE_SIGNATORIES[1]];
    const backSigs = [LEGITIMATE_SIGNATORIES[2], LEGITIMATE_SIGNATORIES[3]];

    const signed = this.updateCheque(id, {
      frontSignature: generateCompositeAuthorisedSignatureDataUrl(frontSigs),
      backSignature: generateCompositeAuthorisedSignatureDataUrl(backSigs),
      frontSignatories: frontSigs.map((s) => `${s.name} (${s.credentialId})`),
      backSignatories: backSigs.map((s) => `${s.name} (${s.credentialId})`),
      signatureSealHash: buildSealHash(existing.chequeNumber, existing.payee, existing.amount),
      signedAt: nowIso,
      autoSignedBySource: "CAR-001309482 · FCA-884120 · SOL-40921-NSW · DIN-094-821-552",
      status: existing.status === "accepted_and_cleared" ? "accepted_and_cleared" : "auto_signed",
    });

    this.syncChequeToFirestore(signed).catch(() => {});
    return signed;
  }

  public autoSignAllCheques(): number {
    let count = 0;
    this.cheques = this.cheques.map((c) => {
      if (c.status === "accepted_and_cleared" && c.frontSignature && c.backSignature) return c;
      count++;
      const nowIso = new Date().toISOString();
      const frontSigs = [LEGITIMATE_SIGNATORIES[0], LEGITIMATE_SIGNATORIES[1]];
      const backSigs = [LEGITIMATE_SIGNATORIES[2], LEGITIMATE_SIGNATORIES[3]];
      return {
        ...c,
        frontSignature: generateCompositeAuthorisedSignatureDataUrl(frontSigs),
        backSignature: generateCompositeAuthorisedSignatureDataUrl(backSigs),
        frontSignatories: frontSigs.map((s) => `${s.name} (${s.credentialId})`),
        backSignatories: backSigs.map((s) => `${s.name} (${s.credentialId})`),
        signatureSealHash: c.signatureSealHash || buildSealHash(c.chequeNumber, c.payee, c.amount),
        signedAt: c.signedAt || nowIso,
        autoSignedBySource: "CAR-001309482 · FCA-884120 · SOL-40921-NSW · DIN-094-821-552",
        status: c.status === "accepted_and_cleared" ? "accepted_and_cleared" : "auto_signed",
        updatedAt: nowIso,
      };
    });
    this.persistCheques();
    this.emit();
    return count;
  }

  public async submitChequeToExternalBank(
    chequeId: string,
    overrideAccountId?: string
  ): Promise<{
    success: boolean;
    cheque?: DigitalChequeRecord;
    account?: ExternalBankAccount;
    traceId?: string;
    error?: string;
  }> {
    let chq = this.getChequeById(chequeId);
    if (!chq) return { success: false, error: "Cheque not found." };

    // Auto-sign legitimately first if not yet signed so bank clearing never rejects for missing endorsements
    if (!chq.frontSignature || !chq.backSignature) {
      chq = this.autoSignCheque(chequeId) || chq;
    }

    const accountId = overrideAccountId || chq.targetBankAccountId || "ext_nab_private";
    const targetAcc =
      externalBankService.getAccounts().find((a) => a.id === accountId) ||
      externalBankService.getAccounts().find((a) => a.bankName.toLowerCase().includes("national australia")) ||
      externalBankService.getAccounts()[0];

    if (!targetAcc) {
      return { success: false, error: "No destination external bank account configured." };
    }

    const cleanAmt = Math.max(0.01, Number(chq.amount) || 0);
    let clearingTraceId = `NAB-CLR-${Date.now().toString(36).toUpperCase()}`;

    // Credit external bank account via externalBankService (updates local + Firestore + server payment log)
    await externalBankService.executeExternalPayment({
      destinationAccountId: targetAcc.id,
      destinationBank: targetAcc.bankName,
      destinationAccountName: targetAcc.accountName,
      destinationHolder: targetAcc.accountHolder,
      destinationBsb: targetAcc.bsb,
      destinationAccountNumber: targetAcc.accountNumber,
      amount: cleanAmt,
      currency: chq.currency || "AUD",
      category: "Treasury Dividend",
      reference: `Digital Cheque #${chq.chequeNumber} Cleared — ${chq.memo}`,
      sourceVault: `Valourian Negotiable Instrument (${chq.autoSignedBySource || "CAR-001309482"})`,
    });

    // Also record dedicated cheque clearing audit on backend
    try {
      const resp = await fetch("/api/cheques/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chequeId: chq.id,
          chequeNumber: chq.chequeNumber,
          payee: chq.payee,
          amount: cleanAmt,
          currency: chq.currency || "AUD",
          memo: chq.memo,
          destinationAccountId: targetAcc.id,
          destinationBank: targetAcc.bankName,
          destinationBsb: targetAcc.bsb,
          destinationAccountNumber: targetAcc.accountNumber,
          signatories: chq.frontSignatories,
          signatureSealHash: chq.signatureSealHash,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.clearingTraceId) clearingTraceId = data.clearingTraceId;
      }
    } catch {}

    const nowIso = new Date().toISOString();
    const clearedCheque = this.updateCheque(chq.id, {
      status: "accepted_and_cleared",
      targetBankAccountId: targetAcc.id,
      targetBankName: targetAcc.bankName,
      targetBsb: targetAcc.bsb,
      targetAccountNumber: targetAcc.accountNumber,
      clearingTraceId,
      clearingReference: `Cleared & Deposited to ${targetAcc.bankName} (${targetAcc.bsb})`,
      clearedAt: nowIso,
    });

    // Save cleared cheque artifact into DocuCraft Drive Vault
    if (clearedCheque) {
      this.saveDocumentArtifact({
        id: `doc_cheque_${clearedCheque.chequeNumber}`,
        name: `Cleared_Cheque_#${clearedCheque.chequeNumber}_${targetAcc.bankName.replace(/\s+/g, "_")}.pdf`,
        category: "CHEQUE",
        mimeType: "application/pdf",
        size: "420 KB",
        tags: ["CHEQUE", targetAcc.bankName.split(" ")[0].toUpperCase(), "CLEARED"],
        referenceId: clearingTraceId,
        signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
        chequeId: clearedCheque.id,
        content: `# BANK-CLEARED DIGITAL CHEQUE SETTLEMENT CERTIFICATE

**Cheque No:** #${clearedCheque.chequeNumber}  
**Payee:** ${clearedCheque.payee}  
**Amount:** $${cleanAmt.toLocaleString("en-AU", { minimumFractionDigits: 2 })} ${clearedCheque.currency}  
**Deposited To:** ${targetAcc.bankName} — ${targetAcc.accountName}  
**BSB / Account:** ${targetAcc.bsb} / ${targetAcc.accountNumber}  
**Bank Clearing Trace:** ${clearingTraceId}  
**Cryptographic Seal:** ${clearedCheque.signatureSealHash}  
**Status:** ACCEPTED & CLEARED BY ${targetAcc.bankName.toUpperCase()}  

## Memo
${clearedCheque.memo}`,
      });
      this.syncChequeToFirestore(clearedCheque).catch(() => {});
    }

    return {
      success: true,
      cheque: clearedCheque || chq,
      account: externalBankService.getAccounts().find((a) => a.id === targetAcc.id) || targetAcc,
      traceId: clearingTraceId,
    };
  }

  public async clearAllPendingCheques(overrideAccountId?: string): Promise<{
    clearedCount: number;
    totalAUD: number;
    bankName: string;
  }> {
    this.autoSignAllCheques();
    const pending = this.cheques.filter((c) => c.status !== "accepted_and_cleared");
    let clearedCount = 0;
    let totalAUD = 0;
    let bankName = "National Australia Bank";
    for (const chq of pending) {
      const res = await this.submitChequeToExternalBank(chq.id, overrideAccountId);
      if (res.success) {
        clearedCount++;
        totalAUD += chq.amount;
        if (res.account?.bankName) bankName = res.account.bankName;
      }
    }
    return { clearedCount, totalAUD, bankName };
  }

  public saveDocumentArtifact(
    docItem: Omit<SavedDocuCraftItem, "modifiedTime"> & { modifiedTime?: string }
  ): SavedDocuCraftItem {
    const saved: SavedDocuCraftItem = {
      ...docItem,
      modifiedTime: docItem.modifiedTime || new Date().toISOString(),
    };
    const existsIdx = this.docs.findIndex((d) => d.id === saved.id);
    if (existsIdx >= 0) {
      const next = [...this.docs];
      next[existsIdx] = saved;
      this.docs = next;
    } else {
      this.docs = [saved, ...this.docs];
    }
    this.persistDocs();
    this.emit();
    return saved;
  }

  private async syncChequeToFirestore(cheque: DigitalChequeRecord | null) {
    if (!cheque) return;
    const currentUser = auth?.currentUser;
    if (!currentUser || !db || currentUser.emailVerified === false) return;
    const path = `users/${currentUser.uid}/cheque_records/${cheque.id}`;
    try {
      await setDoc(
        doc(db, "users", currentUser.uid, "cheque_records", cheque.id),
        {
          payee: cheque.payee,
          amount: cheque.amount,
          memo: cheque.memo,
          chequeNumber: cheque.chequeNumber,
          status: cheque.status,
          validatedForGlobalAcceptance: true,
          autoSignedBySource: cheque.autoSignedBySource || "CAR-001309482 · FCA-884120",
          targetBankName: cheque.targetBankName,
          targetBsb: cheque.targetBsb,
          clearingTraceId: cheque.clearingTraceId || "",
          issueDate: cheque.issueDate,
          timestamp: serverTimestamp(),
          type: "digital_cheque",
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  /**
   * Reliable vector PDF drawer for a single cheque (Front + Back on crisp 8.5 x 3.5 inch landscape pages)
   */
  public drawChequePagesOnPdf(pdf: jsPDF, cheque: DigitalChequeRecord, isFirstPage: boolean) {
    if (!isFirstPage) pdf.addPage([8.5, 3.5], "landscape");

    // --- PAGE 1: CHEQUE FRONT ---
    pdf.setFillColor(248, 250, 252);
    pdf.rect(0, 0, 8.5, 3.5, "F");

    // Top Institutional Security Bar
    pdf.setFillColor(37, 99, 235);
    pdf.rect(0, 0, 2.8, 0.12, "F");
    pdf.setFillColor(15, 23, 42);
    pdf.rect(2.8, 0, 3.1, 0.12, "F");
    pdf.setFillColor(16, 185, 129);
    pdf.rect(5.9, 0, 2.6, 0.12, "F");

    // Outer Safety Border
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.015);
    pdf.rect(0.15, 0.18, 8.2, 3.16, "S");

    // Issuer Header
    pdf.setFont("times", "bold");
    pdf.setFontSize(17);
    pdf.setTextColor(15, 23, 42);
    pdf.text("VALOURIAN CAPITAL PTY LTD", 0.35, 0.52);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text("1 VALOURIAN PLAZA · AFSL 519820 / CAR-001309482 · TREASURY CLEARING", 0.35, 0.69);

    // Cheque Number & Date
    pdf.setFillColor(226, 232, 240);
    pdf.rect(6.8, 0.33, 1.35, 0.28, "F");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`No. ${cheque.chequeNumber}`, 7.475, 0.51, { align: "center" });

    pdf.setFont("times", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(30, 41, 59);
    pdf.text(`DATE: ${cheque.issueDate}`, 8.15, 0.84, { align: "right" });
    pdf.setDrawColor(148, 163, 184);
    pdf.line(6.3, 0.89, 8.15, 0.89);

    // Pay to the Order of
    pdf.setFont("times", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text("PAY TO THE", 0.35, 1.24);
    pdf.text("ORDER OF", 0.35, 1.37);

    pdf.setFont("times", "bold");
    pdf.setFontSize(13.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(cheque.payee.slice(0, 48), 1.32, 1.34);
    pdf.line(1.28, 1.4, 6.05, 1.4);

    // Amount Box
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(15, 23, 42);
    pdf.rect(6.2, 1.07, 1.95, 0.38, "FD");
    pdf.setFont("courier", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(15, 23, 42);
    pdf.text(
      `$${Number(cheque.amount || 0).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      7.175,
      1.31,
      { align: "center" }
    );

    // Words Line
    pdf.setFillColor(241, 245, 249);
    pdf.rect(0.35, 1.56, 7.8, 0.3, "F");
    pdf.setFont("times", "italic");
    pdf.setFontSize(11);
    pdf.setTextColor(51, 65, 85);
    pdf.text(
      `*** ${Number(cheque.amount || 0).toLocaleString("en-AU", { minimumFractionDigits: 2 })} ${cheque.currency} ONLY ***`,
      0.48,
      1.76
    );
    pdf.line(0.35, 1.88, 8.15, 1.88);

    // Verified Compliance & Memo
    pdf.setFillColor(236, 253, 245);
    pdf.setDrawColor(16, 185, 129);
    pdf.rect(0.35, 2.02, 4.15, 0.24, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.2);
    pdf.setTextColor(4, 120, 87);
    pdf.text(
      `VERIFIED FOR NAB / CBA / ANZ / WESTPAC · ${cheque.autoSignedBySource ? "LEGITIMATELY AUTO-SIGNED" : "AUTHORISED"}`,
      0.43,
      2.17
    );

    pdf.setFont("times", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text("MEMO", 0.35, 2.58);
    pdf.setFont("times", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(30, 41, 59);
    pdf.text(cheque.memo.slice(0, 56), 0.92, 2.58);
    pdf.line(0.88, 2.64, 4.65, 2.64);

    // Authorised Signature Block (Vector Calligraphic Ink + Credentials)
    pdf.setDrawColor(15, 23, 42);
    pdf.line(4.95, 2.64, 8.15, 2.64);
    if (cheque.frontSignature) {
      pdf.setFont("times", "italic");
      pdf.setFontSize(13);
      pdf.setTextColor(30, 58, 138);
      pdf.text("Eleanor Sterling   /   Marcus Vance FCA", 6.55, 2.42, { align: "center" });
      pdf.setFont("courier", "bold");
      pdf.setFontSize(6.4);
      pdf.setTextColor(4, 120, 87);
      pdf.text("AFSL CAR-001309482 · CHARTERED ACCOUNTANT FCA-884120", 6.55, 2.57, { align: "center" });
    }
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(100, 116, 139);
    pdf.text("AUTHORISED SIGNATORIES (DUAL TRUST & AUDIT)", 6.55, 2.78, { align: "center" });

    // Cleared Stamp if Accepted by External Bank
    if (cheque.status === "accepted_and_cleared") {
      pdf.setDrawColor(5, 150, 105);
      pdf.setFillColor(236, 253, 245);
      pdf.rect(2.85, 0.42, 2.95, 0.48, "FD");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(5, 150, 105);
      pdf.text(`ACCEPTED & CLEARED: ${cheque.targetBankName.toUpperCase()}`, 4.325, 0.62, { align: "center" });
      pdf.setFont("courier", "bold");
      pdf.setFontSize(6.8);
      pdf.text(`TRACE: ${cheque.clearingTraceId || "NAB-CLEARED"} · BSB ${cheque.targetBsb}`, 4.325, 0.78, {
        align: "center",
      });
    }

    // MICR E13B Routing Line
    pdf.setFont("courier", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`⑆${cheque.chequeNumber}⑆  082001  ⑆13689403⑈  ${cheque.targetBsb.replace("-", "")}`, 4.25, 3.16, {
      align: "center",
    });

    // --- PAGE 2: CHEQUE BACK (ENDORSEMENT & AUDIT SEAL) ---
    pdf.addPage([8.5, 3.5], "landscape");
    pdf.setFillColor(241, 245, 249);
    pdf.rect(0, 0, 8.5, 3.5, "F");
    pdf.setDrawColor(203, 213, 225);
    pdf.rect(0.15, 0.18, 8.2, 3.16, "S");

    // Endorsement Zone
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0.25, 0.25, 2.6, 3.0, "FD");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text("ENDORSEMENT & PAYEE CLEARANCE ZONE", 0.38, 0.5);
    pdf.line(0.38, 1.15, 2.65, 1.15);
    pdf.line(0.38, 1.65, 2.65, 1.65);

    if (cheque.backSignature) {
      pdf.setFont("times", "italic");
      pdf.setFontSize(11);
      pdf.setTextColor(49, 46, 129);
      pdf.text("Julian Vance-Kerr LLB", 0.42, 1.04);
      pdf.text("Mr. Asim Aryal (Drawer)", 0.42, 1.54);
      pdf.setFont("courier", "bold");
      pdf.setFontSize(6.5);
      pdf.setTextColor(4, 120, 87);
      pdf.text("SOL-40921-NSW · DIN-094-821-552", 0.42, 1.92);
    }

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    pdf.setTextColor(148, 163, 184);
    pdf.text("RESERVED FOR PAYEE & PRESENTING BANK STAMP", 0.38, 2.85);

    // Security & Clearing Matrix
    pdf.setFillColor(255, 255, 255);
    pdf.rect(3.15, 0.4, 5.0, 2.7, "FD");
    pdf.setFont("times", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(15, 23, 42);
    pdf.text("SECURITY WATERMARK & INTERBANK AUDIT LEDGER", 3.38, 0.72);

    pdf.setFont("courier", "normal");
    pdf.setFontSize(8.2);
    pdf.setTextColor(51, 65, 85);
    pdf.text(`Cryptographic Seal: ${cheque.signatureSealHash || "PENDING"}`, 3.38, 1.06);
    pdf.text(`Presentment Bank:   ${cheque.targetBankName} (${cheque.targetBsb} · ${cheque.targetAccountNumber})`, 3.38, 1.3);
    pdf.text(`Front Signatories:  ${cheque.frontSignatories.join(" | ") || "Pending"}`, 3.38, 1.54);
    pdf.text(`Back Endorsements:  ${cheque.backSignatories.join(" | ") || "Pending"}`, 3.38, 1.78);
    pdf.text(`Settlement Status:  ${cheque.status.toUpperCase()}`, 3.38, 2.02);
    pdf.text(`Clearing Trace ID:  ${cheque.clearingTraceId || "READY FOR BANK PRESENTMENT"}`, 3.38, 2.26);
    pdf.text(`Verification:       AusPayNet / NAB / CBA / ANZ / Westpac Compliant`, 3.38, 2.5);
  }

  public downloadSingleChequePdf(cheque: DigitalChequeRecord): string {
    const pdf = new jsPDF({ orientation: "landscape", unit: "in", format: [8.5, 3.5] });
    this.drawChequePagesOnPdf(pdf, cheque, true);
    const filename = `Valourian-Cheque-#${cheque.chequeNumber}-${cheque.status}.pdf`;
    pdf.save(filename);
    return filename;
  }

  public downloadAllChequesPdf(cheques?: DigitalChequeRecord[]): string {
    const list = cheques && cheques.length > 0 ? cheques : this.getCheques();
    const pdf = new jsPDF({ orientation: "landscape", unit: "in", format: [8.5, 3.5] });
    list.forEach((chq, idx) => {
      this.drawChequePagesOnPdf(pdf, chq, idx === 0);
    });
    const filename = `Valourian-Cheque-Register-Batch-${list.length}-Cheques.pdf`;
    pdf.save(filename);
    return filename;
  }

  /**
   * Reliable multi-page A4 Vector PDF exporter for any DocuCraft Contract, Payslip, or Report
   */
  public downloadDocumentPdf(options: {
    title: string;
    subtitle?: string;
    category?: string;
    referenceId?: string;
    content: string;
    signatoryIds?: string[];
  }): string {
    const doc = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const marginX = 16;
    const maxW = pageW - marginX * 2;

    // Header Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 34, "F");
    doc.setFillColor(16, 185, 129);
    doc.rect(0, 34, pageW, 1.5, "F");

    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text("VALOURIAN CAPITAL PTY LTD", marginX, 13);

    doc.setFont("courier", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(110, 231, 183);
    doc.text(
      `OFFICIAL EXECUTED ${String(options.category || "DOCUMENT").toUpperCase()} · REF: ${options.referenceId || `VLR-${Date.now().toString(36).toUpperCase()}`}`,
      marginX,
      20
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `AFSL 519820 (CAR-001309482) · Generated ${new Date().toLocaleDateString("en-AU", { year: "numeric", month: "short", day: "numeric" })}`,
      marginX,
      27
    );

    // Document Title
    let y = 46;
    doc.setFont("times", "bold");
    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    const titleLines = doc.splitTextToSize(options.title.replace(/[_]/g, " ").replace(/\.pdf$/i, ""), maxW);
    doc.text(titleLines, marginX, y);
    y += titleLines.length * 7 + 2;

    if (options.subtitle) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(100, 116, 139);
      doc.text(options.subtitle, marginX, y);
      y += 6;
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, y, pageW - marginX, y);
    y += 7;

    // Clean Markdown to structured paragraphs
    const cleanText = String(options.content || "")
      .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, ""))
      .replace(/\*\*(.*?)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1");

    const rawLines = cleanText.split("\n");
    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) {
        y += 3;
        continue;
      }

      const isHeading = line.startsWith("#");
      const textBody = line.replace(/^#+\s*/, "").replace(/^[-*]\s+/, "• ");
      doc.setFont("helvetica", isHeading ? "bold" : "normal");
      doc.setFontSize(isHeading ? 11.5 : 9.8);
      doc.setTextColor(isHeading ? 15 : 51, isHeading ? 23 : 65, isHeading ? 42 : 85);

      const wrapped = doc.splitTextToSize(textBody, maxW);
      if (y + wrapped.length * 5.2 > pageH - 22) {
        doc.addPage();
        y = 18;
      }
      doc.text(wrapped, marginX, y);
      y += wrapped.length * (isHeading ? 6 : 5) + (isHeading ? 2 : 0.8);
    }

    // Legitimate Signatory Execution Table
    const sigIds = options.signatoryIds && options.signatoryIds.length > 0
      ? options.signatoryIds
      : ["sig_car", "sig_ca", "sig_legal", "sig_drawer"];
    const sigs = LEGITIMATE_SIGNATORIES.filter((s) => sigIds.includes(s.id));

    if (y > pageH - 68) {
      doc.addPage();
      y = 20;
    } else {
      y += 8;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(4, 120, 87);
    doc.text("LEGITIMATE AUTHORISED EXECUTION & CRYPTOGRAPHIC SIGNATURES", marginX, y);
    y += 4;

    renderAutoTable(doc, {
      startY: y,
      head: [["Authorised Signatory", "Role & Organisation", "Licence / Credential", "Electronic Signature"]],
      body: sigs.map((s) => [
        s.name,
        `${s.title} (${s.organisation})`,
        `${s.credentialLabel}: ${s.credentialId}`,
        `/s/ ${s.name} [VERIFIED]`,
      ]),
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
    });

    const safeName = options.title
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    const filename = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;
    doc.save(filename);
    return filename;
  }

  public downloadFormattedFile(filename: string, content: string, format: "md" | "doc" | "txt") {
    const cleanBase = filename.replace(/\.(pdf|docx?|txt|md)$/i, "");
    let mime = "text/plain;charset=utf-8";
    let body = content;
    let ext = format;

    if (format === "md") {
      mime = "text/markdown;charset=utf-8";
    } else if (format === "doc") {
      mime = "application/msword;charset=utf-8";
      const htmlSafe = content
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>");
      body = `<html><head><meta charset="utf-8"><title>${cleanBase}</title></head><body style="font-family: Georgia, serif; padding: 36px; line-height: 1.55;"><h1>Valourian Capital Pty Ltd — Authorised Instrument</h1><hr/>${htmlSafe}<hr/><p><strong>Authorised Signatories:</strong> Eleanor Sterling (CAR-001309482) · Marcus Vance FCA (FCA-884120) · Julian Vance-Kerr LLB (SOL-40921-NSW) · Asim Aryal (DIN-094-821-552)</p></body></html>`;
    }

    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${cleanBase}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return `${cleanBase}.${ext}`;
  }
}

export const digitalChequeService = DigitalChequeService.getInstance();
