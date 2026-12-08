import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCategoryAveragePriceMap,
  computeZebQuickOrganicScore,
  mergeSponsoredAndOrganicFeed,
  runZebQuickAdAuction,
  type ZebQuickAdCampaignProductRecord,
  type ZebQuickAdCampaignRecord,
  type ZebQuickProductLike,
  type ZebQuickRankingMetrics,
} from "../src/lib/zebQuickAdEngine";

const NOW = new Date("2026-12-10T10:00:00.000Z");

function makeProduct(overrides: Partial<ZebQuickProductLike> = {}): ZebQuickProductLike {
  return {
    id: "prod-1",
    seller_id: "seller-1",
    title: "Premium Cotton Vest Pack of 3",
    zeb_quick_price: 299,
    mrp: 499,
    zeb_quick_stock: 25,
    is_active: true,
    category_group: "Men's Innerwear",
    subcategory_slug: "cotton-vests",
    activated_at: "2026-11-01T00:00:00.000Z",
    distance_km: 3.5,
    ...overrides,
  };
}

function makeCampaign(overrides: Partial<ZebQuickAdCampaignRecord> = {}): ZebQuickAdCampaignRecord {
  return {
    id: "camp-1",
    seller_id: "seller-1",
    name: "Vest Launch Boost",
    campaign_type: "SEARCH_PLA",
    bid_strategy: "MANUAL_CPC",
    max_cpc_inr: 12,
    total_budget_inr: 5000,
    daily_budget_inr: 1000,
    target_keywords: ["cotton vest", "vest"],
    target_categories: ["Men's Innerwear"],
    target_pincodes: [],
    status: "ACTIVE",
    today_spend_inr: 0,
    today_spend_date: "2026-12-10",
    total_spend_inr: 0,
    ...overrides,
  };
}

function makeLink(
  overrides: Partial<ZebQuickAdCampaignProductRecord> = {}
): ZebQuickAdCampaignProductRecord {
  return {
    campaign_id: "camp-1",
    zeb_quick_product_id: "prod-1",
    seller_id: "seller-1",
    is_active: true,
    ...overrides,
  };
}

test("Stock-Aware Auto-Pause excludes out-of-stock and inactive products from auction", () => {
  const outOfStock = makeProduct({ id: "p-oos", seller_id: "s-1", zeb_quick_stock: 0 });
  const inactive = makeProduct({ id: "p-inact", seller_id: "s-2", is_active: false });
  const healthy = makeProduct({ id: "p-ok", seller_id: "s-3", zeb_quick_stock: 10 });

  const winners = runZebQuickAdAuction({
    products: [outOfStock, inactive, healthy],
    campaigns: [
      makeCampaign({ id: "c-1", seller_id: "s-1", max_cpc_inr: 40 }),
      makeCampaign({ id: "c-2", seller_id: "s-2", max_cpc_inr: 40 }),
      makeCampaign({ id: "c-3", seller_id: "s-3", max_cpc_inr: 6 }),
    ],
    campaignProducts: [
      makeLink({ campaign_id: "c-1", zeb_quick_product_id: "p-oos", seller_id: "s-1" }),
      makeLink({ campaign_id: "c-2", zeb_quick_product_id: "p-inact", seller_id: "s-2" }),
      makeLink({ campaign_id: "c-3", zeb_quick_product_id: "p-ok", seller_id: "s-3" }),
    ],
    walletBalances: new Map([
      ["s-1", 10000],
      ["s-2", 10000],
      ["s-3", 5000],
    ]),
    context: { placement: "SEARCH_PLA", searchQuery: "cotton vest", now: NOW },
  });

  assert.equal(winners.length, 1);
  assert.equal(winners[0].productId, "p-ok");
  assert.equal(winners[0].clearingCpc, 3, "Sole eligible bidder pays exact floor CPC (₹3)");
});

