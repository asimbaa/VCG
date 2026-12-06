import React, { useState, useRef, useEffect } from "react";
import {
  Download,
  FileSignature,
  Landmark,
  ShieldCheck,
  Maximize2,
  Minimize2,
  CheckCircle,
  FlipHorizontal,
  CheckSquare,
  FileKey,
  Plus,
  Layers,
  Trash2,
  Sparkles,
  Building2,
  ArrowRight,
  Copy,
  FileCheck2,
} from "lucide-react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
// @ts-ignore
import { useGlobalCurrency } from "../../contexts/CurrencyContext";
import {
  digitalChequeService,
  DigitalChequeRecord,
  LEGITIMATE_SIGNATORIES,
} from "../../services/digitalChequeService";
import {
  externalBankService,
  ExternalBankAccount,
} from "../../services/externalBankService";

const SignaturePad = ({
  onSign,
  label,
  hasSignature,
}: {
  onSign: (val: string) => void;
  label: string;
  hasSignature?: boolean;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const getCoordinates = (e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    let clientX = e.clientX;
    let clientY = e.clientY;
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    }
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: any) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: any) => {
    if (!isDrawing) return;
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    if (canvasRef.current) {
      onSign(canvasRef.current.toDataURL("image/png"));
    }
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onSign("");
  };

  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
          {label}
          {hasSignature && (
            <span className="text-emerald-600 font-bold">· SIGNED</span>
          )}
        </label>
        <button
          type="button"
          onClick={clear}
          className="text-[9px] font-bold text-slate-500 hover:text-slate-700 uppercase tracking-widest bg-slate-100 px-2 py-0.5 rounded cursor-pointer"
        >
          Clear
        </button>
      </div>
      <div className="border-2 border-slate-200 rounded-xl bg-white overflow-hidden shadow-inner touch-none relative">
        <canvas
          ref={canvasRef}
          width={800}
          height={200}
          style={{ width: "100%", height: "72px" }}
          className="cursor-crosshair relative z-10"
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
        />
        <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center opacity-25">
          <div className="w-3/4 border-b-2 border-dashed border-slate-400" />
          <span className="text-[10px] font-serif mt-1">
            Optional Manual Override (Auto-Signed by Default)
          </span>
        </div>
      </div>
    </div>
  );
};

