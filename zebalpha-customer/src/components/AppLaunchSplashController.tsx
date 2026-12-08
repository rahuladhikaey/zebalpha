"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";

const SPLASH_PLAYED_SESSION_KEY = "zebalpha_launch_splash_v3_played";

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

function SpeedCartSvg() {
  return (
    <svg
      viewBox="0 0 64 40"
      className="h-7 w-11 sm:h-8 sm:w-12 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      {/* Motion Speed Lines */}
      <path d="M2 13H15" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M6 19H17" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10 25H19" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" />
      {/* Cart Handle & Basket */}
      <path
        d="M21 8H26.5L31.5 26H52.5L57.5 13H28.5"
        stroke="#0F172A"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cart Inner Grid Lines */}
      <path d="M31 18H55" stroke="#0F172A" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M36 13V25.5M43.5 13V25.5M50.5 13.5L49 25.5" stroke="#0F172A" strokeWidth="1.7" strokeLinecap="round" />
      {/* Wheels */}
      <circle cx="34" cy="32.5" r="3" fill="#0F172A" />
      <circle cx="49.5" cy="32.5" r="3" fill="#0F172A" />
    </svg>
  );
}

/**
 * Official ZebAlpha Native-Grade GPU Launch Splash (Android App Only — Zero Splash on Website).
 *
 * Uses pure 60fps CSS GPU animations + crisp official cyan Z-alpha orb + wordmark + progress bar
 * (NEVER uses HTML <video>, completely eliminating Android WebView's grey play-button placeholder
 * and slow MP4 network buffering).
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

    // Wait 2 vsync frames so the GPU splash is painted before Android's static splash fades out
    let raf1: number | undefined;
    let raf2: number | undefined;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(hideNativeSplash);
    });
    const nativeFallback = window.setTimeout(hideNativeSplash, 350);

    // Snappy 2.05s native-app launch timing, followed by 340ms smooth dissolve
    const fadeTimer = window.setTimeout(() => setFadingOut(true), 2050);
    const unmountTimer = window.setTimeout(() => setVisible(false), 2400);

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
      data-zebalpha-launch-splash="v3"
      style={{
        background:
          "radial-gradient(circle at 50% 42%, #FFFFFF 0%, #F2FAFD 52%, #E5F5FC 100%)",
      }}
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-between overflow-hidden select-none px-6 py-[max(env(safe-area-inset-bottom),44px)] transition-all duration-300 ease-out ${
        fadingOut
          ? "opacity-0 scale-[1.03] pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      <style>{`
        @keyframes zaOrbPop {
          0% { opacity: 0; transform: scale(0.55); }
          65% { opacity: 1; transform: scale(1.05); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes zaRippleOne {
          0% { opacity: 0.45; transform: scale(0.88); }
          100% { opacity: 0; transform: scale(1.85); }
        }
        @keyframes zaRippleTwo {
          0% { opacity: 0.35; transform: scale(0.92); }
          100% { opacity: 0; transform: scale(2.2); }
        }
        @keyframes zaWordmarkUp {
          0% { opacity: 0; transform: translateY(18px) scale(0.96); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes zaCartSlide {
          0% { opacity: 0; transform: translateX(-18px); }
          100% { opacity: 1; transform: translateX(0); }
        }
        @keyframes zaBarFill {
          0% { width: 6%; }
          35% { width: 46%; }
          75% { width: 84%; }
          100% { width: 100%; }
        }
        .za-orb-pop {
          animation: zaOrbPop 0.62s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .za-ripple-1 {
          animation: zaRippleOne 1.45s cubic-bezier(0.16, 1, 0.3, 1) 0.15s infinite;
        }
        .za-ripple-2 {
          animation: zaRippleTwo 1.45s cubic-bezier(0.16, 1, 0.3, 1) 0.45s infinite;
        }
        .za-wordmark {
          opacity: 0;
          animation: zaWordmarkUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.38s forwards;
        }
        .za-cart {
          opacity: 0;
          animation: zaCartSlide 0.52s cubic-bezier(0.22, 1, 0.36, 1) 0.58s forwards;
        }
        .za-progress {
          animation: zaBarFill 1.85s cubic-bezier(0.22, 1, 0.36, 1) 0.12s forwards;
        }
      `}</style>

      {/* Subtle Ambient Aqua Floating Bokeh Dots */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <span className="absolute left-[14%] top-[18%] h-3 w-3 rounded-full bg-[#38DEEC]/20 blur-[1px]" />
        <span className="absolute right-[18%] top-[24%] h-2.5 w-2.5 rounded-full bg-[#0CCCE0]/18 blur-[1px]" />
        <span className="absolute left-[22%] bottom-[28%] h-2 w-2 rounded-full bg-[#38DEEC]/22 blur-[1px]" />
        <span className="absolute right-[14%] bottom-[34%] h-3.5 w-3.5 rounded-full bg-[#38DEEC]/15 blur-[2px]" />
      </div>

      {/* Top Spacer */}
      <div className="h-8" />

      {/* Center Official Brand Reveal */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Glowing Cyan Orb + Expanding Ripples */}
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className="za-ripple-1 pointer-events-none absolute h-[132px] w-[132px] rounded-full border border-[#22D3EE]/45"
          />
          <span
            aria-hidden="true"
            className="za-ripple-2 pointer-events-none absolute h-[132px] w-[132px] rounded-full border border-[#38DEEC]/35"
          />

          <div
            style={{
              backgroundColor: "#38DEEC",
              boxShadow:
                "0 20px 46px rgba(18, 210, 232, 0.34), 0 0 0 8px rgba(56, 222, 236, 0.10)",
            }}
            className="za-orb-pop relative flex h-[126px] w-[126px] items-center justify-center overflow-hidden rounded-full"
          >
            <img
              src="/zebalpha-orb-logo.png"
              alt="ZebAlpha"
              width={126}
              height={126}
              className="h-full w-full object-cover"
              draggable={false}
            />
          </div>
        </div>

        {/* Official ZebAlpha Wordmark + Racing Cart */}
        <div className="za-wordmark relative mt-7 flex flex-col items-center">
          <div className="za-cart mb-0.5 self-end pr-1">
            <SpeedCartSvg />
          </div>
          <div className="flex items-baseline tracking-tight leading-none">
            <span
              style={{ color: "#00CBE3" }}
              className="text-[44px] sm:text-[48px] font-black tracking-[-0.03em]"
            >
              Zeb
            </span>
            <span
              style={{ color: "#0F172A" }}
              className="text-[44px] sm:text-[48px] font-black tracking-[-0.03em]"
            >
              Alpha
            </span>
          </div>
          <p className="mt-2.5 text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#0891B2]/80">
            Fashion • Quick Delivery
          </p>
        </div>
      </div>

      {/* Bottom Sleek Aqua Progress Bar */}
      <div className="relative z-10 w-full max-w-[200px] pb-6">
        <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-[#CBEFF7]">
          <div
            style={{
              background: "linear-gradient(90deg, #38DEEC 0%, #00B8D4 100%)",
              boxShadow: "0 0 10px rgba(0, 184, 212, 0.55)",
            }}
            className="za-progress h-full rounded-full"
          />
        </div>
      </div>
    </div>
  );
}
