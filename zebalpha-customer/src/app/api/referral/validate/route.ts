import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient, supabaseServer } from "@/shared/utils/supabaseServer";
import {
  getReferralWalletConfigServer,
  syncAndGetUserWalletSummary,
  validateReferralCouponForBuyer,
} from "@/lib/referralWalletServer";
import { computeWalletAndCoinRedemptionMath } from "@/lib/referralWalletTypes";

export const dynamic = "force-dynamic";

async function getAuthenticatedUser(request: NextRequest): Promise<User | null> {
  try {
    const authHeader =
      request.headers.get("authorization") || request.headers.get("Authorization");
    if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const { data, error } = await supabaseServer.auth.getUser(token);
        if (!error && data?.user) return data.user;
      }
    }
  } catch {}

  try {
    const cookieClient = await createSupabaseServerClient();
    const { data, error } = await cookieClient.auth.getUser();
    if (!error && data?.user) return data.user;
  } catch {}

  return null;
}

export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    const body = await request.json().catch(() => ({}));

    const code = String(body?.code || "").trim().toUpperCase();
    const subtotal = Math.max(0, Number(body?.subtotal) || 0);
    const buyerPhone = String(body?.phone || user?.user_metadata?.phone || "").trim() || null;
    const buyerUserId = user?.id || (typeof body?.userId === "string" ? body.userId : null);
    const buyerEmail = user?.email || (typeof body?.userEmail === "string" ? body.userEmail : null);
    const hasFirstOrderOffer = Boolean(body?.hasFirstOrderOffer);
    const useWalletCash = Boolean(body?.useWalletCash);
    const useAlphaCoins = Boolean(body?.useAlphaCoins);

    const config = await getReferralWalletConfigServer();

    let couponResult = {
      isReferralCoupon: false,
      valid: false,
      discountAmount: 0,
      code: code || undefined,
      reason: null as string | null,
      shortfall: undefined as number | undefined,
      creatorName: null as string | null,
    };

    if (code) {
      const refRes = await validateReferralCouponForBuyer({
        code,
        buyerUserId,
        buyerPhone,
        buyerEmail,
        subtotal,
      });
      couponResult = {
        isReferralCoupon: refRes.isReferralCoupon,
        valid: refRes.valid,
        discountAmount: refRes.discountAmount,
        code: refRes.code,
        reason: refRes.reason || null,
        shortfall: refRes.shortfall,
        creatorName: refRes.creatorName || null,
      };
    }

    let walletSummary = null;
    let walletMath = null;

    if (buyerUserId) {
      walletSummary = await syncAndGetUserWalletSummary(buyerUserId, buyerEmail);
      const hasReferralApplied = Boolean(
        couponResult.isReferralCoupon && couponResult.valid && !hasFirstOrderOffer
      );
      const couponDiscount = hasReferralApplied ? couponResult.discountAmount : 0;
      const subtotalAfterCoupon = Math.max(0, subtotal - couponDiscount);

      walletMath = computeWalletAndCoinRedemptionMath({
        subtotal,
        subtotalAfterCoupon,
        availableCash: walletSummary.availableCash,
        availableCoins: walletSummary.availableCoins,
        hasReferralCoupon: hasReferralApplied,
        hasFirstOrderOffer: hasFirstOrderOffer && !hasReferralApplied,
        useWalletCash,
        useAlphaCoins,
        config: walletSummary.config || config,
      });
    }

    return NextResponse.json({
      success: true,
      config,
      coupon: couponResult,
      wallet: walletSummary
        ? {
            availableCash: walletSummary.availableCash,
            availableCoins: walletSummary.availableCoins,
            availableCoinsRupees: walletSummary.availableCoinsRupees,
            totalSpendableRupees: walletSummary.totalSpendableRupees,
            pendingCash: walletSummary.pendingCash,
            pendingCoins: walletSummary.pendingCoins,
            nearestExpiryAt: walletSummary.nearestExpiryAt,
          }
        : null,
      redemption: walletMath,
    });
  } catch (err: any) {
    console.error("[Referral Validate Error]:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to validate referral & wallet." },
      { status: 500 }
    );
  }
}