test("Prepaid Wallet balance, daily spend cap, and total budget exhaustion enforce strict protection", () => {
  const p1 = makeProduct({ id: "p1", seller_id: "s-broke" });
  const p2 = makeProduct({ id: "p2", seller_id: "s-daily-cap" });
  const p3 = makeProduct({ id: "p3", seller_id: "s-total-cap" });
  const p4 = makeProduct({ id: "p4", seller_id: "s-reset-day" });

  const winners = runZebQuickAdAuction({
    products: [p1, p2, p3, p4],
    campaigns: [
      makeCampaign({ id: "c1", seller_id: "s-broke", max_cpc_inr: 15 }),
      makeCampaign({
        id: "c2",
        seller_id: "s-daily-cap",
        daily_budget_inr: 500,
        today_spend_inr: 499,
        today_spend_date: "2026-12-10",
      }),
      makeCampaign({
        id: "c3",
        seller_id: "s-total-cap",
        total_budget_inr: 3500,
        total_spend_inr: 3499,
      }),
      makeCampaign({
        id: "c4",
        seller_id: "s-reset-day",
        daily_budget_inr: 500,
        today_spend_inr: 500,
        today_spend_date: "2026-12-09", // Yesterday's spend resets cleanly today!
      }),
    ],
    campaignProducts: [
      makeLink({ campaign_id: "c1", zeb_quick_product_id: "p1", seller_id: "s-broke" }),
      makeLink({ campaign_id: "c2", zeb_quick_product_id: "p2", seller_id: "s-daily-cap" }),
      makeLink({ campaign_id: "c3", zeb_quick_product_id: "p3", seller_id: "s-total-cap" }),
      makeLink({ campaign_id: "c4", zeb_quick_product_id: "p4", seller_id: "s-reset-day" }),
    ],
    walletBalances: new Map([
      ["s-broke", 2.5],
      ["s-daily-cap", 5000],
      ["s-total-cap", 5000],
      ["s-reset-day", 5000],
    ]),
    context: { placement: "SEARCH_PLA", searchQuery: "vest", now: NOW },
  });

  assert.equal(winners.length, 1);
  assert.equal(winners[0].productId, "p4");
});

test("Second-Price Auction computes fair clearing CPC (runner-up AdRank / own Quality + ₹0.10)", () => {
  const pA = makeProduct({ id: "pA", seller_id: "sA", title: "Premium Cotton Vest" });
  const pB = makeProduct({ id: "pB", seller_id: "sB", title: "Basic Cotton Vest" });

  const metricsMap = new Map<string, ZebQuickRankingMetrics>([
    [
      "pA",
      {
        zeb_quick_product_id: "pA",
        orders_7d: 25,
        orders_30d: 80,
        impressions_14d: 400,
        clicks_14d: 60, // 15% CTR, high CVR
        return_count_30d: 1,
        avg_rating: 4.8,
      },
    ],
    [
      "pB",
      {
        zeb_quick_product_id: "pB",
        orders_7d: 2,
        orders_30d: 6,
        impressions_14d: 500,
        clicks_14d: 10, // 2% CTR
        return_count_30d: 2,
        avg_rating: 3.3,
      },
    ],
  ]);

  const winners = runZebQuickAdAuction({
    products: [pA, pB],
    campaigns: [
      makeCampaign({ id: "cA", seller_id: "sA", max_cpc_inr: 15 }),
      makeCampaign({ id: "cB", seller_id: "sB", max_cpc_inr: 10 }),
    ],
    campaignProducts: [
      makeLink({ campaign_id: "cA", zeb_quick_product_id: "pA", seller_id: "sA" }),
      makeLink({ campaign_id: "cB", zeb_quick_product_id: "pB", seller_id: "sB" }),
    ],
    walletBalances: new Map([
      ["sA", 10000],
      ["sB", 10000],
    ]),
    metricsMap,
    context: { placement: "SEARCH_PLA", searchQuery: "cotton vest", now: NOW },
  });

  assert.equal(winners.length, 2);
  assert.equal(winners[0].productId, "pA");
  assert.ok(winners[0].qualityScore > winners[1].qualityScore);
  // Seller A bid ₹15 but clearing price MUST be strictly below ₹15 due to Second-Price auction!
  assert.ok(winners[0].clearingCpc >= 3 && winners[0].clearingCpc < 15);
  const expectedClearing =
    Math.round((winners[1].adRank / winners[0].qualityScore + 0.1) * 100) / 100;
  assert.equal(winners[0].clearingCpc, Math.max(3, expectedClearing));
  // Runner-up with no 3rd bidder pays floor CPC ₹3
  assert.equal(winners[1].clearingCpc, 3);
});

