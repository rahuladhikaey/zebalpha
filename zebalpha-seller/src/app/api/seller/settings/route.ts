import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient, supabaseServer } from "@/shared/utils/supabaseServer";
import {
  checkSellerIdentityUniqueness,
  mapPostgresUniqueViolationToConflict,
} from "@/shared/services/sellerIdentityCheckService";
import { validateSellerSocialPageUrl } from "@/shared/utils/socialVideoUtils";

export const dynamic = "force-dynamic";

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  const code = String(e.code || "");
  const msg = String(e.message || "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("could not find")
  );
}

/**
 * POST /api/seller/settings
 * Authenticated merchant profile update endpoint enforcing strict 5-field uniqueness
 * across Store Name (+ Store Slug), Email, Mobile Number, GSTIN, and ENID.
 * Updates `store_slug` to stay synchronized with `business_name` so Store Links/QRs match.
 */
export async function POST(req: NextRequest) {
  try {
    const authClient = await createSupabaseServerClient();
    const {
      data: { user },
      error: authErr,
    } = await authClient.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        { success: false, error: "Session expired. Please log in again." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));

    // Locate caller's seller row authoritatively from auth session
    const sellerLookupFilter = user.email
      ? `user_id.eq.${user.id},id.eq.${user.id},email.eq.${user.email.toLowerCase().trim()}`
      : `user_id.eq.${user.id},id.eq.${user.id}`;

    const { data: existingSeller } = await supabaseServer
      .from("sellers")
      .select("id, user_id, email, business_name, store_slug, gstin, status, account_status")
      .or(sellerLookupFilter)
      .limit(1)
      .maybeSingle();

    const sellerIdForExclusion = existingSeller?.id || user.id;

    // Validate optional social URL
    const rawSocial = String(body.social_page_url || "").trim();
    let normalizedSocialUrl: string | null = null;
    let detectedSocialPlatform: string | null = null;
    if (rawSocial) {
      const sv = validateSellerSocialPageUrl(rawSocial);
      if (!sv.valid) {
        return NextResponse.json(
          {
            success: false,
            error:
              sv.error || "Please enter a valid Instagram, Facebook, or YouTube shop page URL.",
          },
          { status: 400 }
        );
      }
      normalizedSocialUrl = sv.normalizedUrl;
      detectedSocialPlatform = sv.platform || null;
    }

    const rawBusinessName = String(body.business_name || "").trim();
    const rawMobile = String(body.mobile_number || "").trim();
    const rawEmail = String(body.email || user.email || "").trim().toLowerCase();
    const rawTaxId = String(body.gstin || "").trim().toUpperCase();

    const currentKnownEmail = String(existingSeller?.email || user.email || "")
      .trim()
      .toLowerCase();
    const emailChanged = Boolean(rawEmail && rawEmail !== currentKnownEmail);

    if (!rawBusinessName) {
      return NextResponse.json(
        {
          success: false,
          error: "Shop / Brand Name is required.",
          conflicts: [
            { field: "storeName", code: "REQUIRED_STORE_NAME", message: "Shop / Brand Name is required." },
          ],
        },
        { status: 400 }
      );
    }

    if (!rawMobile) {
      return NextResponse.json(
        {
          success: false,
          error: "Contact mobile number is required.",
          conflicts: [
            { field: "mobile", code: "REQUIRED_MOBILE", message: "Contact mobile number is required." },
          ],
        },
        { status: 400 }
      );
    }

    // Strict 5-field check excluding current seller's own row
    const identityCheck = await checkSellerIdentityUniqueness({
      storeName: rawBusinessName,
      email: emailChanged ? rawEmail : undefined,
      mobile: rawMobile,
      taxId: rawTaxId || undefined,
      taxIdType: "auto",
      excludeSellerId: sellerIdForExclusion,
      excludeUserId: user.id,
      checkAuthUsers: emailChanged,
    });

    if (!identityCheck.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            identityCheck.conflicts[0]?.message ||
            "Duplicate seller identity detected. Please verify your Store Name, Mobile, Email, or GSTIN/ENID.",
          conflicts: identityCheck.conflicts,
        },
        { status: identityCheck.httpStatus }
      );
    }

    const normalizedStoreName = identityCheck.normalized.storeName || rawBusinessName;
    const normalizedStoreSlug = identityCheck.normalized.storeSlug || "";
    const normalizedMobile = identityCheck.normalized.mobile || rawMobile;
    const normalizedEmail = identityCheck.normalized.email || rawEmail;
    const normalizedTaxId = identityCheck.normalized.taxId || null;

    const ownerName =
      String(body.owner_name || "").trim() || normalizedStoreName || "Store Owner";
    const pickupAddress = String(body.pickup_address || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "West Bengal").trim();
    const pincode = String(body.pincode || "").trim();
    const category = String(body.category || "Clothing & Apparel").trim() || "Clothing & Apparel";
    const finalUpi = String(body.upi_id || "").trim() || `${normalizedMobile}@phonepe`;

    const payload: Record<string, any> = {
      business_name: normalizedStoreName,
      store_slug: normalizedStoreSlug || undefined,
      owner_name: ownerName,
      full_name: ownerName,
      mobile_number: normalizedMobile,
      phone_number: normalizedMobile,
      email: normalizedEmail,
      email_verified: body.email_verified !== undefined ? Boolean(body.email_verified) : true,
      category,
      business_category: category,
      upi_id: finalUpi,
      phonepay_no: finalUpi,
      phonepay_number: finalUpi,
      gstin: normalizedTaxId,
      social_page_url: normalizedSocialUrl,
      social_platform: detectedSocialPlatform,
      pickup_address: pickupAddress,
      warehouse_address: pickupAddress,
      pickup_location: city || pickupAddress,
      city,
      state,
      pincode,
      business_logo_url: String(body.business_logo_url || "").trim(),
      profile_photo: String(body.business_logo_url || "").trim(),
      business_description: String(body.business_description || "").trim(),
      updated_at: new Date().toISOString(),
    };

    const stripMissingFields = (obj: Record<string, any>, err: unknown): Record<string, any> => {
      const msg = String((err as { message?: string })?.message || "").toLowerCase();
      const copy = { ...obj };
      for (const col of ["upi_id", "social_page_url", "social_platform", "store_slug", "phone_number"]) {
        if (msg.includes(col)) delete copy[col];
      }
      return copy;
    };

    let resolvedSellerId = existingSeller?.id || user.id;

    if (existingSeller) {
      let updateRes = await supabaseServer
        .from("sellers")
        .update(payload)
        .eq("id", existingSeller.id);

      if (updateRes.error && isMissingColumnError(updateRes.error)) {
        const safePayload = stripMissingFields(payload, updateRes.error);
        updateRes = await supabaseServer
          .from("sellers")
          .update(safePayload)
          .eq("id", existingSeller.id);
      }

      if (updateRes.error) {
        const conflict = mapPostgresUniqueViolationToConflict(updateRes.error);
        if (conflict) {
          return NextResponse.json(
            { success: false, error: conflict.message, conflicts: [conflict] },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { success: false, error: updateRes.error.message || "Failed to update settings." },
          { status: 500 }
        );
      }
    } else {
      const insertPayload: Record<string, any> = {
        ...payload,
        id: user.id,
        user_id: user.id,
        seller_id: `SEL-${Math.floor(100000 + Math.random() * 900000)}`,
        status: "approved",
        account_status: "Active",
        created_at: new Date().toISOString(),
      };

      let insertRes = await supabaseServer.from("sellers").insert([insertPayload]);

      if (insertRes.error && isMissingColumnError(insertRes.error)) {
        const safeInsert = stripMissingFields(insertPayload, insertRes.error);
        insertRes = await supabaseServer.from("sellers").insert([safeInsert]);
      }

      if (insertRes.error) {
        const conflict = mapPostgresUniqueViolationToConflict(insertRes.error);
        if (conflict) {
          return NextResponse.json(
            { success: false, error: conflict.message, conflicts: [conflict] },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { success: false, error: insertRes.error.message || "Failed to save seller settings." },
          { status: 500 }
        );
      }

      resolvedSellerId = user.id;
    }

    // Sync default pickup warehouse location with updated store/contact details
    try {
      const { data: defaultLoc } = await supabaseServer
        .from("seller_pickup_locations")
        .select("id")
        .in("seller_id", [resolvedSellerId, user.id])
        .order("is_default", { ascending: false })
        .limit(1)
        .maybeSingle();

      const locPayload = {
        name: `${normalizedStoreName} Warehouse`,
        location_name: `${normalizedStoreName} Warehouse`,
        contact_name: ownerName,
        contact_phone: normalizedMobile,
        phone: normalizedMobile,
        contact_email: normalizedEmail,
        address: pickupAddress,
        address_line1: pickupAddress,
        city,
        state,
        pincode,
        updated_at: new Date().toISOString(),
      };

      if (defaultLoc?.id) {
        await supabaseServer
          .from("seller_pickup_locations")
          .update(locPayload)
          .eq("id", defaultLoc.id);
      } else if (pickupAddress) {
        await supabaseServer.from("seller_pickup_locations").insert([
          {
            ...locPayload,
            seller_id: resolvedSellerId,
            is_default: true,
            is_active: true,
            approval_status: "approved",
            shiprocket_sync_status: "synced",
            created_at: new Date().toISOString(),
          },
        ]);
      }
    } catch (locErr) {
      console.warn("[POST /api/seller/settings] Pickup location sync notice:", locErr);
    }

    return NextResponse.json(
      {
        success: true,
        seller: {
          id: resolvedSellerId,
          business_name: normalizedStoreName,
          store_slug: normalizedStoreSlug,
          mobile_number: normalizedMobile,
          email: normalizedEmail,
          gstin: normalizedTaxId || "",
          upi_id: finalUpi,
        },
        message: "Merchant settings & Payout details updated successfully!",
      },
      { status: 200 }
    );
  } catch (err: any) {
    console.error("[POST /api/seller/settings Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update merchant settings." },
      { status: 500 }
    );
  }
}
