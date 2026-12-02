"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  PREBUILT_EXPERIENCE_PRESETS,
  DEFAULT_HOME_SECTIONS,
  DEFAULT_ASSETS,
  DEFAULT_TYPOGRAPHY,
  CustomerActiveExperiencePayload,
  isValidHexColor,
} from "@/lib/experienceThemes";

const DEMS_CACHE_STORAGE_KEY = "zebalpha_dems_active_cache_v4";

function isYellowishHex(color?: string | null): boolean {
  if (!color || typeof color !== "string") return false;
  const trimmed = color.trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (!match) return false;
  let hex = match[1];
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.025) return false;
  const l = (max + min) / 2;
  const s = delta / (1 - Math.abs(2 * l - 1));
  if (s < 0.14) return false;
  let h = 0;
  if (max === r) {
    h = 60 * (((g - b) / delta) % 6);
  } else if (max === g) {
    h = 60 * ((b - r) / delta + 2);
  } else {
    h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;
  // Covers warm cream/beige/champagne, amber-gold, sunny yellow, neon lime-yellow, olive-brown
  return h >= 32 && h <= 82;
}

function sanitizeExperiencePayload(
  exp: CustomerActiveExperiencePayload
): CustomerActiveExperiencePayload {
  const def = PREBUILT_EXPERIENCE_PRESETS[0].theme_tokens;
  const raw = exp.themeTokens || def;
  const primaryBtnWasYellow = isYellowishHex(raw.primaryButtonBg);
  const secondaryBtnWasYellow = isYellowishHex(raw.secondaryButtonBg);

  const sanitizedTokens = {
    ...def,
    ...raw,
    primaryColor: isYellowishHex(raw.primaryColor) ? def.primaryColor : raw.primaryColor || def.primaryColor,
    primaryDark: isYellowishHex(raw.primaryDark) ? def.primaryDark : raw.primaryDark || def.primaryDark,
    primaryLight: isYellowishHex(raw.primaryLight) ? def.primaryLight : raw.primaryLight || def.primaryLight,
    secondaryColor: isYellowishHex(raw.secondaryColor) ? def.secondaryColor : raw.secondaryColor || def.secondaryColor,
    accentColor: isYellowishHex(raw.accentColor) ? def.accentColor : raw.accentColor || def.accentColor,
    backgroundColor: isYellowishHex(raw.backgroundColor) ? "#FFFFFF" : raw.backgroundColor || "#FFFFFF",
    surfaceColor: isYellowishHex(raw.surfaceColor) ? "#F0F9FF" : raw.surfaceColor || "#F0F9FF",
    cardBackground: isYellowishHex(raw.cardBackground) ? "#FFFFFF" : raw.cardBackground || "#FFFFFF",
    primaryText: isYellowishHex(raw.primaryText) ? "#0B1F3A" : raw.primaryText || "#0B1F3A",
    secondaryText: isYellowishHex(raw.secondaryText) ? "#475569" : raw.secondaryText || "#475569",
    borderColor: isYellowishHex(raw.borderColor) ? "#BAE6FD" : raw.borderColor || "#BAE6FD",
    primaryButtonBg: primaryBtnWasYellow ? "#1A63F5" : raw.primaryButtonBg || "#1A63F5",
    primaryButtonText: primaryBtnWasYellow
      ? "#FFFFFF"
      : isYellowishHex(raw.primaryButtonText)
        ? "#FFFFFF"
        : raw.primaryButtonText || "#FFFFFF",
    secondaryButtonBg: secondaryBtnWasYellow ? "#EFF6FF" : raw.secondaryButtonBg || "#EFF6FF",
    secondaryButtonText:
      secondaryBtnWasYellow || isYellowishHex(raw.secondaryButtonText)
        ? "#1D4ED8"
        : raw.secondaryButtonText || "#1D4ED8",
    navBarBg: isYellowishHex(raw.navBarBg) ? "#FFFFFF" : raw.navBarBg || "#FFFFFF",
    navBarIcon: isYellowishHex(raw.navBarIcon) ? "#0B1F3A" : raw.navBarIcon || "#0B1F3A",
    searchBarBg: isYellowishHex(raw.searchBarBg) ? "#FFFFFF" : raw.searchBarBg || "#FFFFFF",
    categoryBarBg: isYellowishHex(raw.categoryBarBg) ? "#F0F9FF" : raw.categoryBarBg || "#F0F9FF",
    priceColor: isYellowishHex(raw.priceColor) ? "#0B1F3A" : raw.priceColor || "#0B1F3A",
    promoBadgeColor: isYellowishHex(raw.promoBadgeColor) ? "#1A63F5" : raw.promoBadgeColor || "#1A63F5",
    warningColor: isYellowishHex(raw.warningColor) ? "#0284C7" : raw.warningColor || "#0284C7",
  };

  return {
    ...exp,
    themeTokens: sanitizedTokens,
  };
}

