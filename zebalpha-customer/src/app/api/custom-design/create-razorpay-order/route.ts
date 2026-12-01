import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { DEFAULT_APPAREL_BASES } from "@/lib/customDesignPresets";

export const dynamic = "force-dynamic";

const CUSTOM_DESIGN_MIN_PREPAID_ADVANCE = 79;

async function resolveAuthoritativeBasePrice(
  garmentType: string,
  fallbackUnitPrice: number
): Promise<number> {
  try {
    const { data: settingsRows } = await supabaseServer
      .from("store_settings")
      .select("key, value")
      .in("key", ["custom_design_apparel_bases", "custom_studio_apparel_bases"]);

    for (const row of settingsRows || []) {
      const list = Array.isArray(row?.value)
        ? row.value
        : Array.isArray((row?.value as any)?.bases)
          ? (row.value as any).bases
          : [];
      const matched = list.find(
        (b: any) =>
          String(b?.id || "").toLowerCase() === String(garmentType || "").toLowerCase()
      );
      if (matched && Number(matched.basePrice) > 0) {
        return Number(matched.basePrice);
      }
    }
  } catch (err) {
    console.warn("Custom design base price lookup fallback:", err);
  }

  const defaultMatched = DEFAULT_APPAREL_BASES.find(
    (b) => b.id.toLowerCase() === String(garmentType || "").toLowerCase()
  );
  if (defaultMatched?.basePrice && defaultMatched.basePrice > 0) {
    return Number(defaultMatched.basePrice);
  }

  return Math.max(CUSTOM_DESIGN_MIN_PREPAID_ADVANCE, Math.round(Number(fallbackUnitPrice) || 599));
}

export async function POST(req: NextRequest) {
  try {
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
          error: "Razorpay payment gateway is not configured on the server.",
        },
        { status: 500 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const garmentType = String(body.garmentType || "oversized_tee").trim();
    const quantity = Math.max(1, Math.min(100, parseInt(String(body.quantity || "1"), 10) || 1));
    const paymentPlan =
      String(body.paymentPlan || "ADVANCE_79").toUpperCase() === "FULL_PREPAID"
        ? "FULL_PREPAID"
        : "ADVANCE_79";
    const clientUnitPrice = Number(body.unitPrice || 0);

    const authoritativeUnitPrice = await resolveAuthoritativeBasePrice(
      garmentType,
      clientUnitPrice
    );
    const authoritativeTotal = authoritativeUnitPrice * quantity;

    // Strictly enforce NO 0-advance COD: minimum ₹79 prepaid advance required to confirm custom design order
    const payableAmount =
      paymentPlan === "FULL_PREPAID"
        ? authoritativeTotal
        : Math.min(CUSTOM_DESIGN_MIN_PREPAID_ADVANCE, authoritativeTotal);
    const balanceOnDelivery = Math.max(0, authoritativeTotal - payableAmount);
    const amountInPaise = Math.max(100, Math.round(payableAmount * 100));

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const receipt = `zdcust_${Date.now()}`.slice(0, 40);

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${auth}`,
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: "INR",
        receipt,
        notes: {
          order_type: "CUSTOM_DESIGN",
          payment_plan: paymentPlan,
          garment_type: garmentType,
          quantity: String(quantity),
          total_amount: String(authoritativeTotal),
          balance_on_delivery: String(balanceOnDelivery),
        },
      }),
    });

    const rawText = await rzpRes.text();
    let order: any = null;
    try {
      order = JSON.parse(rawText);
    } catch {
      order = null;
    }

    if (!rzpRes.ok || !order?.id) {
      const errDesc =
        order?.error?.description || "Unable to initialize Razorpay payment session.";
      console.error("[Custom Design Razorpay] Create order failed:", errDesc);
      return NextResponse.json(
        { success: false, error: errDesc },
        { status: rzpRes.status || 502 }
      );
    }

    return NextResponse.json({
      success: true,
      id: order.id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency || "INR",
      key: keyId,
      keyId,
      paymentPlan,
      unitPrice: authoritativeUnitPrice,
      totalAmount: authoritativeTotal,
      payableAmount,
      balanceOnDelivery,
    });
  } catch (error: any) {
    console.error("[Custom Design Razorpay] Error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error?.message || "Payment gateway initialization failed.",
      },
      { status: 500 }
    );
  }
}
