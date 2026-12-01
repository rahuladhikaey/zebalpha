"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronRight, History } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useOfficialTheme } from "@/lib/platform";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";
import {
  fetchStillLookingClusters,
  trackRecommendationEvent,
} from "@/lib/recommendationClient";
import type { StillLookingCluster } from "@/lib/recommendationScoring";

interface StillLookingRailProps {
  title?: string;
}

export function StillLookingRail({
  title = "Still looking for these?",
}: StillLookingRailProps) {
  const { user } = useAuth();
  const isNativeApp = useOfficialTheme();
  const { experience, isFestivalOverride } = useExperienceTheme();
  const t = experience.themeTokens;

  const [clusters, setClusters] = useState<StillLookingCluster[]>([]);

  const loadClusters = useCallback(async () => {
    const res = await fetchStillLookingClusters(8);
    if (res.clusters && res.clusters.length >= 2) {
      setClusters(res.clusters);
    } else {
      setClusters([]);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadClusters();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadClusters, user?.id]);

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
        void loadClusters();
      }
    };
    const handleReturnToHome = () => {
      if (document.visibilityState === "visible") {
        void loadClusters();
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
  }, [loadClusters]);

  // Cold-start visitors with < 2 unfinished intents see zero empty space
  if (clusters.length < 2) {
    return null;
  }

  return (
    <section
      aria-label="Continue your recent shopping"
      className="mt-3.5 sm:mt-5 animate-in fade-in duration-300"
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
        className={`rounded-2xl sm:rounded-3xl border p-3 sm:p-4 ${
          isNativeApp
            ? "bg-gradient-to-r from-[#F9F3E3] via-[#FDF9EE] to-[#F6EED8] border-[#E5CFA0] shadow-[0_6px_20px_rgba(166,124,28,0.07)]"
            : "bg-neutral-900/75 border-neutral-800/90 shadow-lg"
        }`}
      >
        {/* Header Row */}
        <div className="mb-2.5 sm:mb-3 flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                isNativeApp
                  ? "bg-[#EFE1BA] text-[#7A5306]"
                  : "bg-white/10 text-amber-300"
              }`}
            >
              <History size={13} strokeWidth={2.5} />
            </span>
            <h2
              style={isNativeApp && isFestivalOverride ? { color: t.primaryText } : undefined}
              className={`text-sm sm:text-base font-extrabold tracking-tight truncate ${
                isNativeApp ? "text-[#14120F]" : "text-white"
              }`}
            >
              {title}
            </h2>
          </div>
          <span
            className={`text-[10px] sm:text-[11px] font-bold shrink-0 ${
              isNativeApp ? "text-[#7A6848]" : "text-neutral-400"
            }`}
          >
            Pick up where you left off
          </span>
        </div>

        {/* Horizontal Snap Resumption Cards */}
        <div className="flex items-stretch gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-0.5">
          {clusters.map((cluster, idx) => {
            const optimizedImg = IMAGE_VARIANTS.productGridCard(cluster.image_url);
            return (
              <Link
                key={cluster.id}
                href={cluster.href}
                onClick={() => {
                  void trackRecommendationEvent({
                    eventType: "recommendation_clicked",
                    recommendationSurface: "still_looking_rail",
                    recommendationStrategy: "browsing_affinity",
                    metadata: {
                      cluster_id: cluster.id,
                      cluster_title: cluster.title,
                      position: idx,
                    },
                  });
                }}
                className={`group snap-start shrink-0 w-[112px] sm:w-[132px] md:w-[144px] rounded-xl sm:rounded-2xl border p-1.5 sm:p-2 flex flex-col transition-all duration-200 active:scale-[0.97] ${
                  isNativeApp
                    ? "bg-[#FFFFFF] border-[#E7D8B1] hover:border-[#C28D12] shadow-sm"
                    : "bg-neutral-950/90 border-neutral-800 hover:border-white/35"
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-lg sm:rounded-xl bg-neutral-900/10">
                  <Image
                    src={optimizedImg}
                    alt={cluster.title}
                    fill
                    sizes="144px"
                    loading="lazy"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="mt-1.5 px-0.5 flex flex-col flex-1 justify-between">
                  <p
                    className={`text-[11.5px] sm:text-xs font-extrabold leading-tight line-clamp-1 ${
                      isNativeApp ? "text-[#14120F]" : "text-white"
                    }`}
                  >
                    {cluster.title}
                  </p>
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-bold truncate ${
                        isNativeApp ? "text-[#8A5A00]" : "text-amber-300/90"
                      }`}
                    >
                      {cluster.subtitle}
                    </span>
                    <ChevronRight
                      size={11}
                      className={`shrink-0 transition-transform group-hover:translate-x-0.5 ${
                        isNativeApp ? "text-[#7A6848]" : "text-neutral-500"
                      }`}
                    />
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
