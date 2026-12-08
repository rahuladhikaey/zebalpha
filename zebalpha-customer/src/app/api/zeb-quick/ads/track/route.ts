import { NextResponse } from "next/server";
import crypto from "crypto";
import { getSupabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

function hashClientIp(req: Request): string | null {
  const raw =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip")?.trim() ||
    "";
  if (!raw) return null;
  return crypto
    .createHash("sha256")
    .update(`${raw}:zebquick_click_shield_v1`)
    .digest("hex")
    .slice(0, 48);
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "").toLowerCase();

    const supabase = getSupabaseServer();
    const db = supabase.schema("zeb_quick");

    // 1. Batched impression telemetry (sponsored campaigns + 14d organic CTR denominator)
    if (action === "impressions") {
      const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
      if (items.length === 0) {
        return NextResponse.json({ ok: true, tracked: 0 });
      }

      const campaignCountMap = new Map<string, number>();
      const campProductPairs: Array<{ campaign_id: string; product_id: string }> = [];
      const productIds = new Set<string>();

      for (const it of items) {
        const productId = String(it?.product_id || "").trim();
        if (!productId) continue;
        productIds.add(productId);
        const campId = it?.campaign_id ? String(it.campaign_id).trim() : "";
        if (campId) {
          campaignCountMap.set(campId, (campaignCountMap.get(campId) || 0) + 1);
          campProductPairs.push({ campaign_id: campId, product_id: productId });
        }
      }

      // Gracefully update counters (never breaks storefront if migration hasn't run yet)
      try {
        await Promise.all([
          // Update campaign total impressions
          ...Array.from(campaignCountMap.entries()).map(async ([campId, inc]) => {
            const { data: row } = await db
              .from("ad_campaigns")
              .select("impressions_count")
              .eq("id", campId)
              .maybeSingle();
            if (row) {
              await db
                .from("ad_campaigns")
                .update({ impressions_count: Number(row.impressions_count || 0) + inc })
                .eq("id", campId);
            }
          }),
          // Update campaign-product impressions
          ...campProductPairs.map(async ({ campaign_id, product_id }) => {
            const { data: row } = await db
              .from("ad_campaign_products")
              .select("id, impressions_count")
              .eq("campaign_id", campaign_id)
              .eq("zeb_quick_product_id", product_id)
              .maybeSingle();
            if (row) {
              await db
                .from("ad_campaign_products")
                .update({ impressions_count: Number(row.impressions_count || 0) + 1 })
                .eq("id", row.id);
            }
          }),
          // Upsert 14d impressions for organic CTR ranking
          ...Array.from(productIds).map(async (pid) => {
            const { data: existing } = await db
              .from("product_ranking_metrics")
              .select("impressions_14d")
              .eq("zeb_quick_product_id", pid)
              .maybeSingle();
            if (existing) {
              await db
                .from("product_ranking_metrics")
                .update({
                  impressions_14d: Number(existing.impressions_14d || 0) + 1,
                  updated_at: new Date().toISOString(),
                })
                .eq("zeb_quick_product_id", pid);
            } else {
              await db.from("product_ranking_metrics").insert({
                zeb_quick_product_id: pid,
                impressions_14d: 1,
                updated_at: new Date().toISOString(),
              });
            }
          }),
        ]);
      } catch {
        // Non-blocking if ad tables are pending migration
      }

      return NextResponse.json({ ok: true, tracked: productIds.size });
    }

    // 2. Atomic Second-Price CPC Click Billing (with 24h anti-fraud & stock guard in PostgreSQL RPC)
    if (action === "click") {
      const campaignId = String(body.campaign_id || "").trim();
      const productId = String(body.product_id || "").trim();
      const visitorId = String(body.visitor_id || "anon").trim().slice(0, 110);
      const userId = body.user_id ? String(body.user_id).trim() : null;
      const placement = String(body.placement || "SEARCH_PLA").trim().slice(0, 30);
      const searchQuery = body.search_query ? String(body.search_query).trim().slice(0, 150) : null;
      const clearingCpc = Number(body.clearing_cpc || 3);

      if (!campaignId || !productId) {
        return NextResponse.json({ ok: false, error: "campaign_id and product_id are required" }, { status: 400 });
      }

      const ipHash = hashClientIp(req);
      const { data, error } = await db.rpc("record_billable_ad_click", {
        p_campaign_id: campaignId,
        p_product_id: productId,
        p_visitor_id: visitorId,
        p_user_id: userId,
        p_ip_hash: ipHash,
        p_placement: placement,
        p_search_query: searchQuery,
        p_clearing_cpc: Number.isFinite(clearingCpc) ? clearingCpc : 3,
      });

      if (error) {
        return NextResponse.json({ ok: false, billed: false, warning: error.message });
      }

      return NextResponse.json({ ok: true, ...(typeof data === "object" && data ? data : {}) });
    }

    return NextResponse.json({ ok: false, error: "Unsupported tracking action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || "Tracking failed" }, { status: 500 });
  }
}
