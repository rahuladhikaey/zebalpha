"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";

export const ZEBALPHA_EXPLICIT_STORE_KEY = "zebalpha_explicit_main_store_v1";
export const ZEBQUICK_COLD_BOOT_ROUTED_KEY = "zebquick_cold_boot_routed_v1";

function isAndroidNativeShell(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {}
  try {
    const ua = navigator.userAgent || "";
    const isWebViewUa =
      ua.includes("Android") && ua.includes("Version/") && !ua.includes("Chrome/");
    return (
      ua.includes("ZEBALPHA_ANDROID_APP") ||
      ua.includes("Capacitor") ||
      ua.includes("; wv") ||
      isWebViewUa ||
      window.location.search.includes("view=app")
    );
  } catch {
    return false;
  }
}

/**
 * Android App ONLY Cold-Launch Router:
 * - Zero effect on desktop/mobile web browsers or search crawlers.
 * - Ensures existing & new Android App builds open directly into ZebQuick (/zeb-quick)
 *   on cold boot, while honoring explicit user switches to ZebAlpha (/?store=zebalpha)
 *   and never interfering with deep links (/products/*, /cart, /profile/*, etc.).
 */
export function AndroidZebQuickDefaultRouter() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isAndroidNativeShell()) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get("store") === "zebalpha") {
      try {
        sessionStorage.setItem(ZEBALPHA_EXPLICIT_STORE_KEY, "1");
        sessionStorage.setItem(ZEBQUICK_COLD_BOOT_ROUTED_KEY, "1");
      } catch {}
      return;
    }

    if (pathname !== "/") return;

    try {
      const explicitMain = sessionStorage.getItem(ZEBALPHA_EXPLICIT_STORE_KEY) === "1";
      const alreadyRouted = sessionStorage.getItem(ZEBQUICK_COLD_BOOT_ROUTED_KEY) === "1";
      if (explicitMain || alreadyRouted) return;

      sessionStorage.setItem(ZEBQUICK_COLD_BOOT_ROUTED_KEY, "1");
      const preserveView = params.get("view") === "app" ? "?view=app" : "";
      router.replace(`/zeb-quick${preserveView}`);
    } catch {}
  }, [pathname, router]);

  return null;
}
