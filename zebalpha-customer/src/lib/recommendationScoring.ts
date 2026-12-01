import { Product, SmartBadgeType } from "@/lib/types";
import { getProductDisplayPricing } from "@/lib/productPricing";
import { detectProductFamily } from "@/lib/similarProducts";

export type { SmartBadgeType };

export type RecommendationEventType =
  | "product_viewed"
  | "product_searched"
  | "category_viewed"
  | "wishlist_added"
  | "cart_added"
  | "cart_removed"
  | "product_purchased"
  | "recommendation_clicked";

export type RecommendationPlatform = "android" | "website";

export type RecommendationSurface =
  | "suggested_for_you"
  | "recently_viewed"
  | "similar_products"
  | "trending"
  | "recommended_page"
  | "still_looking_rail"
  | "personalized_feed"
  | "pdp_more_for_you";

export type RecommendationStrategy =
  | "search_intent"
  | "browsing_affinity"
  | "purchase_cross_sell"
  | "category_affinity"
  | "wishlist_cart"
  | "product_similarity"
  | "co_purchased"
  | "fresh_arrival"
  | "trending_fallback";

export interface SellerStatusRecord {
  id: string;
  status?: string | null;
  account_status?: string | null;
  is_suspended?: boolean | null;
  is_deleted?: boolean | null;
}

export interface ProductReviewSummary {
  avg: number;
  count: number;
  fiveStar?: number;
}

export interface PopularitySignal {
  orderCount: number;
  eventScore: number;
}

export interface BehavioralEventRecord {
  user_id?: string | null;
  session_id?: string | null;
  product_id?: string | null;
  category_id?: string | null;
  event_type: RecommendationEventType | string;
  platform?: RecommendationPlatform | string | null;
  search_query?: string | null;
  metadata?: Record<string, unknown> | null;
  created_at: string;
}

export interface RecommendedProductCard extends Product {
  discount_percentage?: number;
  rating?: number;
  review_count?: number;
  five_star_count?: number;
  color_count?: number;
  is_bestseller: boolean;
  badge_label?: string;
  smart_badge?: SmartBadgeType;
  thumbnail_url: string;
  recommendation_strategy: RecommendationStrategy;
  recommendation_score: number;
}

export interface StillLookingCluster {
  id: string;
  title: string;
  subtitle: string;
  image_url: string;
  href: string;
  item_count: number;
  score: number;
}

export interface CatalogBadgeContext {
  bucketMinPrice: Map<string, number>;
  bucketCounts: Map<string, number>;
  inDemandEventThreshold: number;
  nowMs: number;
}

export interface RecommendationRankingResult {
  items: RecommendedProductCard[];
  dominantStrategy: RecommendationStrategy;
  hasPersonalizationSignals: boolean;
  totalEligible: number;
}

const INACTIVE_PRODUCT_STATUSES = new Set([
  "BLOCKED",
  "DELETED",
  "ARCHIVED",
  "OUT_OF_STOCK",
  "COMING_SOON",
  "INACTIVE",
  "SUSPENDED",
  "DRAFT",
  "REJECTED",
]);

const DISALLOWED_APPROVAL_STATUSES = new Set([
  "rejected",
  "pending",
  "suspended",
  "suspended_by_merchant_admin",
  "blocked",
  "deleted",
  "draft",
]);

const COMPLEMENTARY_FAMILIES: Record<string, string[]> = {
  tshirts: ["footwear", "bags", "tshirts"],
  kurtis: ["sarees", "footwear", "bags", "kurtis"],
  sarees: ["kurtis", "footwear", "bags", "sarees"],
  footwear: ["tshirts", "bags", "kurtis"],
  bags: ["tshirts", "kurtis", "sarees", "footwear"],
};

/**
 * Resolves the best display image URL for a real catalog product.
 */
export function resolveProductImage(product: Partial<Product>): string {
  if (typeof product.image_url === "string" && product.image_url.trim().length > 0) {
    return product.image_url.trim();
  }
  if (Array.isArray(product.images)) {
    const first = product.images.find((u) => typeof u === "string" && u.trim().length > 0);
    if (first) return first.trim();
  }
  return "";
}

/**
 * Computes effective available inventory considering product variants when defined.
 */
export function getAvailableStock(product: Product): number {
  const pkgList = Array.isArray(product.packages) ? product.packages : [];
  if (pkgList.length > 0) {
    let totalPkgStock = 0;
    let hasExplicitPkgStock = false;
    for (const pkg of pkgList) {
      if (pkg && pkg.stock !== undefined && pkg.stock !== null && !isNaN(Number(pkg.stock))) {
        hasExplicitPkgStock = true;
        totalPkgStock += Math.max(0, Number(pkg.stock));
      }
    }
    if (hasExplicitPkgStock) {
      return Math.max(totalPkgStock, Number(product.stock ?? 0));
    }
  }
  const rawBase = product.stock ?? (product as Product & { stock_count?: number }).stock_count;
  // When slimmed catalog queries omit `packages` JSON and top-level `stock` is null/undefined,
  // treat non-OUT_OF_STOCK active listings as available; explicit stock <= 0 remains excluded.
  if (rawBase === null || rawBase === undefined) {
    const statusUpper = String(product.status || "").trim().toUpperCase();
    return statusUpper === "OUT_OF_STOCK" ? 0 : 1;
  }
  return Number.isFinite(Number(rawBase)) ? Math.max(0, Number(rawBase)) : 0;
}

/**
 * Enforces business rules: ONLY real, approved, active, in-stock products with active sellers
 * and valid images/prices may ever enter recommendations.
 */