test("High quality product with lower CPC bid beats low quality higher bid", () => {
  const highQuality = makeProduct({ id: "p-hq", seller_id: "s1", title: "Cotton Vest" });
  const lowQuality = makeProduct({ id: "p-lq", seller_id: "s2", title: "Cotton Vest" });

  const metricsMap = new Map<string, ZebQuickRankingMetrics>([
    [
      "p-hq",
      {
        zeb_quick_product_id: "p-hq",
        orders_7d: 30,
        orders_30d: 90,
        impressions_14d: 300,
        clicks_14d: 50,
        return_count_30d: 0,
        avg_rating: 4.9,
      },
    ],
    [
      "p-lq",
      {
        zeb_quick_product_id: "p-lq",
        orders_7d: 0,
        orders_30d: 1,
        impressions_14d: 1000,
        clicks_14d: 10,
        return_count_30d: 3,
        avg_rating: 3.0,
      },
    ],
  ]);

  const winners = runZebQuickAdAuction({
    products: [lowQuality, highQuality],
    campaigns: [
      makeCampaign({ id: "c-hq", seller_id: "s1", max_cpc_inr: 7 }),
      makeCampaign({ id: "c-lq", seller_id: "s2", max_cpc_inr: 10 }),
    ],
    campaignProducts: [
      makeLink({ campaign_id: "c-hq", zeb_quick_product_id: "p-hq", seller_id: "s1" }),
      makeLink({ campaign_id: "c-lq", zeb_quick_product_id: "p-lq", seller_id: "s2" }),
    ],
    walletBalances: new Map([
      ["s1", 5000],
      ["s2", 5000],
    ]),
    metricsMap,
    context: { placement: "SEARCH_PLA", searchQuery: "cotton vest", now: NOW },
  });

  assert.equal(winners[0].productId, "p-hq", "Superior quality score beats higher low-quality bid");
});

test("SMART_AUTO_BID optimizes effective bid within [floorCpc, maxCpc] and respects global kill switch", () => {
  const p = makeProduct({ id: "p-auto", seller_id: "s1" });
  const camp = makeCampaign({
    id: "c-auto",
    seller_id: "s1",
    bid_strategy: "SMART_AUTO_BID",
    max_cpc_inr: 20,
    campaign_type: "HOME_SPOTLIGHT",
  });
  const link = makeLink({ campaign_id: "c-auto", zeb_quick_product_id: "p-auto", seller_id: "s1" });

  const winners = runZebQuickAdAuction({
    products: [p],
    campaigns: [camp],
    campaignProducts: [link],
    walletBalances: new Map([["s1", 10000]]),
    context: { placement: "HOME_SPOTLIGHT", now: NOW },
  });

  assert.equal(winners.length, 1);
  assert.ok(winners[0].effectiveBid >= 3 && winners[0].effectiveBid < 20);

  const disabledWinners = runZebQuickAdAuction({
    products: [p],
    campaigns: [camp],
    campaignProducts: [link],
    walletBalances: new Map([["s1", 10000]]),
    settings: { ads_enabled: false },
    context: { placement: "HOME_SPOTLIGHT", now: NOW },
  });
  assert.equal(disabledWinners.length, 0);
});

