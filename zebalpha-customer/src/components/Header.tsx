"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useState, useId, useEffect } from "react";
import UserMenu from "./UserMenu";
import NotificationBell from "./NotificationBell";
import AnimatedSearchBar from "./AnimatedSearchBar";
import { useCart } from "@/context/CartContext";
import { useWishlist } from "@/context/WishlistContext";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import { ShoppingBag, ShoppingCart, Menu, Heart, Coins } from "lucide-react";
import { useIsNativeApp } from "@/lib/platform";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";
import dynamicImport from "next/dynamic";
const MobileDrawer = dynamicImport(() => import("./MobileDrawer").then((mod) => mod.MobileDrawer), {
  ssr: false,
});

type HeaderProps = {
  title?: string;
  subtitle?: string;
};

const GOLD_ICON_BTN_CLASS =
  "flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-b from-[#1D4ED8] to-[#1D4ED8] border border-amber-500/40 text-amber-400 hover:text-amber-300 hover:border-amber-400/70 active:scale-95 transition-all shadow-[0_4px_14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(253,230,138,0.22)] cursor-pointer";

const GOLD_WEB_BTN_CLASS =
  "relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-b from-[#1D4ED8] to-[#1D4ED8] border border-amber-500/40 text-amber-400 hover:text-amber-300 hover:border-amber-400/70 transition-all active:scale-95 cursor-pointer shadow-[0_4px_14px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(253,230,138,0.2)]";

const CREAM_GOLD_ICON_BTN_CLASS =
  "flex h-10 w-10 items-center justify-center rounded-2xl bg-white/95 border border-[#BAE0FF] text-[#0B1F3A] hover:border-[#38BDF8] hover:bg-white active:scale-95 transition-all shadow-[0_3px_10px_rgba(14,116,194,0.12),inset_0_1px_0_rgba(255,255,255,0.98)] cursor-pointer";

function AndroidFestiveHeaderBackdrop({ responsiveDesktop = false }: { responsiveDesktop?: boolean }) {
  void responsiveDesktop;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {/* Unified Light Sky Blue Header Gradient (Web + Android App) */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          background: "linear-gradient(180deg, #93D5FF 0%, #B3E0FF 100%)",
        }}
      />
      {/* Subtle glossy sky-light shimmer */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 80% at 20% 0%, rgba(255,255,255,0.45), transparent 68%), radial-gradient(ellipse 65% 80% at 85% 15%, rgba(255,255,255,0.35), transparent 70%)",
        }}
      />
    </div>
  );
}

function WatermarkHangerTee({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      {/* Hanger hook & shoulders */}
      <path d="M40 7a5 5 0 0 0-5 5h3a2 2 0 1 1 2 2c-1.1 0-2 .9-2 2v3.2L22.5 27.5a2 2 0 0 0-.5 1.3V30h36v-1.2a2 2 0 0 0-.5-1.3L42 19.2V16a4 4 0 0 0 3-3.9A5 5 0 0 0 40 7z" opacity="0.7" />
      {/* T-shirt silhouette */}
      <path d="M23 28l-11 7 5 11 7-3v28h32V43l7 3 5-11-11-7h-7.5a8.5 8.5 0 0 1-17 0H23z" />
    </svg>
  );
}

