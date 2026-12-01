"use client";

import Link from "next/link";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  Truck,
  ShieldCheck,
  BadgeCheck,
  ArrowRight,
  Crown,
  Gift,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { useFirstOrderOffer } from "@/hooks/useFirstOrderOffer";
import { useCart } from "@/context/CartContext";
import { useOfficialTheme } from "@/lib/platform";
import type { SduiTrustBadgeItem } from "@/lib/types";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";

interface AndroidHomeTrustBarProps {
  badges?: SduiTrustBadgeItem[];
  freeShippingThreshold?: number;
}

/**
 * 3-Column Service Trust Bar matching Luxury Cream & Gold UI.
 * Uses server-cached SDUI props directly (zero client-side Supabase queries!).
 */
export function AndroidHomeTrustBar({
  badges,
  freeShippingThreshold = 499,
}: AndroidHomeTrustBarProps) {
  const { experience, isFestivalOverride } = useExperienceTheme();
  const t = experience.themeTokens;

  const defaultDeliverySub =
    freeShippingThreshold > 0 ? `on ₹${freeShippingThreshold}+` : "Pan-India Free";

  const resolvedBadges: SduiTrustBadgeItem[] =
    Array.isArray(badges) && badges.length >= 3
      ? badges.slice(0, 3)
      : [
          { icon: "truck", title: "Free Delivery", subtitle: defaultDeliverySub },
          { icon: "shield", title: "Easy Returns", subtitle: "5-Day Policy" },
          { icon: "badge", title: "Secure Shopping", subtitle: "100% Safe" },
        ];

  const renderBadgeIcon = (iconName: string, idx: number) => {
    const cls = `h-4 w-4 ${idx === 1 ? "text-[#0284C7]" : "text-[#1A63F5]"} shrink-0 stroke-[2.2]`;
    const style = isFestivalOverride ? { color: t.primaryColor } : undefined;
    if (iconName === "truck") return <Truck className={cls} style={style} />;
    if (iconName === "shield") return <ShieldCheck className={cls} style={style} />;
    return <BadgeCheck className={cls} style={style} />;
  };

  return (
    <div className="mx-auto w-full max-w-[1400px] px-3.5 mt-3">
      <div
        style={
          isFestivalOverride
            ? {
                backgroundColor: t.surfaceColor,
                borderColor: t.borderColor,
              }
            : undefined
        }
        className="grid grid-cols-3 divide-x divide-[#DBEAFE] rounded-2xl bg-white border border-[#BAE6FD] shadow-[0_6px_18px_rgba(26,99,245,0.06)] py-2.5 px-1"
      >
        {resolvedBadges.map((b, idx) => (
          <div key={idx} className="flex items-center justify-center gap-1.5 px-1.5 min-w-0">
            {renderBadgeIcon(b.icon, idx)}
            <div className="min-w-0">
              <p
                style={isFestivalOverride ? { color: t.primaryText } : undefined}
                className="text-[10px] font-extrabold text-[#0B1F3A] leading-tight truncate"
              >
                {b.title}
              </p>
              <p
                style={isFestivalOverride ? { color: t.secondaryText } : undefined}
                className="text-[9px] font-semibold text-slate-600 leading-tight truncate"
              >
                {b.subtitle}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const AUTO_SLIDE_INTERVAL_MS = 4200;

/**
 * Auto-scrolling Promo Banner Carousel placed right below Curated Collections:
 * - Slide 1 (when eligible & active): New User 1st Order Flat ₹100 OFF Offer
 * - Slide 2: New Season Drop ("Fresh Culture Arrivals")
 * Supports smooth GPU transform transitions, touch swipe, hover pause, and indicator pills.
 */
interface AndroidNewSeasonDropBannerProps {
  showFirstOrderSlideConfig?: boolean;
  showNewDropSlideConfig?: boolean;
  initialDropThumbs?: string[];
}

export function AndroidNewSeasonDropBanner({
  showFirstOrderSlideConfig = true,
  showNewDropSlideConfig = true,
  initialDropThumbs = [],
}: AndroidNewSeasonDropBannerProps = {}) {
  const isNativeApp = useOfficialTheme();
  const { config: firstOrderConfig, eligible: isFirstOrderEligible, loading: firstOrderLoading } =
    useFirstOrderOffer();
  const { cart } = useCart();

  const [dropThumbs, setDropThumbs] = useState<string[]>(initialDropThumbs);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchDeltaXRef = useRef<number>(0);
  const didSwipeRef = useRef<boolean>(false);

  const showFirstOrderSlide =
    showFirstOrderSlideConfig !== false &&
    !firstOrderLoading &&
    firstOrderConfig.isActive &&
    isFirstOrderEligible &&
    firstOrderConfig.discountAmount > 0;

  const showNewDropSlide = false;

  const slideKeys: Array<"first-order" | "new-drop"> = [
    ...(showFirstOrderSlide ? (["first-order"] as const) : []),
  ];

  const totalSlides = slideKeys.length;
  const safeActiveIndex = totalSlides > 0 && activeIndex >= totalSlides ? 0 : activeIndex;

  // Keep index in bounds when eligibility resolves
  useEffect(() => {
    setActiveIndex(0);
  }, [showFirstOrderSlide, showNewDropSlide]);

  // Auto-advance timer when multiple slides are active
  useEffect(() => {
    if (totalSlides <= 1 || isPaused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % totalSlides);
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [totalSlides, isPaused]);

  const goToSlide = useCallback(
    (idx: number) => {
      if (totalSlides <= 1) return;
      setActiveIndex(((idx % totalSlides) + totalSlides) % totalSlides);
    },
    [totalSlides]
  );

  // Early return MUST stay after all React hooks to prevent React Error #310
  if (totalSlides === 0) return null;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (totalSlides <= 1) return;
    touchStartXRef.current = e.touches[0].clientX;
    touchDeltaXRef.current = 0;
    didSwipeRef.current = false;
    setIsPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    touchDeltaXRef.current = e.touches[0].clientX - touchStartXRef.current;
    if (Math.abs(touchDeltaXRef.current) > 12) {
      didSwipeRef.current = true;
    }
  };

  const handleTouchEnd = () => {
    if (touchStartXRef.current !== null && totalSlides > 1) {
      if (touchDeltaXRef.current <= -36) {
        goToSlide(safeActiveIndex + 1);
      } else if (touchDeltaXRef.current >= 36) {
        goToSlide(safeActiveIndex - 1);
      }
    }
    touchStartXRef.current = null;
    touchDeltaXRef.current = 0;
    setIsPaused(false);
  };

  const handleSlideLinkClick = (e: React.MouseEvent) => {
    if (didSwipeRef.current) {
      e.preventDefault();
      didSwipeRef.current = false;
    }
  };

  const hasCartItems = cart.length > 0;
  const offerHref = hasCartItems ? "/cart" : "/products";
  const offerCtaLabel = hasCartItems ? "Claim in Cart" : "Shop Now";

  const paymentSummary =
    firstOrderConfig.allowCod && firstOrderConfig.allowOnline
      ? "COD & Online UPI/Card"
      : firstOrderConfig.allowOnline
      ? "Online UPI/Card"
      : "Cash on Delivery";

  return (
    <section
      className="mt-6"
      aria-label="Featured Offers & Drops"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Carousel Viewport */}
      <div className="relative overflow-hidden rounded-2xl">
        <div
          className="flex transition-transform duration-700 ease-out will-change-transform"
          style={{ transform: `translate3d(-${safeActiveIndex * 100}%, 0, 0)` }}
        >
          {/* SLIDE 1: NEW USER 1ST ORDER OFFER (Shown first when eligible) */}
          {showFirstOrderSlide && (
            <div className="w-full shrink-0">
              <Link
                href={offerHref}
                onClick={handleSlideLinkClick}
                aria-label={firstOrderConfig.bannerTitle}
                className={`group relative flex min-h-[152px] sm:min-h-[164px] items-center justify-between gap-3 overflow-hidden rounded-2xl border p-4 sm:px-6 sm:py-5 active:scale-[0.99] transition-all ${
                  isNativeApp
                    ? "bg-gradient-to-br from-[#EFF8FF] via-white to-[#DBEAFE] border-[#93C5FD] shadow-[0_10px_26px_rgba(26,99,245,0.10)]"
                    : "bg-gradient-to-br from-[#0B172A] via-[#0F172A] to-[#0E1E38] border-sky-400/35 shadow-[0_12px_32px_rgba(26,99,245,0.14)] hover:border-sky-400/60"
                }`}
              >
                {/* Ambient radial glow */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full blur-xl ${
                    isNativeApp
                      ? "bg-gradient-to-br from-[#7DD3FC]/40 to-transparent"
                      : "bg-gradient-to-br from-sky-400/20 to-transparent"
                  }`}
                />

                <div className="relative z-10 flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                  <div
                    data-photo-overlay="true"
                    className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white shadow-[0_6px_16px_rgba(26,99,245,0.32)]"
                  >
                    <Gift className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.3} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        data-keep-dark={isNativeApp ? "true" : undefined}
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider border ${
                          isNativeApp
                            ? "bg-[#14120F] text-[#DBEAFE] border-[#14120F]"
                            : "bg-amber-400/15 text-amber-300 border-amber-400/35"
                        }`}
                      >
                        {firstOrderConfig.badgeText}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-extrabold ${
                          isNativeApp ? "text-[#047857]" : "text-emerald-400"
                        }`}
                      >
                        <CheckCircle2 size={11} />
                        Auto-Applied
                      </span>
                    </div>

                    <p
                      className={`mt-1 text-base sm:text-xl font-black tracking-tight leading-snug ${
                        isNativeApp ? "text-[#14120F]" : "text-white"
                      }`}
                    >
                      {firstOrderConfig.bannerTitle}
                    </p>

                    <p
                      className={`mt-0.5 text-[11px] sm:text-xs font-semibold leading-snug ${
                        isNativeApp ? "text-[#475569]" : "text-zinc-400"
                      }`}
                    >
                      {firstOrderConfig.minOrderAmount > 0
                        ? `Orders ₹${firstOrderConfig.minOrderAmount}+`
                        : "All orders"}{" "}
                      • {paymentSummary} • Code{" "}
                      <span
                        className={`font-mono font-black ${
                          isNativeApp ? "text-[#1D4ED8]" : "text-amber-300"
                        }`}
                      >
                        {firstOrderConfig.code}
                      </span>
                    </p>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <span
                        data-keep-dark={isNativeApp ? "true" : undefined}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider shadow-sm transition-all ${
                          isNativeApp
                            ? "bg-[#14120F] text-[#F0F9FF]"
                            : "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white"
                        }`}
                      >
                        <span>{offerCtaLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </div>
          )}

          {/* SLIDE 2: NEW SEASON DROP */}
          {showNewDropSlide && (
          <div className="w-full shrink-0">
            <Link
              href="/new-drops"
              onClick={handleSlideLinkClick}
              aria-label="Explore New Season Drop"
              className={`group relative flex min-h-[152px] sm:min-h-[164px] items-center justify-between gap-3 overflow-hidden rounded-2xl border p-4 sm:px-6 sm:py-5 active:scale-[0.99] transition-all ${
                isNativeApp
                  ? "bg-gradient-to-br from-[#FFFFFF] via-[#EFF8FF] to-[#BAE6FD]/80 border-[#93C5FD] shadow-[0_10px_26px_rgba(26,99,245,0.13)]"
                  : "bg-gradient-to-br from-[#141318] via-[#0F0E12] to-[#1D4ED8] border-amber-400/30 shadow-[0_12px_32px_rgba(0,0,0,0.5)] hover:border-amber-400/55"
              }`}
            >
              {/* Subtle Champagne Silk Accent Wave */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -right-10 -top-12 h-44 w-44 rounded-full blur-xl ${
                  isNativeApp
                    ? "bg-gradient-to-br from-[#38BDF8]/35 to-transparent"
                    : "bg-gradient-to-br from-amber-400/15 to-transparent"
                }`}
              />

              <div className="relative z-10 min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-[11px] font-black italic uppercase tracking-wider ${
                      isNativeApp ? "text-[#0B1F3A]" : "text-zinc-200"
                    }`}
                  >
                    New Season
                  </span>
                  <Crown className={`h-3.5 w-3.5 ${isNativeApp ? "text-[#0284C7]" : "text-amber-400"}`} />
                </div>

                <p className="mt-0.5 text-3xl sm:text-4xl font-black italic tracking-tight leading-none bg-gradient-to-r from-[#38BDF8] via-[#1A63F5] to-[#1D4ED8] bg-clip-text text-transparent">
                  DROP
                </p>

                <p
                  className={`mt-1.5 flex items-center gap-1 text-[11px] sm:text-xs font-bold ${
                    isNativeApp ? "text-[#475569]" : "text-zinc-400"
                  }`}
                >
                  <span>Fresh Culture Arrivals</span>
                </p>

                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] border border-[#E0F2FE] px-3.5 py-1.5 text-[11px] font-black text-white shadow-[0_4px_12px_rgba(184,128,12,0.28)]">
                  <span>Explore Now</span>
                  <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>

              {/* Right Showcase Preview Stack */}
              <div className="relative z-10 flex items-center -space-x-4 shrink-0 pr-1">
                {dropThumbs.length > 0 ? (
                  dropThumbs.map((src, idx) => (
                    <div
                      key={`${src}-${idx}`}
                      className={`h-24 w-18 sm:h-28 sm:w-20 rounded-xl overflow-hidden border-2 shadow-[0_6px_16px_rgba(120,85,15,0.18)] ${
                        isNativeApp
                          ? "border-[#FFFFFF] bg-[#FFFFFF]"
                          : "border-zinc-800 bg-zinc-900"
                      } ${idx === 0 ? "-rotate-3" : "rotate-3 translate-y-1"}`}
                    >
                      <img src={src} alt="New Drop preview" className="h-full w-full object-cover" />
                    </div>
                  ))
                ) : (
                  <div
                    className={`h-24 w-24 rounded-2xl border-2 p-2 shadow-lg flex items-center justify-center ${
                      isNativeApp
                        ? "border-[#93C5FD] bg-[#FFFFFF]"
                        : "border-amber-400/40 bg-zinc-900"
                    }`}
                  >
                    <img
                      src="/official-logo-sm.png"
                      alt="ZebAlpha Drop"
                      className="h-full w-full object-cover rounded-xl"
                    />
                  </div>
                )}
              </div>
            </Link>
          </div>
          )}
        </div>
      </div>

      {/* Animated Slide Indicator Pills */}
      {totalSlides > 1 && (
        <div
          className="mt-2.5 flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Promo Banner Slides"
        >
          {slideKeys.map((key, idx) => {
            const isActive = idx === safeActiveIndex;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={key === "first-order" ? "1st Order Offer Slide" : "New Season Drop Slide"}
                onClick={() => goToSlide(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                  isActive
                    ? isNativeApp
                      ? "w-6 bg-gradient-to-r from-[#2563EB] to-[#1A63F5]"
                      : "w-6 bg-gradient-to-r from-amber-300 to-amber-500"
                    : isNativeApp
                    ? "w-1.5 bg-[#93C5FD]/70 hover:bg-[#1A63F5]"
                    : "w-1.5 bg-zinc-700 hover:bg-zinc-500"
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}
