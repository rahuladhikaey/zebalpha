import { NextResponse } from "next/server";
import { supabaseServer } from "@shared/utils/supabaseServer";
import {
  loadZebQuickAdSettings,
  resolveZebQuickSeller,
} from "@/lib/zebQuickSellerAuth";

export const dynamic = "force-dynamic";

const ALLOWED_CAMPAIGN_TYPES = new Set(["SEARCH_PLA", "CATEGORY_SHELF", "HOME_SPOTLIGHT"]);
const ALLOWED_BID_STRATEGIES = new Set(["MANUAL_CPC", "SMART_AUTO_BID"]);

function parseStringArray(input: unknown, maxItems = 25): string[] {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(
        input
          .map((x) => String(x || "").trim())
          .filter((s) => s.length >= 2)
          .slice(0, maxItems)
      )
    );
  }
  if (typeof input === "string") {
    return Array.from(
      new Set(
        input
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s.length >= 2)
          .slice(0, maxItems)
      )
    );
  }
  return [];
}

function buildSuggestedKeywords(products: Array<Record<string, any>>): string[] {
  const stopWords = new Set([
    "for",
    "and",
    "with",
    "the",
    "pack",
    "combo",
    "set",
    "size",
    "men",
    "women",
    "pcs",
    "piece",
    "new",
  ]);
  const counts = new Map<string, number>();
  for (const p of products) {
    const raw = `${p.title || ""} ${p.subcategory_slug || ""} ${p.category_group || ""}`
      .toLowerCase()
      .replace(/[^a-z0-9\s-]+/g, " ");
    for (const token of raw.split(/[\s-]+/)) {
      if (token.length < 3 || stopWords.has(token)) continue;
      counts.set(token, (counts.get(token) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 16)
    .map(([kw]) => kw);
}

export async function GET(req: Request) {
  try {
    const ctx = await resolveZebQuickSeller(req);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const db = supabaseServer.schema("zeb_quick");
    const [settings, walletRes, campsRes, prodsRes, txRes] = await Promise.all([
      loadZebQuickAdSettings(),
      db.from("ad_wallets").select("*").eq("seller_id", ctx.seller.id).maybeSingle(),
      db
        .from("ad_campaigns")
        .select("*")
        .eq("seller_id", ctx.seller.id)
        .order("created_at", { ascending: false }),
      db
        .from("products")
        .select(
          "id, title, image_url, images, category_group, subcategory_slug, zeb_quick_price, mrp, zeb_quick_stock, is_active, pickup_pincode"
        )
        .eq("seller_id", ctx.seller.id)
        .order("activated_at", { ascending: false }),
      db
        .from("ad_wallet_transactions")
        .select("*")
        .eq("seller_id", ctx.seller.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (campsRes.error && campsRes.error.message.includes("does not exist")) {
      return NextResponse.json({
        migrationRequired: true,
        settings,
        wallet: {
          seller_id: ctx.seller.id,
          balance_inr: 0,
          total_recharged_inr: 0,
          total_spent_inr: 0,
        },
        summary: {
          activeCampaigns: 0,
          totalImpressions: 0,
          totalClicks: 0,
          blockedClicks: 0,
          totalSpend: 0,
          attributedOrders: 0,
          attributedRevenue: 0,
          roas: 0,
        },
        campaigns: [],
        transactions: [],
        eligibleProducts: prodsRes.data || [],
        suggestedKeywords: buildSuggestedKeywords((prodsRes.data || []) as any[]),
      });
    }

    const campaigns = (campsRes.data || []) as any[];
    const eligibleProducts = (prodsRes.data || []) as any[];
    const prodMap = new Map(eligibleProducts.map((p) => [String(p.id), p]));

    const campaignIds = campaigns.map((c) => c.id);
    let campLinks: any[] = [];
    if (campaignIds.length > 0) {
      const { data: linkRows } = await db
        .from("ad_campaign_products")
        .select("*")
        .in("campaign_id", campaignIds);
      campLinks = linkRows || [];
    }

    const linksByCamp = new Map<string, any[]>();
    for (const l of campLinks) {
      const cid = String(l.campaign_id);
      const list = linksByCamp.get(cid) || [];
      const prod = prodMap.get(String(l.zeb_quick_product_id));
      list.push({
        ...l,
        product: prod || null,
        stock_auto_paused: !prod || prod.is_active === false || Number(prod.zeb_quick_stock || 0) <= 0,
      });
      linksByCamp.set(cid, list);
    }

    let totalImpressions = 0;
    let totalClicks = 0;
    let blockedClicks = 0;
    let totalSpend = 0;
    let attributedOrders = 0;
    let attributedRevenue = 0;
    let activeCampaigns = 0;

    const todayStr = new Date().toISOString().slice(0, 10);
    const enrichedCampaigns = campaigns.map((c) => {
      const linked = linksByCamp.get(String(c.id)) || [];
      const inStockCount = linked.filter((l) => !l.stock_auto_paused).length;
      const allOutOfStock = linked.length > 0 && inStockCount === 0;
      const spend = Number(c.total_spend_inr || 0);
      const rev = Number(c.attributed_revenue_inr || 0);
      const clicks = Number(c.clicks_count || 0);
      const impr = Number(c.impressions_count || 0);
      const blocked = Number(c.blocked_clicks_count || 0);
      const orders = Number(c.attributed_orders || 0);
      const todaySpend =
        String(c.today_spend_date || "").slice(0, 10) < todayStr
          ? 0
          : Number(c.today_spend_inr || 0);

      totalImpressions += impr;
      totalClicks += clicks;
      blockedClicks += blocked;
      totalSpend += spend;
      attributedOrders += orders;
      attributedRevenue += rev;
      if (c.status === "ACTIVE") activeCampaigns += 1;

      return {
        ...c,
        today_spend_inr: todaySpend,
        ctr_pct: impr > 0 ? Math.round((clicks / impr) * 10000) / 100 : 0,
        roas: spend > 0 ? Math.round((rev / spend) * 100) / 100 : 0,
        in_stock_products: inStockCount,
        total_products: linked.length,
        stock_auto_paused: allOutOfStock,
        products: linked,
      };
    });

    const wallet = walletRes.data || {
      seller_id: ctx.seller.id,
      balance_inr: 0,
      total_recharged_inr: 0,
      total_spent_inr: 0,
    };

    return NextResponse.json({
      migrationRequired: false,
      settings,
      wallet,
      summary: {
        activeCampaigns,
        totalImpressions,
        totalClicks,
        blockedClicks,
        totalSpend: Math.round(totalSpend * 100) / 100,
        attributedOrders,
        attributedRevenue: Math.round(attributedRevenue * 100) / 100,
        roas: totalSpend > 0 ? Math.round((attributedRevenue / totalSpend) * 100) / 100 : 0,
      },
      campaigns: enrichedCampaigns,
      transactions: txRes.data || [],
      eligibleProducts,
      suggestedKeywords: buildSuggestedKeywords(eligibleProducts),
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load ZebQuick campaigns" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await resolveZebQuickSeller(req);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const settings = await loadZebQuickAdSettings();
    const body = await req.json().catch(() => ({}));

    const name = String(body.name || "").trim().slice(0, 140);
    const campaignType = String(body.campaign_type || "SEARCH_PLA").toUpperCase();
    const bidStrategy = String(body.bid_strategy || "SMART_AUTO_BID").toUpperCase();
    const totalBudgetInr = Math.round(Number(body.total_budget_inr || 0));
    const dailyBudgetInr = Math.round(Number(body.daily_budget_inr || 0));
    const maxCpcInr = Math.round(Number(body.max_cpc_inr || settings.min_cpc_inr) * 100) / 100;
    const productIds = Array.isArray(body.product_ids)
      ? Array.from(new Set(body.product_ids.map((id: unknown) => String(id).trim()).filter(Boolean)))
      : [];
    const targetKeywords = parseStringArray(body.target_keywords, 30);
    const targetCategories = parseStringArray(body.target_categories, 15);
    const targetPincodes = parseStringArray(body.target_pincodes, 25)
      .map((p) => p.replace(/\D/g, "").slice(0, 6))
      .filter((p) => p.length === 6);

    if (!name || name.length < 3) {
      return NextResponse.json({ error: "Please enter a campaign name (at least 3 characters)." }, { status: 400 });
    }
    if (!ALLOWED_CAMPAIGN_TYPES.has(campaignType)) {
      return NextResponse.json({ error: "Invalid campaign format selected." }, { status: 400 });
    }
    if (!ALLOWED_BID_STRATEGIES.has(bidStrategy)) {
      return NextResponse.json({ error: "Invalid bidding strategy selected." }, { status: 400 });
    }
    if (
      !Number.isFinite(totalBudgetInr) ||
      totalBudgetInr < settings.min_budget_inr ||
      totalBudgetInr > settings.max_budget_inr
    ) {
      return NextResponse.json(
        {
          error: `Campaign total budget must be between ₹${settings.min_budget_inr.toLocaleString("en-IN")} and ₹${settings.max_budget_inr.toLocaleString("en-IN")}.`,
        },
        { status: 400 }
      );
    }
    if (!Number.isFinite(dailyBudgetInr) || dailyBudgetInr < 250 || dailyBudgetInr > totalBudgetInr) {
      return NextResponse.json(
        {
          error: `Daily spend cap must be between ₹250 and your total budget (₹${totalBudgetInr.toLocaleString("en-IN")}).`,
        },
        { status: 400 }
      );
    }
    if (
      !Number.isFinite(maxCpcInr) ||
      maxCpcInr < settings.min_cpc_inr ||
      maxCpcInr > settings.max_cpc_inr
    ) {
      return NextResponse.json(
        {
          error: `Max CPC bid must be between ₹${settings.min_cpc_inr} and ₹${settings.max_cpc_inr}.`,
        },
        { status: 400 }
      );
    }
    if (productIds.length === 0) {
      return NextResponse.json(
        { error: "Select at least one in-stock ZebQuick product to advertise." },
        { status: 400 }
      );
    }

    const db = supabaseServer.schema("zeb_quick");

    // Verify seller ownership of selected products
    const { data: ownedProducts, error: prodErr } = await db
      .from("products")
      .select("id, category_group, subcategory_slug, zeb_quick_stock, is_active")
      .eq("seller_id", ctx.seller.id)
      .in("id", productIds);

    if (prodErr || !ownedProducts || ownedProducts.length === 0) {
      return NextResponse.json(
        { error: "Selected ZebQuick products were not found in your catalog." },
        { status: 400 }
      );
    }

    const validProductIds: string[] = ownedProducts.map((p: any) => String(p.id));
    const autoCategories =
      targetCategories.length > 0
        ? targetCategories
        : Array.from(
            new Set(
              ownedProducts
                .flatMap((p: any) => [p.category_group, p.subcategory_slug])
                .filter(Boolean)
                .map((s: any) => String(s))
            )
          );

    // Check wallet balance to determine initial status
    const { data: wallet } = await db
      .from("ad_wallets")
      .select("balance_inr")
      .eq("seller_id", ctx.seller.id)
      .maybeSingle();

    const walletBalance = Number(wallet?.balance_inr || 0);
    const saveAsPaused = Boolean(body.save_as_paused);
    const initialStatus =
      saveAsPaused || walletBalance < settings.min_cpc_inr ? "PAUSED" : "ACTIVE";

    const { data: created, error: createErr } = await db
      .from("ad_campaigns")
      .insert({
        seller_id: ctx.seller.id,
        name,
        campaign_type: campaignType,
        bid_strategy: bidStrategy,
        max_cpc_inr: maxCpcInr,
        total_budget_inr: totalBudgetInr,
        daily_budget_inr: dailyBudgetInr,
        target_keywords: targetKeywords,
        target_categories: campaignType === "CATEGORY_SHELF" ? autoCategories : targetCategories,
        target_pincodes: targetPincodes,
        status: initialStatus,
      })
      .select()
      .single();

    if (createErr || !created) {
      return NextResponse.json(
        { error: createErr?.message || "Could not create campaign" },
        { status: 500 }
      );
    }

    const { error: linkErr } = await db.from("ad_campaign_products").insert(
      validProductIds.map((pid) => ({
        campaign_id: created.id,
        zeb_quick_product_id: pid,
        seller_id: ctx.seller.id,
        is_active: true,
      }))
    );

    if (linkErr) {
      await db.from("ad_campaigns").delete().eq("id", created.id);
      return NextResponse.json({ error: linkErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      campaign: created,
      needsWalletRecharge: initialStatus === "PAUSED" && walletBalance < settings.min_cpc_inr,
      message:
        initialStatus === "ACTIVE"
          ? `Campaign "${name}" is now LIVE in the ZebQuick Ad Auction!`
          : `Campaign "${name}" saved as PAUSED. Recharge your Prepaid Ad Wallet to go LIVE immediately.`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to create campaign" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await resolveZebQuickSeller(req);
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const settings = await loadZebQuickAdSettings();
    const body = await req.json().catch(() => ({}));
    const campaignId = String(body.campaign_id || "").trim();
    if (!campaignId) {
      return NextResponse.json({ error: "campaign_id is required" }, { status: 400 });
    }

    const db = supabaseServer.schema("zeb_quick");
    const { data: existing } = await db
      .from("ad_campaigns")
      .select("*")
      .eq("id", campaignId)
      .eq("seller_id", ctx.seller.id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (body.status) {
      const nextStatus = String(body.status).toUpperCase();
      if (existing.status === "ADMIN_PAUSED" && nextStatus === "ACTIVE") {
        return NextResponse.json(
          {
            error:
              "This campaign was paused by ZebAlpha Compliance Admin. Please contact Seller Support.",
          },
          { status: 403 }
        );
      }
      if (nextStatus === "ACTIVE") {
        const { data: wallet } = await db
          .from("ad_wallets")
          .select("balance_inr")
          .eq("seller_id", ctx.seller.id)
          .maybeSingle();
        if (Number(wallet?.balance_inr || 0) < settings.min_cpc_inr) {
          return NextResponse.json(
            {
              error: `Wallet balance is below floor CPC (₹${settings.min_cpc_inr}). Please recharge your Ad Wallet to resume.`,
            },
            { status: 400 }
          );
        }
        if (
          Number(existing.total_spend_inr || 0) + settings.min_cpc_inr >
          Number(existing.total_budget_inr || 0)
        ) {
          return NextResponse.json(
            { error: "Total campaign budget is exhausted. Increase total budget or start a new campaign." },
            { status: 400 }
          );
        }
        updates.status = "ACTIVE";
      } else if (nextStatus === "PAUSED" || nextStatus === "ENDED") {
        updates.status = nextStatus;
      }
    }

    if (body.daily_budget_inr !== undefined) {
      const nextDaily = Math.round(Number(body.daily_budget_inr));
      const budgetCap =
        body.total_budget_inr !== undefined
          ? Math.round(Number(body.total_budget_inr))
          : Number(existing.total_budget_inr);
      if (nextDaily < 250 || nextDaily > budgetCap) {
        return NextResponse.json(
          { error: `Daily cap must be between ₹250 and ₹${budgetCap.toLocaleString("en-IN")}.` },
          { status: 400 }
        );
      }
      updates.daily_budget_inr = nextDaily;
    }

    if (body.total_budget_inr !== undefined) {
      const nextTotal = Math.round(Number(body.total_budget_inr));
      if (nextTotal < settings.min_budget_inr || nextTotal > settings.max_budget_inr) {
        return NextResponse.json(
          {
            error: `Total budget must stay between ₹${settings.min_budget_inr.toLocaleString("en-IN")} and ₹${settings.max_budget_inr.toLocaleString("en-IN")}.`,
          },
          { status: 400 }
        );
      }
      updates.total_budget_inr = nextTotal;
    }

    if (body.max_cpc_inr !== undefined) {
      const nextCpc = Math.round(Number(body.max_cpc_inr) * 100) / 100;
      if (nextCpc < settings.min_cpc_inr || nextCpc > settings.max_cpc_inr) {
        return NextResponse.json(
          { error: `Max CPC must be between ₹${settings.min_cpc_inr} and ₹${settings.max_cpc_inr}.` },
          { status: 400 }
        );
      }
      updates.max_cpc_inr = nextCpc;
    }

    if (body.bid_strategy && ALLOWED_BID_STRATEGIES.has(String(body.bid_strategy).toUpperCase())) {
      updates.bid_strategy = String(body.bid_strategy).toUpperCase();
    }

    if (body.target_keywords !== undefined) {
      updates.target_keywords = parseStringArray(body.target_keywords, 30);
    }

    const { data: updated, error: updErr } = await db
      .from("ad_campaigns")
      .update(updates)
      .eq("id", campaignId)
      .eq("seller_id", ctx.seller.id)
      .select()
      .single();

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, campaign: updated });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to update campaign" },
      { status: 500 }
    );
  }
}
