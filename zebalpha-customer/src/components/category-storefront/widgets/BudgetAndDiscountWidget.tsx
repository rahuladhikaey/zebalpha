"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  getResponsiveGridColsClass,
  getTitleAlignClass,
  getTitleSizeClass,
  getWidgetStyle,
  isAquaSplashBeautyTheme,
  type CategoryThemeTokens,
  type CategoryWidgetConfig,
} from "@/lib/categoryStorefrontTypes";
import type { StorefrontProductCard } from "@/lib/categoryStorefrontLoader";

interface BudgetAndDiscountWidgetProps {
  widget: CategoryWidgetConfig;
  categoryId: string;
  tokens: CategoryThemeTokens;
  products?: StorefrontProductCard[];
}

function computeSmartPriceSlabs(products: StorefrontProductCard[], fallback: number[]): number[] {
  const prices = products
    .map((p) => Number(p.price || 0))
    .filter((p) => p > 0)
    .sort((a, b) => a - b);
  if (prices.length === 0) return fallback;

  const minP = prices[0];
  const maxP = prices[prices.length - 1];
  const roundToNice = (n: number) => {
    if (n <= 299) return Math.ceil(n / 50) * 50 - 1;
    if (n <= 999) return Math.ceil(n / 100) * 100 - 1;
    return Math.ceil(n / 250) * 250 - 1;
  };

  const s1 = roundToNice(Math.max(199, minP));
  const s2 = roundToNice(Math.max(s1 + 100, prices[Math.floor(prices.length * 0.55)] || s1 + 100));
  const s3 = roundToNice(Math.max(s2 + 100, maxP));
  return Array.from(new Set([s1, s2, s3])).sort((a, b) => a - b);
}

