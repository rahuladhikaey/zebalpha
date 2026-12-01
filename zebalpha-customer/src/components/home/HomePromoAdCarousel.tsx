"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Gift,
  Palette,
  Shirt,
  Store,
  Zap,
} from "lucide-react";

interface AdBannerSlide {
  id: string;
  eyebrow: string;
  headline: string;
  subline: string;
  badgeText: string;
  ctaLabel: string;
  href: string;
  gradientStyle: string;
  accentGlowStyle: string;
  pillClass: string;
  icon: React.ReactNode;
}

const AD_BANNER_SLIDES: AdBannerSlide[] = [
  {
    id: "ad-first100",
    eyebrow: "WELCOME OFFER • AUTO-APPLIED",
    headline: "FLAT ₹100 OFF ON 1ST ORDER",
    subline: "Valid on orders ₹399+ • Both COD & UPI eligible",
    badgeText: "CODE: FIRST100",
    ctaLabel: "Shop Now",
    href: "/products",
    gradientStyle: "linear-gradient(125deg, #1E3A8A 0%, #2563EB 52%, #0EA5E9 100%)",
    accentGlowStyle: "radial-gradient(circle at 85% 25%, rgba(253, 224, 71, 0.32), transparent 55%)",
    pillClass: "bg-[#FDE047] text-[#111111]",
    icon: <Gift className="h-7 w-7 sm:h-9 sm:w-9 text-[#FDE047]" strokeWidth={2.2} />,
  },
  {
    id: "ad-custom-studio",
    eyebrow: "ZEBALPHA CUSTOM PRINT STUDIO",
    headline: "DESIGN & WEAR YOUR OWN ART",
    subline: "1-Click BG Remove • 240 GSM Oversized Tees, Hoodies & Totes",
    badgeText: "LIVE 3D PREVIEW",
    ctaLabel: "Customize Now",
    href: "/customize",
    gradientStyle: "linear-gradient(125deg, #BE123C 0%, #F03A46 52%, #F97316 100%)",
    accentGlowStyle: "radial-gradient(circle at 82% 30%, rgba(255, 237, 213, 0.3), transparent 58%)",
    pillClass: "bg-white text-[#BE123C]",
    icon: <Palette className="h-7 w-7 sm:h-9 sm:w-9 text-white" strokeWidth={2.2} />,
  },
  {
    id: "ad-zebquick",
    eyebrow: "EXPRESS LOCAL COMMERCE",
    headline: "ZEBQUICK 5–6 HR DELIVERY",
    subline: "Verified Local Sellers • Dailywear & Essentials Fast Drop",
    badgeText: "LAUNCHING 25 DEC",
    ctaLabel: "Explore ZebQuick",
    href: "/zeb-quick",
    gradientStyle: "linear-gradient(125deg, #C2410C 0%, #EA580C 48%, #F59E0B 100%)",
    accentGlowStyle: "radial-gradient(circle at 88% 20%, rgba(254, 240, 138, 0.35), transparent 55%)",
    pillClass: "bg-[#14120F] text-[#FDE047]",
    icon: <Zap className="h-7 w-7 sm:h-9 sm:w-9 text-[#FEF08A] fill-[#FEF08A]" strokeWidth={2} />,
  },
  {
    id: "ad-streetwear-240gsm",
    eyebrow: "SIGNATURE HEAVYWEIGHT EDITION",
    headline: "240 GSM STREETWEAR DROPS",
    subline: "Oversized Graphic Tees, Textured Zip Polos & Hoodies from ₹299",
    badgeText: "BESTSELLER SERIES",
    ctaLabel: "Explore Drops",
    href: "/products?search=oversized",
    gradientStyle: "linear-gradient(125deg, #09090B 0%, #1F1B14 55%, #78350F 100%)",
    accentGlowStyle: "radial-gradient(circle at 85% 30%, rgba(251, 191, 36, 0.34), transparent 55%)",
    pillClass: "bg-gradient-to-r from-[#FDE047] to-[#EAB308] text-[#111111]",
    icon: <Shirt className="h-7 w-7 sm:h-9 sm:w-9 text-[#FDE047]" strokeWidth={2.2} />,
  },
  {
    id: "ad-seller-zero-commission",
    eyebrow: "GROW YOUR BRAND ON ZEBALPHA",
    headline: "SELL AT 0% COMMISSION",
    subline: "19,000+ Pan-India Pin Codes • Fast Payouts • Zero Hidden Fees",
    badgeText: "0% PLATFORM FEE",
    ctaLabel: "Start Selling",
    href: "/seller",
    gradientStyle: "linear-gradient(125deg, #065F46 0%, #059669 50%, #0D9488 100%)",
    accentGlowStyle: "radial-gradient(circle at 85% 25%, rgba(167, 243, 208, 0.32), transparent 55%)",
    pillClass: "bg-white text-[#065F46]",
    icon: <Store className="h-7 w-7 sm:h-9 sm:w-9 text-[#A7F3D0]" strokeWidth={2.2} />,
  },
];

