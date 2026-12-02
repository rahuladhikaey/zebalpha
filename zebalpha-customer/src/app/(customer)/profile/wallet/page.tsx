"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import {
  Wallet,
  Coins,
  Gift,
  Copy,
  Check,
  Share2,
  Clock,
  Lock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
  Users,
  ShieldCheck,
  Ticket,
  ShoppingBag,
  RefreshCw,
} from "lucide-react";
import type { UserWalletSummary } from "@/lib/referralWalletServer";

function formatDaysRemaining(isoDate?: string | null): { text: string; expired: boolean; days: number } {
  if (!isoDate) return { text: "Active", expired: false, days: 99 };
  const diffMs = new Date(isoDate).getTime() - Date.now();
  if (diffMs <= 0) return { text: "Expired", expired: true, days: 0 };
  const days = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (days <= 1) return { text: "Expires today", expired: false, days: 1 };
  return { text: `${days} days left`, expired: false, days };
}

export default function CustomerWalletAndReferralsPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const [summary, setSummary] = useState<UserWalletSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Coupon creation form
  const [customPrefix, setCustomPrefix] = useState("");
  const [creating, setCreating] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const fetchWalletSummary = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch("/api/referral/wallet", {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setSummary(json.data);
      } else {
        setErrorMsg(json.message || "Could not load your wallet details.");
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Network error loading wallet.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading) {
      fetchWalletSummary();
    }
  }, [authLoading, fetchWalletSummary]);

  useEffect(() => {
    if (!customPrefix && (profile?.full_name || user?.user_metadata?.full_name || user?.email)) {
      const raw = String(
        profile?.full_name || user?.user_metadata?.full_name || user?.email?.split("@")[0] || ""
      )
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 6);
      if (raw.length >= 3) setCustomPrefix(raw);
    }
  }, [profile?.full_name, user, customPrefix]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || creating) return;
    setCreating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;

      const res = await fetch("/api/referral/coupons/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          customPrefix: customPrefix.trim(),
          userName: profile?.full_name || user.user_metadata?.full_name || user.email?.split("@")[0],
          userPhone: (profile as any)?.phone || user.user_metadata?.phone || "",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Could not create referral coupon.");
      } else {
        setSuccessMsg(json.message || `Coupon ${json.coupon?.code} created!`);
        await fetchWalletSummary();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Network error creating coupon.");
    } finally {
      setCreating(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2200);
    } catch {}
  };

  const handleShareWhatsApp = (code: string) => {
    const cfg = summary?.config;
    const minVal = cfg?.min_order_value ?? 449;
    const discVal = cfg?.friend_discount_amount ?? 50;
    const validDays = cfg?.coupon_validity_days ?? 8;
    const shareUrl = `https://zebalpha.shop/?fref=${encodeURIComponent(code)}`;
    const text = `🔥 Hey! Use my personal ZebAlpha coupon *${code}* to get *Flat ₹${discVal} OFF* on your order (min ₹${minVal}, valid ${validDays} days only!) 👕✨\n\nShop here (code auto-applies): ${shareUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  if (authLoading || loading) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] text-[#111827] pb-28">
        <Header title="Wallet & Referrals" subtitle="Earn 3% Cash + 100 Coins" />
        <div className="max-w-3xl mx-auto px-4 py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[#1A63F5]" />
          <p className="text-xs font-black uppercase tracking-widest text-[#1D4ED8]">
            Loading Wallet &amp; Reward Coins...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#F8FAFC] text-[#111827] pb-28">
        <Header title="Wallet & Referrals" subtitle="Earn 3% Cash + 100 Coins" />
        <div className="max-w-md mx-auto px-4 py-14 text-center">
          <div className="rounded-3xl bg-white border-2 border-[#BFDBFE] p-8 shadow-xl space-y-4">
            <div className="mx-auto h-16 w-16 rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] flex items-center justify-center text-[#1A63F5]">
              <Gift className="h-8 w-8" />
            </div>
            <h1 className="text-xl font-black text-[#111827]">
              Sign In to Unlock Wallet &amp; Referrals
            </h1>
            <p className="text-xs font-medium text-[#4B5563]">
              Create personal ₹50 OFF coupons for friends and earn 3% Wallet Cash + 100 Alpha Coins on every delivered order!
            </p>
            <Link
              href="/login"
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="inline-flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-lg"
            >
              Sign In Now
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const cfg = summary?.config;
  const minOrder = cfg?.min_order_value ?? 449;
  const friendOff = cfg?.friend_discount_amount ?? 50;
  const cashPct = cfg?.wallet_cash_percent ?? 3;
  const bonusCoins = cfg?.bonus_coins_per_referral ?? 100;
  const coinsPerRupee = cfg?.coins_per_rupee ?? 10;
  const monthlyLimit = cfg?.monthly_coupon_limit ?? 2;
  const validDays = cfg?.coupon_validity_days ?? 8;
  const maxUses = cfg?.max_uses_per_coupon ?? 5;
  const expiryDays = cfg?.wallet_expiry_days ?? 75;
  const unlockDays = cfg?.unlock_after_delivery_days ?? 7;

  const nearestExpInfo = formatDaysRemaining(summary?.nearestExpiryAt);
  const previewCode = `${(customPrefix || "ALPHA").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || "ALPHA"}${friendOff}`;

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#EFF6FF] via-[#FFFFFF] to-[#F0F9FF] text-[#111827] pb-28">
      <Header title="Wallet & Referrals" subtitle="Refer Friends • Earn Cash & Coins" />

      <div className="max-w-3xl mx-auto px-4 py-5 sm:py-8 space-y-5">
        {/* Top Back + Refresh Row */}
        <div className="flex items-center justify-between">
          <Link
            href="/profile"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#BFDBFE] px-3 py-2 text-xs font-black text-[#1D4ED8] shadow-sm hover:bg-[#EFF6FF] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Profile
          </Link>
          <button
            type="button"
            onClick={fetchWalletSummary}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#BFDBFE] px-3 py-2 text-xs font-bold text-[#111827] shadow-sm hover:bg-[#EFF6FF] transition cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#1A63F5]" /> Refresh
          </button>
        </div>

        {/* Alerts */}
        {errorMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMsg}</span>
          </div>
        )}

        {summary && !summary.tablesReady && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900">
            Database setup pending: Please run <code>supabase/add_referral_wallet_system.sql</code> in Supabase SQL Editor to activate live coupon creation &amp; wallet credits.
          </div>
        )}

        {/* 1. UNIFIED WALLET CASH + REWARD COINS HERO CARD */}
        <section
          data-photo-overlay="true"
          style={{
            background: "linear-gradient(135deg, #1D4ED8 0%, #1A63F5 55%, #0284C7 100%)",
            color: "#FFFFFF",
          }}
          className="rounded-3xl p-5 sm:p-6 shadow-[0_14px_34px_rgba(26,99,245,0.28)] border border-[#60A5FA]/40 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span
                style={{ color: "#DBEAFE" }}
                className="text-[10px] font-black uppercase tracking-[0.22em] block"
              >
                ZebAlpha Unified Balance
              </span>
              <h1 style={{ color: "#FFFFFF" }} className="text-2xl sm:text-3xl font-black mt-1 tracking-tight">
                ₹{(summary?.totalSpendableRupees ?? 0).toLocaleString("en-IN")}{" "}
                <span style={{ color: "#DBEAFE" }} className="text-xs font-bold">
                  Spendable Value
                </span>
              </h1>
            </div>
            <div className="h-11 w-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Wallet className="h-5 w-5 text-white" />
            </div>
          </div>

          {/* Two Sub-Balances: Wallet Cash + Unified Reward Coins */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/15 border border-white/25 p-3.5 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-white/90">
                <Wallet className="h-3.5 w-3.5 text-white" /> Wallet Cash
              </div>
              <p style={{ color: "#FFFFFF" }} className="text-xl sm:text-2xl font-black mt-1">
                ₹{(summary?.availableCash ?? 0).toLocaleString("en-IN")}
              </p>
              <p style={{ color: "#DBEAFE" }} className="text-[10px] font-semibold mt-0.5">
                3% earned per friend order
              </p>
            </div>

            <div className="rounded-2xl bg-white/15 border border-white/25 p-3.5 backdrop-blur-sm">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-white/90">
                <Coins className="h-3.5 w-3.5 text-white" /> Reward Coins
              </div>
              <p style={{ color: "#FFFFFF" }} className="text-xl sm:text-2xl font-black mt-1">
                {(summary?.availableCoins ?? 0).toLocaleString("en-IN")}
              </p>
              <p style={{ color: "#DBEAFE" }} className="text-[10px] font-semibold mt-0.5">
                = ₹{summary?.availableCoinsRupees ?? 0} ({coinsPerRupee} Coins = ₹1)
              </p>
            </div>
          </div>

          {/* Pending + Expiry Footer Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/20 text-[11px] font-bold">
            <div style={{ color: "#EFF6FF" }} className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-white shrink-0" />
              {(summary?.pendingCash ?? 0) > 0 || (summary?.pendingCoins ?? 0) > 0 ? (
                <span>
                  Pending: ₹{summary?.pendingCash ?? 0} + {summary?.pendingCoins ?? 0} Coins (unlocks {unlockDays}d post-delivery)
                </span>
              ) : (
                <span>{summary?.totalFriendsReferred ?? 0} Friends Referred • Valid {expiryDays} Days</span>
              )}
            </div>

            {summary?.nearestExpiryAt && !nearestExpInfo.expired && (summary?.totalSpendableRupees ?? 0) > 0 && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black text-[#1D4ED8] shadow-sm">
                ⏰ {nearestExpInfo.text}
              </span>
            )}
          </div>
        </section>

        {/* 2. PERSONAL REFERRAL COUPON CREATOR STUDIO */}
        <section className="rounded-3xl bg-white border-2 border-[#BFDBFE] p-5 sm:p-6 shadow-[0_10px_28px_rgba(26,99,245,0.08)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-10 w-10 rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] flex items-center justify-center text-[#1A63F5]">
                <Gift className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#111827] tracking-tight">
                  Create Personal Referral Coupon
                </h2>
                <p className="text-[11px] font-semibold text-[#4B5563]">
                  Friends save ₹{friendOff} (min ₹{minOrder}) • You earn {cashPct}% Wallet Cash + {bonusCoins} Coins!
                </p>
              </div>
            </div>

            <span className="rounded-full bg-[#EFF6FF] border border-[#93C5FD] px-3 py-1 text-[11px] font-black text-[#1D4ED8]">
              {summary?.couponsCreatedThisMonth ?? 0}/{monthlyLimit} Created This Month
            </span>
          </div>

          {/* Highlighted Rules Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#DCEBFF] p-2.5">
              <p className="text-[10px] font-bold text-[#4B5563] uppercase">Friend Gets</p>
              <p className="text-xs font-black text-[#1A63F5] mt-0.5">Flat ₹{friendOff} OFF</p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#DCEBFF] p-2.5">
              <p className="text-[10px] font-bold text-[#4B5563] uppercase">Validity</p>
              <p className="text-xs font-black text-[#111827] mt-0.5">{validDays} Days Only</p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#DCEBFF] p-2.5">
              <p className="text-[10px] font-bold text-[#4B5563] uppercase">Limit</p>
              <p className="text-xs font-black text-[#111827] mt-0.5">Max {maxUses} Friends (1x)</p>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#DCEBFF] p-2.5">
              <p className="text-[10px] font-bold text-[#4B5563] uppercase">You Earn</p>
              <p className="text-xs font-black text-[#15803D] mt-0.5">{cashPct}% + {bonusCoins} Coins</p>
            </div>
          </div>

          {/* Verified Customer Gate */}
          {!summary?.isVerifiedCustomer ? (
            <div className="rounded-2xl border-2 border-dashed border-[#93C5FD] bg-[#F0F9FF] p-5 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-white border border-[#93C5FD] flex items-center justify-center text-[#1A63F5] shadow-sm">
                <Lock className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-black text-[#111827]">
                  Verified Customers Only — Complete 1 Delivered Order to Unlock!
                </h3>
                <p className="text-xs font-medium text-[#4B5563] max-w-md mx-auto">
                  Only verified ZebAlpha shoppers can generate personal ₹{friendOff} OFF coupons. Place &amp; receive your first order to unlock 2 coupons every month!
                </p>
              </div>
              <Link
                href="/products"
                data-photo-overlay="true"
                style={{ color: "#FFFFFF" }}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] px-6 py-3 text-xs font-black uppercase tracking-wider text-white shadow-md"
              >
                <ShoppingBag className="h-4 w-4" /> Shop Now &amp; Unlock
              </Link>
            </div>
          ) : (
            <form onSubmit={handleCreateCoupon} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex-1">
                  <label className="block text-[10px] font-black uppercase tracking-wider text-[#1D4ED8] mb-1">
                    Personalize Your Code Prefix (3–8 Letters)
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={customPrefix}
                    onChange={(e) =>
                      setCustomPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                    }
                    placeholder="e.g. RAHUL"
                    disabled={(summary?.remainingCouponsThisMonth ?? 0) <= 0}
                    className="w-full rounded-2xl border-2 border-[#BFDBFE] bg-[#F8FAFC] px-4 py-3 text-sm font-black uppercase tracking-widest text-[#111827] outline-none focus:border-[#1A63F5] focus:bg-white disabled:opacity-50"
                  />
                </div>
                <div className="sm:self-end">
                  <button
                    type="submit"
                    disabled={creating || (summary?.remainingCouponsThisMonth ?? 0) <= 0}
                    data-photo-overlay="true"
                    style={{ color: "#FFFFFF" }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] hover:brightness-105 active:scale-95 px-6 py-3.5 text-xs font-black uppercase tracking-wider text-white shadow-[0_8px_20px_rgba(26,99,245,0.28)] disabled:opacity-50 cursor-pointer transition"
                  >
                    {creating ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    {(summary?.remainingCouponsThisMonth ?? 0) <= 0
                      ? "Monthly Limit Used (2/2)"
                      : `Create ${previewCode}`}
                  </button>
                </div>
              </div>
              <p className="text-[11px] font-semibold text-[#4B5563]">
                Note: You cannot use your own coupon on your own account. Share it with up to {maxUses} friends (1 use each) — and ask a friend for their coupon to get ₹{friendOff} OFF on your next order!
              </p>
            </form>
          )}

          {/* Active & Past Created Coupons */}
          {summary && summary.myCoupons.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-[#E2E8F0]">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#111827] flex items-center gap-1.5">
                <Ticket className="h-4 w-4 text-[#1A63F5]" /> My Referral Coupons ({summary.myCoupons.length})
              </h3>

              <div className="space-y-3">
                {summary.myCoupons.map((c) => {
                  const exp = formatDaysRemaining(c.expires_at);
                  const uses = Number(c.uses_count || 0);
                  const maxU = Number(c.max_uses || maxUses);
                  const isExhausted = uses >= maxU;
                  const isLive = c.is_active !== false && !exp.expired && !isExhausted;
                  const progressPct = Math.min(100, Math.round((uses / Math.max(1, maxU)) * 100));

                  return (
                    <div
                      key={c.id}
                      className={`rounded-2xl border-2 p-4 space-y-3 transition ${
                        isLive
                          ? "border-[#93C5FD] bg-gradient-to-br from-[#FFFFFF] to-[#F0F9FF]"
                          : "border-[#E2E8F0] bg-[#F8FAFC] opacity-75"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] px-3 py-1.5 font-mono text-base font-black tracking-widest text-[#1D4ED8]">
                            {c.code}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                              isLive
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {!c.is_active
                              ? "Inactive"
                              : exp.expired
                                ? "Expired"
                                : isExhausted
                                  ? "5/5 Completed"
                                  : exp.text}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-black text-[#111827]">
                          <Users className="h-3.5 w-3.5 text-[#1A63F5]" />
                          {uses}/{maxU} Friends
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="h-2 w-full rounded-full bg-[#DCEBFF] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#10B981] transition-all"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      {/* Share & Copy Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(c.code)}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#93C5FD] bg-white px-4 py-2 text-xs font-black text-[#1D4ED8] hover:bg-[#EFF6FF] transition cursor-pointer"
                        >
                          {copiedCode === c.code ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied!
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" /> Copy Code
                            </>
                          )}
                        </button>

                        {isLive && (
                          <button
                            type="button"
                            onClick={() => handleShareWhatsApp(c.code)}
                            data-photo-overlay="true"
                            style={{ color: "#FFFFFF" }}
                            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] px-4 py-2 text-xs font-black text-white shadow-sm transition cursor-pointer"
                          >
                            <Share2 className="h-3.5 w-3.5" /> Share on WhatsApp
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 3. CRYSTAL-CLEAR CHECKOUT RULES SUMMARY */}
        <section className="rounded-3xl bg-white border border-[#DCEBFF] p-5 shadow-sm space-y-2.5">
          <h3 className="text-xs font-black uppercase tracking-wider text-[#111827] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#1A63F5]" /> How Wallet &amp; Alpha Coins Work at Checkout
          </h3>
          <ul className="space-y-1.5 text-xs font-medium text-[#374151] list-disc pl-5">
            <li>
              <strong>Min Order ₹{minOrder}:</strong> Friend Coupon gives <strong>Flat ₹{friendOff} OFF</strong> (valid {validDays} days, up to {maxUses} different accounts, 1 use per account).
            </li>
            <li>
              <strong>No Double Stacking:</strong> Either <strong>₹100 1st Order Offer</strong> OR <strong>₹{friendOff} Friend Coupon</strong> applies — never both together.
            </li>
            <li>
              <strong>Friend Coupon + Alpha Coins Allowed:</strong> You cannot combine a Friend Coupon with Wallet Cash, <strong>but you CAN combine a Friend Coupon with Alpha Coins</strong> (up to {cfg?.max_coins_with_coupon ?? 200} Coins = ₹{Math.floor((cfg?.max_coins_with_coupon ?? 200) / coinsPerRupee)})!
            </li>
            <li>
              <strong>Without Coupon:</strong> Spend Wallet Cash + Alpha Coins together up to <strong>{cfg?.max_wallet_redeem_percent ?? 20}% of cart (max ₹{cfg?.max_wallet_redeem_rupees ?? 100}/order)</strong>.
            </li>
            <li>
              <strong>Safe Unlock &amp; Validity:</strong> Rewards unlock automatically <strong>{unlockDays} days after delivery</strong> and remain valid for <strong>{expiryDays} days</strong>.
            </li>
          </ul>
        </section>

        {/* 4. WALLET & COINS PASSBOOK */}
        <section className="rounded-3xl bg-white border border-[#DCEBFF] p-5 sm:p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-black uppercase tracking-wider text-[#111827]">
            Wallet &amp; Coins Passbook
          </h3>

          {!summary || summary.ledger.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] py-10 px-4 text-center space-y-1">
              <p className="text-xs font-black text-[#111827]">No Transactions Yet</p>
              <p className="text-[11px] font-medium text-[#4B5563]">
                Share your referral coupon with friends — every order appears right here!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {summary.ledger.map((entry) => {
                const isDebit = entry.entry_type === "ORDER_REDEMPTION";
                const statusBadge =
                  entry.status === "ACTIVE"
                    ? "bg-emerald-100 text-emerald-800"
                    : entry.status === "PENDING"
                      ? "bg-blue-100 text-blue-800"
                      : entry.status === "SPENT"
                        ? "bg-slate-100 text-slate-700"
                        : "bg-rose-100 text-rose-700";

                return (
                  <div
                    key={entry.id}
                    className="py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${statusBadge}`}>
                          {entry.status}
                        </span>
                        <span className="text-[10px] font-semibold text-[#64748B]">
                          {new Date(entry.created_at).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#111827] leading-snug">
                        {entry.description || entry.entry_type.replace(/_/g, " ")}
                      </p>
                      {entry.status === "ACTIVE" && entry.expires_at && (
                        <p className="text-[10px] font-semibold text-[#1A63F5]">
                          Valid till {new Date(entry.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                        </p>
                      )}
                    </div>

                    <div className="text-right shrink-0 space-y-0.5">
                      {Number(entry.cash_amount || 0) !== 0 && (
                        <p className={`text-xs font-black ${isDebit ? "text-rose-600" : "text-emerald-700"}`}>
                          {isDebit ? "-" : "+"}₹{Math.abs(Number(entry.cash_amount))}
                        </p>
                      )}
                      {Number(entry.coins_amount || 0) !== 0 && (
                        <p className={`text-[11px] font-black ${isDebit ? "text-rose-600" : "text-[#1A63F5]"}`}>
                          {isDebit ? "-" : "+"}
                          {Math.abs(Number(entry.coins_amount))} Coins
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