export const DEFAULT_FALLBACK_EXPERIENCE: CustomerActiveExperiencePayload = {
  version: 1,
  schemaVersion: 1,
  activeExperienceId: PREBUILT_EXPERIENCE_PRESETS[0].id,
  name: PREBUILT_EXPERIENCE_PRESETS[0].name,
  slug: PREBUILT_EXPERIENCE_PRESETS[0].slug,
  festivalName: PREBUILT_EXPERIENCE_PRESETS[0].festival_name,
  experienceType: PREBUILT_EXPERIENCE_PRESETS[0].experience_type,
  isDefault: true,
  timezone: "Asia/Kolkata",
  effectiveStartAt: null,
  effectiveEndAt: null,
  lastUpdatedAt: "2026-11-24T00:00:00.000Z",
  lastPublishedBy: "Super Admin",
  themeTokens: PREBUILT_EXPERIENCE_PRESETS[0].theme_tokens,
  typography: DEFAULT_TYPOGRAPHY,
  assets: DEFAULT_ASSETS,
  homeSections: DEFAULT_HOME_SECTIONS,
  banners: [],
  campaigns: [],
  popups: [],
  announcements: [],
};

interface ExperienceThemeContextValue {
  experience: CustomerActiveExperiencePayload;
  isFestivalOverride: boolean;
  refreshExperience: () => Promise<void>;
}

const ExperienceThemeContext = createContext<ExperienceThemeContextValue>({
  experience: DEFAULT_FALLBACK_EXPERIENCE,
  isFestivalOverride: false,
  refreshExperience: async () => {},
});

function validateExperiencePayload(raw: any): raw is CustomerActiveExperiencePayload {
  if (!raw || typeof raw !== "object") return false;
  if (typeof raw.version !== "number" || !raw.activeExperienceId) return false;
  if (!raw.themeTokens || typeof raw.themeTokens !== "object") return false;
  if (!isValidHexColor(raw.themeTokens.primaryColor)) return false;
  return true;
}

