import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SELECT_FIELDS =
  "id, business_name, store_slug, business_logo_url, store_pass_status, store_pass_expires_at, store_slug_blocked";

/**
 * Resolves a raw Seller Shop code (slug, Seller UUID, or business name)
 * scanned from a QR code or entered manually into its official `/store/<slug>` route.
 * Edge-cached for 2 minutes to minimize Vercel Fluid CPU.
 */
export async function GET(req: NextRequest) {
  try {
    const rawCode = (req.nextUrl.searchParams.get("code") || "").trim();
    if (!rawCode || rawCode.length < 2 || rawCode.length > 80) {
      return NextResponse.json(
        { found: false, error: "Invalid shop code." },
        { status: 400 }
      );
    }

    const cleanSlug = rawCode
      .toLowerCase()
      .replace(/^@+/, "")
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    let seller: Record<string, unknown> | null = null;

    // 1. Exact UUID lookup if the QR encodes a seller_id
    if (UUID_REGEX.test(rawCode)) {
      const { data } = await supabaseServer
        .from("sellers")
        .select(SELECT_FIELDS)
        .eq("id", rawCode)
        .maybeSingle();
      if (data) seller = data as Record<string, unknown>;
    }

    // 2. Exact case-insensitive store_slug match
    if (!seller && cleanSlug) {
      const { data } = await supabaseServer
        .from("sellers")
        .select(SELECT_FIELDS)
        .ilike("store_slug", cleanSlug)
        .maybeSingle();
      if (data) seller = data as Record<string, unknown>;
    }

    // 3. Fallback exact or prefix business_name match
    if (!seller) {
      const nameQuery = rawCode.replace(/^@+/, "").replace(/-/g, " ").trim();
      if (nameQuery.length >= 2) {
        const { data } = await supabaseServer
          .from("sellers")
          .select(SELECT_FIELDS)
          .ilike("business_name", nameQuery)
          .limit(1)
          .maybeSingle();
        if (data) seller = data as Record<string, unknown>;
      }
    }

    if (!seller || (!seller.store_slug && !seller.business_name)) {
      return NextResponse.json(
        {
          found: false,
          error: `No ZebAlpha Seller Shop found for "${rawCode}".`,
        },
        {
          status: 404,
          headers: {
            "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
          },
        }
      );
    }

    const resolvedSlug = String(
      seller.store_slug ||
        String(seller.business_name || "")
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
    );

    return NextResponse.json(
      {
        found: true,
        storeSlug: resolvedSlug,
        businessName: String(seller.business_name || resolvedSlug),
        logoUrl:
          typeof seller.business_logo_url === "string"
            ? seller.business_logo_url
            : null,
        path: `/store/${encodeURIComponent(resolvedSlug)}`,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
          "CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
          "Vercel-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
        },
      }
    );
  } catch (err) {
    console.error("[GET /api/store/resolve-qr] Error:", err);
    return NextResponse.json(
      { found: false, error: "Unable to verify shop QR right now." },
      { status: 500 }
    );
  }
}