const AUTO_SLIDE_MS = 3800;

export function HomePromoAdCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const total = AD_BANNER_SLIDES.length;

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(goNext, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [isPaused, goNext]);

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true);
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const startX = touchStartX.current;
    const endX = e.changedTouches[0]?.clientX ?? null;
    if (startX !== null && endX !== null) {
      const delta = startX - endX;
      if (Math.abs(delta) > 40) {
        if (delta > 0) goNext();
        else goPrev();
      }
    }
    touchStartX.current = null;
    window.setTimeout(() => setIsPaused(false), 1200);
  };

  return (
    <section
      aria-label="Featured Promotional Ad Banners"
      className="mt-5 sm:mt-8 mb-2 select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div
        className="relative overflow-hidden rounded-2xl sm:rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.12)]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Sliding 5-Banner Track */}
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
        >
          {AD_BANNER_SLIDES.map((slide) => (
            <Link
              key={slide.id}
              href={slide.href}
              data-photo-overlay="true"
              style={{ background: slide.gradientStyle }}
              className="group relative flex min-w-full items-center justify-between gap-3 overflow-hidden px-4 py-4 sm:px-8 sm:py-6 md:px-10 md:py-7 text-white"
            >
              {/* Soft radial ambient glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: slide.accentGlowStyle }}
              />

              {/* Subtle decorative rings */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -bottom-10 h-36 w-36 rounded-full border border-white/15 bg-white/5"
              />

              {/* Left Copy & CTA */}
              <div className="relative z-10 min-w-0 flex-1 space-y-1.5 sm:space-y-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-black uppercase tracking-wider shadow-sm ${slide.pillClass}`}
                  >
                    {slide.badgeText}
                  </span>
                  <span className="text-[9.5px] sm:text-[11px] font-bold uppercase tracking-[0.14em] text-white/85 truncate">
                    {slide.eyebrow}
                  </span>
                </div>

                <h2 className="text-lg sm:text-2xl md:text-3xl font-black tracking-tight text-white leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]">
                  {slide.headline}
                </h2>

                <p className="text-[11.5px] sm:text-sm font-medium text-white/90 line-clamp-1 sm:line-clamp-2 max-w-xl">
                  {slide.subline}
                </p>

                <div className="pt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[11px] sm:text-xs font-black text-[#111111] shadow-md transition-transform duration-200 group-hover:translate-x-0.5">
                    <span>{slide.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.75} />
                  </span>
                </div>
              </div>

              {/* Right Visual Icon Emblem */}
              <div className="relative z-10 flex h-16 w-16 sm:h-20 sm:w-20 md:h-24 md:w-24 shrink-0 items-center justify-center rounded-2xl sm:rounded-3xl bg-white/14 border border-white/25 backdrop-blur-md shadow-inner transition-transform duration-300 group-hover:scale-105">
                {slide.icon}
              </div>
            </Link>
          ))}
        </div>

        {/* Desktop Prev / Next Controls */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            goPrev();
          }}
          aria-label="Previous ad banner"
          data-photo-overlay="true"
          className="hidden md:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md hover:bg-black/70 transition cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            goNext();
          }}
          aria-label="Next ad banner"
          data-photo-overlay="true"
          className="hidden md:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur-md hover:bg-black/70 transition cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Flipkart-Style Segmented Pill Pagination Dots */}
      <div className="mt-2.5 flex items-center justify-center gap-1.5" role="tablist" aria-label="Ad banner slides">
        {AD_BANNER_SLIDES.map((slide, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={`View banner ${idx + 1}: ${slide.headline}`}
              onClick={() => setActiveIndex(idx)}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                isActive
                  ? "w-7 bg-[#14120F]"
                  : "w-2 bg-neutral-300 hover:bg-neutral-400"
              }`}
            />
          );
        })}
      </div>
    </section>
  );
}
