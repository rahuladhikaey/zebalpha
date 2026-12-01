"use client";

import React, { useEffect, useState } from "react";
import { ArrowDown } from "lucide-react";
import { useOfficialTheme } from "@/lib/platform";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";

interface PdpStickyTopSummaryProps {
  productName: string;
  thumbnailUrl?: string | null;
  selectedColor?: string;
  displayPrice: number;
  displayMrp?: number;
  hasDiscount?: boolean;
  discountPercent?: number;
  hasVariants?: boolean;
}

export function PdpStickyTopSummary({
  productName,
  thumbnailUrl,
  selectedColor,
  displayPrice,
  displayMrp,
  hasDiscount = false,
  discountPercent = 0,
  hasVariants = false,
}: PdpStickyTopSummaryProps) {
  const isNativeApp = useOfficialTheme();
  const [visible, setVisible] = useState(false);
  const [topOffset, setTopOffset] = useState(64);

  useEffect(() => {
    let rafId = 0;

    const updateVisibility = () => {
      const y = window.scrollY || 0;
      const shouldShow = y > 460;
      setVisible((prev) => (prev !== shouldShow ? shouldShow : prev));

      if (shouldShow) {
        const headerEl = document.querySelector("header");
        if (headerEl) {
          const rect = headerEl.getBoundingClientRect();
          const computedBottom = Math.max(0, Math.round(rect.bottom));
          if (computedBottom > 20 && computedBottom < 180) {
            setTopOffset((prev) => (Math.abs(prev - computedBottom) > 1 ? computedBottom : prev));
          }
        }
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateVisibility();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    updateVisibility();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  if (!visible) return null;

  const resolvedThumb = thumbnailUrl
    ? IMAGE_VARIANTS.productGridCard(thumbnailUrl)
    : "/placeholder.jpg";

  const handleBarClick = () => {
    if (hasVariants) {
      const target =
        document.getElementById("color-selection-section") ||
        document.getElementById("size-selection-section");
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      style={{ top: `${topOffset}px` }}
      className={`fixed inset-x-0 z-40 border-b backdrop-blur-xl transition-all duration-200 animate-in fade-in slide-in-from-top-1 ${
        isNativeApp
          ? "bg-[#FFFFFF]/95 border-[#BAE6FD] text-[#14120F] shadow-[0_6px_18px_rgba(20,18,15,0.08)]"
          : "bg-zinc-950/92 border-zinc-800 text-white shadow-[0_8px_24px_rgba(0,0,0,0.55)]"
      }`}
    >
      <div
        onClick={handleBarClick}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") handleBarClick();
        }}
        className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-3.5 py-2 md:px-8 cursor-pointer"
      >
        {/* Left: Active Variant Mini Photo + Title */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className={`relative h-10 w-8.5 shrink-0 overflow-hidden rounded-lg border ${
              isNativeApp ? "border-[#BAE6FD] bg-[#F0F9FF]" : "border-zinc-800 bg-zinc-900"
            }`}
          >
            <img
              src={resolvedThumb}
              alt={productName}
              className="h-full w-full object-cover object-top"
            />
          </div>
          <div className="min-w-0">
            <p
              className={`truncate text-xs sm:text-sm font-bold leading-tight ${
                isNativeApp ? "text-[#14120F]" : "text-white"
              }`}
            >
              {productName}
            </p>
            {selectedColor && selectedColor !== "Default" && selectedColor !== "Standard" && (
              <p
                className={`truncate text-[10px] font-semibold capitalize ${
                  isNativeApp ? "text-[#475569]" : "text-zinc-400"
                }`}
              >
                Color: {selectedColor}
              </p>
            )}
          </div>
        </div>

        {/* Right: Flipkart-style % OFF + Strikethrough MRP + Selling Price */}
        <div className="flex items-baseline gap-1.5 shrink-0">
          {hasDiscount && discountPercent > 0 && (
            <span
              className={`inline-flex items-center text-[11px] font-extrabold ${
                isNativeApp ? "text-[#15803D]" : "text-emerald-400"
              }`}
            >
              <ArrowDown size={10} strokeWidth={3} className="-mr-0.5" />
              {discountPercent}%
            </span>
          )}
          {hasDiscount && displayMrp && (
            <span
              className={`hidden xs:inline text-[11px] font-semibold line-through ${
                isNativeApp ? "text-[#475569]" : "text-zinc-500"
              }`}
            >
              ₹{displayMrp.toLocaleString("en-IN")}
            </span>
          )}
          <span
            className={`text-sm sm:text-base font-black tracking-tight ${
              isNativeApp ? "text-[#111111]" : "text-white"
            }`}
          >
            ₹{displayPrice.toLocaleString("en-IN")}
          </span>
        </div>
      </div>
    </div>
  );
}
