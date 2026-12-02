import { NextResponse } from "next/server";
import { supabaseServer } from "@shared/utils/supabaseServer";
import { requireSuperAdmin, authErrorResponse } from "@/lib/authGuard";
import { triggerCacheInvalidation } from "@/shared/utils/cacheInvalidator";

export const dynamic = "force-dynamic";

const SETTING_KEY = "referral_wallet_config";

const DEFAULT_CONFIG = {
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

function sanitizeConfig(raw: any) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CONFIG };
  const n = (k: keyof typeof DEFAULT_CONFIG, min: number, max: number) => {
    const v = Number(raw[k]);
    if (!Number.isFinite(v)) return DEFAULT_CONFIG[k] as number;
    return Math.min(max, Math.max(min, v));
  };
  return {
    enabled: raw.enabled !== false,
    min_order_value: Math.round(n("min_order_value", 99, 10000)),
    friend_discount_amount: Math.round(n("friend_discount_amount", 10, 500)),
    wallet_cash_percent: Number(n("wallet_cash_percent", 0, 20).toFixed(2)),
    bonus_coins_per_referral: Math.round(n("bonus_coins_per_referral", 0, 2000)),
    coins_per_rupee: Math.round(n("coins_per_rupee", 1, 100)),
    monthly_coupon_limit: Math.round(n("monthly_coupon_limit", 1, 20)),
    coupon_validity_days: Math.round(n("coupon_validity_days", 1, 60)),
    max_uses_per_coupon: Math.round(n("max_uses_per_coupon", 1, 100)),
    unlock_after_delivery_days: Math.round(n("unlock_after_delivery_days", 0, 30)),
    wallet_expiry_days: Math.round(n("wallet_expiry_days", 15, 365)),
    max_wallet_redeem_percent: Math.round(n("max_wallet_redeem_percent", 5, 50)),
    max_wallet_redeem_rupees: Math.round(n("max_wallet_redeem_rupees", 10, 1000)),
    max_coins_with_coupon: Math.round(n("max_coins_with_coupon", 0, 2000)),
    max_coins_with_coupon_percent: Math.round(n("max_coins_with_coupon_percent", 0, 20)),
    max_reward_cash_per_order: Math.round(n("max_reward_cash_per_order", 10, 1000)),
  };
}

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
  } catch (authErr: any) {
    if (authErr?.name === "AuthError") return authErrorResponse(authErr);
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const [cfgRes, couponsRes, redemptionsRes, ledgerRes] = await Promise.all([
      supabaseServer.from("store_settings").select("value").eq("key", SETTING_KEY).maybeSingle(),
      supabaseServer
        .from("customer_referral_coupons")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100),
      supabaseServer
        .from("referral_redemptions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200),
      supabaseServer
        .from("customer_wallet_ledger")
        .select("status, cash_amount, coins_amount, remaining_cash, remaining_coins, entry_type")
        .in("status", ["PENDING", "ACTIVE"])
        .limit(500),
    ]);

    const config = sanitizeConfig(cfgRes.data?.value);
    const tablesReady = !(
      couponsRes.error?.message?.includes("does not exist") ||
      redemptionsRes.error?.message?.includes("does not exist")
    );

    const coupons = tablesReady ? couponsRes.data || [] : [];
    const redemptions = tablesReady ? redemptionsRes.data || [] : [];
    const openLedger = tablesReady ? ledgerRes.data || [] : [];

    const now = Date.now();
    const activeCouponsCount = coupons.filter(
      (c: any) =>
        c.is_active !== false &&
        new Date(c.expires_at).getTime() > now &&
        Number(c.uses_count || 0) < Number(c.max_uses || 5)
    ).length;

    const validRedemptions = redemptions.filter((r: any) => r.status !== "CANCELLED");
    const totalGmv = validRedemptions.reduce((s: number, r: any) => s + Number(r.order_subtotal || 0), 0);
    const totalDiscountGiven = validRedemptions.reduce((s: number, r: any) => s + Number(r.discount_given || 0), 0);

    let pendingCash = 0;
    let pendingCoins = 0;
    let activeCash = 0;
    let activeCoins = 0;

    for (const row of openLedger as any[]) {
      if (row.status === "PENDING") {
        pendingCash += Math.max(0, Number(row.cash_amount || 0));
        pendingCoins += Math.max(0, Number(row.coins_amount || 0));
      } else if (row.status === "ACTIVE") {
        activeCash += Math.max(0, Number(row.remaining_cash || 0));
        activeCoins += Math.max(0, Number(row.remaining_coins || 0));
      }
    }

    return NextResponse.json({
      success: true,
      tablesReady,
      config,
      stats: {
        totalCoupons: coupons.length,
        activeCoupons: activeCouponsCount,
        totalReferralOrders: validRedemptions.length,
        totalGmv: Math.round(totalGmv),
        totalDiscountGiven: Math.round(totalDiscountGiven),
        pendingCash: Math.round(pendingCash),
        pendingCoins: Math.round(pendingCoins),
        activeCash: Math.round(activeCash),
        activeCoins: Math.round(activeCoins),
      },
      coupons,
      recentRedemptions: redemptions.slice(0, 30),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load referral & wallet telemetry" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await requireSuperAdmin(req);
  } catch (authErr: any) {
    if (authErr?.name === "AuthError") return authErrorResponse(authErr);
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const config = sanitizeConfig(body?.config ?? body);
    const nowIso = new Date().toISOString();

    const { data: existing } = await supabaseServer
      .from("store_settings")
      .select("id")
      .eq("key", SETTING_KEY)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await supabaseServer
        .from("store_settings")
        .update({ value: config, updated_at: nowIso })
        .eq("id", existing.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await supabaseServer
        .from("store_settings")
        .upsert({ key: SETTING_KEY, value: config, updated_at: nowIso }, { onConflict: "key" });
      if (error) throw new Error(error.message);
    }

    await triggerCacheInvalidation({ target: "all" }).catch(() => false);

    return NextResponse.json({
      success: true,
      config,
      message: "Referral & Wallet Engine rules updated live across Web & Android App!",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to save referral config." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    await requireSuperAdmin(req);
  } catch (authErr: any) {
    if (authErr?.name === "AuthError") return authErrorResponse(authErr);
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const couponId = String(body?.couponId || "").trim();
    if (!couponId) {
      return NextResponse.json({ success: false, message: "couponId is required." }, { status: 400 });
    }

    const updates: Record<string, any> = { updated_at: new Date().toISOString() };
    if (typeof body?.is_active === "boolean") {
      updates.is_active = body.is_active;
      updates.revoked_reason = body.is_active ? null : String(body?.revoked_reason || "Revoked by SuperAdmin");
    }
    if (body?.max_uses !== undefined) {
      updates.max_uses = Math.max(1, Math.min(200, Math.round(Number(body.max_uses) || 5)));
    }

    const { error } = await supabaseServer
      .from("customer_referral_coupons")
      .update(updates)
      .eq("id", couponId);

    if (error) throw new Error(error.message);

    return NextResponse.json({
      success: true,
      message: "Referral coupon updated successfully.",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to update referral coupon." },
      { status: 500 }
    );
  }
}
