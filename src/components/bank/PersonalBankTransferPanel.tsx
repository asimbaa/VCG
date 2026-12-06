import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Send,
  Plus,
  CheckCircle2,
  Copy,
  FileText,
  ArrowRight,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useGlobalCurrency } from '../../contexts/CurrencyContext';
import {
  externalBankService,
  ExternalBankAccount,
  ExternalPaymentRecord
} from '../../services/externalBankService';
import {
  unifiedBankCardSync,
  UnifiedBankCard
} from '../../services/unifiedBankCardSync';

interface PersonalBankTransferPanelProps {
  virtualCards: UnifiedBankCard[];
  preSelectedCardId?: string | null;
}

const BANK_SHORTCUTS = [
  { id: 'all', label: 'All Banks' },
  { id: 'Commonwealth Bank', label: 'CommBank' },
  { id: 'ANZ', label: 'ANZ' },
  { id: 'National Australia Bank', label: 'NAB' },
  { id: 'Westpac', label: 'Westpac' },
  { id: 'Macquarie Bank', label: 'Macquarie' },
  { id: 'Great Southern Bank', label: 'Great Southern' },
  { id: 'ING Australia', label: 'ING' }
];

export const PersonalBankTransferPanel: React.FC<PersonalBankTransferPanelProps> = ({
  virtualCards,
  preSelectedCardId
}) => {
  const { formatConverted: format } = useGlobalCurrency();
  const [accounts, setAccounts] = useState<ExternalBankAccount[]>(() =>
    externalBankService.getAccounts()
  );
  const [selectedBankFilter, setSelectedBankFilter] = useState<string>('all');
  const [sourceCardId, setSourceCardId] = useState<string>('');
  const [destinationAccountId, setDestinationAccountId] = useState<string>('');
  const [amount, setAmount] = useState<string>('25000');
  const [reference, setReference] = useState<string>('Personal Bank Funds Transfer');
  const [isSending, setIsSending] = useState(false);
  const [latestPayment, setLatestPayment] = useState<ExternalPaymentRecord | null>(null);

  // Inline Add Personal Account state
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [newBankName, setNewBankName] = useState('ANZ');
  const [newAccountName, setNewAccountName] = useState('');
  const [newBsb, setNewBsb] = useState('');
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [newPayId, setNewPayId] = useState('');

  useEffect(() => {
    const unsub = externalBankService.subscribe((accs) => {
      setAccounts(accs);
      if (accs.length > 0 && !destinationAccountId) {
        setDestinationAccountId(accs[0].id);
      }
    });
    return unsub;
  }, [destinationAccountId]);

  useEffect(() => {
    if (preSelectedCardId && virtualCards.some((c) => c.id === preSelectedCardId)) {
      setSourceCardId(preSelectedCardId);
    } else if (!sourceCardId && virtualCards.length > 0) {
      const active = virtualCards.find((c) => c.status === 'active' && c.balance > 0) || virtualCards[0];
      if (active) setSourceCardId(active.id);
    }
  }, [preSelectedCardId, virtualCards, sourceCardId]);

  const filteredAccounts =
    selectedBankFilter === 'all'
      ? accounts
      : accounts.filter((a) =>
          a.bankName.toLowerCase().includes(selectedBankFilter.toLowerCase())
        );

  useEffect(() => {
    if (
      filteredAccounts.length > 0 &&
      !filteredAccounts.some((a) => a.id === destinationAccountId)
    ) {
      setDestinationAccountId(filteredAccounts[0].id);
    }
  }, [selectedBankFilter, filteredAccounts, destinationAccountId]);

  const activeSourceCard =
    virtualCards.find((c) => c.id === sourceCardId) || virtualCards[0] || null;
  const activeDestAccount =
    accounts.find((a) => a.id === destinationAccountId) || filteredAccounts[0] || null;

  const handleAddPersonalAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBsb.trim() || !newAccountNumber.trim()) {
      toast.error('Please enter both BSB/Routing and Account Number.');
      return;
    }
    const added = externalBankService.registerPersonalAccount({
      bankName: newBankName,
      accountName: newAccountName.trim() || `${newBankName} Personal Account`,
      bsb: newBsb,
      accountNumber: newAccountNumber,
      payId: newPayId || undefined,
    });
    setDestinationAccountId(added.id);
    setSelectedBankFilter('all');
    setShowAddAccount(false);
    setNewAccountName('');
    setNewBsb('');
    setNewAccountNumber('');
    setNewPayId('');
    toast.success(`Added ${added.bankName} personal account (${added.bsb} / ${added.accountNumber})!`);
  };

  const handleTransferToPersonalBank = async () => {
    if (!activeSourceCard) {
      toast.error('Select a source virtual card (+ account).');
      return;
    }
    if (!activeDestAccount) {
      toast.error('Select a destination personal bank account.');
      return;
    }
    const cleanAmt = Math.round(parseFloat(amount) * 100) / 100;
    if (!Number.isFinite(cleanAmt) || cleanAmt <= 0) {
      toast.error('Transfer amount must be greater than $0.00.');
      return;
    }
    if (activeSourceCard.status === 'frozen') {
      toast.error(`${activeSourceCard.name} is frozen. Unfreeze first to send funds.`);
      return;
    }
    if (activeSourceCard.balance < cleanAmt) {
      toast.error(
        `Insufficient balance on ${activeSourceCard.name} (${format(activeSourceCard.balance)} available).`
      );
      return;
    }

    setIsSending(true);
    try {
      // 1. Debit the source Virtual Card & linked account atomically
      unifiedBankCardSync.updateCard(activeSourceCard.id, (c) => ({
        ...c,
        balance: Math.round((c.balance - cleanAmt) * 100) / 100,
      }));

      // 2. Execute NPP / Osko settlement into the personal bank account
      const payment = await externalBankService.executeExternalPayment({
        destinationAccountId: activeDestAccount.id,
        destinationBank: activeDestAccount.bankName,
        destinationAccountName: activeDestAccount.accountName,
        destinationHolder: activeDestAccount.accountHolder,
        destinationBsb: activeDestAccount.bsb,
        destinationAccountNumber: activeDestAccount.accountNumber,
        amount: cleanAmt,
        currency: activeDestAccount.currency || 'AUD',
        category: 'Virtual Card Bank Transfer',
        reference:
          reference.trim() ||
          `From ${activeSourceCard.name} (${activeSourceCard.bsb} ${activeSourceCard.accountNumber})`,
        sourceVault: `${activeSourceCard.name} (BSB ${activeSourceCard.bsb} · Acct ${activeSourceCard.accountNumber})`,
        sourceCardId: activeSourceCard.id,
      });

      // 3. Log in unified merchant/transfer transaction feed
      unifiedBankCardSync.recordMerchantTransaction({
        id: payment.id,
        cardId: activeSourceCard.id,
        cardName: activeSourceCard.name,
        cardLast4: activeSourceCard.last4,
        merchantName: `${activeDestAccount.bankName} — ${activeDestAccount.accountName}`,
        merchantLocation: `BSB ${activeDestAccount.bsb} · Acct ${activeDestAccount.accountNumber}`,
        region: 'AUS',
        foreignAmount: cleanAmt,
        foreignCurrency: activeDestAccount.currency || 'AUD',
        convertedAUD: cleanAmt,
        exchangeRate: 1,
        cashbackEarned: 0,
        timestamp: payment.timestamp,
        status: 'approved_instant',
        authorizationCode: payment.traceId,
        arqcToken: payment.endToEndId,
        rail: payment.settlementRail,
        preArrivalApproved: true,
      });

      setLatestPayment(payment);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to complete bank transfer.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div
      id="personal-bank-transfer-panel"
      className="bg-slate-900/95 border border-emerald-500/30 rounded-2xl p-5 sm:p-6 shadow-xl space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Landmark className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Transfer Funds to Personal Bank Accounts (Each Bank)
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Send money instantaneously from any Virtual Card (+ Account) to your personal bank accounts across CommBank, ANZ, NAB, Westpac, Macquarie, Great Southern, and ING via NPP / Osko.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddAccount((v) => !v)}
          className="min-h-[36px] px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddAccount ? 'Close Form' : 'Add Personal Bank'}</span>
        </button>
      </div>

      {/* Add Personal Bank Inline Drawer */}
      {showAddAccount && (
        <form
          onSubmit={handleAddPersonalAccount}
          className="bg-slate-950 border border-slate-800 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Bank Institution</label>
            <input
              type="text"
              value={newBankName}
              onChange={(e) => setNewBankName(e.target.value)}
              placeholder="ANZ / CommBank / HSBC"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Account Label</label>
            <input
              type="text"
              value={newAccountName}
              onChange={(e) => setNewAccountName(e.target.value)}
              placeholder="Personal Savings"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">BSB / Routing</label>
            <input
              type="text"
              value={newBsb}
              onChange={(e) => setNewBsb(e.target.value)}
              placeholder="012-280"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Account Number</label>
            <input
              type="text"
              value={newAccountNumber}
              onChange={(e) => setNewAccountNumber(e.target.value)}
              placeholder="571539114"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newPayId}
              onChange={(e) => setNewPayId(e.target.value)}
              placeholder="PayID (optional)"
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg text-xs font-black uppercase shrink-0 cursor-pointer"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Bank Filter Pills + Live Account Quick Cards */}
      <div className="flex flex-wrap items-center gap-1.5">
        {BANK_SHORTCUTS.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setSelectedBankFilter(b.id)}
            className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              selectedBankFilter === b.id
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Horizontal Bank Account Balance Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
        {filteredAccounts.map((acc) => {
          const isSelected = activeDestAccount?.id === acc.id;
          return (
            <button
              key={acc.id}
              type="button"
              onClick={() => setDestinationAccountId(acc.id)}
              className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-emerald-950/40 border-emerald-500 shadow-md shadow-emerald-500/10'
                  : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block truncate">
                    {acc.bankName}
                  </span>
                  <span className="text-xs font-bold text-white block truncate mt-0.5">
                    {acc.accountName}
                  </span>
                </div>
                {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-mono">
                <span className="text-slate-400 tabular-nums">
                  {acc.bsb} · {acc.accountNumber}
                </span>
                <span className="text-white font-black tabular-nums">{format(acc.balance)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Transfer Execution Row */}
      <div className="bg-slate-950/75 border border-slate-800 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
        <div className="md:col-span-4">
          <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            From Virtual Card (+ Account)
          </label>
          <select
            value={activeSourceCard?.id || ''}
            onChange={(e) => setSourceCardId(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
          >
            {virtualCards.map((vc) => (
              <option key={vc.id} value={vc.id}>
                {vc.name} ({vc.bsb}/{vc.accountNumber}) — {format(vc.balance)}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold uppercase text-slate-400">Amount (AUD)</label>
            <div className="flex items-center gap-1">
              {[1000, 25000, 250000].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(String(val))}
                  className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                >
                  ${val >= 1000 ? `${val / 1000}K` : val}
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            min="1"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs font-mono text-white tabular-nums focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
            Payment Reference
          </label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Personal Transfer"
            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="md:col-span-2">
          <button
            type="button"
            onClick={handleTransferToPersonalBank}
            disabled={isSending || !activeSourceCard || !activeDestAccount}
            className="w-full min-h-[42px] bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-emerald-500/20"
          >
            {isSending ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Transfer</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Selected Destination Bank Copy Bar & Settlement Receipt */}
      {activeDestAccount && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono bg-slate-950/60 border border-slate-800 rounded-xl px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
            <span className="text-emerald-400 font-bold flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Selected Target:
            </span>
            <span>{activeDestAccount.bankName}</span>
            <ArrowRight className="w-3 h-3 text-slate-500" />
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(`${activeDestAccount.bsb} ${activeDestAccount.accountNumber}`);
                toast.success('Copied destination BSB & Account Number!');
              }}
              className="text-emerald-300 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <span>BSB {activeDestAccount.bsb} · Acct {activeDestAccount.accountNumber}</span>
              <Copy className="w-3 h-3" />
            </button>
          </div>

          {latestPayment && (
            <button
              type="button"
              onClick={() => externalBankService.generateRemittancePdf(latestPayment)}
              className="text-[11px] bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer font-bold"
            >
              <FileText className="w-3 h-3" />
              <span>Download APRA Receipt ({latestPayment.traceId})</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
