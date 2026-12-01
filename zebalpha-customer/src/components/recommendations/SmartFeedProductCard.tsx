"use client";

import React from "react";
import Link from "next/link";
import { ArrowDown, Flame, Sparkles, Star, Tag, TrendingUp, Users } from "lucide-react";
import { Product, SmartBadgeType } from "@/lib/types";
import { ProductCardImageSlider } from "@/components/ProductCardImageSlider";
import { WishlistButton } from "@/components/WishlistButton";
import { QuickCartButton } from "@/components/QuickCartButton";
import { getProductDisplayPricing } from "@/hooks/useCatalogQueries";
import { useOfficialTheme } from "@/lib/platform";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";
import { trackRecommendationClick } from "@/lib/recommendationClient";
import type { RecommendationSurface } from "@/lib/recommendationScoring";

export interface FirstOrderCardOfferInfo {
  active: boolean;
  discountAmount: number;
  minOrderAmount: number;
  code: string;
}

interface SmartFeedProductCardProps {
  product: Product;
  index?: number;
  surface?: RecommendationSurface;
  firstOrderOffer?: FirstOrderCardOfferInfo;
  compactActions?: boolean;
}

function resolveSmartRibbonVisual(badge?: SmartBadgeType | string | null): {
  label: string;
  barClassName: string;
  icon: React.ReactNode;
} | null {
  if (!badge) return null;
  const normalized = String(badge).trim();

  switch (normalized) {
    case "Lowest Price":
      return {
        label: "Lowest Price",
        barClassName: "bg-gradient-to-r from-[#8E14B8] via-[#9D17C4] to-[#A21CAF] text-white",
        icon: (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
            <ArrowDown size={11} strokeWidth={3} />
          </span>
        ),
      };
    case "Bought Together":
      return {
        label: "Bought Together",
        barClassName: "bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white",
        icon: <Users size={12} className="shrink-0 text-sky-200" />,
      };
    case "Bestseller":
      return {
        label: "Bestseller",
        barClassName: "bg-gradient-to-r from-[#B45309] to-[#D97706] text-white",
        icon: <TrendingUp size={12} className="shrink-0 text-amber-200" />,
      };
    case "In Demand":
      return {
        label: "In Demand",
        barClassName: "bg-gradient-to-r from-[#DC2626] to-[#EA580C] text-white",
        icon: <Flame size={12} className="shrink-0 fill-amber-200 text-amber-200" />,
      };
    case "New Arrival":
      return {
        label: "New Arrival",
        barClassName: "bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] text-white",
        icon: <Sparkles size={12} className="shrink-0 text-violet-200" />,
      };
    case "Hot Deal":
      return {
        label: "Hot Deal",
        barClassName: "bg-gradient-to-r from-[#BE123C] to-[#E11D48] text-white",
        icon: <Tag size={12} className="shrink-0 text-rose-200" />,
      };
    default:
      return null;
  }
}

