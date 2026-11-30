"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { useOfficialTheme } from "@/lib/platform";
import { useNetworkAdaptive } from "@/hooks/useNetworkAdaptive";
import { useFirstOrderOffer } from "@/hooks/useFirstOrderOffer";
import { ProductCardSkeleton } from "@/components/skeletons";
import {
  fetchPersonalizedFeedPage,
  trackRecommendationImpressions,
} from "@/lib/recommendationClient";
import type { RecommendedProductCard } from "@/lib/recommendationScoring";
import {
  SmartFeedProductCard,
  type FirstOrderCardOfferInfo,
} from "./SmartFeedProductCard";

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

  const {
    config: firstOrderConfig,
    eligible: isFirstOrderEligible,
    loading: firstOrderLoading,
  } = useFirstOrderOffer();

  const firstOrderOffer = useMemo<FirstOrderCardOfferInfo>(
    () => ({
      active: Boolean(!firstOrderLoading && firstOrderConfig.isActive && isFirstOrderEligible),
      discountAmount: Number(firstOrderConfig.discountAmount || 0),
      minOrderAmount: Number(firstOrderConfig.minOrderAmount || 399),
      code: firstOrderConfig.code || "FIRST100",
    }),
    [firstOrderLoading, firstOrderConfig, isFirstOrderEligible]
  );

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
      className="mt-10 pt-7 border-t border-zinc-800/60"
    >
      <div className="mb-4 sm:mb-5 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <Sparkles
              size={16}
              className={isNativeApp ? "text-[#B45309]" : "text-amber-400"}
            />
            <h2
              className={`text-lg sm:text-2xl font-black tracking-tight ${
                isNativeApp ? "text-[#14120F]" : "text-[#111111]"
              }`}
            >
              More products for you
            </h2>
          </div>
          <p
            className={`text-xs sm:text-sm font-medium mt-0.5 ${
              isNativeApp ? "text-[#6E5D40]" : "text-zinc-500"
            }`}
          >
            Bought together, matching styles & personalized picks
          </p>
        </div>
      </div>

      {loadingInitial ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:gap-4">
          <ProductCardSkeleton count={6} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:gap-4">
          {items.map((product, idx) => (
            <SmartFeedProductCard
              key={product.id}
              product={product}
              index={idx}
              surface="pdp_more_for_you"
              firstOrderOffer={firstOrderOffer}
            />
          ))}
        </div>
      )}

      {loadingMore && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 sm:gap-4 mt-5">
          <ProductCardSkeleton count={4} />
        </div>
      )}

      {hasMore && <div ref={observerRef} className="h-14 w-full" />}
    </section>
  );
}
