// ============================================================================
// ZebQuick Sponsored Ads Auction & 6-Factor Organic Product Ranking Engine
// Pure deterministic business logic — zero external runtime dependencies.
// ============================================================================

export type ZebQuickAdPlacement = "SEARCH_PLA" | "CATEGORY_SHELF" | "HOME_SPOTLIGHT";
export type ZebQuickBidStrategy = "MANUAL_CPC" | "SMART_AUTO_BID";

export interface ZebQuickAdSettings {
  ads_enabled: boolean;
  min_budget_inr: number;
  max_budget_inr: number;
  min_cpc_inr: number;
  max_cpc_inr: number;
  default_banner_cpm_inr: number;
  max_sponsored_per_feed: number;
  sponsored_interval: number;
  attribution_window_hours: number;
  click_dedupe_hours: number;
}

export const DEFAULT_ZEB_QUICK_AD_SETTINGS: ZebQuickAdSettings = {
  ads_enabled: true,
  min_budget_inr: 3500,
  max_budget_inr: 20000,
  min_cpc_inr: 3,
  max_cpc_inr: 50,
  default_banner_cpm_inr: 250,
  max_sponsored_per_feed: 4,
  sponsored_interval: 6,
  attribution_window_hours: 72,
  click_dedupe_hours: 24,
};

export interface ZebQuickRankingMetrics {
  zeb_quick_product_id: string;
  orders_7d: number;
  orders_30d: number;
  impressions_14d: number;
  clicks_14d: number;
  return_count_30d: number;
  avg_rating: number;
  organic_score?: number;
}

export interface ZebQuickProductLike {
  id: string;
  seller_id: string;
  title?: string | null;
  price?: number | null;
  zeb_quick_price?: number | null;
  mrp?: number | null;
  zeb_quick_stock?: number | null;
  is_active?: boolean | null;
  category_group?: string | null;
  subcategory_slug?: string | null;
  activated_at?: string | null;
  created_at?: string | null;
  distance_km?: number | null;
  [key: string]: unknown;
}

export interface ZebQuickAdCampaignRecord {
  id: string;
  seller_id: string;
  name?: string | null;
  campaign_type: ZebQuickAdPlacement | string;
  bid_strategy: ZebQuickBidStrategy | string;
  max_cpc_inr: number;
  total_budget_inr: number;
  daily_budget_inr: number;
  target_keywords?: string[] | null;
  target_categories?: string[] | null;
  target_pincodes?: string[] | null;
  status: string;
  today_spend_inr: number;
  today_spend_date?: string | null;
  total_spend_inr: number;
  impressions_count?: number | null;
  clicks_count?: number | null;
  attributed_orders?: number | null;
  starts_at?: string | null;
  ends_at?: string | null;
}

export interface ZebQuickAdCampaignProductRecord {
  campaign_id: string;
  zeb_quick_product_id: string;
  seller_id: string;
  custom_cpc_inr?: number | null;
  is_active: boolean;
  impressions_count?: number | null;
  clicks_count?: number | null;
  attributed_orders?: number | null;
}

export interface ZebQuickAdMeta {
  campaign_id: string;
  clearing_cpc: number;
  ad_rank: number;
  quality_score: number;
  placement: ZebQuickAdPlacement;
  slot_index: number;
}

export interface ZebQuickAuctionWinner {
  productId: string;
  campaignId: string;
  sellerId: string;
  effectiveBid: number;
  qualityScore: number;
  adRank: number;
  clearingCpc: number;
  placement: ZebQuickAdPlacement;
}

