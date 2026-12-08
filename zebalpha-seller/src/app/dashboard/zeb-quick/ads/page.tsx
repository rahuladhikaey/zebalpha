"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Zap,
  Wallet,
  Plus,
  Play,
  Pause,
  ShieldCheck,
  TrendingUp,
  MousePointerClick,
  Eye,
  ShoppingBag,
  RefreshCw,
  AlertTriangle,
  Search,
  LayoutGrid,
  Flame,
  Check,
  SlidersHorizontal,
  X,
  IndianRupee,
} from "lucide-react";
import { supabase } from "@shared/utils/supabaseClient";

interface AdSettings {
  ads_enabled: boolean;
  min_budget_inr: number;
  max_budget_inr: number;
  min_cpc_inr: number;
  max_cpc_inr: number;
  default_banner_cpm_inr: number;
  max_sponsored_per_feed: number;
  sponsored_interval: number;
  attribution_window_hours: number;
  click_dedupe_hours: number;
}

const DEFAULT_SETTINGS: AdSettings = {
  ads_enabled: true,
  min_budget_inr: 3500,
  max_budget_inr: 20000,
  min_cpc_inr: 3,
  max_cpc_inr: 50,
  default_banner_cpm_inr: 250,
  max_sponsored_per_feed: 4,
  sponsored_interval: 6,
  attribution_window_hours: 72,
  click_dedupe_hours: 24,
};

const FORMAT_META: Record<
  string,
  { label: string; short: string; desc: string; icon: typeof Search }
> = {
  SEARCH_PLA: {
    label: "Search Keyword Ads",
    short: "Search Ads",
    desc: "Appear at Slot #1 & #2 when local shoppers search matching keywords.",
    icon: Search,
  },
  CATEGORY_SHELF: {
    label: "Category Top Shelf",
    short: "Category Shelf",
    desc: "Dominate the top hero row inside your category & subcategory shelves.",
    icon: LayoutGrid,
  },
  HOME_SPOTLIGHT: {
    label: "Home Spotlight",
    short: "Home Spotlight",
    desc: "Capture high-intent impulse buyers right on the ZebQuick Home feed.",
    icon: Flame,
  },
};

function formatInr(amount: number): string {
  return `₹${Math.round(Number(amount || 0)).toLocaleString("en-IN")}`;
}

