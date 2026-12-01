"use client";

import { useIsNativeApp } from "@/lib/platform";
import { BannerCarousel } from "@/components/BannerCarousel";
import { MovingOfferBanner } from "@/components/MovingOfferBanner";
import { MobileSearch } from "@/components/MobileSearch";
import { CategoryNavigationBar, NavigationCategory } from "@/components/CategoryNavigationBar";
import { AndroidHomeTrustBar } from "@/components/home/AndroidHomeTrustAndDrop";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";
import { Suspense } from "react";

interface HomeHeroProps {
  initialCategories?: NavigationCategory[];
  stickyNavOnly?: boolean;
}

function LuxuryGoldCurvesBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none" aria-hidden="true">
      {/* Background radial gold aura on sides and top */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 50% 15%, rgba(217,119,6,0.16), transparent 75%), radial-gradient(ellipse 35% 80% at 0% 50%, rgba(245,158,11,0.22), transparent 70%), radial-gradient(ellipse 35% 80% at 100% 50%, rgba(245,158,11,0.22), transparent 70%)",
        }}
      />

      {/* Flowing 3D Metallic Gold Ribbons & Stardust Particles */}
      <svg className="w-full h-full object-cover" viewBox="0 0 1000 240" preserveAspectRatio="none">
        <defs>
          <linearGradient id="heroGoldRibbonTop" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.95" />
            <stop offset="25%" stopColor="#f59e0b" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#d97706" stopOpacity="0.35" />
            <stop offset="75%" stopColor="#f59e0b" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.95" />
          </linearGradient>
          <linearGradient id="heroGoldRibbonBottom" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.25" />
            <stop offset="20%" stopColor="#fde68a" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.85" />
            <stop offset="85%" stopColor="#d97706" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.45" />
          </linearGradient>
          <filter id="heroRibbonGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Top ribbon: curves under the header and over the search bar */}
        <path
          d="M -20,18 C 90,75 220,95 500,90 C 780,85 910,65 1020,18"
          fill="none"
          stroke="url(#heroGoldRibbonTop)"
          strokeWidth="3.2"
          filter="url(#heroRibbonGlow)"
        />
        <path
          d="M -20,10 C 90,68 220,88 500,83 C 780,78 910,58 1020,10"
          fill="none"
          stroke="#fde68a"
          strokeOpacity="0.45"
          strokeWidth="1.4"
        />

        {/* Lower ribbon: curves gracefully behind the category row */}
        <path
          d="M -10,185 C 180,118 420,215 700,165 C 860,135 950,160 1010,185"
          fill="none"
          stroke="url(#heroGoldRibbonBottom)"
          strokeWidth="2.8"
          filter="url(#heroRibbonGlow)"
        />

        {/* Clusters of Gold Stardust Dots (Left Side) */}
        <circle cx="15" cy="45" r="1.5" fill="#fde68a" opacity="0.85" />
        <circle cx="35" cy="65" r="1.1" fill="#f59e0b" opacity="0.65" />
        <circle cx="22" cy="85" r="1.4" fill="#fbbf24" opacity="0.8" />
        <circle cx="50" cy="50" r="1.0" fill="#fde68a" opacity="0.55" />
        <circle cx="30" cy="120" r="1.3" fill="#f59e0b" opacity="0.7" />
        <circle cx="18" cy="150" r="1.6" fill="#fde68a" opacity="0.75" />
        <circle cx="45" cy="175" r="1.2" fill="#fbbf24" opacity="0.65" />
        <circle cx="65" cy="195" r="1.1" fill="#fde68a" opacity="0.6" />

        {/* Clusters of Gold Stardust Dots (Right Side) */}
        <circle cx="985" cy="45" r="1.5" fill="#fde68a" opacity="0.85" />
        <circle cx="965" cy="65" r="1.1" fill="#f59e0b" opacity="0.65" />
        <circle cx="978" cy="85" r="1.4" fill="#fbbf24" opacity="0.8" />
        <circle cx="950" cy="50" r="1.0" fill="#fde68a" opacity="0.55" />
        <circle cx="970" cy="120" r="1.3" fill="#f59e0b" opacity="0.7" />
        <circle cx="982" cy="150" r="1.6" fill="#fde68a" opacity="0.75" />
        <circle cx="955" cy="175" r="1.2" fill="#fbbf24" opacity="0.65" />
        <circle cx="935" cy="195" r="1.1" fill="#fde68a" opacity="0.6" />
      </svg>
    </div>
  );
}

