import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/shared/utils/supabaseServer";
import { checkRateLimit } from "@/shared/services/securityTokenService";
import { GstnGspVerificationService } from "@/shared/services/gstnGspService";
import {
  DUPLICATE_IDENTITY_SUPPORT_MESSAGE,
  validateSellerTaxId,
  type SellerTaxIdType,
} from "@/shared/utils/indianGstCompliance";

export const dynamic = "force-dynamic";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * POST /api/seller/verify-tax-id
 * Unified Seller Tax Identity Verifier for /register and /dashboard/settings.
 * Accepts BOTH:
 * - 15-character Enrolment ID (ENID) for sellers without GST
 * - 15-character GSTIN (with strict State code + Mod-36 checksum) for GST-registered sellers
 * Checks duplicate uniqueness in public.sellers.gstin (never leaks other seller PII)
 * and runs live GSP verification when configured.
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown-ip";

    if (!checkRateLimit(`preverify_enrolment_${clientIp}`, 12, 10 * 60 * 1000)) {
      return NextResponse.json(
        { success: false, error: "Too many verification attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawTaxId = String(body.taxId || body.enrolmentId || body.gstin || "")
      .trim()
      .toUpperCase();
    const requestedType: SellerTaxIdType | "auto" =
      body.idType === "gstin" || body.idType === "enrolment_id" ? body.idType : "auto";
    const mobile = String(body.mobile || "").replace(/\D/g, "").slice(-10);
    const email = String(body.email || "").trim().toLowerCase();
    const businessName = String(body.businessName || "").trim();
    const excludeSellerId =
      typeof body.excludeSellerId === "string" && UUID_REGEX.test(body.excludeSellerId.trim())
        ? body.excludeSellerId.trim()
        : null;

    if (!rawTaxId) {
      return NextResponse.json(
        {
          success: false,
          error: "Please enter a 15-character Enrolment ID (ENID) or GSTIN.",
        },
        { status: 400 }
      );
    }

    // 1. Unified format + state code + GSTIN Mod-36 checksum validation
    const fmt = validateSellerTaxId(rawTaxId, requestedType);
    if (!fmt.valid || !fmt.idType) {
      return NextResponse.json(
        { success: false, formatValid: false, verified: false, error: fmt.error },
        { status: 400 }
      );
    }

    const detectedType: SellerTaxIdType = fmt.idType;

    // 2. Duplicate check against existing sellers.gstin column (zero PII leakage)
    let dupQuery = supabaseServer
      .from("sellers")
      .select("id")
      .ilike("gstin", fmt.normalized)
      .limit(1);

    if (excludeSellerId) {
      dupQuery = dupQuery.neq("id", excludeSellerId);
    }

    const { data: existingSeller } = await dupQuery.maybeSingle();

    if (existingSeller) {
      return NextResponse.json(
        {
          success: false,
          idType: detectedType,
          formatValid: true,
          duplicate: true,
          verified: false,
          error: DUPLICATE_IDENTITY_SUPPORT_MESSAGE,
        },
        { status: 409 }
      );
    }

    // 3. Optional live GSP verification (falls back cleanly to Format + Duplicate Check mode)
    const gsp = new GstnGspVerificationService();

    if (detectedType === "gstin") {
      const gstRes = await gsp.verifyGstin({
        gstin: fmt.normalized,
        submittedBusinessName: businessName || undefined,
        rateLimitKey: `pre_gst_${clientIp}`,
      });

      if (!gstRes.verified) {
        return NextResponse.json(
          {
            success: gstRes.manualReviewRequired,
            idType: "gstin",
            formatValid: true,
            verified: false,
            formatVerifiedOnly: gstRes.manualReviewRequired,
            outcome: gstRes.outcome,
            manualReviewRequired: gstRes.manualReviewRequired,
            stateName: fmt.stateName,
            message: gstRes.manualReviewRequired
              ? `Valid GSTIN (${fmt.stateName}) • Checksum verified & unique on ZebAlpha. Ready for registration!`
              : gstRes.message,
          },
          { status: gstRes.manualReviewRequired ? 200 : 422 }
        );
      }

      return NextResponse.json(
        {
          success: true,
          idType: "gstin",
          formatValid: true,
          verified: true,
          outcome: "verified",
          manualReviewRequired: false,
          stateName: gstRes.record?.stateName || fmt.stateName,
          legalName: gstRes.record?.legalName || gstRes.record?.tradeName || null,
          message: `Verified Active GSTIN (${gstRes.record?.tradeName || gstRes.record?.legalName} • ${gstRes.record?.stateName || fmt.stateName})`,
        },
        { status: 200 }
      );
    }

    // Enrolment ID (ENID) verification branch
    const enrRes = await gsp.verifyEnrolmentId({
      enrolmentId: fmt.normalized,
      rateLimitKey: `pre_${clientIp}`,
    });

    if (!enrRes.verified) {
      return NextResponse.json(
        {
          success: enrRes.manualReviewRequired,
          idType: "enrolment_id",
          formatValid: true,
          verified: false,
          formatVerifiedOnly: enrRes.manualReviewRequired,
          outcome: enrRes.outcome,
          manualReviewRequired: enrRes.manualReviewRequired,
          stateName: fmt.stateName,
          message: enrRes.manualReviewRequired
            ? `Valid Enrolment ID (${fmt.stateName}) • Unique on ZebAlpha. Ready for registration!`
            : enrRes.message,
        },
        { status: enrRes.manualReviewRequired ? 200 : 422 }
      );
    }

    let contactRes = null;
    if (mobile.length === 10 && email.includes("@")) {
      contactRes = await gsp.validateEnrolmentContact({
        enrolmentId: fmt.normalized,
        mobile,
        email,
        rateLimitKey: `pre_c_${clientIp}`,
      });
    }

    const fullyOk = !contactRes || contactRes.verified;
    return NextResponse.json(
      {
        success: fullyOk,
        idType: "enrolment_id",
        formatValid: true,
        verified: fullyOk,
        outcome: fullyOk ? "verified" : contactRes?.outcome || "mismatch",
        manualReviewRequired: Boolean(contactRes?.manualReviewRequired),
        stateName: enrRes.record?.registeredStateName || fmt.stateName,
        legalName: enrRes.record?.legalName || null,
        mobileMatched: contactRes?.mobileMatched,
        emailMatched: contactRes?.emailMatched,
        message: fullyOk
          ? `Verified Active Enrolment ID (${enrRes.record?.legalName} • ${enrRes.record?.registeredStateName})`
          : contactRes?.message || "Enrolment ID did not match your registered Mobile/Email.",
      },
      { status: fullyOk ? 200 : 422 }
    );
  } catch (err: any) {
    console.error("[POST /api/seller/verify-tax-id Error]:", err?.message);
    return NextResponse.json(
      { success: false, error: "Tax ID (ENID / GSTIN) verification service error." },
      { status: 500 }
    );
  }
}