export function BudgetAndDiscountWidget({
  widget,
  categoryId,
  tokens,
  products = [],
}: BudgetAndDiscountWidgetProps) {
  const catParam = encodeURIComponent(categoryId);
  const variant = widget.style_variant || "ticket_3col";
  const cfg = widget.config || {};
  const wStyle = getWidgetStyle(widget);
  const padStyle: React.CSSProperties =
    typeof wStyle.paddingY === "number" ? { paddingTop: `${wStyle.paddingY}px`, paddingBottom: `${wStyle.paddingY}px` } : {};
  const radiusStyle: React.CSSProperties =
    typeof wStyle.borderRadius === "number" ? { borderRadius: `${wStyle.borderRadius}px` } : {};
  const gapStyle: React.CSSProperties =
    typeof wStyle.gapPx === "number" ? { gap: `${wStyle.gapPx}px` } : {};

  const configuredPriceSlabs: number[] =
    Array.isArray(cfg.price_slabs) && cfg.price_slabs.length > 0
      ? cfg.price_slabs.map(Number).filter((n: number) => !isNaN(n) && n > 0)
      : [299, 499, 799];

  // If smart_auto_slabs is enabled (or auto_fill is on and none of the default slabs have matching items),
  // automatically align slabs to real product prices so every card shows live products!
  const anyMatchesConfigured =
    products.length === 0 ||
    configuredPriceSlabs.some((slab) => products.some((p) => p.price > 0 && p.price <= slab));

  const priceSlabs =
    cfg.smart_auto_slabs === true || (widget.auto_fill !== false && !anyMatchesConfigured)
      ? computeSmartPriceSlabs(products, configuredPriceSlabs)
      : configuredPriceSlabs;

  const discountSlabs: number[] =
    Array.isArray(cfg.discount_slabs) && cfg.discount_slabs.length > 0
      ? cfg.discount_slabs.map(Number).filter((n: number) => !isNaN(n) && n > 0)
      : [30, 50, 70];

  const countUnderPrice = (maxP: number) => products.filter((p) => p.price > 0 && p.price <= maxP).length;
  const countMinDiscount = (minD: number) => products.filter((p) => p.discountPercent >= minD).length;

  const priceGridCols =
    priceSlabs.length <= 2
      ? "grid-cols-2"
      : priceSlabs.length === 4
        ? "grid-cols-2 sm:grid-cols-4"
        : "grid-cols-3";

  const discGridCols =
    discountSlabs.length <= 2
      ? "grid-cols-2"
      : discountSlabs.length === 4
        ? "grid-cols-2 sm:grid-cols-4"
        : "grid-cols-3";

  // VARIANT A: Beauty 3x2 / Dynamic Price & Discount Grid (Pantone 2027 Aqua Splash & White OR Dark Neon)
  if (variant === "neon_grid_3x2") {
    const totalCards = priceSlabs.length + discountSlabs.length;
    const isAquaBeauty = isAquaSplashBeautyTheme(tokens);
    return (
      <section className="max-w-[1440px] mx-auto px-3 md:px-6 py-4">
        <div className="mb-3">
          <h2 className="text-base md:text-xl font-black text-zinc-900 tracking-tight">{widget.title}</h2>
          {widget.subtitle && <p className="text-xs text-zinc-500 font-medium">{widget.subtitle}</p>}
        </div>

        <div
          className={`grid grid-cols-3 gap-2.5 md:gap-4 ${
            totalCards >= 6 ? "lg:grid-cols-6" : totalCards === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"
          }`}
        >
          {priceSlabs.map((price) => {
            const matchCnt = countUnderPrice(price);
            return (
              <Link
                key={`under-${price}`}
                href={`/products?category=${catParam}&maxPrice=${price}&sort=price_asc`}
                data-keep-dark={isAquaBeauty ? undefined : "true"}
                className={`group relative overflow-hidden rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between min-h-[104px] sm:min-h-[132px] border hover:-translate-y-0.5 transition-all ${
                  isAquaBeauty
                    ? "bg-gradient-to-br from-white via-[#F4FBFB] to-[#D6F0F1] border-[#85CED1] shadow-[0_6px_18px_rgba(13,110,115,0.10)]"
                    : "bg-[#161B1A] border-emerald-500/20 shadow-md"
                }`}
              >
                <div
                  className={`pointer-events-none absolute -right-4 -bottom-4 h-20 w-20 rounded-full blur-xl ${
                    isAquaBeauty ? "bg-[#85CED1]/45" : "bg-emerald-400/20"
                  }`}
                />
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      isAquaBeauty ? "text-[#0D6E73]" : "text-emerald-300/90"
                    }`}
                  >
                    Under
                  </span>
                  {matchCnt > 0 && (
                    <span
                      className={`text-[10px] font-bold ${
                        isAquaBeauty ? "text-[#3B686D]" : "text-emerald-200/80"
                      }`}
                    >
                      {matchCnt} items
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between">
                  <span
                    className={`text-xl sm:text-3xl font-black tracking-tight leading-none ${
                      isAquaBeauty ? "text-[#0B2E33]" : "text-emerald-400"
                    }`}
                  >
                    ₹{price}
                  </span>
                  <ArrowRight
                    className={`h-4 w-4 group-hover:translate-x-0.5 transition-transform ${
                      isAquaBeauty ? "text-[#0D6E73]" : "text-emerald-300"
                    }`}
                  />
                </div>
              </Link>
            );
          })}

          {discountSlabs.map((disc) => {
            const matchCnt = countMinDiscount(disc);
            return (
              <Link
                key={`disc-${disc}`}
                href={`/products?category=${catParam}&minDiscount=${disc}&sort=discount_desc`}
                data-keep-dark={isAquaBeauty ? undefined : "true"}
                className={`group relative overflow-hidden rounded-2xl p-3.5 sm:p-5 flex flex-col justify-between min-h-[104px] sm:min-h-[132px] border hover:-translate-y-0.5 transition-all ${
                  isAquaBeauty
                    ? "bg-gradient-to-br from-[#85CED1] via-[#B4E3E5] to-white border-[#85CED1] shadow-[0_6px_18px_rgba(13,110,115,0.12)]"
                    : "bg-[#161B1A] border-emerald-500/20 shadow-md"
                }`}
              >
                <div
                  className={`pointer-events-none absolute -right-4 -bottom-4 h-20 w-20 rounded-full blur-xl ${
                    isAquaBeauty ? "bg-white/60" : "bg-emerald-400/20"
                  }`}
                />
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      isAquaBeauty ? "text-[#0B2E33]" : "text-emerald-300/90"
                    }`}
                  >
                    Min.
                  </span>
                  {matchCnt > 0 && (
                    <span
                      className={`text-[10px] font-bold ${
                        isAquaBeauty ? "text-[#0D6E73]" : "text-emerald-200/80"
                      }`}
                    >
                      {matchCnt} items
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between">
                  <span
                    className={`text-xl sm:text-3xl font-black tracking-tight leading-none ${
                      isAquaBeauty ? "text-[#0B2E33]" : "text-emerald-400"
                    }`}
                  >
                    {disc}% <span className="text-sm sm:text-lg">Off</span>
                  </span>
                  <ArrowRight
                    className={`h-4 w-4 group-hover:translate-x-0.5 transition-transform ${
                      isAquaBeauty ? "text-[#0D6E73]" : "text-emerald-300"
                    }`}
                  />
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    );
  }

  // VARIANT B: Fashion Perforated Ticket Cards (Dynamic count + Canva Spacing, Columns, Radius & Typography)
  const customPriceGrid = getResponsiveGridColsClass(wStyle.mobileCols, wStyle.desktopCols, priceGridCols);
  return (
    <section className="max-w-[1440px] mx-auto px-3 md:px-6 py-4" style={padStyle}>
      <div className={`${getTitleAlignClass(wStyle.titleAlign, "text-center")} mb-3.5`}>
        {!wStyle.hideTitle && (
          <h2
            className={`font-black italic text-zinc-950 tracking-tight ${getTitleSizeClass(wStyle.titleSize, "text-lg md:text-2xl")}`}
            style={wStyle.titleColor ? { color: wStyle.titleColor } : undefined}
          >
            {widget.title}
          </h2>
        )}
        {!wStyle.hideSubtitle && widget.subtitle && (
          <p
            className="inline-block mt-0.5 rounded-full px-3 py-0.5 text-[11px] font-black"
            style={{ backgroundColor: tokens.accentBg, color: tokens.accentText }}
          >
            {widget.subtitle}
          </p>
        )}
      </div>

      {/* Dynamic Clean White "PRICE STEALS" Cards (Video 00:42 signature!) */}
      {priceSlabs.length > 0 && (
        <div
          className={`grid ${customPriceGrid} gap-2.5 md:gap-4 max-w-4xl mx-auto`}
          style={gapStyle}
        >
          {priceSlabs.map((price, idx) => {
            const matchCnt = countUnderPrice(price);
            const cardPalettes = [
              { bg: "linear-gradient(135deg, #FFFFFF 0%, #EEF7FF 100%)", border: "#93C5FD", ink: "#1E3A5F" },
              { bg: "linear-gradient(135deg, #FFFFFF 0%, #ECFDF5 100%)", border: "#6EE7B7", ink: "#114B3C" },
              { bg: "linear-gradient(135deg, #FFFFFF 0%, #FFF7ED 100%)", border: "#FCD34D", ink: "#4A2E05" },
            ];
            const pal = cardPalettes[idx % cardPalettes.length];
            return (
              <Link
                key={`ticket-${price}`}
                href={`/products?category=${catParam}&maxPrice=${price}&sort=price_asc`}
                className="group relative rounded-2xl p-3 sm:p-5 text-center border-2 shadow-[0_6px_16px_rgba(15,23,42,0.06)] hover:-translate-y-0.5 hover:shadow-md transition-all overflow-hidden"
                style={{
                  background: pal.bg,
                  borderColor: pal.border,
                  color: pal.ink,
                  ...radiusStyle,
                }}
              >
                <p className="text-[10px] sm:text-xs font-black uppercase tracking-widest opacity-80">UNDER</p>
                <p className="text-xl sm:text-3xl font-black italic tracking-tight leading-tight mt-0.5">₹{price}</p>
                {matchCnt > 0 && (
                  <p className="text-[10px] font-extrabold opacity-75 mt-0.5">{matchCnt} live picks</p>
                )}
                <div
                  data-photo-overlay="true"
                  className="mt-2 inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full text-white shadow-sm group-hover:translate-x-0.5 transition-transform"
                  style={{ backgroundColor: pal.ink, color: "#FFFFFF" }}
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Dynamic Discount Pills Row */}
      {discountSlabs.length > 0 && (
        <div className={`mt-3 grid ${discGridCols} gap-2.5 md:gap-4 max-w-4xl mx-auto`}>
          {discountSlabs.map((disc) => (
            <Link
              key={`min-disc-${disc}`}
              href={`/products?category=${catParam}&minDiscount=${disc}&sort=discount_desc`}
              className="rounded-xl border py-2 px-3 text-center text-xs sm:text-sm font-black tracking-tight shadow-xs hover:shadow-sm transition flex items-center justify-center gap-1 bg-white"
              style={{ borderColor: tokens.borderColor, color: tokens.accentText }}
            >
              <span>Min. {disc}% Off</span>
              <ArrowRight className="h-3.5 w-3.5" style={{ color: tokens.pillBg }} />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
