"use client";

import { checkIsNativeApp } from "@/lib/platform";
import { supabase } from "@/lib/supabaseClient";
import type {
  RecommendationEventType,
  RecommendationPlatform,
  RecommendationStrategy,
  RecommendationSurface,
  RecommendedProductCard,
  StillLookingCluster,
} from "@/lib/recommendationScoring";

const VISITOR_STORAGE_KEY = "zebalpha_visitor_id";
const LEGACY_SESSION_KEY = "zebalpha_client_session_id";
const VISITOR_COOKIE_NAME = "zba_visitor_id";
const RECENT_VIEWS_STORAGE_KEY = "zebalpha_recent_viewed_ids_v1";
const SESSION_REGEX = /^[a-zA-Z0-9_\-\.]{8,128}$/;

export function recordLocalRecentViewedProduct(productId?: string | number | null): void {
  if (typeof window === "undefined" || productId == null) return;
  const pid = String(productId).trim();
  if (!pid) return;
  try {
    const raw = window.localStorage.getItem(RECENT_VIEWS_STORAGE_KEY);
    const parsed: string[] = raw ? JSON.parse(raw) : [];
    const next = [pid, ...parsed.filter((id) => id && id !== pid)].slice(0, 8);
    window.localStorage.setItem(RECENT_VIEWS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors in restricted webviews
  }
}

export function getLocalRecentViewedProductIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_VIEWS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.map((id) => String(id).trim()).filter(Boolean).slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function generateVisitorId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 10)}`;
  return `zba_v_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

function writeVisitorCookie(id: string) {
  if (typeof document === "undefined") return;
  try {
    const isHttps = typeof window !== "undefined" && window.location.protocol === "https:";
    document.cookie = `${VISITOR_COOKIE_NAME}=${encodeURIComponent(id)}; Path=/; Max-Age=2592000; SameSite=Lax${isHttps ? "; Secure" : ""}`;
  } catch {
    // Ignore cookie errors in restricted webviews
  }
}

/**
 * Returns a persistent cross-session visitor ID stored across localStorage,
 * sessionStorage, and first-party cookie so both Web tabs and Android WebView share continuity.
 */
export function getOrCreateRecommendationSessionId(): string {
  if (typeof window === "undefined") return "";

  try {
    const existingLocal = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existingLocal && SESSION_REGEX.test(existingLocal)) {
      window.sessionStorage.setItem(LEGACY_SESSION_KEY, existingLocal);
      writeVisitorCookie(existingLocal);
      return existingLocal;
    }

    const existingSession = window.sessionStorage.getItem(LEGACY_SESSION_KEY);
    if (existingSession && SESSION_REGEX.test(existingSession)) {
      window.localStorage.setItem(VISITOR_STORAGE_KEY, existingSession);
      writeVisitorCookie(existingSession);
      return existingSession;
    }

    const created = generateVisitorId();
    window.localStorage.setItem(VISITOR_STORAGE_KEY, created);
    window.sessionStorage.setItem(LEGACY_SESSION_KEY, created);
    writeVisitorCookie(created);
    return created;
  } catch {
    return generateVisitorId();
  }
}

export function getRecommendationPlatform(): RecommendationPlatform {
  return checkIsNativeApp() ? "android" : "website";
}

function notifyRecommendationListeners(eventType: string) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(
      new CustomEvent("zebalpha:recommendations-updated", { detail: { eventType } })
    );
  } catch {
    // Ignore DOM event errors
  }
}

export interface TrackEventInput {
  eventType: RecommendationEventType;
  productId?: string | number | null;
  categoryId?: string | number | null;
  searchQuery?: string | null;
  recommendationSurface?: RecommendationSurface | null;
  recommendationStrategy?: string | null;
  metadata?: Record<string, unknown>;
}

/**
 * Non-blocking behavioral event reporter shared by Website and Capacitor Android App.
 */