function LuxuryGoldHeaderBackdrop() {
  const uid = useId().replace(/:/g, "");
  const ribbonLeftId = `hdrGoldLeft-${uid}`;
  const ribbonRightId = `hdrGoldRight-${uid}`;
  const dustId = `hdrGoldDust-${uid}`;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0" aria-hidden="true">
      {/* Subtle warm obsidian-gold radial corner aura */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 42% 95% at 0% 50%, rgba(217,119,6,0.18), transparent 70%), radial-gradient(ellipse 42% 95% at 100% 50%, rgba(217,119,6,0.18), transparent 70%)",
        }}
      />

      {/* Top horizontal golden hairline glow */}
      <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />

      {/* Subtle dark watermark T-shirt silhouettes */}
      <WatermarkHangerTee className="absolute -top-2 left-[15%] h-16 w-16 -rotate-6 text-amber-100 opacity-[0.055]" />
      <WatermarkHangerTee className="hidden sm:block absolute top-1 left-[34%] h-14 w-14 rotate-6 text-amber-100 opacity-[0.045]" />
      <WatermarkHangerTee className="absolute -top-1 right-[20%] h-16 w-16 rotate-6 text-amber-100 opacity-[0.055]" />
      <WatermarkHangerTee className="hidden sm:block absolute top-2 right-[6%] h-14 w-14 -rotate-12 text-amber-100 opacity-[0.045]" />

      {/* Left & Right sweeping 3D metallic gold ribbons + stardust */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 1000 120"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient id={ribbonLeftId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#eab308" stopOpacity="0.85" />
            <stop offset="70%" stopColor="#b45309" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#451a03" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={ribbonRightId} x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.95" />
            <stop offset="35%" stopColor="#eab308" stopOpacity="0.85" />
            <stop offset="70%" stopColor="#b45309" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#451a03" stopOpacity="0" />
          </linearGradient>
          <radialGradient id={dustId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="1" />
            <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Left sweeping 3D gold ribbon */}
        <path
          d="M -10,0 C 55,48 115,96 245,118 L 200,120 C 90,100 35,58 -10,22 Z"
          fill={`url(#${ribbonLeftId})`}
          opacity="0.72"
        />
        <path
          d="M 18,0 C 92,55 165,98 285,116"
          fill="none"
          stroke="#fde68a"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />

        {/* Right sweeping 3D gold ribbon */}
        <path
          d="M 1010,0 C 945,48 885,96 755,118 L 800,120 C 910,100 965,58 1010,22 Z"
          fill={`url(#${ribbonRightId})`}
          opacity="0.72"
        />
        <path
          d="M 982,0 C 908,55 835,98 715,116"
          fill="none"
          stroke="#fde68a"
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />

        {/* Subtle golden stardust sparkles at outer edges */}
        <circle cx="38" cy="88" r="1.6" fill={`url(#${dustId})`} opacity="0.85" />
        <circle cx="62" cy="96" r="1.1" fill={`url(#${dustId})`} opacity="0.7" />
        <circle cx="88" cy="102" r="1.4" fill={`url(#${dustId})`} opacity="0.6" />
        <circle cx="24" cy="64" r="1.2" fill={`url(#${dustId})`} opacity="0.65" />
        <circle cx="962" cy="88" r="1.6" fill={`url(#${dustId})`} opacity="0.85" />
        <circle cx="938" cy="96" r="1.1" fill={`url(#${dustId})`} opacity="0.7" />
        <circle cx="912" cy="102" r="1.4" fill={`url(#${dustId})`} opacity="0.6" />
        <circle cx="976" cy="64" r="1.2" fill={`url(#${dustId})`} opacity="0.65" />
      </svg>
    </div>
  );
}

