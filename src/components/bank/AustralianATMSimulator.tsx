import React, { useState, useEffect } from "react";
import {
  Building2,
  CreditCard,
  CheckCircle2,
  DollarSign,
  Receipt,
  Printer,
  Sparkles,
  ShieldCheck,
  MapPin,
  ArrowRight,
  Landmark,
  Download,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import {
  playAtmAudio,
  USER_LOCAL_PHONE,
  CBA_ATM_LOCATIONS,
  WESTPAC_ATM_LOCATIONS,
  AtmCashSession,
} from "../../services/atmCashService";
import {
  unifiedBankCardSync,
  UnifiedBankCard,
} from "../../services/unifiedBankCardSync";
import { useGlobalCurrency } from "../../contexts/CurrencyContext";

interface AustralianATMSimulatorProps {
  initialSession?: AtmCashSession | null;
  initialCardId?: string;
  onCashCollected?: (amount: number, bank: string) => void;
}

type BankNetwork = "NAB" | "CBA" | "Westpac" | "ANZ" | "Macquarie";

const BANK_ATMS: Record<
  BankNetwork,
  {
    fullName: string;
    shortLabel: string;
    terminalId: string;
    branchLocation: string;
    badgeColor: string;
    borderClass: string;
  }
> = {
  NAB: {
    fullName: "National Australia Bank (NAB)",
    shortLabel: "NAB ATM & Branch",
    terminalId: "NAB-ATM-082254",
    branchLocation: "NAB 255 George St & Artarmon Plaza Hub",
    badgeColor: "bg-red-600 text-white",
    borderClass: "border-red-600/40",
  },
  CBA: {
    fullName: "Commonwealth Bank of Australia",
    shortLabel: "CommBank ATM & Branch",
    terminalId: "CBA-ATM-8821",
    branchLocation: `${CBA_ATM_LOCATIONS[0].name} · ${CBA_ATM_LOCATIONS[0].address}`,
    badgeColor: "bg-[#ffcc00] text-slate-950",
    borderClass: "border-yellow-500/40",
  },
  Westpac: {
    fullName: "Westpac Banking Corporation",
    shortLabel: "Westpac ATM & Branch",
    terminalId: "WBC-ATM-4902",
    branchLocation: `${WESTPAC_ATM_LOCATIONS[0].name} · ${WESTPAC_ATM_LOCATIONS[0].address}`,
    badgeColor: "bg-rose-600 text-white",
    borderClass: "border-rose-500/40",
  },
  ANZ: {
    fullName: "ANZ Banking Group",
    shortLabel: "ANZ ATM & Branch",
    terminalId: "ANZ-ATM-012280",
    branchLocation: "ANZ Pitt St Mall & Chatswood Concourse",
    badgeColor: "bg-sky-600 text-white",
    borderClass: "border-sky-500/40",
  },
  Macquarie: {
    fullName: "Macquarie Bank & Partner Branches",
    shortLabel: "Macquarie Branch Cash",
    terminalId: "MQG-BR-182512",
    branchLocation: "Macquarie 1 Elizabeth St Martin Place Flagship",
    badgeColor: "bg-slate-200 text-slate-950",
    borderClass: "border-slate-500/40",
  },
};

export function AustralianATMSimulator({
  initialSession,
  initialCardId,
  onCashCollected,
}: AustralianATMSimulatorProps) {
  const { formatConverted } = useGlobalCurrency();
  const [cards, setCards] = useState<UnifiedBankCard[]>(() =>
    unifiedBankCardSync.getCards()
  );
  const [selectedCardId, setSelectedCardId] = useState<string>(
    () =>
      initialCardId ||
      unifiedBankCardSync.getActivePaymentCardId() ||
      cards[0]?.id ||
      ""
  );
  const [channel, setChannel] = useState<"atm" | "bank_branch">("atm");
  const [withdrawalMethod, setWithdrawalMethod] = useState<"card" | "cardless">(
    initialSession ? "cardless" : "card"
  );
  const [bankMode, setBankMode] = useState<BankNetwork>(
    initialSession?.type === "westpac_emergency"
      ? "Westpac"
      : initialSession?.type === "cba_cardless"
      ? "CBA"
      : "NAB"
  );

  const [screenState, setScreenState] = useState<
    "welcome" | "enter_code" | "enter_pin" | "processing" | "dispensing" | "collected"
  >("welcome");
  const [inputCode, setInputCode] = useState("");
  const [inputPin, setInputPin] = useState("");
  const [customAmount, setCustomAmount] = useState<string>(
    String(initialSession?.amount || 1000)
  );
  const [dispensedAmount, setDispensedAmount] = useState<number>(
    initialSession?.amount || 1000
  );
  const [lastWithdrawalResult, setLastWithdrawalResult] = useState<{
    cashbackEarned: number;
    pointsEarned: number;
    authCode: string;
    cardLast4: string;
    cardName: string;
  } | null>(null);
  const [dispensedNotes, setDispensedNotes] = useState<{
    fifty: number;
    hundred: number;
  }>({ fifty: 0, hundred: 10 });
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  useEffect(() => {
    const unsub = unifiedBankCardSync.subscribe((next) => setCards(next));
    return unsub;
  }, []);

  useEffect(() => {
    if (initialCardId) {
      setSelectedCardId(initialCardId);
      setWithdrawalMethod("card");
    }
  }, [initialCardId]);

  const selectedCard =
    cards.find((c) => c.id === selectedCardId) || cards[0];
  const bankMeta = BANK_ATMS[bankMode];
  const isCBA = bankMode === "CBA";

  const handleKeypadPress = (val: string) => {
    playAtmAudio("keypad");
    if (screenState === "enter_code") {
      const maxLen = isCBA ? 8 : 6;
      if (inputCode.replace(/\s/g, "").length < maxLen) {
        setInputCode((prev) => prev + val);
      }
    } else if (screenState === "enter_pin") {
      if (inputPin.length < 4) {
        setInputPin((prev) => prev + val);
      }
    }
  };

  const handleKeypadBackspace = () => {
    playAtmAudio("beep");
    if (screenState === "enter_code") setInputCode((prev) => prev.slice(0, -1));
    if (screenState === "enter_pin") setInputPin((prev) => prev.slice(0, -1));
  };

  const handleKeypadClear = () => {
    playAtmAudio("beep");
    if (screenState === "enter_code") setInputCode("");
    if (screenState === "enter_pin") setInputPin("");
  };

  const handleQuickFill = (session: AtmCashSession) => {
    playAtmAudio("beep");
    setWithdrawalMethod("cardless");
    if (session.type === "cba_cardless") {
      setBankMode("CBA");
      setInputCode(session.cbaClaimCode?.replace(/\s/g, "") || "84921029");
      setInputPin(session.cbaPin || "4912");
      setDispensedAmount(session.amount);
      setCustomAmount(String(session.amount));
      setScreenState("enter_code");
      toast.info("CommBank Cardless Cash Code loaded.");
    } else if (session.type === "westpac_emergency") {
      setBankMode("Westpac");
      setInputCode(session.westpacCode?.replace(/\s/g, "") || "682914");
      setDispensedAmount(session.amount);
      setCustomAmount(String(session.amount));
      setScreenState("enter_code");
      toast.info("Westpac Emergency Cash Code loaded.");
    }
  };

  const executeCardCashWithdrawal = (overrideAmount?: number) => {
    const amt = Math.round(Number(overrideAmount ?? customAmount) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Please enter a valid cash amount.");
      return;
    }
    if (!selectedCard) {
      toast.error("Select a bank card first.");
      return;
    }

    setDispensedAmount(amt);
    setScreenState("processing");
    playAtmAudio("counting");

    setTimeout(() => {
      const res = unifiedBankCardSync.withdrawCashFromCard(selectedCard.id, {
        amountAUD: amt,
        bankName: bankMeta.fullName,
        channel,
        location: bankMeta.branchLocation,
      });

      if (!res.success) {
        setScreenState("welcome");
        toast.error(res.error || "Cash withdrawal declined.");
        return;
      }

      setLastWithdrawalResult({
        cashbackEarned: res.cashbackEarned,
        pointsEarned: res.pointsEarned,
        authCode: res.authCode,
        cardLast4: res.card.last4,
        cardName: res.card.name,
      });

      const cappedVisualAmt = Math.min(amt, 2000);
      const hundreds = Math.max(1, Math.floor(cappedVisualAmt / 100));
      const fifties = cappedVisualAmt % 100 >= 50 ? 1 : 0;
      setDispensedNotes({ hundred: Math.min(hundreds, 10), fifty: fifties });

      playAtmAudio("dispense");
      setScreenState("dispensing");
      toast.success(
        `${channel === "bank_branch" ? "Branch Teller Cash Ready" : "ATM Dispensed"}: ${formatConverted(amt)} ($0 Fee · +${formatConverted(res.cashbackEarned)} Cashback!)`
      );
    }, 900);
  };

  const handleCodeSubmit = () => {
    const cleanCode = inputCode.replace(/\s/g, "");
    const requiredLen = isCBA ? 8 : 6;
    if (cleanCode.length < requiredLen) {
      toast.error(`Enter full ${requiredLen}-digit code.`);
      return;
    }
    playAtmAudio("beep");
    if (isCBA) {
      setScreenState("enter_pin");
    } else {
      executeDispenseCardless();
    }
  };

  const handlePinSubmit = () => {
    if (inputPin.length < 4) {
      toast.error("Enter 4-digit PIN.");
      return;
    }
    if (withdrawalMethod === "card") {
      executeCardCashWithdrawal();
    } else {
      executeDispenseCardless();
    }
  };

  const executeDispenseCardless = () => {
    setScreenState("processing");
    playAtmAudio("counting");
    setTimeout(() => {
      const amt = dispensedAmount || 200;
      const hundreds = Math.min(10, Math.floor(amt / 100));
      const fifties = Math.floor((amt % 100) / 50);
      setDispensedNotes({ hundred: hundreds, fifty: fifties > 0 ? fifties : hundreds === 0 ? 1 : 0 });
      playAtmAudio("dispense");
      setScreenState("dispensing");
      toast.success(`Cash Dispensed: $${amt} AUD!`);
    }, 1000);
  };

  const handleTakeCash = () => {
    playAtmAudio("success");
    setScreenState("collected");
    if (onCashCollected) {
      onCashCollected(dispensedAmount, bankMode);
    }
    toast.success(
      `Collected ${formatConverted(dispensedAmount)} cash cleanly with $0 ATM/Branch fee.`
    );
  };

  const handleResetAtm = () => {
    playAtmAudio("beep");
    setScreenState("welcome");
    setInputCode("");
    setInputPin("");
  };

  const handleDownloadReceiptPdf = () => {
    const doc = new jsPDF({ unit: "mm", format: "a5" });
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 148, 28, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text(bankMeta.fullName.toUpperCase(), 12, 12);
    doc.setFont("courier", "bold");
    doc.setFontSize(8);
    doc.setTextColor(110, 231, 183);
    doc.text(
      `${channel === "bank_branch" ? "BANK TELLER CASH RECEIPT" : "ATM CASH DISPENSE RECEIPT"} · ZERO FEE`,
      12,
      20
    );

    doc.setTextColor(15, 23, 42);
    doc.setFont("courier", "normal");
    doc.setFontSize(9.5);
    const lines = [
      `DATE / TIME:   ${new Date().toLocaleString("en-AU")}`,
      `TERMINAL / BR: ${bankMeta.terminalId}`,
      `LOCATION:      ${bankMeta.branchLocation.slice(0, 44)}`,
      `CARDHOLDER:    MR ASIM ARYAL (${USER_LOCAL_PHONE})`,
      `BANK CARD:     ${lastWithdrawalResult?.cardName || selectedCard?.name || "Valourian Card"}`,
      `CARD LAST 4:   •••• ${lastWithdrawalResult?.cardLast4 || selectedCard?.last4 || "7712"}`,
      `AUTH CODE:     ${lastWithdrawalResult?.authCode || `CASH-${bankMode}`}`,
      `---------------------------------------------------`,
      `CASH DISPENSED: $${dispensedAmount.toLocaleString("en-AU", { minimumFractionDigits: 2 })} AUD`,
      `ATM / TELLER FEE: $0.00 AUD (100% REBATE ACTIVE)`,
      `CASHBACK BONUS:   +$${(lastWithdrawalResult?.cashbackEarned || dispensedAmount * 0.055).toLocaleString("en-AU", { minimumFractionDigits: 2 })} AUD`,
      `POINTS CREDITED:  +${(lastWithdrawalResult?.pointsEarned || Math.floor(dispensedAmount * 2)).toLocaleString()} PTS`,
    ];
    let y = 42;
    for (const l of lines) {
      doc.text(l, 12, y);
      y += 7;
    }
    doc.save(`Cash-Receipt-${bankMode}-${Date.now()}.pdf`);
    toast.success("Downloaded Cash Withdrawal Receipt PDF.");
  };

  return (
    <div className="space-y-6">
      {/* Bank & Channel Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/95 p-4 rounded-3xl border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["NAB", "CBA", "Westpac", "ANZ", "Macquarie"] as BankNetwork[]).map(
            (b) => (
              <button
                key={b}
                type="button"
                onClick={() => {
                  setBankMode(b);
                  handleResetAtm();
                }}
                className={`px-3.5 py-2 rounded-xl font-black text-xs uppercase tracking-wider transition-all cursor-pointer ${
                  bankMode === b
                    ? BANK_ATMS[b].badgeColor + " shadow-md"
                    : "bg-slate-950 text-slate-400 hover:text-white border border-slate-800"
                }`}
              >
                {b}
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setChannel("atm")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              channel === "atm"
                ? "bg-emerald-500 text-slate-950 font-black"
                : "bg-slate-950 text-slate-300 border border-slate-800"
            }`}
          >
            ATM Machine
          </button>
          <button
            type="button"
            onClick={() => setChannel("bank_branch")}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 ${
              channel === "bank_branch"
                ? "bg-emerald-500 text-slate-950 font-black"
                : "bg-slate-950 text-slate-300 border border-slate-800"
            }`}
          >
            <Landmark className="w-3.5 h-3.5" />
            <span>Bank Branch Cash</span>
          </button>

          {initialSession && (
            <button
              type="button"
              onClick={() => handleQuickFill(initialSession)}
              className="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Use Cash Code (${initialSession.amount})</span>
            </button>
          )}
        </div>
      </div>

      {/* Physical ATM / Bank Branch Counter Chassis */}
      <div
        className={`rounded-[2.5rem] p-6 sm:p-8 border-2 shadow-2xl relative overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 ${bankMeta.borderClass}`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-5 border-b border-slate-800 gap-4">
          <div className="flex items-center gap-4">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm shadow-md ${bankMeta.badgeColor}`}
            >
              {bankMode}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg sm:text-xl font-black text-white">
                  {bankMeta.fullName} —{" "}
                  {channel === "bank_branch"
                    ? "Bank Branch Teller Cash Out"
                    : "24/7 Card & Cardless ATM"}
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded font-black uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                  $0 FEE · +5.5% CASHBACK
                </span>
              </div>
              <p className="text-xs text-slate-400 font-mono flex items-center gap-1.5 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{bankMeta.branchLocation}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWithdrawalMethod("card");
                handleResetAtm();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                withdrawalMethod === "card"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Bank Card Cash Out
            </button>
            <button
              type="button"
              onClick={() => {
                setWithdrawalMethod("cardless");
                handleResetAtm();
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                withdrawalMethod === "cardless"
                  ? "bg-amber-500 text-slate-950 font-black"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Cardless Code
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 my-6 items-start">
          {/* Interactive Touchscreen Display */}
          <div className="lg:col-span-7 bg-slate-950 rounded-3xl p-6 border-2 border-slate-800 shadow-inner flex flex-col justify-between min-h-[420px]">
            <div className="flex justify-between items-center text-xs font-mono text-slate-400 pb-3 border-b border-slate-800">
              <span className="font-bold text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                {withdrawalMethod === "card"
                  ? `Instant ${bankMode} ${channel === "bank_branch" ? "Branch Teller" : "EMV ATM"} Rail`
                  : `${bankMode} Cardless Protocol`}
              </span>
              <span>{bankMeta.terminalId}</span>
            </div>

            <div className="py-5 flex-1 flex flex-col justify-center">
              {screenState === "welcome" && withdrawalMethod === "card" && (
                <div className="space-y-4 text-left">
                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                      Select Any Bank Card to Withdraw Cash From
                    </label>
                    <select
                      value={selectedCard?.id || ""}
                      onChange={(e) => setSelectedCardId(e.target.value)}
                      className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
                    >
                      {cards.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.network} ·••• {c.last4}) —{" "}
                          {formatConverted(c.balance)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-400 mb-1.5">
                      Cash Amount (AUD) — Quick Amounts or Custom
                    </label>
                    <div className="flex flex-wrap gap-2 mb-2.5">
                      {[200, 500, 1000, 5000, 25000].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCustomAmount(String(preset))}
                          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer transition-colors ${
                            Number(customAmount) === preset
                              ? "bg-emerald-500 text-slate-950"
                              : "bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700"
                          }`}
                        >
                          ${preset.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <div className="relative">
                      <DollarSign className="w-4 h-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl pl-9 pr-4 text-sm font-mono font-black text-white focus:outline-none focus:border-emerald-500"
                        placeholder="Enter cash amount"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => executeCardCashWithdrawal()}
                      className="min-h-[46px] px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>
                        {channel === "bank_branch"
                          ? "Collect Over-the-Counter Cash"
                          : "Instant Cash Withdraw ($0 Fee)"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setInputPin(selectedCard?.pin || "4912");
                        setScreenState("enter_pin");
                      }}
                      className="min-h-[46px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs uppercase tracking-wider cursor-pointer"
                    >
                      Verify with Card PIN ({selectedCard?.pin || "4912"})
                    </button>
                  </div>
                </div>
              )}

              {screenState === "welcome" && withdrawalMethod === "cardless" && (
                <div className="space-y-6 text-center">
                  <div>
                    <h4 className="text-2xl font-black text-white uppercase tracking-tight">
                      {bankMode} Cardless &amp; Emergency Cash
                    </h4>
                    <p className="text-xs text-slate-400 mt-2 max-w-md mx-auto">
                      Enter your {isCBA ? "8-digit claim code" : "6-digit pickup code"} dispatched to {USER_LOCAL_PHONE}.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playAtmAudio("beep");
                      setScreenState("enter_code");
                    }}
                    className={`mx-auto px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer ${bankMeta.badgeColor}`}
                  >
                    <span>I Have a Cash Pickup Code</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {screenState === "enter_code" && (
                <div className="space-y-5 text-center">
                  <h4 className="text-lg font-black text-white">
                    {isCBA
                      ? "Enter 8-Digit Cash Code"
                      : "Enter 6-Digit Cash Code"}
                  </h4>
                  <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl py-4 px-6 max-w-xs mx-auto">
                    <span className="font-mono text-3xl font-black tracking-[0.22em] text-emerald-400">
                      {inputCode || "•".repeat(isCBA ? 8 : 6)}
                    </span>
                  </div>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleCodeSubmit}
                      className="px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase cursor-pointer"
                    >
                      Continue
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAtm}
                      className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs uppercase cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {screenState === "enter_pin" && (
                <div className="space-y-5 text-center">
                  <h4 className="text-lg font-black text-white">
                    Enter 4-Digit Card / Cash PIN
                  </h4>
                  <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl py-4 px-6 max-w-xs mx-auto">
                    <span className="font-mono text-3xl font-black tracking-[0.3em] text-yellow-400">
                      {inputPin ? "•".repeat(inputPin.length) : "••••"}
                    </span>
                  </div>
                  <div className="flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={handlePinSubmit}
                      className="px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase cursor-pointer"
                    >
                      Authorize Cash Dispense
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAtm}
                      className="px-4 py-3 rounded-xl bg-slate-800 text-slate-300 font-bold text-xs uppercase cursor-pointer"
                    >
                      Back
                    </button>
                  </div>
                </div>
              )}

              {screenState === "processing" && (
                <div className="space-y-4 text-center">
                  <div className="w-16 h-16 rounded-full border-4 border-emerald-400 border-t-transparent animate-spin mx-auto" />
                  <h4 className="text-xl font-black text-white uppercase">
                    {channel === "bank_branch"
                      ? "Clearing Branch Teller Voucher..."
                      : "Counting Australian Polymer Banknotes..."}
                  </h4>
                  <p className="text-xs text-slate-400 font-mono">
                    {bankMeta.fullName} · Zero-Fee Sovereign Cash Rail
                  </p>
                </div>
              )}

              {screenState === "dispensing" && (
                <div className="space-y-4 text-center">
                  <div className="w-14 h-14 bg-emerald-500/20 border-2 border-emerald-400 rounded-2xl flex items-center justify-center text-emerald-400 mx-auto">
                    <DollarSign className="w-8 h-8" />
                  </div>
                  <h4 className="text-2xl font-black text-emerald-400 uppercase tabular-nums">
                    Ready: {formatConverted(dispensedAmount)}
                  </h4>
                  {lastWithdrawalResult && (
                    <p className="text-xs font-mono text-emerald-200">
                      Fee: $0.00 · Grand Benefit Earned: +
                      {formatConverted(lastWithdrawalResult.cashbackEarned)} Cashback &amp; +
                      {lastWithdrawalResult.pointsEarned.toLocaleString()} pts
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleTakeCash}
                    className="px-8 py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm uppercase tracking-widest shadow-xl cursor-pointer animate-pulse"
                  >
                    Collect Cash ({formatConverted(dispensedAmount)})
                  </button>
                </div>
              )}

              {screenState === "collected" && (
                <div className="space-y-4 text-center">
                  <CheckCircle2 className="w-14 h-14 text-emerald-400 mx-auto" />
                  <div>
                    <h4 className="text-2xl font-black text-white uppercase">
                      Cash Collected
                    </h4>
                    <p className="text-xs text-slate-300 mt-1">
                      {formatConverted(dispensedAmount)} dispensed via {bankMeta.fullName} with $0.00 fee.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleDownloadReceiptPdf}
                      className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Receipt PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReceiptModal(true)}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs uppercase flex items-center gap-1.5 cursor-pointer"
                    >
                      <Receipt className="w-4 h-4 text-emerald-400" />
                      <span>View Slip</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetAtm}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase cursor-pointer"
                    >
                      New Withdrawal
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-[10px] font-mono text-slate-500">
              <span>Zero-Fee Worldwide Cash Shield Active</span>
              <span>Card: •••• {selectedCard?.last4 || "7712"}</span>
            </div>
          </div>

          {/* Right Column: Keypad & Polymer Banknotes Dispenser */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-slate-900/90 rounded-3xl p-5 border-2 border-slate-700 shadow-xl space-y-3">
              <div className="text-center pb-2 border-b border-slate-800">
                <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-bold">
                  ATM Tactile PIN &amp; Code Pad
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => handleKeypadPress(num)}
                    className="h-12 rounded-xl bg-gradient-to-b from-slate-700 to-slate-800 hover:from-slate-600 text-white font-black text-lg border border-slate-600 cursor-pointer font-mono"
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleKeypadClear}
                  className="h-12 rounded-xl bg-amber-700/80 hover:bg-amber-600 text-white font-black text-xs uppercase cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => handleKeypadPress("0")}
                  className="h-12 rounded-xl bg-gradient-to-b from-slate-700 to-slate-800 hover:from-slate-600 text-white font-black text-lg border border-slate-600 cursor-pointer font-mono"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleKeypadBackspace}
                  className="h-12 rounded-xl bg-red-700/80 hover:bg-red-600 text-white font-black text-xs uppercase cursor-pointer"
                >
                  Back
                </button>
              </div>
              <button
                type="button"
                onClick={
                  screenState === "enter_pin"
                    ? handlePinSubmit
                    : screenState === "enter_code"
                    ? handleCodeSubmit
                    : () => executeCardCashWithdrawal()
                }
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs uppercase tracking-widest cursor-pointer"
              >
                ENTER / WITHDRAW CASH
              </button>
            </div>

            <div className="bg-slate-950 rounded-3xl p-5 border-2 border-slate-800 text-center space-y-3">
              <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 font-bold block">
                Cash Dispenser Slot (AUD Polymer Banknotes)
              </span>
              <div className="w-full h-16 bg-slate-900 border-4 border-slate-800 rounded-2xl relative overflow-hidden flex items-center justify-center">
                {screenState === "dispensing" ? (
                  <motion.div
                    initial={{ y: 40, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="flex -space-x-10 cursor-pointer"
                    onClick={handleTakeCash}
                  >
                    {Array.from({ length: dispensedNotes.hundred }).map((_, i) => (
                      <div
                        key={`note-100-${i}`}
                        className="w-28 h-14 bg-emerald-600 border border-emerald-400 rounded-lg shadow-xl text-white p-1.5 flex flex-col justify-between font-mono text-[9px]"
                      >
                        <div className="flex justify-between font-bold">
                          <span>AUS</span>
                          <span>$100</span>
                        </div>
                        <div className="text-right font-black text-yellow-300">AUD 100</div>
                      </div>
                    ))}
                    {Array.from({ length: dispensedNotes.fifty }).map((_, i) => (
                      <div
                        key={`note-50-${i}`}
                        className="w-28 h-14 bg-amber-500 border border-amber-300 rounded-lg shadow-xl text-slate-950 p-1.5 flex flex-col justify-between font-mono text-[9px]"
                      >
                        <div className="flex justify-between font-bold">
                          <span>AUS</span>
                          <span>$50</span>
                        </div>
                        <div className="text-right font-black">AUD 50</div>
                      </div>
                    ))}
                  </motion.div>
                ) : (
                  <div className="w-44 h-2 bg-slate-800 rounded-full" />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Receipt Modal */}
      <AnimatePresence>
        {showReceiptModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="bg-white rounded-3xl p-6 max-w-sm w-full text-slate-900 shadow-2xl font-mono text-xs space-y-4 border-2 border-slate-300"
            >
              <div className="text-center border-b-2 border-dashed border-slate-300 pb-3">
                <h4 className="font-black text-sm font-sans">{bankMeta.fullName}</h4>
                <p className="text-[10px] text-slate-500">{bankMeta.terminalId}</p>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span>CHANNEL:</span>
                  <span className="font-bold">
                    {channel === "bank_branch" ? "BRANCH TELLER" : "ATM"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>CARD:</span>
                  <span className="font-bold">
                    •••• {lastWithdrawalResult?.cardLast4 || selectedCard?.last4}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>DISPENSED:</span>
                  <span className="font-black">${dispensedAmount.toLocaleString("en-AU")}.00 AUD</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>ATM / TELLER FEE:</span>
                  <span>$0.00 (WAIVED)</span>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadReceiptPdf}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs cursor-pointer"
                >
                  Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    window.print();
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setShowReceiptModal(false)}
                  className="px-3 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