export async function trackRecommendationEvent(input: TrackEventInput): Promise<void> {
  if (typeof window === "undefined") return;
  if (
    input.productId != null &&
    (input.eventType === "product_viewed" ||
      input.eventType === "wishlist_added" ||
      input.eventType === "cart_added" ||
      input.eventType === "recommendation_clicked")
  ) {
    recordLocalRecentViewedProduct(input.productId);
  }
  const sessionId = getOrCreateRecommendationSessionId();
  if (!sessionId) return;

  try {
    await fetch("/api/recommendations/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        sessionId,
        platform: getRecommendationPlatform(),
        eventType: input.eventType,
        productId: input.productId != null ? String(input.productId) : null,
        categoryId: input.categoryId != null ? String(input.categoryId) : null,
        searchQuery: input.searchQuery || null,
        recommendationSurface: input.recommendationSurface || null,
        recommendationStrategy: input.recommendationStrategy || null,
        metadata: input.metadata || {},
      }),
    });
    notifyRecommendationListeners(input.eventType);
  } catch {
    // Telemetry failures never affect storefront UX
  }
}

/**
 * Non-blocking impression batch tracker.
 */
export async function trackRecommendationImpressions(
  surface: RecommendationSurface,
  items: Array<{ productId: string; categoryId?: string | null; strategy?: string; positionIndex?: number }>
): Promise<void> {
  if (typeof window === "undefined" || !items || items.length === 0) return;
  const sessionId = getOrCreateRecommendationSessionId();
  if (!sessionId) return;

  try {
    await fetch("/api/recommendations/impressions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        sessionId,
        platform: getRecommendationPlatform(),
        surface,
        items,
      }),
    });
  } catch {
    // Telemetry failures never affect storefront UX
  }
}

/**
 * Records a recommendation card click before navigation.
 */
export async function trackRecommendationClick(params: {
  productId: string | number;
  categoryId?: string | number | null;
  surface: RecommendationSurface;
  strategy?: string | null;
  positionIndex?: number;
}): Promise<void> {
  if (typeof window === "undefined") return;
  const sessionId = getOrCreateRecommendationSessionId();
  if (!sessionId) return;

  try {
    await fetch("/api/recommendations/click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        sessionId,
        platform: getRecommendationPlatform(),
        productId: String(params.productId),
        categoryId: params.categoryId != null ? String(params.categoryId) : null,
        surface: params.surface,
        strategy: params.strategy || "hybrid",
        positionIndex: params.positionIndex ?? 0,
      }),
    });
  } catch {
    // Ignore telemetry errors
  }
}

/**
 * Merges the current visitor session activity into the newly logged-in customer account.
 */
export async function mergeAnonymousRecommendationSession(accessToken?: string | null): Promise<void> {
  if (typeof window === "undefined") return;
  const sessionId = getOrCreateRecommendationSessionId();
  if (!sessionId) return;

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    await fetch("/api/recommendations/merge-session", {
      method: "POST",
      headers,
      body: JSON.stringify({
        sessionId,
        platform: getRecommendationPlatform(),
      }),
    });
    notifyRecommendationListeners("session_merged");
  } catch {
    // Non-blocking login sync
  }
}

export async function buildRecommendationActorHeaders(): Promise<{
  sessionId: string;
  platform: RecommendationPlatform;
  headers: Record<string, string>;
}> {
  const sessionId = getOrCreateRecommendationSessionId();
  const platform = getRecommendationPlatform();
  const headers: Record<string, string> = {
    "x-zebalpha-platform": platform,
  };
  if (sessionId) {
    headers["x-zebalpha-session-id"] = sessionId;
  }
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Anonymous visitor
  }
  return { sessionId, platform, headers };
}

