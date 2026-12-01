import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { supabaseServer } from "@/lib/supabaseServer";
import { DEFAULT_APPAREL_BASES } from "@/lib/customDesignPresets";

export const dynamic = "force-dynamic";

const MIN_PREPAID_ADVANCE = 79;

async function resolveAuthoritativeUnitPrice(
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
    console.warn("Custom design submit base price lookup fallback:", err);
  }

  const defaultMatched = DEFAULT_APPAREL_BASES.find(
    (b) => b.id.toLowerCase() === String(garmentType || "").toLowerCase()
  );
  if (defaultMatched?.basePrice && defaultMatched.basePrice > 0) {
    return Number(defaultMatched.basePrice);
  }

  return Math.max(MIN_PREPAID_ADVANCE, Math.round(Number(fallbackUnitPrice) || 599));
}

async function fetchVerifiedRazorpayOrder(
  razorpayOrderId: string,
  keyId: string,
  keySecret: string
): Promise<{ amountPaise: number; notes: Record<string, any> } | null> {
  if (!keyId || !keySecret || !razorpayOrderId) return null;
  try {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const amountPaise = Number(data?.amount || 0);
    if (amountPaise <= 0) return null;
    return { amountPaise, notes: data?.notes || {} };
  } catch (err) {
    console.warn("Razorpay order cross-check notice:", err);
    return null;
  }
}

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  try {
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");
    const a = Buffer.from(expected, "utf-8");
    const b = Buffer.from(signature, "utf-8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function uploadArtworkToCloudinary(file: File | Blob, fileName: string): Promise<string | null> {
  try {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME || "vtweyirx";
    const uploadPreset = process.env.CLOUDINARY_UPLOAD_PRESET || "zebalpha_preset";
    const fd = new FormData();
    fd.append("file", file, fileName);
    fd.append("upload_preset", uploadPreset);
    fd.append("folder", "custom-design-orders");

    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) return null;
    const json = await res.json();
    const secureUrl = json?.secure_url || json?.url || "";
    if (!secureUrl) return null;
    return secureUrl.includes("/image/upload/")
      ? secureUrl.replace("/image/upload/", "/image/upload/f_auto,q_auto:good/")
      : secureUrl;
  } catch (err) {
    console.warn("Custom artwork Cloudinary upload fallback:", err);
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();

    // 1. Extract Razorpay Verification Parameters (MANDATORY — No 0-Advance COD)
    const razorpayOrderId = String(formData.get("razorpay_order_id") || "").trim();
    const razorpayPaymentId = String(formData.get("razorpay_payment_id") || "").trim();
    const razorpaySignature = String(formData.get("razorpay_signature") || "").trim();
    const paymentPlan =
      String(formData.get("paymentPlan") || "ADVANCE_79").toUpperCase() === "FULL_PREPAID"
        ? "FULL_PREPAID"
        : "ADVANCE_79";
    const userId = String(formData.get("userId") || "").trim() || null;

    const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        {
          success: false,
          message:
            "₹79 prepaid payment confirmation via Razorpay is mandatory. COD without advance is not available on custom orders.",
        },
        { status: 400 }
      );
    }

    if (!keySecret) {
      return NextResponse.json(
        { success: false, message: "Razorpay secret is not configured on the server." },
        { status: 500 }
      );
    }

    const isAuthentic = verifyRazorpaySignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      keySecret
    );

    if (!isAuthentic) {
      return NextResponse.json(
        { success: false, message: "Invalid Razorpay payment signature. Order not confirmed." },
        { status: 400 }
      );
    }

    // 2. Idempotency Check (avoid duplicate DB/Telegram entries on retry)
    try {
      const { data: existingList } = await supabaseServer
        .from("orders")
        .select("id, order_number")
        .or(`razorpay_payment_id.eq.${razorpayPaymentId},razorpay_order_id.eq.${razorpayOrderId}`)
        .limit(1);

      if (existingList && existingList.length > 0) {
        const existing = existingList[0];
        return NextResponse.json({
          success: true,
          orderId: existing.id,
          orderToken: existing.order_number,
          orderNumber: existing.order_number,
          alreadyProcessed: true,
          message: "Custom order already confirmed!",
        });
      }
    } catch (idempErr) {
      console.warn("Idempotency lookup notice:", idempErr);
    }

    // 3. Extract Customer, Full Flipkart Address & Custom Design Fields
    const customerName = String(formData.get("customerName") || "").trim();
    const whatsappPhone = String(formData.get("whatsappPhone") || "").trim();
    const customerEmail = String(formData.get("customerEmail") || "").trim();

    // Flipkart-style Full Delivery Address
    const pincode = String(formData.get("pincode") || "").replace(/[^0-9]/g, "").slice(0, 6);
    const city = String(formData.get("city") || "").trim();
    const state = String(formData.get("state") || "").trim();
    const houseLine = String(formData.get("houseLine") || "").trim();
    const areaStreet = String(formData.get("areaStreet") || "").trim();
    const landmark = String(formData.get("landmark") || "").trim();
    const addressType = String(formData.get("addressType") || "Home").trim() || "Home";

    const garmentType = String(formData.get("garmentType") || "oversized_tee").trim();
    const garmentName = String(formData.get("garmentName") || "Custom Apparel").trim();
    const garmentGsm = String(formData.get("garmentGsm") || "").trim();
    const clientUnitPrice = Math.max(1, Math.round(Number(formData.get("unitPrice") || 599)));
    const unitPriceNum = await resolveAuthoritativeUnitPrice(garmentType, clientUnitPrice);
    const quantity = Math.max(1, Math.min(100, parseInt(String(formData.get("quantity") || "1"), 10) || 1));
    const totalAmount = unitPriceNum * quantity;

    // Cross-verify exact Razorpay order amount so client cannot spoof FULL_PREPAID on a ₹79 order
    const keyId = (
      process.env.RAZORPAY_KEY_ID ||
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
      ""
    ).trim();
    const verifiedRzpOrder = await fetchVerifiedRazorpayOrder(razorpayOrderId, keyId, keySecret);
    const expectedMinPaise = Math.min(MIN_PREPAID_ADVANCE, totalAmount) * 100;

    let effectivePaymentPlan: "ADVANCE_79" | "FULL_PREPAID" = paymentPlan;
    let paidAmount =
      effectivePaymentPlan === "FULL_PREPAID"
        ? totalAmount
        : Math.min(MIN_PREPAID_ADVANCE, totalAmount);

    if (verifiedRzpOrder) {
      if (verifiedRzpOrder.amountPaise < expectedMinPaise) {
        return NextResponse.json(
          {
            success: false,
            message: `Paid amount (₹${Math.round(verifiedRzpOrder.amountPaise / 100)}) is below the mandatory ₹${MIN_PREPAID_ADVANCE} prepaid advance.`,
          },
          { status: 400 }
        );
      }
      const rzpPaidRupees = Math.round(verifiedRzpOrder.amountPaise / 100);
      paidAmount = Math.min(totalAmount, rzpPaidRupees);
      effectivePaymentPlan = paidAmount >= totalAmount ? "FULL_PREPAID" : "ADVANCE_79";
    }
    const balanceDue = Math.max(0, totalAmount - paidAmount);

    const garmentColor = String(formData.get("garmentColor") || "Jet Black").trim();
    const garmentSize = String(formData.get("garmentSize") || "L").trim();
    const placement = String(formData.get("placement") || "front_chest").trim();
    const designMode = String(formData.get("designMode") || "custom_upload").trim();
    const removeBackground = String(formData.get("removeBackground") || "false").trim() === "true";
    const presetTitle = String(formData.get("presetTitle") || "").trim();
    const presetImageUrl = String(formData.get("presetImageUrl") || "").trim();
    const notes = String(formData.get("notes") || "").trim();
    const artworkFile = formData.get("artworkFile") as File | null;
    const cutoutArtworkFile = formData.get("cutoutArtworkFile") as File | null;

    if (!customerName || !whatsappPhone) {
      return NextResponse.json(
        { success: false, message: "Customer Name and Mobile/WhatsApp number are required." },
        { status: 400 }
      );
    }

    if (!pincode || pincode.length !== 6 || !city || !state || !houseLine || !areaStreet) {
      return NextResponse.json(
        { success: false, message: "Complete delivery address (Pincode, City, State, House/Building & Area) is required." },
        { status: 400 }
      );
    }

    // Generate Order Number
    const orderNumber = `ZD${new Date().toISOString().slice(2, 10).replace(/-/g, "")}${Math.floor(1000 + Math.random() * 9000)}`;
    const cleanPhone = whatsappPhone.replace(/[^0-9]/g, "");
    const normalizedPhone10 = cleanPhone.length > 10 ? cleanPhone.slice(-10) : cleanPhone;
    const formattedPhone = cleanPhone.startsWith("91") ? cleanPhone : `91${normalizedPhone10}`;
    const timestamp = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });

    const formattedFullAddress = [
      `${customerName} (${addressType})`,
      houseLine,
      areaStreet,
      landmark ? `Near ${landmark}` : "",
      `${city}, ${state} - ${pincode}`,
      `Phone: +${formattedPhone}`,
    ]
      .filter(Boolean)
      .join(", ");

    const shippingAddressObj = {
      name: customerName,
      phone: normalizedPhone10,
      email: customerEmail || null,
      addressType,
      houseLine,
      areaStreet,
      landmark: landmark || null,
      city,
      state,
      pincode,
      fullAddress: formattedFullAddress,
    };

    // 4. Upload Custom Artwork to Cloudinary so Customer's Orders Page displays the real design image
    const fileToDispatch =
      removeBackground && cutoutArtworkFile && cutoutArtworkFile.size > 0
        ? cutoutArtworkFile
        : designMode === "custom_upload" && artworkFile && artworkFile.size > 0
          ? artworkFile
          : null;

    let savedArtworkUrl =
      designMode === "preset_vault" && presetImageUrl.startsWith("http")
        ? presetImageUrl
        : "";

    if (!savedArtworkUrl && fileToDispatch) {
      const uploadName =
        removeBackground && cutoutArtworkFile && cutoutArtworkFile.size > 0
          ? `custom_${orderNumber}_cutout.png`
          : artworkFile?.name || `custom_${orderNumber}.png`;
      const cloudUrl = await uploadArtworkToCloudinary(fileToDispatch, uploadName);
      if (cloudUrl) savedArtworkUrl = cloudUrl;
    }

    if (!savedArtworkUrl && presetImageUrl.startsWith("data:")) {
      try {
        const b64 = presetImageUrl.replace(/^data:image\/\w+;base64,/, "");
        const buf = Buffer.from(b64, "base64");
        const blob = new Blob([buf], { type: "image/webp" });
        const cloudUrl = await uploadArtworkToCloudinary(blob, `preset_${orderNumber}.webp`);
        if (cloudUrl) savedArtworkUrl = cloudUrl;
      } catch {}
    }

    if (!savedArtworkUrl) {
      savedArtworkUrl = "/official-logo-sm.png";
    }

    const designTitle =
      designMode === "preset_vault"
        ? presetTitle || "ZebAlpha Vault Artwork"
        : artworkFile?.name || "Custom Uploaded Artwork";

    const placementReadable = placement.replace(/_/g, " ").toUpperCase();

    // 5. Save Confirmed Custom Order into Supabase `orders` table (Customer My Orders Page)
    const customOrderItem = {
      id: `custom-${garmentType}`,
      product_id: null,
      is_custom_design: true,
      name: `Custom ${garmentName}${garmentGsm ? ` (${garmentGsm})` : ""} — ${designTitle}`,
      title: `Custom ${garmentName} — ${designTitle}`,
      price: unitPriceNum,
      quantity,
      subtotal: totalAmount,
      size: garmentSize,
      selected_size: garmentSize,
      color: garmentColor,
      selected_color: garmentColor,
      placement: placementReadable,
      garment_type: garmentType,
      garment_gsm: garmentGsm,
      design_source: designMode === "preset_vault" ? "ZebAlpha Vault" : "Custom Upload",
      design_title: designTitle,
      remove_background: removeBackground,
      image_url: savedArtworkUrl,
      image: savedArtworkUrl,
      seller_name: "ZebAlpha Custom Studio",
      notes: notes || null,
    };

    const orderNotesJson = JSON.stringify({
      isCustomOrder: true,
      orderToken: orderNumber,
      paymentPlan: effectivePaymentPlan,
      paidAmount,
      balanceDue,
      subtotal: totalAmount,
      discount: 0,
      deliveryFee: 0,
      shippingCharge: 0,
      platformFee: 0,
      tax: 0,
      grandTotal: totalAmount,
      garmentType,
      garmentName,
      garmentGsm,
      garmentColor,
      garmentSize,
      quantity,
      placement: placementReadable,
      designSource: designMode === "preset_vault" ? `ZebAlpha Vault: ${designTitle}` : "Custom Upload",
      designTitle,
      removeBackground,
      artworkUrl: savedArtworkUrl,
      customerEmail: customerEmail || null,
      shippingAddress: shippingAddressObj,
      razorpayOrderId,
      razorpayPaymentId,
      customNote: notes || null,
    });

    let savedOrderId: string | null = null;
    try {
      const insertPayload: Record<string, any> = {
        order_number: orderNumber,
        user_id: userId,
        customer_name: customerName,
        phone: normalizedPhone10,
        address: formattedFullAddress,
        items: [customOrderItem],
        product_details: [customOrderItem],
        total_amount: totalAmount,
        discount_amount: 0,
        shipping_charge: 0,
        notes: orderNotesJson,
        payment_method:
          effectivePaymentPlan === "FULL_PREPAID" ? "CUSTOM_PREPAID_ONLINE" : "CUSTOM_ADVANCE_79",
        payment_status:
          effectivePaymentPlan === "FULL_PREPAID" ? "COMPLETE" : "ADVANCE_79_PAID",
        order_status: "placed",
        razorpay_order_id: razorpayOrderId,
        razorpay_payment_id: razorpayPaymentId,
        razorpay_signature: razorpaySignature,
      };

      const { data: insertedOrder, error: insertErr } = await supabaseServer
        .from("orders")
        .insert([insertPayload])
        .select("id, order_number")
        .single();

      if (insertErr) {
        console.error("[Custom Order DB Insert Error]:", insertErr.message);
        // Retry with minimal columns in case optional columns differ
        const { data: retryOrder, error: retryErr } = await supabaseServer
          .from("orders")
          .insert([
            {
              order_number: orderNumber,
              user_id: userId,
              customer_name: customerName,
              phone: normalizedPhone10,
              address: formattedFullAddress,
              items: [customOrderItem],
              product_details: [customOrderItem],
              total_amount: totalAmount,
              notes: orderNotesJson,
              payment_method:
                effectivePaymentPlan === "FULL_PREPAID" ? "CUSTOM_PREPAID_ONLINE" : "CUSTOM_ADVANCE_79",
              payment_status:
                effectivePaymentPlan === "FULL_PREPAID" ? "COMPLETE" : "ADVANCE_79_PAID",
              order_status: "placed",
              razorpay_order_id: razorpayOrderId,
              razorpay_payment_id: razorpayPaymentId,
              razorpay_signature: razorpaySignature,
            },
          ])
          .select("id, order_number")
          .single();

        if (!retryErr && retryOrder) {
          savedOrderId = retryOrder.id;
        }
      } else if (insertedOrder) {
        savedOrderId = insertedOrder.id;
      }

      // Record payment transaction row
      if (savedOrderId) {
        try {
          await supabaseServer.from("payments").insert([
            {
              parent_order_id: savedOrderId,
              amount: paidAmount,
              method: "RAZORPAY_CUSTOM",
              status: "COMPLETE",
              transaction_reference: razorpayPaymentId,
            },
          ]);
        } catch {}
      }

      // Save customer's address for future auto-fill if logged in (avoid duplicate rows)
      if (userId) {
        try {
          const { data: existingAddr } = await supabaseServer
            .from("user_addresses")
            .select("id")
            .eq("user_id", userId)
            .eq("pincode", pincode)
            .eq("address_line1", houseLine)
            .limit(1);

          if (!existingAddr || existingAddr.length === 0) {
            await supabaseServer.from("user_addresses").insert([
              {
                user_id: userId,
                name: customerName,
                phone: normalizedPhone10,
                address_line: `${houseLine}, ${areaStreet}`,
                address_line1: houseLine,
                address_line2: areaStreet,
                city,
                state,
                pincode,
                landmark: landmark || null,
                is_default: false,
              },
            ]);
          }
        } catch {}
      }
    } catch (dbErr) {
      console.error("[Custom Order DB Persistence Notice]:", dbErr);
    }

    // 6. Build Complete Telegram Notification (All Order, Payment, Address & Custom Specs)
    const paymentLabel =
      effectivePaymentPlan === "FULL_PREPAID"
        ? `100% FULL PREPAID (₹${paidAmount} Paid Online)`
        : `₹${paidAmount} PREPAID ADVANCE PAID (Balance ₹${balanceDue} on Delivery)`;

    const fullTelegramLines = [
      `🎨✅ <b>ZEBALPHA — CONFIRMED CUSTOM DESIGN ORDER</b>`,
      `<b>Order No:</b> <code>#${escapeHtml(orderNumber)}</code>`,
      savedOrderId ? `<b>DB Order ID:</b> <code>${escapeHtml(savedOrderId)}</code>` : null,
      `─────────────────────────`,
      `💳 <b>PAYMENT VERIFIED (RAZORPAY)</b>`,
      `• <b>Plan:</b> ${escapeHtml(paymentLabel)}`,
      `• <b>Paid Online Now:</b> <b>₹${paidAmount}</b>`,
      `• <b>Balance Due on Delivery:</b> <b>₹${balanceDue}</b>`,
      `• <b>Order Total:</b> ₹${totalAmount} (₹${unitPriceNum} × ${quantity} Pc${quantity > 1 ? "s" : ""})`,
      `• <b>Payment ID:</b> <code>${escapeHtml(razorpayPaymentId)}</code>`,
      `• <b>Razorpay Order:</b> <code>${escapeHtml(razorpayOrderId)}</code>`,
      `─────────────────────────`,
      `👤 <b>CUSTOMER &amp; DELIVERY ADDRESS</b>`,
      `• <b>Name:</b> ${escapeHtml(customerName)}`,
      `• <b>WhatsApp / Phone:</b> <code>+${formattedPhone}</code>`,
      customerEmail ? `• <b>Email:</b> ${escapeHtml(customerEmail)}` : null,
      `• <b>Address Type:</b> ${escapeHtml(addressType)}`,
      `• <b>House / Flat / Bldg:</b> ${escapeHtml(houseLine)}`,
      `• <b>Road / Area / Colony:</b> ${escapeHtml(areaStreet)}`,
      landmark ? `• <b>Landmark:</b> ${escapeHtml(landmark)}` : null,
      `• <b>City &amp; State:</b> ${escapeHtml(city)}, ${escapeHtml(state)}`,
      `• <b>Pincode:</b> <code>${escapeHtml(pincode)}</code>`,
      `─────────────────────────`,
      `👕 <b>CUSTOM GARMENT &amp; PRINT SPECS</b>`,
      `• <b>Garment Base:</b> ${escapeHtml(garmentName)}${garmentGsm ? ` (${escapeHtml(garmentGsm)})` : ""}`,
      `• <b>Color:</b> ${escapeHtml(garmentColor)}`,
      `• <b>Size:</b> ${escapeHtml(garmentSize)}`,
      `• <b>Quantity:</b> ${quantity} Pc(s)`,
      `• <b>Print Placement:</b> ${escapeHtml(placementReadable)}`,
      `• <b>Design Source:</b> ${
        designMode === "preset_vault"
          ? `ZebAlpha Vault (<i>${escapeHtml(designTitle)}</i>)`
          : `Custom Upload (<i>${escapeHtml(designTitle)}</i>)`
      }`,
      `• <b>Background:</b> ${
        removeBackground ? "REMOVED (Transparent Cutout PNG)" : "ORIGINAL (With BG)"
      }`,
      notes ? `• <b>Notes / Layout:</b> <i>${escapeHtml(notes)}</i>` : null,
      savedArtworkUrl.startsWith("http")
        ? `• <b>Artwork CDN:</b> ${escapeHtml(savedArtworkUrl)}`
        : null,
      `─────────────────────────`,
      `🕒 <b>Confirmed At:</b> ${escapeHtml(timestamp)}`,
    ].filter(Boolean);

    const fullTelegramMessage = fullTelegramLines.join("\n");

    // Short caption (strictly < 950 chars) for media attachment so Telegram never rejects caption length
    const mediaCaption = [
      `🎨✅ <b>CONFIRMED CUSTOM ORDER #${escapeHtml(orderNumber)}</b>`,
      `👤 ${escapeHtml(customerName)} • <code>+${formattedPhone}</code>`,
      `💳 <b>Paid ₹${paidAmount}</b> via Razorpay (Balance: <b>₹${balanceDue}</b>)`,
      `👕 ${escapeHtml(garmentName)} (${escapeHtml(garmentColor)} • ${escapeHtml(garmentSize)} • Qty ${quantity})`,
      `🎯 ${escapeHtml(placementReadable)} • ${removeBackground ? "Cutout PNG (No BG)" : "Original BG"}`,
      `📍 ${escapeHtml(city)}, ${escapeHtml(state)} - <code>${escapeHtml(pincode)}</code>`,
    ].join("\n");

    const whatsappGreeting = encodeURIComponent(
      `Hi ${customerName}, your ZebAlpha Custom Design Order #${orderNumber} is CONFIRMED (₹${paidAmount} Prepaid Received, Balance ₹${balanceDue} on Delivery) for ${quantity}x ${garmentName} (${garmentColor}, ${garmentSize})! Here is your final print proof:`
    );
    const inlineKeyboard = {
      inline_keyboard: [
        [
          {
            text: "💬 Chat on WhatsApp",
            url: `https://wa.me/${formattedPhone}?text=${whatsappGreeting}`,
          },
        ],
      ],
    };

    // 7. Dispatch Artwork + Complete Order Details to Telegram
    const DEFAULT_TELEGRAM_BOT_TOKEN = "9121248586:AAFURzRsuwkYzdnEeQBu6BaWAuavwV3rfMM";
    const DEFAULT_TELEGRAM_CHAT_ID = "-1004487850740";

    const botToken =
      process.env.TELEGRAM_BOT_TOKEN ||
      process.env.NEXT_PUBLIC_TELEGRAM_BOT_TOKEN ||
      DEFAULT_TELEGRAM_BOT_TOKEN;
    const chatId =
      process.env.TELEGRAM_CHAT_ID ||
      process.env.NEXT_PUBLIC_TELEGRAM_CHAT_ID ||
      DEFAULT_TELEGRAM_CHAT_ID;

    let telegramSent = false;
    if (botToken && chatId) {
      try {
        let mediaDispatched = false;

        if (fileToDispatch) {
          const fileName =
            removeBackground && cutoutArtworkFile && cutoutArtworkFile.size > 0
              ? `design_${orderNumber}_no_bg.png`
              : artworkFile?.name || `design_${orderNumber}.png`;

          const tgFormData = new FormData();
          tgFormData.append("chat_id", chatId);
          tgFormData.append("caption", mediaCaption);
          tgFormData.append("parse_mode", "HTML");
          tgFormData.append("document", fileToDispatch, fileName);

          const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
            method: "POST",
            body: tgFormData,
          });

          if (tgRes.ok) {
            mediaDispatched = true;
          } else {
            const photoFormData = new FormData();
            photoFormData.append("chat_id", chatId);
            photoFormData.append("caption", mediaCaption);
            photoFormData.append("parse_mode", "HTML");
            photoFormData.append("photo", fileToDispatch, fileName);

            const photoRes = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
              method: "POST",
              body: photoFormData,
            });
            if (photoRes.ok) mediaDispatched = true;
          }
        } else if (designMode === "preset_vault" && presetImageUrl) {
          if (presetImageUrl.startsWith("data:")) {
            try {
              const base64Data = presetImageUrl.replace(/^data:image\/\w+;base64,/, "");
              const buffer = Buffer.from(base64Data, "base64");
              const blob = new Blob([buffer], { type: "image/webp" });
              const photoFormData = new FormData();
              photoFormData.append("chat_id", chatId);
              photoFormData.append("caption", mediaCaption);
              photoFormData.append("parse_mode", "HTML");
              photoFormData.append("photo", blob, `preset_${orderNumber}.webp`);
              const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
                method: "POST",
                body: photoFormData,
              });
              if (res.ok) mediaDispatched = true;
            } catch {}
          } else if (presetImageUrl.startsWith("http")) {
            const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                chat_id: chatId,
                photo: presetImageUrl,
                caption: mediaCaption,
                parse_mode: "HTML",
              }),
            });
            if (res.ok) mediaDispatched = true;
          }
        }

        // Always send the full untruncated order + payment + full address sheet with WhatsApp button
        const msgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: fullTelegramMessage,
            parse_mode: "HTML",
            disable_web_page_preview: mediaDispatched,
            reply_markup: inlineKeyboard,
          }),
        });
        if (msgRes.ok || mediaDispatched) {
          telegramSent = true;
        }
      } catch (tgErr) {
        console.error("[Custom Order Telegram Dispatch Error]:", tgErr);
      }
    }

    return NextResponse.json({
      success: true,
      orderId: savedOrderId || orderNumber,
      orderToken: orderNumber,
      orderNumber,
      paidAmount,
      balanceDue,
      totalAmount,
      paymentPlan: effectivePaymentPlan,
      artworkUrl: savedArtworkUrl,
      telegramSent,
      savedToOrders: Boolean(savedOrderId),
      message: "Payment verified & custom design order confirmed!",
    });
  } catch (err: any) {
    console.error("Custom design order confirmation error:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to confirm custom design order." },
      { status: 500 }
    );
  }
}
