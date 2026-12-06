import React, { useState, useEffect } from "react";
import {
  X,
  Send,
  Download,
  Copy,
  CheckCircle2,
  CreditCard,
  Landmark,
  Zap,
  QrCode,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Share2,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import toast from "react-hot-toast";
import { useGlobalCurrency } from "../../contexts/CurrencyContext";
import {
  unifiedBankCardSync,
  UnifiedBankCard,
  TARGET_LINK_EMAIL,
  TARGET_LINK_HOLDER,
  TARGET_USER_PHONE_DOMESTIC,
} from "../../services/unifiedBankCardSync";
import {
  externalBankService,
  ExternalBankAccount,
} from "../../services/externalBankService";
import {
  continuousSyncService,
  IncomingSettlementRecord,
} from "../../services/continuousSyncService";

interface SendAndReceiveFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: "send" | "receive";
  initialCardId?: string;
}

export const SendAndReceiveFundsModal: React.FC<SendAndReceiveFundsModalProps> = ({
  isOpen,
  onClose,
  initialTab = "send",
  initialCardId,
}) => {
  const { formatConverted: format } = useGlobalCurrency();
  const [tab, setTab] = useState<"send" | "receive">(initialTab);
  const [cards, setCards] = useState<UnifiedBankCard[]>(() =>
    unifiedBankCardSync.getCards()
  );
  const [bankAccounts, setBankAccounts] = useState<ExternalBankAccount[]>(() =>
    externalBankService.getAccounts()
  );
  const [incomingLog, setIncomingLog] = useState<IncomingSettlementRecord[]>(() =>
    continuousSyncService.getSnapshot().incomingSettlements
  );

  // Send state
  const [sendSourceType, setSendSourceType] = useState<"card" | "rewards">("card");
  const [sendCardId, setSendCardId] = useState<string>(
    initialCardId || unifiedBankCardSync.getActivePaymentCardId()
  );
  const [sendDestType, setSendDestType] = useState<"personal_bank" | "payid" | "card">("personal_bank");
  const [sendBankId, setSendBankId] = useState<string>("");
  const [sendDestCardId, setSendDestCardId] = useState<string>("");
  const [sendPayIdTarget, setSendPayIdTarget] = useState<string>("0401044335");
  const [sendAmount, setSendAmount] = useState<string>("2500");
  const [sendReference, setSendReference] = useState<string>("Instant Settlement");
  const [isSending, setIsSending] = useState(false);

  // Receive state
  const [receiveDestType, setReceiveDestType] = useState<"virtual_card" | "external_bank">("virtual_card");
  const [receiveCardId, setReceiveCardId] = useState<string>(
    initialCardId || unifiedBankCardSync.getActivePaymentCardId()
  );
  const [receiveBankId, setReceiveBankId] = useState<string>("");
  const [receiveAmount, setReceiveAmount] = useState<string>("10000");
  const [senderName, setSenderName] = useState<string>("Client / Counterparty PayID");
  const [receiveReference, setReceiveReference] = useState<string>("Invoice / Instant Deposit");
  const [isReceiving, setIsReceiving] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialCardId) {
      setSendCardId(initialCardId);
      setReceiveCardId(initialCardId);
    }
  }, [initialCardId]);

  useEffect(() => {
    const unsubCards = unifiedBankCardSync.subscribe((next) => {
      setCards(next);
      if (next.length > 0) {
        setSendCardId((prev) => prev || next[0].id);
        setSendDestCardId((prev) => prev || (next[1]?.id || next[0].id));
        setReceiveCardId((prev) => prev || next[0].id);
      }
    });
    const unsubBanks = externalBankService.subscribe((accs) => {
      setBankAccounts(accs);
      if (accs.length > 0) {
        setSendBankId((prev) => prev || accs[0].id);
        setReceiveBankId((prev) => prev || accs[0].id);
      }
    });
    const unsubSync = continuousSyncService.subscribe((snap) => {
      setIncomingLog(snap.incomingSettlements);
    });
    return () => {
      unsubCards();
      unsubBanks();
      unsubSync();
    };
  }, []);

  if (!isOpen) return null;

  const reapable = unifiedBankCardSync.getTotalReapableRewards();
  const activeSendCard = cards.find((c) => c.id === sendCardId) || cards[0];
  const activeReceiveCard = cards.find((c) => c.id === receiveCardId) || cards[0];
  const activeReceiveBank =
    bankAccounts.find((b) => b.id === receiveBankId) || bankAccounts[0];

  const receivePayIdDisplay =
    receiveDestType === "virtual_card"
      ? activeReceiveCard?.payId || TARGET_LINK_EMAIL
      : activeReceiveBank?.payId || TARGET_USER_PHONE_DOMESTIC;
  const receiveBsbDisplay =
    receiveDestType === "virtual_card"
      ? activeReceiveCard?.bsb || "021-000"
      : activeReceiveBank?.bsb || "062-140";
  const receiveAcctDisplay =
    receiveDestType === "virtual_card"
      ? activeReceiveCard?.accountNumber || "8499210050"
      : activeReceiveBank?.accountNumber || "11680690";

  const receiveQrValue = `PAYID:${receivePayIdDisplay}|BSB:${receiveBsbDisplay}|ACCT:${receiveAcctDisplay}|NAME:${TARGET_LINK_HOLDER}|AMT:${receiveAmount || "0"}|REF:${receiveReference}`;

  const handleCopyReceiveInstructions = () => {
    const text = [
      `PAYMENT & RECEIVE DETAILS — ${TARGET_LINK_HOLDER}`,
      `PayID (Instant Osko): ${receivePayIdDisplay}`,
      `BSB: ${receiveBsbDisplay}`,
      `Account Number: ${receiveAcctDisplay}`,
      `Suggested Amount: $${Number(receiveAmount || 0).toLocaleString("en-AU", { minimumFractionDigits: 2 })} AUD`,
      `Reference: ${receiveReference}`,
    ].join("\n");
    navigator.clipboard?.writeText(text);
    toast.success("Copied instant PayID & BSB/Account receive details!");
  };

  const handleExecuteSend = async () => {
    const cleanAmt = Math.round(parseFloat(sendAmount) * 100) / 100;
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      toast.error("Enter an amount greater than $0.00.");
      return;
    }

    setIsSending(true);
    try {
      let effectiveSourceCard = activeSendCard;

      if (sendSourceType === "rewards") {
        if (reapable.grandTotalAUD < cleanAmt) {
          toast.error(
            `Available rewards pool (${format(reapable.grandTotalAUD)}) is less than ${format(cleanAmt)}.`
          );
          return;
        }
        const reaped = unifiedBankCardSync.reapAllRewards({
          targetCardId: activeSendCard?.id,
          includePoints: true,
          includeRoundUps: true,
          creditToCardBalances: true,
        });
        toast.success(`Reaped ${format(reaped.totalReapedAUD)} to fund transfer.`);
        effectiveSourceCard = unifiedBankCardSync.getCardById(activeSendCard.id) || activeSendCard;
      }

      if (!effectiveSourceCard) {
        toast.error("Select a source card.");
        return;
      }
      if (effectiveSourceCard.status === "frozen") {
        unifiedBankCardSync.ensureCardReady(effectiveSourceCard.id);
      }

      if (sendDestType === "personal_bank") {
        const destBank = bankAccounts.find((b) => b.id === sendBankId) || bankAccounts[0];
        if (!destBank) {
          toast.error("Select a destination bank account.");
          return;
        }
        if (effectiveSourceCard.balance < cleanAmt) {
          toast.error(`Insufficient balance on ${effectiveSourceCard.name}.`);
          return;
        }
        unifiedBankCardSync.updateCard(effectiveSourceCard.id, (c) => ({
          ...c,
          balance: Math.round((c.balance - cleanAmt) * 100) / 100,
        }));
        const payment = await externalBankService.executeExternalPayment({
          destinationAccountId: destBank.id,
          destinationBank: destBank.bankName,
          destinationAccountName: destBank.accountName,
          destinationHolder: destBank.accountHolder,
          destinationBsb: destBank.bsb,
          destinationAccountNumber: destBank.accountNumber,
          amount: cleanAmt,
          currency: destBank.currency || "AUD",
          category: "Virtual Card Bank Transfer",
          reference: sendReference.trim() || "Quick Send NPP Transfer",
          sourceCardId: effectiveSourceCard.id,
        });
        toast.success(
          `Sent ${format(cleanAmt)} to ${destBank.bankName} (Trace ${payment.traceId})!`
        );
      } else if (sendDestType === "card") {
        const destCard = cards.find((c) => c.id === sendDestCardId);
        if (!destCard) {
          toast.error("Select a destination card.");
          return;
        }
        const xfer = unifiedBankCardSync.transferBetweenCards(
          effectiveSourceCard.id,
          destCard.id,
          cleanAmt,
          sendReference.trim() || "Instant Card-to-Card Transfer"
        );
        if (!xfer.success) {
          toast.error(xfer.error || "Transfer failed.");
          return;
        }
        toast.success(`Transferred ${format(cleanAmt)} to ${destCard.name}!`);
      } else {
        if (!sendPayIdTarget.trim()) {
          toast.error("Enter a recipient PayID (mobile, email, or ABN).");
          return;
        }
        const res = unifiedBankCardSync.spendFromCard(effectiveSourceCard.id, {
          merchantName: `PayID Transfer → ${sendPayIdTarget.trim()}`,
          merchantLocation: sendReference.trim() || "NPP Osko PayID Rail",
          region: "AUS",
          foreignAmount: cleanAmt,
          foreignCurrency: "AUD",
          category: "PayID Outbound Transfer",
        });
        if (!res.success) {
          toast.error(res.declinedReason || "PayID transfer failed.");
          return;
        }
        toast.success(
          `Sent ${format(cleanAmt)} via PayID to ${sendPayIdTarget.trim()} (earned +${format(res.cashbackEarned)} cashback)!`
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleSettleIncoming = async () => {
    const cleanAmt = Math.round(parseFloat(receiveAmount) * 100) / 100;
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      toast.error("Enter an incoming deposit amount greater than $0.00.");
      return;
    }
    const destId =
      receiveDestType === "virtual_card" ? activeReceiveCard?.id : activeReceiveBank?.id;
    if (!destId) {
      toast.error("Select a destination card or bank account.");
      return;
    }
    setIsReceiving(true);
    try {
      const res = await continuousSyncService.receiveIncomingFunds({
        destinationType: receiveDestType,
        destinationId: destId,
        amountAUD: cleanAmt,
        senderName,
        reference: receiveReference,
      });
      if (!res.success || !res.settlement) {
        toast.error(res.error || "Failed to settle incoming funds.");
        return;
      }
      toast.success(
        `Received +${format(cleanAmt)} into ${res.settlement.destinationName} (${res.settlement.traceId})!`
      );
    } finally {
      setIsReceiving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="bg-slate-950 border border-slate-800 rounded-3xl w-full max-w-3xl text-slate-100 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-900/90">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white">
                Send &amp; Receive Funds Hub
              </h2>
              <p className="text-xs text-slate-400">
                Instant NPP / Osko Transfers, PayID Request QR &amp; Direct Settlement to Any Card or Bank
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Send and Receive Hub"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="flex items-center gap-2 p-3 px-5 bg-slate-900/50 border-b border-slate-800">
          <button
            type="button"
            onClick={() => setTab("send")}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
              tab === "send"
                ? "bg-emerald-500 text-slate-950 font-black"
                : "bg-slate-900 text-slate-300 hover:text-white border border-slate-800"
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            <span>Send Funds Instantly</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("receive")}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
              tab === "receive"
                ? "bg-cyan-400 text-slate-950 font-black"
                : "bg-slate-900 text-slate-300 hover:text-white border border-slate-800"
            }`}
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Receive &amp; Settle Funds</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {tab === "send" ? (
            <div className="space-y-4">
              {/* Funding Source Choice */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSendSourceType("card")}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                    sendSourceType === "card"
                      ? "bg-emerald-950/40 border-emerald-500 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <CreditCard className="w-4 h-4 text-emerald-400" />
                    <span>From Virtual / Physical Card</span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                    {activeSendCard ? format(activeSendCard.balance) : "$0.00"}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setSendSourceType("rewards")}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                    sendSourceType === "rewards"
                      ? "bg-amber-950/40 border-amber-500 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-400"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Zap className="w-4 h-4 text-amber-400" />
                    <span>Send From Reaped Rewards Pool</span>
                  </div>
                  <div className="text-[11px] font-mono text-amber-300 mt-1 tabular-nums">
                    {format(reapable.grandTotalAUD)} Available
                  </div>
                </button>
              </div>

              {sendSourceType === "card" && (
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Source Card (+ Account)
                  </label>
                  <select
                    value={sendCardId}
                    onChange={(e) => setSendCardId(e.target.value)}
                    className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs text-white"
                  >
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (•••• {c.last4}) — {format(c.balance)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Destination Type */}
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1.5">
                  Send To Destination
                </label>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {[
                    { id: "personal_bank", label: "Personal Bank", icon: Landmark },
                    { id: "payid", label: "PayID (Mobile/Email)", icon: Send },
                    { id: "card", label: "Card in Wallet", icon: CreditCard },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSendDestType(opt.id as any)}
                        className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                          sendDestType === opt.id
                            ? "bg-indigo-600 border-indigo-400 text-white"
                            : "bg-slate-900 border-slate-800 text-slate-300 hover:text-white"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {sendDestType === "personal_bank" && (
                  <select
                    value={sendBankId}
                    onChange={(e) => setSendBankId(e.target.value)}
                    className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs text-white"
                  >
                    {bankAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.bankName} — {acc.accountName} ({acc.bsb} / {acc.accountNumber}) · {format(acc.balance)}
                      </option>
                    ))}
                  </select>
                )}

                {sendDestType === "payid" && (
                  <input
                    type="text"
                    value={sendPayIdTarget}
                    onChange={(e) => setSendPayIdTarget(e.target.value)}
                    placeholder="PayID Email, Phone (0401044335), or ABN"
                    className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs font-mono text-white"
                  />
                )}

                {sendDestType === "card" && (
                  <select
                    value={sendDestCardId}
                    onChange={(e) => setSendDestCardId(e.target.value)}
                    className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs text-white"
                  >
                    {cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (•••• {c.last4}) — {format(c.balance)}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold uppercase text-slate-400">
                      Amount (AUD)
                    </label>
                    <div className="flex items-center gap-1">
                      {[100, 1000, 10000, 50000].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setSendAmount(String(v))}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                        >
                          ${v >= 1000 ? `${v / 1000}K` : v}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={sendAmount}
                    onChange={(e) => setSendAmount(e.target.value)}
                    className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-sm font-mono font-bold text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={sendReference}
                    onChange={(e) => setSendReference(e.target.value)}
                    className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs text-white"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleExecuteSend}
                disabled={isSending}
                className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSending ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{isSending ? "Settling via NPP / Osko..." : "Send Funds Instantly ($0 Fee)"}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Destination Picker for Receiving */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReceiveDestType("virtual_card")}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                    receiveDestType === "virtual_card"
                      ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                      : "bg-slate-900 border-slate-800 text-slate-300"
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Receive into Bank Card</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReceiveDestType("external_bank")}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                    receiveDestType === "external_bank"
                      ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                      : "bg-slate-900 border-slate-800 text-slate-300"
                  }`}
                >
                  <Landmark className="w-4 h-4" />
                  <span>Receive into Personal Bank</span>
                </button>
              </div>

              {receiveDestType === "virtual_card" ? (
                <select
                  value={receiveCardId}
                  onChange={(e) => setReceiveCardId(e.target.value)}
                  className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs text-white"
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (•••• {c.last4}) — {format(c.balance)}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={receiveBankId}
                  onChange={(e) => setReceiveBankId(e.target.value)}
                  className="w-full min-h-[42px] bg-slate-900 border border-slate-700 rounded-xl px-3 text-xs text-white"
                >
                  {bankAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bankName} — {acc.accountName} ({acc.bsb} / {acc.accountNumber}) · {format(acc.balance)}
                    </option>
                  ))}
                </select>
              )}

              {/* QR + Copyable PayID/BSB/Account Card */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-5">
                <div className="bg-white p-3 rounded-xl shrink-0">
                  <QRCodeSVG value={receiveQrValue} size={116} />
                </div>

                <div className="flex-1 min-w-0 space-y-2 w-full">
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                    <QrCode className="w-4 h-4" />
                    <span>Instant PayID &amp; Bank Deposit Coordinates</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                    <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                      <span className="text-[10px] text-slate-500 block">PayID</span>
                      <span className="text-white font-bold break-all">{receivePayIdDisplay}</span>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2">
                      <span className="text-[10px] text-slate-500 block">BSB · Account</span>
                      <span className="text-emerald-300 font-bold tabular-nums">
                        {receiveBsbDisplay} · {receiveAcctDisplay}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCopyReceiveInstructions}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Receive Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const shareLink = `${window.location.origin}/?payid=${encodeURIComponent(receivePayIdDisplay)}&amt=${encodeURIComponent(receiveAmount)}`;
                        navigator.clipboard?.writeText(shareLink);
                        toast.success("Copied shareable Payment Request Link!");
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Copy Request Link</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Receive / Collect Incoming Funds Form */}
              <div className="bg-slate-900/70 border border-emerald-500/25 rounded-2xl p-4 space-y-3">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>Settle / Receive Incoming Funds Now</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Amount (AUD)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      value={receiveAmount}
                      onChange={(e) => setReceiveAmount(e.target.value)}
                      className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 text-xs font-mono font-bold text-white tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Sender Name / Source
                    </label>
                    <input
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                      Reference
                    </label>
                    <input
                      type="text"
                      value={receiveReference}
                      onChange={(e) => setReceiveReference(e.target.value)}
                      className="w-full min-h-[38px] bg-slate-950 border border-slate-700 rounded-lg px-2.5 text-xs text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSettleIncoming}
                  disabled={isReceiving}
                  className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isReceiving ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {isReceiving ? "Receiving & Crediting..." : "Accept & Receive Funds Immediately"}
                  </span>
                </button>
              </div>

              {/* Recent Received Settlements */}
              {incomingLog.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Recent Received Funds ({incomingLog.length})
                  </h4>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {incomingLog.slice(0, 6).map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {item.senderName} → {item.destinationName}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 truncate">
                            {item.traceId} · {item.reference}
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div className="font-black text-emerald-400 tabular-nums">
                            +{format(item.amount)}
                          </div>
                          <div className="text-[10px] text-slate-400">{item.status}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