export async function fetchStillLookingClusters(limit = 8): Promise<{
  clusters: StillLookingCluster[];
  personalized: boolean;
}> {
  if (typeof window === "undefined") {
    return { clusters: [], personalized: false };
  }
  try {
    const { sessionId, platform, headers } = await buildRecommendationActorHeaders();
    const recentIds = getLocalRecentViewedProductIds();
    const qs = new URLSearchParams({
      limit: String(limit),
      platform,
    });
    if (sessionId) qs.set("sessionId", sessionId);
    if (recentIds.length > 0) qs.set("recentIds", recentIds.join(","));

    const res = await fetch(`/api/recommendations/still-looking?${qs.toString()}`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) return { clusters: [], personalized: false };
    const json = await res.json();
    return {
      clusters: Array.isArray(json?.clusters) ? json.clusters : [],
      personalized: Boolean(json?.personalized),
    };
  } catch {
    return { clusters: [], personalized: false };
  }
}

export async function fetchForYouRecommendations(params?: {
  page?: number;
  limit?: number;
  excludeIds?: string[];
}): Promise<{
  items: RecommendedProductCard[];
  total: number;
  hasMore: boolean;
  strategy: RecommendationStrategy;
  personalized: boolean;
}> {
  if (typeof window === "undefined") {
    return { items: [], total: 0, hasMore: false, strategy: "trending_fallback", personalized: false };
  }
  try {
    const { sessionId, platform, headers } = await buildRecommendationActorHeaders();
    const recentIds = getLocalRecentViewedProductIds();
    const qs = new URLSearchParams({
      page: String(params?.page ?? 1),
      limit: String(params?.limit ?? 6),
      platform,
    });
    if (sessionId) qs.set("sessionId", sessionId);
    if (recentIds.length > 0) qs.set("recentIds", recentIds.join(","));
    if (params?.excludeIds && params.excludeIds.length > 0) {
      qs.set("exclude", params.excludeIds.slice(0, 12).join(","));
    }

    const res = await fetch(`/api/recommendations/for-you?${qs.toString()}`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) {
      return { items: [], total: 0, hasMore: false, strategy: "trending_fallback", personalized: false };
    }
    const json = await res.json();
    return {
      items: Array.isArray(json?.items) ? json.items : [],
      total: Number(json?.total || 0),
      hasMore: Boolean(json?.hasMore),
      strategy: json?.strategy || "trending_fallback",
      personalized: Boolean(json?.personalized),
    };
  } catch {
    return { items: [], total: 0, hasMore: false, strategy: "trending_fallback", personalized: false };
  }
}

export async function fetchPersonalizedFeedPage(params?: {
  page?: number;
  limit?: number;
  brandFilter?: string;
  seedProductId?: string | number | null;
  excludeIds?: string[];
}): Promise<{
  items: RecommendedProductCard[];
  total: number;
  hasMore: boolean;
  personalized: boolean;
}> {
  if (typeof window === "undefined") {
    return { items: [], total: 0, hasMore: false, personalized: false };
  }
  try {
    const { sessionId, platform, headers } = await buildRecommendationActorHeaders();
    const recentIds = getLocalRecentViewedProductIds();
    const qs = new URLSearchParams({
      page: String(params?.page ?? 1),
      limit: String(params?.limit ?? 20),
      platform,
    });
    if (sessionId) qs.set("sessionId", sessionId);
    if (recentIds.length > 0) qs.set("recentIds", recentIds.join(","));
    if (params?.brandFilter) qs.set("brand", params.brandFilter);
    if (params?.seedProductId != null && String(params.seedProductId).trim()) {
      qs.set("seedProductId", String(params.seedProductId).trim());
    }
    if (params?.excludeIds && params.excludeIds.length > 0) {
      qs.set("exclude", params.excludeIds.slice(0, 12).join(","));
    }

    const res = await fetch(`/api/recommendations/feed?${qs.toString()}`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) {
      return { items: [], total: 0, hasMore: false, personalized: false };
    }
    const json = await res.json();
    return {
      items: Array.isArray(json?.items) ? json.items : [],
      total: Number(json?.total || 0),
      hasMore: Boolean(json?.hasMore),
      personalized: Boolean(json?.personalized),
    };
  } catch {
    return { items: [], total: 0, hasMore: false, personalized: false };
  }
}