export function applyThemeCssVariables(rawExp: CustomerActiveExperiencePayload) {
  if (typeof document === "undefined") return;
  const exp = sanitizeExperiencePayload(rawExp);
  const root = document.documentElement;
  const t = exp.themeTokens || DEFAULT_FALLBACK_EXPERIENCE.themeTokens;
  const art = exp.assets || DEFAULT_ASSETS;
  const defTokens = DEFAULT_FALLBACK_EXPERIENCE.themeTokens;

  // Determine whether any visual token or festival identity differs from default everyday Sky/Royal Blue
  const isCustomOrFestival =
    !exp.isDefault ||
    exp.activeExperienceId !== "exp_default_zebalpha" ||
    t.primaryColor.toLowerCase() !== defTokens.primaryColor.toLowerCase() ||
    t.secondaryColor.toLowerCase() !== defTokens.secondaryColor.toLowerCase() ||
    t.backgroundColor.toLowerCase() !== defTokens.backgroundColor.toLowerCase();

  root.style.setProperty("--dems-primary", t.primaryColor);
  root.style.setProperty("--dems-primary-dark", t.primaryDark);
  root.style.setProperty("--dems-primary-light", t.primaryLight);
  root.style.setProperty("--dems-secondary", t.secondaryColor);
  root.style.setProperty("--dems-accent", t.accentColor);
  root.style.setProperty("--dems-bg", t.backgroundColor);
  root.style.setProperty("--dems-surface", t.surfaceColor);
  root.style.setProperty("--dems-card-bg", t.cardBackground);
  root.style.setProperty("--dems-text-primary", t.primaryText);
  root.style.setProperty("--dems-text-secondary", t.secondaryText);
  root.style.setProperty("--dems-border", t.borderColor);
  root.style.setProperty("--dems-btn-primary-bg", t.primaryButtonBg);
  root.style.setProperty("--dems-btn-primary-text", t.primaryButtonText);
  root.style.setProperty("--dems-btn-secondary-bg", t.secondaryButtonBg);
  root.style.setProperty("--dems-btn-secondary-text", t.secondaryButtonText);
  root.style.setProperty("--dems-nav-bg", t.navBarBg);
  root.style.setProperty("--dems-nav-icon", t.navBarIcon);
  root.style.setProperty("--dems-search-bg", t.searchBarBg);
  root.style.setProperty("--dems-cat-bg", t.categoryBarBg);
  root.style.setProperty("--dems-price-color", t.priceColor);
  root.style.setProperty("--dems-discount-badge", t.discountBadgeColor);
  root.style.setProperty("--dems-promo-badge", t.promoBadgeColor);

  // Also bridge to existing --za-* global variables so legacy surfaces match seamlessly
  root.style.setProperty("--za-bg", t.backgroundColor);
  root.style.setProperty("--za-surface", t.surfaceColor);
  root.style.setProperty("--za-ink", t.primaryText);
  root.style.setProperty("--za-ink-muted", t.secondaryText);
  root.style.setProperty("--za-gold", t.accentColor);
  root.style.setProperty("--za-gold-deep", t.primaryColor);

  if (art.headerArtworkUrl) {
    root.style.setProperty("--dems-header-artwork", `url('${art.headerArtworkUrl}')`);
  } else {
    root.style.setProperty("--dems-header-artwork", "url('/festive-header-bg.jpg')");
  }

  root.setAttribute("data-dems-experience", exp.slug || "default-zebalpha");
  root.setAttribute("data-dems-version", String(exp.version || 1));
  root.setAttribute("data-dems-custom", isCustomOrFestival ? "true" : "false");
}

