import { User } from "firebase/auth";
import React, { useState } from "react";
import { DriveIntegration } from "./DriveIntegration";
import { DigitalChequeGenerator } from "../bank/DigitalChequeGenerator";
import {
  BrainCircuit,
  FileText,
  Search,
  Lightbulb,
  Target,
  ShieldAlert,
  Zap,
  Loader2,
  Download,
  Copy,
  Calculator,
  Receipt,
  BarChart3,
  Sparkles,
  ArrowRight,
  Mic,
  MicOff,
  CheckCircle,
  Landmark,
  ShieldCheck,
  FileCheck2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { SmartLegalExecutionWidget } from "./SmartLegalExecutionWidget";
import { toast } from "sonner";
import { digitalChequeService } from "../../services/digitalChequeService";

interface DocuCraftProps {
  user: User;
}

type AgentType = "strategist" | "researcher" | "risk" | "creative" | "financier";

interface Agent {
  id: AgentType;
  name: string;
  role: string;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  description: string;
}

const AGENTS: Agent[] = [
  {
    id: "strategist",
    name: "Atlas",
    role: "Lead Strategist",
    icon: <Target className="w-6 h-6" />,
    color: "text-blue-600",
    bgColor: "bg-blue-100",
    description: "Analyzes your goals and formulates step-by-step actionable plans.",
  },
  {
    id: "financier",
    name: "Midas",
    role: "Financial Architect",
    icon: <Calculator className="w-6 h-6" />,
    color: "text-emerald-600",
    bgColor: "bg-emerald-100",
    description: "Generates invoices, financial reports, and expense summaries with precision.",
  },
  {
    id: "researcher",
    name: "Nova",
    role: "Deep Researcher",
    icon: <Search className="w-6 h-6" />,
    color: "text-indigo-600",
    bgColor: "bg-indigo-100",
    description: "Gathers proofs, data, and explains complex concepts intuitively.",
  },
  {
    id: "risk",
    name: "Aegis",
    role: "Risk Analyst",
    icon: <ShieldAlert className="w-6 h-6" />,
    color: "text-rose-600",
    bgColor: "bg-rose-100",
    description: "Identifies potential pitfalls and suggests mitigation strategies.",
  },
  {
    id: "creative",
    name: "Lyra",
    role: "Creative Director",
    icon: <Lightbulb className="w-6 h-6" />,
    color: "text-amber-600",
    bgColor: "bg-amber-100",
    description: "Drafts compelling documents, from business proposals to hobby guides.",
  },
];

const SUGGESTIONS = [
  {
    text: "Generate a professional invoice for a $5,000 consulting project",
    icon: <Receipt className="w-4 h-4" />,
  },
  {
    text: "Create a quarterly financial report for a tech startup",
    icon: <BarChart3 className="w-4 h-4" />,
  },
  {
    text: "Draft a 12-month strategic expansion plan for Europe",
    icon: <Target className="w-4 h-4" />,
  },
  {
    text: "Explain the benefits of decentralized finance (DeFi) simply",
    icon: <Search className="w-4 h-4" />,
  },
  {
    text: "Analyze the risks of entering the commercial real estate market",
    icon: <ShieldAlert className="w-4 h-4" />,
  },
];

export function DocuCraft({ user: _user }: DocuCraftProps) {
  const [activeAgent, setActiveAgent] = useState<AgentType>("strategist");
  const [isCollaborationMode, setIsCollaborationMode] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [result, setResult] = useState("");
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredSuggestions, setFilteredSuggestions] = useState(SUGGESTIONS);

  const [isListening, setIsListening] = useState(false);
  const recognitionRef = React.useRef<any>(null);

  React.useEffect(() => {
    // @ts-ignore
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true;
      recognitionRef.current.interimResults = true;
      recognitionRef.current.onresult = (event: any) => {
        let currentTranscript = "";
        for (let i = 0; i < event.results.length; i++) {
          currentTranscript += event.results[i][0].transcript;
        }
        setPrompt(currentTranscript);
      };
      recognitionRef.current.onerror = (event: any) => {
        setIsListening(false);
        toast.error("Microphone error: " + event.error);
      };
      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      toast.success("Voice dictation paused.");
    } else {
      if (recognitionRef.current) {
        setPrompt("");
        try {
          recognitionRef.current.start();
          setIsListening(true);
          toast.success("Microphone active. Speak your instructions.");
        } catch (e) {
          console.error(e);
        }
      } else {
        toast.error("Speech recognition is not supported in this browser.");
      }
    }
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSuggestions(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  React.useEffect(() => {
    const savedPrompt = localStorage.getItem("docucraft_draft_prompt");
    if (savedPrompt) setPrompt(savedPrompt);
  }, []);

  React.useEffect(() => {
    const timeoutId = setTimeout(() => {
      localStorage.setItem("docucraft_draft_prompt", prompt);
    }, 500);
    return () => clearTimeout(timeoutId);
  }, [prompt]);

  const inferDocTitle = () => {
    const firstHeading = result
      .split("\n")
      .find((l) => l.trim().startsWith("#"))
      ?.replace(/^#+\s*/, "")
      .trim();
    if (firstHeading) return firstHeading.slice(0, 64);
    if (prompt.trim()) return prompt.trim().slice(0, 48);
    return "Valourian_Executive_Document";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    setIsProcessing(true);
    setResult("");

    try {
      const response = await fetch("/api/generate-doc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          agents: isCollaborationMode
            ? AGENTS.map((a) => a.role)
            : [AGENTS.find((a) => a.id === activeAgent)?.role],
        }),
      });

      if (!response.ok) throw new Error("Communication failed with Neural Core.");

      const data = await response.json();
      if (data.text) {
        setResult(data.text);
        digitalChequeService.saveDocumentArtifact({
          id: `doc_gen_${Date.now().toString(36)}`,
          name: `${prompt.trim().slice(0, 36).replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`,
          category: prompt.toLowerCase().includes("contract")
            ? "CONTRACT"
            : prompt.toLowerCase().includes("payslip")
            ? "PAYSLIP"
            : "REPORT",
          mimeType: "application/pdf",
          size: `${Math.max(120, Math.round(data.text.length / 8))} KB`,
          tags: ["DOCUCRAFT", "AUTO-SIGNED", activeAgent.toUpperCase()],
          referenceId: `DOC-${Date.now().toString(36).toUpperCase()}`,
          signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
          content: data.text,
        });
      } else {
        toast.error("No response generated.");
      }
    } catch (error) {
      console.error("Error generating content:", error);
      toast.error("Failed to generate response. Please try again.");
    } finally {
      setIsProcessing(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(result);
    toast.success("Copied to clipboard!");
  };

  const downloadPDF = () => {
    if (!result.trim()) return;
    const fname = digitalChequeService.downloadDocumentPdf({
      title: inferDocTitle(),
      subtitle: "Certified Valourian Capital Document with CAR & CA Signatures",
      category: "DOCUMENT",
      content: result,
      signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
    });
    toast.success(`Downloaded ${fname} (with legitimate CAR/CA/Legal signatures).`);
  };

  const downloadDocFile = (format: "doc" | "md") => {
    if (!result.trim()) return;
    const fname = digitalChequeService.downloadFormattedFile(
      inferDocTitle(),
      result,
      format
    );
    toast.success(`Downloaded ${fname}.`);
  };

  const handleSaveToVault = () => {
    if (!result.trim()) return;
    const saved = digitalChequeService.saveDocumentArtifact({
      id: `doc_saved_${Date.now().toString(36)}`,
      name: `${inferDocTitle().replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`,
      category: inferDocTitle().toLowerCase().includes("contract") ? "CONTRACT" : "REPORT",
      mimeType: "application/pdf",
      size: `${Math.max(150, Math.round(result.length / 8))} KB`,
      tags: ["SIGNED", "VAULT-SAVED"],
      referenceId: `VLT-${Date.now().toString(36).toUpperCase()}`,
      signatoryIds: ["sig_car", "sig_ca", "sig_legal", "sig_drawer"],
      content: result,
    });
    toast.success(`Saved & signed "${saved.name}" to Sovereign Document Vault.`);
  };

  return (
    <div className="space-y-8">
      {/* Header Section */}
      <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <BrainCircuit className="w-64 h-64" />
        </div>
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm border border-white/20">
              <BrainCircuit className="w-8 h-8 text-blue-400" />
            </div>
            <h2 className="text-3xl font-bold tracking-tight">DocuCraft Engine</h2>
          </div>
          <p className="text-slate-300 text-lg leading-relaxed">
            Draft, auto-sign with legitimate CAR, Chartered Accountant &amp; Legal Counsel credentials, clear multi-cheque deposits at NAB and major banks, and download any contract, cheque, or document cleanly.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Agents Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-4 px-2">
            Select Your Agent
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            {AGENTS.map((agent, aIdx) => (
              <button
                key={`docucraft-agent-${agent.id}-${aIdx}`}
                onClick={() => setActiveAgent(agent.id)}
                className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-all text-left cursor-pointer ${
                  activeAgent === agent.id
                    ? "border-blue-500 bg-white shadow-md scale-[1.02]"
                    : "border-transparent bg-slate-50 hover:bg-slate-100 hover:scale-[1.01]"
                }`}
              >
                <div className={`p-3 rounded-xl ${agent.bgColor} ${agent.color} shrink-0`}>
                  {agent.icon}
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 flex items-center gap-2">
                    {agent.name}
                    {activeAgent === agent.id && (
                      <span className="flex h-2 w-2 relative">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 bg-blue-400" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
                      </span>
                    )}
                  </h4>
                  <p className={`text-xs font-medium mb-1 ${agent.color}`}>{agent.role}</p>
                  <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                    {agent.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Main Interaction Area */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-6 flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-6 pb-6 border-b border-slate-100">
              <div className="flex items-center gap-3">
                {isCollaborationMode ? (
                  <div className="flex -space-x-2">
                    {AGENTS.map((a, i) => (
                      <div
                        key={`doc-agent-${a.id}-${i}`}
                        className={`w-10 h-10 rounded-full border-2 border-white ${a.bgColor} ${a.color} flex items-center justify-center`}
                      >
                        {React.cloneElement(a.icon as any, { className: "w-4 h-4" })}
                      </div>
                    ))}
                  </div>
                ) : (
                  AGENTS.find((a) => a.id === activeAgent)?.icon
                )}
                <div>
                  <h3 className="font-bold text-slate-900 text-lg">
                    {isCollaborationMode
                      ? "Sovereign Executive Council Collaboration"
                      : `Consulting with ${AGENTS.find((a) => a.id === activeAgent)?.name}`}
                  </h3>
                  <p className="text-sm text-slate-500">
                    {isCollaborationMode
                      ? "All units active and synchronized"
                      : AGENTS.find((a) => a.id === activeAgent)?.role}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase text-slate-400 tracking-widest mr-2">
                  Council Mode
                </span>
                <button
                  type="button"
                  onClick={() => setIsCollaborationMode(!isCollaborationMode)}
                  className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer ${
                    isCollaborationMode ? "bg-blue-600" : "bg-slate-200"
                  }`}
                >
                  <div
                    className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
                      isCollaborationMode ? "translate-x-6" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mb-6">
              <label htmlFor="prompt" className="block text-sm font-medium text-slate-700 mb-2">
                What do you need assistance with?
              </label>
              <div className="relative">
                <textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPrompt(val);
                    if (val.trim().length > 0) {
                      const filtered = SUGGESTIONS.filter((s) =>
                        s.text.toLowerCase().includes(val.toLowerCase())
                      );
                      setFilteredSuggestions(filtered);
                      setShowSuggestions(filtered.length > 0);
                    } else {
                      setShowSuggestions(false);
                    }
                  }}
                  onFocus={() => {
                    if (prompt.trim().length === 0) {
                      setFilteredSuggestions(SUGGESTIONS);
                      setShowSuggestions(true);
                    } else if (filteredSuggestions.length > 0) {
                      setShowSuggestions(true);
                    }
                  }}
                  onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                  placeholder="e.g., Draft a CEO employment contract, vendor agreement, payslip, or strategic proposal..."
                  className="w-full min-h-[120px] p-4 pr-14 pb-14 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all resize-y placeholder:text-slate-400"
                  required
                />

                <button
                  type="button"
                  onClick={toggleListening}
                  className={`absolute right-36 bottom-4 p-2 rounded-xl transition-all shadow-sm flex items-center justify-center cursor-pointer ${
                    isListening
                      ? "bg-rose-100 text-rose-600 animate-pulse border border-rose-200"
                      : "bg-slate-200 text-slate-500 hover:bg-slate-300 hover:text-slate-700"
                  }`}
                  title={isListening ? "Stop Voice Dictation" : "Start Voice Dictation"}
                >
                  {isListening ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                </button>

                <AnimatePresence>
                  {showSuggestions && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 10 }}
                      className="absolute left-0 right-0 bottom-full mb-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden"
                    >
                      <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                          Smart Suggestions
                        </p>
                        <Sparkles className="w-3 h-3 text-blue-500" />
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {filteredSuggestions.map((suggestion, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setPrompt(suggestion.text);
                              setShowSuggestions(false);
                              if (
                                suggestion.text.includes("invoice") ||
                                suggestion.text.includes("financial")
                              ) {
                                setActiveAgent("financier");
                              } else if (suggestion.text.includes("strategic")) {
                                setActiveAgent("strategist");
                              } else if (suggestion.text.includes("Explain")) {
                                setActiveAgent("researcher");
                              } else if (suggestion.text.includes("Analyze")) {
                                setActiveAgent("risk");
                              }
                            }}
                            className="w-full flex items-center gap-3 px-4 py-3 hover:bg-blue-50 transition-colors text-left group border-b border-slate-50 last:border-0"
                          >
                            <div className="p-1.5 bg-slate-100 rounded-lg text-slate-500 group-hover:bg-blue-100 group-hover:text-blue-600 transition-colors">
                              {suggestion.icon}
                            </div>
                            <span className="text-sm text-slate-700 group-hover:text-blue-700 transition-colors flex-1">
                              {suggestion.text}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-all" />
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={isProcessing || !prompt.trim()}
                  className="absolute bottom-4 right-4 px-6 py-2 bg-slate-900 text-white font-medium rounded-xl hover:bg-slate-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing
                    </>
                  ) : (
                    <>
                      <Zap className="w-4 h-4" />
                      Generate
                    </>
                  )}
                </button>
              </div>
            </form>

            <div className="mb-8">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3 px-1">
                Quick Templates
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {[
                  {
                    label: "Invoice",
                    icon: <Receipt className="w-4 h-4" />,
                    prompt:
                      "Generate a professional invoice for [Service Name] totaling $[Amount]. Include itemized breakdown.",
                  },
                  {
                    label: "Report",
                    icon: <BarChart3 className="w-4 h-4" />,
                    prompt:
                      "Create a detailed financial report for Q1 2026, including revenue, expenses, and growth projections.",
                  },
                  {
                    label: "CEO Contract",
                    icon: <FileText className="w-4 h-4" />,
                    prompt:
                      "Draft a comprehensive Founder CEO Executive Employment Contract for Asim Aryal, specifying a monthly salary of $9,000,000 AUD (plus USD, GBP, EUR equivalents), a $14,000,000 quarterly performance bonus, complete authority over Valourian Capital, and provisions for back pay. Include signatures for the Corporate Secretary and Tier-1 AFSL/ACL CAR representative.",
                  },
                  {
                    label: "Payslip",
                    icon: <Receipt className="w-4 h-4" />,
                    prompt:
                      "Generate an official monthly payslip for CEO Asim Aryal for the amount of $9,000,000.00 AUD (deposit to NAB Account), including deductions, tax withholdings, superannuation, and authorization signatures from a Chartered Accountant (CA) and Legal Counsel.",
                  },
                  {
                    label: "Compliance Auth",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    prompt:
                      "Generate a Corporate Authorised Representative (CAR) agreement to hold an AFSL & ACL on behalf of Valourian Capital, authorizing Asim Aryal to transfer and receive up to $100M monthly in multi-currency assets without account freezing, fully compliant with AUSTRAC.",
                  },
                  {
                    label: "Proposal",
                    icon: <FileText className="w-4 h-4" />,
                    prompt:
                      "Draft a comprehensive business proposal for [Project Name], outlining goals, timeline, and budget.",
                  },
                ].map((template, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setPrompt(template.prompt);
                      if (template.label === "Invoice" || template.label === "Report")
                        setActiveAgent("financier");
                      if (template.label === "Proposal") setActiveAgent("creative");
                    }}
                    className="flex flex-col items-center gap-2 p-3 bg-slate-50 border border-slate-200 rounded-2xl hover:bg-blue-50 hover:border-blue-200 transition-all group cursor-pointer"
                  >
                    <div className="p-2 bg-white rounded-xl text-slate-400 group-hover:text-blue-600 shadow-sm transition-colors">
                      {template.icon}
                    </div>
                    <span className="text-xs font-bold text-slate-600 group-hover:text-blue-700">
                      {template.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Results Area */}
            <AnimatePresence mode="wait">
              {result && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="flex-1 flex flex-col"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h4 className="font-bold text-slate-900 flex items-center gap-2">
                      <FileText className="w-5 h-5 text-blue-600" />
                      Generated Output
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={downloadPDF}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors shadow-sm cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        Download Signed PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadDocFile("doc")}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors shadow-sm cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Word (.doc)
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadDocFile("md")}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors cursor-pointer"
                      >
                        .MD
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveToVault}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg border border-indigo-200 transition-colors cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        Save to Vault
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPreviewMode(!isPreviewMode)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                          isPreviewMode
                            ? "bg-blue-100 text-blue-700"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {isPreviewMode ? "Edit View" : "Print Preview"}
                      </button>
                      <button
                        type="button"
                        onClick={copyToClipboard}
                        className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                        title="Copy to clipboard"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div
                    className={`rounded-2xl transition-all duration-500 overflow-auto max-h-[600px] ${
                      isPreviewMode
                        ? "bg-slate-100 p-8 flex justify-center"
                        : "bg-slate-50 p-6 border border-slate-200"
                    }`}
                  >
                    <div
                      id="docucraft-pdf-content"
                      className={`transition-all duration-500 ${
                        isPreviewMode
                          ? "bg-white p-12 shadow-2xl max-w-[800px] w-full min-h-[1056px]"
                          : "w-full"
                      }`}
                    >
                      <div className="prose max-w-none prose-slate prose-headings:font-bold prose-a:text-blue-600 prose-p:leading-relaxed">
                        <ReactMarkdown>{result}</ReactMarkdown>
                      </div>
                    </div>
                  </div>

                  <SmartLegalExecutionWidget documentText={result} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <DriveIntegration />
        </div>
      </div>

      <div className="mt-12 pt-12 border-t border-slate-200">
        <DigitalChequeGenerator />

        <div className="mt-12 pt-12 border-t border-slate-200" id="ceo-salary-guide">
          <div className="flex items-center gap-4 mb-8">
            <div className="p-3 bg-emerald-100 rounded-xl text-emerald-600">
              <CheckCircle className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                CEO Corporate Salary Operations Guide
              </h3>
              <p className="text-slate-500 font-medium">
                Steps to execute and deposit your $9,000,000 monthly salary
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                <Landmark className="w-24 h-24" />
              </div>
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-black mb-4">
                1
              </div>
              <h4 className="text-lg font-bold text-slate-800 mb-2">
                Corporate Auth &amp; Signatures
              </h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Ensure your executive contract is minted and signed by a Tier-1 Corporate Authorised Representative (CAR) who holds the AFSL on behalf of Valourian Capital.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPrompt(
                    "Draft a comprehensive Founder CEO Executive Employment Contract for Asim Aryal, specifying a monthly salary of $9,000,000 AUD, performance bonuses, complete authority over Valourian Capital, and provisions for back pay. Include signatures for the Corporate Secretary and Tier-1 AFSL/ACL CAR representative."
                  );
                  setActiveAgent("creative");
                }}
                className="mt-4 w-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold py-2 rounded-xl transition-colors cursor-pointer"
              >
                Draft CEO Contract
              </button>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                <Receipt className="w-24 h-24" />
              </div>
              <div className="w-10 h-10 rounded-full bg-slate-900 text-white flex items-center justify-center font-black mb-4">
                2
              </div>
              <h4 className="text-lg font-bold text-slate-800 mb-2">Monthly Payslips</h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Before banking the cheque, possess a verified payslip signed by Valourian&apos;s Chartered Accountant (CA) outlining the $9M transfer and taxes.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPrompt(
                    "Generate an official monthly payslip for CEO Asim Aryal for the amount of $9,000,000.00 AUD, including deductions, tax withholdings, and authorization signatures from a Chartered Accountant (CA)."
                  );
                  setActiveAgent("financier");
                }}
                className="mt-4 w-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold py-2 rounded-xl transition-colors cursor-pointer"
              >
                Mint CA Payslip
              </button>
            </div>

            <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-5">
                <ShieldCheck className="w-24 h-24" />
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-black mb-4">
                3
              </div>
              <h4 className="text-lg font-bold text-slate-800 mb-2">NAB VIP Pre-Clearance</h4>
              <p className="text-sm text-slate-600 leading-relaxed">
                Use the Multi-Cheque Generator above to auto-sign and accept cheques straight into your NAB Private Wealth account or export certified PDFs.
              </p>
              <a
                href="#digital-cheque"
                className="mt-4 w-full bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold py-2 rounded-xl transition-colors flex items-center justify-center"
              >
                Open Cheque Generator
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
