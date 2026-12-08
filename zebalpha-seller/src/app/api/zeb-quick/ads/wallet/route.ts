import { NextResponse } from "next/server";
import { supabaseServer } from "@shared/utils/supabaseServer";
import {
  loadZebQuickAdSettings,
  resolveZebQuickSeller,
} from "@/lib/zebQuickSellerAuth";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await resolveZebQuickSeller(req);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = supabaseServer.schema("zeb_quick");
    const [settings, walletRes, txRes] = await Promise.all([
      loadZebQuickAdSettings(),
      db
        .from("ad_wallets")
        .select("*")
        .eq("seller_id", ctx.seller.id)
        .maybeSingle(),
      db
        .from("ad_wallet_transactions")
        .select("*")
        .eq("seller_id", ctx.seller.id)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);

    if (walletRes.error && walletRes.error.message.includes("does not exist")) {
      return NextResponse.json({
        migrationRequired: true,
        wallet: {
          seller_id: ctx.seller.id,
          balance_inr: 0,
          total_recharged_inr: 0,
          total_spent_inr: 0,
        },
        transactions: [],
        settings,
      });
    }

    return NextResponse.json({
      migrationRequired: false,
      wallet: walletRes.data || {
        seller_id: ctx.seller.id,
        balance_inr: 0,
        total_recharged_inr: 0,
        total_spent_inr: 0,
      },
      transactions: txRes.data || [],
      settings,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load ZebQuick Ad Wallet" },
      { status: 500 }
    );
  }
}