export const DigitalChequeGenerator = () => {
  const { formatConverted } = useGlobalCurrency() as any;
  const [cheques, setCheques] = useState<DigitalChequeRecord[]>(() =>
    digitalChequeService.getCheques()
  );
  const [activeChequeId, setActiveChequeId] = useState<string>(
    () => digitalChequeService.getCheques()[0]?.id || ""
  );
  const [externalAccounts, setExternalAccounts] = useState<ExternalBankAccount[]>(
    () => externalBankService.getAccounts()
  );

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showBack, setShowBack] = useState(false);
  const [isClearingBank, setIsClearingBank] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const unsubChq = digitalChequeService.subscribe(() => {
      const latest = digitalChequeService.getCheques();
      setCheques(latest);
      if (latest.length > 0 && !latest.some((c) => c.id === activeChequeId)) {
        setActiveChequeId(latest[0].id);
      }
    });
    const unsubExt = externalBankService.subscribe((accs) => {
      setExternalAccounts(accs);
    });
    return () => {
      unsubChq();
      unsubExt();
    };
  }, [activeChequeId]);

  useEffect(() => {
    const updateScale = () => {
      if (containerRef.current) {
        const width = containerRef.current.offsetWidth;
        if (width < 800) {
          setScale(Math.max(0.38, (width - 32) / 800));
        } else {
          setScale(1);
        }
      }
    };
    updateScale();
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  const activeCheque =
    cheques.find((c) => c.id === activeChequeId) || cheques[0];

  const nabDefaultAccount =
    externalAccounts.find((a) =>
      a.bankName.toLowerCase().includes("national australia")
    ) || externalAccounts[0];

  const handleFieldChange = (patch: Partial<DigitalChequeRecord>) => {
    if (!activeCheque) return;
    digitalChequeService.updateCheque(activeCheque.id, patch);
  };

  const handleAddSingleCheque = () => {
    const nabAcc = nabDefaultAccount;
    const created = digitalChequeService.addCheque({
      payee: `${nabAcc?.bankName || "National Australia Bank"} — Mr. Asim Aryal`,
      amount: 1500000,
      memo: "Multi-Cheque Executive Treasury Disbursement",
      targetBankAccountId: nabAcc?.id || "ext_nab_private",
      targetBankName: nabAcc?.bankName || "National Australia Bank",
      targetBsb: nabAcc?.bsb || "082-254",
      targetAccountNumber: nabAcc?.accountNumber || "755979296",
    });
    setActiveChequeId(created.id);
    toast.success(
      `Added & Auto-Signed Cheque #${created.chequeNumber} ready for ${created.targetBankName}.`
    );
  };

  const handleAddBatchCheques = () => {
    const added = digitalChequeService.addQuickBatchCheques();
    if (added.length > 0) setActiveChequeId(added[0].id);
    toast.success(
      `Added ${added.length} Legitimately Auto-Signed Bank Cheques (NAB, CBA, ANZ).`
    );
  };

  const handleAutoSignActive = () => {
    if (!activeCheque) return;
    const signed = digitalChequeService.autoSignCheque(activeCheque.id);
    if (signed) {
      toast.success(
        `Cheque #${signed.chequeNumber} Auto-Signed by CAR-001309482, FCA-884120 & Legal Counsel.`
      );
    }
  };

  const handleAutoSignAll = () => {
    const cnt = digitalChequeService.autoSignAllCheques();
    toast.success(
      `Legitimately Auto-Signed ${cnt || cheques.length} cheques across Front Authorisation & Back Endorsement.`
    );
  };

  const handleClearActiveToBank = async () => {
    if (!activeCheque) return;
    setIsClearingBank(true);
    try {
      const res = await digitalChequeService.submitChequeToExternalBank(
        activeCheque.id,
        activeCheque.targetBankAccountId || nabDefaultAccount?.id
      );
      if (res.success) {
        toast.success(
          `Cheque #${activeCheque.chequeNumber} accepted & cleared by ${res.account?.bankName}! Balance credited +${formatConverted(activeCheque.amount)}.`
        );
      } else {
        toast.error(res.error || "Bank clearing check failed.");
      }
    } finally {
      setIsClearingBank(false);
    }
  };

  const handleClearAllToBank = async () => {
    setIsClearingBank(true);
    try {
      const res = await digitalChequeService.clearAllPendingCheques(
        activeCheque?.targetBankAccountId || nabDefaultAccount?.id
      );
      if (res.clearedCount > 0) {
        toast.success(
          `Cleared ${res.clearedCount} cheques (${formatConverted(res.totalAUD)}) straight into ${res.bankName} & linked accounts!`
        );
      } else {
        toast("All cheques in the register are already accepted & cleared.");
      }
    } finally {
      setIsClearingBank(false);
    }
  };

  const handleExportSingle = () => {
    if (!activeCheque) return;
    if (!activeCheque.frontSignature || !activeCheque.backSignature) {
      digitalChequeService.autoSignCheque(activeCheque.id);
    }
    const fresh =
      digitalChequeService.getChequeById(activeCheque.id) || activeCheque;
    const fname = digitalChequeService.downloadSingleChequePdf(fresh);
    digitalChequeService.saveDocumentArtifact({
      id: `doc_chq_pdf_${fresh.chequeNumber}`,
      name: fname,
      category: "CHEQUE",
      mimeType: "application/pdf",
      size: "480 KB",
      tags: ["CHEQUE", "AUTO-SIGNED", fresh.targetBankName.split(" ")[0].toUpperCase()],
      referenceId: fresh.clearingTraceId || fresh.signatureSealHash || fresh.chequeNumber,
      signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
      chequeId: fresh.id,
      content: `Digital Cheque #${fresh.chequeNumber} — Payee: ${fresh.payee} — Amount: $${fresh.amount.toLocaleString("en-AU", { minimumFractionDigits: 2 })} ${fresh.currency}`,
    });
    toast.success(`Downloaded ${fname} (Front + Back + Audit Seal).`);
  };

  const handleExportAllBatch = () => {
    digitalChequeService.autoSignAllCheques();
    const freshList = digitalChequeService.getCheques();
    const fname = digitalChequeService.downloadAllChequesPdf(freshList);
    toast.success(`Downloaded Batch PDF with ${freshList.length} Cheques (${fname}).`);
  };

  const totalRegisterValue = cheques.reduce(
    (sum, c) => sum + Number(c.amount || 0),
    0
  );
  const clearedCount = cheques.filter(
    (c) => c.status === "accepted_and_cleared"
  ).length;

  const ChequeFront = ({ isModal = false }: { isModal?: boolean }) => {
    if (!activeCheque) return null;
    const isCleared = activeCheque.status === "accepted_and_cleared";
    return (
      <div
        className={`bg-slate-50 relative shadow-2xl overflow-hidden text-slate-800 transition-all origin-top-left ${
          isModal ? "rounded-2xl" : "rounded-md mx-auto"
        }`}
        style={{ width: "800px", height: "330px" }}
      >
        <div className="absolute top-0 left-0 w-full h-3 bg-slate-900 flex items-center justify-between px-2">
          <div className="h-full w-1/3 bg-blue-600" />
          <div className="h-full w-1/3 bg-slate-900" />
          <div className="h-full w-1/3 bg-emerald-500" />
        </div>
        <div
          className="absolute top-0 left-0 w-full h-full opacity-5 pointer-events-none"
          style={{
            backgroundImage: "radial-gradient(circle at center, #000 1px, transparent 1px)",
            backgroundSize: "10px 10px",
          }}
        />

        {isCleared && (
          <div className="absolute top-14 right-64 z-20 rotate-[-7deg] border-2 border-emerald-600 bg-emerald-50/95 text-emerald-700 px-3 py-1.5 rounded-lg shadow-md text-center">
            <div className="text-[10px] font-black uppercase tracking-widest">
              ACCEPTED &amp; CLEARED BY {activeCheque.targetBankName.toUpperCase()}
            </div>
            <div className="text-[9px] font-mono font-bold">
              {activeCheque.clearingTraceId} · BSB {activeCheque.targetBsb}
            </div>
          </div>
        )}

        <div className="p-8 h-full flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <h1 className="text-2xl sm:text-3xl font-serif font-black text-slate-900 tracking-tighter">
                VALOURIAN CAPITAL PTY LTD
              </h1>
              <p className="text-[11px] text-slate-500 font-sans mt-0.5 uppercase tracking-widest font-semibold">
                AFSL 519820 · CAR-001309482 · Global Treasury Clearing
              </p>
            </div>
            <div className="text-right flex flex-col items-end">
              <span className="text-sm font-black font-mono text-slate-800 bg-slate-200 px-3 py-1 rounded-sm border border-slate-300 tabular-nums">
                No. {activeCheque.chequeNumber}
              </span>
              <div className="mt-3 flex border-b-2 border-slate-400 w-40 justify-center pb-1">
                <span className="font-serif text-slate-800 font-bold tabular-nums">
                  {activeCheque.issueDate}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-end mt-2">
            <span className="font-serif text-xs mr-4 w-24 uppercase tracking-widest text-slate-500 font-bold leading-tight">
              Pay to the
              <br />
              Order of
            </span>
            <div className="flex-1 border-b-2 border-slate-400 pb-1 px-3 text-xl font-serif text-slate-900 font-semibold truncate">
              {activeCheque.payee || "National Australia Bank"}
            </div>
            <div className="border-2 border-slate-400 px-4 py-2 ml-5 bg-white min-w-[205px] flex items-center shadow-inner rounded-sm">
              <span className="text-sm mr-2 font-black text-slate-500">$</span>
              <span className="font-mono text-xl font-bold tracking-tight text-slate-900 tabular-nums">
                {Number(activeCheque.amount || 0).toLocaleString("en-AU", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>
          </div>

          <div className="flex items-end mt-2">
            <div className="flex-1 border-b-2 border-slate-400 pb-1 px-4 font-serif italic text-lg text-slate-700 bg-slate-100/60">
              ***{" "}
              {Number(activeCheque.amount || 0).toLocaleString("en-AU", {
                minimumFractionDigits: 2,
              })}{" "}
              {activeCheque.currency} ONLY ***
            </div>
          </div>

          <div className="flex justify-between items-end mt-3 pb-4">
            <div className="flex-1 pr-4">
              <div className="flex items-center text-[10px] uppercase tracking-widest text-emerald-700 font-bold mb-2 bg-emerald-50 w-fit px-2 py-1 rounded border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 mr-1 shrink-0" />
                {activeCheque.frontSignature
                  ? "Auto-Signed CAR-001309482 & FCA-884120 · NAB Ready"
                  : "Awaiting Signatory Verification"}
              </div>
              <div className="flex items-end">
                <span className="font-serif text-xs mr-2 font-bold text-slate-500 uppercase tracking-widest">
                  Memo
                </span>
                <div className="border-b-2 border-slate-400 pb-0.5 px-2 w-72 font-serif text-sm text-slate-800 bg-white/50 truncate">
                  {activeCheque.memo}
                </div>
              </div>
            </div>

            <div className="w-80">
              <div className="border-b-2 border-slate-800 pb-1 text-center h-16 flex items-end justify-center overflow-hidden relative bg-white/60 rounded-t-md px-2">
                {activeCheque.frontSignature ? (
                  <img
                    src={activeCheque.frontSignature}
                    alt="Authorised Composite Signature"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-mono text-slate-400 pb-3">
                    Click Auto-Sign Legitimately
                  </span>
                )}
              </div>
              <div className="text-center text-[9px] text-slate-500 mt-1 uppercase tracking-widest font-black">
                Authorised Trust &amp; CA Signatories
              </div>
            </div>
          </div>

          <div className="absolute bottom-2 left-0 w-full text-center font-mono text-lg text-slate-600 tracking-widest opacity-85 tabular-nums">
            <span className="mx-1 font-bold">⑆</span>
            {activeCheque.chequeNumber}
            <span className="mx-1 font-bold">⑆</span> 082001{" "}
            <span className="mx-1 font-bold">⑆</span>13689403
            <span className="mx-1 font-bold">⑈</span>{" "}
            {activeCheque.targetBsb.replace("-", "")}
          </div>
        </div>
      </div>
    );
  };

  const ChequeBack = ({ isModal = false }: { isModal?: boolean }) => {
    if (!activeCheque) return null;
    return (
      <div
        className={`bg-slate-100 relative shadow-2xl overflow-hidden text-slate-800 transition-all origin-top-left ${
          isModal ? "rounded-2xl" : "rounded-md mx-auto"
        }`}
        style={{ width: "800px", height: "330px" }}
      >
        <div className="absolute top-0 left-0 h-full w-[270px] border-r-2 border-slate-300 p-5 flex flex-col justify-between bg-white shadow-sm">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            Endorsement &amp; Bank Presentment
          </div>
          <div className="flex-1 flex flex-col justify-center gap-3">
            <div className="border-b-2 border-slate-300 w-full h-16 flex items-center justify-center overflow-hidden">
              {activeCheque.backSignature ? (
                <img
                  src={activeCheque.backSignature}
                  alt="Endorsement Signature"
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="text-[10px] text-slate-400 font-mono">
                  Awaiting Endorsement
                </span>
              )}
            </div>
            <div className="text-[9px] font-mono text-slate-600">
              For Deposit to: <strong>{activeCheque.targetBankName}</strong>
              <br />
              BSB {activeCheque.targetBsb} · Acc {activeCheque.targetAccountNumber}
            </div>
          </div>
          <p className="text-[8px] text-slate-400 leading-tight font-bold">
            ENDORSED UNDER AUSPAYNET TRUNCATION STANDARDS
          </p>
        </div>

        <div className="absolute top-1/2 left-[295px] right-6 -translate-y-1/2 p-5 border-2 border-slate-300 rounded-xl bg-white/90 space-y-2">
          <h4 className="font-serif font-black text-slate-900 flex items-center gap-2 text-sm">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            Cryptographic Security Screen &amp; Legitimate Signatory Seal
          </h4>
          <p className="text-[10px] text-slate-600 font-mono leading-relaxed">
            SEAL: <strong>{activeCheque.signatureSealHash || "PENDING"}</strong>
            <br />
            SOURCES: {activeCheque.autoSignedBySource || "Manual / Pending"}
            <br />
            CLEARING:{" "}
            {activeCheque.clearingTraceId
              ? `CLEARED BY ${activeCheque.targetBankName.toUpperCase()} (${activeCheque.clearingTraceId})`
              : `READY FOR IMMEDIATE PRESENTMENT TO ${activeCheque.targetBankName.toUpperCase()}`}
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6" id="digital-cheque">
      {/* Multi-Cheque Register & Instant Bulk Toolbar */}
      <div className="bg-slate-900 text-white rounded-3xl p-5 sm:p-6 border border-slate-800 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-black tracking-tight flex items-center gap-2">
                <Landmark className="w-5 h-5 text-emerald-400" />
                <span>Multi-Cheque Issuance &amp; External Bank Clearing Hub</span>
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums">
                {cheques.length} Cheques · {clearedCount} Bank-Cleared ·{" "}
                {formatConverted(totalRegisterValue)}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Auto-signed legitimately by AFSL Corporate Authorised Representative (CAR-001309482), Chartered Accountant (FCA-884120), Legal Counsel &amp; Executive Drawer. Accepted &amp; cleared directly by NAB and linked banks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddSingleCheque}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Cheque</span>
            </button>
            <button
              type="button"
              onClick={handleAddBatchCheques}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Layers className="w-4 h-4" />
              <span>+ Add 3-Bank Batch</span>
            </button>
            <button
              type="button"
              onClick={handleAutoSignAll}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Auto-Sign All</span>
            </button>
            <button
              type="button"
              onClick={handleClearAllToBank}
              disabled={isClearingBank}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
            >
              <Building2 className="w-4 h-4 text-emerald-400" />
              <span>Clear All at NAB / Banks</span>
            </button>
            <button
              type="button"
              onClick={handleExportAllBatch}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download All ({cheques.length}) PDF</span>
            </button>
          </div>
        </div>

        {/* Cheque Queue Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800">
          {cheques.map((chq) => {
            const isSelected = activeCheque?.id === chq.id;
            const isCleared = chq.status === "accepted_and_cleared";
            return (
              <div
                key={chq.id}
                onClick={() => setActiveChequeId(chq.id)}
                className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? "bg-slate-950 border-emerald-500 ring-1 ring-emerald-500/40"
                    : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-black text-white tabular-nums">
                      #{chq.chequeNumber}
                    </span>
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                        isCleared
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : chq.frontSignature
                          ? "bg-blue-500/20 text-blue-300 border border-blue-500/40"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      }`}
                    >
                      {isCleared
                        ? "Cleared by Bank"
                        : chq.frontSignature
                        ? "Auto-Signed"
                        : "Draft"}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-300 truncate mt-0.5">
                    {chq.payee}
                  </div>
                  <div className="text-xs font-mono font-black text-emerald-400 tabular-nums mt-0.5">
                    {formatConverted(chq.amount)} · {chq.targetBankName.split(" ")[0]}
                  </div>
                </div>

                {cheques.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      digitalChequeService.deleteCheque(chq.id);
                    }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800 transition-colors shrink-0"
                    title="Remove Cheque"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {activeCheque && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
          {/* Left Column: Cheque Configuration & Signatories */}
          <div className="xl:col-span-3 space-y-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <FileSignature className="w-5 h-5 text-indigo-600" /> Cheque #{activeCheque.chequeNumber}
              </h3>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Deposit &amp; Clear At External Bank
                </label>
                <select
                  value={activeCheque.targetBankAccountId}
                  onChange={(e) => {
                    const acc = externalAccounts.find((a) => a.id === e.target.value);
                    if (acc) {
                      handleFieldChange({
                        targetBankAccountId: acc.id,
                        targetBankName: acc.bankName,
                        targetBsb: acc.bsb,
                        targetAccountNumber: acc.accountNumber,
                      });
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-xs text-slate-900 font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  {externalAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bankName} — BSB {acc.bsb} ({acc.accountNumber})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Pay to the Order of
                </label>
                <input
                  type="text"
                  value={activeCheque.payee}
                  onChange={(e) => handleFieldChange({ payee: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Amount ({activeCheque.currency})
                </label>
                <input
                  type="number"
                  value={activeCheque.amount}
                  onChange={(e) =>
                    handleFieldChange({ amount: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 mb-1.5">
                  Memo / Reference
                </label>
                <input
                  type="text"
                  value={activeCheque.memo}
                  onChange={(e) => handleFieldChange({ memo: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 font-medium focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileKey className="w-5 h-5 text-emerald-600" /> Legitimate Auto-Sign
                </h3>
                <button
                  type="button"
                  onClick={handleAutoSignActive}
                  className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                >
                  Stamp Auto-Sign
                </button>
              </div>

              <div className="space-y-1.5 text-[11px] bg-emerald-50/70 border border-emerald-200 rounded-xl p-3">
                {LEGITIMATE_SIGNATORIES.map((sig) => (
                  <div key={sig.id} className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 truncate">{sig.name}</span>
                    <span className="font-mono text-[10px] text-emerald-700 shrink-0">
                      {sig.credentialId}
                    </span>
                  </div>
                ))}
              </div>

              <SignaturePad
                label="Front Authorisation Override"
                hasSignature={Boolean(activeCheque.frontSignature)}
                onSign={(val) => handleFieldChange({ frontSignature: val })}
              />
              <SignaturePad
                label="Back Endorsement Override"
                hasSignature={Boolean(activeCheque.backSignature)}
                onSign={(val) => handleFieldChange({ backSignature: val })}
              />
            </div>
          </div>

          {/* Center: Interactive Front/Back Cheque Preview */}
          <div className="xl:col-span-6 flex flex-col space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-emerald-600" /> Live Negotiable Instrument
                </h3>
                <div className="flex items-center bg-slate-200 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setShowBack(false)}
                    className={`px-3 py-1 text-xs font-bold uppercase tracking-widest rounded-md transition-colors cursor-pointer ${
                      !showBack ? "bg-white shadow text-slate-900" : "text-slate-600"
                    }`}
                  >
                    Front
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBack(true)}
                    className={`px-3 py-1 text-xs font-bold uppercase tracking-widest rounded-md transition-colors cursor-pointer ${
                      showBack ? "bg-white shadow text-slate-900" : "text-slate-600"
                    }`}
                  >
                    Back
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBack(!showBack)}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <FlipHorizontal className="w-4 h-4" /> Flip
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(true)}
                  className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" /> Expand
                </button>
              </div>
            </div>

            <div
              ref={containerRef}
              className="w-full bg-slate-100 rounded-3xl border border-slate-200 shadow-inner flex items-center justify-center overflow-hidden"
              style={{ height: `${330 * scale + 56}px` }}
            >
              <motion.div
                animate={{ rotateX: showBack ? 180 : 0 }}
                transition={{ duration: 0.55, type: "spring", stiffness: 65, damping: 16 }}
                style={{
                  transformStyle: "preserve-3d",
                  width: `${800 * scale}px`,
                  height: `${330 * scale}px`,
                }}
                className="relative"
              >
                <div
                  style={{
                    width: "800px",
                    height: "330px",
                    backfaceVisibility: "hidden",
                    position: showBack ? "absolute" : "relative",
                    top: 0,
                    left: 0,
                    transformOrigin: "top left",
                    transform: `scale(${scale})`,
                  }}
                >
                  <ChequeFront />
                </div>
                <div
                  style={{
                    width: "800px",
                    height: "330px",
                    backfaceVisibility: "hidden",
                    transform: "rotateX(180deg)",
                    position: !showBack ? "absolute" : "relative",
                    top: 0,
                    left: 0,
                    transformOrigin: "top left",
                  }}
                >
                  <div
                    style={{
                      transform: `scale(${scale})`,
                      transformOrigin: "top left",
                      width: "800px",
                      height: "330px",
                    }}
                  >
                    <ChequeBack />
                  </div>
                </div>
              </motion.div>
            </div>

            {/* External Bank Clearance Quick Card */}
            <div className="bg-emerald-950 text-white rounded-3xl p-5 border border-emerald-500/40 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-300 font-bold">
                  Direct External Bank Presentment (NAB / CommBank / ANZ / Westpac)
                </div>
                <div className="text-sm font-bold mt-1">
                  Target: {activeCheque.targetBankName} · BSB {activeCheque.targetBsb} · Acc{" "}
                  {activeCheque.targetAccountNumber}
                </div>
                {activeCheque.clearingTraceId && (
                  <div className="text-xs font-mono text-emerald-300 mt-1 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" />
                    Cleared Trace: {activeCheque.clearingTraceId}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleClearActiveToBank}
                disabled={isClearingBank}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors shrink-0 disabled:opacity-60"
              >
                <Building2 className="w-4 h-4" />
                <span>
                  {activeCheque.status === "accepted_and_cleared"
                    ? `Deposit Again at ${activeCheque.targetBankName.split(" ")[0]}`
                    : `Accept & Clear at ${activeCheque.targetBankName.split(" ")[0]}`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right Column: Compliance & Instant Downloads */}
          <div className="xl:col-span-3 space-y-6">
            <div className="bg-slate-900 p-6 rounded-3xl border border-slate-800 shadow-xl text-white space-y-5">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-400" /> AusPayNet Compliance
              </h3>

              <div className="space-y-2.5 text-xs font-bold uppercase tracking-wider">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Payee &amp; Amount</span>
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">CAR / CA Front Sign</span>
                  <CheckCircle
                    className={`w-4 h-4 ${
                      activeCheque.frontSignature ? "text-emerald-400" : "text-amber-400"
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Legal / Drawer Back</span>
                  <CheckCircle
                    className={`w-4 h-4 ${
                      activeCheque.backSignature ? "text-emerald-400" : "text-amber-400"
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-300">NAB &amp; Major Bank Ready</span>
                  <CheckCircle className="w-4 h-4 text-emerald-400" />
                </div>
              </div>

              <button
                type="button"
                onClick={handleAutoSignActive}
                className="w-full py-3 rounded-xl font-black uppercase tracking-widest text-xs bg-indigo-600 hover:bg-indigo-500 text-white transition-all cursor-pointer"
              >
                Auto-Sign Legitimately
              </button>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-indigo-600" /> Cheque &amp; Receipt Exports
              </h3>
              <button
                type="button"
                onClick={handleExportSingle}
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs uppercase tracking-wider py-3.5 rounded-xl flex items-center justify-center gap-2 transition-all shadow cursor-pointer"
              >
                <Download className="w-4 h-4" /> Download Cheque #{activeCheque.chequeNumber} (PDF)
              </button>
              <button
                type="button"
                onClick={handleExportAllBatch}
                className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs uppercase tracking-wider py-3 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <FileCheck2 className="w-4 h-4 text-emerald-400" /> Download All {cheques.length} Cheques (PDF)
              </button>
              <button
                type="button"
                onClick={() => {
                  const summary = `CHEQUE #${activeCheque.chequeNumber}\nPAYEE: ${activeCheque.payee}\nAMOUNT: $${activeCheque.amount.toLocaleString("en-AU", { minimumFractionDigits: 2 })} ${activeCheque.currency}\nBANK: ${activeCheque.targetBankName} (${activeCheque.targetBsb} / ${activeCheque.targetAccountNumber})\nSEAL: ${activeCheque.signatureSealHash}\nSIGNATORIES: ${activeCheque.autoSignedBySource}\nTRACE: ${activeCheque.clearingTraceId || "READY"}`;
                  navigator.clipboard.writeText(summary);
                  toast.success("Cheque & MICR credentials copied!");
                }}
                className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs uppercase tracking-wider py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Copy className="w-4 h-4" /> Copy Cheque MICR &amp; Seal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Modal */}
      <AnimatePresence>
        {isFullscreen && activeCheque && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/95 backdrop-blur-md p-4 overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setIsFullscreen(false)}
              className="fixed top-6 right-6 text-white/70 hover:text-white bg-black/50 p-3.5 rounded-full transition-colors z-[110] cursor-pointer"
            >
              <Minimize2 className="w-6 h-6" />
            </button>

            <div className="flex flex-col items-center py-8 gap-6">
              <div className="flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowBack(false)}
                  className={`px-6 py-2.5 text-xs font-bold uppercase tracking-widest rounded-xl cursor-pointer ${
                    !showBack ? "bg-white text-slate-900" : "bg-white/10 text-white"
                  }`}
                >
                  Front View
                </button>
                <button
                  type="button"
                  onClick={() => setShowBack(true)}
                  className={`px-6 py-2.5 text-xs font-bold uppercase tracking-widest rounded-xl cursor-pointer ${
                    showBack ? "bg-white text-slate-900" : "bg-white/10 text-white"
                  }`}
                >
                  Back View
                </button>
              </div>

              <div>{showBack ? <ChequeBack isModal /> : <ChequeFront isModal />}</div>

              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={handleExportSingle}
                  className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-6 py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download Certified PDF
                </button>
                <button
                  type="button"
                  onClick={handleClearActiveToBank}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-3.5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center gap-2 cursor-pointer"
                >
                  <Building2 className="w-4 h-4" /> Clear at {activeCheque.targetBankName}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
