import React, { useState, useEffect } from "react";
import {
  HardDrive,
  FileText,
  Download,
  ExternalLink,
  RefreshCw,
  X,
  ShieldCheck,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  digitalChequeService,
  SavedDocuCraftItem,
  LEGITIMATE_SIGNATORIES,
} from "../../services/digitalChequeService";

export function DriveIntegration() {
  const [files, setFiles] = useState<SavedDocuCraftItem[]>(() =>
    digitalChequeService.getSavedDocuments()
  );
  const [refreshing, setRefreshing] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<SavedDocuCraftItem | null>(null);

  useEffect(() => {
    const unsub = digitalChequeService.subscribe(() => {
      setFiles(digitalChequeService.getSavedDocuments());
    });
    return unsub;
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setFiles(digitalChequeService.getSavedDocuments());
      setRefreshing(false);
      toast.success("Synchronized Sovereign Document & Cheque Vault.");
    }, 350);
  };

  const handleDownloadPdf = (file: SavedDocuCraftItem) => {
    if (file.chequeId) {
      const chq = digitalChequeService.getChequeById(file.chequeId);
      if (chq) {
        const fname = digitalChequeService.downloadSingleChequePdf(chq);
        toast.success(`Downloaded Certified Cheque PDF (${fname}).`);
        return;
      }
    }
    const fname = digitalChequeService.downloadDocumentPdf({
      title: file.name,
      subtitle: `Verified Sovereign ${file.category} · Ref ${file.referenceId}`,
      category: file.category,
      referenceId: file.referenceId,
      content: file.content,
      signatoryIds: file.signatoryIds,
    });
    toast.success(`Downloaded ${fname}`);
  };

  const handleDownloadWord = (file: SavedDocuCraftItem) => {
    const fname = digitalChequeService.downloadFormattedFile(
      file.name,
      file.content,
      "doc"
    );
    toast.success(`Downloaded ${fname}`);
  };

  const handleDownloadAllVaultDocs = () => {
    const cheques = digitalChequeService.getCheques();
    if (cheques.length > 0) {
      digitalChequeService.downloadAllChequesPdf(cheques);
    }
    const contracts = files.filter((f) => f.category === "CONTRACT" || f.category === "PAYSLIP");
    if (contracts.length > 0) {
      const bundleContent = contracts
        .map((c) => `${c.name} [${c.referenceId}]\n\n${c.content}`)
        .join("\n\n================================================================\n\n");
      digitalChequeService.downloadDocumentPdf({
        title: "Valourian_Executed_Contracts_&_Payslips_Pack",
        subtitle: `${contracts.length} Signed Executive Instruments`,
        category: "CONTRACT PACK",
        referenceId: `PACK-${Date.now().toString(36).toUpperCase()}`,
        content: bundleContent,
        signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
      });
    }
    toast.success("Downloaded Cheque Batch PDF & Executed Contracts Bundle PDF!");
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-[2rem] p-6 sm:p-8 shadow-2xl relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[400px] h-[400px] bg-blue-500/10 blur-[100px] rounded-full pointer-events-none" />

      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 relative z-10">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-blue-500/20 rounded-2xl flex items-center justify-center border border-blue-500/30">
            <HardDrive className="w-6 h-6 text-blue-400" />
          </div>
          <div>
            <h2 className="text-xl font-black text-white uppercase tracking-wider">
              Contracts, Cheques &amp; Documents Vault
            </h2>
            <p className="text-slate-400 text-xs mt-1 font-bold">
              {files.length} Signed &amp; Downloadable Instruments Ready (PDF · Word .doc)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadAllVaultDocs}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download All Packs</span>
          </button>
          <button
            type="button"
            onClick={handleRefresh}
            className="bg-slate-800 hover:bg-slate-700 text-white p-3 rounded-xl transition-colors border border-slate-700 cursor-pointer"
            title="Refresh Document Vault"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="relative z-10 grid gap-3">
        <AnimatePresence>
          {files.map((file, idx) => (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(idx * 0.03, 0.25) }}
              key={`drive-file-${file.id}-${idx}`}
              onClick={() => setPreviewDoc(file)}
              className="bg-slate-950/60 border border-slate-800 hover:border-blue-500/50 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 group transition-all cursor-pointer hover:bg-slate-900"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-10 h-10 bg-slate-800 rounded-xl flex items-center justify-center group-hover:bg-blue-500/20 group-hover:text-blue-400 transition-colors shrink-0">
                  <FileText className="w-5 h-5 text-slate-400 group-hover:text-blue-400" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-white mb-0.5 truncate">
                    {file.name}
                  </h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[10px] text-slate-400 uppercase tracking-wider font-mono">
                      {file.size} · {file.referenceId}
                    </p>
                    {file.tags.map((tag, tIdx) => (
                      <span
                        key={`drive-tag-${tag}-${tIdx}`}
                        className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/30"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div
                className="flex items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(file)}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download Certified PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadWord(file)}
                  className="px-2.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                  title="Download Word-Compatible (.doc)"
                >
                  .DOC
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(file)}
                  className="p-2 bg-slate-800 hover:bg-emerald-600 text-white rounded-lg transition-colors cursor-pointer"
                  title="Inspect & Verify Document"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Document Reader & Verified Signatures Modal */}
      <AnimatePresence>
        {previewDoc && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md">
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="bg-white text-slate-900 rounded-3xl max-w-2xl w-full max-h-[88dvh] overflow-y-auto p-6 sm:p-8 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-700 font-black">
                    {previewDoc.category} · REF {previewDoc.referenceId}
                  </div>
                  <h3 className="text-lg font-black text-slate-900 mt-1 break-all">
                    {previewDoc.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 whitespace-pre-wrap font-serif text-sm text-slate-800 leading-relaxed">
                {previewDoc.content}
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-800">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Authorised Signatories Attached</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {LEGITIMATE_SIGNATORIES.map((sig) => (
                    <div
                      key={sig.id}
                      className="bg-white border border-emerald-200 rounded-xl px-3 py-2"
                    >
                      <div className="font-bold text-slate-900">{sig.name}</div>
                      <div className="text-[10px] text-slate-500">{sig.title}</div>
                      <div className="text-[10px] font-mono text-emerald-700 font-bold">
                        /s/ Verified · {sig.credentialId}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleDownloadWord(previewDoc)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs cursor-pointer"
                >
                  Download Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(previewDoc)}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Download Signed PDF
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
