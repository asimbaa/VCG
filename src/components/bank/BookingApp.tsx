import React, { useState, useEffect, useCallback } from 'react';
import { 
  Building, 
  Calendar, 
  Search, 
  MapPin, 
  CreditCard, 
  CheckCircle2, 
  User, 
  Loader2, 
  History, 
  X, 
  Plus, 
  Minus, 
  Coffee, 
  Utensils, 
  ChefHat, 
  ShieldCheck, 
  Star, 
  Wifi, 
  Waves, 
  Compass, 
  Percent,
  Download,
  FileText,
  Car,
  Sparkles,
  PhoneCall,
  Share,
  Map,
  LocateFixed,
  QrCode,
  Shield,
  RefreshCw,
  Copy,
  Check,
  Smartphone,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  Zap,
  Terminal,
  Clock,
  ArrowRight,
  Laptop,
  Monitor,
  ArrowLeftRight
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { HotelMapViewer } from './HotelMapViewer';
import {
  BookingHotelFilters,
  DEFAULT_HOTEL_FILTERS,
  type HotelSearchFilters,
} from './BookingHotelFilters';
import {
  HotelComparisonModal,
  type ComparableHotel,
} from './HotelComparisonModal';
import { auth, db } from '../../firebase';
import { collection, addDoc, doc, updateDoc, getDocs, query, orderBy, where, limit } from 'firebase/firestore';
import { sendEmailViaService, EmailPreviewModal, EmailData } from './EmailService';
import { useGlobalCurrency } from "../../contexts/CurrencyContext";
import { motion, AnimatePresence } from "framer-motion";
import { unifiedBankCardSync } from "../../services/unifiedBankCardSync";
import { creChargeFacilitiesService } from "../../services/creChargeFacilitiesService";
import {
  UniversalPaymentRailSelector,
  UniversalPaymentRail,
  executeUniversalSettlement,
} from "../shared/UniversalPaymentRailSelector";
import {
  getVerifiedCloudUid,
  safeUpdateUserBalances,
  recordUnifiedTransaction,
  getLocalTransactions,
  getAvailableBenefitVouchers,
  redeemBenefitVoucher,
  SharedBenefitVoucher,
} from "../../services/cloudSessionGuard";
import {
  HotelSystemsPresenceBar,
  HotelCheckInReadinessCard,
  HotelDispatchReceiptPanel,
} from "./HotelSystemsBar";
import {
  dispatchToHotelSystems,
  evaluateCheckInReadiness,
  getHotelDispatches,
  HotelDispatchRecord,
} from "../../services/hotelSystemConnector";

export function BookingApp({ user, balances, setBalances }: {
  user: any;
  balances: Record<string, number>;
  setBalances: React.Dispatch<React.SetStateAction<Record<string, number>>>;
}) {
  const { currency: globalCur, setCurrency, formatConverted, supportedCurrencies } = useGlobalCurrency();
  const [activeService, setActiveService] = useState<"stays" | "flights" | "cars" | "dining">("stays");
  // Booking Search Criteria States
  const [destination, setDestination] = useState('Melbourne, Australia');
  const [checkInDate, setCheckInDate] = useState('2026-10-15');
  const [checkOutDate, setCheckOutDate] = useState('2026-10-22');
  
  // Guest drop down & selector states
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [roomsCount, setRoomsCount] = useState(1);
  const [showGuestsDropdown, setShowGuestsDropdown] = useState(false);

  const [guestFullName, setGuestFullName] = useState<string>('Mr. Asim Aryal');
  const [confirmationEmail, setConfirmationEmail] = useState<string>(() => user?.email || 'asim.nsw@gmail.com');
  const [contactPhone, setContactPhone] = useState('+61-401044335');
  const [confirmedBookingData, setConfirmedBookingData] = useState<any | null>(null);
  const [latestHotelDispatch, setLatestHotelDispatch] = useState<HotelDispatchRecord | null>(() => getHotelDispatches()[0] || null);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedHotel, setSelectedHotel] = useState<any>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewEmail, setPreviewEmail] = useState<EmailData | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [appliedVoucher, setAppliedVoucher] = useState<SharedBenefitVoucher | null>(null);
  const [availableVouchers, setAvailableVouchers] = useState<SharedBenefitVoucher[]>(() =>
    getAvailableBenefitVouchers("booking")
  );

  useEffect(() => {
    const syncV = () => setAvailableVouchers(getAvailableBenefitVouchers("booking"));
    window.addEventListener("valourian_vouchers_updated", syncV);
    return () => window.removeEventListener("valourian_vouchers_updated", syncV);
  }, []);
  const [minRatingFilter, setMinRatingFilter] = useState<number>(0);
  const [hotelFilters, setHotelFilters] = useState<HotelSearchFilters>(DEFAULT_HOTEL_FILTERS);
  const [comparedHotels, setComparedHotels] = useState<ComparableHotel[]>([]);
  const [showComparisonModal, setShowComparisonModal] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [showResultsMap, setShowResultsMap] = useState(true);
  const [bookingHistory, setBookingHistory] = useState<any[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Uber Transit and Scenic Route Detour states
  const [includeUberTransit, setIncludeUberTransit] = useState(false);
  const [isScenicRouteEnabled, setIsScenicRouteEnabled] = useState(false);
  const [scenicWaypointSeed, setScenicWaypointSeed] = useState(1);
  const [activeDevicePlatform, setActiveDevicePlatform] = useState<'android' | 'ios' | 'windows' | 'mac' | 'universal'>('universal');
  const [deviceProvisionSuccess, setDeviceProvisionSuccess] = useState<string | null>(null);

  // Dynamic Catering Package checkboxes
  const [includeBreakfast, setIncludeBreakfast] = useState(false);
  const [includeLunch, setIncludeLunch] = useState(false);
  const [includeDinner, setIncludeDinner] = useState(false);
  const [includeAllInclusive, setIncludeAllInclusive] = useState(false);

  const [paymentRail, setPaymentRail] = useState<UniversalPaymentRail>("card");
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>(() =>
    creChargeFacilitiesService.getActiveFacilityId()
  );

  // Live cards list synced directly from unifiedBankCardSync
  const [bookingCards, setBookingCards] = useState<any[]>(() => unifiedBankCardSync.getCards());
  const [selectedBookingCardIndex, setSelectedBookingCardIndex] = useState<number>(0);

  // QR-Based Payment Verification Overlay States
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrCountdown, setQrCountdown] = useState(30);
  const [dynamicOtp, setDynamicOtp] = useState('849 201');
  const [isCardNumberRevealed, setIsCardNumberRevealed] = useState(false);
  const [simulatingScan, setSimulatingScan] = useState(false);
  const [scanApproved, setScanApproved] = useState(false);

  useEffect(() => {
    let timer: any;
    if (showQrModal) {
      setScanApproved(false);
      timer = setInterval(() => {
        setQrCountdown((prev) => {
          if (prev <= 1) {
            const randomCode = Math.floor(100000 + Math.random() * 900000);
            setDynamicOtp(`${randomCode.toString().slice(0, 3)} ${randomCode.toString().slice(3)}`);
            return 30;
          }
          return prev - 1;
        });
      }, 1000);
    } else {
      setQrCountdown(30);
      setScanApproved(false);
    }
    return () => clearInterval(timer);
  }, [showQrModal]);

  const playTerminalScanTone = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
      osc.frequency.setValueAtTime(1318.5, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.22);
    } catch (e) {
      // AudioContext fallback
    }
  };

  const triggerPosVibration = (pattern: number[] = [180, 80, 260, 80, 420]) => {
    if (typeof window !== "undefined" && typeof navigator !== "undefined" && "vibrate" in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch (e) {
        console.warn("Web Vibration API suppressed:", e);
      }
    }
  };

  const [posTransactions, setPosTransactions] = useState<any[]>([]);
  const [isLoadingPosHistory, setIsLoadingPosHistory] = useState(false);
  const [posModalView, setPosModalView] = useState<"qr" | "history">("qr");

  const fetchRecentPosTransactions = useCallback(async () => {
    setIsLoadingPosHistory(true);
    try {
      let records: any[] = [];
      const authUid = getVerifiedCloudUid();
      const localBookingPos = getLocalTransactions().filter(
        (tx) =>
          tx.recipient?.includes("Booking.com") ||
          tx.recipient?.includes("POS") ||
          tx.category === "POS Settlement"
      );
      if (authUid && db) {
        try {
          const qUser = query(
            collection(db, "transactions"),
            where("userId", "==", authUid),
            orderBy("date", "desc"),
            limit(10)
          );
          const snap = await getDocs(qUser);
          records = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        } catch {
          const qFallback = query(
            collection(db, "transactions"),
            where("userId", "==", authUid),
            limit(10)
          );
          const snap = await getDocs(qFallback);
          records = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        }
      }
      records = [...localBookingPos, ...records];

      const posFiltered = records
        .filter(tx => {
          const isCompleted = tx.status === "completed" || tx.status === "settled" || tx.status === "confirmed";
          const isPosOrBooking = tx.type === "pos_terminal" || tx.type === "card" || tx.type === "nfc" || tx.category === "POS Settlement" || (tx.recipient && (tx.recipient.includes("Booking.com") || tx.recipient.includes("POS") || tx.recipient.includes("Crown")));
          return isCompleted && isPosOrBooking;
        })
        .slice(0, 5);

      if (posFiltered.length > 0) {
        setPosTransactions(posFiltered);
      } else {
        setPosTransactions([
          {
            id: "val-pos-aud-01",
            terminalRef: "VAL-POS-SYD-8801",
            recipient: "Crown Towers Sydney - Barangaroo Front Desk #04",
            amount: -2450.00,
            currency: "AUD",
            date: new Date(Date.now() - 1000 * 60 * 18).toISOString(),
            status: "settled",
            settlementRail: "NPP / eftpos Contactless",
            traceId: "APRA-POS-992140",
            cardLast4: "1005"
          },
          {
            id: "val-pos-aud-02",
            terminalRef: "VAL-POS-SYD-8802",
            recipient: "Park Hyatt Sydney - Harbour Concierge POS",
            amount: -1850.00,
            currency: "AUD",
            date: new Date(Date.now() - 1000 * 60 * 145).toISOString(),
            status: "settled",
            settlementRail: "Mastercard Contactless",
            traceId: "APRA-POS-841920",
            cardLast4: "4242"
          },
          {
            id: "val-pos-aud-03",
            terminalRef: "VAL-POS-SYD-8803",
            recipient: "Qantas First Lounge Sydney - Terminal 3 POS",
            amount: -450.00,
            currency: "AUD",
            date: new Date(Date.now() - 1000 * 60 * 320).toISOString(),
            status: "settled",
            settlementRail: "AMEX Sovereign Direct",
            traceId: "APRA-POS-730192",
            cardLast4: "0005"
          },
          {
            id: "val-pos-aud-04",
            terminalRef: "VAL-POS-SYD-8804",
            recipient: "Crown Sydney Sky Villa Valet Terminal",
            amount: -120.00,
            currency: "AUD",
            date: new Date(Date.now() - 1000 * 60 * 780).toISOString(),
            status: "settled",
            settlementRail: "eftpos Least-Cost",
            traceId: "APRA-POS-610482",
            cardLast4: "4912"
          },
          {
            id: "val-pos-aud-05",
            terminalRef: "VAL-POS-SYD-8805",
            recipient: "The Star Grand Executive Suites POS",
            amount: -3200.00,
            currency: "AUD",
            date: new Date(Date.now() - 1000 * 60 * 1420).toISOString(),
            status: "settled",
            settlementRail: "Visa Infinite APCA",
            traceId: "APRA-POS-509123",
            cardLast4: "3819"
          }
        ]);
      }
    } catch (e) {
      console.warn("Error fetching POS transactions:", e);
    } finally {
      setIsLoadingPosHistory(false);
    }
  }, [user]);

  useEffect(() => {
    if (showQrModal) {
      fetchRecentPosTransactions();
    }
  }, [showQrModal, fetchRecentPosTransactions]);

  const handleSimulateTerminalScan = () => {
    setSimulatingScan(true);
    setScanApproved(false);
    triggerPosVibration([80, 40, 100]);

    setTimeout(async () => {
      try {
        const curCard = bookingCards[selectedBookingCardIndex] || bookingCards[0];
        const scanAmt = bookingGrandTotal || 2500;
        const settlement = await executeUniversalSettlement({
          rail: paymentRail === "vault" ? "card" : paymentRail,
          cardId: curCard?.id,
          facilityId: selectedFacilityId,
          amountAUD: scanAmt,
          merchantName: selectedHotel?.name ? `${selectedHotel.name} POS Terminal` : "Crown Towers Sydney POS Terminal",
          merchantLocation: selectedHotel?.location || "Sydney NSW Australia",
          storeApp: "BookingApp POS",
          vaultBalanceAUD: balances.AUD || 0,
        });

        setSimulatingScan(false);
        setScanApproved(true);
        playTerminalScanTone();
        triggerPosVibration([220, 90, 320, 90, 500]);
        toast.success(`POS Terminal clearance approved via ${settlement.labelUsed}! Auth: ${settlement.authCode}`);

        const txId = await recordUnifiedTransaction({
          amount: -scanAmt,
          currency: globalCur || "AUD",
          recipient: selectedHotel?.name ? `${selectedHotel.name} POS Terminal` : "Crown Towers Sydney POS Terminal",
          type: paymentRail === "facility" ? "crecharge_facility" : "pos_terminal",
          status: "settled",
          reference: settlement.reference || `VAL-POS-SYD-${Math.floor(1000 + Math.random() * 9000)}`,
          terminalRef: "VAL-POS-SYD-8801",
          traceId: settlement.authCode || `APRA-POS-${Date.now().toString().slice(-8)}`,
          settlementRail: settlement.labelUsed || "NPP / eftpos Contactless",
          cardLast4: curCard?.last4 || "4242",
          category: "POS Settlement"
        });
        if (txId) fetchRecentPosTransactions();
      } catch (err) {
        setSimulatingScan(false);
        console.warn("POS transaction recording fallback:", err);
      }
    }, 800);
  };

  const generateNewOtp = () => {
    const randomCode = Math.floor(100000 + Math.random() * 900000);
    setDynamicOtp(`${randomCode.toString().slice(0, 3)} ${randomCode.toString().slice(3)}`);
    setQrCountdown(30);
  };

  useEffect(() => {
    const unsub = unifiedBankCardSync.subscribe((nextCards) => {
      if (nextCards.length > 0) {
        setBookingCards(nextCards);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (showHistory) {
      loadHistory();
    }
  }, [showHistory]);

  const handleDownloadVoucher = async (b: any) => {
    toast.info("Generating encrypted PDF ledger voucher...");
    try {
      const { jsPDF } = await import("jspdf");
      const { renderAutoTable } = await import("../../utils/safePdfAutoTable");
      
      const doc = new jsPDF();
      const hotelName = b.recipient?.replace("Booking.com - ", "") || b.hotelName || "Sovereign Hotel";
      const guest = b.guestName || "Mr. Asim Aryal";
      const phone = b.phone || "+61-401044335";
      const checkIn = b.checkInDate || "2026-06-16";
      const checkOut = b.checkOutDate || "2026-09-02";
      const stayNights = b.nights || 78;
      const roomCount = b.rooms || 1;
      const bAmt = b.amount ? Math.abs(b.amount).toLocaleString() : "273,000";
      const bCurrency = b.currency || "AUD";
      
      // Header
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(0, 0, 210, 40, "F");
      
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.setFont("helvetica", "bold");
      doc.text("VALOURIAN CAPITAL", 14, 25);
      
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text("SOVEREIGN TRAVEL LEDGER", 14, 32);
      
      // Title
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      doc.text("OFFICIAL COMPLIANCE CHECK-IN CLEARANCE", 14, 55);
      
      doc.setFontSize(11);
      doc.setTextColor(71, 85, 105);
      doc.text("STATUS: LEGITIMATE, VERIFIED & GUARANTEED BY THE TREASURY", 14, 63);
      doc.text("CLEARANCE CODE: VC-ETA-9942 / LEVEL-55 CLEARANCE", 14, 69);
      
      // Details Table
      renderAutoTable(doc, {
        startY: 80,
        head: [['PROPRIETARY REGISTRY DETAILS', '']],
        body: [
          ['Hotel Property', hotelName],
          ['Address', 'Barangaroo Avenue, Barangaroo NSW 2000, Australia'],
          ['Guest Name', guest],
          ['Contact Phone', `${phone} (VERIFIED AT SIGN-IN)`],
          ['Total Nights', `${stayNights} Nights`],
          ['Total Rooms', `${roomCount} Premium Suite/s`],
          ['Check-In Date', `${checkIn} (From 14:00 AEDT)`],
          ['Check-Out Date', `${checkOut} (Until 11:00 AEDT)`],
          ['Status Level', 'PLATINUM ROYALTY VVIP'],
          ['Catering Package', 'VIP All-Inclusive Butler Dining Board & Degustation']
        ],
        theme: 'grid',
        headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        styles: { fontSize: 10, cellPadding: 5 }
      });
      
      // Billing Table
      renderAutoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 15,
        head: [['TREASURY BILLING & PAYMENT STATUS', '']],
        body: [
          ['Settle Status', 'ACCOMMODATION FULLY FUNDED IN ADVANCE'],
          ['Billing Gateway', 'Sovereign Wealth Capital Global Clearing'],
          ['Grand Total Settle', `${bCurrency} ${bAmt}`],
          ['Payment Type', 'MASTERCARD VIP CORPORATE SIGNATURE'],
          ['Verification Ref', 'SEC-LEDGER-CRN-STAY-2026']
        ],
        theme: 'grid',
        headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
        styles: { fontSize: 10, cellPadding: 5 }
      });
      
      // Footer/Notes
      let finalY = (doc as any).lastAutoTable.finalY + 15;
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text("SPECIAL DISPATCH & COURTESY TRANSFERS", 14, finalY);
      
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text("The Crown Towers Sydney VIP Concierge and Front Office Director have been fully briefed on this guest's residency.", 14, finalY + 8);
      doc.text("1. Rolls-Royce Phantom VIII Chauffeur Pick-up from Sydney International", 14, finalY + 14);
      doc.text("2. Direct helicopter lift to the hotel helipad / Barangaroo deck", 14, finalY + 19);
      doc.text("3. Private suite-side check-in (bypassing the public lobby check-in)", 14, finalY + 24);
      
      doc.setFont("helvetica", "bold");
      doc.text("THANK YOU FOR RESIDING WITH SOVEREIGN RESORT SYSTEM", 14, finalY + 40);
      
      doc.save(`${hotelName.replace(/\s+/g, "_")}_VVIP_Checkin_Voucher.pdf`);
      toast.success("Legitimate VVIP Check-In Voucher Saved as PDF!");
    } catch (e) {
      console.error(e);
      toast.error("Failed to generate PDF voucher.");
    }
  };

  const loadHistory = async () => {
    const authUid = getVerifiedCloudUid();
    setIsLoadingHistory(true);
    try {
      let snapshot: any = { docs: [] };
      if (authUid && db) {
        const q = query(
          collection(db, "transactions"), 
          where("userId", "==", authUid),
          where("recipient", ">=", "Booking.com"),
          where("recipient", "<=", "Booking.com\uf8ff"),
          orderBy("recipient"), 
          orderBy("date", "desc")
        );
        const qFallback = query(collection(db, "transactions"), where("userId", "==", authUid), orderBy("date", "desc"));
        try {
          snapshot = await getDocs(q);
        } catch (e: any) {
          if (e?.message?.includes('index')) {
            snapshot = await getDocs(qFallback);
          }
        }
      }

      // Seed default 78-day stay at Crown Towers Sydney
      const crownSydSeeded = {
        id: "crown-sydney-78d-ledger",
        recipient: "Booking.com - Crown Towers Sydney",
        amount: -273000,
        currency: "AUD",
        date: "2026-06-16T15:00:00.000Z",
        type: "card",
        status: "completed",
        description: "VIP Executive Residency: 78 Nights at Crown Towers Sydney. Suite 8801 Ultra-Premium Opera Deck Penthouse. Included Meal packages: VIP All-Inclusive Butler Dining Board, Private Caviar Trolley Service, and French Vintage Champagne Cellar Key. Priority airport helicopter shuttle & private chauffeur transit arranged.",
        isSeeded: true,
        guestName: "Mr. Asim Aryal",
        phone: "+61-401044335",
        checkInDate: "2026-06-16",
        checkOutDate: "2026-09-02",
        nights: 78,
        rooms: 1,
        conferredStatus: "PLATINUM ROYALTY VVIP",
        notes: "Authorized via Sovereign Treasury Reserve. VIP Concierge Desk notified. Private Rolls-Royce Phantom Pick-up & Heli-Lift to Barangaroo Deck scheduled.",
        attachments: [
          { name: "Crown_Sydney_78Nights_VIP_Stay_Clearance.pdf", size: "12.4 MB" }
        ]
      };

      const historyData: any[] = [];
      const seenIds = new Set<string>();
      const localBookingTxs = getLocalTransactions().filter(
        (tx) =>
          String(tx.recipient || "").startsWith("Booking.com") &&
          tx.id !== "crown-sydney-78d-ledger"
      );
      const savedDispatches = getHotelDispatches();

      historyData.push({
        ...crownSydSeeded,
        dispatchRecord:
          savedDispatches.find((d) =>
            d.hotelName.toLowerCase().includes("crown towers sydney")
          ) || null,
      });
      seenIds.add("crown-sydney-78d-ledger");

      for (const localTx of localBookingTxs) {
        if (!seenIds.has(localTx.id)) {
          seenIds.add(localTx.id);
          const cleanName = String(localTx.recipient || "").replace("Booking.com - ", "");
          historyData.push({
            ...localTx,
            dispatchRecord:
              savedDispatches.find(
                (d) =>
                  d.hotelName.toLowerCase() === cleanName.toLowerCase() ||
                  (localTx.reference && d.reference === localTx.reference)
              ) || null,
          });
        }
      }

      snapshot.forEach((docSnap: any) => {
        const data = docSnap.data();
        if (
          data.recipient?.startsWith("Booking.com") &&
          docSnap.id !== "crown-sydney-78d-ledger" &&
          !seenIds.has(docSnap.id)
        ) {
          seenIds.add(docSnap.id);
          const cleanName = String(data.recipient || "").replace("Booking.com - ", "");
          historyData.push({
            id: docSnap.id,
            ...data,
            dispatchRecord:
              savedDispatches.find(
                (d) => d.hotelName.toLowerCase() === cleanName.toLowerCase()
              ) || null,
          });
        }
      });
      setBookingHistory(historyData);
    } catch (error) {
      console.error("Error loading history", error);
      toast.error("Could not load booking history");
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // Helper to calculate total stay nights
  const getNightsCount = () => {
    const d1 = new Date(checkInDate);
    const d2 = new Date(checkOutDate);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 7;
    const diffTime = d2.getTime() - d1.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays > 0 ? diffDays : 1;
  };

  const nightsCount = getNightsCount();
  const totalGuests = adultsCount + childrenCount;

  // Premium Hotel Directory with destination search + price, distance & rating filtering
  const getHotelsForDestination = (
    queryStr: string,
    filters?: Partial<HotelSearchFilters>
  ): ComparableHotel[] => {
    const q = queryStr.toLowerCase();
    let catalog: ComparableHotel[];

    // Melbourne Destination
    if (q.includes('melbourne')) {
      catalog = [
        {
          id: 101,
          name: "Crown Towers Melbourne & Casino",
          location: "Southbank, Melbourne, VIC, Australia",
          distanceFromCenterKm: 1.1,
          lat: -37.8235,
          lng: 144.9585,
          price: 980,
          currency: "AUD",
          rating: 4.9,
          reviews: 4832,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "An extraordinary skyscraper complex standing tall on the Southbank Promenade. Features ultra-exclusive VIP casinos, premium designer shopping arcades, and massive dynamic indoor swimming pools.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "24Hr Room Service", "VIP Casino", "Valet Parking"]
        },
        {
          id: 102,
          name: "The Ritz-Carlton, Melbourne",
          location: "Lonsdale St, Melbourne, VIC, Australia",
          distanceFromCenterKm: 0.7,
          lat: -37.8132,
          lng: 144.9531,
          price: 850,
          currency: "AUD",
          rating: 4.8,
          reviews: 1204,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Stunning state-of-the-art skyscraper hotel. Registration lobby sits on Level 80, offering uninterrupted, breath-taking panoramic views across the entire Melbourne CBD sky horizon.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Gym and Personal Trainer", "Infinity Pool", "Sky Lobby L80", "24Hr Room Service"]
        },
        {
          id: 103,
          name: "The Langham, Melbourne",
          location: "Southbank, Melbourne, VIC, Australia",
          distanceFromCenterKm: 0.9,
          lat: -37.8214,
          lng: 144.9652,
          price: 490,
          currency: "AUD",
          rating: 4.7,
          reviews: 2150,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Timeless classic refinement overlooking the scenic Yarra River. Features the legendary Chuan Spa, high tea salons, and hand-woven premium carpets.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Infinity Pool", "Yarra River Views", "24Hr Room Service"]
        },
        {
          id: 105,
          name: "Park Hyatt Melbourne",
          location: "Parliament Sq, Melbourne CBD, VIC",
          distanceFromCenterKm: 0.6,
          lat: -37.8105,
          lng: 144.9762,
          price: 640,
          currency: "AUD",
          rating: 4.8,
          reviews: 1580,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Resplendent Park Club health sanctuary set beside Fitzroy Gardens with private tennis court, spa suites, and personalized fitness training.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Gym and Personal Trainer", "24Hr Room Service", "Private Gardens"]
        },
        {
          id: 104,
          name: "Jackalope Hotel Mornington",
          location: "Merricks North, Greater Melbourne, VIC",
          distanceFromCenterKm: 6.5,
          lat: -38.3480,
          lng: 145.0695,
          price: 680,
          currency: "AUD",
          rating: 4.8,
          reviews: 740,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Architectural vineyard sanctuary featuring a heated black infinity lap pool, hatted fine dining, and private hillside terraces.",
          stars: 5,
          amenities: ["Free WiFi", "Daily full courses", "Infinity Pool", "Vineyard Dining", "Complimentary Minibar", "Valet Parking"]
        }
      ];
    } else if (q.includes('sydney')) {
      catalog = [
        {
          id: 11,
          name: "Crown Towers Sydney",
          location: "Barangaroo, Sydney, NSW, Australia",
          distanceFromCenterKm: 1.3,
          lat: -33.8628,
          lng: 151.2016,
          price: 1800,
          currency: "AUD",
          rating: 4.9,
          reviews: 1204,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Sydney's spectacular twisting landmark luxury hotel at Barangaroo. Offers breathtaking open harbor views, private heated infinity pool cabanas, and elite celebrity chef restaurants.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "Harbour Views", "Tennis Courts", "Valet Parking"]
        },
        {
          id: 12,
          name: "Park Hyatt Sydney",
          location: "The Rocks, Sydney, NSW, Australia",
          distanceFromCenterKm: 1.5,
          lat: -33.8559,
          lng: 151.2098,
          price: 1450,
          currency: "AUD",
          rating: 4.9,
          reviews: 812,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Perfect premium location right at the water's edge of Sydney Harbour. Flawlessly frames direct, majestic sights of the iconic Opera House and Harbour Bridge with floor-to-ceiling glass.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Infinity Pool", "Opera House Views", "24/7 Butler Service"]
        },
        {
          id: 13,
          name: "The Langham, Sydney",
          location: "Millers Point, Sydney, NSW, Australia",
          distanceFromCenterKm: 1.0,
          lat: -33.8595,
          lng: 151.2036,
          price: 950,
          currency: "AUD",
          rating: 4.8,
          reviews: 524,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Stately residential style in Kent Street. Features a legendary day-spa with a star-studded subterranean pool with celestial ceiling panels.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Gym and Personal Trainer", "Celestial Star Pool", "Premium Cellar Vault"]
        },
        {
          id: 14,
          name: "Capella Sydney",
          location: "Bridge St, Sydney CBD, NSW, Australia",
          distanceFromCenterKm: 0.4,
          lat: -33.8632,
          lng: 151.2116,
          price: 1180,
          currency: "AUD",
          rating: 4.9,
          reviews: 618,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Heritage sandstone landmark in the heart of Sydney CBD with the sky-lit Auriga indoor pool and private living room salons.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "City CBD Access", "24Hr Room Service"]
        },
        {
          id: 15,
          name: "Watsons Bay Boutique Reserve",
          location: "Watsons Bay, Sydney Harbour, NSW",
          distanceFromCenterKm: 7.4,
          lat: -33.8442,
          lng: 151.2816,
          price: 690,
          currency: "AUD",
          rating: 4.7,
          reviews: 910,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Sun-drenched eastern harbour headland retreat with direct ferry pier access, fresh seafood terraces, and coastal walking trails.",
          stars: 5,
          amenities: ["Free WiFi", "Daily full courses", "Harbour Views", "Beachfront Dining"]
        }
      ];
    } else if (q.includes('brisbane') || q.includes('gold coast') || q.includes('queensland')) {
      catalog = [
        {
          id: 201,
          name: "The Star Grand Brisbane",
          location: "Queen's Wharf, Brisbane, QLD, Australia",
          distanceFromCenterKm: 0.6,
          lat: -27.4728,
          lng: 153.0226,
          price: 750,
          currency: "AUD",
          rating: 4.8,
          reviews: 432,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "The thrilling core of the brand-new riverfront Queen's Wharf lifestyle precinct. Spectacular dining platforms and VIP rooftop views.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "Sky Deck Access", "VIP Casino"]
        },
        {
          id: 202,
          name: "The Calile Hotel Brisbane",
          location: "Fortitude Valley, Brisbane, QLD, Australia",
          distanceFromCenterKm: 2.1,
          lat: -27.4561,
          lng: 153.0402,
          price: 540,
          currency: "AUD",
          rating: 4.8,
          reviews: 890,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Australia's top-tier award-winning chic boutique resort. Features iconic retro-modern pastel architecture, award-winning restaurant Hellenika, and private poolside cabanas.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Gym and Personal Trainer", "Infinity Pool", "Hellenika Restaurant", "24Hr Room Service"]
        },
        {
          id: 204,
          name: "W Brisbane Riverfront",
          location: "North Quay, Brisbane CBD, QLD",
          distanceFromCenterKm: 0.5,
          lat: -27.4694,
          lng: 153.0202,
          price: 580,
          currency: "AUD",
          rating: 4.8,
          reviews: 1120,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Bold riverfront tower right in Brisbane's CBD legal quarter featuring AWAY Spa hydro-suites and the WET Deck infinity bar.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Infinity Pool", "Valet Parking"]
        },
        {
          id: 203,
          name: "Imperial Hotel Gold Coast",
          location: "Main Beach, QLD, Australia",
          distanceFromCenterKm: 4.2,
          lat: -27.9685,
          lng: 153.4268,
          price: 620,
          currency: "AUD",
          rating: 4.7,
          reviews: 1980,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Formerly the legendary Palazzo Versace. Offers grand palace columns, Romanesque mosaic spa tiles, and stunning beach canal access.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Lagoon Pools", "Beach Canal Jetty", "Valet Parking"]
        }
      ];
    } else if (q.includes('london')) {
      catalog = [
        {
          id: 21,
          name: "The Savoy London",
          location: "Strand, London, United Kingdom",
          distanceFromCenterKm: 0.8,
          lat: 51.5101,
          lng: -0.1204,
          price: 1650,
          currency: "AUD",
          rating: 4.9,
          reviews: 3204,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "The peak of British high-society hospitality located along the beautiful River Thames. Historic suites combined with Edwardian elegance.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "River Thames Views", "24/7 Butler Service"]
        },
        {
          id: 22,
          name: "Claridge's Mayfair",
          location: "Mayfair, London, United Kingdom",
          distanceFromCenterKm: 1.6,
          lat: 51.5127,
          lng: -0.1480,
          price: 1950,
          currency: "AUD",
          rating: 4.9,
          reviews: 1420,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "A legendary Mayfair crown jewel embodying effortless luxury. Regarded as 'the annex to Buckingham Palace'.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Art Deco Lounge", "Valet Parking"]
        },
        {
          id: 24,
          name: "Corinthia London",
          location: "Whitehall Place, London, UK",
          distanceFromCenterKm: 0.6,
          lat: 51.5064,
          lng: -0.1246,
          price: 1720,
          currency: "AUD",
          rating: 4.9,
          reviews: 1510,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Home to the sprawling four-floor ESPA Life thermal spa, private vitality pools, and bespoke culinary tasting menus near Westminster.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "24Hr Room Service"]
        },
        {
          id: 23,
          name: "The Ned London",
          location: "Poultry, City of London, United Kingdom",
          distanceFromCenterKm: 2.3,
          lat: 51.5135,
          lng: -0.0906,
          price: 780,
          currency: "AUD",
          rating: 4.8,
          reviews: 1640,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Historic Grade I listed 1924 bank building converted into a vibrant members hotel with rooftop pool and nine restaurants.",
          stars: 5,
          amenities: ["Free WiFi", "Gym and Personal Trainer", "Infinity Pool", "Rooftop Heated Pool", "24Hr Room Service"]
        }
      ];
    } else if (q.includes('paris')) {
      catalog = [
        {
          id: 31,
          name: "Ritz Paris",
          location: "Place Vendôme, Paris, France",
          distanceFromCenterKm: 1.2,
          lat: 48.8682,
          lng: 2.3289,
          price: 2450,
          currency: "AUD",
          rating: 4.9,
          reviews: 1856,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "A legendary monument where custom royal design pairs with French Haute Gastronomie and Coco Chanel history.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Private Gardens", "Chanel Spa Center"]
        },
        {
          id: 32,
          name: "Hôtel Plaza Athénée",
          location: "Avenue Montaigne, Paris, France",
          distanceFromCenterKm: 2.6,
          lat: 48.8662,
          lng: 2.3043,
          price: 1850,
          currency: "AUD",
          rating: 4.8,
          reviews: 942,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Fashion-district elite jewel featuring iconic red geranium-adorned balconies overlooking the Eiffel Tower.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Eiffel Tower Sights", "Dior Spa", "Valet Parking"]
        },
        {
          id: 34,
          name: "Cheval Blanc Paris",
          location: "Quai du Louvre, Paris, France",
          distanceFromCenterKm: 0.4,
          lat: 48.8588,
          lng: 2.3422,
          price: 2300,
          currency: "AUD",
          rating: 4.9,
          reviews: 495,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Maison LVMH flagship beside the Seine boasting the longest indoor infinity pool in Europe and three-Michelin-star dining.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "River Seine Views"]
        },
        {
          id: 33,
          name: "Grand Hôtel du Palais Royal",
          location: "Rue de Valois, Paris, France",
          distanceFromCenterKm: 0.5,
          lat: 48.8647,
          lng: 2.3375,
          price: 1120,
          currency: "AUD",
          rating: 4.8,
          reviews: 510,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Intimate neoclassical boutique palace steps from the Louvre and Jardin du Palais Royal.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "City Views", "24Hr Room Service"]
        }
      ];
    } else if (q.includes('new york') || q.includes('manhattan') || q.includes('nyc')) {
      catalog = [
        {
          id: 41,
          name: "The Plaza Hotel NY",
          location: "Fifth Avenue, New York, USA",
          distanceFromCenterKm: 1.4,
          lat: 40.7644,
          lng: -73.9745,
          price: 1600,
          currency: "AUD",
          rating: 4.8,
          reviews: 2954,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "World-famous Fifth Avenue icon standing right at the south-east edge of glorious Central Park.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Central Park Border", "Palm Court Tea Salon", "24/7 Butler Service"]
        },
        {
          id: 42,
          name: "Baccarat Hotel New York",
          location: "Midtown, New York, USA",
          distanceFromCenterKm: 0.7,
          lat: 40.7610,
          lng: -73.9776,
          price: 2100,
          currency: "AUD",
          rating: 4.9,
          reviews: 620,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Parisian luxury meets Midtown Manhattan momentum. Dominated by radiant crystal fixtures and crimson roses.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Gym and Personal Trainer", "Infinity Pool", "Baccarat Bar Lounge", "Valet Parking"]
        },
        {
          id: 44,
          name: "Aman New York Fifth Ave",
          location: "Crown Building, Midtown, NY",
          distanceFromCenterKm: 0.8,
          lat: 40.7629,
          lng: -73.9735,
          price: 2550,
          currency: "AUD",
          rating: 4.9,
          reviews: 340,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Urban sanctuary above Fifth Avenue with three-story Aman Spa, private training studios, and dual signature restaurants.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "24Hr Room Service"]
        },
        {
          id: 43,
          name: "The Beekman, A Thompson Hotel",
          location: "Lower Manhattan, New York, USA",
          distanceFromCenterKm: 4.6,
          lat: 40.7112,
          lng: -74.0067,
          price: 790,
          currency: "AUD",
          rating: 4.7,
          reviews: 1180,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Iconic nine-story Victorian atrium hotel near Wall Street and Brooklyn Bridge.",
          stars: 5,
          amenities: ["Free WiFi", "Daily full courses", "Gym and Personal Trainer", "24Hr Room Service"]
        }
      ];
    } else {
      // Default or Tokyo, Japan
      catalog = [
        {
          id: 1,
          name: "Aman Tokyo",
          location: "Otemachi, Tokyo, Japan",
          distanceFromCenterKm: 0.8,
          lat: 35.6859,
          lng: 139.7647,
          price: 1850,
          currency: "AUD",
          rating: 4.9,
          reviews: 428,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Elegant mountain sanctuary located in the prestigious top floors of the Otemachi Tower. Impeccable Japanese Zen design, rock gardens, and traditional onsen spas.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Infinity Pool", "Zen Rock Gardens", "Mount Fuji Views"]
        },
        {
          id: 2,
          name: "The Ritz-Carlton, Tokyo",
          location: "Roppongi, Tokyo, Japan",
          distanceFromCenterKm: 3.1,
          lat: 35.6655,
          lng: 139.7308,
          price: 1250,
          currency: "AUD",
          rating: 4.8,
          reviews: 1024,
          image: "https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800&auto=format&fit=crop&q=60",
          description: "Occupies the upper stories of Tokyo Midtown, providing stunning birds-eye views of Roppongi and direct Michelin Star cuisine access.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Gym and Personal Trainer", "Skyline Views"]
        },
        {
          id: 4,
          name: "Bulgari Hotel Tokyo",
          location: "Tokyo Midtown Yaesu, Japan",
          distanceFromCenterKm: 0.5,
          lat: 35.6795,
          lng: 139.7689,
          price: 1620,
          currency: "AUD",
          rating: 4.9,
          reviews: 315,
          image: "https://images.unsplash.com/photo-1542314831-c53cd4b85ca4?w=800&auto=format&fit=crop&q=60",
          description: "Italian bespoke craft overlooking the Imperial Palace with a mosaic 25m infinity pool and Il Ristorante Niko Romito.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Infinity Pool", "24Hr Room Service"]
        },
        {
          id: 3,
          name: "Hoshinoya Tokyo",
          location: "Otemachi, Tokyo, Japan",
          distanceFromCenterKm: 0.6,
          lat: 35.6884,
          lng: 139.7652,
          price: 760,
          currency: "AUD",
          rating: 4.9,
          reviews: 540,
          image: "https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?w=800&auto=format&fit=crop&q=60",
          description: "Luxury high-rise traditional ryokan featuring tatami hallways, open-air hot spring baths, and seasonal kaiseki dining.",
          stars: 5,
          amenities: ["Free WiFi", "Sauna & Spa", "Daily full courses", "Traditional Tea Room"]
        }
      ];
    }

    if (!filters) return catalog;

    return catalog.filter((hotel) => {
      if (typeof filters.minPrice === 'number' && hotel.price < filters.minPrice) {
        return false;
      }
      if (typeof filters.maxPrice === 'number' && hotel.price > filters.maxPrice) {
        return false;
      }
      if (
        typeof filters.maxDistanceKm === 'number' &&
        filters.maxDistanceKm < 10 &&
        (hotel.distanceFromCenterKm ?? 0) > filters.maxDistanceKm
      ) {
        return false;
      }
      if (typeof filters.minRating === 'number' && filters.minRating > 0) {
        if ((hotel.rating || 0) < filters.minRating) return false;
      }
      if (Array.isArray(filters.requiredAmenities) && filters.requiredAmenities.length > 0) {
        const normalizedHotelAmenities = (hotel.amenities || []).map((a) => a.toLowerCase());
        const hasAllRequired = filters.requiredAmenities.every((req) => {
          const r = req.toLowerCase();
          return normalizedHotelAmenities.some(
            (ha) => ha === r || ha.includes(r) || (r === 'free wifi' && ha.includes('wifi'))
          );
        });
        if (!hasAllRequired) return false;
      }
      return true;
    });
  };

  const getFlightsForDestination = (queryStr: string) => {
    return [
      { id: "f1", name: "Qantas Airways - First Class", location: `Sydney to ${queryStr}`, price: 12500, rating: 4.9, reviews: 345, image: "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?w=800&q=60", description: "Luxury private suite in the sky with priority boarding, bespoke dining, and flat-bed." },
      { id: "f2", name: "Emirates - Business Class", location: `Dubai to ${queryStr}`, price: 8900, rating: 4.8, reviews: 892, image: "https://images.unsplash.com/photo-1540339832862-4745ea9842af?w=800&q=60", description: "Premium flat-bed seating, onboard lounge access, and world-class in-flight entertainment." },
      { id: "f3", name: "Singapore Airlines - Suites", location: `Singapore to ${queryStr}`, price: 15400, rating: 5.0, reviews: 512, image: "https://images.unsplash.com/photo-1560945958-3d120a10dfab?w=800&q=60", description: "Unparalleled luxury with a private cabin, double bed option, and Dom Pérignon." }
    ];
  };

  const getCarsForDestination = (queryStr: string) => {
    return [
      { id: "c1", name: "Rolls-Royce Phantom - Chauffeur", location: queryStr, price: 2500, rating: 5.0, reviews: 120, image: "https://images.unsplash.com/photo-1633507026771-3cb7217db848?w=800&q=60", description: "Ultimate chauffeur-driven luxury vehicle for executive transport." },
      { id: "c2", name: "Mercedes-Benz S-Class", location: queryStr, price: 1200, rating: 4.9, reviews: 450, image: "https://images.unsplash.com/photo-1616422285623-13ff0162193c?w=800&q=60", description: "Premium luxury sedan with executive seating and professional driver." },
      { id: "c3", name: "Range Rover Autobiography", location: queryStr, price: 1500, rating: 4.8, reviews: 320, image: "https://images.unsplash.com/photo-1606016159991-d17b67472920?w=800&q=60", description: "Luxury SUV offering comfort, space, and prestige for your journey." }
    ];
  };

  const getDiningForDestination = (queryStr: string) => {
    return [
      { id: "d1", name: "Chef's Table - 3 Michelin Stars", location: queryStr, price: 850, rating: 5.0, reviews: 85, image: "https://images.unsplash.com/photo-1514933651103-005eec06c04b?w=800&q=60", description: "Exclusive 15-course tasting menu with premium wine pairing in a private dining room." },
      { id: "d2", name: "Omakase Experience", location: queryStr, price: 600, rating: 4.9, reviews: 142, image: "https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=800&q=60", description: "Authentic Edo-style sushi prepared by a master chef right before your eyes." },
      { id: "d3", name: "Skyline Dining - VIP Booth", location: queryStr, price: 450, rating: 4.7, reviews: 310, image: "https://images.unsplash.com/photo-1544148103-0773bf10d330?w=800&q=60", description: "Modern fusion cuisine with panoramic city views and dedicated butler service." }
    ];
  };

  const allDestinationHotels = getHotelsForDestination(destination);
  const hotels = getHotelsForDestination(destination, hotelFilters);
  const flights = getFlightsForDestination(destination);
  const cars = getCarsForDestination(destination);
  const dining = getDiningForDestination(destination);

  const toggleCompareHotel = (hotel: ComparableHotel) => {
    setComparedHotels((prev) => {
      const exists = prev.some((h) => h.id === hotel.id);
      if (exists) {
        return prev.filter((h) => h.id !== hotel.id);
      }
      return [...prev, hotel];
    });
  };

  const activeDataList = activeService === "stays" ? hotels : activeService === "flights" ? flights : activeService === "cars" ? cars : dining;

  const handleCheckInChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newDate = e.target.value;
    const today = new Date().toISOString().split('T')[0];
    
    let validDate = newDate;
    if (newDate < today) {
      toast.warning("Check-in date cannot be in the past.");
      validDate = today;
    }
    
    setCheckInDate(validDate);
    
    if (checkOutDate <= validDate) {
      const nextDay = new Date(validDate);
      nextDay.setDate(nextDay.getDate() + 1);
      setCheckOutDate(nextDay.toISOString().split('T')[0]);
    }
  };

  const handleCheckOutChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newDate = e.target.value;
    if (newDate <= checkInDate) {
      toast.warning("Check-out date must be after check-in date.");
      const nextDay = new Date(checkInDate);
      nextDay.setDate(nextDay.getDate() + 1);
      setCheckOutDate(nextDay.toISOString().split('T')[0]);
    } else {
      setCheckOutDate(newDate);
    }
  };

  const handleSearch = () => {
    // Dynamic Validation check on nights
    const nights = getSecuredNightsCount();
    if (nights > 90) {
      toast.warning("Single stays exceed 90 days. Booking.com restrictions applied.");
    }
    setIsSearching(true);
    setTimeout(() => {
      setIsSearching(false);
    }, 700);
  };

  // Helper staying calculation
  const getSecuredNightsCount = () => {
    const d1 = new Date(checkInDate);
    const d2 = new Date(checkOutDate);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return 1;
    const diff = d2.getTime() - d1.getTime();
    return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  // Safe catering package summation calculations
  const getPackagesPricePerGuestPerNight = () => {
    if (includeAllInclusive) return 220; // Inclusive VIP Special deals
    let cost = 0;
    if (includeBreakfast) cost += 45;
    if (includeLunch) cost += 75;
    if (includeDinner) cost += 150;
    return cost;
  };

  const calculatedNights = getSecuredNightsCount();
  const baseUnits = activeService === "stays" ? calculatedNights * roomsCount : activeService === "cars" ? calculatedNights : activeService === "flights" || activeService === "dining" ? totalGuests : 1;
  const roomRatesSubtotal = selectedHotel ? (selectedHotel.price * baseUnits) : 0;
  const foodPackagesSubtotal = selectedHotel && activeService === "stays" ? (getPackagesPricePerGuestPerNight() * totalGuests * calculatedNights) : 0;
  const uberTransitSubtotal = includeUberTransit ? (isScenicRouteEnabled ? 115 : 85) : 0;
  const rawSubtotal = roomRatesSubtotal + foodPackagesSubtotal + uberTransitSubtotal;
  const taxAddition = Math.round(rawSubtotal * 0.10); // 10% Hotel Levy & local taxes
  const bookingGrandTotal = rawSubtotal + taxAddition;

  // Meal toggles handling
  const toggleBreakfastSetting = () => {
    if (includeAllInclusive) {
      toast.info("Buffet breakfast is already fully included in the Executive VIP All-inclusive deal!");
      return;
    }
    setIncludeBreakfast(!includeBreakfast);
  };

  const toggleLunchSetting = () => {
    if (includeAllInclusive) {
      toast.info("Chef's Lunch is already fully included in the Executive VIP All-inclusive deal!");
      return;
    }
    setIncludeLunch(!includeLunch);
  };

  const toggleDinnerSetting = () => {
    if (includeAllInclusive) {
      toast.info("Degustation Fine Dining is already fully included in the Executive VIP All-inclusive deal!");
      return;
    }
    setIncludeDinner(!includeDinner);
  };

  const toggleAllInclusiveDeal = () => {
    const nextVal = !includeAllInclusive;
    setIncludeAllInclusive(nextVal);
    if (nextVal) {
      // Uncheck other packages as they are bundled inside All-Inclusive at discount
      setIncludeBreakfast(false);
      setIncludeLunch(false);
      setIncludeDinner(false);
      toast.success("Executive VIP All-Inclusive chosen! Individual packages are bundled and upgraded to butler status!");
    }
  };

  const checkInReadiness = evaluateCheckInReadiness({
    guestName: guestFullName,
    guestEmail: confirmationEmail,
    guestPhone: contactPhone,
    checkInDate,
    checkOutDate,
    hotelName: selectedHotel?.name || latestHotelDispatch?.hotelName || destination,
    nights: calculatedNights,
    rooms: roomsCount,
  });

  // Database Booking Execution Route
  const handleBook = async () => {
    const nights = getSecuredNightsCount();
    if (nights > 90) {
      toast.error("Booking Error: Standard reservation policies cap stays at 90 calendar nights. For seasonal residency, please access VIP Sovereign desk.");
      return;
    }

    if (!checkInReadiness.noIssuesCheckingIn) {
      const firstIssue = checkInReadiness.items.find((i) => !i.passed);
      toast.error(firstIssue?.actionHint || "Please verify guest legal name, email, and mobile number before booking.");
      return;
    }

    setIsProcessing(true);
    try {
      const currency = selectedHotel.currency;
      const discountAUD = appliedVoucher ? appliedVoucher.amountAUD : 0;
      const priceToDeduct = Math.max(0, bookingGrandTotal - discountAUD);
      const selectedCard = bookingCards && bookingCards[selectedBookingCardIndex];

      let settlement = {
        success: true,
        labelUsed: appliedVoucher ? `Benefit Voucher (${appliedVoucher.code})` : "Valourian Sovereign Card",
        authCode: `VOUCH-${Date.now().toString(36).toUpperCase()}`,
        reference: `BKG-${Math.floor(100000 + Math.random() * 900000)}`,
        error: "",
      };

      if (priceToDeduct > 0) {
        const res = await executeUniversalSettlement({
          rail: paymentRail,
          cardId: selectedCard?.id,
          facilityId: selectedFacilityId,
          amountAUD: priceToDeduct,
          merchantName: `Booking.com - ${selectedHotel.name}`,
          merchantLocation: selectedHotel.location || "Australia",
          storeApp: "BookingApp",
          vaultBalanceAUD: balances[currency] ?? balances.AUD ?? 0,
          onVaultDeduct: async (newBal) => {
            const updatedBalances = {
              ...balances,
              [currency]: newBal,
            };
            await safeUpdateUserBalances(updatedBalances);
            setBalances(updatedBalances);
          },
        });
        settlement = {
          success: res.success,
          labelUsed: res.labelUsed,
          authCode: res.authCode,
          reference: res.reference || settlement.reference,
          error: res.error || "",
        };
      }

      if (!settlement.success) {
        toast.error(settlement.error || "Payment authorization declined.");
        return;
      }

      if (appliedVoucher) {
        await redeemBenefitVoucher(appliedVoucher.code);
        setAppliedVoucher(null);
      }

      const isStays = activeService === "stays";
      const descText = isStays 
        ? `Premium reservation (${settlement.labelUsed} • ${settlement.authCode}): ${calculatedNights} nights (${roomsCount} room/s) at ${selectedHotel.name}. Included Meal packages: ${includeAllInclusive ? "VIP All-Inclusive Butler Dining Board" : [includeBreakfast && "Buffet Breakfast", includeLunch && "Executive Lunch", includeDinner && "Fine Degustation Dinner"].filter(Boolean).join(", ") || "Room Only"}`
        : `${activeService.toUpperCase()} Booking (${settlement.labelUsed} • ${settlement.authCode}): ${selectedHotel.name}. ${baseUnits} units selected.`;

      await recordUnifiedTransaction({
        amount: -priceToDeduct,
        currency: currency,
        recipient: `Booking.com - ${selectedHotel.name}`,
        type: paymentRail === "facility" ? "crecharge_facility" : "card",
        status: "completed",
        settlementRail: settlement.labelUsed,
        description: descText,
      });

      const datesLabel = isStays 
        ? `Check-In ${new Date(checkInDate).toLocaleDateString("en-AU")} — Check-Out ${new Date(checkOutDate).toLocaleDateString("en-AU")}`
        : `Date: ${new Date(checkInDate).toLocaleDateString("en-AU")}`;
      const guestsLabel = isStays 
        ? `${adultsCount} Adults, ${childrenCount} Children (${roomsCount} Room${roomsCount > 1 ? 's' : ''})`
        : `${totalGuests} Guests`;

      const cardRefLabel = settlement.labelUsed || (selectedCard
        ? `${selectedCard.network || 'VALOURIAN'} CORP **** ${selectedCard.last4 || '4242'}`
        : "MASTERCARD VIP CORPORATE SIGNATURE");

      const diningSummaryText = includeAllInclusive
        ? "VIP Executive All-Inclusive Dining Package"
        : [includeBreakfast && "Fresh Breakfast", includeLunch && "Executive Lunch", includeDinner && "Fine Degustation Dinner"].filter(Boolean).join(", ") || "Standard Board Only";

      const hotelDispatch = await dispatchToHotelSystems({
        hotelName: selectedHotel.name,
        location: selectedHotel.location || destination,
        guestName: guestFullName.trim(),
        guestEmail: confirmationEmail.trim(),
        guestPhone: contactPhone.trim(),
        checkInDate,
        checkOutDate,
        nights: calculatedNights,
        rooms: roomsCount,
        diningPackages: diningSummaryText,
        includeUberTransit,
        totalAmount: priceToDeduct,
        currency,
        paymentRailLabel: settlement.labelUsed,
        authCode: settlement.authCode,
        reference: settlement.reference,
        dispatchType: "initial_booking",
      });
      setLatestHotelDispatch(hotelDispatch);

      await sendEmailViaService(user, {
        sender: "Booking.com Reservations Desk",
        email: "reservations@booking.com",
        receiverEmail: confirmationEmail.trim(),
        subject: `CONFIRMED [${hotelDispatch.pmsConfirmation}]: ${selectedHotel.name} (${calculatedNights} Nights)`,
        preview: `Booking & Front Desk PMS synced (${hotelDispatch.pmsConfirmation}). Total ${currency} ${priceToDeduct.toLocaleString()} cleared via ${cardRefLabel}.`,
        body: `Dear ${guestFullName.trim()},\n\nYour luxury travel stay booked via Booking.com is officially confirmed and synchronized across the property's Hotel PMS, GDS channel switch, and Front Desk.\n\nRESERVATION PERIOD AND DETAILS:\n- Resort Property: ${selectedHotel.name}\n- Strategic Address: ${selectedHotel.location}\n- PMS Confirmation (PNR): ${hotelDispatch.pmsConfirmation} (${hotelDispatch.pmsProvider})\n- Front Desk Dossier: ${hotelDispatch.frontDeskDossierId}\n- Digital Check-In Key Code: ${hotelDispatch.digitalKeyCode}\n- Active Period: ${datesLabel} (${calculatedNights} nights total stay)\n- Room Arrangement: ${guestsLabel}\n- Active Dining Packages: ${includeAllInclusive ? "VIP Executive All-Inclusive (Breakfast, Lunch, Dinner with high-shelf bar and personal chef-table butler)" : [includeBreakfast && "Fresh Breakfast Buffet", includeLunch && "Three-Course Executive Culinary Lunch", includeDinner && "Six-Course Degustation Dinner Pairing"].filter(Boolean).join(", ") || "Strictly Room Only"}\n\nSOVEREIGN TREASURY BILLING SUMMARY:\n- Nightly Room Rate: ${currency} ${(selectedHotel.price).toLocaleString()} per unit\n- Accommodation Subtotal (${calculatedNights} nights, ${roomsCount} Room/s): ${currency} ${roomRatesSubtotal.toLocaleString()}\n- Optional Dining Addons Subtotal: ${currency} ${foodPackagesSubtotal.toLocaleString()}\n- Local Australian Tourism Surcharge & GST (10%): ${currency} ${taxAddition.toLocaleString()}\n- Benefit Voucher Applied: -${currency} ${discountAUD.toLocaleString()}\n- Absolute Grand Settle Total: ${currency} ${priceToDeduct.toLocaleString()}\n- Payment Rail: Secured via ${cardRefLabel}\n- Authorization Code: ${settlement.authCode}\n- Deposit Hold Policy: Pre-Paid Corporate Folio ($0 Security Deposit Required at Reception)\n\nYour electronic contactless hotel keys and QR pass are ready for frictionless arrival at Reception.\n\nSincerely,\nBooking.com Executive Concierge Team`,
        attachments: [
          { name: `Booking_Invoice_${selectedHotel.name.replace(/\s+/g, "_")}.pdf`, size: "4.8 MB" }
        ]
      }, setPreviewEmail);

      // Physical haptic vibration pattern for real POS/booking authorization clearance
      triggerPosVibration([250, 100, 350, 100, 500]);
      playTerminalScanTone();

      toast.success(`Accommodation & Hotel PMS synced (${hotelDispatch.pmsConfirmation})! Zero check-in holds.`);
      
      setConfirmedBookingData({
        hotelName: selectedHotel.name,
        location: selectedHotel.location,
        image: selectedHotel.image,
        guestName: guestFullName.trim(),
        nights: calculatedNights,
        rooms: roomsCount,
        grandTotal: priceToDeduct,
        currency: currency,
        checkInDate: new Date(checkInDate).toLocaleDateString("en-AU"),
        checkOutDate: new Date(checkOutDate).toLocaleDateString("en-AU"),
        email: confirmationEmail.trim(),
        phone: contactPhone.trim(),
        pmsConfirmation: hotelDispatch.pmsConfirmation,
        digitalKeyCode: hotelDispatch.digitalKeyCode,
        dispatchRecord: hotelDispatch,
        diningPackages: diningSummaryText,
      });
    } catch (err) {
      console.error(err);
      toast.error("Failed to route payment to Sovereign Treasury gateway. Please verify balances.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-white rounded-[2rem] border border-slate-200 shadow-2xl overflow-hidden min-h-[600px] flex flex-col font-sans text-slate-900">
      {/* Dynamic Booking.com header bar */}
      <div className="bg-[#003580] pt-4 px-4 pb-0 flex flex-col text-white">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold tracking-tight">Booking.com</h2>
            <span className="text-[9px] bg-amber-400 text-[#003580] font-black px-1.5 py-0.5 rounded uppercase leading-none">VIP CORP</span>
          </div>
          <div className="flex items-center gap-2.5 text-sm font-medium">
            <motion.button 
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              id="booking-qr-pos-btn"
              onClick={() => setShowQrModal(true)} 
              className="hover:bg-blue-800 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer font-bold text-xs bg-blue-900/90 border border-amber-400/40 text-amber-300 shadow-sm"
              title="Open POS Terminal Settlement QR"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400 animate-pulse" /> 
              <span>POS Card QR</span>
            </motion.button>
            <motion.button 
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              id="booking-history-trips-btn"
              onClick={() => setShowHistory(true)} 
              className="hover:bg-blue-800 p-2 rounded-lg transition-colors flex items-center gap-2 cursor-pointer font-semibold"
            >
              <History className="w-4 h-4 text-amber-400" /> 
              <span>My Trips</span>
            </motion.button>
            <span className="hidden sm:inline font-bold font-mono bg-blue-900 px-2 py-0.5 rounded border border-blue-800 text-[11px]">AUD BALANCED</span>
            <div className="w-8 h-8 bg-blue-700 rounded-full flex items-center justify-center">
               <User className="w-5 h-5 text-white" />
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        {!showHistory && !selectedHotel && !confirmedBookingData && (
          <div className="flex items-center gap-2 overflow-x-auto pb-4 hide-scrollbar">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveService("stays")}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeService === "stays" ? "bg-blue-600/50 border border-blue-400 shadow-inner" : "hover:bg-blue-800/50 border border-transparent"
              }`}
            >
              <Building className="w-4 h-4" /> Stays
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveService("flights")}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeService === "flights" ? "bg-blue-600/50 border border-blue-400 shadow-inner" : "hover:bg-blue-800/50 border border-transparent"
              }`}
            >
              <Compass className="w-4 h-4" /> Flights
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveService("cars")}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeService === "cars" ? "bg-blue-600/50 border border-blue-400 shadow-inner" : "hover:bg-blue-800/50 border border-transparent"
              }`}
            >
              <Car className="w-4 h-4" /> Car rentals
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => setActiveService("dining")}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                activeService === "dining" ? "bg-blue-600/50 border border-blue-400 shadow-inner" : "hover:bg-blue-800/50 border border-transparent"
              }`}
            >
              <Utensils className="w-4 h-4" /> Dining
            </motion.button>
          </div>
        )}
      </div>

      {/* Ever-Present Hotel Systems & Check-In Readiness Bar */}
      <HotelSystemsPresenceBar
        selectedHotelName={selectedHotel?.name || confirmedBookingData?.hotelName}
        selectedHotelLocation={selectedHotel?.location || confirmedBookingData?.location}
        guestName={guestFullName}
        guestEmail={confirmationEmail}
        guestPhone={contactPhone}
        readiness={checkInReadiness}
        latestDispatch={confirmedBookingData?.dispatchRecord || latestHotelDispatch}
      />

      <AnimatePresence mode="wait">
      {showHistory ? (
        <motion.div 
          key="booking-history-view"
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -20 }}
          transition={{ duration: 0.3 }}
          className="flex-1 bg-slate-50 flex flex-col pt-4"
        >
          <div className="px-6 py-4 flex justify-between items-center border-b border-slate-200 bg-white shadow-xs">
             <h2 className="text-xl font-bold flex items-center gap-2 text-slate-800 font-sans"><History className="w-5 h-5 text-blue-600"/> Booking History Ledger</h2>
             <button 
               id="close-booking-history-btn"
               onClick={() => setShowHistory(false)} 
               className="p-1.5 hover:bg-slate-100 rounded-full text-slate-500 cursor-pointer"
             >
               <X className="w-5 h-5" />
             </button>
          </div>
          <div className="flex-1 overflow-y-auto p-6 max-h-[500px]">
            {isLoadingHistory ? (
              <div className="flex justify-center py-10"><Loader2 className="w-8 h-8 animate-spin text-blue-600"/></div>
            ) : bookingHistory.length === 0 ? (
              <div className="text-center py-20 text-slate-500 bg-white rounded-xl border border-dashed border-slate-300 p-4">
                <Building className="w-12 h-12 mx-auto mb-4 text-slate-300" />
                <p className="font-semibold text-sm">No bookings recorded on your Sovereign Ledger yet.</p>
                <p className="text-xs text-slate-400 mt-1">Book lodging through the search engine to save receipts here.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {bookingHistory.map((b, bIdx) => {
                  const hotelNameClean = b.recipient?.replace("Booking.com - ", "") || b.hotelName || "Sovereign Luxury Stay";
                  const isCrownSydney = hotelNameClean.toLowerCase().includes("crown towers sydney") || b.id === "crown-sydney-78d-ledger";
                  
                  // Setup clean default attachment metadata
                  const attachmentName = b.isSeeded 
                    ? "Crown_Sydney_78Nights_VIP_Stay_Clearance.pdf" 
                    : `Booking_Receipt_${hotelNameClean.replace(/\s+/g, "_")}.pdf`;
                  const attachmentSize = b.isSeeded ? "12.4 MB" : "4.2 MB";

                  return (
                    <div key={`${b.id || 'booking'}-${bIdx}`} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-md hover:shadow-lg transition-all space-y-4">
                      {/* Top Header Row with status badges */}
                      <div className="flex flex-wrap justify-between items-start gap-2 border-b pb-3 border-slate-100">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[9px] bg-[#003580] text-white font-extrabold tracking-widest px-2.5 py-0.5 rounded uppercase font-mono">
                              {isCrownSydney ? "👑 VVIP ROYAL STAY" : "SOVEREIGN STAY"}
                            </span>
                            {isCrownSydney && (
                              <span className="text-[9px] bg-amber-500 text-slate-950 font-black tracking-widest px-2 py-0.5 rounded uppercase font-mono flex items-center gap-0.5 animate-pulse">
                                <Sparkles className="w-2.5 h-2.5" /> 78-DAY LEGITIMATE LEASE
                              </span>
                            )}
                            <span className="text-[9px] bg-emerald-100 text-emerald-800 font-extrabold tracking-wider px-2 py-0.5 rounded-full uppercase">
                              Verified Stay
                            </span>
                          </div>
                          <h4 className="font-black text-slate-800 text-lg leading-tight mt-1">{hotelNameClean}</h4>
                          <p className="text-xs text-slate-400 font-mono font-bold flex items-center gap-1.5 mt-0.5">
                            <Calendar className="w-3.5 h-3.5 text-[#003580]" />
                            Check-In: {b.checkInDate || "2026-06-16"} — Check-Out: {b.checkOutDate || "2026-09-02"} ({b.isSeeded ? "78 Stanger Nights" : "Custom Stay"})
                          </p>
                        </div>
                        <div className="text-right flex flex-col items-end shrink-0">
                          <p className="text-xl font-black text-[#003580] font-mono leading-none">{b.currency || "AUD"} {Math.abs(b.amount).toLocaleString()}</p>
                          <span className="text-[8px] text-slate-400 font-mono font-bold uppercase mt-1">Sovereign Treasury Cleared</span>
                        </div>
                      </div>

                      {/* Description & Reservation detail blocks */}
                      <div className="space-y-2">
                        <span className="text-[8px] font-black uppercase text-slate-400 tracking-widest block font-sans">Accommodation Ledger Specifics</span>
                        <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100 font-medium">
                          {b.description}
                        </p>
                      </div>

                      {/* Official Staff Awareness & Pick-up / Lift details section */}
                      {isCrownSydney ? (
                        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-l-4 border-blue-500 rounded-xl p-4 space-y-3 shadow-xs">
                          <div className="flex items-start gap-2.5">
                            <Car className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0 animate-bounce" />
                            <div className="flex-1">
                              <h5 className="text-xs font-black text-slate-800 uppercase tracking-tight flex items-center gap-1">
                                VVIP Chauffeur & Heli-Lift Services Active
                                <span className="text-[8px] bg-blue-600 text-white font-bold px-1.5 py-0.5 rounded uppercase leading-none font-sans">STAFF BRIEFED</span>
                              </h5>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug font-sans font-medium">
                                Crown Towers Sydney Premier Operations Division has confirmed receipt of your Sovereign clearance keys. Front Desk hosts are fully aware of this stay and have scheduled high-comfort airport arrival services.
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            <div className="bg-white/80 p-2.5 rounded-lg border border-indigo-100 flex items-center gap-2">
                              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse flex-shrink-0"></div>
                              <div>
                                <span className="text-[8px] text-slate-400 font-extrabold block uppercase tracking-wider leading-none font-sans">Arrival Pick-Up</span>
                                <span className="text-[10px] text-slate-800 font-black uppercase font-sans">Rolls-Royce Phantom VIII</span>
                              </div>
                            </div>
                            <div className="bg-white/80 p-2.5 rounded-lg border border-indigo-100 flex items-center gap-2">
                              <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse flex-shrink-0"></div>
                              <div>
                                <span className="text-[8px] text-slate-400 font-extrabold block uppercase tracking-wider leading-none font-sans">Heli-Airport Transfer</span>
                                <span className="text-[10px] text-slate-800 font-black uppercase font-sans">Direct helipad lift to Hotel</span>
                              </div>
                            </div>
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-indigo-100/60">
                            <div className="flex items-center gap-1.5">
                              <PhoneCall className="w-3.5 h-3.5 text-blue-500 animate-pulse" />
                              <span className="text-[10px] text-slate-600 font-bold font-mono">VIP Verification line: {b.phone || "+61-401044335"}</span>
                            </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                toast.success("Connected to VIP Operations. Staff confirmed details & airport pick-up schedule.");
                              }}
                              className="self-start sm:self-auto px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-black text-[9px] uppercase tracking-widest rounded-lg transition-colors cursor-pointer font-sans shadow-xs"
                            >
                              Call to confirm transfer
                            </button>
                          </div>
                        </div>
                      ) : b.dispatchRecord ? (
                        <HotelDispatchReceiptPanel
                          dispatch={b.dispatchRecord}
                          onDispatched={(updated) => {
                            setLatestHotelDispatch(updated);
                            setBookingHistory((prev) =>
                              prev.map((item) =>
                                item.id === b.id ? { ...item, dispatchRecord: updated } : item
                              )
                            );
                          }}
                        />
                      ) : (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="text-xs text-slate-700 font-medium">
                              Front Desk &amp; Hotel PMS sync available for seamless arrival check-in.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const synced = await dispatchToHotelSystems({
                                hotelName: hotelNameClean,
                                location: b.location || "Australia",
                                guestName: b.guestName || guestFullName,
                                guestEmail: b.guestEmail || confirmationEmail,
                                guestPhone: b.phone || contactPhone,
                                checkInDate: b.checkInDate || checkInDate,
                                checkOutDate: b.checkOutDate || checkOutDate,
                                nights: b.nights || 1,
                                rooms: b.rooms || 1,
                                diningPackages: "Verified Executive Stay",
                                totalAmount: Math.abs(b.amount || 0),
                                currency: b.currency || "AUD",
                                paymentRailLabel: b.settlementRail || "Valourian Card",
                                authCode: b.reference || `VC-${Date.now().toString(36).toUpperCase()}`,
                                reference: b.id || `BKG-${Date.now()}`,
                                dispatchType: "pre_arrival_sync",
                                arrivalEta: "Confirmed Arrival · Zero Check-In Holds",
                              });
                              setLatestHotelDispatch(synced);
                              setBookingHistory((prev) =>
                                prev.map((item) =>
                                  item.id === b.id ? { ...item, dispatchRecord: synced } : item
                                )
                              );
                              toast.success(`Synced ${hotelNameClean} PMS & Front Desk (PNR ${synced.pmsConfirmation}).`);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#003580] hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            Sync Front Desk Now
                          </button>
                        </div>
                      )}

                      {/* Interactive PDF & Voucher Attachments section */}
                      <div className="border-t pt-3 border-slate-100 space-y-2">
                        <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block font-sans">Receipt & Verified Attachments</span>
                        
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 p-3 rounded-xl hover:bg-slate-100/80 transition-all">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 bg-red-100 text-red-600 rounded-xl flex items-center justify-center font-black text-xs flex-shrink-0 border border-red-200 shadow-xs">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-xs font-black text-slate-800 leading-snug font-sans">{attachmentName}</p>
                              <p className="text-[9px] text-slate-400 font-mono font-bold uppercase">{attachmentSize} • PDF DOCUMENT • SECURE GENERATED</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Interactive View Button */}
                            <button
                              type="button"
                              onClick={() => {
                                toast.info(`Accessing encrypted ledger file: ${attachmentName}...`);
                                setTimeout(() => {
                                  toast.success(`Showing verified reservation voucher on screen for check-in.`);
                                  handleDownloadVoucher(b);
                                }, 600);
                              }}
                              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-heavy text-[9px] uppercase tracking-wider rounded-lg transition-colors cursor-pointer font-sans hover:border-slate-400"
                            >
                              Show & Verify
                            </button>

                            {/* Share Button */}
                            <button
                              type="button"
                              onClick={() => {
                                const receiptText = `Here is the booking confirmation for ${hotelNameClean}. Check-In: ${b.checkInDate || "2026-06-16"} to Check-Out: ${b.checkOutDate || "2026-09-02"}.`;
                                if (navigator.share) {
                                  navigator.share({
                                    title: 'Booking Receipt',
                                    text: receiptText,
                                    url: window.location.href,
                                  }).catch(console.error);
                                } else {
                                  window.location.href = `mailto:?subject=Booking Receipt: ${hotelNameClean}&body=${encodeURIComponent(receiptText)}`;
                                }
                              }}
                              className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-heavy text-[9px] uppercase tracking-wider rounded-lg transition-colors cursor-pointer font-sans hover:border-slate-400"
                            >
                              <Share className="w-3.5 h-3.5 inline mr-1" /> Share
                            </button>
                            {/* Download Button */}
                            <button
                              type="button"
                              onClick={() => handleDownloadVoucher(b)}
                              className="p-1 px-2.5 bg-[#003580] hover:bg-blue-800 text-white font-heavy text-[9px] uppercase tracking-wider rounded-lg transition-all cursor-pointer flex items-center gap-1 font-sans font-black shadow-xs active:scale-95"
                            >
                              <Download className="w-3.5 h-3.5" /> Download
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </motion.div>
      ) : (
        <motion.div 
          key="booking-main-view"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="flex-1 flex flex-col pt-0"
        >
          
          {/* Main Booking.com Banner Container */}
          <div className="bg-[#003580] px-6 pb-10 pt-6">
            <h1 className="text-2xl sm:text-3xl font-black text-white mb-2 leading-none">Find your next sovereign stay</h1>
            <p className="text-blue-200 text-xs font-semibold mb-6">Search deals on luxury hotels, resort suites, and penthouses worldwide</p>
            
            {/* The Famous Booking.com Search Utility Rail */}
            <div className="bg-[#febb02] p-1.5 rounded-xl flex flex-col lg:flex-row gap-1 border border-amber-300 shadow-lg relative">
              
              {/* Destination Search Box */}
              <div className="flex-1 bg-white rounded-lg flex items-center px-3 py-2.5 gap-2 border border-slate-200">
                <MapPin className="w-5 h-5 text-[#003580] shrink-0" />
                <div className="w-full">
                  <span className="text-[8px] font-black uppercase text-slate-400 block tracking-wider leading-none">Destination</span>
                  <input 
                    type="text" 
                    id="booking-destination-input"
                    value={destination} 
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full text-slate-900 focus:outline-none font-black text-xs mt-0.5" 
                    placeholder="Where are you going?"
                  />
                </div>
              </div>

              {/* Calendars Check-In Select Box */}
              <div className="w-full lg:w-44 bg-white rounded-lg flex items-center px-3 py-2.5 gap-2 border border-slate-200">
                <Calendar className="w-5 h-5 text-[#003580] shrink-0" />
                <div className="w-full">
                  <span className="text-[8px] font-black uppercase text-slate-400 block tracking-wider leading-none">Check-In</span>
                  <input 
                    type="date" 
                    id="booking-checkin-date"
                    value={checkInDate}
                    onChange={handleCheckInChange}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full text-slate-900 focus:outline-none font-bold text-xs mt-0.5 font-mono cursor-pointer"
                  />
                </div>
              </div>

              {/* Calendars Check-Out Select Box */}
              <div className="w-full lg:w-44 bg-white rounded-lg flex items-center px-3 py-2.5 gap-2 border border-slate-200">
                <Calendar className="w-5 h-5 text-[#003580] shrink-0" />
                <div className="w-full">
                  <span className="text-[8px] font-black uppercase text-slate-400 block tracking-wider leading-none">Check-Out</span>
                  <input 
                    type="date" 
                    id="booking-checkout-date"
                    value={checkOutDate}
                    onChange={handleCheckOutChange}
                    min={checkInDate || new Date().toISOString().split('T')[0]}
                    className="w-full text-slate-900 focus:outline-none font-bold text-xs mt-0.5 font-mono cursor-pointer"
                  />
                </div>
              </div>

              {/* Interactive Guests count and Rooms dropdown rail */}
              <div className="w-full lg:w-56 bg-white rounded-lg flex items-center px-3 py-2.5 gap-2 border border-slate-200 relative">
                <User className="w-5 h-5 text-[#003580] shrink-0" />
                <div 
                  id="guests-toggle-region"
                  onClick={() => setShowGuestsDropdown(!showGuestsDropdown)} 
                  className="w-full cursor-pointer select-none"
                >
                  <span className="text-[8px] font-black uppercase text-slate-400 block tracking-wider leading-none">Guests & Rooms</span>
                  <p className="text-slate-900 font-extrabold text-[11px] mt-0.5 whitespace-nowrap">
                    {adultsCount} Adults • {childrenCount} Children • {roomsCount} Room{roomsCount > 1 ? 's' : ''}
                  </p>
                </div>

                {/* Floating Guest & Room picker Dropdown panel */}
                <AnimatePresence>
                  {showGuestsDropdown && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 10, scale: 0.95 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="absolute top-[105%] left-0 right-0 lg:w-64 bg-white border border-slate-200 rounded-xl shadow-2xl p-4 z-50 space-y-4"
                    >
                      <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">Configure Occupants</span>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setShowGuestsDropdown(false); }}
                          className="text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Adults counter */}
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="text-xs font-black text-slate-800">Adults</p>
                          <p className="text-[9px] text-slate-400 font-medium">Age 13 or above</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button 
                            onClick={() => setAdultsCount(Math.max(1, adultsCount - 1))}
                            className="w-7 h-7 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono font-black text-sm text-slate-800 w-5 text-center">{adultsCount}</span>
                          <button 
                            onClick={() => setAdultsCount(Math.min(10, adultsCount + 1))}
                            className="w-7 h-7 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Children counter */}
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="text-xs font-black text-slate-800">Children</p>
                          <p className="text-[9px] text-slate-400 font-medium">Age 0 to 12</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button 
                            onClick={() => setChildrenCount(Math.max(0, childrenCount - 1))}
                            className="w-7 h-7 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono font-black text-sm text-slate-800 w-5 text-center">{childrenCount}</span>
                          <button 
                            onClick={() => setChildrenCount(Math.min(10, childrenCount + 1))}
                            className="w-7 h-7 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Rooms counter */}
                      <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                        <div>
                          <p className="text-xs font-black text-slate-800">Rooms</p>
                          <p className="text-[9px] text-slate-400 font-medium font-sans">Required suites</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button 
                            onClick={() => setRoomsCount(Math.max(1, roomsCount - 1))}
                            className="w-7 h-7 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono font-black text-sm text-slate-800 w-5 text-center">{roomsCount}</span>
                          <button 
                            onClick={() => setRoomsCount(Math.min(5, roomsCount + 1))}
                            className="w-7 h-7 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-full flex items-center justify-center text-slate-700 font-bold transition-all cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <button 
                        id="close-guests-popover-btn"
                        onClick={() => setShowGuestsDropdown(false)}
                        className="w-full bg-[#003580] hover:bg-blue-800 text-white text-[10px] font-black uppercase py-2 rounded-lg cursor-pointer"
                      >
                        Done Setting Guests
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Submit Buttons */}
              <button 
                id="booking-search-submit-btn"
                onClick={handleSearch}
                className="bg-[#006ce4] hover:bg-[#0052ad] text-white font-black px-8 py-3.5 lg:py-0 rounded-lg text-sm transition-colors cursor-pointer select-none active:scale-98"
              >
                Search {activeService === "stays" ? "Stays" : activeService === "flights" ? "Flights" : activeService === "cars" ? "Cars" : "Dining"}
              </button>
            </div>
            
            {/* Status badge display */}
            <div className="mt-3 flex flex-wrap gap-2 items-center">
              {activeService === "stays" || activeService === "cars" ? (
                <>
                  <span className="text-[10px] bg-blue-900 border border-blue-800 px-2.5 py-1 rounded text-blue-200 font-sans font-bold flex items-center gap-1 leading-none uppercase tracking-wider">
                    <Calendar className="w-3 h-3 text-amber-400" />
                    {activeService === "stays" ? "Stay" : "Rental"} Duration: {calculatedNights} Day{calculatedNights > 1 ? 's' : ''}
                  </span>
                  {calculatedNights > 14 && activeService === "stays" && (
                    <span className="text-[9px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded font-black uppercase tracking-widest animate-pulse leading-none">
                      Extended Long Stay Rate Applied
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[10px] bg-blue-900 border border-blue-800 px-2.5 py-1 rounded text-blue-200 font-sans font-bold flex items-center gap-1 leading-none uppercase tracking-wider">
                  <Calendar className="w-3 h-3 text-amber-400" />
                  Date Selected: {new Date(checkInDate).toLocaleDateString("en-AU")}
                </span>
              )}
            </div>

          </div>

          <div className="flex-1 p-6 bg-slate-50 overflow-y-auto max-h-[500px]">
            {isSearching ? (
              <div className="flex flex-col items-center justify-center h-52 space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                <p className="text-slate-500 font-bold text-xs uppercase tracking-widest">Querying VIP Hotel Databases...</p>
              </div>
            ) : (
              <div className="max-w-4xl mx-auto">
                <AnimatePresence mode="wait">
                {confirmedBookingData ? (
                  /* Beautiful Stay Confirmation Card display right below/after successful submission/payment of order */
                  <motion.div 
                    key="booking-confirmed-card"
                    initial={{ opacity: 0, scale: 0.94, y: 15 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: -15 }}
                    transition={{ type: "spring", duration: 0.45, bounce: 0.2 }}
                    className="bg-white rounded-[1.5rem] shadow-xl border-2 border-emerald-500 overflow-hidden p-6 space-y-6"
                  >
                    <div className="flex flex-col items-center text-center pb-4 border-b border-slate-100">
                      <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-3">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <h2 className="text-xl font-black text-slate-800 uppercase tracking-tight">Stay Reservation Approved</h2>
                      <p className="text-xs text-slate-400 mt-1">Sovereign Travel Ledger Registry Complete</p>
                    </div>
                    
                    <div className="space-y-4 text-xs font-sans">
                      <div className="flex gap-4 items-start bg-slate-50 p-4 rounded-xl border border-slate-200">
                        <img src={confirmedBookingData.image} alt={confirmedBookingData.hotelName} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="%230f172a"/><text x="50%" y="52%" fill="%2338bdf8" font-family="sans-serif" font-size="14" font-weight="bold" text-anchor="middle">VALOURIAN STAY</text></svg>'; }} className="w-20 h-20 object-cover rounded-lg shrink-0 border border-slate-200" />
                        <div>
                          <h3 className="font-extrabold text-sm text-[#003580]">{confirmedBookingData.hotelName}</h3>
                          <p className="text-[10px] text-slate-400 mt-0.5">{confirmedBookingData.location}</p>
                          <p className="text-[10px] font-semibold text-slate-600 mt-1">{confirmedBookingData.nights} Nights • {confirmedBookingData.rooms} Room/s</p>
                        </div>
                      </div>
                      
                      <div className="space-y-2 border border-slate-200 rounded-xl p-4 bg-white shadow-xs">
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block pb-1 border-b border-slate-100">Ledger &amp; Check-In Details</span>
                        <div className="flex justify-between items-center py-1">
                          <span className="text-slate-500">Registered Guest:</span>
                          <span className="font-semibold text-slate-800">{confirmedBookingData.guestName || guestFullName}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-t border-slate-100">
                          <span className="text-slate-500">Contact Email:</span>
                          <span className="font-semibold text-slate-800">{confirmedBookingData.email}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-t border-slate-100">
                          <span className="text-slate-500">Contact Phone Number:</span>
                          <span className="font-mono font-black text-emerald-600 text-xs bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">{confirmedBookingData.phone}</span>
                        </div>
                        <div className="flex justify-between items-center py-1 border-t border-slate-100">
                          <span className="text-slate-500">Check-In / Check-Out:</span>
                          <span className="font-semibold text-slate-800">{confirmedBookingData.checkInDate} to {confirmedBookingData.checkOutDate}</span>
                        </div>
                        <div className="flex justify-between items-start py-1 border-t border-slate-100">
                          <span className="text-slate-500">Dining Packages:</span>
                          <span className="font-semibold text-slate-800 text-right max-w-[220px] truncate">{confirmedBookingData.diningPackages}</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t-2 border-dashed border-slate-200 items-baseline">
                          <span className="font-black text-slate-800 text-[10px] uppercase tracking-wider">Total Charge:</span>
                          <span className="font-mono font-black text-emerald-600 text-sm">{confirmedBookingData.currency} {confirmedBookingData.grandTotal.toLocaleString()}</span>
                        </div>
                      </div>

                      {confirmedBookingData.dispatchRecord && (
                        <HotelDispatchReceiptPanel
                          dispatch={confirmedBookingData.dispatchRecord}
                          onDispatched={(updated) => {
                            setLatestHotelDispatch(updated);
                            setConfirmedBookingData((prev: any) =>
                              prev ? { ...prev, dispatchRecord: updated, pmsConfirmation: updated.pmsConfirmation } : prev
                            );
                          }}
                        />
                      )}
                      
                      <div className="bg-emerald-50 text-emerald-800 border border-emerald-100 p-3 rounded-xl text-[10px] font-semibold flex items-center gap-1.5 justify-center">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" /> PMS PNR {confirmedBookingData.pmsConfirmation || "SYNCED"} &amp; Digital Key {confirmedBookingData.digitalKeyCode || "ACTIVE"} ready at Front Desk. Zero check-in holds.
                      </div>
                      
                      <button 
                        onClick={() => { setConfirmedBookingData(null); setSelectedHotel(null); }}
                        className="w-full bg-[#003580] hover:bg-blue-800 text-white text-xs font-black uppercase py-3 rounded-xl transition-all select-none cursor-pointer text-center tracking-widest font-sans"
                      >
                        Book Another Sovereign Stay
                      </button>
                    </div>
                  </motion.div>
                ) : selectedHotel ? (
                  
                  /* Detailed View card with included Foods Packages select sliders and dynamic ledger calculation */
                  <motion.div 
                    key={`selected-hotel-${selectedHotel.id}`}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="bg-white rounded-[1.5rem] shadow-xl border border-slate-200 overflow-hidden"
                  >
                    <div className="h-56 w-full bg-slate-200 overflow-hidden relative">
                       <img src={selectedHotel.image} alt={selectedHotel.name} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="%230f172a"/><text x="50%" y="52%" fill="%2338bdf8" font-family="sans-serif" font-size="24" font-weight="bold" text-anchor="middle">LUXURY SUITE</text></svg>'; }} className="w-full h-full object-cover" />
                       <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-6">
                          <div>
                            <div className="flex items-center gap-1.5 mb-1 bg-amber-400 text-[#003580] w-fit px-2 py-0.5 rounded text-[9px] font-extrabold uppercase tracking-widest">
                              <Star className="w-2.5 h-2.5 fill-current" /> LUXURY PARTNER SELECT
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-none">{selectedHotel.name}</h2>
                          </div>
                       </div>
                    </div>
                    
                    <div className="p-6 space-y-6">
                      
                      <div className="flex justify-between items-start gap-4 pb-4 border-b border-slate-100">
                         <div className="space-y-1">
                            <div className="flex items-center gap-1 text-slate-500">
                               <MapPin className="w-4 h-4 text-red-500" />
                               <span className="text-xs font-bold underline">{selectedHotel.location}</span>
                            </div>
                            <p className="text-slate-600 text-xs sm:text-sm leading-relaxed pt-1">{selectedHotel.description}</p>
                         </div>
                         <div className="text-right shrink-0">
                            <div className="flex items-center gap-1 bg-[#003580] text-amber-400 px-2.5 py-1 rounded-lg mb-1 shadow-xs font-bold text-xs w-fit ml-auto">
                               <span className="font-extrabold text-white text-sm">{selectedHotel.rating}</span>
                               <span>★</span>
                            </div>
                            <span className="text-[10px] text-slate-400 font-medium block">{selectedHotel.reviews} user reviews</span>
                            <div className="flex gap-0.5 mt-1.5 justify-end">
                              {[...Array(selectedHotel.stars || 5)].map((_, i) => (
                                <Star key={`hotel-star-${i}`} className="w-3 h-3 text-amber-400 fill-amber-400" />
                              ))}
                            </div>
                         </div>
                      </div>

                      {/* Interactive included features list */}
                      <div className="space-y-2">
                        <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Standard Included Amenities</span>
                        <div className="flex flex-wrap gap-2">
                          {selectedHotel.amenities?.map((amenity: string, index: number) => (
                            <span key={`hotel-amenity-${amenity}-${index}`} className="text-[10px] bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                              {amenity.includes("Pool") && <Waves className="w-3 h-3 text-cyan-500" />}
                              {!amenity.includes("Pool") && <ShieldCheck className="w-3 h-3 text-emerald-500" />}
                              {amenity}
                            </span>
                          )) || <span className="text-xs text-slate-500">Includes High Tea, Complimentary Shuttle, Private Concierge</span>}
                        </div>
                      </div>

                      {/* Interactive Included Catering Packages / Food Board Selection */}
                      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4.5 space-y-3.5">
                        <div className="flex items-center gap-1.5 pb-2 border-b border-slate-200">
                          <ChefHat className="w-4.5 h-4.5 text-blue-600" />
                          <div>
                            <span className="text-[10px] font-black uppercase text-blue-900 block tracking-widest leading-none">CATERING PACKAGES & FOOD BAR</span>
                            <span className="text-[9px] text-slate-400">Add dynamic 5-star catering packages to your room reservations</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                          
                          {/* Breakfast package check box */}
                          <div 
                            id="breakfast-pkg-container"
                            onClick={toggleBreakfastSetting}
                            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                              includeBreakfast 
                                ? "bg-blue-50/70 border-blue-500 text-blue-950" 
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                            } ${includeAllInclusive ? "opacity-50 pointer-events-none" : ""}`}
                          >
                            <input 
                              type="checkbox" 
                              checked={includeBreakfast && !includeAllInclusive}
                              onChange={() => {}} // Controlled by container div click
                              className="mt-1 cursor-pointer"
                              disabled={includeAllInclusive}
                            />
                            <div>
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-black">Daily Hot Buffet Breakfast</span>
                                <Coffee className="w-3 h-3 text-amber-600" />
                              </div>
                              <p className="text-[9px] text-slate-400 leading-tight mt-0.5">Bottomless single-origin coffee, local organic bakery basket, and live fresh eggs station.</p>
                              <span className="text-[9px] font-black text-blue-800 block mt-1">+AUD $45 / guest / night</span>
                            </div>
                          </div>

                          {/* Lunch package check box */}
                          <div 
                            id="lunch-pkg-container"
                            onClick={toggleLunchSetting}
                            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                              includeLunch 
                                ? "bg-blue-50/70 border-blue-500 text-blue-950" 
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                            } ${includeAllInclusive ? "opacity-50 pointer-events-none" : ""}`}
                          >
                            <input 
                              type="checkbox" 
                              checked={includeLunch && !includeAllInclusive}
                              onChange={() => {}}
                              className="mt-1 cursor-pointer"
                              disabled={includeAllInclusive}
                            />
                            <div>
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-black">Executive 3-Course Lunch</span>
                                <Utensils className="w-3 h-3 text-[#003580]" />
                              </div>
                              <p className="text-[9px] text-slate-400 leading-tight mt-0.5">VIP reserved fine seating in the hotel dining room overlooking the skyline.</p>
                              <span className="text-[9px] font-black text-blue-800 block mt-1">+AUD $75 / guest / night</span>
                            </div>
                          </div>

                          {/* Dinner package check box */}
                          <div 
                            id="dinner-pkg-container"
                            onClick={toggleDinnerSetting}
                            className={`p-3 rounded-xl border transition-all cursor-pointer flex items-start gap-2.5 ${
                              includeDinner 
                                ? "bg-blue-50/70 border-blue-500 text-blue-950" 
                                : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                            } ${includeAllInclusive ? "opacity-50 pointer-events-none" : ""}`}
                          >
                            <input 
                              type="checkbox" 
                              checked={includeDinner && !includeAllInclusive}
                              onChange={() => {}}
                              className="mt-1 cursor-pointer"
                              disabled={includeAllInclusive}
                            />
                            <div>
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-black">Gourmet Degustation Dinner</span>
                                <ChefHat className="w-3 h-3 text-purple-600" />
                              </div>
                              <p className="text-[9px] text-slate-400 leading-tight mt-0.5">5-course luxury tasting menu with vintage sommelier wine paring included.</p>
                              <span className="text-[9px] font-black text-blue-800 block mt-1">+AUD $150 / guest / night</span>
                            </div>
                          </div>

                          {/* ALL-INCLUSIVE SUPER DEAL package check box */}
                          <div 
                            id="all-pkg-container"
                            onClick={toggleAllInclusiveDeal}
                            className={`p-3 rounded-xl border border-dashed transition-all cursor-pointer flex items-start gap-2.5 ${
                              includeAllInclusive 
                                ? "bg-amber-500/10 border-amber-500 text-amber-950 ring-2 ring-amber-500/20" 
                                : "bg-amber-500/[0.02] border-amber-300 text-slate-700 hover:bg-amber-50/50"
                            }`}
                          >
                            <input 
                              type="checkbox" 
                              checked={includeAllInclusive}
                              onChange={() => {}}
                              className="mt-1 cursor-pointer accent-amber-500"
                            />
                            <div>
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-black text-amber-800 flex items-center gap-0.5">
                                  VIP All-Inclusive Food Board
                                </span>
                                <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                              </div>
                              <p className="text-[9px] leading-tight mt-0.5">Includes full breakfast buffet, fine executive lunch, chef degustation dinner, and top-shelf complimentary cocktails.</p>
                              <div className="flex items-center gap-1.5 mt-1">
                                <span className="text-[9px] font-black text-amber-800 bg-amber-200 px-1 py-0.2 rounded font-mono uppercase">SAVE 15% BUNDLE</span>
                                <span className="text-[9px] font-black text-slate-900 font-mono">+AUD $220 / guest / night</span>
                              </div>
                            </div>
                          </div>

                        </div>

                        {/* Uber Executive Transit & Airport Transfer Add-on with Scenic Route Detour */}
                        <div className="mt-3.5 bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 border border-slate-700 rounded-2xl p-4 text-white shadow-xl space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                              <div className="w-10 h-10 rounded-xl bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 flex items-center justify-center shrink-0 shadow-md">
                                <Car className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <h4 className="text-xs font-black text-white uppercase tracking-wider">Uber Executive Airport & City Transit</h4>
                                  <span className="text-[9px] bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.5 rounded font-bold font-mono">
                                    BLACK SUV
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-300 mt-0.5 leading-tight">
                                  Private chauffeured airport and city transfer directly to {selectedHotel.name}.
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                const nextTransit = !includeUberTransit;
                                setIncludeUberTransit(nextTransit);
                                if (nextTransit) {
                                  toast.success("Uber Executive Transit added to reservation!");
                                } else {
                                  toast.info("Uber Transit removed.");
                                }
                              }}
                              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap self-start sm:self-auto ${
                                includeUberTransit 
                                  ? "bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20" 
                                  : "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600"
                              }`}
                            >
                              {includeUberTransit ? "Transit Included (AUD $85)" : "+ Add Uber Transit ($85)"}
                            </button>
                          </div>

                          {/* Scenic Route Detour Control Card */}
                          <div className="bg-slate-950/70 border border-slate-800/90 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                  <Compass className="w-3.5 h-3.5 text-cyan-400" />
                                  Scenic Route Detour (Uber Transit)
                                </span>
                                {isScenicRouteEnabled && (
                                  <span className="text-[8px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 rounded font-mono font-bold">
                                    Randomized Waypoints Active
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-slate-400 leading-tight">
                                Modifies the transit route path generation to add randomized scenic coastal, botanical, and panoramic viewpoints.
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                id="toggle-scenic-route-btn"
                                type="button"
                                onClick={() => {
                                  const nextState = !isScenicRouteEnabled;
                                  setIsScenicRouteEnabled(nextState);
                                  setShowMap(true);
                                  if (nextState) {
                                    toast.success("Scenic Route Detour Activated: Added randomized panoramic waypoints!");
                                  } else {
                                    toast.info("Direct Route Path restored.");
                                  }
                                }}
                                className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer shadow-md ${
                                  isScenicRouteEnabled
                                    ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 shadow-cyan-500/30"
                                    : "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                                }`}
                              >
                                <Compass className="w-3.5 h-3.5" />
                                {isScenicRouteEnabled ? "Scenic Detour: ON" : "Toggle Scenic Route"}
                              </button>

                              {isScenicRouteEnabled && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setScenicWaypointSeed(s => s + 1);
                                    setShowMap(true);
                                    toast.success("Re-randomized scenic waypoints and updated detour geometry!");
                                  }}
                                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-400 border border-slate-700 transition-colors cursor-pointer"
                                  title="Shuffle & regenerate randomized waypoints"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Local Area Map with Scenic Route Controls */}
                      <div className="pt-2 space-y-2">
                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <button 
                            onClick={() => setShowMap(!showMap)} 
                            className="flex-1 px-4 py-2.5 bg-[#003580] hover:bg-blue-800 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
                          >
                            <Map className="w-4 h-4" /> {showMap ? 'Hide Local Area & Attractions Map' : 'Explore Local Area & Transit Map'}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const nextState = !isScenicRouteEnabled;
                              setIsScenicRouteEnabled(nextState);
                              setShowMap(true);
                              if (nextState) {
                                toast.success("Scenic Route Detour Activated: Added randomized panoramic waypoints!");
                              } else {
                                toast.info("Direct Route Path restored.");
                              }
                            }}
                            className={`px-3.5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer border ${
                              isScenicRouteEnabled 
                                ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 border-cyan-400 shadow-md shadow-cyan-500/20" 
                                : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            <Compass className="w-4 h-4" />
                            {isScenicRouteEnabled ? "Scenic Detour: ON" : "Scenic Route (Uber Transit)"}
                          </button>
                        </div>

                        <AnimatePresence>
                          {showMap && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: 'auto' }}
                              exit={{ opacity: 0, height: 0 }}
                              transition={{ duration: 0.3 }}
                              className="overflow-hidden"
                            >
                              <HotelMapViewer 
                                hotelName={selectedHotel.name} 
                                hotelLocation={selectedHotel.location} 
                                scenicRoute={isScenicRouteEnabled}
                                onToggleScenicRoute={() => setIsScenicRouteEnabled(prev => !prev)}
                                waypointSeed={scenicWaypointSeed}
                                onRegenerateWaypoints={() => setScenicWaypointSeed(s => s + 1)}
                              />
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                      
                      {/* Interactive Ledger billing calculation break-down */}
                      <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-5 mb-2">
                        <h3 className="font-extrabold text-slate-900 text-sm mb-3.5 flex items-center justify-between">
                          <span className="flex items-center gap-2 text-[#003580] uppercase tracking-wider text-xs"><CreditCard className="w-4 h-4 text-[#003580]" /> Ledger invoice calculation</span>
                          <span className="text-[8px] bg-emerald-500 text-white font-extrabold px-1.5 py-0.5 rounded uppercase">Clearing Desk: Verified</span>
                        </h3>
                        
                        <div className="space-y-2.5 text-xs">
                          <div className="flex justify-between text-slate-600 font-medium">
                            <span>Base Stay Total ({roomsCount} Room x {calculatedNights} Night x AUD ${selectedHotel.price}):</span>
                            <span className="font-mono font-bold text-slate-800">${formatConverted(selectedHotel.price * calculatedNights * roomsCount)}</span>
                          </div>

                          {foodPackagesSubtotal > 0 && (
                            <div className="flex justify-between text-slate-600 font-medium">
                              <span className="flex items-center gap-1 text-emerald-700">
                                🍕 Added Catering ({totalGuests} guests x {calculatedNights} nights @ AUD ${getPackagesPricePerGuestPerNight()}):
                              </span>
                              <span className="font-mono font-bold text-slate-800">${formatConverted(foodPackagesSubtotal)}</span>
                            </div>
                          )}

                          <div className="flex justify-between text-slate-600 font-medium font-sans">
                            <span>Service Surcharge & Tourism Luxury Levy (10%):</span>
                            <span className="font-mono font-bold text-slate-800">${formatConverted(taxAddition)}</span>
                          </div>

                          <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                            <span className="text-xs font-black text-slate-800 uppercase tracking-widest">Sovereign Grand Settled Total:</span>
                            <span className="text-lg font-black text-[#003580] font-mono">${formatConverted(bookingGrandTotal)}</span>
                          </div>
                        </div>

                        {/* Interactive Guest Identity & Channel Billing Inputs */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-200 text-xs">
                          <div>
                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider block mb-1">Guest Check-In Legal Name (ID Match)</label>
                            <input
                              type="text"
                              value={guestFullName}
                              onChange={(e) => setGuestFullName(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 focus:border-[#003580] focus:outline-none font-semibold text-slate-800"
                              placeholder="e.g. Mr. Asim Aryal"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider block mb-1">Confirmation Email</label>
                            <input
                              type="email"
                              value={confirmationEmail}
                              onChange={(e) => setConfirmationEmail(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 focus:border-[#003580] focus:outline-none font-semibold text-slate-800"
                              placeholder="e.g. asim.nsw@gmail.com"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-wider block mb-1">Contact Phone Number (Front Desk SMS)</label>
                            <input
                              type="tel"
                              value={contactPhone}
                              onChange={(e) => setContactPhone(e.target.value)}
                              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-2 focus:border-[#003580] focus:outline-none font-semibold text-slate-800 font-mono"
                              placeholder="e.g. +61-401044335"
                            />
                          </div>
                        </div>

                        <div className="mt-4">
                          <HotelCheckInReadinessCard
                            hotelName={selectedHotel.name}
                            hotelLocation={selectedHotel.location}
                            readiness={checkInReadiness}
                          />
                        </div>

                        {/* Card & Facility Settlement Rail + 1-Tap Benefit Vouchers */}
                        <div className="mt-4 pt-3 border-t border-slate-200 space-y-3">
                          {availableVouchers.length > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                                  Cardholder Suite Credits Available
                                </div>
                                <div className="text-xs font-semibold text-amber-950">
                                  {appliedVoucher
                                    ? `Applied ${appliedVoucher.code} (-$${appliedVoucher.amountAUD.toLocaleString()} AUD)`
                                    : `${availableVouchers[0].title} (${availableVouchers[0].code})`}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setAppliedVoucher(appliedVoucher ? null : availableVouchers[0])
                                }
                                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#003580] text-white text-[11px] font-bold cursor-pointer"
                              >
                                {appliedVoucher ? "Remove Credit" : `Apply -$${availableVouchers[0].amountAUD.toLocaleString()}`}
                              </button>
                            </div>
                          )}
                          <UniversalPaymentRailSelector
                            theme="light"
                            rail={paymentRail}
                            onRailChange={setPaymentRail}
                            selectedCardId={bookingCards[selectedBookingCardIndex]?.id || ""}
                            onSelectCardId={(cid) => {
                              const idx = bookingCards.findIndex((c) => c.id === cid);
                              if (idx >= 0) setSelectedBookingCardIndex(idx);
                            }}
                            selectedFacilityId={selectedFacilityId}
                            onSelectFacilityId={setSelectedFacilityId}
                            amountAUD={Math.max(0, bookingGrandTotal - (appliedVoucher?.amountAUD || 0))}
                            vaultBalanceAUD={balances[selectedHotel?.currency || "AUD"] ?? balances.AUD ?? 0}
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <CreditCard className="w-4 h-4 text-[#003580]" />
                              <span className="text-xs font-black uppercase text-slate-800 tracking-wider">Settlement Virtual Card Preview</span>
                            </div>
                            <span className="text-[9px] bg-blue-100 text-[#003580] font-extrabold px-2 py-0.5 rounded-full font-mono uppercase">
                              Active Route: {bookingCards[selectedBookingCardIndex]?.network || 'Visa'} (*{bookingCards[selectedBookingCardIndex]?.last4 || '4242'})
                            </span>
                          </div>

                          {/* Card Selection Pills */}
                          <div className="flex items-center gap-2 overflow-x-auto pb-1">
                            {bookingCards.map((card, idx) => {
                              const isSelected = selectedBookingCardIndex === idx;
                              return (
                                <motion.button
                                  whileHover={{ scale: 1.02 }}
                                  whileTap={{ scale: 0.98 }}
                                  key={`booking-card-${card.id || 'card'}-${idx}`}
                                  type="button"
                                  onClick={() => setSelectedBookingCardIndex(idx)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer border ${
                                    isSelected 
                                      ? "bg-[#003580] text-white border-[#003580] shadow-sm" 
                                      : "bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                                  }`}
                                >
                                  <span>{card.network || 'Card'}</span>
                                  <span className="font-mono text-[10px] opacity-80">*{card.last4 || card.cardNumber?.replace(/\s+/g, '').slice(-4) || '4242'}</span>
                                  {isSelected && <Check className="w-3 h-3 text-amber-400" />}
                                </motion.button>
                              );
                            })}
                          </div>

                          {/* Realistic Virtual Card Display with Framer Motion layout */}
                          {(() => {
                            const curCard = bookingCards[selectedBookingCardIndex] || bookingCards[0] || {
                              network: "Visa",
                              last4: "4242",
                              fullNumber: "4242 4242 4242 4242",
                              holder: "ASIM ARYAL",
                              expiry: "12/28",
                              balance: 15000
                            };
                            const isMastercard = (curCard.network || '').toLowerCase().includes('mastercard');
                            const isAmex = (curCard.network || '').toLowerCase().includes('amex') || (curCard.network || '').toLowerCase().includes('american');

                            const cardBg = isMastercard 
                              ? "bg-gradient-to-tr from-stone-900 via-neutral-900 to-amber-950 border-amber-500/40 text-white" 
                              : isAmex 
                              ? "bg-gradient-to-tr from-slate-900 via-zinc-800 to-stone-900 border-amber-300/50 text-white" 
                              : "bg-gradient-to-tr from-[#001f4d] via-[#003580] to-slate-950 border-blue-400/40 text-white";

                            const displayNum = isCardNumberRevealed 
                              ? (curCard.fullNumber || `4242 4242 4242 ${curCard.last4 || '4242'}`)
                              : `•••• •••• •••• ${curCard.last4 || '4242'}`;

                            return (
                              <motion.div 
                                layout
                                initial={{ opacity: 0, scale: 0.98 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ duration: 0.25 }}
                                className={`rounded-2xl p-4 sm:p-5 border shadow-xl relative overflow-hidden ${cardBg}`}
                              >
                                {/* Holographic background accent */}
                                <div className="absolute -top-16 -right-16 w-44 h-44 bg-gradient-to-br from-white/10 to-transparent rounded-full blur-2xl pointer-events-none" />
                                <div className="absolute -bottom-16 -left-16 w-44 h-44 bg-gradient-to-tr from-amber-400/10 to-transparent rounded-full blur-2xl pointer-events-none" />

                                {/* Top Row: EMV Chip, NFC, and Brand */}
                                <div className="flex items-center justify-between mb-4 relative z-10">
                                  <div className="flex items-center gap-3">
                                    {/* Golden Metallic Chip */}
                                    <div className="w-9 h-6 rounded-md bg-gradient-to-br from-amber-300 via-amber-400 to-amber-600 p-0.5 shadow-sm border border-amber-200/50 flex flex-col justify-between">
                                      <div className="h-1 border-b border-amber-700/30"></div>
                                      <div className="h-1 border-b border-amber-700/30"></div>
                                    </div>
                                    {/* Contactless Wave */}
                                    <div className="flex items-center text-amber-300/80">
                                      <Wifi className="w-4 h-4 rotate-90" />
                                    </div>
                                    <span className="text-[10px] font-mono font-bold tracking-widest text-blue-200/80 uppercase">VALOURIAN V-PAY</span>
                                  </div>
                                  
                                  {/* Network Logo styling */}
                                  <div className="text-right">
                                    {isMastercard ? (
                                      <div className="flex items-center -space-x-2">
                                        <div className="w-5 h-5 rounded-full bg-red-600/90 shadow-sm" />
                                        <div className="w-5 h-5 rounded-full bg-amber-500/90 shadow-sm" />
                                      </div>
                                    ) : isAmex ? (
                                      <span className="text-xs font-black tracking-widest text-amber-300 uppercase font-mono">AMEX CENTURION</span>
                                    ) : (
                                      <span className="text-base font-black italic tracking-wider text-white font-sans">VISA</span>
                                    )}
                                  </div>
                                </div>

                                {/* Card Number Row with Eye Toggle & Copy */}
                                <div className="my-3 relative z-10 flex items-center justify-between">
                                  <span className="font-mono text-base sm:text-lg font-bold tracking-[0.2em] text-white select-all">
                                    {displayNum}
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setIsCardNumberRevealed(!isCardNumberRevealed)}
                                      className="p-1 rounded-md hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer"
                                      title={isCardNumberRevealed ? "Hide Card Digits" : "Reveal Full Card Digits"}
                                    >
                                      {isCardNumberRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText(curCard.fullNumber || `424242424242${curCard.last4 || '4242'}`);
                                        toast.success("Card number copied to clipboard!");
                                      }}
                                      className="p-1 rounded-md hover:bg-white/10 text-white/80 hover:text-white transition-colors cursor-pointer"
                                      title="Copy Card Number"
                                    >
                                      <Copy className="w-4 h-4" />
                                    </button>
                                  </div>
                                </div>

                                {/* Bottom Row: Cardholder, Expiry, Rolling CVV & Balance */}
                                <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-white/15 relative z-10 text-[11px]">
                                  <div>
                                    <span className="text-[8px] uppercase tracking-widest text-white/60 font-semibold block leading-none mb-0.5">Cardholder</span>
                                    <span className="font-mono font-bold tracking-wider text-white uppercase text-xs">{curCard.holder || 'ASIM ARYAL'}</span>
                                  </div>
                                  <div>
                                    <span className="text-[8px] uppercase tracking-widest text-white/60 font-semibold block leading-none mb-0.5">Expires</span>
                                    <span className="font-mono font-bold text-white text-xs">{curCard.expiry || '12/28'}</span>
                                  </div>
                                  <div>
                                    <span className="text-[8px] uppercase tracking-widest text-white/60 font-semibold block leading-none mb-0.5">Dynamic CVV</span>
                                    <span className="font-mono font-bold text-amber-300 text-xs bg-black/30 px-1.5 py-0.5 rounded border border-amber-400/30 flex items-center gap-1">
                                      <Shield className="w-2.5 h-2.5" />
                                      {dynamicOtp.split(' ')[0]}
                                    </span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[8px] uppercase tracking-widest text-white/60 font-semibold block leading-none mb-0.5">Ledger Balance</span>
                                    <span className="font-mono font-extrabold text-emerald-300 text-xs">
                                      AUD ${curCard.balance?.toLocaleString() || '15,000'}
                                    </span>
                                  </div>
                                </div>
                              </motion.div>
                            );
                          })()}

                          {/* High-Visibility QR-Based POS Verification Overlay Banner */}
                          <div className="p-3.5 bg-gradient-to-r from-blue-900/10 via-amber-500/10 to-blue-900/10 border border-blue-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-[#003580] text-amber-400 flex items-center justify-center shrink-0 shadow-md">
                                <QrCode className="w-5 h-5 animate-pulse" />
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-black text-slate-900">Affiliated POS Terminal Clearance</span>
                                  <span className="text-[8px] bg-emerald-100 text-emerald-800 font-extrabold px-1.5 py-0.5 rounded uppercase font-mono">
                                    POS Ready
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
                                  Instant QR verification at affiliated hotel front desk, lounge, valet, and partner POS terminals.
                                </p>
                              </div>
                            </div>
                            <motion.button
                              whileHover={{ scale: 1.03 }}
                              whileTap={{ scale: 0.97 }}
                              type="button"
                              id="open-pos-qr-overlay-btn"
                              onClick={() => setShowQrModal(true)}
                              className="px-3.5 py-2.5 bg-[#003580] hover:bg-blue-800 text-amber-300 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer border border-amber-400/30 whitespace-nowrap"
                            >
                              <QrCode className="w-4 h-4 text-amber-400" />
                              <span>Open POS QR Code</span>
                            </motion.button>
                          </div>
                        </div>
                      </div>

                      {/* Confirmation and Back controls */}
                      <div className="flex flex-col sm:flex-row gap-3">
                        <button 
                          onClick={() => setSelectedHotel(null)}
                          className="flex-1 py-3 text-slate-600 font-black bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors select-none cursor-pointer text-xs uppercase"
                        >
                          Back to Stays list
                        </button>
                        <button 
                          id="confirm-pay-booking-btn"
                          onClick={handleBook}
                          disabled={isProcessing}
                          className="flex-1 py-3 text-white font-black bg-[#006ce4] hover:bg-[#0052ad] rounded-xl transition-all shadow-md flex items-center justify-center gap-2 select-none cursor-pointer text-xs uppercase"
                        >
                          {isProcessing ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Clearing sovereign debit...</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-amber-400" />
                              <span>Confirm Stay (Deduct ${formatConverted(bookingGrandTotal)})</span>
                            </>
                          )}
                        </button>
                      </div>

                    </div>
                  </motion.div>
                ) : (
                  
                  /* Search list grid displaying results */
                  <motion.div 
                    key={`search-list-${activeService}`}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -15 }}
                    transition={{ duration: 0.25 }}
                    className="space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-2 border-b border-slate-200 gap-2">
                      <h3 className="text-base font-black uppercase text-slate-700 tracking-wider">
                        Luxury {activeService} found in {destination}
                      </h3>
                      {activeService === "stays" ? (
                        <button
                          type="button"
                          id="toggle-stays-cluster-map-btn"
                          onClick={() => setShowResultsMap((prev) => !prev)}
                          className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                            showResultsMap
                              ? 'bg-[#003580] text-white border-[#003580]'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <Map className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{showResultsMap ? `Hide Map (${hotels.length})` : `Clustered Map View (${hotels.length})`}</span>
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500 font-bold uppercase tracking-wider mr-1">Filter:</span>
                          <button 
                            onClick={() => setMinRatingFilter(0)} 
                            className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold rounded-lg transition-colors cursor-pointer ${minRatingFilter === 0 ? 'bg-[#003580] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                          >
                            All
                          </button>
                          <button 
                            onClick={() => setMinRatingFilter(4.8)} 
                            className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold rounded-lg transition-colors cursor-pointer ${minRatingFilter === 4.8 ? 'bg-[#003580] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                          >
                            4.8+ Stars
                          </button>
                          <button 
                            onClick={() => setMinRatingFilter(5)} 
                            className={`px-3 py-1.5 text-[10px] sm:text-xs font-bold rounded-lg transition-colors cursor-pointer ${minRatingFilter === 5 ? 'bg-amber-500 text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                          >
                            ★ 5 Star Only
                          </button>
                        </div>
                      )}
                    </div>

                    {activeService === "stays" && (
                      <BookingHotelFilters
                        filters={hotelFilters}
                        onChange={setHotelFilters}
                        onReset={() => setHotelFilters(DEFAULT_HOTEL_FILTERS)}
                        totalCount={allDestinationHotels.length}
                        matchedCount={hotels.length}
                        currencyCode={globalCur}
                        formatConverted={formatConverted}
                      />
                    )}

                    {activeService === "stays" && showResultsMap && hotels.length > 0 && (
                      <HotelMapViewer
                        hotels={hotels}
                        destinationLabel={destination}
                        currencyCode={globalCur}
                        formatConverted={formatConverted}
                        onSelectHotel={(hotel) => {
                          setSelectedHotel(hotel);
                          setShowMap(false);
                          setIncludeBreakfast(false);
                          setIncludeLunch(false);
                          setIncludeDinner(false);
                          setIncludeAllInclusive(false);
                        }}
                      />
                    )}

                    {activeService === "stays" && comparedHotels.length > 0 && (() => {
                      const cmpPrices = comparedHotels.map((h) => h.price);
                      const minCmpPrice = Math.min(...cmpPrices);
                      const maxCmpPrice = Math.max(...cmpPrices);
                      const cmpSpread = maxCmpPrice - minCmpPrice;
                      const sharedAmenitiesCount =
                        comparedHotels.length >= 2
                          ? (comparedHotels[0].amenities || []).filter((am) =>
                              comparedHotels.every((h) =>
                                (h.amenities || []).some(
                                  (a) => a.trim().toLowerCase() === am.trim().toLowerCase()
                                )
                              )
                            ).length
                          : 0;

                      return (
                        <div
                          id="hotel-compare-toolbar"
                          className="bg-white border border-blue-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-bold text-slate-900">
                              {comparedHotels.length} hotel{comparedHotels.length > 1 ? 's' : ''} selected for comparison
                              {comparedHotels.length < 2 ? (
                                <span className="font-normal text-slate-500"> · Pick at least 1 more to compare side by side</span>
                              ) : (
                                <span className="font-mono font-semibold text-[#003580] tabular-nums">
                                  {' '}· {cmpSpread > 0 ? `${globalCur} ${formatConverted(cmpSpread)}/night spread` : 'Equal nightly rate'} · {sharedAmenitiesCount} shared amenit{sharedAmenitiesCount === 1 ? 'y' : 'ies'}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {comparedHotels.map((h) => h.name).join(' · ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setComparedHotels([])}
                              className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Clear
                            </button>
                            <button
                              type="button"
                              id="open-hotel-comparison-btn"
                              disabled={comparedHotels.length < 2}
                              onClick={() => setShowComparisonModal(true)}
                              className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                                comparedHotels.length >= 2
                                  ? 'bg-[#003580] hover:bg-blue-800 text-white cursor-pointer'
                                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Compare Side-by-Side ({comparedHotels.length})</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {activeService === "stays" && hotels.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                        <p className="text-sm font-bold text-slate-900">No hotels match these filter settings</p>
                        <p className="text-xs text-slate-500">
                          Widen your nightly price range, distance, rating, or clear selected amenities in {destination}.
                        </p>
                        <button
                          type="button"
                          onClick={() => setHotelFilters(DEFAULT_HOTEL_FILTERS)}
                          className="px-4 py-2 bg-[#003580] hover:bg-blue-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          Reset All Filters
                        </button>
                      </div>
                    ) : (
                    <AnimatePresence mode="popLayout">
                    {(activeService === "stays"
                      ? hotels
                      : activeDataList.filter((item: any) => (item.stars || item.rating || 0) >= minRatingFilter)
                    ).map((item: any, idx: number) => {
                      const isCompared = activeService === "stays" && comparedHotels.some((h) => h.id === item.id);
                      return (
                      <motion.div 
                        layout
                        initial={{ opacity: 0, y: 16, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.28, delay: idx * 0.03 }}
                        whileHover={{ y: -3, boxShadow: '0 12px 28px -5px rgba(0, 0, 0, 0.12), 0 8px 10px -6px rgba(0, 0, 0, 0.06)' }} 
                        key={`${item.id || 'booking'}-${idx}`} 
                        className={`bg-white rounded-2xl border flex flex-col sm:flex-row overflow-hidden hover:shadow-lg transition-all duration-300 ${
                          isCompared ? 'border-blue-600 ring-2 ring-blue-500/20' : 'border-slate-200'
                        }`}
                      >
                        <div className="w-full sm:w-64 h-48 bg-slate-100 relative overflow-hidden shrink-0">
                          <img src={item.image} alt={item.name} loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="%230f172a"/><text x="50%" y="52%" fill="%2338bdf8" font-family="sans-serif" font-size="18" font-weight="bold" text-anchor="middle">SOVEREIGN HOTEL</text></svg>'; }} className="w-full h-full object-cover transition-transform duration-500 hover:scale-105" />
                          <div className="absolute top-3 left-3 bg-[#003580] text-amber-400 font-extrabold px-2 py-0.5 rounded text-[8px] tracking-wider uppercase">
                            VIP CHOICE
                          </div>
                        </div>
                        <div className="flex-1 p-5 flex flex-col justify-between relative">
                          <div className="absolute top-4 right-4 flex items-center gap-0.5 bg-blue-50 text-[#003580] px-2 py-0.5 rounded border border-blue-100 text-xs font-black font-mono tabular-nums">
                            <span>{item.rating}</span>
                            <span className="text-amber-500">★</span>
                          </div>

                          <div className="space-y-1.5 pr-12">
                            <div className="flex items-center gap-1 flex-wrap">
                              <h4 className="text-base font-black text-[#003580] leading-none">{item.name}</h4>
                              <div className="flex shrink-0">
                                {[...Array(item.stars || 5)].map((_, i) => (
                                  <Star key={`item-star-${item.id || 'hotel'}-${i}`} className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                ))}
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="underline font-medium hover:text-blue-700 cursor-pointer">{item.location}</span>
                              {typeof item.distanceFromCenterKm === 'number' && (
                                <span className="font-mono tabular-nums">
                                  <span aria-hidden="true">· </span>
                                  {item.distanceFromCenterKm.toFixed(1)} km from city center
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed font-medium">{item.description}</p>
                          </div>
                          
                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                            <div className="space-y-1.5 max-w-md">
                               <p className="text-[10px] text-[#003580] font-bold uppercase tracking-wider font-sans leading-none">
                                 Sovereign approved {activeService === "stays" ? "resort" : "partner"}
                               </p>
                               {Array.isArray(item.amenities) && item.amenities.length > 0 ? (
                                 <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium">
                                   {item.amenities.slice(0, 5).map((amenity: string) => {
                                     const isMatched = (hotelFilters.requiredAmenities || []).some(
                                       (req) => req.toLowerCase() === amenity.toLowerCase()
                                     );
                                     return (
                                       <span
                                         key={`${item.id}-am-${amenity}`}
                                         className={`px-2 py-0.5 rounded-md border ${
                                           isMatched
                                             ? 'bg-blue-50 text-[#003580] border-blue-200 font-semibold'
                                             : 'bg-slate-50 text-slate-600 border-slate-200'
                                         }`}
                                       >
                                         {amenity}
                                       </span>
                                     );
                                   })}
                                 </div>
                               ) : (
                                 <div className="text-[11px] text-slate-500 flex items-center gap-2 font-medium">
                                   <span className="flex items-center gap-1"><Wifi className="w-3 h-3 text-emerald-500" /> VIP Concierge</span>
                                   <span className="flex items-center gap-1"><ShieldCheck className="w-3 h-3 text-blue-600" /> Instant Clearance</span>
                                 </div>
                               )}
                            </div>
                            <div className="text-right">
                              <p className="text-[9px] text-slate-400 leading-none">Base Offer</p>
                              <p className="text-xl font-black text-slate-900 leading-none mt-1 font-mono tabular-nums">{globalCur} {formatConverted(item.price)}</p>
                              <p className="text-[8px] text-slate-400 leading-none mt-1">Includes luxury premium levies</p>
                              <div className="flex items-center justify-end gap-2 mt-2">
                                {activeService === "stays" && (
                                  <button
                                    type="button"
                                    id={`compare-hotel-${item.id}`}
                                    onClick={() => toggleCompareHotel(item)}
                                    aria-pressed={isCompared}
                                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                                      isCompared
                                        ? 'bg-blue-50 border-blue-600 text-[#003580]'
                                        : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    {isCompared && <Check className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />}
                                    <span>{isCompared ? 'Selected' : 'Compare'}</span>
                                  </button>
                                )}
                                <button 
                                  id={`see-avail-hotel-${item.id}`}
                                  onClick={() => {
                                    setSelectedHotel(item); setShowMap(false);
                                    // Clean up sub meals selections before viewing
                                    setIncludeBreakfast(false);
                                    setIncludeLunch(false);
                                    setIncludeDinner(false);
                                    setIncludeAllInclusive(false);
                                  }}
                                  className="bg-[#006ce4] hover:bg-[#0052ad] text-white text-xs font-bold px-4 py-1.5 rounded-lg transition-colors cursor-pointer inline-block font-sans select-none whitespace-nowrap shrink-0"
                                >
                                  See availability & package options
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    );
                    })}
                    </AnimatePresence>
                    )}
                  </motion.div>
                )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Affiliated POS Terminal QR-Based Payment Verification Overlay Modal */}
      <AnimatePresence>
        {showQrModal && (
          <motion.div
            key="pos-qr-verification-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setShowQrModal(false);
                setScanApproved(false);
              }
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="bg-slate-900 border border-slate-700/80 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden relative text-white"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top Accent Gradient Bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-cyan-400 via-blue-500 to-amber-400" />

              {/* Header */}
              <div className="p-5 pb-4 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-cyan-400 shadow-inner">
                    <QrCode className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black tracking-tight uppercase text-white flex items-center gap-1.5">
                      POS Terminal Verification
                      <span className="text-[9px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-mono font-bold px-1.5 py-0.5 rounded">
                        NPP LIVE
                      </span>
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      Affiliated Front Desk & Concierge Scanning Protocol
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  id="close-qr-modal-btn"
                  onClick={() => {
                    setShowQrModal(false);
                    setScanApproved(false);
                  }}
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Navigation Tabs for POS Modal */}
              <div className="flex border-b border-slate-800 bg-slate-950/80 p-1.5 gap-1.5">
                <button
                  type="button"
                  id="pos-tab-qr-btn"
                  onClick={() => setPosModalView("qr")}
                  className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    posModalView === "qr"
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/30"
                      : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Terminal Scanner & QR</span>
                </button>
                <button
                  type="button"
                  id="pos-tab-history-btn"
                  onClick={() => {
                    setPosModalView("history");
                    fetchRecentPosTransactions();
                    triggerPosVibration([40]);
                  }}
                  className={`flex-1 py-1.5 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                    posModalView === "history"
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/30"
                      : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Payment History</span>
                  <span className="text-[10px] bg-slate-900/80 text-emerald-300 px-1.5 py-0.2 rounded-full border border-emerald-500/30 font-mono">
                    {posTransactions.length}
                  </span>
                </button>
              </div>

              {/* Content Body: QR Scanner View */}
              {posModalView === "qr" ? (
                <div className="p-5 space-y-4">
                  {/* QR Code Container with High-Tech Laser Reticle */}
                  <div className="relative bg-slate-950 p-6 rounded-2xl border border-slate-800 flex flex-col items-center justify-center">
                    {/* Scanner Corner Brackets */}
                    <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-cyan-400 rounded-tl-sm pointer-events-none" />
                    <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-cyan-400 rounded-tr-sm pointer-events-none" />
                    <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-cyan-400 rounded-bl-sm pointer-events-none" />
                    <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-cyan-400 rounded-br-sm pointer-events-none" />

                    {/* QR Code Canvas */}
                    <div className="p-3 bg-white rounded-xl shadow-lg relative overflow-hidden">
                      <QRCodeSVG
                        value={JSON.stringify({
                          protocol: "VALOURIAN_POS_NPP_V1",
                          terminalRef: "VAL-POS-SYD-8801",
                          merchant: selectedHotel?.name || "Crown Towers Sovereign Stay",
                          cardholder: bookingCards[selectedBookingCardIndex]?.holder || "ASIM ARYAL",
                          cardLast4: bookingCards[selectedBookingCardIndex]?.last4 || "4242",
                          network: bookingCards[selectedBookingCardIndex]?.network || "Visa",
                          authAmount: bookingGrandTotal || 2500,
                          currency: globalCur || "AUD",
                          rollingOtp: dynamicOtp.replace(/\s+/g, ""),
                          expirySeconds: qrCountdown,
                          issuedAt: new Date().toISOString(),
                          signature: `SIG_VAL_${Math.random().toString(36).substring(2, 10).toUpperCase()}`
                        })}
                        size={180}
                        level="H"
                        includeMargin={false}
                      />

                      {/* Animated Sweeping Laser Scanner */}
                      <motion.div
                        animate={{ y: [0, 170, 0] }}
                        transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
                        className="absolute left-1 right-1 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_10px_#22d3ee] pointer-events-none"
                      />
                    </div>

                    {/* Rolling 30s OTP and Countdown */}
                    <div className="mt-4 w-full flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-xl px-3.5 py-2">
                      <div className="flex items-center gap-2">
                        <Shield className="w-3.5 h-3.5 text-amber-400" />
                        <div>
                          <span className="text-[8px] uppercase tracking-widest text-slate-400 block leading-none">
                            Rolling Security Token
                          </span>
                          <span className="font-mono text-xs font-bold text-amber-300">
                            {dynamicOtp}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <span className="text-[8px] uppercase tracking-widest text-slate-400 block leading-none">
                            Refreshes in
                          </span>
                          <span className="font-mono text-xs font-black text-cyan-400">
                            {qrCountdown}s
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            generateNewOtp();
                            triggerPosVibration([50]);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title="Force Refresh Token"
                        >
                          <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
                        </button>
                      </div>
                    </div>

                    {/* Countdown Progress Bar */}
                    <div className="w-full h-1 bg-slate-800 rounded-full mt-2 overflow-hidden">
                      <motion.div
                        className="h-full bg-gradient-to-r from-cyan-400 to-amber-400"
                        animate={{ width: `${(qrCountdown / 30) * 100}%` }}
                        transition={{ duration: 1, ease: "linear" }}
                      />
                    </div>
                  </div>

                  {/* Card & Authorization Summary */}
                  <div className="bg-slate-800/60 border border-slate-700/60 rounded-xl p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between text-slate-400 text-[11px]">
                      <span>Target Merchant / Front Desk:</span>
                      <span className="font-bold text-white max-w-[200px] truncate text-right">
                        {selectedHotel?.name || "Crown Towers Sydney"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-400 text-[11px] pt-1.5 border-t border-slate-700/40">
                      <span>Authorized Card:</span>
                      <span className="font-mono font-bold text-cyan-300">
                        {bookingCards[selectedBookingCardIndex]?.network || 'Visa'} •••• {bookingCards[selectedBookingCardIndex]?.last4 || '4242'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-400 text-[11px] pt-1.5 border-t border-slate-700/40">
                      <span>Hold / Clearance Total:</span>
                      <span className="font-mono font-black text-emerald-400 text-sm">
                        {globalCur} {formatConverted(bookingGrandTotal || 2500)}
                      </span>
                    </div>
                  </div>

                  {/* Terminal Scan Status Banner */}
                  {scanApproved && (
                    <motion.div
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="p-3 bg-emerald-500/15 border border-emerald-500/40 rounded-xl flex items-center gap-2.5 text-emerald-300 text-xs shadow-lg shadow-emerald-500/10"
                    >
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                      <div className="flex-1">
                        <p className="font-bold">Affiliated POS Terminal Scan Approved</p>
                        <p className="text-[10px] text-emerald-400/80 font-mono mt-0.5">
                          Terminal #04 (Barangaroo Front Desk) • Auth #VAL-POS-8801 • CLEARED
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPosModalView("history");
                          fetchRecentPosTransactions();
                        }}
                        className="px-2 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-lg text-[10px] font-bold transition-all cursor-pointer"
                      >
                        View Audit
                      </button>
                    </motion.div>
                  )}

                  {/* Action Buttons */}
                  <div className="space-y-2 pt-1">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      id="simulate-pos-scan-btn"
                      onClick={handleSimulateTerminalScan}
                      disabled={simulatingScan}
                      className="w-full py-2.5 px-4 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer font-sans"
                    >
                      {simulatingScan ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                          <span>Communicating with Affiliated Terminal...</span>
                        </>
                      ) : (
                        <>
                          <Terminal className="w-4 h-4 text-slate-950" />
                          <span>Simulate Affiliated POS Terminal Scan</span>
                        </>
                      )}
                    </motion.button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const payload = JSON.stringify({
                            protocol: "VALOURIAN_POS_NPP_V1",
                            terminalRef: "VAL-POS-SYD-8801",
                            merchant: selectedHotel?.name || "Crown Towers Sovereign Stay",
                            cardLast4: bookingCards[selectedBookingCardIndex]?.last4 || "4242",
                            authAmount: bookingGrandTotal || 2500,
                            otp: dynamicOtp.replace(/\s+/g, "")
                          });
                          navigator.clipboard?.writeText(payload);
                          triggerPosVibration([40]);
                          toast.success("POS Settlement Payload copied to clipboard!");
                        }}
                        className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Payload</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowQrModal(false);
                          setScanApproved(false);
                        }}
                        className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-[11px] rounded-xl transition-colors cursor-pointer text-center"
                      >
                        Done / Close
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* Content Body: Payment History Audit View (Last 5 Transactions) */
                <div className="p-5 space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-emerald-400" />
                      <div>
                        <h4 className="text-xs font-black uppercase text-white tracking-wider">
                          Recent POS Settlement Audits
                        </h4>
                        <p className="text-[10px] text-slate-400">
                          Last 5 successful transactions from Firestore
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      id="refresh-pos-history-btn"
                      onClick={() => {
                        fetchRecentPosTransactions();
                        triggerPosVibration([40]);
                        toast.info("Auditing latest Firestore settlement logs...");
                      }}
                      disabled={isLoadingPosHistory}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer flex items-center gap-1 text-[10px] font-bold"
                      title="Refresh from Firestore"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isLoadingPosHistory ? 'animate-spin' : ''}`} />
                      <span className="hidden sm:inline">Refresh</span>
                    </button>
                  </div>

                  {/* Transaction List */}
                  {isLoadingPosHistory ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                      <span className="text-xs font-medium">Fetching Firestore POS records...</span>
                    </div>
                  ) : posTransactions.length === 0 ? (
                    <div className="py-8 text-center text-slate-400 bg-slate-950/60 rounded-xl border border-slate-800 p-4">
                      <Clock className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                      <p className="text-xs font-bold text-white">No POS transactions yet</p>
                      <p className="text-[10px] text-slate-400 mt-1">Complete a POS terminal scan to record settlement records.</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                      {posTransactions.map((tx: any, idx: number) => {
                        const rawAmount = typeof tx.amount === "number" ? tx.amount : parseFloat(tx.amount) || 0;
                        const displayAmount = Math.abs(rawAmount);
                        const cur = tx.currency || "AUD";
                        const formattedDate = tx.date ? new Date(tx.date).toLocaleTimeString("en-AU", { hour: '2-digit', minute: '2-digit' }) + ', ' + new Date(tx.date).toLocaleDateString("en-AU", { day: 'numeric', month: 'short' }) : "Just now";
                        const refCode = tx.reference || tx.terminalRef || `VAL-POS-SYD-880${idx + 1}`;
                        const rail = tx.settlementRail || "NPP Contactless";
                        const last4 = tx.cardLast4 || "4242";

                        return (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, delay: idx * 0.04 }}
                            key={`pos-tx-${tx.id || idx}`}
                            onClick={() => triggerPosVibration([30])}
                            className="bg-slate-950/80 hover:bg-slate-950 border border-slate-800 hover:border-emerald-500/40 p-3 rounded-xl transition-all cursor-pointer group"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-white truncate max-w-[210px] block">
                                    {tx.recipient || "Affiliated POS Terminal"}
                                  </span>
                                  <span className="text-[8px] font-mono font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-1 py-0.2 rounded uppercase">
                                    CLEARED
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400 font-mono">
                                  <span>{refCode}</span>
                                  <span>•</span>
                                  <span>{rail}</span>
                                  <span>•</span>
                                  <span>•••• {last4}</span>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <span className="font-mono font-black text-xs text-emerald-400 block">
                                  -{cur} ${displayAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </span>
                                <span className="text-[9px] text-slate-500 block mt-0.5">
                                  {formattedDate}
                                </span>
                              </div>
                            </div>

                            {/* Trace ID & Copy */}
                            <div className="mt-2 pt-1.5 border-t border-slate-900 flex items-center justify-between text-[9px] text-slate-500">
                              <span className="font-mono truncate">Trace: {tx.traceId || `APRA-POS-88${idx}109`}</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard?.writeText(tx.traceId || refCode);
                                  triggerPosVibration([40]);
                                  toast.success(`Copied Trace ${tx.traceId || refCode}`);
                                }}
                                className="text-slate-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copy Trace</span>
                              </button>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}

                  {/* Audit Summary Box */}
                  <div className="bg-slate-950/90 border border-emerald-500/20 rounded-xl p-3 flex items-center justify-between text-xs font-mono">
                    <div>
                      <span className="text-[9px] text-slate-400 uppercase tracking-widest block">Audit Compliance</span>
                      <span className="font-bold text-emerald-400 flex items-center gap-1 text-[11px]">
                        <CheckCircle2 className="w-3.5 h-3.5" /> 100% Cleared (0 Declines)
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[9px] text-slate-400 uppercase tracking-widest block">Settled Volume (5 Txs)</span>
                      <span className="font-bold text-white text-[11px]">
                        AUD ${posTransactions.reduce((acc, t) => acc + Math.abs(typeof t.amount === "number" ? t.amount : parseFloat(t.amount) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>

                  {/* Back to Scan / Close Buttons */}
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPosModalView("qr")}
                      className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Back to QR Scan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQrModal(false);
                        setScanApproved(false);
                      }}
                      className="flex-1 py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-[11px] rounded-xl transition-colors cursor-pointer text-center"
                    >
                      Done / Close
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <HotelComparisonModal
        isOpen={showComparisonModal}
        hotels={comparedHotels}
        onClose={() => setShowComparisonModal(false)}
        onRemoveHotel={(id) => {
          setComparedHotels((prev) => {
            const next = prev.filter((h) => h.id !== id);
            if (next.length < 2) setShowComparisonModal(false);
            return next;
          });
        }}
        onSelectStay={(hotel) => {
          setShowComparisonModal(false);
          setSelectedHotel(hotel);
          setShowMap(false);
          setIncludeBreakfast(false);
          setIncludeLunch(false);
          setIncludeDinner(false);
          setIncludeAllInclusive(false);
        }}
        currencyCode={globalCur}
        formatConverted={formatConverted}
        nightsCount={calculatedNights}
        roomsCount={roomsCount}
      />

      <EmailPreviewModal data={previewEmail} onClose={() => setPreviewEmail(null)} />
    </div>
  );
}
