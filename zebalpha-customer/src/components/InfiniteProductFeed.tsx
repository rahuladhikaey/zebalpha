"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Product } from "@/lib/types";
import { ProductCardSkeleton } from "@/components/skeletons";
import { useScrollRestoration } from "@/hooks/useScrollRestoration";
import { useNetworkAdaptive } from "@/hooks/useNetworkAdaptive";
import { useFirstOrderOffer } from "@/hooks/useFirstOrderOffer";
import { fetchPersonalizedFeedPage } from "@/lib/recommendationClient";
import {
  SmartFeedProductCard,
  type FirstOrderCardOfferInfo,
} from "@/components/recommendations/SmartFeedProductCard";

interface InfiniteProductFeedProps {
  initialProducts: Product[];
  brandFilter?: string;
}

export function InfiniteProductFeed({
  initialProducts = [],
  brandFilter,
}: InfiniteProductFeedProps) {
  useScrollRestoration("home_feed");
  const { recommendedBatchSize, prefetchMargin, isOnline } = useNetworkAdaptive();
  const currentBatchSize = isOnline ? recommendedBatchSize : 20;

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

  const cleanInitial = initialProducts || [];
  const [products, setProducts] = useState<Product[]>(cleanInitial);
  const [feedPage, setFeedPage] = useState<number>(1);
  const [usePersonalizedApi, setUsePersonalizedApi] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(cleanInitial.length >= 16);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [nextCursor, setNextCursor] = useState<string | null>(() => {
    if (cleanInitial.length >= 20) {
      const last = cleanInitial[cleanInitial.length - 1];
      if (last?.created_at && last?.id && typeof window !== "undefined") {
        try {
          return window.btoa(JSON.stringify({ createdAt: last.created_at, id: String(last.id) }));
        } catch {
          return null;
        }
      }
    }
    return null;
  });

  const observerRef = useRef<HTMLDivElement | null>(null);

  // Sync SSR initial products when route params change
  useEffect(() => {
    const clean = initialProducts || [];
    if (clean.length > 0) {
      setProducts(clean);
      setFeedPage(1);
      setHasMore(clean.length >= 16);
      if (clean.length >= 20) {
        const last = clean[clean.length - 1];
        if (last?.created_at && last?.id && typeof window !== "undefined") {
          try {
            setNextCursor(
              window.btoa(JSON.stringify({ createdAt: last.created_at, id: String(last.id) }))
            );
          } catch {
            setNextCursor(null);
          }
        }
      } else {
        setNextCursor(null);
      }
    }
  }, [initialProducts]);

  // Background personalization & Smart Badge enrichment (zero SSR TTFB regression)
  useEffect(() => {
    let isMounted = true;

    (async () => {
      const feedRes = await fetchPersonalizedFeedPage({
        page: 1,
        limit: Math.max(20, currentBatchSize),
        brandFilter,
      });

      if (!isMounted) return;

      if (feedRes.items.length > 0) {
        setUsePersonalizedApi(true);
        if (feedRes.personalized || products.length === 0) {
          // Warm user: reorder feed using 70/20/10 personalized interleaving
          setProducts(feedRes.items);
        } else {
          // Cold start: enrich existing SSR order with real Smart Badges & verified ratings without layout jump
          const metaById = new Map(feedRes.items.map((it) => [String(it.id), it]));
          setProducts((prev) =>
            prev.map((p) => {
              const rich = metaById.get(String(p.id));
              if (!rich) return p;
              return {
                ...p,
                smart_badge: rich.smart_badge || p.smart_badge,
                badge_label: rich.badge_label || p.badge_label,
                rating: rich.rating ?? p.rating,
                review_count: rich.review_count ?? p.review_count,
                five_star_count: rich.five_star_count ?? p.five_star_count,
                color_count: rich.color_count ?? p.color_count,
              };
            })
          );
        }
        setFeedPage(1);
        setHasMore(feedRes.hasMore);
        return;
      }

      // Fallback if SSR was empty and feed snapshot is still warming
      if (products.length === 0) {
        try {
          const params = new URLSearchParams({ limit: String(currentBatchSize) });
          if (brandFilter) params.set("brand", brandFilter);
          const res = await fetch(`/api/products?${params.toString()}`);
          if (!res.ok || !isMounted) return;
          const json = await res.json();
          const rows = Array.isArray(json?.items) ? json.items : [];
          if (rows.length > 0) {
            setProducts(rows);
            setNextCursor(json?.nextCursor || null);
            setHasMore(Boolean(json?.hasMore));
          }
        } catch {
          // Non-fatal fallback
        }
      }
    })();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brandFilter]);

  const loadMoreProducts = useCallback(async () => {
    if (isLoadingMore || !hasMore) return;

    setIsLoadingMore(true);
    try {
      if (usePersonalizedApi) {
        const nextPage = feedPage + 1;
        const feedRes = await fetchPersonalizedFeedPage({
          page: nextPage,
          limit: currentBatchSize,
          brandFilter,
        });

        if (feedRes.items.length > 0) {
          setProducts((prev) => {
            const existingIds = new Set(prev.map((p) => String(p.id)));
            const uniqueNew = feedRes.items.filter((p) => !existingIds.has(String(p.id)));
            return [...prev, ...uniqueNew];
          });
          setFeedPage(nextPage);
          setHasMore(feedRes.hasMore);
          return;
        }
        // If snapshot pages exhausted, check if cursor catalog has any older items
        if (!nextCursor) {
          setHasMore(false);
          return;
        }
      }

      if (!nextCursor) {
        setHasMore(false);
        return;
      }

      const params = new URLSearchParams({
        limit: String(currentBatchSize),
        cursor: nextCursor,
      });
      if (brandFilter) params.set("brand", brandFilter);

      const res = await fetch(`/api/products?${params.toString()}`);
      if (!res.ok) {
        setHasMore(false);
        return;
      }

      const json = await res.json();
      const rows: Product[] = Array.isArray(json?.items) ? json.items : [];

      if (rows.length > 0) {
        setProducts((prev) => {
          const existingIds = new Set(prev.map((p) => String(p.id)));
          const uniqueNew = rows.filter((p) => !existingIds.has(String(p.id)));
          return [...prev, ...uniqueNew];
        });
        setNextCursor(json?.nextCursor || null);
        setHasMore(Boolean(json?.hasMore) && Boolean(json?.nextCursor));
      } else {
        setHasMore(false);
        setNextCursor(null);
      }
    } catch {
      setHasMore(false);
    } finally {
      setIsLoadingMore(false);
    }
  }, [
    isLoadingMore,
    hasMore,
    usePersonalizedApi,
    feedPage,
    currentBatchSize,
    brandFilter,
    nextCursor,
  ]);

  useEffect(() => {
    const sentinel = observerRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore && isOnline) {
          void loadMoreProducts();
        }
      },
      { rootMargin: prefetchMargin }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [loadMoreProducts, hasMore, isLoadingMore, prefetchMargin, isOnline]);

  useEffect(() => {
    const handleReviewUpdated = (event: Event) => {
      const detail = (event as CustomEvent)?.detail;
      if (!detail?.productId || !detail?.summary) return;
      const targetId = String(detail.productId);
      setProducts((prev) =>
        prev.map((p) =>
          String(p.id) === targetId
            ? {
                ...p,
                rating: Number(detail.summary.rating ?? detail.summary.average ?? 0),
                review_count: Number(detail.summary.review_count ?? detail.summary.count ?? 0),
              }
            : p
        )
      );
    };
    window.addEventListener("zebalpha:review-updated", handleReviewUpdated);
    return () => window.removeEventListener("zebalpha:review-updated", handleReviewUpdated);
  }, []);

  return (
    <div className="w-full">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 min-[1920px]:grid-cols-6 sm:gap-4 lg:gap-5">
        {products.map((product, idx) => (
          <SmartFeedProductCard
            key={product.id}
            product={product}
            index={idx}
            surface="personalized_feed"
            firstOrderOffer={firstOrderOffer}
          />
        ))}
      </div>

      {isLoadingMore && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 min-[1920px]:grid-cols-6 sm:gap-4 lg:gap-5 mt-6">
          <ProductCardSkeleton count={4} />
        </div>
      )}

      {hasMore && <div ref={observerRef} className="h-14 w-full" />}
    </div>
  );
}
