"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

const SPLASH_PLAYED_SESSION_KEY = "zebquick_launch_splash_v4_played";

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
 * Official ZebQuick Native-Grade GPU Launch Splash (Android App ONLY — Zero Splash on Website).
 *
 * Matches the native Android #FC5C2A launch canvas seamlessly so the transition from Android's
 * system splash into the animated reveal appears as ONE continuous brand launch — never uses
 * HTML <video>, preventing Android WebView buffering or play-icon artifacts.
 */
export function AppLaunchSplashController() {
  const [visible, setVisible] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const nativeHiddenRef = useRef(false);

  const hideNativeSplash = useCallback(() => {
    if (nativeHiddenRef.current) return;
    nativeHiddenRef.current = true;
    try {
      SplashScreen.hide({ fadeOutDuration: 180 }).catch(() => {});
    } catch {}
  }, []);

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
      hideNativeSplash();
      return;
    }

    try {
      sessionStorage.setItem(SPLASH_PLAYED_SESSION_KEY, "1");
    } catch {}

    setVisible(true);

    // Wait 2 vsync frames so the orange GPU splash paints identically over Android's static splash before fading native out
    let raf1: number | undefined;
    let raf2: number | undefined;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(hideNativeSplash);
    });
    const nativeFallback = window.setTimeout(hideNativeSplash, 320);

    // Crisp 1.75s animated reveal + 300ms dissolve (fast & snappy launch!)
    const fadeTimer = window.setTimeout(() => setFadingOut(true), 1750);
    const unmountTimer = window.setTimeout(() => setVisible(false), 2080);

    return () => {
      if (raf1 !== undefined) window.cancelAnimationFrame(raf1);
      if (raf2 !== undefined) window.cancelAnimationFrame(raf2);
      window.clearTimeout(nativeFallback);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, [hideNativeSplash]);

  useEffect(() => {
    if (!visible) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      role="presentation"
      aria-hidden="true"
      data-zebquick-launch-splash="v4"
      data-photo-overlay="true"
      style={{
        background:
          "radial-gradient(circle at 50% 42%, #FF6B36 0%, #FC5C2A 56%, #EA4819 100%)",
      }}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-between overflow-hidden select-none px-6 py-[max(env(safe-area-inset-bottom),40px)] transition-all duration-300 ease-out ${
        fadingOut
          ? "opacity-0 scale-[1.03] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      <style>{`
        @keyframes zqMarkPop {
          0% { opacity: 0.72; transform: scale(0.92); }
          65% { opacity: 1; transform: scale(1.03); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes zqTagUp {
          0% { opacity: 0; transform: translateY(14px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes zqBarFill {
          0% { width: 10%; }
          45% { width: 58%; }
          85% { width: 90%; }
          100% { width: 100%; }
        }
        .zq-mark-pop {
          animation: zqMarkPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .zq-tag-up {
          opacity: 0;
          animation: zqTagUp 0.48s cubic-bezier(0.22, 1, 0.36, 1) 0.28s forwards;
        }
        .zq-progress {
          animation: zqBarFill 1.55s cubic-bezier(0.22, 1, 0.36, 1) 0.1s forwards;
        }
      `}</style>

      {/* Subtle Ambient Golden-Orange Glow Orbs */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="absolute -left-16 top-[14%] h-48 w-48 rounded-full bg-[#FFE94D]/14 blur-3xl" />
        <span className="absolute -right-16 bottom-[22%] h-56 w-56 rounded-full bg-white/10 blur-3xl" />
      </div>

      {/* Top Spacer */}
      <div className="h-8" />

      {/* Center Official ZebQuick Brand Reveal */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <img
          src="/zebquick-wordmark.png"
          alt="ZebQuick"
          width={272}
          height={90}
          className="zq-mark-pop w-[248px] sm:w-[272px] max-w-[74vw] h-auto object-contain drop-shadow-[0_14px_28px_rgba(128,24,0,0.24)]"
          draggable={false}
        />

        <div className="zq-tag-up mt-4 flex flex-col items-center gap-2">
          <span
            style={{ color: "#FFFFFF" }}
            className="inline-flex items-center rounded-full border border-white/25 bg-white/14 px-3.5 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-white backdrop-blur-xs"
          >
            Same-Day &amp; 48-Hr Express
          </span>
          <p
            style={{ color: "rgba(255, 255, 255, 0.92)" }}
            className="text-xs font-bold tracking-wide text-white/90"
          >
            Fashion &amp; Beauty Delivered Fast
          </p>
        </div>
      </div>

      {/* Bottom Progress Bar + Powered by ZebAlpha */}
      <div className="relative z-10 flex w-full max-w-[210px] flex-col items-center gap-3 pb-5">
        <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-white/28">
          <div
            style={{
              background: "linear-gradient(90deg, #FFE94D 0%, #FFFFFF 100%)",
              boxShadow: "0 0 12px rgba(255, 233, 77, 0.65)",
            }}
            className="zq-progress h-full rounded-full"
          />
        </div>
        <div className="flex items-center gap-1.5 opacity-90">
          <img
            src="/zebalpha-orb-logo.png"
            alt="ZebAlpha"
            width={16}
            height={16}
            className="h-4 w-4 rounded-full border border-white/50 object-cover"
          />
          <span
            style={{ color: "rgba(255, 255, 255, 0.92)" }}
            className="text-[10.5px] font-extrabold tracking-[0.14em] uppercase text-white/90"
          >
            by ZebAlpha
          </span>
        </div>
      </div>
    </div>
  );
}
