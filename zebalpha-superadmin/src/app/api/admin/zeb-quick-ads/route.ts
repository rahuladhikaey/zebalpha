import { NextResponse } from "next/server";
import { requireSuperAdmin, authErrorResponse } from "@/lib/authGuard";
import { supabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const DEFAULT_SETTINGS = {
  id: 1,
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

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);

    const db = supabaseServer.schema("zeb_quick");
    const [settingsRes, walletsRes, campsRes, clicksRes, sellersRes] = await Promise.all([
      db.from("ad_settings").select("*").eq("id", 1).maybeSingle(),
      db.from("ad_wallets").select("*").order("total_recharged_inr", { ascending: false }).limit(300),
      db.from("ad_campaigns").select("*").order("created_at", { ascending: false }).limit(200),
      db
        .from("ad_click_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(80),
      supabaseServer
        .from("sellers")
        .select("id, business_name, full_name, email, phone_number, mobile_number")
        .limit(500),
    ]);

    if (settingsRes.error && settingsRes.error.message.includes("does not exist")) {
      return NextResponse.json({
        success: true,
        migrationRequired: true,
        settings: DEFAULT_SETTINGS,
        kpis: {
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
        },
        campaigns: [],
        wallets: [],
        fraudLog: [],
      });
    }

    const sellerMap = new Map<string, any>();
    for (const s of sellersRes.data || []) {
      sellerMap.set(String(s.id), {
        id: String(s.id),
        name: s.business_name || s.full_name || "ZebQuick Seller",
        email: s.email || "",
        phone: s.mobile_number || s.phone_number || "",
      });
    }

    const wallets = (walletsRes.data || []) as any[];
    const campaigns = (campsRes.data || []) as any[];
    const clicks = (clicksRes.data || []) as any[];

    const totalWalletRechargedInr = wallets.reduce((s, w) => s + Number(w.total_recharged_inr || 0), 0);
    const totalWalletBalanceHeldInr = wallets.reduce((s, w) => s + Number(w.balance_inr || 0), 0);
    const totalAdRevenueInr = wallets.reduce((s, w) => s + Number(w.total_spent_inr || 0), 0);

    let activeCampaigns = 0;
    let totalBillableClicks = 0;
    let totalBlockedClicks = 0;
    let totalImpressions = 0;
    let totalAttributedOrders = 0;
    let totalAttributedRevenueInr = 0;

    const campNameMap = new Map<string, string>();
    const enrichedCampaigns = campaigns.map((c) => {
      campNameMap.set(String(c.id), String(c.name || "Campaign"));
      const spend = Number(c.total_spend_inr || 0);
      const rev = Number(c.attributed_revenue_inr || 0);
      const clicksCount = Number(c.clicks_count || 0);
      const impr = Number(c.impressions_count || 0);
      const blocked = Number(c.blocked_clicks_count || 0);
      const orders = Number(c.attributed_orders || 0);

      if (c.status === "ACTIVE") activeCampaigns += 1;
      totalBillableClicks += clicksCount;
      totalBlockedClicks += blocked;
      totalImpressions += impr;
      totalAttributedOrders += orders;
      totalAttributedRevenueInr += rev;

      const sellerInfo = sellerMap.get(String(c.seller_id)) || {
        id: String(c.seller_id),
        name: "ZebQuick Seller",
        email: "",
        phone: "",
      };

      return {
        ...c,
        seller: sellerInfo,
        ctr_pct: impr > 0 ? Math.round((clicksCount / impr) * 10000) / 100 : 0,
        roas: spend > 0 ? Math.round((rev / spend) * 100) / 100 : 0,
      };
    });

    const enrichedWallets = wallets.map((w) => ({
      ...w,
      seller: sellerMap.get(String(w.seller_id)) || {
        id: String(w.seller_id),
        name: "ZebQuick Seller",
        email: "",
        phone: "",
      },
    }));

    const fraudLog = clicks
      .filter((ev) => ev.is_billable === false)
      .slice(0, 40)
      .map((ev) => ({
        ...ev,
        campaign_name: campNameMap.get(String(ev.campaign_id)) || String(ev.campaign_id).slice(0, 8),
        seller_name: sellerMap.get(String(ev.seller_id))?.name || "ZebQuick Seller",
      }));

    return NextResponse.json({
      success: true,
      migrationRequired: false,
      settings: settingsRes.data || DEFAULT_SETTINGS,
      kpis: {
        totalAdRevenueInr: Math.round(totalAdRevenueInr * 100) / 100,
        totalWalletRechargedInr: Math.round(totalWalletRechargedInr * 100) / 100,
        totalWalletBalanceHeldInr: Math.round(totalWalletBalanceHeldInr * 100) / 100,
        activeCampaigns,
        totalCampaigns: campaigns.length,
        totalBillableClicks,
        totalBlockedClicks,
        totalImpressions,
        totalAttributedOrders,
        totalAttributedRevenueInr: Math.round(totalAttributedRevenueInr * 100) / 100,
        platformRoas:
          totalAdRevenueInr > 0
            ? Math.round((totalAttributedRevenueInr / totalAdRevenueInr) * 100) / 100
            : 0,
      },
      campaigns: enrichedCampaigns,
      wallets: enrichedWallets,
      fraudLog,
    });
  } catch (err) {
    return authErrorResponse(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireSuperAdmin(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    const db = supabaseServer.schema("zeb_quick");

    if (action === "update_settings") {
      const minBudget = Math.max(500, Math.round(Number(body.min_budget_inr ?? 3500)));
      const maxBudget = Math.max(minBudget, Math.min(500000, Math.round(Number(body.max_budget_inr ?? 20000))));
      const minCpc = Math.max(1, Math.round(Number(body.min_cpc_inr ?? 3) * 100) / 100);
      const maxCpc = Math.max(minCpc, Math.min(200, Math.round(Number(body.max_cpc_inr ?? 50) * 100) / 100));
      const defaultCpm = Math.max(50, Math.min(5000, Math.round(Number(body.default_banner_cpm_inr ?? 250))));
      const maxSponsored = Math.max(1, Math.min(10, Math.round(Number(body.max_sponsored_per_feed ?? 4))));
      const sponsoredInterval = Math.max(3, Math.min(20, Math.round(Number(body.sponsored_interval ?? 6))));
      const attrWindow = Math.max(1, Math.min(168, Math.round(Number(body.attribution_window_hours ?? 72))));
      const dedupeHours = Math.max(1, Math.min(72, Math.round(Number(body.click_dedupe_hours ?? 24))));
      const adsEnabled = Boolean(body.ads_enabled);

      const { data: updated, error } = await db
        .from("ad_settings")
        .upsert(
          {
            id: 1,
            ads_enabled: adsEnabled,
            min_budget_inr: minBudget,
            max_budget_inr: maxBudget,
            min_cpc_inr: minCpc,
            max_cpc_inr: maxCpc,
            default_banner_cpm_inr: defaultCpm,
            max_sponsored_per_feed: maxSponsored,
            sponsored_interval: sponsoredInterval,
            attribution_window_hours: attrWindow,
            click_dedupe_hours: dedupeHours,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        )
        .select()
        .single();

      if (error) {
        return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      }
      return NextResponse.json({
        success: true,
        settings: updated,
        message: "ZebQuick Ad Engine global settings saved.",
      });
    }

    if (action === "set_campaign_status") {
      const campaignId = String(body.campaign_id || "").trim();
      const nextStatus = String(body.status || "").toUpperCase();
      if (!campaignId || !["ACTIVE", "PAUSED", "ADMIN_PAUSED", "ENDED"].includes(nextStatus)) {
        return NextResponse.json(
          { success: false, message: "Valid campaign_id and status required." },
          { status: 400 }
        );
      }

      const { data: updated, error } = await db
        .from("ad_campaigns")
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq("id", campaignId)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ success: false, message: error.message }, { status: 500 });
      }
      return NextResponse.json({
        success: true,
        campaign: updated,
        message: `Campaign status updated to ${nextStatus}.`,
      });
    }

    if (action === "admin_credit_wallet") {
      const sellerId = String(body.seller_id || "").trim();
      const amountInr = Math.round(Number(body.amount_inr || 0));
      const note = String(body.note || `Admin promotional ad credit by ${admin.user}`).slice(0, 180);

      if (!sellerId || !Number.isFinite(amountInr) || amountInr <= 0 || amountInr > 100000) {
        return NextResponse.json(
          { success: false, message: "Valid seller_id and credit amount (₹1 – ₹1,00,000) required." },
          { status: 400 }
        );
      }

      const { data: rpcRes, error } = await db.rpc("credit_ad_wallet", {
        p_seller_id: sellerId,
        p_amount_inr: amountInr,
        p_idempotency_key: `admin_credit_${sellerId}_${Date.now()}`,
        p_tx_type: "ADMIN_ADJUSTMENT",
        p_note: note,
      });

      if (error || !rpcRes?.success) {
        return NextResponse.json(
          { success: false, message: error?.message || rpcRes?.error || "Failed to credit wallet" },
          { status: 500 }
        );
      }
      return NextResponse.json({
        success: true,
        balance_inr: rpcRes.balance_inr,
        message: `Credited ₹${amountInr.toLocaleString("en-IN")} ad credit to seller wallet.`,
      });
    }

    return NextResponse.json({ success: false, message: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return authErrorResponse(err);
  }
}
