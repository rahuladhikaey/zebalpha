"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  getLocalRecentViewedProductIds,
  getOrCreateRecommendationSessionId,
  getRecommendationPlatform,
} from "@/lib/recommendationClient";
import type { RecommendedProductCard } from "@/lib/recommendationScoring";
import { RecommendationCarouselShell } from "./RecommendationCarouselShell";

interface RecentlyViewedSectionProps {
  excludeProductId?: string | null;
}

export function RecentlyViewedSection({
  excludeProductId = null,
}: RecentlyViewedSectionProps) {
  const { user, session } = useAuth();
  const userId = user?.id;
  const accessToken = session?.access_token;
  const [items, setItems] = useState<RecommendedProductCard[]>([]);

  const fetchRecentlyViewed = useCallback(async () => {
    try {
      const sessionId = getOrCreateRecommendationSessionId();
      const platform = getRecommendationPlatform();
      const recentIds = getLocalRecentViewedProductIds();
      if (!sessionId && !userId && recentIds.length === 0) return;

      const params = new URLSearchParams({
        page: "1",
        limit: "12",
        platform,
      });
      if (sessionId) params.set("sessionId", sessionId);
      if (excludeProductId) params.set("exclude", String(excludeProductId));
      if (recentIds.length > 0) params.set("recentIds", recentIds.join(","));

      const headers: Record<string, string> = {};
      if (sessionId) headers["x-zebalpha-session-id"] = sessionId;
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const res = await fetch(
        `/api/recommendations/recently-viewed?${params.toString()}`,
        { headers, cache: "no-store" }
      );
      if (!res.ok) return;

      const json = await res.json();
      if (Array.isArray(json?.items)) {
        setItems(json.items);
      }
    } catch {
      // Fail gracefully
    }
  }, [userId, accessToken, excludeProductId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRecentlyViewed();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRecentlyViewed]);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (
        !detail?.eventType ||
        detail.eventType === "product_viewed" ||
        detail.eventType === "session_merged"
      ) {
        fetchRecentlyViewed();
      }
    };
    const handleVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchRecentlyViewed();
      }
    };
    window.addEventListener("zebalpha:recommendations-updated", handler);
    window.addEventListener("focus", handleVisible);
    document.addEventListener("visibilitychange", handleVisible);
    return () => {
      window.removeEventListener("zebalpha:recommendations-updated", handler);
      window.removeEventListener("focus", handleVisible);
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [fetchRecentlyViewed]);

  if (!items || items.length === 0) {
    return null;
  }

  return (
    <RecommendationCarouselShell
      sectionId="recently-viewed"
      title="Recently Viewed"
      subtitle="Pick up where you left off across Web & App"
      surface="recently_viewed"
      items={items}
    />
  );
}
