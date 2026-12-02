"use client";

import React, { useEffect, useState } from "react";
import {
  Gift,
  Wallet,
  Coins,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ShieldAlert,
  TrendingUp,
  Users,
  Ban,
  Check,
  Sparkles,
} from "lucide-react";

interface ReferralWalletConfig {
  enabled: boolean;
  min_order_value: number;
  friend_discount_amount: number;
  wallet_cash_percent: number;
  bonus_coins_per_referral: number;
  coins_per_rupee: number;
  monthly_coupon_limit: number;
  coupon_validity_days: number;
  max_uses_per_coupon: number;
  unlock_after_delivery_days: number;
  wallet_expiry_days: number;
  max_wallet_redeem_percent: number;
  max_wallet_redeem_rupees: number;
  max_coins_with_coupon: number;
  max_coins_with_coupon_percent: number;
  max_reward_cash_per_order: number;
}

const DEFAULT_CFG: ReferralWalletConfig = {
  enabled: true,
  min_order_value: 449,
  friend_discount_amount: 50,
  wallet_cash_percent: 3,
  bonus_coins_per_referral: 100,
  coins_per_rupee: 10,
  monthly_coupon_limit: 2,
  coupon_validity_days: 8,
  max_uses_per_coupon: 5,
  unlock_after_delivery_days: 7,
  wallet_expiry_days: 75,
  max_wallet_redeem_percent: 20,
  max_wallet_redeem_rupees: 100,
  max_coins_with_coupon: 200,
  max_coins_with_coupon_percent: 5,
  max_reward_cash_per_order: 150,
};

