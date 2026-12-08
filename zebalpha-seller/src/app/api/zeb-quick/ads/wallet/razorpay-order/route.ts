import { NextResponse } from "next/server";
import {
  loadZebQuickAdSettings,
  resolveZebQuickSeller,
} from "@/lib/zebQuickSellerAuth";

export const dynamic = "force-dynamic";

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
        {
          success: false,
          error:
            "Online Razorpay recharge gateway is not configured right now. Please contact ZebAlpha Seller Support.",
        },
        { status: 503 }
      );
    }

    const settings = await loadZebQuickAdSettings();
    const body = await req.json().catch(() => ({}));
    const amountInr = Math.round(Number(body.amountInr || 0));

    if (
      !Number.isFinite(amountInr) ||
      amountInr < settings.min_budget_inr ||
      amountInr > settings.max_budget_inr
    ) {
      return NextResponse.json(
        {
          success: false,
          error: `Recharge amount must be between ₹${settings.min_budget_inr.toLocaleString("en-IN")} and ₹${settings.max_budget_inr.toLocaleString("en-IN")}.`,
        },
        { status: 400 }
      );
    }

    const amountPaise = amountInr * 100;
    const receipt = `zqad_${ctx.seller.id.slice(0, 8)}_${Date.now()}`.slice(0, 40);
    const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authBasic}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
        notes: {
          purpose: "zebquick_ad_wallet_topup",
          seller_id: ctx.seller.id,
          store_name: ctx.seller.store_name.slice(0, 80),
          amount_inr: String(amountInr),
        },
      }),
    });

    const rzpJson = await rzpRes.json().catch(() => ({}));
    if (!rzpRes.ok || !rzpJson.id) {
      return NextResponse.json(
        {
          success: false,
          error:
            rzpJson?.error?.description ||
            "Could not initialize Razorpay wallet recharge order.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      orderId: String(rzpJson.id),
      keyId,
      amountInr,
      amountPaise,
      currency: "INR",
      prefill: {
        name: ctx.seller.store_name,
        email: ctx.seller.email,
        contact: ctx.seller.phone,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Wallet recharge order creation failed" },
      { status: 500 }
    );
  }
}