export function SmartFeedProductCard({
  product,
  index = 0,
  surface = "personalized_feed",
  firstOrderOffer,
}: SmartFeedProductCardProps) {
  const isNativeApp = useOfficialTheme();
  const { experience, isFestivalOverride } = useExperienceTheme();
  const t = experience.themeTokens;

  const {
    price: displayPrice,
    mrp: displayMrp,
    hasDiscount,
    discountPercent,
  } = getProductDisplayPricing(product);

  // Derive real smart ribbon (server-computed or truthful fallback for initial SSR batch)
  const rawBadge =
    product.smart_badge ||
    product.badge_label ||
    (typeof product.rating === "number" &&
    product.rating >= 4.2 &&
    typeof product.review_count === "number" &&
    product.review_count >= 3
      ? "Bestseller"
      : hasDiscount && discountPercent >= 50
      ? "Lowest Price"
      : product.created_at &&
        Date.now() - new Date(product.created_at).getTime() <= 14 * 86_400_000
      ? "New Arrival"
      : hasDiscount && discountPercent >= 35
      ? "Hot Deal"
      : undefined);

  const ribbonVisual = resolveSmartRibbonVisual(rawBadge);

  const slideImages =
    product.images && product.images.length > 0
      ? product.images
      : [product.image_url || (product as Product & { main_image?: string }).main_image || "/placeholder.jpg"].filter(
          Boolean
        );

  const hasRating = typeof product.rating === "number" && product.rating > 0;
  const reviewCount = typeof product.review_count === "number" ? product.review_count : 0;
  const fiveStarCount = typeof product.five_star_count === "number" ? product.five_star_count : 0;

  // Compute distinct color count from server color_count or packages if present
  const colorCount = (() => {
    if (typeof product.color_count === "number" && product.color_count > 1) {
      return product.color_count;
    }
    if (Array.isArray(product.packages) && product.packages.length > 1) {
      const set = new Set<string>();
      for (const pkg of product.packages) {
        const c = (pkg?.color || "").trim().toLowerCase();
        if (c && c !== "default" && c !== "standard") set.add(c);
      }
      return set.size > 1 ? set.size : 0;
    }
    return 0;
  })();

  const showEffectiveFirstOrderPrice = Boolean(
    firstOrderOffer?.active &&
      firstOrderOffer.discountAmount > 0 &&
      displayPrice >= firstOrderOffer.minOrderAmount
  );
  const effectiveFirstOrderPrice = showEffectiveFirstOrderPrice
    ? Math.max(0, displayPrice - (firstOrderOffer?.discountAmount || 0))
    : displayPrice;

  const handleProductClick = () => {
    void trackRecommendationClick({
      productId: product.id,
      categoryId: product.category_id ?? null,
      surface,
      strategy:
        (product as Product & { recommendation_strategy?: string }).recommendation_strategy ||
        "personalized_feed",
      positionIndex: index,
    });
  };

  return (
    <article
      style={
        isNativeApp && isFestivalOverride
          ? {
              backgroundColor: t.cardBackground,
              borderColor: t.borderColor,
            }
          : undefined
      }
      className={`group relative flex flex-col overflow-hidden rounded-2xl border transition-all duration-300 isolate ${
        isNativeApp
          ? "bg-[#FFFFFF] border-[#E8D8B0]/85 shadow-[0_4px_14px_rgba(166,124,28,0.08)] hover:border-[#C28D12]"
          : "bg-neutral-900/95 border-neutral-800 shadow-lg hover:-translate-y-0.5 hover:border-white/30"
      }`}
    >
      {/* Top Visual Media Block + Attached Full-Width Ribbon */}
      <div className="relative" onClick={handleProductClick}>
        <div
          className={`relative overflow-hidden ${
            ribbonVisual ? "rounded-t-2xl" : "rounded-2xl"
          }`}
        >
          <ProductCardImageSlider
            images={slideImages}
            alt={product.name}
            href={`/products/${product.id}`}
            discountPercent={undefined}
            isAboveTheFold={index < 4}
            dotAlign="right"
          />

          {/* Top-Left Subtle Wishlist Heart */}
          <div
            className="absolute left-2 top-2 z-30"
            onClick={(e) => e.stopPropagation()}
          >
            <WishlistButton product={product} />
          </div>

          {/* Top-Right Flipkart-Style Circular Quick Cart Button */}
          <div
            className="absolute right-2 top-2 z-30"
            onClick={(e) => e.stopPropagation()}
          >
            <QuickCartButton product={product} />
          </div>

          {/* Bottom-Left Multi-Color Swatch Chip (+N) — Real variant colors only */}
          {colorCount > 1 && (
            <div
              data-photo-overlay="true"
              className="pointer-events-none absolute bottom-2 left-2 z-30 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 shadow-md border border-black/10"
            >
              <span
                aria-hidden="true"
                className="h-3 w-3 rounded-full shrink-0"
                style={{
                  background:
                    "conic-gradient(#EF4444, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #EF4444)",
                }}
              />
              <span className="text-[10.5px] font-black text-[#14120F] leading-none">
                +{colorCount}
              </span>
            </div>
          )}
        </div>

        {/* Full-Width Attached Flipkart Ribbon Bar Directly Below Image */}
        {ribbonVisual && (
          <Link
            href={`/products/${product.id}`}
            data-photo-overlay="true"
            className={`flex w-full items-center gap-1.5 rounded-b-xl px-2.5 py-1.5 text-[11px] sm:text-xs font-extrabold tracking-tight shadow-sm ${ribbonVisual.barClassName}`}
          >
            {ribbonVisual.icon}
            <span className="truncate">{ribbonVisual.label}</span>
          </Link>
        )}
      </div>

      {/* Clean Flipkart-Style Product Metadata Body */}
      <Link
        href={`/products/${product.id}`}
        onClick={handleProductClick}
        className="flex flex-1 flex-col px-2.5 pt-2.5 pb-3 sm:px-3 sm:pt-3 sm:pb-3.5"
      >
        {/* 1. Price Row: Bold ₹Price + Strikethrough ₹MRP + Green % off */}
        <div className="flex items-baseline gap-1.5 flex-wrap leading-none">
          <span
            style={
              isNativeApp && isFestivalOverride
                ? { color: t.priceColor || t.primaryText }
                : undefined
            }
            className={`text-[15px] sm:text-[17px] font-black tracking-tight ${
              isNativeApp ? "text-[#111111]" : "text-white"
            }`}
          >
            ₹{displayPrice.toLocaleString("en-IN")}
          </span>
          {hasDiscount && (
            <span
              className={`text-[11px] sm:text-xs font-semibold line-through ${
                isNativeApp ? "text-[#8A7D65]" : "text-neutral-500"
              }`}
            >
              ₹{displayMrp.toLocaleString("en-IN")}
            </span>
          )}
          {hasDiscount && discountPercent > 0 && (
            <span
              className={`text-[11px] sm:text-xs font-extrabold ${
                isNativeApp ? "text-[#15803D]" : "text-emerald-400"
              }`}
            >
              {discountPercent}% off
            </span>
          )}
        </div>

        {/* 2. Single-Line Truncated Product Title */}
        <h3
          style={isNativeApp && isFestivalOverride ? { color: t.primaryText } : undefined}
          className={`mt-1.5 truncate text-[12.5px] sm:text-[13.5px] font-semibold leading-snug ${
            isNativeApp ? "text-[#1F1C18]" : "text-neutral-200 group-hover:text-white"
          }`}
        >
          {product.name}
        </h3>

        {/* 3. Optional Effective First-Order Price Hook */}
        {showEffectiveFirstOrderPrice && (
          <p
            className={`mt-1 truncate text-[10.5px] font-bold ${
              isNativeApp ? "text-[#1D4ED8]" : "text-sky-300"
            }`}
          >
            ₹{effectiveFirstOrderPrice.toLocaleString("en-IN")} with{" "}
            {firstOrderOffer?.code || "FIRST100"}
          </p>
        )}

        {/* 4. Bottom Soft-Green Rating Pill ("4.5 ★  12 rated 5 stars") — Real Reviews Only */}
        {hasRating && (
          <div className="mt-2 pt-0.5">
            <div
              className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1 text-[10.5px] sm:text-[11.5px] font-extrabold leading-none ${
                isNativeApp
                  ? "bg-[#E9F9EF] text-[#15803D]"
                  : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/20"
              }`}
            >
              <span className="inline-flex items-center gap-0.5 shrink-0">
                <span>{product.rating!.toFixed(1)}</span>
                <Star size={10} className="fill-current" aria-hidden="true" />
              </span>
              {fiveStarCount > 0 ? (
                <span className="truncate font-bold">
                  {fiveStarCount} rated 5 stars
                </span>
              ) : reviewCount > 0 ? (
                <span className="truncate font-bold">
                  {reviewCount} {reviewCount === 1 ? "rating" : "ratings"}
                </span>
              ) : null}
            </div>
          </div>
        )}
      </Link>
    </article>
  );
}
