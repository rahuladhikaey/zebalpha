"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { useOfficialTheme } from "@/lib/platform";
import { useNetworkAdaptive } from "@/hooks/useNetworkAdaptive";
import { getProductDisplayPricing } from "@/hooks/useCatalogQueries";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";
import { ProductCardSkeleton } from "@/components/skeletons";
import {
  fetchPersonalizedFeedPage,
  trackRecommendationClick,
  trackRecommendationImpressions,
} from "@/lib/recommendationClient";
import type { RecommendedProductCard } from "@/lib/recommendationScoring";

interface PdpMoreForYouFeedProps {
  seedProductId: string | number;
  maxPages?: number;
}

const PAGE_SIZE = 16;

export function PdpMoreForYouFeed({
  seedProductId,
  maxPages = 5,
}: PdpMoreForYouFeedProps) {
  const isNativeApp = useOfficialTheme();
  const { prefetchMargin, isOnline } = useNetworkAdaptive();

  const [items, setItems] = useState<RecommendedProductCard[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const observerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoadingInitial(true);

    (async () => {
      const res = await fetchPersonalizedFeedPage({
        page: 1,
        limit: PAGE_SIZE,
        seedProductId,
      });

      if (!mounted) return;
      setItems(res.items);
      setPage(1);
      setHasMore(res.hasMore && maxPages > 1);
      setLoadingInitial(false);

      if (res.items.length > 0) {
        void trackRecommendationImpressions(
          "pdp_more_for_you",
          res.items.slice(0, 8).map((item, idx) => ({
            productId: String(item.id),
            categoryId: item.category_id ? String(item.category_id) : null,
            strategy: item.recommendation_strategy,
            positionIndex: idx,
          }))
        );
      }
    })();

    return () => {
      mounted = false;
    };
  }, [seedProductId, maxPages]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || page >= maxPages) return;
    setLoadingMore(true);

    try {
      const nextPage = page + 1;
      const res = await fetchPersonalizedFeedPage({
        page: nextPage,
        limit: PAGE_SIZE,
        seedProductId,
      });

      if (res.items.length > 0) {
        setItems((prev) => {
          const seen = new Set(prev.map((p) => String(p.id)));
          const fresh = res.items.filter((p) => !seen.has(String(p.id)));
          return [...prev, ...fresh];
        });
        setPage(nextPage);
        setHasMore(res.hasMore && nextPage < maxPages);
      } else {
        setHasMore(false);
      }
    } catch {
      setHasMore(false);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, maxPages, seedProductId]);

  useEffect(() => {
    const sentinel = observerRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && isOnline) {
          void loadMore();
        }
      },
      { rootMargin: prefetchMargin }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMore, hasMore, loadingMore, prefetchMargin, isOnline]);

  if (!loadingInitial && items.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="More products for you"
      className={`mt-2 pt-3.5 border-t ${
        isNativeApp ? "border-neutral-200/80" : "border-zinc-800/60"
      }`}
    >
      <div className="mb-3 flex items-center justify-between">
        <h2
          className={`text-[17px] sm:text-xl font-black tracking-tight ${
            isNativeApp ? "text-[#14120F]" : "text-[#111111]"
          }`}
        >
          More products for you
        </h2>
      </div>

      {loadingInitial ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:gap-4">
          <ProductCardSkeleton count={6} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:gap-4">
          {items.map((product, idx) => {
            const { price, mrp, hasDiscount, discountPercent } =
              getProductDisplayPricing(product);
            const imgUrl = IMAGE_VARIANTS.productGridCard(
              product.thumbnail_url || product.image_url || "/placeholder.jpg"
            );
            const hasRating = typeof product.rating === "number" && product.rating > 0;
            const reviewCount = typeof product.review_count === "number" ? product.review_count : 0;
            const badgeText = product.smart_badge || product.badge_label;

            return (
              <Link
                key={product.id}
                href={`/products/${product.id}`}
                onClick={() => {
                  void trackRecommendationClick({
                    productId: product.id,
                    categoryId: product.category_id ?? null,
                    surface: "pdp_more_for_you",
                    strategy: product.recommendation_strategy,
                    positionIndex: idx,
                  });
                }}
                className="group flex flex-col bg-transparent transition-transform active:scale-[0.98]"
              >
                {/* Clean Rounded Portrait Image (Exact Video 00:30-00:31 Style) */}
                <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[#F4F5F7]">
                  <Image
                    src={imgUrl}
                    alt={product.name}
                    fill
                    sizes="(max-width: 640px) 48vw, (max-width: 1024px) 30vw, 20vw"
                    loading="lazy"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />

                  {/* Top-Left Clean White Pill Badge ("Bought Together" / "Bestseller") */}
                  {badgeText && (
                    <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-[#14120F] shadow-sm">
                      {badgeText}
                    </span>
                  )}

                  {/* Bottom-Left White Rating Pill ("4.2 ★ | 100") */}
                  {hasRating && (
                    <span className="pointer-events-none absolute bottom-2 left-2 z-10 inline-flex items-center gap-1 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#14120F] shadow-sm">
                      <span>{product.rating!.toFixed(1)}</span>
                      <Star
                        size={9}
                        className="fill-[#15803D] text-[#15803D]"
                        aria-hidden="true"
                      />
                      {reviewCount > 0 && (
                        <>
                          <span className="text-neutral-300">|</span>
                          <span className="text-neutral-600">{reviewCount}</span>
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* Compact Brand + 1-Line Title + Price Row */}
                <div className="pt-2 px-0.5">
                  <p className="truncate text-[12px] sm:text-[13px] leading-snug text-[#14120F]">
                    <span className="font-extrabold">
                      {product.brand || "ZEBALPHA"}
                    </span>{" "}
                    <span className="font-normal text-neutral-600">
                      {product.name}
                    </span>
                  </p>

                  <div className="mt-1 flex items-baseline gap-1.5 flex-wrap leading-none">
                    {hasDiscount && (
                      <span className="text-[11.5px] font-medium text-neutral-400 line-through">
                        ₹{mrp.toLocaleString("en-IN")}
                      </span>
                    )}
                    <span className="text-[13.5px] sm:text-sm font-black text-[#111111]">
                      ₹{price.toLocaleString("en-IN")}
                    </span>
                    {hasDiscount && discountPercent > 0 && (
                      <span className="text-[11px] font-bold text-[#15803D]">
                        {discountPercent}% off
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {loadingMore && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:gap-4 mt-4">
          <ProductCardSkeleton count={4} />
        </div>
      )}

      {hasMore && <div ref={observerRef} className="h-10 w-full" />}
    </section>
  );
}