function HeaderBrandLogo({
  compact = false,
  lightTheme = false,
  minimalBlack = false,
}: {
  compact?: boolean;
  lightTheme?: boolean;
  minimalBlack?: boolean;
}) {
  const { experience, isFestivalOverride } = useExperienceTheme();
  const logoSrc =
    experience.assets?.festivalLogoUrl && experience.assets.festivalLogoUrl.trim()
      ? experience.assets.festivalLogoUrl
      : "/official-logo-sm.png";
  const subtitleText =
    isFestivalOverride && experience.festivalName
      ? `${experience.festivalName.toUpperCase()} • CLOTHING FOR THE CULTURE`
      : "CLOTHING FOR THE CULTURE";

  return (
    <Link href="/" className="flex items-center gap-2 sm:gap-3 active:scale-95 transition-transform group">
      {/* Double metallic gold glowing circular logo frame */}
      <div
        className={`relative rounded-full p-[2px] transition-all shrink-0 ${
          lightTheme
            ? "bg-gradient-to-b from-[#E0F2FE] via-[#1A63F5] to-[#1D4ED8] shadow-[0_3px_12px_rgba(26,99,245,0.28)]"
            : "bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 shadow-[0_0_18px_rgba(245,158,11,0.45)] group-hover:shadow-[0_0_24px_rgba(251,191,36,0.65)]"
        } ${compact ? "h-9 w-9 sm:h-10 sm:w-10" : "h-10 w-10 md:h-11 md:w-11"}`}
      >
        <div
          className={`h-full w-full rounded-full overflow-hidden p-[1.5px] ${
            lightTheme ? "bg-[#111111] ring-1 ring-[#BAE6FD]" : "bg-black ring-1 ring-amber-300/60"
          }`}
        >
          <img
            src={logoSrc}
            alt="ZebAlpha Official Logo"
            width={44}
            height={44}
            className="h-full w-full object-cover rounded-full"
          />
        </div>
      </div>

      {/* Brand Wordmark */}
      <div className="flex flex-col items-start">
        {minimalBlack ? (
          <span className="text-[17px] sm:text-lg font-black tracking-[0.16em] uppercase leading-none text-[#111111]">
            ZEBALPHA
          </span>
        ) : lightTheme ? (
          <>
            <span className="text-[15px] sm:text-base font-black tracking-[0.18em] uppercase leading-tight text-[#0B1F3A]">
              ZEBALPHA
            </span>
            <span className="mt-0.5 flex items-center gap-1.5 leading-none">
              <span className="h-[1px] w-3 bg-[#0284C7]/60" />
              <span className="text-[7.5px] sm:text-[8.5px] font-black text-[#0369A1] tracking-[0.13em] uppercase">
                {subtitleText}
              </span>
              <span className="h-[1px] w-3 bg-[#0284C7]/60" />
            </span>
          </>
        ) : (
          <>
            <span className="text-sm md:text-base font-black tracking-[0.22em] text-white uppercase group-hover:text-amber-100 transition-colors leading-tight">
              ZEBALPHA
            </span>
            <span className="text-[8.5px] sm:text-[9.5px] font-bold text-amber-400 tracking-[0.14em] uppercase mt-0.5 leading-none">
              {subtitleText}
            </span>
            <span className="mt-1 h-[1.5px] w-full bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_8px_#fbbf24]" />
          </>
        )}
      </div>
    </Link>
  );
}