test("mergeSponsoredAndOrganicFeed injects winners at Slot #1, #2, #8 with zero duplicates", () => {
  const organicProducts = Array.from({ length: 12 }, (_, idx) =>
    makeProduct({ id: `p-${idx + 1}`, seller_id: `s-${idx + 1}`, title: `Item ${idx + 1}` })
  );

  const winners = [
    {
      productId: "p-9",
      campaignId: "c-9",
      sellerId: "s-9",
      effectiveBid: 10,
      qualityScore: 1.4,
      adRank: 14,
      clearingCpc: 6.2,
      placement: "HOME_SPOTLIGHT" as const,
    },
    {
      productId: "p-11",
      campaignId: "c-11",
      sellerId: "s-11",
      effectiveBid: 8,
      qualityScore: 1.2,
      adRank: 9.6,
      clearingCpc: 4.5,
      placement: "HOME_SPOTLIGHT" as const,
    },
    {
      productId: "p-5",
      campaignId: "c-5",
      sellerId: "s-5",
      effectiveBid: 5,
      qualityScore: 1.1,
      adRank: 5.5,
      clearingCpc: 3,
      placement: "HOME_SPOTLIGHT" as const,
    },
  ];

  const feed = mergeSponsoredAndOrganicFeed(organicProducts, winners, 4, 6);

  assert.equal(feed.length, 12, "Total product count preserved");
  const uniqueIds = new Set(feed.map((p) => p.id));
  assert.equal(uniqueIds.size, 12, "Zero duplicate product IDs in merged feed");

  assert.equal(feed[0].id, "p-9");
  assert.equal(feed[0].is_sponsored, true);
  assert.equal(feed[0].ad_meta?.slot_index, 0);

  assert.equal(feed[1].id, "p-11");
  assert.equal(feed[1].is_sponsored, true);
  assert.equal(feed[1].ad_meta?.slot_index, 1);

  assert.equal(feed[2].is_sponsored, false);
  assert.equal(feed[7].id, "p-5", "3rd sponsored winner placed at index 7 (1 + interval 6)");
  assert.equal(feed[7].is_sponsored, true);
});

test("6-Factor Organic Ranking rewards high sales velocity/CVR/rating and grants 14-day discovery boost", () => {
  const bestseller = makeProduct({
    id: "p-best",
    zeb_quick_price: 249,
    mrp: 499,
    zeb_quick_stock: 40,
    distance_km: 2,
    activated_at: "2026-10-01T00:00:00.000Z",
  });
  const slowMover = makeProduct({
    id: "p-slow",
    zeb_quick_price: 399,
    mrp: 420,
    zeb_quick_stock: 4,
    distance_km: 15,
    activated_at: "2026-10-01T00:00:00.000Z",
  });
  const brandNew = makeProduct({
    id: "p-new",
    zeb_quick_price: 299,
    mrp: 450,
    zeb_quick_stock: 20,
    distance_km: 5,
    activated_at: "2026-12-09T10:00:00.000Z", // 1 day old -> ~+11.14 boost
  });
  const olderSame = makeProduct({
    ...brandNew,
    id: "p-old",
    activated_at: "2026-10-01T00:00:00.000Z", // >14 days old -> 0 boost
  });

  const avgMap = buildCategoryAveragePriceMap([bestseller, slowMover, brandNew, olderSame]);
  const avgPrice = avgMap.get("cotton-vests");

  const bestScore = computeZebQuickOrganicScore(
    bestseller,
    {
      orders_7d: 20,
      orders_30d: 65,
      impressions_14d: 400,
      clicks_14d: 55,
      return_count_30d: 1,
      avg_rating: 4.8,
    },
    avgPrice,
    NOW.getTime()
  );
  const slowScore = computeZebQuickOrganicScore(
    slowMover,
    {
      orders_7d: 0,
      orders_30d: 1,
      impressions_14d: 200,
      clicks_14d: 4,
      return_count_30d: 1,
      avg_rating: 3.4,
    },
    avgPrice,
    NOW.getTime()
  );

  assert.ok(bestScore > slowScore + 25, `Expected bestseller (${bestScore}) >> slowMover (${slowScore})`);

  const newScore = computeZebQuickOrganicScore(brandNew, null, avgPrice, NOW.getTime());
  const oldScore = computeZebQuickOrganicScore(olderSame, null, avgPrice, NOW.getTime());
  assert.ok(
    newScore - oldScore > 10 && newScore - oldScore <= 12,
    `Expected 1-day-old listing discovery boost around +11.1 (got +${(newScore - oldScore).toFixed(2)})`
  );
});
