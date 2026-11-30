"use client";

import React from "react";
import Link from "next/link";
import { ArrowDown, Flame, Sparkles, Star, Tag, TrendingUp, Users } from "lucide-react";
import { Product, SmartBadgeType } from "@/lib/types";
import { ProductCardImageSlider } from "@/components/ProductCardImageSlider";
import { AddToCartButton } from "@/components/AddToCartButton";
import { WishlistButton } from "@/components/WishlistButton";
import { QuickCartButton } from "@/components/QuickCartButton";
import { DeliveryEstimateWidget } from "@/components/DeliveryEstimateWidget";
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

function resolveSmartBadgeVisual(badge?: SmartBadgeType | string | null): {
  label: string;
  className: string;
  icon: React.ReactNode;
} | null {
  if (!badge) return null;
  const normalized = String(badge).trim();

  switch (normalized) {
    case "Bought Together":
      return {
        label: "Bought Together",
        className: "bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white border-[#60A5FA]/40",
        icon: <Users size={10} className="shrink-0" />,
      };
    case "Bestseller":
      return {
        label: "Bestseller",
        className: "bg-gradient-to-r from-[#D97706] to-[#B45309] text-white border-[#FCD34D]/50",
        icon: <TrendingUp size={10} className="shrink-0" />,
      };
    case "In Demand":
      return {
        label: "In Demand",
        className: "bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-white border-[#FDBA74]/40",
        icon: <Flame size={10} className="shrink-0 fill-current" />,
      };
    case "Lowest Price":
      return {
        label: "Lowest Price",
        className: "bg-gradient-to-r from-[#059669] to-[#047857] text-white border-[#6EE7B7]/40",
        icon: <Tag size={10} className="shrink-0" />,
      };
    case "New Arrival":
      return {
        label: "New Arrival",
        className: "bg-gradient-to-r from-[#4F46E5] to-[#7C3AED] text-white border-[#C4B5FD]/40",
        icon: <Sparkles size={10} className="shrink-0" />,
      };
    case "Hot Deal":
      return {
        label: "Hot Deal",
        className: "bg-gradient-to-r from-[#E11D48] to-[#BE123C] text-white border-[#FDA4AF]/40",
        icon: <Flame size={10} className="shrink-0" />,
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
  compactActions = false,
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

  // Derive real smart badge (server-computed or truthful client fallback for initial SSR batch)
  const rawBadge =
    product.smart_badge ||
    product.badge_label ||
    (typeof product.rating === "number" &&
    product.rating >= 4.2 &&
    typeof product.review_count === "number" &&
    product.review_count >= 3
      ? "Bestseller"
      : hasDiscount && discountPercent >= 55
      ? "Lowest Price"
      : product.created_at &&
        Date.now() - new Date(product.created_at).getTime() <= 14 * 86_400_000
      ? "New Arrival"
      : undefined);

  const badgeVisual = resolveSmartBadgeVisual(rawBadge);

  const slideImages =
    product.images && product.images.length > 0
      ? product.images
      : [product.image_url || (product as Product & { main_image?: string }).main_image || "/placeholder.jpg"].filter(
          Boolean
        );

  const hasRating = typeof product.rating === "number" && product.rating > 0;
  const reviewCount = typeof product.review_count === "number" ? product.review_count : 0;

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
      className={`group relative flex flex-col overflow-hidden rounded-2xl md:rounded-3xl border transition-all duration-300 isolate ${
        isNativeApp
          ? "bg-[#FFFDF8] border-[#E5C882]/85 shadow-[0_6px_18px_rgba(166,124,28,0.08)] hover:border-[#C28D12]"
          : "bg-neutral-900/90 border-neutral-800 shadow-xl hover:-translate-y-1 hover:border-white/35 hover:shadow-[0_12px_32px_rgba(255,255,255,0.07)]"
      }`}
    >
      {/* Image Holder with Top-Left Smart Badge & Bottom-Left Rating Pill */}
      <div className="relative" onClick={handleProductClick}>
        <ProductCardImageSlider
          images={slideImages}
          alt={product.name}
          href={`/products/${product.id}`}
          discountPercent={undefined}
          isAboveTheFold={index < 4}
        />

        {/* Top-Left Flipkart-Style Dynamic Smart Badge */}
        {badgeVisual && (
          <div
            data-photo-overlay="true"
            className={`pointer-events-none absolute left-2 top-2 z-30 inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wide shadow-md ${badgeVisual.className}`}
          >
            {badgeVisual.icon}
            <span>{badgeVisual.label}</span>
          </div>
        )}

        {/* Top-Right Wishlist & Quick Variant Cart */}
        <div
          className="absolute right-2 top-2 z-30 sm:right-2.5 sm:top-2.5 flex flex-col gap-1.5 items-center"
          onClick={(e) => e.stopPropagation()}
        >
          <WishlistButton product={product} />
          <QuickCartButton product={product} />
        </div>

        {/* Bottom-Left Frosted Rating Pill on Image */}
        {hasRating && (
          <div
            data-photo-overlay="true"
            className={`pointer-events-none absolute left-2 z-30 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-md border border-white/15 shadow-sm ${
              slideImages.length > 1 ? "bottom-5" : "bottom-2"
            }`}
          >
            <span>{product.rating!.toFixed(1)}</span>
            <Star size={9} className="fill-amber-400 text-amber-400" aria-hidden="true" />
            {reviewCount > 0 && (
              <>
                <span className="text-white/40">|</span>
                <span className="text-[9.5px] text-white/90">{reviewCount}</span>
              </>
            )}
          </div>
        )}
      </div>

      {/* Product Info Body */}
      <div className="flex flex-1 flex-col p-3 sm:p-3.5">
        <Link href={`/products/${product.id}`} onClick={handleProductClick} className="mb-auto">
          <p
            style={
              isNativeApp && isFestivalOverride
                ? { color: t.promoBadgeColor || t.primaryColor }
                : undefined
            }
            className={`text-[9px] font-black uppercase tracking-[0.16em] truncate ${
              isNativeApp ? "text-[#8E6208]" : "text-neutral-400"
            }`}
          >
            {product.brand || "ZEBALPHA"}
          </p>
          <h3
            style={isNativeApp && isFestivalOverride ? { color: t.primaryText } : undefined}
            className={`line-clamp-2 text-[13px] sm:text-sm font-bold leading-snug transition-colors mt-0.5 ${
              isNativeApp ? "text-[#14120F]" : "text-neutral-100 group-hover:text-white"
            }`}
          >
            {product.name}
          </h3>
        </Link>

        <div className="mt-2.5 space-y-1.5">
          {/* Flipkart-Style Inline Discount + MRP + Price Row */}
          <div className="flex items-baseline gap-1.5 flex-wrap">
            {hasDiscount && discountPercent > 0 && (
              <span
                className={`inline-flex items-center text-[11px] sm:text-xs font-extrabold ${
                  isNativeApp ? "text-[#15803D]" : "text-emerald-400"
                }`}
              >
                <ArrowDown size={11} strokeWidth={3} className="-mr-0.5" />
                {discountPercent}%
              </span>
            )}
            {hasDiscount && (
              <span
                className={`text-[11px] sm:text-xs font-semibold line-through ${
                  isNativeApp ? "text-[#857860]" : "text-neutral-500"
                }`}
              >
                ₹{displayMrp.toLocaleString("en-IN")}
              </span>
            )}
            <span
              style={
                isNativeApp && isFestivalOverride ? { color: t.priceColor || t.primaryText } : undefined
              }
              className={`text-[15px] sm:text-lg font-black tracking-tight ${
                isNativeApp ? "text-[#111111]" : "text-white"
              }`}
            >
              ₹{displayPrice.toLocaleString("en-IN")}
            </span>
          </div>

          {/* Effective Coupon Price Hook (e.g. "₹299 with FIRST100") */}
          {showEffectiveFirstOrderPrice && (
            <div
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-extrabold leading-tight w-fit ${
                isNativeApp
                  ? "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]"
                  : "bg-sky-500/12 text-sky-300 border border-sky-400/25"
              }`}
            >
              <span>₹{effectiveFirstOrderPrice.toLocaleString("en-IN")}</span>
              <span className="font-semibold opacity-90">
                with {firstOrderOffer?.code || "FIRST100"}
              </span>
            </div>
          )}

          {/* Compact Real Dynamic Delivery Estimate */}
          <div className="pt-0.5">
            <DeliveryEstimateWidget
              compact
              productId={product.id}
              sellerId={product.seller_id}
            />
          </div>

          {!compactActions && (
            <div className="pt-1.5 flex items-center justify-between gap-2">
              <AddToCartButton product={product} />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
