"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

const SPLASH_PLAYED_SESSION_KEY = "zebalpha_launch_video_splash_v2_played";
const SPLASH_VIDEO_SRC = "/zebalpha-splash.mp4";

function detectAndroidAppShell(): boolean {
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
 * Official ZebAlpha App Launch Video Splash Controller (Android App Only — Zero Splash on Website).
 *
 * Plays `/zebalpha-splash.mp4` (zebalpha_splash_v2.mp4) once per native app launch session,
 * seamlessly dismissing Android's static cold-start splash the moment video playback starts,
 * then smoothly fading out into the live ZebAlpha storefront.
 */
export function AppLaunchSplashController() {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const nativeHiddenRef = useRef(false);
  const dismissedRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hideNativeSplash = useCallback(() => {
    if (nativeHiddenRef.current) return;
    nativeHiddenRef.current = true;
    try {
      SplashScreen.hide({ fadeOutDuration: 180 }).catch(() => {});
    } catch {}
  }, []);

  const dismissSplash = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    hideNativeSplash();
    try {
      sessionStorage.setItem(SPLASH_PLAYED_SESSION_KEY, "1");
    } catch {}
    setFadingOut(true);
    window.setTimeout(() => {
      setVisible(false);
    }, 340);
  }, [hideNativeSplash]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const isApp = detectAndroidAppShell();
    if (!isApp) return;

    let alreadyPlayed = false;
    try {
      alreadyPlayed = sessionStorage.getItem(SPLASH_PLAYED_SESSION_KEY) === "1";
    } catch {
      alreadyPlayed = false;
    }

    if (alreadyPlayed) {
      // Subsequent in-app navigations/reloads skip video splash and ensure native splash is dismissed
      hideNativeSplash();
      return;
    }

    setVisible(true);

    // Ensure native splash always hides quickly even if video metadata is still buffering
    const nativeHideFallback = window.setTimeout(hideNativeSplash, 500);

    // Hard safety cap (~5.4s for the 4.5s MP4) so splash can never hang under any condition
    const hardDismissTimer = window.setTimeout(dismissSplash, 5400);

    return () => {
      window.clearTimeout(nativeHideFallback);
      window.clearTimeout(hardDismissTimer);
    };
  }, [hideNativeSplash, dismissSplash]);

  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const v = videoRef.current;
    if (v) {
      v.muted = true;
      const playPromise = v.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // If autoplay is ever blocked by OS policy, show crisp first frame briefly then dismiss
          hideNativeSplash();
          window.setTimeout(dismissSplash, 1400);
        });
      }
    }

    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible, hideNativeSplash, dismissSplash]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      aria-hidden="true"
      data-zebalpha-launch-splash="v2"
      style={{ backgroundColor: "#F2FAFD" }}
      className={`fixed inset-0 z-[99999] flex items-center justify-center overflow-hidden transition-opacity duration-300 ease-out ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <video
        ref={videoRef}
        src={SPLASH_VIDEO_SRC}
        autoPlay
        muted
        playsInline
        preload="auto"
        onLoadedData={hideNativeSplash}
        onPlaying={hideNativeSplash}
        onEnded={dismissSplash}
        onError={dismissSplash}
        className="h-full w-full object-contain sm:max-w-[460px] select-none pointer-events-none"
      />
    </div>
  );
}