export interface ZebQuickAuctionContext {
  placement: ZebQuickAdPlacement;
  searchQuery?: string;
  categoryGroup?: string;
  subcategory?: string;
  pincode?: string;
  now?: Date;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function tokenize(value: string): string[] {
  return normalizeToken(value)
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

/**
 * 6-Factor Organic Product Ranking Score (0–100 base + up to +12 New Listing Discovery Boost)
 *
 * Weights:
 *   1. Sales Velocity (7d + 30d)           : 30%
 *   2. Conversion Rate (Orders / Clicks)   : 20%
 *   3. Click-Through Rate (Clicks / Impr.) : 15%
 *   4. Price Competitiveness & MRP Value   : 15%
 *   5. Rating & Low Return Rate            : 12%
 *   6. Stock Depth & Hyperlocal Proximity  :  8%
 *   + 14-Day New Listing Discovery Boost   : +12 -> 0 (linear decay)
 */
export function computeZebQuickOrganicScore(
  product: ZebQuickProductLike,
  metrics?: Partial<ZebQuickRankingMetrics> | null,
  avgCategoryPrice?: number | null,
  nowMs: number = Date.now()
): number {
  const stock = Number(product.zeb_quick_stock ?? 0);
  if (product.is_active === false || stock <= 0) {
    return 0;
  }

  const orders7d = Math.max(0, Number(metrics?.orders_7d ?? 0));
  const orders30d = Math.max(orders7d, Number(metrics?.orders_30d ?? 0));
  const impressions14d = Math.max(0, Number(metrics?.impressions_14d ?? 0));
  const clicks14d = Math.max(0, Number(metrics?.clicks_14d ?? 0));
  const returnCount30d = Math.max(0, Number(metrics?.return_count_30d ?? 0));
  const avgRating = clamp(Number(metrics?.avg_rating ?? 4.4), 1, 5);

  // 1. Sales Velocity (30%) — logarithmic scaling favors sustained & surging demand
  const weightedVelocity = orders7d * 2.5 + orders30d * 0.5;
  const salesVelocityScore =
    weightedVelocity <= 0
      ? 10
      : clamp((Math.log1p(weightedVelocity) / Math.log1p(65)) * 100, 12, 100);

  // 2. Conversion Rate / CVR (20%) — Bayesian prior (6%) for low-click listings
  const cvr = clicks14d >= 5 ? orders30d / Math.max(1, clicks14d) : 0.06;
  const cvrScore = clamp((cvr / 0.25) * 100, 0, 100);

  // 3. Click-Through Rate / CTR (15%) — Bayesian prior (5%) for low-impression listings
  const ctr = impressions14d >= 20 ? clicks14d / Math.max(1, impressions14d) : 0.05;
  const ctrScore = clamp((ctr / 0.15) * 100, 0, 100);

  // 4. Price Value & Discount Competitiveness (15%)
  const price = Math.max(0, Number(product.zeb_quick_price ?? product.price ?? 0));
  const mrp = Math.max(price, Number(product.mrp ?? price));
  let priceRatioScore = 55;
  if (avgCategoryPrice && avgCategoryPrice > 0 && price > 0) {
    const competitivenessRatio = avgCategoryPrice / price; // > 1 means better price than avg
    priceRatioScore = clamp(25 + (competitivenessRatio - 0.5) * 60, 15, 85);
  }
  const discountPct = mrp > price && mrp > 0 ? ((mrp - price) / mrp) * 100 : 0;
  const discountBonus = clamp(discountPct * 0.35, 0, 15);
  const priceValueScore = clamp(priceRatioScore + discountBonus, 0, 100);

  // 5. Rating & Low Return Rate (12%)
  const ratingScore = ((avgRating - 1) / 4) * 100;
  const returnRate = orders30d >= 3 ? returnCount30d / orders30d : 0;
  const returnPenalty = clamp(returnRate * 120, 0, 50);
  const ratingHealthScore = clamp(ratingScore - returnPenalty, 0, 100);

  // 6. Stock Depth & Hyperlocal Proximity (8%)
  const stockScore = stock >= 25 ? 100 : clamp(35 + (stock / 25) * 65, 25, 100);
  const distKm =
    typeof product.distance_km === "number" && Number.isFinite(product.distance_km)
      ? Math.max(0, product.distance_km)
      : null;
  const proximityScore = distKm === null ? 75 : clamp(100 - (distKm / 17) * 70, 20, 100);
  const stockProximityScore = stockScore * 0.5 + proximityScore * 0.5;

  const baseScore =
    salesVelocityScore * 0.3 +
    cvrScore * 0.2 +
    ctrScore * 0.15 +
    priceValueScore * 0.15 +
    ratingHealthScore * 0.12 +
    stockProximityScore * 0.08;

  // 14-Day New Listing Discovery Boost (+12 on Day 0 decaying linearly to 0 on Day 14)
  let discoveryBoost = 0;
  const listedTimestamp = product.activated_at || product.created_at;
  if (listedTimestamp) {
    const listedMs = Date.parse(String(listedTimestamp));
    if (Number.isFinite(listedMs)) {
      const ageDays = (nowMs - listedMs) / 86_400_000;
      if (ageDays >= 0 && ageDays < 14) {
        discoveryBoost = ((14 - ageDays) / 14) * 12;
      }
    }
  }

  return round2(baseScore + discoveryBoost);
}

/**
 * Computes average selling price per category group so organic scoring can gauge price competitiveness.
 */
export function buildCategoryAveragePriceMap(products: ZebQuickProductLike[]): Map<string, number> {
  const acc = new Map<string, { sum: number; count: number }>();
  for (const p of products) {
    const price = Number(p.zeb_quick_price ?? p.price ?? 0);
    if (!Number.isFinite(price) || price <= 0) continue;
    const key = String(p.subcategory_slug || p.category_group || "__all__").toLowerCase();
    const cur = acc.get(key) || { sum: 0, count: 0 };
    cur.sum += price;
    cur.count += 1;
    acc.set(key, cur);
  }
  const result = new Map<string, number>();
  for (const [k, v] of acc.entries()) {
    if (v.count > 0) result.set(k, v.sum / v.count);
  }
  return result;
}

/**
 * Evaluates keyword / category targeting match and computes relevance bonus.
 */
function evaluateTargetingMatch(
  campaign: ZebQuickAdCampaignRecord,
  product: ZebQuickProductLike,
  context: ZebQuickAuctionContext
): { matched: boolean; relevanceBonus: number } {
  const placement = context.placement;
  const campType = String(campaign.campaign_type || "").toUpperCase();

  if (campType !== placement) {
    return { matched: false, relevanceBonus: 0 };
  }

  // Optional pincode targeting filter
  const targetPins = Array.isArray(campaign.target_pincodes)
    ? campaign.target_pincodes.map((p) => String(p).replace(/\D/g, "").slice(0, 6)).filter(Boolean)
    : [];
  if (targetPins.length > 0 && context.pincode) {
    const cleanPin = context.pincode.replace(/\D/g, "").slice(0, 6);
    if (cleanPin.length === 6 && !targetPins.includes(cleanPin)) {
      return { matched: false, relevanceBonus: 0 };
    }
  }

  if (placement === "SEARCH_PLA") {
    const rawQuery = (context.searchQuery || "").trim();
    if (!rawQuery) {
      return { matched: false, relevanceBonus: 0 };
    }
    const normQuery = normalizeToken(rawQuery);
    const queryTokens = tokenize(rawQuery);
    const keywords = Array.isArray(campaign.target_keywords)
      ? campaign.target_keywords.map((k) => normalizeToken(String(k))).filter(Boolean)
      : [];

    if (keywords.length > 0) {
      let exactHit = false;
      let partialHit = false;
      for (const kw of keywords) {
        if (kw === normQuery || normQuery.includes(kw) || kw.includes(normQuery)) {
          exactHit = true;
          break;
        }
        const kwTokens = tokenize(kw);
        if (kwTokens.some((t) => queryTokens.includes(t))) {
          partialHit = true;
        }
      }
      if (!exactHit && !partialHit) {
        return { matched: false, relevanceBonus: 0 };
      }
      return { matched: true, relevanceBonus: exactHit ? 0.22 : 0.1 };
    }

    // Broad match fallback if seller left keywords blank: match against product title or category
    const prodText = normalizeToken(
      `${product.title || ""} ${product.category_group || ""} ${product.subcategory_slug || ""}`
    );
    const matchesProduct =
      prodText.includes(normQuery) || queryTokens.some((t) => prodText.includes(t));
    if (!matchesProduct) {
      return { matched: false, relevanceBonus: 0 };
    }
    return { matched: true, relevanceBonus: 0.08 };
  }

  if (placement === "CATEGORY_SHELF") {
    const targetCats = Array.isArray(campaign.target_categories)
      ? campaign.target_categories.map((c) => normalizeToken(String(c))).filter(Boolean)
      : [];
    const activeCat = normalizeToken(context.categoryGroup || "");
    const activeSub = normalizeToken(context.subcategory || "");
    if (targetCats.length > 0) {
      const catHit = targetCats.some(
        (tc) =>
          (activeCat && (tc === activeCat || activeCat.includes(tc) || tc.includes(activeCat))) ||
          (activeSub && (tc === activeSub || activeSub.includes(tc) || tc.includes(activeSub)))
      );
      if (!catHit) {
        return { matched: false, relevanceBonus: 0 };
      }
      return { matched: true, relevanceBonus: 0.16 };
    }
    return { matched: true, relevanceBonus: 0.08 };
  }

  // HOME_SPOTLIGHT
  return { matched: true, relevanceBonus: 0.1 };
}

/**
 * Computes Ad Quality Score (0.50 to 2.00) from CTR, CVR, Rating, and Relevance.
 */
export function computeAdQualityScore(
  product: ZebQuickProductLike,
  link: ZebQuickAdCampaignProductRecord,
  metrics: Partial<ZebQuickRankingMetrics> | null | undefined,
  relevanceBonus: number
): number {
  let score = 1.0;

  // Prefer campaign-product click/impression metrics when statistically meaningful, else organic 14d metrics
  const linkImpr = Math.max(0, Number(link.impressions_count ?? 0));
  const linkClicks = Math.max(0, Number(link.clicks_count ?? 0));
  const linkOrders = Math.max(0, Number(link.attributed_orders ?? 0));

  const impr = linkImpr >= 20 ? linkImpr : Math.max(0, Number(metrics?.impressions_14d ?? 0));
  const clicks = linkImpr >= 20 ? linkClicks : Math.max(0, Number(metrics?.clicks_14d ?? 0));
  const orders = linkClicks >= 5 ? linkOrders : Math.max(0, Number(metrics?.orders_30d ?? 0));

  if (impr >= 20) {
    const ctr = clicks / Math.max(1, impr);
    // 5% CTR = neutral; >12% = +0.35; <1.5% = -0.20
    score += clamp((ctr - 0.05) * 4.5, -0.2, 0.35);
  }

  if (clicks >= 5) {
    const cvr = orders / Math.max(1, clicks);
    // 6% CVR = neutral; >20% = +0.35; <2% = -0.15
    score += clamp((cvr - 0.06) * 2.5, -0.15, 0.35);
  }

  const avgRating = clamp(Number(metrics?.avg_rating ?? 4.4), 1, 5);
  if (avgRating >= 4.5) score += 0.1;
  else if (avgRating < 3.5) score -= 0.15;

  score += relevanceBonus;

  return Math.round(clamp(score, 0.5, 2.0) * 1000) / 1000;
}

/**
 * Real-Time Second-Price CPC Ad Auction for ZebQuick.
 *
 * - Enforces Stock-Aware Auto-Pause (stock <= 0 strictly excluded)
 * - Enforces Prepaid Wallet Balance, Daily Budget Cap & Total Budget Cap
 * - Supports both MANUAL_CPC and SMART_AUTO_BID
 * - Ranks by AdRank = EffectiveBid * QualityScore
 * - Second-Price Clearing CPC = min(OwnBid, max(FloorCPC, RunnerUpAdRank / OwnQualityScore + 0.10))
 */
export function runZebQuickAdAuction(params: {
  products: ZebQuickProductLike[];
  campaigns: ZebQuickAdCampaignRecord[];
  campaignProducts: ZebQuickAdCampaignProductRecord[];
  walletBalances: Map<string, number>;
  metricsMap?: Map<string, ZebQuickRankingMetrics>;
  settings?: Partial<ZebQuickAdSettings> | null;
  context: ZebQuickAuctionContext;
}): ZebQuickAuctionWinner[] {
  const settings: ZebQuickAdSettings = {
    ...DEFAULT_ZEB_QUICK_AD_SETTINGS,
    ...(params.settings || {}),
  };

  if (!settings.ads_enabled) return [];

  const floorCpc = Math.max(1, Number(settings.min_cpc_inr || 3));
  const maxCpcCap = Math.max(floorCpc, Number(settings.max_cpc_inr || 50));
  const maxWinners = Math.max(0, Number(settings.max_sponsored_per_feed || 4));
  if (maxWinners === 0) return [];

  const now = params.context.now ?? new Date();
  const nowMs = now.getTime();
  const todayStr = now.toISOString().slice(0, 10);

  const productMap = new Map<string, ZebQuickProductLike>();
  for (const p of params.products) {
    if (p && p.id) productMap.set(String(p.id), p);
  }

  const campaignMap = new Map<string, ZebQuickAdCampaignRecord>();
  for (const c of params.campaigns) {
    if (c && c.id) campaignMap.set(String(c.id), c);
  }

  interface Candidate {
    productId: string;
    campaignId: string;
    sellerId: string;
    effectiveBid: number;
    qualityScore: number;
    adRank: number;
    maxPayable: number;
  }

  const bestPerProduct = new Map<string, Candidate>();

  for (const link of params.campaignProducts) {
    if (!link || link.is_active === false) continue;

    const product = productMap.get(String(link.zeb_quick_product_id));
    if (!product) continue;

    // Stock-Aware Auto-Pause: never bid or serve an out-of-stock / inactive product
    const stock = Number(product.zeb_quick_stock ?? 0);
    if (product.is_active === false || stock <= 0) continue;

    const campaign = campaignMap.get(String(link.campaign_id));
    if (!campaign || String(campaign.status).toUpperCase() !== "ACTIVE") continue;

    // Campaign active schedule check
    if (campaign.starts_at) {
      const startMs = Date.parse(String(campaign.starts_at));
      if (Number.isFinite(startMs) && startMs > nowMs) continue;
    }
    if (campaign.ends_at) {
      const endMs = Date.parse(String(campaign.ends_at));
      if (Number.isFinite(endMs) && endMs < nowMs) continue;
    }

    // Placement, keyword, category & pincode targeting
    const targeting = evaluateTargetingMatch(campaign, product, params.context);
    if (!targeting.matched) continue;

    // Budget & Prepaid Wallet Guards
    const sellerId = String(campaign.seller_id);
    const walletBalance = Math.max(0, Number(params.walletBalances.get(sellerId) ?? 0));
    if (walletBalance < floorCpc) continue;

    const campSpendDate = campaign.today_spend_date
      ? String(campaign.today_spend_date).slice(0, 10)
      : todayStr;
    const todaySpend = campSpendDate < todayStr ? 0 : Math.max(0, Number(campaign.today_spend_inr ?? 0));
    const remainingDaily = Math.max(0, Number(campaign.daily_budget_inr ?? 0) - todaySpend);
    const remainingTotal = Math.max(
      0,
      Number(campaign.total_budget_inr ?? 0) - Math.max(0, Number(campaign.total_spend_inr ?? 0))
    );

    const maxPayable = Math.min(walletBalance, remainingDaily, remainingTotal);
    if (maxPayable < floorCpc) continue;

    const metrics = params.metricsMap?.get(String(product.id));
    const qualityScore = computeAdQualityScore(product, link, metrics, targeting.relevanceBonus);

    const rawBid =
      link.custom_cpc_inr != null && Number(link.custom_cpc_inr) > 0
        ? Number(link.custom_cpc_inr)
        : Number(campaign.max_cpc_inr ?? floorCpc);

    const upperBid = clamp(Math.min(rawBid, maxCpcCap, maxPayable), floorCpc, maxCpcCap);

    let effectiveBid = upperBid;
    if (String(campaign.bid_strategy).toUpperCase() === "SMART_AUTO_BID") {
      // Auto-bid dynamically balances budget pacing + quality score within [floorCpc, upperBid]
      const dailyBudget = Math.max(1, Number(campaign.daily_budget_inr || 1));
      const pacingRatio = clamp(remainingDaily / dailyBudget, 0.2, 1.0);
      const qualityFactor = clamp((qualityScore - 0.5) / 1.5, 0, 1); // 0..1
      const smartWeight = clamp(0.45 + 0.35 * qualityFactor + 0.15 * pacingRatio, 0.45, 0.95);
      effectiveBid = clamp(floorCpc + (upperBid - floorCpc) * smartWeight, floorCpc, upperBid);
    }

    effectiveBid = round2(effectiveBid);
    const adRank = Math.round(effectiveBid * qualityScore * 1000) / 1000;

    const candidate: Candidate = {
      productId: String(product.id),
      campaignId: String(campaign.id),
      sellerId,
      effectiveBid,
      qualityScore,
      adRank,
      maxPayable,
    };

    const existing = bestPerProduct.get(candidate.productId);
    if (!existing || candidate.adRank > existing.adRank) {
      bestPerProduct.set(candidate.productId, candidate);
    }
  }

  const ranked = Array.from(bestPerProduct.values()).sort(
    (a, b) =>
      b.adRank - a.adRank ||
      b.qualityScore - a.qualityScore ||
      b.effectiveBid - a.effectiveBid ||
      a.productId.localeCompare(b.productId)
  );

  const winners: ZebQuickAuctionWinner[] = [];
  const sliceCount = Math.min(maxWinners, ranked.length);

  for (let i = 0; i < sliceCount; i++) {
    const current = ranked[i];
    const runnerUp = ranked[i + 1];

    let clearingCpc = floorCpc;
    if (runnerUp) {
      const neededToBeat = runnerUp.adRank / Math.max(0.5, current.qualityScore) + 0.1;
      clearingCpc = clamp(neededToBeat, floorCpc, Math.min(current.effectiveBid, current.maxPayable));
    }

    winners.push({
      productId: current.productId,
      campaignId: current.campaignId,
      sellerId: current.sellerId,
      effectiveBid: current.effectiveBid,
      qualityScore: current.qualityScore,
      adRank: current.adRank,
      clearingCpc: round2(clearingCpc),
      placement: params.context.placement,
    });
  }

  return winners;
}

/**
 * Merges sponsored auction winners cleanly into the organic product feed:
 *   - Injects winners at Slot #1 (index 0), Slot #2 (index 1), and then every `interval` organic slots
 *   - Zero duplicate product IDs in the final feed
 *   - Attaches `is_sponsored` + `ad_meta` metadata for subtle "Ad" badge & click billing
 */
export function mergeSponsoredAndOrganicFeed<T extends ZebQuickProductLike>(
  organicSorted: T[],
  winners: ZebQuickAuctionWinner[],
  maxSponsored: number = 4,
  interval: number = 6
): Array<T & { is_sponsored: boolean; ad_meta: ZebQuickAdMeta | null }> {
  const safeMax = Math.max(0, maxSponsored);
  const safeInterval = Math.max(2, interval);

  const productById = new Map<string, T>();
  for (const p of organicSorted) {
    productById.set(String(p.id), p);
  }

  const activeWinners: ZebQuickAuctionWinner[] = [];
  const sponsoredIds = new Set<string>();
  for (const w of winners) {
    if (activeWinners.length >= safeMax) break;
    if (!productById.has(w.productId) || sponsoredIds.has(w.productId)) continue;
    sponsoredIds.add(w.productId);
    activeWinners.push(w);
  }

  const organicQueue = organicSorted.filter((p) => !sponsoredIds.has(String(p.id)));

  if (activeWinners.length === 0) {
    return organicSorted.map((p) => ({
      ...p,
      is_sponsored: false,
      ad_meta: null,
    }));
  }

  // Target injection positions: 0, 1, 1 + interval, 1 + 2*interval, ...
  const targetSlots = new Set<number>();
  for (let i = 0; i < activeWinners.length; i++) {
    if (i === 0) targetSlots.add(0);
    else if (i === 1) targetSlots.add(1);
    else targetSlots.add(1 + (i - 1) * safeInterval);
  }

  const result: Array<T & { is_sponsored: boolean; ad_meta: ZebQuickAdMeta | null }> = [];
  let winnerIdx = 0;
  let organicIdx = 0;

  while (winnerIdx < activeWinners.length || organicIdx < organicQueue.length) {
    const pos = result.length;
    if (winnerIdx < activeWinners.length && (targetSlots.has(pos) || organicIdx >= organicQueue.length)) {
      const w = activeWinners[winnerIdx++];
      const prod = productById.get(w.productId)!;
      result.push({
        ...prod,
        is_sponsored: true,
        ad_meta: {
          campaign_id: w.campaignId,
          clearing_cpc: w.clearingCpc,
          ad_rank: w.adRank,
          quality_score: w.qualityScore,
          placement: w.placement,
          slot_index: pos,
        },
      });
    } else if (organicIdx < organicQueue.length) {
      const prod = organicQueue[organicIdx++];
      result.push({
        ...prod,
        is_sponsored: false,
        ad_meta: null,
      });
    }
  }

  return result;
}