function formatInrExact(amount: number): string {
  const n = Number(amount || 0);
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export default function SellerZebQuickAdsPage() {
  const [loading, setLoading] = useState(true);
  const [payload, setPayload] = useState<any>(null);
  const [activeView, setActiveView] = useState<"campaigns" | "ledger">("campaigns");
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busyCampaignId, setBusyCampaignId] = useState<string | null>(null);

  // Recharge Modal State
  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [rechargeAmount, setRechargeAmount] = useState<number>(3500);
  const [recharging, setRecharging] = useState(false);

  // Campaign Builder Modal State
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderStep, setBuilderStep] = useState<1 | 2 | 3>(1);
  const [creating, setCreating] = useState(false);
  const [campName, setCampName] = useState("");
  const [campType, setCampType] = useState<"SEARCH_PLA" | "CATEGORY_SHELF" | "HOME_SPOTLIGHT">("SEARCH_PLA");
  const [selectedProdIds, setSelectedProdIds] = useState<string[]>([]);
  const [totalBudget, setTotalBudget] = useState<number>(3500);
  const [dailyBudget, setDailyBudget] = useState<number>(500);
  const [bidStrategy, setBidStrategy] = useState<"SMART_AUTO_BID" | "MANUAL_CPC">("SMART_AUTO_BID");
  const [maxCpc, setMaxCpc] = useState<number>(5);
  const [keywordsText, setKeywordsText] = useState("");

  // Quick Edit Modal State
  const [editingCamp, setEditingCamp] = useState<any | null>(null);
  const [editDaily, setEditDaily] = useState<number>(500);
  const [editMaxCpc, setEditMaxCpc] = useState<number>(5);
  const [editKeywords, setEditKeywords] = useState<string>("");
  const [savingEdit, setSavingEdit] = useState(false);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  const getAuthHeaders = async () => {
    const headers: Record<string, string> = {};
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;
    } catch {}
    return headers;
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/zeb-quick/ads/campaigns", { headers, cache: "no-store" });
      const json = await res.json();
      setPayload(json);
      if (json?.settings?.min_budget_inr) {
        const minB = Number(json.settings.min_budget_inr);
        setRechargeAmount((prev) => (prev < minB ? minB : prev));
        setTotalBudget((prev) => (prev < minB ? minB : prev));
      }
    } catch {
      showToast("error", "Could not load ZebQuick Ads data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const settings: AdSettings = {
    ...DEFAULT_SETTINGS,
    ...(payload?.settings || {}),
  };
  const wallet = payload?.wallet || {
    balance_inr: 0,
    total_recharged_inr: 0,
    total_spent_inr: 0,
  };
  const summary = payload?.summary || {
    activeCampaigns: 0,
    totalImpressions: 0,
    totalClicks: 0,
    blockedClicks: 0,
    totalSpend: 0,
    attributedOrders: 0,
    attributedRevenue: 0,
    roas: 0,
  };
  const campaigns: any[] = Array.isArray(payload?.campaigns) ? payload.campaigns : [];
  const transactions: any[] = Array.isArray(payload?.transactions) ? payload.transactions : [];
  const eligibleProducts: any[] = Array.isArray(payload?.eligibleProducts) ? payload.eligibleProducts : [];
  const suggestedKeywords: string[] = Array.isArray(payload?.suggestedKeywords) ? payload.suggestedKeywords : [];

  const budgetSlabs = [
    { amount: settings.min_budget_inr, label: "Starter Boost", badge: "Popular Start" },
    {
      amount: Math.min(settings.max_budget_inr, Math.max(settings.min_budget_inr, 7500)),
      label: "Growth Pack",
      badge: "Best Value",
    },
    {
      amount: Math.min(settings.max_budget_inr, Math.max(settings.min_budget_inr, 12000)),
      label: "Scale Pro",
      badge: "High Velocity",
    },
    { amount: settings.max_budget_inr, label: "Category Leader", badge: "Max Reach" },
  ].filter((slab, idx, arr) => arr.findIndex((s) => s.amount === slab.amount) === idx);

  const loadRazorpayScript = () =>
    new Promise<boolean>((resolve) => {
      if (typeof window === "undefined") return resolve(false);
      if ((window as any).Razorpay) return resolve(true);
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });

  const handleWalletRecharge = async () => {
    const cleanAmt = Math.round(Number(rechargeAmount || 0));
    if (cleanAmt < settings.min_budget_inr || cleanAmt > settings.max_budget_inr) {
      showToast(
        "error",
        `Please enter an amount between ${formatInr(settings.min_budget_inr)} and ${formatInr(settings.max_budget_inr)}.`
      );
      return;
    }

    setRecharging(true);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        showToast("error", "Could not load Razorpay checkout. Please check your internet.");
        setRecharging(false);
        return;
      }

      const headers = await getAuthHeaders();
      const orderRes = await fetch("/api/zeb-quick/ads/wallet/razorpay-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ amountInr: cleanAmt }),
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok || !orderJson.success) {
        showToast("error", orderJson.error || "Could not start Razorpay recharge.");
        setRecharging(false);
        return;
      }

      const RazorpayCtor = (window as any).Razorpay;
      const rzp = new RazorpayCtor({
        key: orderJson.keyId,
        amount: orderJson.amountPaise,
        currency: "INR",
        name: "ZebQuick Sponsored Ads",
        description: `Prepaid Ad Wallet Recharge (${formatInr(cleanAmt)})`,
        order_id: orderJson.orderId,
        prefill: orderJson.prefill || {},
        theme: { color: "#D4AF37" },
        handler: async (response: any) => {
          try {
            const verifyHeaders = await getAuthHeaders();
            const verifyRes = await fetch("/api/zeb-quick/ads/wallet/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json", ...verifyHeaders },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyJson = await verifyRes.json();
            if (!verifyRes.ok || !verifyJson.success) {
              showToast("error", verifyJson.error || "Payment verification failed.");
            } else {
              showToast("success", verifyJson.message || "Ad Wallet recharged successfully!");
              setRechargeOpen(false);
              await loadAll();
            }
          } catch {
            showToast("error", "Error verifying payment. Please refresh your wallet.");
          } finally {
            setRecharging(false);
          }
        },
        modal: {
          ondismiss: () => setRecharging(false),
        },
      });

      rzp.on("payment.failed", (resp: any) => {
        showToast("error", resp?.error?.description || "Payment failed. No amount was deducted.");
        setRecharging(false);
      });

      rzp.open();
    } catch {
      showToast("error", "Unexpected error starting recharge.");
      setRecharging(false);
    }
  };

  const openNewCampaignBuilder = () => {
    const inStockIds = eligibleProducts
      .filter((p) => p.is_active !== false && Number(p.zeb_quick_stock || 0) > 0)
      .slice(0, 4)
      .map((p) => String(p.id));
    setCampName("");
    setCampType("SEARCH_PLA");
    setSelectedProdIds(inStockIds);
    setTotalBudget(settings.min_budget_inr);
    setDailyBudget(Math.max(500, Math.round(settings.min_budget_inr / 7)));
    setBidStrategy("SMART_AUTO_BID");
    setMaxCpc(Math.max(settings.min_cpc_inr, 5));
    setKeywordsText(suggestedKeywords.slice(0, 6).join(", "));
    setBuilderStep(1);
    setBuilderOpen(true);
  };

  const toggleProductSelection = (id: string) => {
    setSelectedProdIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const appendKeywordChip = (kw: string) => {
    const existing = keywordsText
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (existing.includes(kw.toLowerCase())) return;
    setKeywordsText(existing.length > 0 ? `${keywordsText.trim().replace(/,\s*$/, "")}, ${kw}` : kw);
  };

  const handleCreateCampaign = async () => {
    if (!campName.trim()) {
      showToast("error", "Please enter a campaign name.");
      return;
    }
    if (selectedProdIds.length === 0) {
      showToast("error", "Select at least one ZebQuick product.");
      return;
    }
    setCreating(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/zeb-quick/ads/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          name: campName.trim(),
          campaign_type: campType,
          bid_strategy: bidStrategy,
          max_cpc_inr: maxCpc,
          total_budget_inr: totalBudget,
          daily_budget_inr: dailyBudget,
          product_ids: selectedProdIds,
          target_keywords: keywordsText,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast("error", json.error || "Could not launch campaign.");
      } else {
        showToast("success", json.message || "Campaign created!");
        setBuilderOpen(false);
        await loadAll();
        if (json.needsWalletRecharge) {
          setRechargeOpen(true);
        }
      }
    } catch {
      showToast("error", "Failed to create campaign.");
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (camp: any) => {
    const nextStatus = camp.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    setBusyCampaignId(camp.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/zeb-quick/ads/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ campaign_id: camp.id, status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast("error", json.error || "Could not update campaign status.");
      } else {
        showToast(
          "success",
          nextStatus === "ACTIVE"
            ? `"${camp.name}" resumed and LIVE in auction!`
            : `"${camp.name}" paused.`
        );
        await loadAll();
      }
    } finally {
      setBusyCampaignId(null);
    }
  };

  const openQuickEdit = (camp: any) => {
    setEditingCamp(camp);
    setEditDaily(Number(camp.daily_budget_inr || 500));
    setEditMaxCpc(Number(camp.max_cpc_inr || settings.min_cpc_inr));
    setEditKeywords(Array.isArray(camp.target_keywords) ? camp.target_keywords.join(", ") : "");
  };

  const handleSaveEdit = async () => {
    if (!editingCamp) return;
    setSavingEdit(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch("/api/zeb-quick/ads/campaigns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          campaign_id: editingCamp.id,
          daily_budget_inr: editDaily,
          max_cpc_inr: editMaxCpc,
          target_keywords: editKeywords,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast("error", json.error || "Failed to save campaign updates.");
      } else {
        showToast("success", `Updated "${editingCamp.name}" settings.`);
        setEditingCamp(null);
        await loadAll();
      }
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-extrabold shadow-xl ${
            toast.type === "success"
              ? "border-emerald-300 bg-emerald-50 text-emerald-900"
              : "border-rose-300 bg-rose-50 text-rose-900"
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/dashboard/zeb-quick"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#7A6338] hover:text-[#14120F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to ZebQuick Seller Hub
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-orange-600">
              ZebQuick Sponsored Ads Engine
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10.5px] font-extrabold text-emerald-800">
              <ShieldCheck className="h-3.5 w-3.5" />
              Pay Per Click (From {formatInr(settings.min_cpc_inr)}) • {settings.attribution_window_hours}h ROAS
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-black text-[#14120F]">
            ZebQuick Ads &amp; Growth Center
          </h1>
          <p className="mt-0.5 text-xs text-[#5C4E35]">
            Rank at Slot #1 &amp; #2 across local 5–6 Hr searches &amp; shelves. Second-Price CPC clearing, automatic out-of-stock pause, and {settings.click_dedupe_hours}h anti-fraud click protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAD296] bg-white px-3.5 py-2.5 text-xs font-extrabold text-[#14120F] hover:bg-[#FFFDF8] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setRechargeOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37] bg-[#FFF8E6] px-4 py-2.5 text-xs font-black text-[#7A5908] hover:bg-[#FCEFC7] cursor-pointer transition"
          >
            <Wallet className="h-3.5 w-3.5" />
            + Recharge Ad Wallet
          </button>
          <button
            type="button"
            onClick={openNewCampaignBuilder}
            data-keep-dark="true"
            style={{ color: "#FFFFFF" }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F03A46] to-[#EA580C] px-4 py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 cursor-pointer transition"
          >
            <Plus className="h-4 w-4 text-white" />
            New Ad Campaign
          </button>
        </div>
      </div>

      {/* Migration Notice if SQL not yet executed */}
      {payload?.migrationRequired && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <div>
            <p className="font-black">ZebQuick Ads database schema setup pending</p>
            <p className="mt-0.5">
              Please run <code className="font-mono font-bold">supabase/add_zeb_quick_ads_and_ranking_engine.sql</code> in Supabase SQL Editor to activate Prepaid Ad Wallets and Live Campaigns.
            </p>
          </div>
        </div>
      )}

      {/* Prepaid Wallet & Live ROAS KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#EAD296] bg-gradient-to-br from-[#FFFDF7] to-[#FFF6DF] p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-[#7A5908]">
            <span className="inline-flex items-center gap-1.5">
              <Wallet className="h-4 w-4 text-[#C49622]" /> Prepaid Ad Wallet
            </span>
            <span className="rounded-full bg-white/80 border border-[#EAD296] px-2 py-0.5 text-[9.5px] font-black text-[#7A5908]">
              Non-Expiring
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-[#14120F]">
            {formatInrExact(wallet.balance_inr)}
          </p>
          <p className="mt-1 text-[11px] text-[#5C4E35]">
            Recharged: {formatInr(wallet.total_recharged_inr)} • Spent: {formatInrExact(wallet.total_spent_inr)}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EAD296] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#5C4E35]">
            <MousePointerClick className="h-4 w-4 text-orange-600" /> Billable Clicks &amp; Spend
          </div>
          <p className="mt-2 text-2xl font-black text-[#14120F]">
            {summary.totalClicks.toLocaleString("en-IN")}{" "}
            <span className="text-xs font-bold text-neutral-500">
              ({formatInrExact(summary.totalSpend)})
            </span>
          </p>
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            {summary.blockedClicks} repeat/bot clicks blocked (₹0)
          </p>
        </div>

        <div className="rounded-2xl border border-[#EAD296] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#5C4E35]">
            <ShoppingBag className="h-4 w-4 text-emerald-600" /> Attributed Ad Sales
          </div>
          <p className="mt-2 text-2xl font-black text-[#14120F]">
            {formatInr(summary.attributedRevenue)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {summary.attributedOrders} orders ({settings.attribution_window_hours}h click attribution)
          </p>
        </div>

        <div className="rounded-2xl border border-[#EAD296] bg-white p-4 shadow-xs">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#5C4E35]">
            <TrendingUp className="h-4 w-4 text-indigo-600" /> Live Campaign ROAS
          </div>
          <p className="mt-2 text-2xl font-black text-[#14120F]">
            {summary.roas > 0 ? `${summary.roas.toFixed(2)}x` : "—"}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {summary.activeCampaigns} live campaign{summary.activeCampaigns === 1 ? "" : "s"} • {summary.totalImpressions.toLocaleString("en-IN")} views
          </p>
        </div>
      </div>

      {/* Seller Protection Trust Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-950">
          <p className="font-black flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600" /> Stock-Aware Auto-Pause
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-800">
            If any product hits 0 ZebQuick stock, ads pause automatically at ₹0 waste and resume once restocked.
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200/90 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <p className="font-black flex items-center gap-1.5">
            <IndianRupee className="h-4 w-4 text-amber-600" /> Fair Second-Price Clearing
          </p>
          <p className="mt-0.5 text-[11px] text-amber-800">
            Never overpay your max bid — you only pay ₹0.10 above the runner-up (starting at {formatInr(settings.min_cpc_inr)}/click).
          </p>
        </div>
        <div className="rounded-2xl border border-sky-200/90 bg-sky-50/70 px-4 py-3 text-xs text-sky-950">
          <p className="font-black flex items-center gap-1.5">
            <Zap className="h-4 w-4 text-sky-600" /> Budget Range {formatInr(settings.min_budget_inr)} – {formatInr(settings.max_budget_inr)}
          </p>
          <p className="mt-0.5 text-[11px] text-sky-800">
            Start lean with {formatInr(settings.min_budget_inr)} and scale up to {formatInr(settings.max_budget_inr)} with daily spend caps.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#EAD296]/70 pb-2">
        <button
          type="button"
          onClick={() => setActiveView("campaigns")}
          data-keep-dark={activeView === "campaigns" ? "true" : undefined}
          style={activeView === "campaigns" ? { color: "#FFFFFF" } : undefined}
          className={`rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
            activeView === "campaigns"
              ? "bg-[#14120F] text-white shadow-xs"
              : "bg-white text-[#5C4E35] border border-[#EAD296] hover:bg-[#FFFDF8]"
          }`}
        >
          Live Campaigns ({campaigns.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveView("ledger")}
          data-keep-dark={activeView === "ledger" ? "true" : undefined}
          style={activeView === "ledger" ? { color: "#FFFFFF" } : undefined}
          className={`rounded-xl px-4 py-2 text-xs font-black transition cursor-pointer ${
            activeView === "ledger"
              ? "bg-[#14120F] text-white shadow-xs"
              : "bg-white text-[#5C4E35] border border-[#EAD296] hover:bg-[#FFFDF8]"
          }`}
        >
          Prepaid Wallet Ledger ({transactions.length})
        </button>
      </div>

      {/* Campaigns View */}
      {activeView === "campaigns" ? (
        loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-32 animate-pulse rounded-2xl bg-[#FFF6E5]" />
            ))}
          </div>
        ) : campaigns.length === 0 ? (
          <div className="rounded-3xl border border-[#EAD296] bg-gradient-to-b from-[#FFFDF8] to-[#FFF7E6] p-8 text-center">
            <h2 className="text-lg font-black text-[#14120F]">
              Launch Your First ZebQuick Sponsored Campaign
            </h2>
            <p className="mt-1.5 max-w-lg mx-auto text-xs text-[#5C4E35] leading-relaxed">
              Boost your in-stock ZebQuick products to Slot #1 &amp; #2 for local 5–6 Hr shoppers.
              Recharge starting at {formatInr(settings.min_budget_inr)} and pay only when a real buyer clicks!
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRechargeOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37] bg-white px-4 py-2.5 text-xs font-black text-[#7A5908] hover:bg-[#FFF8E6] cursor-pointer"
              >
                <Wallet className="h-4 w-4" />
                1. Recharge Ad Wallet ({formatInr(settings.min_budget_inr)}+)
              </button>
              <button
                type="button"
                onClick={openNewCampaignBuilder}
                data-keep-dark="true"
                style={{ color: "#FFFFFF" }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F03A46] to-[#EA580C] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 cursor-pointer"
              >
                <Plus className="h-4 w-4 text-white" />
                2. Create Campaign
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {campaigns.map((camp) => {
              const fmt = FORMAT_META[camp.campaign_type] || FORMAT_META.SEARCH_PLA;
              const spendPct = Math.min(
                100,
                Math.round(
                  (Number(camp.total_spend_inr || 0) / Math.max(1, Number(camp.total_budget_inr || 1))) *
                    100
                )
              );
              const isBusy = busyCampaignId === camp.id;
              const isAdminPaused = camp.status === "ADMIN_PAUSED";

              return (
                <div
                  key={camp.id}
                  className="rounded-2xl border border-[#EAD296] bg-white p-4 md:p-5 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-black text-[#14120F]">{camp.name}</h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                            camp.status === "ACTIVE"
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : camp.status === "ADMIN_PAUSED"
                                ? "bg-rose-100 text-rose-800 border border-rose-300"
                                : camp.status === "BUDGET_EXHAUSTED"
                                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                                  : "bg-neutral-100 text-neutral-700 border border-neutral-300"
                          }`}
                        >
                          {camp.status === "ACTIVE" ? "● LIVE" : camp.status.replace("_", " ")}
                        </span>
                        <span className="rounded-full bg-[#FFF7E6] border border-[#EAD296] px-2.5 py-0.5 text-[10px] font-extrabold text-[#7A5908]">
                          {fmt.short}
                        </span>
                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-700">
                          {camp.bid_strategy === "SMART_AUTO_BID"
                            ? `Smart Auto-Bid (≤₹${camp.max_cpc_inr})`
                            : `Manual CPC (₹${camp.max_cpc_inr})`}
                        </span>
                        {camp.stock_auto_paused && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-black text-amber-900">
                            <AlertTriangle className="h-3 w-3" />
                            Stock-Aware Auto-Paused (0 Stock)
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        {camp.in_stock_products}/{camp.total_products} products in stock
                        {Array.isArray(camp.target_keywords) && camp.target_keywords.length > 0
                          ? ` • Keywords: ${camp.target_keywords.slice(0, 6).join(", ")}`
                          : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openQuickEdit(camp)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-1.5 text-xs font-extrabold text-[#14120F] hover:bg-[#FFF6E0] cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Edit Bid / Cap
                      </button>
                      {!isAdminPaused && camp.status !== "ENDED" && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleStatus(camp)}
                          data-keep-dark={camp.status === "ACTIVE" ? undefined : "true"}
                          style={camp.status === "ACTIVE" ? undefined : { color: "#FFFFFF" }}
                          className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-black cursor-pointer transition disabled:opacity-50 ${
                            camp.status === "ACTIVE"
                              ? "border border-neutral-300 bg-neutral-100 text-neutral-800 hover:bg-neutral-200"
                              : "bg-emerald-600 text-white hover:bg-emerald-700"
                          }`}
                        >
                          {camp.status === "ACTIVE" ? (
                            <>
                              <Pause className="h-3.5 w-3.5" /> Pause
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" /> Resume
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Spend Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#5C4E35]">
                      <span>
                        Total Spend: <strong className="text-[#14120F]">{formatInrExact(camp.total_spend_inr)}</strong> / {formatInr(camp.total_budget_inr)} ({spendPct}%)
                      </span>
                      <span>
                        Today: <strong className="text-[#14120F]">{formatInrExact(camp.today_spend_inr)}</strong> / {formatInr(camp.daily_budget_inr)} daily cap
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5ECD7]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#EA580C] transition-all"
                        style={{ width: `${spendPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                    <div className="rounded-xl bg-[#FFFDF8] border border-[#F0E3C2] p-2.5">
                      <p className="text-[10px] font-bold text-neutral-500 flex items-center gap-1">
                        <Eye className="h-3 w-3" /> Impressions
                      </p>
                      <p className="mt-0.5 text-sm font-black text-[#14120F]">
                        {Number(camp.impressions_count || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FFFDF8] border border-[#F0E3C2] p-2.5">
                      <p className="text-[10px] font-bold text-neutral-500">Billable Clicks</p>
                      <p className="mt-0.5 text-sm font-black text-[#14120F]">
                        {Number(camp.clicks_count || 0).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FFFDF8] border border-[#F0E3C2] p-2.5">
                      <p className="text-[10px] font-bold text-neutral-500">CTR</p>
                      <p className="mt-0.5 text-sm font-black text-[#14120F]">{camp.ctr_pct}%</p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2.5">
                      <p className="text-[10px] font-bold text-emerald-700">Shield Saved</p>
                      <p className="mt-0.5 text-sm font-black text-emerald-900">
                        {Number(camp.blocked_clicks_count || 0)} clicks
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#FFFDF8] border border-[#F0E3C2] p-2.5">
                      <p className="text-[10px] font-bold text-neutral-500">Orders / Sales</p>
                      <p className="mt-0.5 text-sm font-black text-[#14120F]">
                        {camp.attributed_orders || 0} • {formatInr(camp.attributed_revenue_inr)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-2.5">
                      <p className="text-[10px] font-bold text-indigo-700">Live ROAS</p>
                      <p className="mt-0.5 text-sm font-black text-indigo-950">
                        {camp.roas > 0 ? `${camp.roas.toFixed(2)}x` : "—"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Prepaid Wallet Immutable Ledger */
        <div className="rounded-2xl border border-[#EAD296] bg-white overflow-hidden shadow-xs">
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              No wallet transactions yet. Recharge your Prepaid Ad Wallet starting from{" "}
              {formatInr(settings.min_budget_inr)} to begin.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FFF9EB] text-[11px] font-black uppercase text-[#7A5908] border-b border-[#EAD296]">
                  <tr>
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Details</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3E7C9]">
                  {transactions.map((tx) => {
                    const amt = Number(tx.amount_inr || 0);
                    const isCredit = amt >= 0;
                    return (
                      <tr key={tx.id} className="hover:bg-[#FFFDF8]">
                        <td className="px-4 py-3 text-neutral-600 whitespace-nowrap">
                          {new Date(tx.created_at).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                              isCredit
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-orange-100 text-orange-800"
                            }`}
                          >
                            {tx.tx_type}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#14120F] font-semibold">
                          {tx.note || tx.razorpay_payment_id || "—"}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-black whitespace-nowrap ${
                            isCredit ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {isCredit ? `+${formatInrExact(amt)}` : `-${formatInrExact(Math.abs(amt))}`}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#14120F] whitespace-nowrap">
                          {formatInrExact(tx.balance_after_inr)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: Razorpay Prepaid Ad Wallet Recharge */}
      {rechargeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto custom-scrollbar rounded-3xl border border-[#EAD296] bg-[#FFFDF9] p-5 md:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-800">
                  Prepaid Ad Wallet • Zero Expiry
                </span>
                <h2 className="mt-1.5 text-lg font-black text-[#14120F]">
                  Recharge ZebQuick Ad Wallet
                </h2>
                <p className="text-xs text-[#5C4E35]">
                  Allowed range: {formatInr(settings.min_budget_inr)} – {formatInr(settings.max_budget_inr)} per recharge. Balance only deducts on verified buyer clicks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRechargeOpen(false)}
                className="rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {budgetSlabs.map((slab) => {
                const selected = rechargeAmount === slab.amount;
                const estClicks = Math.floor(slab.amount / Math.max(1, settings.min_cpc_inr));
                return (
                  <button
                    key={slab.amount}
                    type="button"
                    onClick={() => setRechargeAmount(slab.amount)}
                    className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                      selected
                        ? "border-orange-500 bg-orange-50/80 ring-2 ring-orange-200"
                        : "border-[#EAD296] bg-white hover:bg-[#FFF9EC]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-base font-black text-[#14120F]">
                        {formatInr(slab.amount)}
                      </span>
                      <span className="rounded-full bg-[#FFF4D6] px-2 py-0.5 text-[9px] font-black text-[#7A5908]">
                        {slab.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] font-bold text-[#5C4E35]">{slab.label}</p>
                    <p className="mt-1 text-[10px] text-emerald-700 font-bold">
                      Up to ~{estClicks.toLocaleString("en-IN")} clicks at ₹{settings.min_cpc_inr} floor
                    </p>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-extrabold text-[#14120F]">
                Custom Amount (₹{settings.min_budget_inr.toLocaleString("en-IN")} – ₹{settings.max_budget_inr.toLocaleString("en-IN")})
              </label>
              <input
                type="number"
                min={settings.min_budget_inr}
                max={settings.max_budget_inr}
                step={500}
                value={rechargeAmount}
                onChange={(e) => setRechargeAmount(Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#EAD296] bg-white px-3.5 py-2.5 text-sm font-black text-[#14120F] focus:border-orange-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRechargeOpen(false)}
                className="rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-xs font-extrabold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={recharging}
                onClick={() => void handleWalletRecharge()}
                data-keep-dark="true"
                style={{ color: "#FFFFFF" }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F03A46] to-[#EA580C] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <Wallet className="h-4 w-4 text-white" />
                {recharging ? "Opening Razorpay..." : `Pay ${formatInr(rechargeAmount)} via Razorpay`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: 3-Step Campaign Builder */}
      {builderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto custom-scrollbar rounded-3xl border border-[#EAD296] bg-[#FFFDF9] p-5 md:p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-[10.5px] font-black uppercase text-orange-600">
                  <span>Step {builderStep} of 3</span>
                  <span>•</span>
                  <span>
                    {builderStep === 1
                      ? "Format & Name"
                      : builderStep === 2
                        ? "Select ZebQuick Products"
                        : "Budget, CPC Bid & Keywords"}
                  </span>
                </div>
                <h2 className="mt-1 text-lg font-black text-[#14120F]">
                  Create ZebQuick Sponsored Campaign
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="rounded-full p-1.5 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Step 1: Ad Format & Name */}
            {builderStep === 1 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#14120F]">
                    Campaign Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Festive Express Innerwear Boost"
                    value={campName}
                    onChange={(e) => setCampName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#EAD296] bg-white px-3.5 py-2.5 text-sm font-bold text-[#14120F] focus:border-orange-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#14120F] mb-2">
                    Choose Placement Format
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(["SEARCH_PLA", "CATEGORY_SHELF", "HOME_SPOTLIGHT"] as const).map((key) => {
                      const meta = FORMAT_META[key];
                      const Icon = meta.icon;
                      const active = campType === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setCampType(key)}
                          className={`rounded-2xl border p-3.5 text-left transition cursor-pointer ${
                            active
                              ? "border-orange-500 bg-orange-50/80 ring-2 ring-orange-200"
                              : "border-[#EAD296] bg-white hover:bg-[#FFF9EC]"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
                              <Icon className="h-4 w-4" />
                            </span>
                            {active && (
                              <span
                                data-keep-dark="true"
                                style={{ color: "#FFFFFF" }}
                                className="flex h-5 w-5 items-center justify-center rounded-full bg-orange-600 text-white"
                              >
                                <Check className="h-3 w-3 text-white" />
                              </span>
                            )}
                          </div>
                          <p className="mt-2.5 text-xs font-black text-[#14120F]">{meta.label}</p>
                          <p className="mt-1 text-[11px] text-[#5C4E35] leading-snug">{meta.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Select In-Stock Products */}
            {builderStep === 2 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#14120F]">
                    Select ZebQuick Products ({selectedProdIds.length} selected)
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700">
                    Out-of-stock SKUs auto-pause at ₹0 spend
                  </span>
                </div>

                {eligibleProducts.length === 0 ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center text-xs text-amber-900">
                    <p className="font-black">No ZebQuick products found in your catalog yet.</p>
                    <Link
                      href="/dashboard/inventory?tab=zebquick"
                      className="mt-2 inline-block font-extrabold text-orange-600 underline"
                    >
                      Enable products for ZebQuick first →
                    </Link>
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                    {eligibleProducts.map((p) => {
                      const checked = selectedProdIds.includes(String(p.id));
                      const stock = Number(p.zeb_quick_stock || 0);
                      const img =
                        p.image_url ||
                        (Array.isArray(p.images) && p.images[0]) ||
                        "";
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleProductSelection(String(p.id))}
                          className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition cursor-pointer ${
                            checked
                              ? "border-orange-500 bg-orange-50/70"
                              : "border-[#EAD296] bg-white hover:bg-[#FFFDF8]"
                          }`}
                        >
                          <div
                            data-keep-dark={checked ? "true" : undefined}
                            style={checked ? { color: "#FFFFFF" } : undefined}
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                              checked
                                ? "border-orange-600 bg-orange-600 text-white"
                                : "border-neutral-300 bg-white"
                            }`}
                          >
                            {checked && <Check className="h-3.5 w-3.5 text-white" />}
                          </div>
                          {img ? (
                            <img
                              src={img}
                              alt={p.title}
                              className="h-11 w-11 rounded-xl object-cover bg-neutral-100 shrink-0"
                            />
                          ) : (
                            <div className="h-11 w-11 rounded-xl bg-neutral-100 shrink-0" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-black text-[#14120F]">{p.title}</p>
                            <p className="text-[11px] text-neutral-500">
                              ₹{Number(p.zeb_quick_price || 0)} • {p.category_group || "ZebQuick"}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                              stock > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-900"
                            }`}
                          >
                            {stock > 0 ? `${stock} in stock` : "0 stock (Auto-Pause)"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Budget, Bid & Keywords */}
            {builderStep === 3 && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#14120F]">
                    Total Campaign Budget ({formatInr(settings.min_budget_inr)} – {formatInr(settings.max_budget_inr)})
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {budgetSlabs.map((slab) => (
                      <button
                        key={slab.amount}
                        type="button"
                        onClick={() => {
                          setTotalBudget(slab.amount);
                          setDailyBudget(Math.max(500, Math.round(slab.amount / 7)));
                        }}
                        data-keep-dark={totalBudget === slab.amount ? "true" : undefined}
                        style={totalBudget === slab.amount ? { color: "#FFFFFF" } : undefined}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-black cursor-pointer ${
                          totalBudget === slab.amount
                            ? "border-orange-500 bg-orange-600 text-white"
                            : "border-[#EAD296] bg-white text-[#14120F] hover:bg-[#FFF7E6]"
                        }`}
                      >
                        {formatInr(slab.amount)}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] font-bold text-[#5C4E35]">Custom Total Budget (₹)</span>
                      <input
                        type="number"
                        min={settings.min_budget_inr}
                        max={settings.max_budget_inr}
                        step={500}
                        value={totalBudget}
                        onChange={(e) => setTotalBudget(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-[#EAD296] bg-white px-3 py-2 text-sm font-black text-[#14120F]"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] font-bold text-[#5C4E35]">Daily Spend Cap (₹)</span>
                      <input
                        type="number"
                        min={250}
                        max={totalBudget}
                        step={100}
                        value={dailyBudget}
                        onChange={(e) => setDailyBudget(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-[#EAD296] bg-white px-3 py-2 text-sm font-black text-[#14120F]"
                      />
                    </div>
                  </div>
                </div>

                {/* Bidding Strategy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-extrabold text-[#14120F] mb-1.5">
                      Bidding Strategy
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setBidStrategy("SMART_AUTO_BID")}
                        className={`rounded-xl border p-2.5 text-left text-[11px] cursor-pointer ${
                          bidStrategy === "SMART_AUTO_BID"
                            ? "border-orange-500 bg-orange-50 font-black text-orange-900"
                            : "border-[#EAD296] bg-white font-bold text-neutral-700"
                        }`}
                      >
                        Smart Auto-Bid
                        <span className="block text-[9.5px] font-semibold text-neutral-500 mt-0.5">
                          Recommended ROAS
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBidStrategy("MANUAL_CPC")}
                        className={`rounded-xl border p-2.5 text-left text-[11px] cursor-pointer ${
                          bidStrategy === "MANUAL_CPC"
                            ? "border-orange-500 bg-orange-50 font-black text-orange-900"
                            : "border-[#EAD296] bg-white font-bold text-neutral-700"
                        }`}
                      >
                        Manual CPC
                        <span className="block text-[9.5px] font-semibold text-neutral-500 mt-0.5">
                          Fixed max bid
                        </span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-[#14120F] mb-1.5">
                      Max CPC Ceiling (₹{settings.min_cpc_inr} – ₹{settings.max_cpc_inr})
                    </label>
                    <input
                      type="number"
                      min={settings.min_cpc_inr}
                      max={settings.max_cpc_inr}
                      step={0.5}
                      value={maxCpc}
                      onChange={(e) => setMaxCpc(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#EAD296] bg-white px-3 py-2.5 text-sm font-black text-[#14120F]"
                    />
                    <p className="mt-1 text-[10px] text-neutral-500">
                      Second-Price Auction ensures you often pay close to ₹{settings.min_cpc_inr}/click.
                    </p>
                  </div>
                </div>

                {/* Search Keywords */}
                {campType === "SEARCH_PLA" && (
                  <div>
                    <label className="block text-xs font-extrabold text-[#14120F]">
                      Target Search Keywords (comma separated)
                    </label>
                    <input
                      type="text"
                      value={keywordsText}
                      onChange={(e) => setKeywordsText(e.target.value)}
                      placeholder="cotton vest, trunks, socks, dailywear"
                      className="mt-1.5 w-full rounded-xl border border-[#EAD296] bg-white px-3.5 py-2 text-xs font-bold text-[#14120F]"
                    />
                    {suggestedKeywords.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {suggestedKeywords.slice(0, 10).map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => appendKeywordChip(kw)}
                            className="rounded-full border border-[#EAD296] bg-[#FFF8E8] px-2.5 py-0.5 text-[10px] font-extrabold text-[#7A5908] hover:bg-[#FCEFC7] cursor-pointer"
                          >
                            + {kw}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {Number(wallet.balance_inr || 0) < settings.min_cpc_inr && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[11px] font-bold text-amber-900">
                    Your Ad Wallet balance is currently {formatInrExact(wallet.balance_inr)}. Your campaign will be saved as PAUSED and we&apos;ll open the Recharge popup right after so you can go LIVE immediately!
                  </div>
                )}
              </div>
            )}

            {/* Modal Footer Buttons */}
            <div className="flex items-center justify-between border-t border-[#F0E3C2] pt-4">
              <button
                type="button"
                onClick={() => {
                  if (builderStep === 1) setBuilderOpen(false);
                  else setBuilderStep((s) => (s === 3 ? 2 : 1));
                }}
                className="rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-extrabold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                {builderStep === 1 ? "Cancel" : "← Back"}
              </button>

              {builderStep < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (builderStep === 1 && campName.trim().length < 3) {
                      showToast("error", "Enter a campaign name (at least 3 characters).");
                      return;
                    }
                    if (builderStep === 2 && selectedProdIds.length === 0) {
                      showToast("error", "Select at least one ZebQuick product.");
                      return;
                    }
                    setBuilderStep((s) => (s === 1 ? 2 : 3));
                  }}
                  data-keep-dark="true"
                  style={{ color: "#FFFFFF" }}
                  className="rounded-xl bg-[#14120F] px-5 py-2.5 text-xs font-black text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Continue →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreateCampaign()}
                  data-keep-dark="true"
                  style={{ color: "#FFFFFF" }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F03A46] to-[#EA580C] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <Zap className="h-4 w-4 text-white" />
                  {creating ? "Launching..." : "Launch Campaign"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Quick Edit Daily Cap / CPC / Keywords */}
      {editingCamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#EAD296] bg-[#FFFDF9] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-black text-[#14120F]">Edit Campaign</h3>
                <p className="text-xs text-[#5C4E35]">{editingCamp.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCamp(null)}
                className="rounded-full p-1 text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-extrabold text-[#14120F]">
                  Daily Spend Cap (₹250 – {formatInr(editingCamp.total_budget_inr)})
                </label>
                <input
                  type="number"
                  min={250}
                  max={Number(editingCamp.total_budget_inr)}
                  step={100}
                  value={editDaily}
                  onChange={(e) => setEditDaily(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#EAD296] bg-white px-3 py-2 text-sm font-black text-[#14120F]"
                />
              </div>
              <div>
                <label className="block text-xs font-extrabold text-[#14120F]">
                  Max CPC Bid (₹{settings.min_cpc_inr} – ₹{settings.max_cpc_inr})
                </label>
                <input
                  type="number"
                  min={settings.min_cpc_inr}
                  max={settings.max_cpc_inr}
                  step={0.5}
                  value={editMaxCpc}
                  onChange={(e) => setEditMaxCpc(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-[#EAD296] bg-white px-3 py-2 text-sm font-black text-[#14120F]"
                />
              </div>
              {editingCamp.campaign_type === "SEARCH_PLA" && (
                <div>
                  <label className="block text-xs font-extrabold text-[#14120F]">
                    Target Keywords
                  </label>
                  <input
                    type="text"
                    value={editKeywords}
                    onChange={(e) => setEditKeywords(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#EAD296] bg-white px-3 py-2 text-xs font-bold text-[#14120F]"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCamp(null)}
                className="rounded-xl border border-neutral-300 bg-white px-4 py-2 text-xs font-extrabold text-neutral-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => void handleSaveEdit()}
                data-keep-dark="true"
                style={{ color: "#FFFFFF" }}
                className="rounded-xl bg-[#14120F] px-5 py-2 text-xs font-black text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {savingEdit ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
