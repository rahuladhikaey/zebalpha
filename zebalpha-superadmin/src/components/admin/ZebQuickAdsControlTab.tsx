"use client";

import { useCallback, useEffect, useState } from "react";

interface AdSettingsForm {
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

const DEFAULT_FORM: AdSettingsForm = {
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

function fmtInr(v: number): string {
  return `₹${Math.round(Number(v || 0)).toLocaleString("en-IN")}`;
}

export default function ZebQuickAdsControlTab() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<AdSettingsForm>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [busyCampId, setBusyCampId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadAdsData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/zeb-quick-ads?_t=${Date.now()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      setData(json);
      if (json?.settings) {
        setForm({
          ads_enabled: json.settings.ads_enabled !== false,
          min_budget_inr: Number(json.settings.min_budget_inr ?? 3500),
          max_budget_inr: Number(json.settings.max_budget_inr ?? 20000),
          min_cpc_inr: Number(json.settings.min_cpc_inr ?? 3),
          max_cpc_inr: Number(json.settings.max_cpc_inr ?? 50),
          default_banner_cpm_inr: Number(json.settings.default_banner_cpm_inr ?? 250),
          max_sponsored_per_feed: Number(json.settings.max_sponsored_per_feed ?? 4),
          sponsored_interval: Number(json.settings.sponsored_interval ?? 6),
          attribution_window_hours: Number(json.settings.attribution_window_hours ?? 72),
          click_dedupe_hours: Number(json.settings.click_dedupe_hours ?? 24),
        });
      }
    } catch {
      setNotice({ type: "err", text: "Failed to load ZebQuick Ads Engine data." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAdsData();
  }, [loadAdsData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/zeb-quick-ads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_settings", ...form }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.message || "Could not update ad settings." });
      } else {
        setNotice({ type: "ok", text: json.message || "Global Ad Engine settings saved." });
        await loadAdsData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCampaignStatus = async (campaignId: string, status: string) => {
    setBusyCampId(campaignId);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/zeb-quick-ads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_campaign_status", campaign_id: campaignId, status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setNotice({ type: "err", text: json.message || "Failed to update campaign status." });
      } else {
        setNotice({ type: "ok", text: json.message || "Campaign updated." });
        await loadAdsData();
      }
    } finally {
      setBusyCampId(null);
    }
  };

  const kpis = data?.kpis || {
    totalAdRevenueInr: 0,
    totalWalletRechargedInr: 0,
    totalWalletBalanceHeldInr: 0,
    activeCampaigns: 0,
    totalCampaigns: 0,
    totalBillableClicks: 0,
    totalBlockedClicks: 0,
    totalImpressions: 0,
    totalAttributedOrders: 0,
    totalAttributedRevenueInr: 0,
    platformRoas: 0,
  };
  const campaigns: any[] = Array.isArray(data?.campaigns) ? data.campaigns : [];
  const fraudLog: any[] = Array.isArray(data?.fraudLog) ? data.fraudLog : [];

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold ${
            notice.type === "ok"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/40 bg-rose-500/10 text-rose-300"
          }`}
        >
          {notice.text}
        </div>
      )}

      {data?.migrationRequired && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200">
          <p className="font-black">SQL Migration Pending</p>
          <p className="mt-1 text-amber-300/90">
            Execute <code className="font-mono font-bold">supabase/add_zeb_quick_ads_and_ranking_engine.sql</code> in Supabase SQL Editor to activate live ad revenue tracking, seller ad wallets, and anti-fraud click audit logs.
          </p>
        </div>
      )}

      {/* Platform Ad Revenue & Engine KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Net Platform Ad Revenue
          </p>
          <p className="mt-2 text-2xl font-black text-emerald-400">
            {fmtInr(kpis.totalAdRevenueInr)}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Billable Clicks: {Number(kpis.totalBillableClicks).toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Prepaid Seller Deposits
          </p>
          <p className="mt-2 text-2xl font-black text-white">
            {fmtInr(kpis.totalWalletRechargedInr)}
          </p>
          <p className="mt-1 text-xs text-amber-400 font-semibold">
            Unspent Wallet Float: {fmtInr(kpis.totalWalletBalanceHeldInr)}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Active Campaigns &amp; Shield
          </p>
          <p className="mt-2 text-2xl font-black text-white">
            {kpis.activeCampaigns}{" "}
            <span className="text-sm font-bold text-zinc-500">/ {kpis.totalCampaigns}</span>
          </p>
          <p className="mt-1 text-xs text-sky-400 font-semibold">
            {Number(kpis.totalBlockedClicks).toLocaleString("en-IN")} fraud/repeat clicks blocked
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Blended Platform ROAS
          </p>
          <p className="mt-2 text-2xl font-black text-orange-400">
            {kpis.platformRoas > 0 ? `${kpis.platformRoas.toFixed(2)}x` : "—"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Attributed GMV: {fmtInr(kpis.totalAttributedRevenueInr)} ({kpis.totalAttributedOrders} orders)
          </p>
        </div>
      </div>

      {/* Global ZebQuick Ad Engine Controls */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-white">
              Global ZebQuick Ad Engine Controls
            </h3>
            <p className="text-xs text-zinc-400">
              Changes take effect immediately across Customer Auctions, Seller Budget Slabs, and Checkout ROAS Attribution.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-extrabold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={form.ads_enabled}
              onChange={(e) => setForm({ ...form, ads_enabled: e.target.checked })}
              className="h-4 w-4 accent-orange-500"
            />
            <span>{form.ads_enabled ? "Sponsored Ads LIVE" : "Sponsored Ads PAUSED Globally"}</span>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Min Budget (₹)</label>
            <input
              type="number"
              min={500}
              value={form.min_budget_inr}
              onChange={(e) => setForm({ ...form, min_budget_inr: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Max Budget (₹)</label>
            <input
              type="number"
              min={1000}
              value={form.max_budget_inr}
              onChange={(e) => setForm({ ...form, max_budget_inr: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Floor CPC (₹)</label>
            <input
              type="number"
              min={1}
              step={0.5}
              value={form.min_cpc_inr}
              onChange={(e) => setForm({ ...form, min_cpc_inr: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Max CPC Cap (₹)</label>
            <input
              type="number"
              min={5}
              step={1}
              value={form.max_cpc_inr}
              onChange={(e) => setForm({ ...form, max_cpc_inr: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Banner CPM (₹/1K)</label>
            <input
              type="number"
              min={50}
              value={form.default_banner_cpm_inr}
              onChange={(e) => setForm({ ...form, default_banner_cpm_inr: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Max Sponsored / Feed</label>
            <input
              type="number"
              min={1}
              max={10}
              value={form.max_sponsored_per_feed}
              onChange={(e) => setForm({ ...form, max_sponsored_per_feed: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Organic Gap Interval</label>
            <input
              type="number"
              min={3}
              max={20}
              value={form.sponsored_interval}
              onChange={(e) => setForm({ ...form, sponsored_interval: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">ROAS Attribution Window</label>
            <select
              value={form.attribution_window_hours}
              onChange={(e) => setForm({ ...form, attribution_window_hours: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            >
              <option value={24}>24 Hours (1 Day)</option>
              <option value={48}>48 Hours (2 Days)</option>
              <option value={72}>72 Hours (3 Days — Default)</option>
              <option value={168}>168 Hours (7 Days)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-zinc-400">Click Shield Dedupe (Hrs)</label>
            <input
              type="number"
              min={1}
              max={72}
              value={form.click_dedupe_hours}
              onChange={(e) => setForm({ ...form, click_dedupe_hours: Number(e.target.value) })}
              className="mt-1 w-full rounded-xl bg-zinc-900 border border-zinc-700 px-3 py-2 text-xs font-black text-white"
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-orange-500 hover:bg-orange-600 px-4 py-2 text-xs font-black text-white cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Engine Config"}
            </button>
          </div>
        </div>
      </form>

      {/* Live Seller Campaigns Monitor */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-black text-white">Seller Sponsored Campaigns ({campaigns.length})</h3>
            <p className="text-[11px] text-zinc-400">
              Monitor live CPC campaigns, spend pacing, ROAS performance, and enforce instant compliance pauses.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAdsData()}
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800 cursor-pointer"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-black">Campaign &amp; Seller</th>
                <th className="px-4 py-3 font-black">Format / Bid</th>
                <th className="px-4 py-3 font-black">Spend / Budget</th>
                <th className="px-4 py-3 font-black">Clicks / Shield</th>
                <th className="px-4 py-3 font-black">Attributed Sales &amp; ROAS</th>
                <th className="px-4 py-3 font-black">Status</th>
                <th className="px-4 py-3 font-black text-right">Compliance Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {campaigns.map((c) => {
                const isBusy = busyCampId === c.id;
                const isAdminPaused = c.status === "ADMIN_PAUSED";
                return (
                  <tr key={c.id} className="hover:bg-zinc-900/50">
                    <td className="px-4 py-3">
                      <div className="font-black text-white">{c.name}</div>
                      <div className="text-[11px] text-zinc-400">
                        {c.seller?.name} {c.seller?.email ? `• ${c.seller.email}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-orange-400">{c.campaign_type}</div>
                      <div className="text-[11px] text-zinc-400">
                        {c.bid_strategy} (≤₹{c.max_cpc_inr})
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-black text-white">
                        {fmtInr(c.total_spend_inr)} / {fmtInr(c.total_budget_inr)}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Daily Cap: {fmtInr(c.daily_budget_inr)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-white">
                        {c.clicks_count} clicks ({c.ctr_pct}% CTR)
                      </div>
                      <div className="text-[11px] text-sky-400">
                        {c.blocked_clicks_count || 0} blocked (₹0)
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-black text-emerald-400">
                        {fmtInr(c.attributed_revenue_inr)} ({c.attributed_orders || 0} orders)
                      </div>
                      <div className="text-[11px] text-zinc-300">
                        ROAS: {c.roas > 0 ? `${c.roas.toFixed(2)}x` : "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                          c.status === "ACTIVE"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : c.status === "ADMIN_PAUSED"
                              ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                              : "bg-zinc-800 text-zinc-300 border border-zinc-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isAdminPaused ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCampaignStatus(c.id, "ACTIVE")}
                          className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-white cursor-pointer disabled:opacity-50"
                        >
                          Restore Live
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleCampaignStatus(c.id, "ADMIN_PAUSED")}
                          className="rounded-lg bg-rose-600/90 hover:bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white cursor-pointer disabled:opacity-50"
                        >
                          Admin Pause
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {campaigns.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-zinc-500">
                    No ZebQuick sponsored campaigns created yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Anti-Fraud Click Shield Audit Log */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
        <div className="border-b border-zinc-800 px-5 py-3.5">
          <h3 className="text-sm font-black text-white">
            Anti-Fraud Click Shield Audit Log ({fraudLog.length} recent blocks)
          </h3>
          <p className="text-[11px] text-zinc-400">
            Duplicate 24-hour repeat clicks, bot bursts, and out-of-stock clicks automatically shielded at ₹0 seller debit.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="px-4 py-3 font-black">Timestamp</th>
                <th className="px-4 py-3 font-black">Campaign / Seller</th>
                <th className="px-4 py-3 font-black">Placement</th>
                <th className="px-4 py-3 font-black">Shield Reason</th>
                <th className="px-4 py-3 font-black">Visitor / IP Hash</th>
                <th className="px-4 py-3 font-black text-right">Billed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {fraudLog.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-4 py-2.5 text-zinc-400 whitespace-nowrap">
                    {new Date(ev.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-white">{ev.campaign_name}</div>
                    <div className="text-[11px] text-zinc-400">{ev.seller_name}</div>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-300">{ev.placement}</td>
                  <td className="px-4 py-2.5">
                    <span className="rounded-full bg-sky-500/20 border border-sky-500/40 px-2 py-0.5 text-[10px] font-black text-sky-300">
                      {ev.block_reason || "BLOCKED"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[10.5px] text-zinc-400">
                    {String(ev.visitor_id || "").slice(0, 14)}
                    {ev.ip_hash ? ` • ${String(ev.ip_hash).slice(0, 10)}` : ""}
                  </td>
                  <td className="px-4 py-2.5 text-right font-black text-emerald-400">₹0</td>
                </tr>
              ))}
              {fraudLog.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-zinc-500">
                    No blocked clicks logged yet. The 24-hour Click Shield is active.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