export function ExperienceThemeProvider({
  children,
  initialExperience,
}: {
  children: React.ReactNode;
  initialExperience?: CustomerActiveExperiencePayload | null;
}) {
  const [experience, setExperience] = useState<CustomerActiveExperiencePayload>(() => {
    if (initialExperience && validateExperiencePayload(initialExperience)) {
      return sanitizeExperiencePayload(initialExperience);
    }
    if (typeof window !== "undefined") {
      try {
        const cachedRaw = window.localStorage.getItem(DEMS_CACHE_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (validateExperiencePayload(parsed)) {
            const endMs = parsed.effectiveEndAt ? new Date(parsed.effectiveEndAt).getTime() : null;
            if (parsed.isDefault || !endMs || Number.isNaN(endMs) || endMs > Date.now()) {
              return sanitizeExperiencePayload(parsed);
            }
          }
        }
      } catch {
        // Ignore storage read failure
      }
    }
    return DEFAULT_FALLBACK_EXPERIENCE;
  });

  const [isPreviewMode, setIsPreviewMode] = useState(false);

  // Listen for live unsaved draft updates from SuperAdmin Studio iframe (?dems_preview=1)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("dems_preview") !== "1") return;

    setIsPreviewMode(true);

    const isAllowedPreviewOrigin = (origin: string) => {
      if (!origin) return false;
      if (origin === window.location.origin) return true;
      if (/^https:\/\/([a-z0-9-]+\.)*zebalpha\.shop$/i.test(origin)) return true;
      if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
      return false;
    };

    const handlePreviewMessage = (event: MessageEvent) => {
      if (!isAllowedPreviewOrigin(event.origin)) return;
      if (event.data?.type !== "ZEBALPHA_DEMS_PREVIEW") return;
      const incoming = event.data?.payload;
      if (validateExperiencePayload(incoming)) {
        const cleaned = sanitizeExperiencePayload(incoming);
        setExperience(cleaned);
        applyThemeCssVariables(cleaned);
      }
    };

    window.addEventListener("message", handlePreviewMessage);
    try {
      window.parent?.postMessage({ type: "ZEBALPHA_DEMS_PREVIEW_READY" }, "*");
    } catch {}

    return () => {
      window.removeEventListener("message", handlePreviewMessage);
    };
  }, []);

  // Sync if SSR prop updates (skipped in live preview mode so draft is preserved)
  useEffect(() => {
    if (isPreviewMode) return;
    if (initialExperience && validateExperiencePayload(initialExperience)) {
      const cleanedInitial = sanitizeExperiencePayload(initialExperience);
      setExperience((prev) => {
        if (
          Number(cleanedInitial.version) >= Number(prev.version) ||
          cleanedInitial.activeExperienceId !== prev.activeExperienceId
        ) {
          applyThemeCssVariables(cleanedInitial);
          try {
            window.localStorage.setItem(
              DEMS_CACHE_STORAGE_KEY,
              JSON.stringify(cleanedInitial)
            );
          } catch {}
          return cleanedInitial;
        }
        return prev;
      });
    }
  }, [initialExperience, isPreviewMode]);

  useEffect(() => {
    applyThemeCssVariables(experience);
  }, [experience]);

  const lastSyncAtRef = React.useRef<number>(0);

  const syncRemoteExperience = useCallback(
    async (forceFull = false) => {
      if (isPreviewMode) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }

      const now = Date.now();
      // Throttle non-forced syncs to at most once every 3 minutes to save Vercel Fluid CPU
      if (!forceFull && now - lastSyncAtRef.current < 180_000) {
        return;
      }
      lastSyncAtRef.current = now;

      try {
        if (!forceFull) {
          const verRes = await fetch("/api/v1/app/experience/version");
          if (verRes.ok) {
            const verJson = await verRes.json();
            if (
              verJson?.success &&
              Number(verJson.version) === Number(experience.version) &&
              verJson.activeExperienceId === experience.activeExperienceId
            ) {
              return;
            }
          }
        }

        const fullRes = await fetch("/api/v1/app/experience/current");
        if (!fullRes.ok) return;
        const fullJson = await fullRes.json();
        if (fullJson?.success && validateExperiencePayload(fullJson.data)) {
          const cleanedRemote = sanitizeExperiencePayload(fullJson.data);
          setExperience(cleanedRemote);
          applyThemeCssVariables(cleanedRemote);
          try {
            window.localStorage.setItem(
              DEMS_CACHE_STORAGE_KEY,
              JSON.stringify(cleanedRemote)
            );
          } catch {
            // Ignore quota error
          }
        }
      } catch {
        // Preserve last valid cached configuration silently
      }
    },
    [experience.version, experience.activeExperienceId, isPreviewMode]
  );

  useEffect(() => {
    if (isPreviewMode) return;
    // Check lightweight Edge-cached version first on boot instead of unconditional full fetch
    syncRemoteExperience(false);

    // Poll every 10 minutes while visible (Edge CDN serves 99%+ of version checks at 0ms CPU)
    const pollTimer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        syncRemoteExperience(false);
      }
    }, 600_000);

    const handleOnline = () => syncRemoteExperience(true);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncRemoteExperience(false);
      }
    };

    window.addEventListener("online", handleOnline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener("online", handleOnline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [syncRemoteExperience, isPreviewMode]);

  const defTokens = DEFAULT_FALLBACK_EXPERIENCE.themeTokens;
  const hasAnyTokenChange = (Object.keys(defTokens) as Array<keyof typeof defTokens>).some(
    (k) =>
      String(experience.themeTokens?.[k] || "").toLowerCase() !==
      String(defTokens[k] || "").toLowerCase()
  );
  const isFestivalOverride =
    !experience.isDefault ||
    experience.activeExperienceId !== "exp_default_zebalpha" ||
    hasAnyTokenChange;

  return (
    <ExperienceThemeContext.Provider
      value={{
        experience,
        isFestivalOverride,
        refreshExperience: () => syncRemoteExperience(true),
      }}
    >
      {children}
    </ExperienceThemeContext.Provider>
  );
}

export function useExperienceTheme() {
  return useContext(ExperienceThemeContext);
}
