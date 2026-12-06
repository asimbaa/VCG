import React, { useState, useEffect } from 'react';
import {
  Camera,
  CreditCard,
  Copy,
  CheckCircle2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wifi,
  ArrowUpRight,
  Zap,
  Wallet
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useGlobalCurrency } from '../../contexts/CurrencyContext';
import {
  scannedCardService,
  ScannedPhysicalCard,
  ScannedCardFundingEntry
} from '../../services/scannedCardService';
import { UnifiedBankCard } from '../../services/unifiedBankCardSync';

interface ScannedCardFundingPanelProps {
  virtualCards: UnifiedBankCard[];
}

export const ScannedCardFundingPanel: React.FC<ScannedCardFundingPanelProps> = ({ virtualCards }) => {
  const { formatConverted: format } = useGlobalCurrency();
  const [scannedCards, setScannedCards] = useState<ScannedPhysicalCard[]>(() =>
    scannedCardService.getScannedCards()
  );
  const [selectedScannedId, setSelectedScannedId] = useState<string>('');
  const [sourceCardId, setSourceCardId] = useState<string>('');
  const [fundAmount, setFundAmount] = useState<string>('5000');

  // Scanner & OCR states
  const [scanMode, setScanMode] = useState<'idle' | 'scanning_ocr' | 'scanning_nfc' | 'manual'>('idle');
  const [scanProgress, setScanProgress] = useState(0);
  const [manualLabel, setManualLabel] = useState('');
  const [manualPan, setManualPan] = useState('');
  const [manualExpiry, setManualExpiry] = useState('10/31');
  const [manualCvv, setManualCvv] = useState('842');
  const [lastReceipt, setLastReceipt] = useState<ScannedCardFundingEntry | null>(null);
  const [isFunding, setIsFunding] = useState(false);

  useEffect(() => {
    const unsub = scannedCardService.subscribe((list) => {
      setScannedCards(list);
      if (list.length > 0 && !selectedScannedId) {
        setSelectedScannedId(list[0].id);
      }
    });
    return unsub;
  }, [selectedScannedId]);

  useEffect(() => {
    if (!sourceCardId && virtualCards.length > 0) {
      const funded = virtualCards.find((c) => c.status === 'active' && c.balance > 0) || virtualCards[0];
      if (funded) setSourceCardId(funded.id);
    }
  }, [virtualCards, sourceCardId]);

  const activeScannedCard = scannedCards.find((c) => c.id === selectedScannedId) || scannedCards[0] || null;
  const activeSourceCard = virtualCards.find((c) => c.id === sourceCardId) || virtualCards[0] || null;

  const triggerSimulatedScan = (method: 'camera_ocr' | 'nfc') => {
    setScanMode(method === 'camera_ocr' ? 'scanning_ocr' : 'scanning_nfc');
    setScanProgress(0);
    let progress = 0;
    const timer = setInterval(() => {
      progress += 20;
      setScanProgress(progress);
      if (progress >= 100) {
        clearInterval(timer);
        const created = scannedCardService.scanAndSaveCard({
          scannedMethod: method,
          initialBalance: 0,
        });
        setSelectedScannedId(created.id);
        setScanMode('idle');
        toast.success(
          `Scanned ${created.network} •••• ${created.last4} (${created.bankName}) — Luhn Verified & Ready for Funding!`,
          { duration: 4500 }
        );
      }
    }, 180);
  };

  const handleSaveManualScan = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualPan.replace(/\D/g, '');
    if (cleaned.length < 13) {
      toast.error('Please enter at least 13 digits or paste an OCR card string.');
      return;
    }
    const created = scannedCardService.scanAndSaveCard({
      rawInputText: manualPan,
      cardNumber: cleaned,
      expiry: manualExpiry,
      cvv: manualCvv,
      label: manualLabel,
      scannedMethod: 'manual',
    });
    setSelectedScannedId(created.id);
    setManualPan('');
    setManualLabel('');
    setScanMode('idle');
    toast.success(`Saved Scanned Card ${created.label} (•••• ${created.last4}) with Luhn Checksum!`);
  };

  const handleFundScannedCard = async () => {
    if (!activeScannedCard) {
      toast.error('Scan or select a physical card first.');
      return;
    }
    if (!activeSourceCard) {
      toast.error('Select a funded virtual card source.');
      return;
    }
    const amt = parseFloat(fundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Enter a valid amount greater than $0.00.');
      return;
    }

    setIsFunding(true);
    try {
      const res = await scannedCardService.addFundsToScannedCard({
        scannedCardId: activeScannedCard.id,
        sourceCardId: activeSourceCard.id,
        amountAUD: amt,
      });

      if (!res.success || !res.fundingEntry) {
        toast.error(res.error || 'Unable to add funds to scanned card.');
        return;
      }

      setLastReceipt(res.fundingEntry);
      toast.success(
        `Added ${format(amt)} directly onto Scanned Card ${activeScannedCard.label} (•••• ${activeScannedCard.last4})!`,
        { duration: 5500 }
      );
    } finally {
      setIsFunding(false);
    }
  };

  const handlePromoteScannedCard = (card: ScannedPhysicalCard) => {
    const res = scannedCardService.promoteToMasterCards(card.id);
    if (res.promoted) {
      toast.success(`${card.label} (•••• ${card.last4}) is now active inside your VBank Cards Wallet!`);
    }
  };

  const handleCopyScannedCard = (card: ScannedPhysicalCard) => {
    const payload = [
      `Card: ${card.pan}`,
      `Raw PAN: ${card.rawPan}`,
      `Expiry: ${card.expiry}`,
      `CVV: ${card.cvv}`,
      `Holder: ${card.holderName}`,
      `Bank: ${card.bankName}`,
      `BSB: ${card.bsb} | Account: ${card.accountNumber}`,
      `Available Balance: $${card.balance.toLocaleString('en-AU', { minimumFractionDigits: 2 })} AUD`,
    ].join('\n');
    navigator.clipboard.writeText(payload);
    toast.success(`Copied Scanned Card (•••• ${card.last4}) details!`);
  };

  return (
    <div
      id="scanned-card-funding-panel"
      className="bg-slate-900/95 border border-indigo-500/30 rounded-2xl p-5 shadow-xl space-y-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-indigo-400" />
            <h3 className="text-base font-bold text-white tracking-tight">
              Scanned Cards Vault &amp; Instant Funding
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Scan any card via Camera OCR, NFC tap, or manual entry, then add funds directly from any Virtual Card.
          </p>
        </div>
        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 tabular-nums shrink-0">
          {scannedCards.length} SAVED
        </span>
      </div>

      {/* Scanner Quick Triggers */}
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => triggerSimulatedScan('camera_ocr')}
          disabled={scanMode === 'scanning_ocr' || scanMode === 'scanning_nfc'}
          className="min-h-[38px] bg-indigo-600/20 hover:bg-indigo-600/35 border border-indigo-500/40 text-indigo-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
        >
          <Camera className="w-3.5 h-3.5 text-indigo-300" />
          <span>OCR Scan</span>
        </button>

        <button
          type="button"
          onClick={() => triggerSimulatedScan('nfc')}
          disabled={scanMode === 'scanning_ocr' || scanMode === 'scanning_nfc'}
          className="min-h-[38px] bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50"
        >
          <Wifi className="w-3.5 h-3.5 text-emerald-300 rotate-90" />
          <span>NFC Read</span>
        </button>

        <button
          type="button"
          onClick={() => setScanMode(scanMode === 'manual' ? 'idle' : 'manual')}
          className={`min-h-[38px] rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer border transition-all ${
            scanMode === 'manual'
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Enter / Paste</span>
        </button>
      </div>

      {/* Progress Bar when scanning */}
      {(scanMode === 'scanning_ocr' || scanMode === 'scanning_nfc') && (
        <div className="bg-slate-950 border border-indigo-500/30 rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-indigo-300">
            <span>
              {scanMode === 'scanning_ocr'
                ? 'Reading PAN, Expiry & Issuer BIN via Optical OCR...'
                : 'Establishing ISO/IEC 14443 Contactless EMV Handshake...'}
            </span>
            <span className="tabular-nums font-bold">{scanProgress}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-150"
              style={{ width: `${scanProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Manual / Paste OCR Entry Form */}
      {scanMode === 'manual' && (
        <form onSubmit={handleSaveManualScan} className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2.5">
          <input
            type="text"
            value={manualLabel}
            onChange={(e) => setManualLabel(e.target.value)}
            placeholder="Card label (e.g. Personal Visa Debit)"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            value={manualPan}
            onChange={(e) => setManualPan(e.target.value)}
            placeholder="Card Number (15–16 digits, Luhn validated automatically)"
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-emerald-300 placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={manualExpiry}
              onChange={(e) => setManualExpiry(e.target.value)}
              placeholder="MM/YY"
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              value={manualCvv}
              onChange={(e) => setManualCvv(e.target.value)}
              placeholder="CVV / CID"
              className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-lg text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
          >
            Verify Luhn &amp; Save Scanned Card
          </button>
        </form>
      )}

      {/* Scanned Card Selector */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
          Target Scanned Card
        </label>
        <select
          value={activeScannedCard?.id || ''}
          onChange={(e) => setSelectedScannedId(e.target.value)}
          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
        >
          {scannedCards.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.label} ({sc.network} •••• {sc.last4}) — {format(sc.balance)}
            </option>
          ))}
        </select>
      </div>

      {/* Active Scanned Card Preview + Balance */}
      {activeScannedCard && (
        <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950/50 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {activeScannedCard.network}
                </span>
                {activeScannedCard.luhnVerified && (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Luhn Mod-10
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-white mt-1 truncate">{activeScannedCard.label}</p>
              <p className="text-[11px] font-mono text-emerald-300 tracking-wider tabular-nums mt-0.5">
                {activeScannedCard.pan} · EXP {activeScannedCard.expiry} · CVV {activeScannedCard.cvv}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="text-[10px] uppercase text-slate-400 block font-bold">Loaded Balance</span>
              <span className="text-sm font-black text-white tabular-nums">
                {format(activeScannedCard.balance)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => handleCopyScannedCard(activeScannedCard)}
              className="flex-1 py-1.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3 text-emerald-400" />
              <span>Copy PAN &amp; Details</span>
            </button>
            <button
              type="button"
              onClick={() => handlePromoteScannedCard(activeScannedCard)}
              className="flex-1 py-1.5 px-2.5 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border border-indigo-500/30 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Wallet className="w-3 h-3 text-indigo-300" />
              <span>{activeScannedCard.promotedCardId ? 'In Cards Wallet' : 'Add to Wallet'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Funding Source & Amount Controls */}
      <div className="space-y-2.5 pt-1">
        <div>
          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
            Fund From Virtual Card (+ Account)
          </label>
          <select
            value={activeSourceCard?.id || ''}
            onChange={(e) => setSourceCardId(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
          >
            {virtualCards.map((vc) => (
              <option key={vc.id} value={vc.id}>
                {vc.name} (•••• {vc.last4}) — {format(vc.balance)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Amount to Add (AUD)
            </label>
            <div className="flex items-center gap-1">
              {['500', '5000', '50000', '250000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFundAmount(preset)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer transition-colors ${
                    fundAmount === preset
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  ${Number(preset) >= 1000 ? `${Number(preset) / 1000}K` : preset}
                </button>
              ))}
            </div>
          </div>
          <input
            type="number"
            min="1"
            step="any"
            value={fundAmount}
            onChange={(e) => setFundAmount(e.target.value)}
            placeholder="Enter amount (AUD)"
            className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-xl px-3 py-2 text-xs font-mono text-white tabular-nums focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={handleFundScannedCard}
          disabled={isFunding || !activeScannedCard || !activeSourceCard}
          className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-slate-950 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-lg shadow-emerald-500/20 cursor-pointer"
        >
          {isFunding ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Settling Funds to Card...</span>
            </>
          ) : (
            <>
              <Zap className="w-3.5 h-3.5 fill-slate-950" />
              <span>Add Funds to Scanned Card</span>
            </>
          )}
        </button>
      </div>

      {lastReceipt && (
        <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-3 text-[11px] font-mono text-emerald-200 space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Settled +{format(lastReceipt.amount)} on Scanned Card</span>
          </div>
          <div className="text-[10px] text-slate-300 flex items-center justify-between">
            <span>Trace: {lastReceipt.traceId}</span>
            <span>{lastReceipt.rail}</span>
          </div>
        </div>
      )}
    </div>
  );
};