function AndroidFestiveCurvesBackdrop({ responsiveDesktop = false }: { responsiveDesktop?: boolean }) {
  const { experience } = useExperienceTheme();
  const t = experience.themeTokens;
  const isCustomHeaderColor =
    !experience.isDefault ||
    (t.primaryColor && t.primaryColor.toUpperCase() !== "#F03A46");
  const customHeaderArt =
    experience.assets?.headerArtworkUrl &&
    experience.assets.headerArtworkUrl !== "/festive-header-bg.jpg"
      ? experience.assets.headerArtworkUrl
      : null;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden z-0 select-none" aria-hidden="true">
      {/* Continuous ZebAlpha Festive Coral/Red (or active DEMS theme) gradient canvas */}
      <div
        className="absolute inset-0 transition-colors duration-300"
        style={{
          background: isCustomHeaderColor
            ? `linear-gradient(180deg, ${t.primaryColor} 0%, ${t.primaryDark || t.primaryColor} 52%, ${t.primaryLight || t.secondaryColor || t.primaryColor} 100%)`
            : "linear-gradient(180deg, #F03A46 0%, #E52E3F 50%, #F45549 100%)",
        }}
      />
      {/* Continuing festive ornamental pattern from Header */}
      <div
        className={`absolute inset-0 ${
          responsiveDesktop
            ? "bg-no-repeat md:bg-repeat-x bg-[length:100%_auto] md:bg-[length:560px_auto]"
            : "bg-no-repeat bg-[length:100%_auto]"
        } ${isCustomHeaderColor && !customHeaderArt ? "mix-blend-luminosity opacity-25" : "opacity-85"}`}
        style={{
          backgroundImage: `url('${customHeaderArt || "/festive-header-bg.jpg"}')`,
          backgroundPosition: "center -60px",
        }}
      />
      {/* Subtle warm radial glow for Flipkart-grade festive depth */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(255,214,153,0.18), transparent 70%), radial-gradient(ellipse 60% 50% at 50% 100%, rgba(255,140,105,0.2), transparent 75%)",
        }}
      />
    </div>
  );
}

export function HomeHero({ initialCategories = [], stickyNavOnly = false }: HomeHeroProps) {
  const isNativeApp = useIsNativeApp();

  // When in Android App:
  // Continuous Festive Coral/Red top unit (Search Bar + Transparent White Category Tabs)
  // that flows seamlessly into the overlapping curved white storefront sheet below.
  if (isNativeApp) {
    return (
      <>
        <div
          className="sticky z-40 w-full pb-1.5 select-none shadow-[0_6px_22px_rgba(240,58,70,0.18)]"
          style={{
            top: "env(safe-area-inset-top, 0px)",
            backgroundColor: "var(--dems-primary, #F03A46)",
          }}
        >
          <AndroidFestiveCurvesBackdrop />

          {/* 1. Floating White Sticky Search Bar */}
          <div className="relative z-30 w-full px-3.5 pt-2 pb-1">
            <Suspense fallback={<div className="h-[50px] w-full rounded-full bg-white/85 animate-pulse" />}>
              <MobileSearch className="relative flex w-full flex-col min-h-[50px]" />
            </Suspense>
          </div>

          {/* 2. Transparent White-Text Horizontal Category Navigation Bar */}
          <CategoryNavigationBar
            initialCategories={initialCategories}
            isNativeApp={true}
            onColoredBackdrop={true}
            className="relative z-10 !bg-transparent !border-b-0"
          />
        </div>

        {/* Non-sticky Festive Coral/Red extension strip (z-10) so the z-20 Curved White Sheet overlaps it cleanly */}
        <div
          aria-hidden="true"
          className="relative z-10 h-6 w-full pointer-events-none"
          style={{
            background: "linear-gradient(180deg, var(--dems-primary, #F45549) 0%, var(--dems-primary-light, #F45549) 100%)",
          }}
        />

        {!stickyNavOnly && (
          <>
            <div className="mx-auto w-full max-w-[1400px] px-3.5 md:px-8 pt-3">
              <BannerCarousel />
            </div>

            <AndroidHomeTrustBar />

            <div className="mt-3">
              <MovingOfferBanner />
            </div>
          </>
        )}
      </>
    );
  }

  // Website / Mobile Browser:
  // Identical continuous ZebAlpha Festive Coral/Red top canvas flowing behind the curved white sheet!
  return (
    <>
      <div
        className="relative z-10 w-full pb-6 sm:pb-7 select-none shadow-[0_6px_22px_rgba(240,58,70,0.16)]"
        style={{ backgroundColor: "var(--dems-primary, #F03A46)" }}
      >
        <AndroidFestiveCurvesBackdrop responsiveDesktop />

        <div className="mx-auto w-full max-w-[1400px]">
          {/* Mobile Search - floats cleanly on Festive Coral/Red on mobile/tablet web */}
          <div className="lg:hidden relative z-30 w-full px-3.5 pt-2.5 pb-1">
            <Suspense fallback={<div className="h-[50px] w-full rounded-full bg-white/85 animate-pulse" />}>
              <MobileSearch className="relative flex w-full flex-col min-h-[50px]" />
            </Suspense>
          </div>

          {/* Transparent White-Text Category Navigation Bar */}
          <CategoryNavigationBar
            initialCategories={initialCategories}
            isNativeApp={true}
            onColoredBackdrop={true}
            className="relative z-10 !bg-transparent !border-b-0"
          />
        </div>
      </div>

      {!stickyNavOnly && (
        <>
          {/* 1. Hero Banner Carousel */}
          <div className="mx-auto w-full max-w-[1400px] px-3.5 md:px-8 pt-3">
            <BannerCarousel />
          </div>

          {/* 2. Official 3-Column Trust & Free Delivery Strip */}
          <AndroidHomeTrustBar />

          {/* 3. Official Champagne-Gold Marquee Banner */}
          <div className="mt-3">
            <MovingOfferBanner />
          </div>
        </>
      )}
    </>
  );
}
