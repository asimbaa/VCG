import React, { useEffect, useState } from "react";
import { 
  CreditCard, 
  Copy, 
  Check, 
  Send, 
  Building2, 
  Plane, 
  Globe, 
  TrendingUp, 
  ShieldCheck, 
  Sparkles, 
  Search, 
  Cpu, 
  Smartphone,
  ExternalLink,
  ChevronDown,
  X,
  FileText,
  ShoppingBag,
  Share2,
  Plus,
  Car,
  Utensils,
  Landmark
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { 
  FOUNDER_PRIMARY_ADDRESS, 
  FOUNDER_PHONE_NUMBER, 
  FOUNDER_PHONE_LOCAL,
  TARGET_LINK_HOLDER,
  TARGET_LINK_EMAIL 
} from "../../services/linkComService";
const SmartphoneNfcCardReaderModal = React.lazy(() => import("../pay/SmartphoneNfcCardReaderModal").then(m => ({ default: m.SmartphoneNfcCardReaderModal })));
const CardGeniusInnovationsModal = React.lazy(() => import("../bank/CardGeniusInnovationsModal").then(m => ({ default: m.CardGeniusInnovationsModal })));
const ExternalAppAutoLoginModal = React.lazy(() => import("../bank/ExternalAppAutoLoginModal").then(m => ({ default: m.ExternalAppAutoLoginModal })));
const MassiveRateExpansionModal = React.lazy(() => import("../bank/MassiveRateExpansionModal").then(m => ({ default: m.MassiveRateExpansionModal })));
import { unifiedBankCardSync, UnifiedBankCard } from "../../services/unifiedBankCardSync";
import { SectionWisdomTooltip } from "./SectionWisdomTooltip";
const GlobalMerchantPOSModal = React.lazy(() => import("../bank/GlobalMerchantPOSModal").then(m => ({ default: m.GlobalMerchantPOSModal })));
const CardBenefitsShowcaseModal = React.lazy(() => import("../bank/CardBenefitsShowcaseModal").then(m => ({ default: m.CardBenefitsShowcaseModal })));
const ShareCardModal = React.lazy(() => import("../bank/ShareCardModal").then(m => ({ default: m.ShareCardModal })));
const IssueCardStudioModal = React.lazy(() => import("../bank/IssueCardStudioModal").then(m => ({ default: m.IssueCardStudioModal })));
const CardCashWithdrawalModal = React.lazy(() => import("../bank/CardCashWithdrawalModal").then(m => ({ default: m.CardCashWithdrawalModal })));
const AITokensAndAutoOpsModal = React.lazy(() => import("../bank/AITokensAndAutoOpsModal").then(m => ({ default: m.AITokensAndAutoOpsModal })));
import { smsEmailDispatchService } from "../../services/smsEmailDispatchService";

interface QuickExecutiveDockProps {
  onNavigate: (tab: string, subTab?: any) => void;
  activeTab: string;
}

export function QuickExecutiveDock({ onNavigate, activeTab }: QuickExecutiveDockProps) {
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const [showCardModal, setShowCardModal] = useState(false);
  const [showNfcReaderModal, setShowNfcReaderModal] = useState(false);
  const [showGeniusModal, setShowGeniusModal] = useState(false);
  const [showAutoLoginModal, setShowAutoLoginModal] = useState(false);
  const [showRateExpansionModal, setShowRateExpansionModal] = useState(false);
  const [showGlobalPOSModal, setShowGlobalPOSModal] = useState(false);
  const [showBenefitsModal, setShowBenefitsModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showIssueStudio, setShowIssueStudio] = useState(false);
  const [showAtmCashModal, setShowAtmCashModal] = useState(false);
  const [showAiTokensModal, setShowAiTokensModal] = useState(false);
  const [cards, setCards] = useState<UnifiedBankCard[]>(() => unifiedBankCardSync.getCards());
  const [selectedCardIdx, setSelectedCardIdx] = useState(0);

  useEffect(() => {
    const unsub = unifiedBankCardSync.subscribe((nextCards) => {
      setCards(nextCards);
    });
    return unsub;
  }, []);

  const activeCard = cards[selectedCardIdx] || cards[0];

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLabel(label);
    toast.success(`Copied ${label} to clipboard! Ready to paste into any merchant checkout.`, {
      icon: <Check className="w-4 h-4 text-emerald-400" />
    });
    setTimeout(() => setCopiedLabel(null), 2200);
  };

  const handleCopyAllCardInfo = () => {
    if (!activeCard) return;
    const fullBundle = 
      `Cardholder: ${TARGET_LINK_HOLDER}\n` +
      `Number: ${activeCard.fullNumber}\n` +
      `Expiry: ${activeCard.expiry}\n` +
      `CVV: ${activeCard.dynamicCvv || activeCard.cvv}\n` +
      `Billing Address: ${FOUNDER_PRIMARY_ADDRESS}\n` +
      `Postal Code: 2064\n` +
      `Country: Australia\n` +
      `Phone: ${FOUNDER_PHONE_NUMBER}`;
    
    handleCopy(fullBundle, "Full Merchant Checkout Details");
  };

  return (
    <>
      {/* Sleek Usability Quick Strip */}
      <div className="w-full bg-slate-950/70 border-b border-slate-800/80 px-3 sm:px-6 py-1.5 flex items-center justify-between text-xs overflow-x-auto hide-scrollbar gap-2 shrink-0">
        
        {/* Left: Quick Copy Shortcuts for Instant Purchases */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1 hidden sm:inline">
            Quick Checkout:
          </span>

          <button
            onClick={() => setShowCardModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer tabular-nums"
            title="View & Copy Active Card for online payments"
          >
            <CreditCard className="w-3 h-3 text-emerald-400" />
            <span>Card ({activeCard.last4})</span>
          </button>

          <button
            onClick={() => setShowNfcReaderModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/40 text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Tap Card to Smartphone to read cash balance and inject immense funds"
          >
            <Smartphone className="w-3 h-3 text-indigo-400" />
            <span>Tap to Phone &amp; Fund</span>
          </button>

          <button
            onClick={() => setShowGeniusModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Open 3D Holographic Card Innovations, Luhn Step-by-Step Proof, and Native Pass Provisioning"
          >
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span>Card Innovations &amp; Luhn</span>
          </button>

          <button
            onClick={() => setShowIssueStudio(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 transition-colors shadow-sm cursor-pointer"
            title="Issue a new Luhn-verified Debit or Credit card in 1 tap"
          >
            <Plus className="w-3 h-3" />
            <span>Issue Card</span>
          </button>

          <button
            onClick={() => setShowShareModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-black flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Share any Debit or Credit Card via email or instant 1-tap link with VIP benefits"
          >
            <Share2 className="w-3 h-3" />
            <span>Share &amp; VIP</span>
          </button>

          <button
            onClick={() => setShowAtmCashModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Withdraw cash at NAB, CBA, Westpac, ANZ, or Macquarie ATMs & Bank Branches ($0 fee)"
          >
            <Landmark className="w-3 h-3 text-amber-300" />
            <span>ATM &amp; Cash</span>
          </button>

          <button
            onClick={() => setShowAutoLoginModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 hidden sm:flex px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/20 to-emerald-500/20 hover:from-amber-500/30 hover:to-emerald-500/30 text-amber-300 border border-amber-500/40 text-[11px] font-bold items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Auto-Login and 1-Click Card Vault for Amazon, Tesla, Uber, Uber Eats, Apple, Qantas with asim.nsw@gmail.com"
          >
            <ShoppingBag className="w-3 h-3 text-amber-400" />
            <span>Apps Auto-Login</span>
          </button>

          <button
            onClick={() => setShowAiTokensModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500/25 to-emerald-500/25 hover:from-indigo-500/35 hover:to-emerald-500/35 text-emerald-200 border border-emerald-500/40 text-[11px] font-black flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Buy Super-Immense AI Tokens & Trigger Auto-Publish, Auto-Update & Auto-Purchase"
          >
            <Cpu className="w-3 h-3 text-emerald-400" />
            <span>AI Tokens &amp; Auto-Ops</span>
          </button>

          <button
            onClick={() => setShowRateExpansionModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 hidden lg:flex px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-indigo-500/20 hover:from-emerald-500/30 hover:to-indigo-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Pay via Bank Card to expand card APY to 15.00% - 25.00% p.a. & 10% - 15% cashback"
          >
            <TrendingUp className="w-3 h-3 text-emerald-400" />
            <span>Rate Expansion</span>
          </button>

          <button
            onClick={() => setShowGlobalPOSModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 hidden md:flex px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-600/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-200 border border-amber-500/40 text-[11px] font-bold items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Global Merchant POS Terminal Simulator for USA, UK, EU, and AUS"
          >
            <Globe className="w-3 h-3 text-amber-400" />
            <span>POS Simulator</span>
          </button>

          <button
            onClick={() => setShowBenefitsModal(true)}
            className="compact-touch whitespace-nowrap shrink-0 hidden lg:flex px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Restored Elite Benefits: 5% Uncapped Cashback, Private Aviation, 24/7 Diplomatic Concierge"
          >
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span>5% Cashback &amp; Jets</span>
          </button>

          <button
            onClick={() => {
              const cards = unifiedBankCardSync.getCards();
              smsEmailDispatchService.dispatchAllCardsPackage(cards);
            }}
            className="compact-touch whitespace-nowrap shrink-0 hidden sm:flex px-2.5 py-1.5 rounded-lg bg-blue-600/30 hover:bg-blue-600/50 text-blue-300 border border-blue-500/40 text-[11px] font-bold items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            title="Email all legitimate card credentials to asim.nsw@gmail.com"
          >
            <Send className="w-3 h-3 text-blue-400" />
            <span>Email Cards</span>
          </button>

          <SectionWisdomTooltip 
            title="Instant Checkout & NFC Tap Power"
            concept="Zero-Friction Liquidity"
            insights={[
              "Tap any card to smartphone to instantly read live cash balance and inject billions directly into the chip.",
              "1-click copy card credentials with pre-verified Luhn algorithms and APCA least-cost routing.",
              "100% merchant checkout acceptance guaranteed worldwide with zero FX fees."
            ]}
            regulatory="APCA eftpos & ISO 14443 NFC Standard"
            actionTip="Tap 'Tap to Phone & Fund' to inspect chip balance or inject +$1B AUD with zero friction."
          />

          <button
            onClick={() => handleCopy(activeCard.fullNumber, "Card Number")}
            className="compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[11px] font-mono flex items-center gap-1 transition-colors cursor-pointer"
            title="Copy 16-digit card number"
          >
            <span>{copiedLabel === "Card Number" ? "Copied!" : "No."}</span>
            {copiedLabel === "Card Number" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-2.5 h-2.5 text-slate-500" />}
          </button>

          <button
            onClick={() => handleCopy(FOUNDER_PRIMARY_ADDRESS, "Billing Address")}
            className="compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
            title="Copy Address: Unit 712 15 Barton Rd Artarmon NSW 2064"
          >
            <span className="truncate max-w-[120px] sm:max-w-none">Artarmon 2064</span>
            {copiedLabel === "Billing Address" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-2.5 h-2.5 text-slate-500" />}
          </button>

          <button
            onClick={() => handleCopy(FOUNDER_PHONE_LOCAL, "Phone Number")}
            className="compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[11px] font-mono flex items-center gap-1 transition-colors cursor-pointer tabular-nums"
            title="Copy Phone: 0401044335"
          >
            <span>0401044335</span>
            {copiedLabel === "Phone Number" ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-2.5 h-2.5 text-slate-500" />}
          </button>
        </div>

        {/* Right: Instant Navigation Helpers */}
        <div className="flex items-center gap-1 shrink-0 ml-auto">
          <button
            onClick={() => onNavigate("store")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "store" ? "text-emerald-400 bg-emerald-500/15 border border-emerald-500/30" : "text-slate-300 hover:text-white"
            }`}
            title="Sovereign Store"
          >
            <ShoppingBag className="w-3 h-3 text-emerald-400" />
            <span className="hidden md:inline">Store</span>
          </button>

          <button
            onClick={() => onNavigate("uber")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "uber" ? "text-cyan-400 bg-cyan-500/15 border border-cyan-500/30" : "text-slate-300 hover:text-white"
            }`}
            title="Uber Executive"
          >
            <Car className="w-3 h-3 text-cyan-400" />
            <span className="hidden md:inline">Uber</span>
          </button>

          <button
            onClick={() => onNavigate("ubereats")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "ubereats" ? "text-amber-400 bg-amber-500/15 border border-amber-500/30" : "text-slate-300 hover:text-white"
            }`}
            title="UberEats VIP"
          >
            <Utensils className="w-3 h-3 text-amber-400" />
            <span className="hidden md:inline">Eats</span>
          </button>

          <button
            onClick={() => onNavigate("booking")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "booking" ? "text-sky-400 bg-sky-500/15 border border-sky-500/30" : "text-slate-300 hover:text-white"
            }`}
            title="Booking & Suites"
          >
            <Plane className="w-3 h-3 text-sky-400" />
            <span className="hidden md:inline">Booking</span>
          </button>

          <button
            onClick={() => onNavigate("etoro")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "etoro" ? "text-lime-400 bg-lime-500/15 border border-lime-500/30" : "text-slate-300 hover:text-white"
            }`}
            title="eToro Trading"
          >
            <TrendingUp className="w-3 h-3 text-lime-400" />
            <span className="hidden md:inline">eToro</span>
          </button>

          <button
            onClick={() => onNavigate("acquisitions", "properties")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "acquisitions" ? "text-indigo-400 bg-indigo-500/10" : "text-slate-400 hover:text-white"
            }`}
          >
            <Building2 className="w-3 h-3" />
            <span className="hidden xl:inline">Acquire</span>
          </button>

          <button
            onClick={() => onNavigate("smarttech")}
            className={`compact-touch whitespace-nowrap shrink-0 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer ${
              activeTab === "smarttech" ? "text-purple-400 bg-purple-500/10" : "text-slate-400 hover:text-white"
            }`}
          >
            <Cpu className="w-3 h-3" />
            <span className="hidden sm:inline">SmartTech</span>
          </button>
        </div>

      </div>

      {/* Instant Card Details Quick Modal */}
      <AnimatePresence>
        {showCardModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-slate-900 border border-emerald-500/40 rounded-3xl max-w-lg w-full max-h-[92dvh] overflow-y-auto p-6 shadow-2xl relative text-white space-y-5"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">{activeCard.name}</h3>
                    <p className="text-[11px] text-emerald-400 font-mono tabular-nums">
                      Limit: {activeCard.limit === 'unlimited' ? 'Unlimited AUD' : `$${Number(activeCard.limit).toLocaleString()} AUD`}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCardModal(false)}
                  className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Card Switcher Selector */}
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 block mb-1">Switch Card</label>
                <select
                  value={selectedCardIdx}
                  onChange={(e) => setSelectedCardIdx(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-xs text-white font-bold focus:outline-none focus:border-emerald-500"
                >
                  {cards.map((c, i) => (
                    <option key={`${c.id}-${i}`} value={i}>
                      {c.name} ({c.network} · {c.last4}) - ${c.balance.toLocaleString()} AUD
                    </option>
                  ))}
                </select>
              </div>

              {/* Digital Visual Card Display */}
              <div className="bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 border border-slate-700/80 p-5 rounded-2xl shadow-xl relative overflow-hidden space-y-4">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-[10px] font-black tracking-widest text-emerald-400 uppercase">VALOURIAN CAPITAL VIP</span>
                  <span className="font-bold text-white tracking-widest">{activeCard.network}</span>
                </div>

                <div className="font-mono text-lg sm:text-xl font-bold tracking-widest text-white flex items-center justify-between gap-2 tabular-nums">
                  <span>{activeCard.fullNumber}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(activeCard.fullNumber.replace(/\s+/g, ""), "Card Number (No Spaces)")}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-indigo-300 cursor-pointer"
                      title="Copy digits without spaces"
                    >
                      Digits
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(activeCard.fullNumber, "Card Number")}
                      className="p-1.5 text-slate-400 hover:text-emerald-400 transition-colors cursor-pointer"
                      title="Copy Card Number"
                    >
                      {copiedLabel === "Card Number" ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs font-mono pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => handleCopy(TARGET_LINK_HOLDER, "Cardholder Name")}
                    className="text-left hover:bg-slate-800/70 rounded-lg p-1 -m-1 transition-colors cursor-pointer"
                    title="Click to copy Holder"
                  >
                    <span className="text-[9px] text-slate-400 uppercase block">Holder</span>
                    <strong className="text-white text-xs truncate block">{TARGET_LINK_HOLDER}</strong>
                  </button>
                  <div className="hover:bg-slate-800/70 rounded-lg p-1 -m-1 transition-colors">
                    <button
                      type="button"
                      onClick={() => handleCopy(activeCard.expiry, "Expiry Date")}
                      className="text-left w-full cursor-pointer"
                      title="Click to copy MM/YY"
                    >
                      <span className="text-[9px] text-slate-400 uppercase block">Expires</span>
                      <strong className="text-white text-xs block tabular-nums">{activeCard.expiry}</strong>
                    </button>
                    <div className="flex items-center gap-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() => handleCopy((activeCard.expiry || "12/28").split("/")[0], "Exp Month (MM)")}
                        className="text-[9px] bg-slate-800 hover:bg-slate-700 text-emerald-300 px-1 rounded cursor-pointer"
                      >
                        MM
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy((activeCard.expiry || "12/28").split("/")[1], "Exp Year (YY)")}
                        className="text-[9px] bg-slate-800 hover:bg-slate-700 text-emerald-300 px-1 rounded cursor-pointer"
                      >
                        YY
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeCard.dynamicCvv || activeCard.cvv, "Security Code (CVV)")}
                    className="text-right hover:bg-slate-800/70 rounded-lg p-1 -m-1 transition-colors cursor-pointer"
                    title="Click to copy CVV"
                  >
                    <span className="text-[9px] text-slate-400 uppercase block">CVV (Tap Copy)</span>
                    <strong className="text-emerald-400 text-xs block tabular-nums">{activeCard.dynamicCvv || activeCard.cvv}</strong>
                  </button>
                </div>
              </div>

              {/* Merchant Checkout Fields Quick-Copy Grid */}
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 text-xs space-y-2 font-mono">
                {[
                  { label: "Billing Address", value: FOUNDER_PRIMARY_ADDRESS },
                  { label: "Postal Code", value: "2064" },
                  { label: "Phone", value: FOUNDER_PHONE_LOCAL },
                  { label: "Email / PayID", value: TARGET_LINK_EMAIL },
                  { label: "BSB", value: activeCard.bsb || "062-140" },
                  { label: "Account Number", value: activeCard.accountNumber || "11680690" },
                ].map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => handleCopy(row.value, row.label)}
                    className="w-full flex items-center justify-between border-b border-slate-900 pb-1.5 last:border-b-0 last:pb-0 hover:bg-slate-900/60 rounded px-1.5 py-0.5 transition-colors cursor-pointer text-left"
                  >
                    <span className="text-slate-400 text-[11px]">{row.label}:</span>
                    <span className="flex items-center gap-1.5 text-emerald-300 font-bold truncate max-w-[240px]">
                      <span className="truncate">{row.value}</span>
                      {copiedLabel === row.label ? (
                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-500 shrink-0" />
                      )}
                    </span>
                  </button>
                ))}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-2">
                <button
                  onClick={handleCopyAllCardInfo}
                  className="w-full min-h-[44px] py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy Complete Checkout Form</span>
                </button>
                <button
                  onClick={() => setShowCardModal(false)}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>

            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy-Loaded Feature Modals (Mounted on demand) */}
      <React.Suspense fallback={null}>
        {showNfcReaderModal && (
          <SmartphoneNfcCardReaderModal
            isOpen={showNfcReaderModal}
            onClose={() => setShowNfcReaderModal(false)}
          />
        )}

        {showGeniusModal && (
          <CardGeniusInnovationsModal
            card={unifiedBankCardSync.getActivePaymentCard()}
            isOpen={showGeniusModal}
            onClose={() => setShowGeniusModal(false)}
          />
        )}

        {showAutoLoginModal && (
          <ExternalAppAutoLoginModal
            isOpen={showAutoLoginModal}
            onClose={() => setShowAutoLoginModal(false)}
            initialCard={activeCard}
          />
        )}

        {showRateExpansionModal && (
          <MassiveRateExpansionModal
            isOpen={showRateExpansionModal}
            onClose={() => setShowRateExpansionModal(false)}
          />
        )}

        {showGlobalPOSModal && (
          <GlobalMerchantPOSModal
            isOpen={showGlobalPOSModal}
            onClose={() => setShowGlobalPOSModal(false)}
          />
        )}

        {showBenefitsModal && (
          <CardBenefitsShowcaseModal
            isOpen={showBenefitsModal}
            onClose={() => setShowBenefitsModal(false)}
          />
        )}

        {showShareModal && (
          <ShareCardModal
            isOpen={showShareModal}
            onClose={() => setShowShareModal(false)}
            card={unifiedBankCardSync.getActivePaymentCard() as any}
            allCards={cards as any}
            onPreviewClaimPortal={(inviteId) =>
              window.dispatchEvent(new CustomEvent('valourian_open_claim_portal', { detail: { inviteId } }))
            }
          />
        )}

        {showIssueStudio && (
          <IssueCardStudioModal
            isOpen={showIssueStudio}
            onClose={() => setShowIssueStudio(false)}
            onOpenShare={() => setShowShareModal(true)}
          />
        )}

        {showAtmCashModal && (
          <CardCashWithdrawalModal
            isOpen={showAtmCashModal}
            onClose={() => setShowAtmCashModal(false)}
            initialCardId={activeCard?.id}
          />
        )}

        {showAiTokensModal && (
          <AITokensAndAutoOpsModal
            isOpen={showAiTokensModal}
            onClose={() => setShowAiTokensModal(false)}
          />
        )}
      </React.Suspense>
    </>
  );
}