export function Header({ 
  title: _title = "ZebAlpha", 
  subtitle: _subtitle = "CLOTHING FOR THE CULTURE" 
}: HeaderProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { totalItems } = useCart();
  const { wishlist } = useWishlist();
  const { user } = useAuth();
  const isNativeApp = useIsNativeApp();
  const [superCoins, setSuperCoins] = useState<number>(0);

  // Background-prefetch header destinations for instant navigation on Android
  useEffect(() => {
    if (!isNativeApp) return;
    const timer = window.setTimeout(() => {
      ["/wishlist", "/profile/cards", "/cart", "/notifications"].forEach((route) => {
        try {
          router.prefetch(route);
        } catch {}
      });
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isNativeApp, router]);

  // Fetch user's Super Coin balance once per session for Android App header pill
  useEffect(() => {
    if (!isNativeApp || !user?.email) {
      setSuperCoins(0);
      return;
    }
    const cacheKey = `zebalpha_super_coins_${user.email.toLowerCase()}`;
    try {
      const cached = window.sessionStorage.getItem(cacheKey);
      if (cached !== null && !Number.isNaN(Number(cached))) {
        setSuperCoins(Number(cached));
        return;
      }
    } catch {}

    let active = true;
    (async () => {
      try {
        const userEmail = (user.email || "").trim().toLowerCase();
        const { data } = await supabase
          .from("card_applications")
          .select("status, coins")
          .or(`user_email.ilike.${userEmail},email.ilike.${userEmail}`)
          .order("applied_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const resolvedCoins =
          data && data.status === "APPROVED"
            ? Number((data as any).coins ?? 100)
            : Number((data as any)?.coins ?? 0);

        if (active) {
          setSuperCoins(resolvedCoins);
          try {
            window.sessionStorage.setItem(cacheKey, String(resolvedCoins));
          } catch {}
        }
      } catch {
        // Keep 0 silently
      }
    })();

    return () => {
      active = false;
    };
  }, [isNativeApp, user?.email]);
  const { experience, isFestivalOverride } = useExperienceTheme();
  const t = experience.themeTokens;
  const headerIconBtnStyle: React.CSSProperties | undefined = isFestivalOverride
    ? {
        backgroundImage: "none",
        backgroundColor: t.secondaryButtonBg || t.surfaceColor || "#FFFFFF",
        borderColor: t.borderColor || "#BAE6FD",
        color: t.secondaryButtonText || t.primaryText || "#0B1F3A",
      }
    : undefined;
  const headerIconTextStyle: React.CSSProperties | undefined = isFestivalOverride
    ? { color: t.secondaryButtonText || t.primaryText || "#0B1F3A" }
    : undefined;
  const headerBadgeStyle: React.CSSProperties | undefined = isFestivalOverride
    ? {
        backgroundImage: "none",
        backgroundColor: t.accentColor || t.primaryButtonBg || "#1A63F5",
        color: t.primaryButtonText || "#FFFFFF",
      }
    : undefined;
  const isHome = pathname === "/";

  // Isolate ZebQuick Quick Commerce sub-app from ZebAlpha's global header
  if (pathname?.startsWith("/zeb-quick")) return null;

  // Native Android App
  if (isNativeApp) {
    const wishlistCount = wishlist.length;

    const RightActionsCreamGold = (
      <div className="flex items-center justify-end gap-1.5">
        <Link
          href="/wishlist"
          aria-label={`Wishlist (${wishlistCount})`}
          className={`relative ${CREAM_GOLD_ICON_BTN_CLASS}`}
        >
          <Heart className="h-[19px] w-[19px] stroke-[2.15] text-[#0B1F3A]" />
          {wishlistCount > 0 && (
            <span
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="absolute -top-1 -right-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1A63F5] px-1 text-[9px] font-black leading-none text-white ring-1 ring-white shadow-sm"
            >
              {wishlistCount > 99 ? "99+" : wishlistCount}
            </span>
          )}
        </Link>
        <Link
          href="/profile/cards"
          aria-label={`Super Coins (${superCoins})`}
          className="flex h-10 items-center justify-center gap-1 rounded-2xl bg-white/95 border border-[#BAE0FF] px-2.5 text-[#0B1F3A] hover:border-[#38BDF8] hover:bg-white active:scale-95 transition-all shadow-[0_3px_10px_rgba(14,116,194,0.12),inset_0_1px_0_rgba(255,255,255,0.98)] cursor-pointer shrink-0"
        >
          <Coins className="h-[17px] w-[17px] stroke-[2.2] text-[#1A63F5] shrink-0" />
          <span className="text-xs font-black tracking-tight text-[#0B1F3A] leading-none">
            {superCoins}
          </span>
        </Link>
        <Link
          href="/cart"
          aria-label={`Cart (${totalItems})`}
          className={`relative ${CREAM_GOLD_ICON_BTN_CLASS}`}
        >
          <ShoppingCart className="h-[19px] w-[19px] stroke-[2.15] text-[#0B1F3A]" />
          {totalItems > 0 && (
            <span
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="absolute -top-1 -right-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1A63F5] px-1 text-[9px] font-black leading-none text-white ring-1 ring-white shadow-sm"
            >
              {totalItems > 99 ? "99+" : totalItems}
            </span>
          )}
        </Link>
      </div>
    );

    if (isHome) {
      return (
        <>
          {/* Status bar background filler matching top of Light Sky Blue header */}
          <div
            className="fixed top-0 left-0 right-0 z-50 pointer-events-none transition-colors duration-300"
            style={{
              height: "env(safe-area-inset-top, 0px)",
              backgroundColor: "#93D5FF",
            }}
            aria-hidden="true"
          />

          {/* =================================================================== */}
          {/* ANDROID ZEBALPHA HEADER — LIGHT SKY BLUE + JIOHOTSTAR CUSTOMIZE     */}
          {/* =================================================================== */}
          <header
            className="relative z-20 w-full overflow-hidden px-3.5 py-2.5 text-[#0B1F3A] select-none pt-[max(env(safe-area-inset-top),0.625rem)] transition-colors duration-300"
            style={{ backgroundColor: "#93D5FF" }}
          >
            <AndroidFestiveHeaderBackdrop />

            <div className="relative z-10 flex w-full items-center justify-between gap-2">
              {/* Left: Hamburger Menu Icon + JioHotstar-Style Blue->Magenta Neon Customize Pill */}
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsDrawerOpen(true)}
                  className={CREAM_GOLD_ICON_BTN_CLASS}
                  aria-label="Open Navigation Menu"
                >
                  <Menu className="h-5 w-5 stroke-[2.2] text-[#0B1F3A]" />
                </button>

                <Link
                  href="/customize"
                  data-photo-overlay="true"
                  data-keep-dark="true"
                  aria-label="Open ZebAlpha Custom Studio"
                  style={{
                    background:
                      "linear-gradient(90deg, #1DA1F2 0%, #3B82F6 44%, #D946EF 76%, #F43F5E 100%)",
                    boxShadow:
                      "0 4px 16px rgba(37, 99, 235, 0.30), 0 2px 10px rgba(236, 72, 153, 0.28)",
                  }}
                  className="inline-flex h-10 rounded-xl p-[2px] transition-all active:scale-95 hover:brightness-110 shrink-0"
                >
                  <span
                    data-photo-overlay="true"
                    data-keep-dark="true"
                    style={{
                      background:
                        "linear-gradient(90deg, #064292 0%, #12368F 44%, #4A1C76 74%, #8B0F5A 100%)",
                    }}
                    className="inline-flex h-full items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-extrabold tracking-tight text-white"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-4 w-4 shrink-0 drop-shadow-[0_0_6px_rgba(255,255,255,0.85)]"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M12 2L13.8 9.2L21 5L15.4 11.4L22 14L14.5 14.3L15.8 21.5L11.8 15.3L6 20L9.2 13.4L2 11.5L9.5 10.4L12 2Z"
                        fill="#FFFDF5"
                      />
                    </svg>
                    <span className="text-white">Customize</span>
                  </span>
                </Link>
              </div>

              {/* Right: Cart */}
              {RightActionsCreamGold}
            </div>
          </header>

          {/* Secondary Navigation Drawer */}
          <MobileDrawer 
            isOpen={isDrawerOpen} 
            onClose={() => setIsDrawerOpen(false)} 
          />
        </>
      );
    }

    // On other Android pages (non-home, e.g. /products, /categories, /profile)
    return (
      <>
        <header
          className="sticky top-0 z-40 overflow-hidden border-b border-[#BAE0FF]/80 px-3.5 py-2.5 backdrop-blur-xl text-[#0B1F3A] transition-all select-none pt-[max(env(safe-area-inset-top),0.625rem)]"
          style={{ backgroundColor: "#93D5FF" }}
        >
          <AndroidFestiveHeaderBackdrop />

          <div className="relative z-10 flex w-full items-center justify-between gap-2">
            {/* Left: Back button */}
            <div className="flex items-center min-w-0">
              <button
                type="button"
                onClick={() => router.back()}
                style={headerIconBtnStyle}
                className={CREAM_GOLD_ICON_BTN_CLASS}
                aria-label="Go Back"
              >
                <svg style={headerIconTextStyle} className="h-5 w-5 text-[#14120F]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            </div>

            {/* Right: Cart */}
            {RightActionsCreamGold}
          </div>
        </header>

        {/* Secondary Navigation Drawer */}
        <MobileDrawer 
          isOpen={isDrawerOpen} 
          onClose={() => setIsDrawerOpen(false)} 
        />
      </>
    );
  }

  // Website Header — Uses the EXACT Official Festive Coral-Red Floral + Warm Cream-Gold Theme as the Android App
  const wishlistCount = wishlist.length;

  return (
    <>
      <header
        className="sticky top-0 z-50 overflow-visible border-b border-[#BAE0FF]/70 px-3.5 py-2.5 md:px-8 text-[#0B1F3A] transition-all shadow-[0_4px_18px_rgba(14,116,194,0.10)]"
        style={{ backgroundColor: "#93D5FF" }}
      >
        <AndroidFestiveHeaderBackdrop responsiveDesktop />

        <div className="relative z-10 mx-auto flex w-full max-w-[1400px] items-center justify-between gap-2 md:gap-4">
          {/* Left Side: Back Button (or Mobile Drawer), Logo & Brand Name */}
          <div className="flex items-center gap-2.5 md:gap-3.5">
            {!isHome ? (
              <button
                type="button"
                onClick={() => router.back()}
                style={headerIconBtnStyle}
                className={CREAM_GOLD_ICON_BTN_CLASS}
                aria-label="Go Back"
              >
                <svg style={headerIconTextStyle} className="h-5 w-5 text-[#14120F]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.4} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                style={headerIconBtnStyle}
                className={`${CREAM_GOLD_ICON_BTN_CLASS} lg:hidden`}
                aria-label="Open Navigation Menu"
              >
                <Menu style={headerIconTextStyle} className="h-5 w-5 stroke-[2.2] text-[#14120F]" />
              </button>
            )}

            <HeaderBrandLogo compact lightTheme />
          </div>

          {/* Desktop Navigation Links (Crisp Deep Navy on Light Sky Blue Header) */}
          <nav className="hidden xl:flex items-center gap-6">
            {[
              { name: "Shop", href: "/products" },
              { name: "Custom Studio", href: "/customize" },
              { name: "About", href: "/about" },
              { name: "Sell", href: "/seller" },
              { name: "Blogs", href: "/blogs" },
            ].map((link) => (
              <Link
                key={link.name}
                href={link.href}
                className="relative text-[11px] font-black uppercase tracking-[0.18em] text-[#0B1F3A] hover:text-[#1A63F5] transition-all hover:-translate-y-0.5 active:scale-95 group whitespace-nowrap"
              >
                {link.name}
                <span className="absolute -bottom-1 left-0 w-0 h-[2px] bg-gradient-to-r from-[#0284C7] via-[#1A63F5] to-[#2563EB] transition-all duration-300 group-hover:w-full" />
              </Link>
            ))}
          </nav>

          {/* Global Search Bar (Desktop) */}
          <div className="hidden lg:flex flex-1 max-w-md mx-4">
            <AnimatedSearchBar />
          </div>

          {/* Right Side: Official Cream-Gold Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 md:gap-2.5 shrink-0">
            {/* Wishlist Button */}
            <Link
              href="/wishlist"
              aria-label={`Wishlist (${wishlistCount})`}
              style={headerIconBtnStyle}
              className={`relative ${CREAM_GOLD_ICON_BTN_CLASS}`}
            >
              <Heart style={headerIconTextStyle} className="h-[18px] w-[18px] stroke-[2.15] text-[#14120F]" />
              {wishlistCount > 0 && (
                <span
                  data-photo-overlay="true"
                  style={headerBadgeStyle || { color: "#FFFFFF" }}
                  className="absolute -top-1 -right-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1A63F5] px-1 text-[9px] font-black leading-none text-white ring-1 ring-white shadow-sm"
                >
                  {wishlistCount > 99 ? "99+" : wishlistCount}
                </span>
              )}
            </Link>

            {/* Shopping Cart Button */}
            <Link
              href="/cart"
              style={headerIconBtnStyle}
              className={`relative ${CREAM_GOLD_ICON_BTN_CLASS}`}
              aria-label="View Shopping Cart"
            >
              <ShoppingBag style={headerIconTextStyle} className="h-[18px] w-[18px] stroke-[2.15] text-[#0B1F3A]" />
              {totalItems > 0 && (
                <span
                  data-photo-overlay="true"
                  style={{ color: "#FFFFFF" }}
                  className="absolute -top-1 -right-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1A63F5] px-1 text-[9px] font-black leading-none text-white ring-1 ring-white shadow-sm"
                >
                  {totalItems > 99 ? "99+" : totalItems}
                </span>
              )}
            </Link>

            <NotificationBell
              className={`relative ${CREAM_GOLD_ICON_BTN_CLASS}`}
              iconClassName="h-[18px] w-[18px] stroke-[2.15] text-[#14120F]"
            />

            <UserMenu />

            {!isHome && (
              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                className={`${CREAM_GOLD_ICON_BTN_CLASS} lg:hidden`}
                aria-label="Toggle Menu"
              >
                <Menu className="h-5 w-5 stroke-[2.2] text-[#14120F]" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Drawer */}
      <MobileDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
      />
    </>
  );
}
