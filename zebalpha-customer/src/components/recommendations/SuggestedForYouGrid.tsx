"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Sparkles, Star } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useOfficialTheme } from "@/lib/platform";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";
import { getProductDisplayPricing } from "@/hooks/useCatalogQueries";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";
import {
  fetchForYouRecommendations,
  trackRecommendationClick,
  trackRecommendationImpressions,
} from "@/lib/recommendationClient";
import type { RecommendedProductCard } from "@/lib/recommendationScoring";

interface SuggestedForYouGridProps {
  title?: string;
  subtitle?: string;
}

export function SuggestedForYouGrid({
  title = "Suggested For You",
  subtitle,
}: SuggestedForYouGridProps) {
  const { user } = useAuth();
  const isNativeApp = useOfficialTheme();
  const { experience, isFestivalOverride } = useExperienceTheme();
  const t = experience.themeTokens;

  const [items, setItems] = useState<RecommendedProductCard[]>([]);
  const [isPersonalized, setIsPersonalized] = useState(false);

  const loadSuggestions = useCallback(async () => {
    const res = await fetchForYouRecommendations({ page: 1, limit: 6 });
    if (res.items && res.items.length >= 3) {
      const topSix = res.items.slice(0, 6);
      setItems(topSix);
      setIsPersonalized(res.personalized);
      void trackRecommendationImpressions(
        "suggested_for_you",
        topSix.map((item, idx) => ({
          productId: String(item.id),
          categoryId: item.category_id ? String(item.category_id) : null,
          strategy: item.recommendation_strategy,
          positionIndex: idx,
        }))
      );
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSuggestions();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSuggestions, user?.id]);

  useEffect(() => {
    const handleUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (
        !detail?.eventType ||
        detail.eventType === "product_viewed" ||
        detail.eventType === "product_searched" ||
        detail.eventType === "wishlist_added" ||
        detail.eventType === "cart_added" ||
        detail.eventType === "session_merged"
      ) {
        void loadSuggestions();
      }
    };
    const handleReturnToHome = () => {
      if (document.visibilityState === "visible") {
        void loadSuggestions();
      }
    };
    window.addEventListener("zebalpha:recommendations-updated", handleUpdated);
    window.addEventListener("focus", handleReturnToHome);
    document.addEventListener("visibilitychange", handleReturnToHome);
    return () => {
      window.removeEventListener("zebalpha:recommendations-updated", handleUpdated);
      window.removeEventListener("focus", handleReturnToHome);
      document.removeEventListener("visibilitychange", handleReturnToHome);
    };
  }, [loadSuggestions]);

  if (items.length < 3) {
    return null;
  }

  const displayItems = items.length >= 6 ? items.slice(0, 6) : items.slice(0, 3);
  const resolvedHeading = isPersonalized ? "Based on your recent views" : "Trending For You";
  const resolvedSubtitle =
    subtitle ||
    (isPersonalized
      ? "Picked from the products & styles you recently viewed"
      : "Top-rated & trending picks across ZebAlpha");

  return (
    <section
      aria-label={title}
      className="mt-7 sm:mt-10 animate-in fade-in duration-300"
    >
      <div
        style={
          isNativeApp && isFestivalOverride
            ? {
                backgroundColor: t.surfaceColor,
                borderColor: t.borderColor,
              }
            : undefined
        }
        className={`rounded-2xl sm:rounded-3xl border p-3.5 sm:p-5 ${
          isNativeApp
            ? "bg-gradient-to-b from-[#FFFBF0] to-[#FAF2DD] border-[#E5C882]/85 shadow-[0_8px_24px_rgba(166,124,28,0.08)]"
            : "bg-neutral-900/70 border-neutral-800/90 shadow-xl"
        }`}
      >
        {/* Header with Flipkart-Style Circular -> View All Button */}
        <div className="mb-3.5 sm:mb-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Sparkles
                size={15}
                className={isNativeApp ? "text-[#B45309] shrink-0" : "text-amber-400 shrink-0"}
              />
              <h2
                style={isNativeApp && isFestivalOverride ? { color: t.primaryText } : undefined}
                className={`text-base sm:text-xl font-black tracking-tight truncate ${
                  isNativeApp ? "text-[#14120F]" : "text-white"
                }`}
              >
                {resolvedHeading}
              </h2>
            </div>
            <p
              className={`text-[11px] sm:text-xs font-semibold mt-0.5 truncate ${
                isNativeApp ? "text-[#6E5D40]" : "text-neutral-400"
              }`}
            >
              {resolvedSubtitle}
            </p>
          </div>

          <Link
            href="/recommended"
            aria-label="View all personalized recommendations"
            data-photo-overlay="true"
            className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full shadow-md transition-transform active:scale-90 ${
              isNativeApp
                ? "bg-[#14120F] text-white hover:bg-[#2A2620]"
                : "bg-white text-black hover:bg-neutral-200"
            }`}
          >
            <ArrowRight size={17} strokeWidth={2.5} />
          </Link>
        </div>

        {/* 3x2 Compact Grid on Mobile / 6-Col Row on Desktop */}
        <div className="grid grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
          {displayItems.map((item, idx) => {
            const pricing = getProductDisplayPricing(item);
            const imgUrl = IMAGE_VARIANTS.productGridCard(
              item.thumbnail_url || item.image_url || "/placeholder.jpg"
            );
            const hasRating = typeof item.rating === "number" && item.rating > 0;

            return (
              <Link
                key={item.id}
                href={`/products/${item.id}`}
                onClick={() => {
                  void trackRecommendationClick({
                    productId: item.id,
                    categoryId: item.category_id ?? null,
                    surface: "suggested_for_you",
                    strategy: item.recommendation_strategy,
                    positionIndex: idx,
                  });
                }}
                className={`group flex flex-col overflow-hidden rounded-xl sm:rounded-2xl border transition-all duration-200 active:scale-[0.98] ${
                  isNativeApp
                    ? "bg-[#FFFFFF] border-[#E7D6AA] hover:border-[#C28D12] shadow-sm"
                    : "bg-neutral-950/90 border-neutral-800 hover:border-white/35"
                }`}
              >
                <div className="relative aspect-[3/4] w-full overflow-hidden bg-neutral-900/10">
                  <Image
                    src={imgUrl}
                    alt={item.name}
                    fill
                    sizes="(max-width: 1024px) 32vw, 16vw"
                    loading="lazy"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />

                  {item.smart_badge && (
                    <span
                      data-photo-overlay="true"
                      className="absolute left-1.5 top-1.5 z-10 rounded bg-black/75 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-wide text-amber-300 backdrop-blur-sm"
                    >
                      {item.smart_badge}
                    </span>
                  )}

                  {hasRating && (
                    <span
                      data-photo-overlay="true"
                      className="absolute bottom-1.5 left-1.5 z-10 inline-flex items-center gap-0.5 rounded bg-black/75 px-1 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm"
                    >
                      <span>{item.rating!.toFixed(1)}</span>
                      <Star size={8} className="fill-amber-400 text-amber-400" />
                    </span>
                  )}
                </div>

                <div className="p-2 sm:p-2.5 flex flex-col flex-1 justify-between">
                  <p
                    className={`text-[11px] sm:text-xs font-bold leading-tight line-clamp-1 ${
                      isNativeApp ? "text-[#14120F]" : "text-neutral-100"
                    }`}
                  >
                    {item.name}
                  </p>

                  <div className="mt-1 flex items-baseline gap-1 flex-wrap">
                    <span
                      className={`text-xs sm:text-sm font-black ${
                        isNativeApp ? "text-[#111111]" : "text-white"
                      }`}
                    >
                      ₹{pricing.price.toLocaleString("en-IN")}
                    </span>
                    {pricing.hasDiscount && (
                      <span
                        className={`text-[9.5px] font-semibold line-through ${
                          isNativeApp ? "text-[#8A7D65]" : "text-neutral-500"
                        }`}
                      >
                        ₹{pricing.mrp.toLocaleString("en-IN")}
                      </span>
                    )}
                  </div>
                  {pricing.hasDiscount && pricing.discountPercent > 0 && (
                    <span
                      className={`text-[9.5px] font-extrabold mt-0.5 ${
                        isNativeApp ? "text-[#15803D]" : "text-emerald-400"
                      }`}
                    >
                      {pricing.discountPercent}% off
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