export function isProductEligibleForRecommendation(
  product: Product | null | undefined,
  sellerMap?: Map<string, SellerStatusRecord>
): boolean {
  if (!product || !product.id || !product.name || !String(product.name).trim()) {
    return false;
  }

  // Must have real valid price and image
  const pricing = getProductDisplayPricing(product);
  if (!Number.isFinite(pricing.price) || pricing.price <= 0) {
    return false;
  }
  if (!resolveProductImage(product)) {
    return false;
  }

  // Listing lifecycle & approval checks
  if (product.is_active === false) return false;
  if (product.is_approved === false) return false;

  const approvalRaw = (product.approval_status || "").toString().trim().toLowerCase();
  if (approvalRaw && DISALLOWED_APPROVAL_STATUSES.has(approvalRaw)) {
    return false;
  }
  if (approvalRaw && approvalRaw !== "approved") {
    return false;
  }

  const statusUpper = (product.status || "").toString().trim().toUpperCase();
  if (statusUpper && INACTIVE_PRODUCT_STATUSES.has(statusUpper)) {
    return false;
  }

  // Must have valid purchasable inventory
  if (getAvailableStock(product) <= 0) {
    return false;
  }

  // Verify seller listing health if seller table record exists
  if (sellerMap && product.seller_id) {
    const seller = sellerMap.get(String(product.seller_id));
    if (seller) {
      if (seller.is_suspended === true || seller.is_deleted === true) {
        return false;
      }
      const sellerStatus = (seller.status || "").toLowerCase();
      if (["suspended", "rejected", "deleted", "blocked", "inactive"].includes(sellerStatus)) {
        return false;
      }
      const accStatus = (seller.account_status || "").toLowerCase();
      if (["suspended", "deleted", "blocked", "inactive"].includes(accStatus)) {
        return false;
      }
    }
  }

  return true;
}

function resolveProductBucketKey(product: Product): string {
  if (product.category_id) return `cat:${String(product.category_id)}`;
  const fam = detectProductFamily(product).family;
  return `fam:${fam}`;
}

export function buildCatalogBadgeContext(
  catalog: Product[],
  popularityMap?: Map<string, PopularitySignal>,
  nowMs = Date.now()
): CatalogBadgeContext {
  const bucketMinPrice = new Map<string, number>();
  const bucketCounts = new Map<string, number>();
  const eventScores: number[] = [];

  for (const prod of catalog) {
    const pricing = getProductDisplayPricing(prod);
    if (pricing.price > 0) {
      const bucket = resolveProductBucketKey(prod);
      bucketCounts.set(bucket, (bucketCounts.get(bucket) || 0) + 1);
      const prevMin = bucketMinPrice.get(bucket);
      if (prevMin === undefined || pricing.price < prevMin) {
        bucketMinPrice.set(bucket, pricing.price);
      }
    }
    const pop = popularityMap?.get(String(prod.id));
    if (pop && pop.eventScore > 0) {
      eventScores.push(pop.eventScore);
    }
  }

  let inDemandEventThreshold = 4;
  if (eventScores.length >= 4) {
    const sorted = [...eventScores].sort((a, b) => a - b);
    const p80 = sorted[Math.floor(sorted.length * 0.8)];
    inDemandEventThreshold = Math.max(3, p80);
  }

  return {
    bucketMinPrice,
    bucketCounts,
    inDemandEventThreshold,
    nowMs,
  };
}

/**
 * Resolves a 100% honest, real-data Smart Badge for Flipkart-grade discovery cards.
 */
export function resolveProductSmartBadge(
  product: Product,
  options?: {
    reviewSummary?: ProductReviewSummary;
    popularity?: PopularitySignal;
    badgeContext?: CatalogBadgeContext;
    isBoughtTogether?: boolean;
  }
): SmartBadgeType | undefined {
  if (options?.isBoughtTogether) {
    return "Bought Together";
  }

  const pricing = getProductDisplayPricing(product);
  const rev = options?.reviewSummary;
  const pop = options?.popularity;
  const ctx = options?.badgeContext;
  const nowMs = ctx?.nowMs ?? Date.now();

  const orderCount = pop?.orderCount ?? 0;
  const eventScore = pop?.eventScore ?? 0;
  const hasStrongReviews = Boolean(rev && rev.count >= 3 && rev.avg >= 4.2);

  if (orderCount >= 2 || hasStrongReviews) {
    return "Bestseller";
  }

  if (eventScore >= (ctx?.inDemandEventThreshold ?? 4)) {
    return "In Demand";
  }

  if (ctx && pricing.price > 0) {
    const bucket = resolveProductBucketKey(product);
    const minPrice = ctx.bucketMinPrice.get(bucket);
    const count = ctx.bucketCounts.get(bucket) || 0;
    if (count >= 2 && minPrice !== undefined && pricing.price <= minPrice) {
      return "Lowest Price";
    }
  }
  if (pricing.hasDiscount && pricing.discountPercent >= 55) {
    return "Lowest Price";
  }

  if (product.created_at) {
    const createdMs = new Date(product.created_at).getTime();
    if (Number.isFinite(createdMs) && nowMs - createdMs <= 14 * 86_400_000) {
      return "New Arrival";
    }
  }

  if (pricing.hasDiscount && pricing.discountPercent >= 40) {
    return "Hot Deal";
  }

  return undefined;
}

/**
 * Formats an eligible Product into a strict storefront recommendation card payload.
 * Never fabricates MRP, discount percentages, ratings, or review counts.
 */
export function formatRecommendedProduct(
  product: Product,
  strategy: RecommendationStrategy,
  score: number,
  reviewMap?: Map<string, ProductReviewSummary>,
  popularityMap?: Map<string, PopularitySignal>,
  badgeContext?: CatalogBadgeContext,
  overrideBadge?: SmartBadgeType
): RecommendedProductCard {
  const pricing = getProductDisplayPricing(product);
  const reviewSummary = reviewMap?.get(String(product.id));
  const popularity = popularityMap?.get(String(product.id));

  const hasValidReview = Boolean(reviewSummary && reviewSummary.count > 0 && reviewSummary.avg > 0);
  const rating = hasValidReview ? reviewSummary!.avg : undefined;
  const reviewCount = hasValidReview ? reviewSummary!.count : undefined;

  const orderCount = popularity?.orderCount ?? 0;
  const isBestseller =
    orderCount >= 2 ||
    Boolean(rating && reviewCount && rating >= 4.2 && reviewCount >= 3);

  const smartBadge =
    overrideBadge ||
    resolveProductSmartBadge(product, {
      reviewSummary,
      popularity,
      badgeContext,
    });

  return {
    ...product,
    price: pricing.price,
    mrp: pricing.hasDiscount ? pricing.mrp : undefined,
    discount_percentage: pricing.hasDiscount ? pricing.discountPercent : undefined,
    rating,
    review_count: reviewCount,
    five_star_count: hasValidReview ? reviewSummary!.fiveStar ?? 0 : product.five_star_count,
    color_count: product.color_count,
    is_bestseller: isBestseller,
    badge_label: smartBadge,
    smart_badge: smartBadge,
    thumbnail_url: resolveProductImage(product),
    recommendation_strategy: strategy,
    recommendation_score: Number(score.toFixed(2)),
  };
}

