import { NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseServer } from "@shared/utils/supabaseServer";
import { resolveZebQuickSeller } from "@/lib/zebQuickSellerAuth";

export const dynamic = "force-dynamic";

function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  try {
    const generated = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
    const genBuf = Buffer.from(generated, "utf-8");
    const sigBuf = Buffer.from(signature, "utf-8");
    return genBuf.length === sigBuf.length && crypto.timingSafeEqual(genBuf, sigBuf);
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await resolveZebQuickSeller(req);
    if (!ctx) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const keyId = (
      process.env.RAZORPAY_KEY_ID ||
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
      ""
    ).trim();
    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();

    if (!keyId || !keySecret) {
      return NextResponse.json(
        { success: false, error: "Payment verification service is unavailable." },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const razorpay_order_id = String(body.razorpay_order_id || "").trim();
    const razorpay_payment_id = String(body.razorpay_payment_id || "").trim();
    const razorpay_signature = String(body.razorpay_signature || "").trim();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { success: false, error: "Missing Razorpay payment verification fields." },
        { status: 400 }
      );
    }

    if (
      !verifyRazorpaySignature(
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        keySecret
      )
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid Razorpay payment signature." },
        { status: 400 }
      );
    }

    // Fetch authoritative order metadata from Razorpay (never trust client-sent amount!)
    const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const orderRes = await fetch(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpay_order_id)}`,
      {
        headers: { Authorization: `Basic ${authBasic}` },
        cache: "no-store",
      }
    );
    const rzpOrder = await orderRes.json().catch(() => null);
    if (!orderRes.ok || !rzpOrder || !rzpOrder.amount) {
      return NextResponse.json(
        { success: false, error: "Could not verify Razorpay order record." },
        { status: 400 }
      );
    }

    const orderSellerId = String(rzpOrder?.notes?.seller_id || "");
    const orderPurpose = String(rzpOrder?.notes?.purpose || "");
    if (orderSellerId !== ctx.seller.id || orderPurpose !== "zebquick_ad_wallet_topup") {
      return NextResponse.json(
        { success: false, error: "Payment order does not belong to your seller account." },
        { status: 403 }
      );
    }

    const verifiedAmountInr = Math.round(Number(rzpOrder.amount) / 100);
    if (!Number.isFinite(verifiedAmountInr) || verifiedAmountInr <= 0) {
      return NextResponse.json(
        { success: false, error: "Invalid verified payment amount." },
        { status: 400 }
      );
    }

    const db = supabaseServer.schema("zeb_quick");
    const { data: rpcResult, error: rpcErr } = await db.rpc("credit_ad_wallet", {
      p_seller_id: ctx.seller.id,
      p_amount_inr: verifiedAmountInr,
      p_idempotency_key: `rzp_zq_ad_${razorpay_payment_id}`,
      p_razorpay_order_id: razorpay_order_id,
      p_razorpay_payment_id: razorpay_payment_id,
      p_tx_type: "TOPUP_RAZORPAY",
      p_note: `Prepaid ZebQuick Ad Wallet Recharge (₹${verifiedAmountInr.toLocaleString("en-IN")})`,
    });

    if (rpcErr || !rpcResult?.success) {
      return NextResponse.json(
        {
          success: false,
          error: rpcErr?.message || rpcResult?.error || "Failed to credit ZebQuick Ad Wallet.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      idempotent: Boolean(rpcResult.idempotent),
      creditedAmountInr: verifiedAmountInr,
      balanceInr: Number(rpcResult.balance_inr || 0),
      message: `₹${verifiedAmountInr.toLocaleString("en-IN")} added to your ZebQuick Ad Wallet!`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Wallet verification failed" },
      { status: 500 }
    );
  }
}
