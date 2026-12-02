import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient, supabaseServer } from "@/shared/utils/supabaseServer";
import { syncAndGetUserWalletSummary } from "@/lib/referralWalletServer";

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

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Please sign in to access your ZebAlpha Wallet & Referrals." },
        { status: 401 }
      );
    }

    const summary = await syncAndGetUserWalletSummary(user.id, user.email || null);
    return NextResponse.json({
      success: true,
      data: summary,
    });
  } catch (err: any) {
    console.error("[Referral Wallet GET Error]:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load wallet summary." },
      { status: 500 }
    );
  }
}
