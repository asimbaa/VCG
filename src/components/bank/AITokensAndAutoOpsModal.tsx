import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { AITokensAndAutoOpsHub } from "./AITokensAndAutoOpsHub";

interface AITokensAndAutoOpsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AITokensAndAutoOpsModal({ isOpen, onClose }: AITokensAndAutoOpsModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 12 }}
            className="relative w-full max-w-6xl max-h-[92dvh] overflow-y-auto bg-slate-950 border border-emerald-500/30 rounded-3xl p-4 sm:p-6 shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              className="sticky top-2 float-right z-20 p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 cursor-pointer transition-colors"
              aria-label="Close AI Tokens and Auto-Ops Hub"
            >
              <X className="w-5 h-5" />
            </button>
            <AITokensAndAutoOpsHub />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
