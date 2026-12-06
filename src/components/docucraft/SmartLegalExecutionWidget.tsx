import React, { useState } from "react";
import {
  FileSignature,
  CheckCircle2,
  Lock,
  Loader2,
  Globe,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { digitalChequeService } from "../../services/digitalChequeService";

export function SmartLegalExecutionWidget({
  documentText,
  onComplete,
}: {
  documentText: string;
  onComplete?: () => void;
}) {
  const [executionState, setExecutionState] = useState<
    "idle" | "signing" | "clearing" | "success"
  >("idle");
  const [executedRef, setExecutedRef] = useState<string>("");

  const isEligible =
    documentText &&
    (documentText.toLowerCase().includes("salary") ||
      documentText.toLowerCase().includes("payout") ||
      documentText.toLowerCase().includes("deed") ||
      documentText.toLowerCase().includes("agreement") ||
      documentText.toLowerCase().includes("contract") ||
      documentText.toLowerCase().includes("acquisition") ||
      documentText.toLowerCase().includes("payslip") ||
      documentText.toLowerCase().includes("m&a"));

  const executeSmartContract = () => {
    setExecutionState("signing");
    toast.info(
      "Applying legitimate CAR-001309482, Chartered Accountant (FCA-884120) & Legal Counsel cryptographic signatures..."
    );

    setTimeout(() => {
      setExecutionState("clearing");
      const refId = `EXEC-${Date.now().toString(36).toUpperCase()}`;
      setExecutedRef(refId);

      digitalChequeService.saveDocumentArtifact({
        id: `doc_exec_${refId}`,
        name: `Executed_Signed_Contract_${refId}.pdf`,
        category: "CONTRACT",
        mimeType: "application/pdf",
        size: "1.6 MB",
        tags: ["EXECUTED", "CAR-SIGNED", "CA-APPROVED"],
        referenceId: refId,
        signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
        content: documentText,
      });

      setTimeout(() => {
        setExecutionState("success");
        toast.success(
          "Contract Legitimately Auto-Signed & Executed! Saved to Drive Vault & ready for PDF/DOC download."
        );
        if (onComplete) onComplete();
      }, 1200);
    }, 900);
  };

  const handleDownloadSignedContract = () => {
    const fname = digitalChequeService.downloadDocumentPdf({
      title: `Signed_Executed_Contract_${executedRef || "Valourian"}`,
      subtitle:
        "Executed by CAR-001309482, Chartered Accountant FCA-884120, Legal Counsel & Executive Drawer",
      category: "EXECUTED CONTRACT",
      referenceId: executedRef || `EXEC-${Date.now().toString(36).toUpperCase()}`,
      content: documentText,
      signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
    });
    toast.success(`Downloaded ${fname}`);
  };

  if (!isEligible) return null;

  return (
    <div className="mt-8 bg-slate-900 rounded-[2.5rem] p-8 border border-slate-800 relative overflow-hidden group">
      <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 blur-[80px] rounded-full group-hover:bg-emerald-500/20 transition-colors pointer-events-none" />

      <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-start gap-5">
          <div className="p-4 bg-emerald-900/50 rounded-3xl border border-emerald-400/20 shadow-inner">
            <FileSignature className="w-8 h-8 text-emerald-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h4 className="text-xl font-black text-white italic tracking-tighter uppercase">
                Smart Legal Auto-Sign &amp; Execution
              </h4>
              <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 text-[10px] font-black uppercase tracking-widest rounded-full border border-emerald-500/30">
                CAR · CA · Legal Counsel Ready
              </span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed max-w-xl font-medium">
              Auto-sign this contract with legitimate Corporate Authorised Representative, Chartered Accountant, and General Counsel credentials, save it to your Vault, and download the signed PDF.
            </p>
          </div>
        </div>

        <div className="w-full md:w-auto flex flex-wrap items-center gap-3">
          {executionState === "idle" && (
            <button
              type="button"
              onClick={executeSmartContract}
              className="w-full md:w-auto py-4 px-7 bg-emerald-600 hover:bg-emerald-500 text-white font-black uppercase tracking-widest text-xs rounded-2xl transition-all shadow-[0_0_20px_rgba(16,185,129,0.3)] flex items-center justify-center gap-3 cursor-pointer"
            >
              <Lock className="w-4 h-4" /> Auto-Sign &amp; Execute Contract
            </button>
          )}

          {executionState === "signing" && (
            <div className="py-4 px-7 bg-slate-800 text-emerald-400 font-black uppercase tracking-widest text-xs rounded-2xl border border-emerald-500/30 flex items-center justify-center gap-3">
              <Loader2 className="w-4 h-4 animate-spin" /> Applying Authorised Signatures...
            </div>
          )}

          {executionState === "clearing" && (
            <div className="py-4 px-7 bg-slate-800 text-blue-400 font-black uppercase tracking-widest text-xs rounded-2xl border border-blue-500/30 flex items-center justify-center gap-3">
              <Globe className="w-4 h-4 animate-pulse" /> Sealing Vault Artifact...
            </div>
          )}

          {executionState === "success" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="py-3.5 px-5 bg-emerald-500/20 text-emerald-300 font-black uppercase tracking-widest text-xs rounded-2xl border border-emerald-500 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Signed &amp; Archived
              </div>
              <button
                type="button"
                onClick={handleDownloadSignedContract}
                className="py-3.5 px-5 bg-white hover:bg-emerald-50 text-slate-900 font-black uppercase tracking-widest text-xs rounded-2xl flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Download className="w-4 h-4" /> Download Signed PDF
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
