"use client";

import type { ZebQuickAdMeta, ZebQuickAdPlacement } from "./zebQuickAdEngine";

const VISITOR_STORAGE_KEY = "zq_ad_visitor_id_v1";
const sentImpressions = new Set<string>();

function generateVisitorToken(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `zqv_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  return `zqv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Stable anonymous visitor identifier persisted in localStorage.
 * Powers 24-hour anti-fraud click deduplication and 72-hour ROAS attribution.
 */
export function getOrCreateZebQuickAdVisitorId(): string {
  if (typeof window === "undefined") return "server";
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const fresh = generateVisitorToken();
    window.localStorage.setItem(VISITOR_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return "anon_fallback";
  }
}

function sendBeaconOrKeepalive(payload: Record<string, unknown>): void {
  if (typeof window === "undefined") return;
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/zeb-quick/ads/track", blob)) {
        return;
      }
    }
  } catch {
    // Fall through to keepalive fetch
  }
  try {
    void fetch("/api/zeb-quick/ads/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    });
  } catch {
    // Telemetry must never interrupt customer UX
  }
}

export function trackZebQuickAdClick(params: {
  productId: string;
  adMeta?: ZebQuickAdMeta | null;
  searchQuery?: string;
  userId?: string | null;
}): void {
  if (!params.adMeta?.campaign_id) return;
  const visitorId = getOrCreateZebQuickAdVisitorId();
  sendBeaconOrKeepalive({
    action: "click",
    campaign_id: params.adMeta.campaign_id,
    product_id: params.productId,
    clearing_cpc: params.adMeta.clearing_cpc,
    placement: params.adMeta.placement,
    search_query: params.searchQuery || null,
    visitor_id: visitorId,
    user_id: params.userId || null,
  });
}

export function trackZebQuickAdImpressions(
  products: Array<{
    id: string;
    is_sponsored?: boolean;
    ad_meta?: ZebQuickAdMeta | null;
  }>,
  placement: ZebQuickAdPlacement
): void {
  if (typeof window === "undefined" || !Array.isArray(products) || products.length === 0) return;

  const batch: Array<{ campaign_id: string | null; product_id: string }> = [];
  for (const p of products.slice(0, 24)) {
    if (!p?.id) continue;
    const campaignId = p.is_sponsored && p.ad_meta?.campaign_id ? p.ad_meta.campaign_id : null;
    const dedupeKey = `${placement}|${campaignId || "org"}|${p.id}`;
    if (sentImpressions.has(dedupeKey)) continue;
    sentImpressions.add(dedupeKey);
    batch.push({ campaign_id: campaignId, product_id: p.id });
  }

  if (batch.length === 0) return;
  sendBeaconOrKeepalive({
    action: "impressions",
    placement,
    items: batch,
  });
}