function buildSearchableText(product: Product): string {
  const specs = product.specifications ? JSON.stringify(product.specifications) : "";
  return [
    product.name,
    product.brand,
    product.category,
    product.category_name,
    product.collection,
    product.description,
    specs,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function extractTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function recencyWeight(createdAt: string | undefined, nowMs: number, halfLifeHours = 72): number {
  if (!createdAt) return 0.5;
  const ts = new Date(createdAt).getTime();
  if (!Number.isFinite(ts)) return 0.5;
  const ageHours = Math.max(0, (nowMs - ts) / 3_600_000);
  return Math.max(0.15, Math.exp(-ageHours / halfLifeHours));
}

function getSpecValue(product: Product, key: string): string {
  const val = (product.specifications as Record<string, unknown> | undefined)?.[key];
  return typeof val === "string" ? val.trim().toLowerCase() : "";
}

/**
 * Deterministic multi-strategy personalized recommendation ranker.
 * Implements Search-based, Browsing-based, Purchase-based, Category-based,
 * Product Similarity, and Popularity fallback over real eligible products only.
 */
export function scoreAndRankRecommendations(params: {
  catalog: Product[];
  events: BehavioralEventRecord[];
  purchasedProductIds: Set<string>;
  purchasedCategoryIds: Set<string>;
  wishlistProductIds: Set<string>;
  cartProductIds: Set<string>;
  reviewMap?: Map<string, ProductReviewSummary>;
  popularityMap?: Map<string, PopularitySignal>;
  excludeProductIds?: Set<string>;
  nowMs?: number;
}): RecommendationRankingResult {
  const {
    catalog,
    events,
    purchasedProductIds,
    purchasedCategoryIds,
    wishlistProductIds,
    cartProductIds,
    reviewMap,
    popularityMap,
    excludeProductIds,
    nowMs = Date.now(),
  } = params;

  if (!catalog || catalog.length === 0) {
    return {
      items: [],
      dominantStrategy: "trending_fallback",
      hasPersonalizationSignals: false,
      totalEligible: 0,
    };
  }

  const productById = new Map<string, Product>();
  const taxonomyById = new Map<string, ReturnType<typeof detectProductFamily>>();
  const textById = new Map<string, string>();

  for (const prod of catalog) {
    const id = String(prod.id);
    productById.set(id, prod);
    taxonomyById.set(id, detectProductFamily(prod));
    textById.set(id, buildSearchableText(prod));
  }

  // Aggregate customer behavioral profile
  const searchTerms: Array<{ query: string; tokens: string[]; family: string; weight: number }> = [];
  const categoryAffinity = new Map<string, number>();
  const familyAffinity = new Map<string, number>();
  const brandAffinity = new Map<string, number>();
  const attributeTokens = new Map<string, number>();
  const viewCounts = new Map<string, number>();
  const cartRemovedIds = new Set<string>();
  const positiveSeedPrices: number[] = [];
  const seedProductIds = new Set<string>();

  const EVENT_WEIGHTS: Record<string, number> = {
    product_viewed: 12,
    recommendation_clicked: 14,
    category_viewed: 16,
    product_searched: 24,
    wishlist_added: 28,
    cart_added: 32,
    product_purchased: 22,
    cart_removed: -18,
  };

  let totalPersonalSignalWeight = 0;

  for (const ev of events) {
    const decay = recencyWeight(ev.created_at, nowMs);
    const baseWeight = EVENT_WEIGHTS[ev.event_type] ?? 8;
    const weight = baseWeight * decay;
    const pid = ev.product_id ? String(ev.product_id) : "";
    const prod = pid ? productById.get(pid) : undefined;

    if (ev.event_type === "product_searched" && ev.search_query) {
      const q = ev.search_query.trim().toLowerCase();
      if (q.length >= 2) {
        const pseudo = { id: "q", name: q, price: 0 } as Product;
        const tax = detectProductFamily(pseudo);
        searchTerms.push({
          query: q,
          tokens: extractTokens(q),
          family: tax.family,
          weight: Math.abs(weight),
        });
        if (tax.family && tax.family !== "general") {
          familyAffinity.set(tax.family, (familyAffinity.get(tax.family) || 0) + Math.abs(weight) * 0.9);
        }
        totalPersonalSignalWeight += Math.abs(weight);
      }
      continue;
    }

    if (ev.event_type === "cart_removed" && pid) {
      cartRemovedIds.add(pid);
      continue;
    }

    const catId = ev.category_id ? String(ev.category_id) : prod?.category_id ? String(prod.category_id) : "";
    if (catId && weight > 0) {
      categoryAffinity.set(catId, (categoryAffinity.get(catId) || 0) + weight);
      totalPersonalSignalWeight += weight;
    }

    if (prod) {
      seedProductIds.add(pid);
      if (ev.event_type === "product_viewed") {
        viewCounts.set(pid, (viewCounts.get(pid) || 0) + 1);
      }
      if (prod.price > 0) positiveSeedPrices.push(Number(prod.price));

      const tax = taxonomyById.get(pid);
      if (tax && tax.family !== "general" && weight > 0) {
        familyAffinity.set(tax.family, (familyAffinity.get(tax.family) || 0) + weight);
      }
      if (prod.brand && weight > 0) {
        const b = prod.brand.trim().toLowerCase();
        brandAffinity.set(b, (brandAffinity.get(b) || 0) + weight);
      }
      for (const specKey of ["fabric", "material", "fit", "fit_type", "pattern", "product_type", "sub_category", "tags"]) {
        const specVal = getSpecValue(prod, specKey);
        if (specVal && weight > 0) {
          for (const tok of extractTokens(specVal)) {
            attributeTokens.set(tok, (attributeTokens.get(tok) || 0) + weight * 0.35);
          }
        }
      }
      totalPersonalSignalWeight += Math.max(0, weight);
    }
  }

  // Fold persisted wishlist, active cart & historical orders into profile
  for (const wId of wishlistProductIds) {
    const p = productById.get(wId);
    if (!p) continue;
    seedProductIds.add(wId);
    if (p.price > 0) positiveSeedPrices.push(Number(p.price));
    if (p.category_id) {
      categoryAffinity.set(String(p.category_id), (categoryAffinity.get(String(p.category_id)) || 0) + 22);
    }
    const fam = taxonomyById.get(wId)?.family;
    if (fam && fam !== "general") familyAffinity.set(fam, (familyAffinity.get(fam) || 0) + 22);
    totalPersonalSignalWeight += 22;
  }

  for (const cId of cartProductIds) {
    const p = productById.get(cId);
    if (!p) continue;
    seedProductIds.add(cId);
    if (p.price > 0) positiveSeedPrices.push(Number(p.price));
    if (p.category_id) {
      categoryAffinity.set(String(p.category_id), (categoryAffinity.get(String(p.category_id)) || 0) + 26);
    }
    const fam = taxonomyById.get(cId)?.family;
    if (fam && fam !== "general") familyAffinity.set(fam, (familyAffinity.get(fam) || 0) + 26);
    totalPersonalSignalWeight += 26;
  }

  for (const pCatId of purchasedCategoryIds) {
    categoryAffinity.set(pCatId, (categoryAffinity.get(pCatId) || 0) + 18);
    totalPersonalSignalWeight += 18;
  }

  // Derive complementary families from purchased products
  const complementaryFamilyBoost = new Map<string, number>();
  for (const pId of purchasedProductIds) {
    const fam = taxonomyById.get(pId)?.family;
    if (fam && COMPLEMENTARY_FAMILIES[fam]) {
      for (const compFam of COMPLEMENTARY_FAMILIES[fam]) {
        complementaryFamilyBoost.set(compFam, (complementaryFamilyBoost.get(compFam) || 0) + 34);
      }
    }
  }

  // Median preferred price band
  let targetMedianPrice = 0;
  if (positiveSeedPrices.length > 0) {
    const sortedPrices = [...positiveSeedPrices].sort((a, b) => a - b);
    targetMedianPrice = sortedPrices[Math.floor(sortedPrices.length / 2)];
  }

  // Even 1 recent product view, search, wishlist, or cart action activates personalized ranking
  const hasPersonalizationSignals =
    totalPersonalSignalWeight >= 1 ||
    searchTerms.length > 0 ||
    events.length > 0 ||
    wishlistProductIds.size > 0 ||
    cartProductIds.size > 0;
  const strategyTotals: Record<RecommendationStrategy, number> = {
    search_intent: 0,
    browsing_affinity: 0,
    purchase_cross_sell: 0,
    category_affinity: 0,
    wishlist_cart: 0,
    product_similarity: 0,
    co_purchased: 0,
    fresh_arrival: 0,
    trending_fallback: 0,
  };

  interface ScoredCandidate {
    product: Product;
    score: number;
    strategy: RecommendationStrategy;
  }

  const scored: ScoredCandidate[] = [];
  const seenNames = new Set<string>();

  for (const prod of catalog) {
    const id = String(prod.id);
    if (excludeProductIds?.has(id)) continue;

    // Avoid duplicate clone titles in same carousel
    const normalizedNameKey = `${prod.name.trim().toLowerCase()}::${(prod.brand || "").trim().toLowerCase()}`;
    if (seenNames.has(normalizedNameKey)) continue;
    seenNames.add(normalizedNameKey);

    const tax = taxonomyById.get(id)!;
    const text = textById.get(id)!;

    let searchScore = 0;
    let browsingScore = 0;
    let purchaseScore = 0;
    let categoryScore = 0;
    let wishlistCartScore = 0;
    let similarityScore = 0;

    // A. Search-Based Strategy
    const titleAndCategory = `${prod.name || ""} ${prod.category_name || ""} ${prod.category || ""}`.toLowerCase();
    for (const s of searchTerms) {
      if (text.includes(s.query)) {
        const titleBonus = titleAndCategory.includes(s.query) ? 18 : 0;
        searchScore += Math.min(90, s.weight * 2.6 + titleBonus);
      } else {
        let tokenMatches = 0;
        for (const tok of s.tokens) {
          if (text.includes(tok)) tokenMatches += 1;
        }
        if (tokenMatches > 0) {
          const titleTokenBonus = s.tokens.some((tok) => titleAndCategory.includes(tok)) ? 10 : 0;
          searchScore += Math.min(70, (tokenMatches / Math.max(1, s.tokens.length)) * s.weight * 2.0 + titleTokenBonus);
        }
      }
      if (s.family !== "general" && tax.family === s.family) {
        searchScore += Math.min(45, s.weight * 1.4);
      }
    }

    // B. Browsing & Engagement Affinity Strategy
    if (tax.family !== "general" && familyAffinity.has(tax.family)) {
      browsingScore += Math.min(55, (familyAffinity.get(tax.family) || 0) * 0.75);
    }
    const views = viewCounts.get(id) || 0;
    if (views >= 2) {
      // Slightly prefer fresh sibling items over hammering the exact same item over-viewed 4+ times
      browsingScore += views <= 3 ? 10 : -8;
    }

    // C. Purchase-Based Complementary Cross-Sell & Repeat Suppression
    const isAlreadyPurchased = purchasedProductIds.has(id);
    if (isAlreadyPurchased) {
      purchaseScore -= 500; // Suppress already-bought items so recommendations stay fresh
    } else {
      if (tax.family !== "general" && complementaryFamilyBoost.has(tax.family)) {
        purchaseScore += Math.min(52, complementaryFamilyBoost.get(tax.family) || 0);
      }
      if (prod.category_id && purchasedCategoryIds.has(String(prod.category_id))) {
        purchaseScore += 24;
      }
    }

    // D. Category Affinity Strategy
    if (prod.category_id && categoryAffinity.has(String(prod.category_id))) {
      categoryScore += Math.min(60, (categoryAffinity.get(String(prod.category_id)) || 0) * 0.7);
    }

    // Wishlist / Cart Intent (boost similar category/brand; mildly penalize exact item if removed from cart)
    if (cartRemovedIds.has(id)) {
      wishlistCartScore -= 28;
    } else if (cartProductIds.has(id)) {
      // Item already in cart: deprioritize exact duplicate, let complementary items shine
      wishlistCartScore -= 15;
    } else if (wishlistProductIds.has(id)) {
      wishlistCartScore += 18;
    }

    // F. Product Similarity (Attributes, Brand, Price Band)
    if (prod.brand) {
      const bKey = prod.brand.trim().toLowerCase();
      if (brandAffinity.has(bKey)) {
        similarityScore += Math.min(28, (brandAffinity.get(bKey) || 0) * 0.45);
      }
    }
    if (attributeTokens.size > 0) {
      let attrBoost = 0;
      for (const [tok, w] of attributeTokens.entries()) {
        if (text.includes(tok)) attrBoost += w;
      }
      similarityScore += Math.min(30, attrBoost);
    }
    if (targetMedianPrice > 0 && prod.price > 0) {
      const ratio = Math.abs(Number(prod.price) - targetMedianPrice) / targetMedianPrice;
      if (ratio <= 0.35) similarityScore += 16;
      else if (ratio <= 0.65) similarityScore += 7;
    }

    // E. Popularity / Quality Baseline (active for everyone, dominates cold-start)
    const pop = popularityMap?.get(id);
    const rev = reviewMap?.get(id);
    const pricing = getProductDisplayPricing(prod);
    const createdMs = prod.created_at ? new Date(prod.created_at).getTime() : NaN;
    const freshnessAgeDays = Number.isFinite(createdMs)
      ? Math.max(0, (nowMs - createdMs) / 86_400_000)
      : 999;
    const freshnessScore = Number.isFinite(freshnessAgeDays) ? Math.max(0, 12 - freshnessAgeDays * 0.25) : 0;

    const popularityScore =
      Math.min(45, (pop?.orderCount || 0) * 8) +
      Math.min(30, (pop?.eventScore || 0) * 0.6) +
      (rev && rev.count > 0 ? rev.avg * 4 + Math.min(10, Math.log2(rev.count + 1) * 4) : 0) +
      (pricing.hasDiscount ? Math.min(10, pricing.discountPercent * 0.2) : 0) +
      freshnessScore;

    const totalScore =
      searchScore +
      browsingScore +
      purchaseScore +
      categoryScore +
      wishlistCartScore +
      similarityScore +
      popularityScore;

    // Identify winning explanation strategy for this card
    const candidateStrategies: Array<[RecommendationStrategy, number]> = [
      ["search_intent", searchScore],
      ["purchase_cross_sell", purchaseScore],
      ["browsing_affinity", browsingScore],
      ["category_affinity", categoryScore],
      ["product_similarity", similarityScore],
      ["wishlist_cart", wishlistCartScore],
      ["trending_fallback", popularityScore],
    ];
    candidateStrategies.sort((a, b) => b[1] - a[1]);
    const topStrat =
      candidateStrategies[0][1] > 12 && candidateStrategies[0][0] !== "trending_fallback"
        ? candidateStrategies[0][0]
        : "trending_fallback";

    strategyTotals[topStrat] += Math.max(0, totalScore);

    // Slight variety nudge so exact seed items don't crowd top slots when unrelated candidates exist
    const seedAdjustment = seedProductIds.has(id) && !wishlistProductIds.has(id) ? -4 : 0;

    scored.push({
      product: prod,
      score: totalScore + seedAdjustment,
      strategy: topStrat,
    });
  }

  scored.sort((a, b) => b.score - a.score);

  let dominantStrategy: RecommendationStrategy = "trending_fallback";
  let highestStrategyTotal = 0;
  for (const [strat, tot] of Object.entries(strategyTotals) as Array<[RecommendationStrategy, number]>) {
    if (strat !== "trending_fallback" && tot > highestStrategyTotal) {
      highestStrategyTotal = tot;
      dominantStrategy = strat;
    }
  }
  if (!hasPersonalizationSignals || highestStrategyTotal <= 0) {
    dominantStrategy = "trending_fallback";
  }

  const badgeContext = buildCatalogBadgeContext(catalog, popularityMap, nowMs);

  return {
    items: scored.map((entry) =>
      formatRecommendedProduct(
        entry.product,
        entry.strategy,
        entry.score,
        reviewMap,
        popularityMap,
        badgeContext
      )
    ),
    dominantStrategy,
    hasPersonalizationSignals,
    totalEligible: scored.length,
  };
}

const FAMILY_DISPLAY_TITLES: Record<string, { title: string; querySlug: string }> = {
  tshirts: { title: "T-Shirts & Polos", querySlug: "t-shirts" },
  kurtis: { title: "Kurtis & Ethnic", querySlug: "kurtis" },
  sarees: { title: "Sarees & Blouses", querySlug: "sarees" },
  footwear: { title: "Footwear & Clogs", querySlug: "footwear" },
  bags: { title: "Bags & Totes", querySlug: "bags" },
};

function toTitleCaseLabel(raw: string): string {
  return raw
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .split(" ")
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Flipkart-style "Still looking for these?" Unfinished Intent Clustering Engine.
 * Groups last 14 days of user/visitor browsing, search, wishlist, and cart signals into
 * actionable category/sub-style resumption cards while suppressing recently purchased intents (48h).
 */
export function buildStillLookingClusters(params: {
  catalog: Product[];
  categories?: Array<{ id: string; name: string; slug?: string | null }>;
  events: BehavioralEventRecord[];
  limit?: number;
  nowMs?: number;
}): StillLookingCluster[] {
  const { catalog, categories = [], events, limit = 8, nowMs = Date.now() } = params;
  if (!catalog.length || !events.length) return [];

  const cutoff14d = nowMs - 14 * 86_400_000;
  const purchaseSuppressWindow = nowMs - 48 * 3_600_000;

  const productById = new Map<string, Product>();
  for (const p of catalog) {
    productById.set(String(p.id), p);
  }

  const categoryById = new Map<string, { id: string; name: string; slug?: string | null }>();
  for (const c of categories) {
    if (c?.id && c?.name) {
      categoryById.set(String(c.id), c);
    }
  }

  const resolveSubStyleCluster = (prod: Product): { key: string; title: string; href: string } => {
    const specs = (prod.specifications || {}) as Record<string, unknown>;
    const rawSub =
      (typeof specs.subcategory === "string" && specs.subcategory.trim()) ||
      (typeof specs.sub_category === "string" && specs.sub_category.trim()) ||
      (typeof specs.product_type === "string" && specs.product_type.trim()) ||
      "";

    const catEntry = prod.category_id ? categoryById.get(String(prod.category_id)) : undefined;
    const catLabel = catEntry?.name || prod.category_name || prod.category || "";

    if (rawSub && rawSub.length >= 3 && rawSub.length <= 32) {
      const cleanSub = toTitleCaseLabel(rawSub);
      return {
        key: `sub:${cleanSub.toLowerCase()}`,
        title: cleanSub,
        href: `/products?search=${encodeURIComponent(cleanSub)}`,
      };
    }

    if (catEntry) {
      return {
        key: `cat:${catEntry.id}`,
        title: toTitleCaseLabel(catEntry.name),
        href: `/products?category=${encodeURIComponent(catEntry.slug || catEntry.name)}`,
      };
    }

    if (catLabel) {
      const cleanCat = toTitleCaseLabel(catLabel);
      return {
        key: `catname:${cleanCat.toLowerCase()}`,
        title: cleanCat,
        href: `/products?category=${encodeURIComponent(cleanCat)}`,
      };
    }

    const fam = detectProductFamily(prod).family;
    const famMeta = FAMILY_DISPLAY_TITLES[fam];
    if (famMeta) {
      return {
        key: `fam:${fam}`,
        title: famMeta.title,
        href: `/products?search=${encodeURIComponent(famMeta.querySlug)}`,
      };
    }

    const fallbackWords = toTitleCaseLabel(prod.collection || prod.brand || prod.name);
    return {
      key: `prod:${String(prod.id)}`,
      title: fallbackWords || "Picked Style",
      href: `/products/${prod.id}`,
    };
  };

  // 1. Identify clusters purchased in the last 48h to suppress nagging
  const suppressedKeys = new Set<string>();
  for (const ev of events) {
    if (ev.event_type !== "product_purchased") continue;
    const ts = new Date(ev.created_at).getTime();
    if (!Number.isFinite(ts) || ts < purchaseSuppressWindow) continue;
    if (ev.product_id) {
      const p = productById.get(String(ev.product_id));
      if (p) suppressedKeys.add(resolveSubStyleCluster(p).key);
    }
    if (ev.category_id) {
      suppressedKeys.add(`cat:${String(ev.category_id)}`);
    }
  }

  interface ClusterAccumulator {
    key: string;
    title: string;
    href: string;
    score: number;
    bestImage: string;
    bestImageWeight: number;
    minPrice: number;
    productIds: Set<string>;
  }

  const clusters = new Map<string, ClusterAccumulator>();

  const INTENT_WEIGHTS: Record<string, number> = {
    cart_added: 14,
    wishlist_added: 10,
    product_searched: 7,
    product_viewed: 5,
    recommendation_clicked: 4,
    category_viewed: 3,
  };

  for (const ev of events) {
    const baseW = INTENT_WEIGHTS[ev.event_type];
    if (!baseW) continue;

    const ts = new Date(ev.created_at).getTime();
    if (Number.isFinite(ts) && ts < cutoff14d) continue;

    const w = baseW * recencyWeight(ev.created_at, nowMs, 72);

    // Case A: Search intent cluster
    if (ev.event_type === "product_searched" && ev.search_query) {
      const q = ev.search_query.trim().toLowerCase();
      if (q.length < 2 || q.length > 40) continue;
      const tokens = extractTokens(q);
      if (tokens.length === 0) continue;

      const matchingProducts = catalog.filter((p) => {
        const hay = `${p.name} ${p.category_name || ""} ${p.brand || ""} ${p.collection || ""}`.toLowerCase();
        return hay.includes(q) || tokens.every((t) => hay.includes(t));
      });

      if (matchingProducts.length === 0) continue;

      const rep = matchingProducts[0];
      const img = resolveProductImage(rep);
      if (!img) continue;

      const key = `search:${tokens.slice(0, 3).join("-")}`;
      if (suppressedKeys.has(key)) continue;

      let minP = Infinity;
      for (const mp of matchingProducts) {
        const pr = getProductDisplayPricing(mp).price;
        if (pr > 0 && pr < minP) minP = pr;
      }

      const prev = clusters.get(key);
      if (prev) {
        prev.score += w;
        if (w > prev.bestImageWeight) {
          prev.bestImage = img;
          prev.bestImageWeight = w;
        }
        if (minP < prev.minPrice) prev.minPrice = minP;
      } else {
        clusters.set(key, {
          key,
          title: toTitleCaseLabel(q),
          href: `/products?search=${encodeURIComponent(q)}`,
          score: w,
          bestImage: img,
          bestImageWeight: w,
          minPrice: minP,
          productIds: new Set(matchingProducts.slice(0, 8).map((m) => String(m.id))),
        });
      }
      continue;
    }

    // Case B: Product view / wishlist / cart intent
    if (ev.product_id) {
      const prod = productById.get(String(ev.product_id));
      if (!prod) continue;
      const img = resolveProductImage(prod);
      if (!img) continue;

      const resolved = resolveSubStyleCluster(prod);
      if (suppressedKeys.has(resolved.key)) continue;

      const pr = getProductDisplayPricing(prod).price;
      const prev = clusters.get(resolved.key);
      if (prev) {
        prev.score += w;
        prev.productIds.add(String(prod.id));
        if (w >= prev.bestImageWeight) {
          prev.bestImage = img;
          prev.bestImageWeight = w;
        }
        if (pr > 0 && pr < prev.minPrice) prev.minPrice = pr;
      } else {
        clusters.set(resolved.key, {
          key: resolved.key,
          title: resolved.title,
          href: resolved.href,
          score: w,
          bestImage: img,
          bestImageWeight: w,
          minPrice: pr > 0 ? pr : Infinity,
          productIds: new Set([String(prod.id)]),
        });
      }
      continue;
    }

    // Case C: Category view intent
    if (ev.category_id) {
      const catId = String(ev.category_id);
      const key = `cat:${catId}`;
      if (suppressedKeys.has(key)) continue;

      const catMeta = categoryById.get(catId);
      const catProducts = catalog.filter((p) => String(p.category_id || "") === catId);
      if (catProducts.length === 0) continue;

      const rep = catProducts[0];
      const img = resolveProductImage(rep);
      if (!img) continue;

      let minP = Infinity;
      for (const cp of catProducts) {
        const pr = getProductDisplayPricing(cp).price;
        if (pr > 0 && pr < minP) minP = pr;
      }

      const label = toTitleCaseLabel(catMeta?.name || rep.category_name || "Collection");
      const href = `/products?category=${encodeURIComponent(catMeta?.slug || catMeta?.name || label)}`;

      const prev = clusters.get(key);
      if (prev) {
        prev.score += w;
        if (minP < prev.minPrice) prev.minPrice = minP;
      } else {
        clusters.set(key, {
          key,
          title: label,
          href,
          score: w,
          bestImage: img,
          bestImageWeight: w,
          minPrice: minP,
          productIds: new Set(catProducts.slice(0, 6).map((c) => String(c.id))),
        });
      }
    }
  }

  // Fallback expansion: if user viewed 2+ distinct products inside the SAME single cluster,
  // surface those viewed products as quick-resume cards so returning shoppers see >= 2 cards
  if (clusters.size === 1) {
    const viewedSeen = new Set<string>();
    for (const ev of events) {
      if (!ev.product_id) continue;
      const pid = String(ev.product_id);
      if (viewedSeen.has(pid)) continue;
      const prod = productById.get(pid);
      if (!prod) continue;
      const img = resolveProductImage(prod);
      if (!img) continue;
      viewedSeen.add(pid);
      const pKey = `resume-prod:${pid}`;
      const pr = getProductDisplayPricing(prod).price;
      clusters.set(pKey, {
        key: pKey,
        title: toTitleCaseLabel(prod.name),
        href: `/products/${prod.id}`,
        score: 3 * recencyWeight(ev.created_at, nowMs, 72),
        bestImage: img,
        bestImageWeight: 3,
        minPrice: pr > 0 ? pr : Infinity,
        productIds: new Set([pid]),
      });
      if (clusters.size >= 4) break;
    }
  }

  const sorted = Array.from(clusters.values())
    .filter((c) => Boolean(c.bestImage && c.title))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(12, limit)));

  return sorted.map((c) => ({
    id: c.key,
    title: c.title,
    subtitle: Number.isFinite(c.minPrice) ? `From ₹${Math.round(c.minPrice).toLocaleString("en-IN")}` : "Continue browsing",
    image_url: c.bestImage,
    href: c.href,
    item_count: Math.max(1, c.productIds.size),
    score: Number(c.score.toFixed(2)),
  }));
}

/**
 * Flipkart-grade Interleaved Personalized Infinite Feed Ranker.
 * Blends 70% Personal Affinity + 20% Trending/Bestsellers + 10% Fresh Arrivals,
 * enforces anti-clumping seller/category diversity, and powers PDP "Bought Together" cross-sells.
 */
export function rankPersonalizedFeed(params: {
  catalog: Product[];
  events: BehavioralEventRecord[];
  purchasedProductIds: Set<string>;
  purchasedCategoryIds: Set<string>;
  wishlistProductIds: Set<string>;
  cartProductIds: Set<string>;
  reviewMap?: Map<string, ProductReviewSummary>;
  popularityMap?: Map<string, PopularitySignal>;
  coPurchaseMap?: Map<string, Record<string, number>>;
  seedProduct?: Product | null;
  brandFilter?: string | null;
  excludeProductIds?: Set<string>;
  nowMs?: number;
}): {
  items: RecommendedProductCard[];
  personalized: boolean;
  totalEligible: number;
} {
  const {
    catalog,
    events,
    purchasedProductIds,
    purchasedCategoryIds,
    wishlistProductIds,
    cartProductIds,
    reviewMap,
    popularityMap,
    coPurchaseMap,
    seedProduct,
    brandFilter,
    excludeProductIds,
    nowMs = Date.now(),
  } = params;

  const excludeSet = new Set<string>(excludeProductIds ? Array.from(excludeProductIds) : []);
  if (seedProduct?.id) {
    excludeSet.add(String(seedProduct.id));
  }

  const normalizedBrand = brandFilter ? brandFilter.trim().toLowerCase() : "";
  const filteredCatalog = normalizedBrand
    ? catalog.filter((p) => {
        const b = (p.brand || "").trim().toLowerCase();
        const col = (p.collection || "").trim().toLowerCase();
        return b === normalizedBrand || b.includes(normalizedBrand) || col.includes(normalizedBrand);
      })
    : catalog;

  if (filteredCatalog.length === 0) {
    return { items: [], personalized: false, totalEligible: 0 };
  }

  const badgeContext = buildCatalogBadgeContext(filteredCatalog, popularityMap, nowMs);

  const baseRanked = scoreAndRankRecommendations({
    catalog: filteredCatalog,
    events,
    purchasedProductIds,
    purchasedCategoryIds,
    wishlistProductIds,
    cartProductIds,
    reviewMap,
    popularityMap,
    excludeProductIds: excludeSet,
    nowMs,
  });

  if (baseRanked.items.length === 0) {
    return { items: [], personalized: false, totalEligible: 0 };
  }

  const seedId = seedProduct?.id ? String(seedProduct.id) : "";
  const seedFamily = seedProduct ? detectProductFamily(seedProduct).family : "general";
  const seedCoMap = seedId && coPurchaseMap ? coPurchaseMap.get(seedId) || {} : {};
  const seedComplementarySet = new Set(
    seedFamily !== "general" && COMPLEMENTARY_FAMILIES[seedFamily]
      ? COMPLEMENTARY_FAMILIES[seedFamily]
      : []
  );

  interface FeedEntry {
    card: RecommendedProductCard;
    affinityScore: number;
    trendingScore: number;
    createdMs: number;
    sellerKey: string;
    familyKey: string;
    isBoughtTogether: boolean;
  }

  let complementaryTaggedCount = 0;

  const entries: FeedEntry[] = baseRanked.items.map((card) => {
    const id = String(card.id);
    const pop = popularityMap?.get(id);
    const rev = reviewMap?.get(id);
    const fam = detectProductFamily(card).family;
    const createdMs = card.created_at ? new Date(card.created_at).getTime() : 0;

    let crossSellBoost = 0;
    let isBoughtTogether = false;

    if (seedProduct) {
      const coCount = Number(seedCoMap[id] || 0);
      if (coCount > 0) {
        crossSellBoost += Math.min(120, coCount * 48);
        isBoughtTogether = true;
      } else if (
        fam !== "general" &&
        fam !== seedFamily &&
        seedComplementarySet.has(fam)
      ) {
        crossSellBoost += 28;
        if (complementaryTaggedCount < 6) {
          isBoughtTogether = true;
          complementaryTaggedCount += 1;
        }
      } else if (
        (seedProduct.category_id && String(card.category_id) === String(seedProduct.category_id)) ||
        (fam !== "general" && fam === seedFamily)
      ) {
        crossSellBoost += 16;
      }
    }

    const updatedStrategy: RecommendationStrategy = isBoughtTogether
      ? "co_purchased"
      : card.recommendation_strategy;

    const smartBadge = resolveProductSmartBadge(card, {
      reviewSummary: rev,
      popularity: pop,
      badgeContext,
      isBoughtTogether,
    });

    const enrichedCard: RecommendedProductCard = {
      ...card,
      recommendation_strategy: updatedStrategy,
      recommendation_score: Number((card.recommendation_score + crossSellBoost).toFixed(2)),
      smart_badge: smartBadge,
      badge_label: smartBadge,
    };

    const trendingScore =
      (pop?.orderCount || 0) * 12 +
      (pop?.eventScore || 0) * 0.9 +
      (rev && rev.count > 0 ? rev.avg * 5 + Math.min(12, rev.count * 2) : 0) +
      (card.discount_percentage ? card.discount_percentage * 0.15 : 0);

    return {
      card: enrichedCard,
      affinityScore: card.recommendation_score + crossSellBoost,
      trendingScore,
      createdMs: Number.isFinite(createdMs) ? createdMs : 0,
      sellerKey: String(card.seller_id || card.brand || "zebalpha").toLowerCase(),
      familyKey: String(card.category_id || fam || "general"),
      isBoughtTogether,
    };
  });

  const affinityQueue = [...entries].sort((a, b) => b.affinityScore - a.affinityScore);
  const trendingQueue = [...entries].sort((a, b) => b.trendingScore - a.trendingScore);
  const freshQueue = [...entries].sort((a, b) => b.createdMs - a.createdMs);

  const hasWarmSignals = baseRanked.hasPersonalizationSignals || Boolean(seedProduct);
  // 70% Affinity : 20% Trending : 10% Fresh on warm profile; Trending + Fresh lead on cold start
  const slotPattern: Array<"A" | "T" | "F"> = hasWarmSignals
    ? ["A", "A", "A", "T", "A", "A", "F", "A", "T", "A"]
    : ["T", "T", "F", "T", "A", "T", "F", "T", "A", "T"];

  const pickedIds = new Set<string>();
  const finalFeed: FeedEntry[] = [];
  const cursors = { A: 0, T: 0, F: 0 };

  const getQueue = (slot: "A" | "T" | "F") =>
    slot === "A" ? affinityQueue : slot === "T" ? trendingQueue : freshQueue;

  const violatesAntiClumping = (candidate: FeedEntry): boolean => {
    const len = finalFeed.length;
    if (len < 2) return false;
    const prev1 = finalFeed[len - 1];
    const prev2 = finalFeed[len - 2];

    const sameSellerRun =
      candidate.sellerKey &&
      prev1.sellerKey === candidate.sellerKey &&
      prev2.sellerKey === candidate.sellerKey;

    const sameFamilyRun =
      !seedProduct &&
      candidate.familyKey &&
      prev1.familyKey === candidate.familyKey &&
      prev2.familyKey === candidate.familyKey;

    return Boolean(sameSellerRun || sameFamilyRun);
  };

  const pullNextFromQueue = (slot: "A" | "T" | "F"): FeedEntry | null => {
    const queue = getQueue(slot);
    // Advance cursor past already-picked items
    while (cursors[slot] < queue.length && pickedIds.has(String(queue[cursors[slot]].card.id))) {
      cursors[slot] += 1;
    }
    if (cursors[slot] >= queue.length) return null;

    // Look ahead up to 8 unpicked items to respect anti-clumping diversity
    let fallbackIdx = -1;
    let scanned = 0;
    for (let i = cursors[slot]; i < queue.length && scanned < 8; i++) {
      const cand = queue[i];
      if (pickedIds.has(String(cand.card.id))) continue;
      if (fallbackIdx === -1) fallbackIdx = i;
      scanned += 1;
      if (!violatesAntiClumping(cand)) {
        pickedIds.add(String(cand.card.id));
        return cand;
      }
    }

    if (fallbackIdx !== -1) {
      const chosen = queue[fallbackIdx];
      pickedIds.add(String(chosen.card.id));
      return chosen;
    }
    return null;
  };

  let patternIdx = 0;
  while (finalFeed.length < entries.length) {
    const desiredSlot = slotPattern[patternIdx % slotPattern.length];
    patternIdx += 1;

    const candidate =
      pullNextFromQueue(desiredSlot) ||
      pullNextFromQueue("A") ||
      pullNextFromQueue("T") ||
      pullNextFromQueue("F");

    if (!candidate) break;
    finalFeed.push(candidate);
  }

  return {
    items: finalFeed.map((e) => e.card),
    personalized: hasWarmSignals,
    totalEligible: finalFeed.length,
  };
}
