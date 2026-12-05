import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/shared/utils/supabaseServer";
import {
  verifySignupProofToken,
  consumeSignupProofToken,
  checkRateLimit,
} from "@/shared/services/securityTokenService";
import {
  checkSellerIdentityUniqueness,
  mapPostgresUniqueViolationToConflict,
} from "@/shared/services/sellerIdentityCheckService";
import { type SellerTaxIdType } from "@/shared/utils/indianGstCompliance";
import { validateSellerSocialPageUrl } from "@/shared/utils/socialVideoUtils";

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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const {
      email,
      password,
      fullName,
      phone,
      shopName,
      upiId,
      pickupAddress,
      city,
      state,
      pincode,
      category,
      enrolmentId,
      gstin,
      taxId,
      taxIdType,
      socialPageUrl,
      signupToken,
    } = body;

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (typeof password !== "string" || password.length < 8) {
      return NextResponse.json(
        { success: false, error: "Password must be at least 8 characters long" },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const rawShopName = String(shopName || "").trim();
    const rawPhone = String(phone || "").trim();
    const rawTaxId = String(taxId || enrolmentId || gstin || "")
      .trim()
      .toUpperCase();
    const preferredTaxType: SellerTaxIdType | "auto" =
      taxIdType === "gstin" || taxIdType === "enrolment_id" ? taxIdType : "auto";

    if (!rawShopName) {
      return NextResponse.json(
        { success: false, error: "A unique Store / Brand Name is required to register." },
        { status: 400 }
      );
    }

    if (!rawPhone) {
      return NextResponse.json(
        { success: false, error: "A valid 10-digit Indian mobile number is required." },
        { status: 400 }
      );
    }

    if (!rawTaxId) {
      return NextResponse.json(
        {
          success: false,
          error: "A valid 15-character Enrolment ID (ENID) or GSTIN is required to create a seller account.",
        },
        { status: 400 }
      );
    }

    const clientIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown-ip";

    // Rate limiting: max 5 registration attempts per 15 minutes per IP
    if (!checkRateLimit(`signup_${clientIp}`, 5, 15 * 60 * 1000)) {
      return NextResponse.json(
        { success: false, error: "Too many registration attempts. Please try again later." },
        { status: 429 }
      );
    }

    // MANDATORY OTP PROOF VERIFICATION:
    // Reject any registration request lacking a cryptographically signed signup token
    if (!signupToken || typeof signupToken !== "string") {
      return NextResponse.json(
        {
          success: false,
          error:
            "Email verification required: Please verify your email with an OTP first before completing registration.",
        },
        { status: 401 }
      );
    }

    const tokenVerification = verifySignupProofToken(normalizedEmail, signupToken);
    if (!tokenVerification.valid) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid or expired email verification token: ${
            tokenVerification.reason || "Verification failed"
          }`,
        },
        { status: 403 }
      );
    }

    // Mandatory Official Shop Social Page URL validation (Instagram / Facebook / YouTube)
    const rawSocialUrl = String(socialPageUrl || "").trim();
    if (!rawSocialUrl) {
      return NextResponse.json(
        {
          success: false,
          error: "Please submit your official shop Instagram, Facebook, or YouTube page link to register.",
        },
        { status: 400 }
      );
    }
    const socialCheck = validateSellerSocialPageUrl(rawSocialUrl);
    if (!socialCheck.valid) {
      return NextResponse.json(
        { success: false, error: socialCheck.error || "Invalid official social page URL." },
        { status: 400 }
      );
    }

    // Strict 5-Field Uniqueness & Brand Protection Check BEFORE consuming OTP token or creating auth user
    const identityCheck = await checkSellerIdentityUniqueness({
      storeName: rawShopName,
      email: normalizedEmail,
      mobile: rawPhone,
      taxId: rawTaxId,
      taxIdType: preferredTaxType,
      checkAuthUsers: true,
    });

    if (!identityCheck.ok) {
      return NextResponse.json(
        {
          success: false,
          error:
            identityCheck.conflicts[0]?.message ||
            "Duplicate seller identity detected. Only one account is allowed per business identity.",
          conflicts: identityCheck.conflicts,
        },
        { status: identityCheck.httpStatus }
      );
    }

    const sellerName = (fullName || "").trim() || "Seller";
    const sellerShopName = identityCheck.normalized.storeName || rawShopName;
    const sellerStoreSlug = identityCheck.normalized.storeSlug || "";
    const sellerPhone = identityCheck.normalized.mobile || rawPhone;
    const verifiedEmail = identityCheck.normalized.email || normalizedEmail;
    const validatedTaxId = identityCheck.normalized.taxId || rawTaxId;
    const resolvedTaxIdType: SellerTaxIdType = identityCheck.normalized.taxIdType || "enrolment_id";
    const finalUpi = (upiId || "").trim();

    // Single-use: Consume verified signup token immediately before creating user
    consumeSignupProofToken(signupToken);

    // Create user in Supabase Auth via Admin API
    const { data: authData, error: createError } = await supabaseServer.auth.admin.createUser({
      email: verifiedEmail,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: sellerName,
        role: "seller",
        phone: sellerPhone,
        tax_id_type: resolvedTaxIdType,
        social_page_url: socialCheck.normalizedUrl,
        social_platform: socialCheck.platform || "instagram",
      },
    });

    if (createError || !authData?.user) {
      const errMsg = createError?.message?.toLowerCase() || "";
      if (
        errMsg.includes("already") ||
        errMsg.includes("registered") ||
        errMsg.includes("exists")
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "An account with this email address already exists. Only one seller account is allowed per email.",
          },
          { status: 409 }
        );
      }
      console.error("[Seller Signup] Error creating user:", createError);
      return NextResponse.json(
        { success: false, error: createError?.message || "Registration failed. Please try again." },
        { status: 400 }
      );
    }

    const newUser = authData.user;

    // Create profile record in public.profiles
    try {
      await supabaseServer.from("profiles").upsert({
        id: newUser.id,
        email: verifiedEmail,
        full_name: sellerName,
        role: "seller",
        status: "active",
        updated_at: new Date().toISOString(),
      });
    } catch (profErr) {
      console.warn("Profiles upsert notice:", profErr);
    }

    // Create public.sellers record linked to verified user.id with auto-assigned store_slug
    const generatedCode = `SEL-${Math.floor(100000 + Math.random() * 900000)}`;
    const sellerRow: Record<string, any> = {
      id: newUser.id,
      user_id: newUser.id,
      seller_id: generatedCode,
      full_name: sellerName,
      owner_name: sellerName,
      business_name: sellerShopName,
      store_slug: sellerStoreSlug || undefined,
      mobile_number: sellerPhone,
      phone_number: sellerPhone,
      email: verifiedEmail,
      phonepay_no: finalUpi,
      phonepay_number: finalUpi,
      pickup_address: pickupAddress || "",
      warehouse_address: pickupAddress || "",
      pickup_location: city || "Warehouse",
      city: city || "",
      state: state || "",
      pincode: pincode || "",
      category: category || "Clothing & Apparel",
      business_category: category || "Clothing & Apparel",
      gstin: validatedTaxId,
      social_page_url: socialCheck.normalizedUrl,
      social_platform: socialCheck.platform || "instagram",
      status: "pending",
      account_status: "Active",
      email_verified: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    let insertResult = await supabaseServer.from("sellers").insert([sellerRow]);

    if (insertResult.error && isMissingColumnError(insertResult.error)) {
      const errMsg = String(insertResult.error.message || "").toLowerCase();
      const strippedRow = { ...sellerRow };
      if (errMsg.includes("social_page_url")) delete strippedRow.social_page_url;
      if (errMsg.includes("social_platform")) delete strippedRow.social_platform;
      if (errMsg.includes("store_slug")) delete strippedRow.store_slug;
      if (errMsg.includes("phone_number")) delete strippedRow.phone_number;
      if (
        strippedRow.social_page_url === sellerRow.social_page_url &&
        strippedRow.social_platform === sellerRow.social_platform
      ) {
        delete strippedRow.social_page_url;
        delete strippedRow.social_platform;
      }
      insertResult = await supabaseServer.from("sellers").insert([strippedRow]);
    }

    if (insertResult.error) {
      // Atomic rollback so no orphan auth.users / profiles row remains if sellers insert fails
      try {
        await supabaseServer.from("profiles").delete().eq("id", newUser.id);
      } catch {}
      try {
        await supabaseServer.auth.admin.deleteUser(newUser.id);
      } catch {}

      const uniqueConflict = mapPostgresUniqueViolationToConflict(insertResult.error);
      if (uniqueConflict) {
        return NextResponse.json(
          {
            success: false,
            error: uniqueConflict.message,
            conflicts: [uniqueConflict],
          },
          { status: 409 }
        );
      }

      console.error("[Seller Signup] Sellers insert failed:", insertResult.error);
      return NextResponse.json(
        {
          success: false,
          error: insertResult.error.message || "Could not create seller store record. Please try again.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        user: {
          id: newUser.id,
          email: newUser.email,
          role: "seller",
          storeSlug: sellerStoreSlug,
          storeName: sellerShopName,
          confirmed_at: newUser.confirmed_at || new Date().toISOString(),
        },
        message: "Seller account successfully created!",
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Seller Auth Signup API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Registration failed. Please try again." },
      { status: 400 }
    );
  }
}
