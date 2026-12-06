import React from "react";
import { X, Landmark } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { AustralianATMSimulator } from "./AustralianATMSimulator";

interface CardCashWithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCardId?: string;
}

export const CardCashWithdrawalModal: React.FC<CardCashWithdrawalModalProps> = ({
  isOpen,
  onClose,
  initialCardId,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-950 border border-emerald-500/40 rounded-3xl w-full max-w-5xl max-h-[92dvh] overflow-y-auto p-5 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/35 flex items-center justify-center text-emerald-400">
                  <Landmark className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-white">
                    ATM &amp; Bank Branch Cash Withdrawal Terminal
                  </h2>
                  <p className="text-xs text-slate-400">
                    Withdraw physical cash from any Bank Card via NAB, CommBank, Westpac, ANZ, or Macquarie ATMs &amp; Branches with $0 fees and 5.5%+ Cashback.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                aria-label="Close Cash Withdrawal Terminal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <AustralianATMSimulator initialCardId={initialCardId} />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
