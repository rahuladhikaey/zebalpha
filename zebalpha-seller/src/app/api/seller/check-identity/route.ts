import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/shared/services/securityTokenService";
import { checkSellerIdentityUniqueness } from "@/shared/services/sellerIdentityCheckService";
import { createSupabaseServerClient, supabaseServer } from "@/shared/utils/supabaseServer";
import type { SellerTaxIdType } from "@/shared/utils/indianGstCompliance";

export const dynamic = "force-dynamic";

/**
 * POST /api/seller/check-identity
 * Runs instant 5-field server-side uniqueness checks BEFORE sending signup OTP
 * or while validating Settings updates. Never exposes other sellers' PII.
 */
export async function POST(req: NextRequest) {
  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown-ip";

    if (!checkRateLimit(`check_identity_${clientIp}`, 30, 10 * 60 * 1000)) {
      return NextResponse.json(
        {
          ok: false,
          conflicts: [],
          error: "Too many verification attempts. Please wait a few minutes.",
        },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const mode = body.mode === "settings" ? "settings" : "signup";

    let excludeSellerId: string | null = null;
    let excludeUserId: string | null = null;

    if (mode === "settings") {
      const authClient = await createSupabaseServerClient();
      const {
        data: { user },
      } = await authClient.auth.getUser();

      if (!user) {
        return NextResponse.json(
          { ok: false, conflicts: [], error: "Unauthorized. Please sign in again." },
          { status: 401 }
        );
      }

      excludeUserId = user.id;

      let sellerQuery = supabaseServer
        .from("sellers")
        .select("id")
        .or(
          user.email
            ? `user_id.eq.${user.id},id.eq.${user.id},email.eq.${user.email.toLowerCase().trim()}`
            : `user_id.eq.${user.id},id.eq.${user.id}`
        )
        .limit(1);

      const { data: sellerRow } = await sellerQuery.maybeSingle();
      excludeSellerId = sellerRow?.id || user.id;
    }

    const rawStoreName = body.storeName ?? body.shopName ?? body.businessName;
    const rawEmail = body.email;
    const rawMobile = body.mobile ?? body.phone ?? body.mobileNumber;
    const rawTaxId = body.taxId ?? body.enrolmentId ?? body.gstin;
    const requestedTaxType: SellerTaxIdType | "auto" =
      body.taxIdType === "gstin" || body.taxIdType === "enrolment_id" ? body.taxIdType : "auto";

    const result = await checkSellerIdentityUniqueness({
      storeName: rawStoreName !== undefined ? String(rawStoreName) : undefined,
      email: rawEmail !== undefined ? String(rawEmail) : undefined,
      mobile: rawMobile !== undefined ? String(rawMobile) : undefined,
      taxId: rawTaxId !== undefined ? String(rawTaxId) : undefined,
      taxIdType: requestedTaxType,
      excludeSellerId,
      excludeUserId,
      checkAuthUsers: mode === "signup",
    });

    return NextResponse.json(
      {
        ok: result.ok,
        conflicts: result.conflicts,
        error: result.conflicts[0]?.message || null,
        normalized: result.normalized,
      },
      { status: result.httpStatus }
    );
  } catch (err: any) {
    console.error("[POST /api/seller/check-identity Error]:", err?.message);
    return NextResponse.json(
      {
        ok: false,
        conflicts: [],
        error: "Unable to verify seller identity uniqueness right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
