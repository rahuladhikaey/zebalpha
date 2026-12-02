import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient, supabaseServer } from "@/shared/utils/supabaseServer";
import { createCustomerReferralCoupon } from "@/lib/referralWalletServer";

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
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Please sign in to create your personal referral coupon." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const customPrefix = typeof body?.customPrefix === "string" ? body.customPrefix.trim() : "";

    const userName =
      String(
        body?.userName ||
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split("@")[0] ||
          ""
      ).trim() || null;

    const userPhone =
      String(body?.userPhone || user.user_metadata?.phone || user.phone || "").trim() || null;

    const result = await createCustomerReferralCoupon({
      userId: user.id,
      userEmail: user.email || null,
      userName,
      userPhone,
      customPrefix,
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.message || "Could not create referral coupon." },
        { status: result.status || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      coupon: result.coupon,
      message: result.message,
    });
  } catch (err: any) {
    console.error("[Referral Coupon Create Error]:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to create referral coupon." },
      { status: 500 }
    );
  }
}