export default function ReferralWalletAdminView() {
  const [config, setConfig] = useState<ReferralWalletConfig>(DEFAULT_CFG);
  const [tablesReady, setTablesReady] = useState(true);
  const [stats, setStats] = useState({
    totalCoupons: 0,
    activeCoupons: 0,
    totalReferralOrders: 0,
    totalGmv: 0,
    totalDiscountGiven: 0,
    pendingCash: 0,
    pendingCoins: 0,
    activeCash: 0,
    activeCoins: 0,
  });
  const [coupons, setCoupons] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/referral-wallet", { credentials: "include" });
      const json = await res.json();
      if (json.success) {
        if (json.config) setConfig(json.config);
        setTablesReady(json.tablesReady !== false);
        if (json.stats) setStats(json.stats);
        setCoupons(Array.isArray(json.coupons) ? json.coupons : []);
      } else {
        setNotice({ type: "error", text: json.message || "Failed to load Referral & Wallet Engine." });
      }
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Network error loading engine." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/referral-wallet", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save settings.");
      }
      if (json.config) setConfig(json.config);
      setNotice({ type: "success", text: json.message || "Saved & synced live!" });
    } catch (err: any) {
      setNotice({ type: "error", text: err?.message || "Could not save settings." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoupon = async (couponId: string, nextActive: boolean) => {
    try {
      const res = await fetch("/api/admin/referral-wallet", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ couponId, is_active: nextActive }),
      });
      const json = await res.json();
      if (json.success) {
        setCoupons((prev) =>
          prev.map((c) => (c.id === couponId ? { ...c, is_active: nextActive } : c))
        );
        setNotice({
          type: "success",
          text: nextActive ? "Coupon re-activated." : "Coupon revoked.",
        });
      }
    } catch {}
  };

  const setNumField = (key: keyof ReferralWalletConfig, val: string) => {
    const parsed = Number(val);
    setConfig((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-md">
            <Gift className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Referral &amp; Wallet Growth Engine
              </h1>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                ₹0 SELLER LOSS • LIVE CONTROL
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
              Control verified-customer ₹50 referral coupons (8-day validity, max 5 accounts), 3% Wallet Cash, Alpha Coins, and redemption caps live.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 transition cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Telemetry
        </button>
      </div>

      {!tablesReady && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-bold text-amber-900">
          <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <p className="font-black">SQL Migration Pending</p>
            <p className="mt-0.5 font-medium">
              Run <code>supabase/add_referral_wallet_system.sql</code> in Supabase SQL Editor to create <code>customer_referral_coupons</code>, <code>referral_redemptions</code>, and <code>customer_wallet_ledger</code>. Settings below can already be saved!
            </p>
          </div>
        </div>
      )}

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold ${
            notice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {notice.type === "success" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Referral GMV</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            ₹{stats.totalGmv.toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
            {stats.totalReferralOrders} Friend Orders
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Active Coupons</span>
            <Users className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {stats.activeCoupons}
          </p>
          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
            {stats.totalCoupons} Total Created
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Active Wallet Liability</span>
            <Wallet className="h-4 w-4 text-blue-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            ₹{stats.activeCash.toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] font-semibold text-amber-600 mt-0.5">
            ⏳ Pending: ₹{stats.pendingCash}
          </p>
        </div>

        <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Active Alpha Coins</span>
            <Coins className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            {stats.activeCoins.toLocaleString("en-IN")}
          </p>
          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
            ≈ ₹{Math.floor(stats.activeCoins / Math.max(1, config.coins_per_rupee))} (Pending: {stats.pendingCoins})
          </p>
        </div>
      </div>

      {/* Live Rules Editor */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Live Rules &amp; Loss-Proof Guardrails
            </h2>
          </div>

          <label className="inline-flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-zinc-800 px-3.5 py-2 text-xs font-black text-slate-900 dark:text-white cursor-pointer">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => setConfig((p) => ({ ...p, enabled: e.target.checked }))}
              className="h-4 w-4 rounded accent-blue-600"
            />
            Program Active Live
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Min Order Value (₹)
            </label>
            <input
              type="number"
              value={config.min_order_value}
              onChange={(e) => setNumField("min_order_value", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Friend Coupon Discount (₹)
            </label>
            <input
              type="number"
              value={config.friend_discount_amount}
              onChange={(e) => setNumField("friend_discount_amount", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Referrer Wallet Cash (%)
            </label>
            <input
              type="number"
              step="0.5"
              value={config.wallet_cash_percent}
              onChange={(e) => setNumField("wallet_cash_percent", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Bonus Alpha Coins / Referral
            </label>
            <input
              type="number"
              value={config.bonus_coins_per_referral}
              onChange={(e) => setNumField("bonus_coins_per_referral", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Coins Per ₹1 (e.g. 10 = ₹1)
            </label>
            <input
              type="number"
              value={config.coins_per_rupee}
              onChange={(e) => setNumField("coins_per_rupee", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Monthly Coupon Limit / User
            </label>
            <input
              type="number"
              value={config.monthly_coupon_limit}
              onChange={(e) => setNumField("monthly_coupon_limit", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Coupon Validity (Days)
            </label>
            <input
              type="number"
              value={config.coupon_validity_days}
              onChange={(e) => setNumField("coupon_validity_days", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Max Different Accounts / Coupon
            </label>
            <input
              type="number"
              value={config.max_uses_per_coupon}
              onChange={(e) => setNumField("max_uses_per_coupon", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Post-Delivery Unlock Delay (Days)
            </label>
            <input
              type="number"
              value={config.unlock_after_delivery_days}
              onChange={(e) => setNumField("unlock_after_delivery_days", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Wallet &amp; Coin Expiry (Days)
            </label>
            <input
              type="number"
              value={config.wallet_expiry_days}
              onChange={(e) => setNumField("wallet_expiry_days", e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Max Wallet Redeem (% / ₹ Cap)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={config.max_wallet_redeem_percent}
                onChange={(e) => setNumField("max_wallet_redeem_percent", e.target.value)}
                title="Max % of cart"
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
              />
              <input
                type="number"
                value={config.max_wallet_redeem_rupees}
                onChange={(e) => setNumField("max_wallet_redeem_rupees", e.target.value)}
                title="Max ₹ per order"
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase text-slate-600 dark:text-zinc-300 mb-1">
              Max Coins w/ Friend Coupon (Coins / %)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={config.max_coins_with_coupon}
                onChange={(e) => setNumField("max_coins_with_coupon", e.target.value)}
                title="Max Alpha Coins with Friend Coupon"
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
              />
              <input
                type="number"
                value={config.max_coins_with_coupon_percent}
                onChange={(e) => setNumField("max_coins_with_coupon_percent", e.target.value)}
                title="Max % of cart"
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] hover:brightness-105 px-6 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Saving Rules..." : "Save & Publish Rules Live"}
          </button>
        </div>
      </form>

      {/* Created Referral Coupons Table */}
      <div className="rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
          Customer Referral Coupons ({coupons.length})
        </h2>

        {coupons.length === 0 ? (
          <p className="text-xs font-semibold text-slate-400 py-8 text-center">
            No customer referral coupons created yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-zinc-800 text-[10px] font-black uppercase text-slate-500">
                  <th className="py-2.5 pr-3">Code</th>
                  <th className="py-2.5 px-3">Creator</th>
                  <th className="py-2.5 px-3">Usage</th>
                  <th className="py-2.5 px-3">Expires</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {coupons.map((c) => {
                  const expired = new Date(c.expires_at).getTime() <= Date.now();
                  return (
                    <tr key={c.id}>
                      <td className="py-3 pr-3 font-mono font-black text-blue-700 dark:text-blue-400">
                        {c.code}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-900 dark:text-white">{c.creator_name || "Customer"}</p>
                        <p className="text-[10px] text-slate-500">{c.creator_email || c.creator_phone || ""}</p>
                      </td>
                      <td className="py-3 px-3 font-black">
                        {c.uses_count || 0} / {c.max_uses || 5}
                      </td>
                      <td className="py-3 px-3 text-slate-500">
                        {new Date(c.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                            c.is_active === false
                              ? "bg-rose-100 text-rose-700"
                              : expired
                                ? "bg-slate-200 text-slate-600"
                                : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {c.is_active === false ? "Revoked" : expired ? "Expired" : "Active"}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c.id, c.is_active === false)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10px] font-black uppercase cursor-pointer ${
                            c.is_active === false
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          {c.is_active === false ? (
                            <>
                              <Check className="h-3 w-3" /> Re-Enable
                            </>
                          ) : (
                            <>
                              <Ban className="h-3 w-3" /> Revoke
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
