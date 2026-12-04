"use client";

import React from "react";
import Link from "next/link";
import { Flame, Sparkles, Heart, Bookmark } from "lucide-react";
import {
  getResponsiveGridColsClass,
  getTitleAlignClass,
  getTitleSizeClass,
  getWidgetStyle,
  type CardImageTransform,
  type CategoryThemeTokens,
  type CategoryWidgetConfig,
} from "@/lib/categoryStorefrontTypes";
import type { StorefrontProductCard } from "@/lib/categoryStorefrontLoader";
import { SmartFitImage } from "../SmartFitImage";

interface CommonProps {
  widget: CategoryWidgetConfig;
  categoryId: string;
  tokens: CategoryThemeTokens;
  products: StorefrontProductCard[];
}

// ---------------------------------------------------------------------------
// 1. "Shop for someone" 3-Column Audience Split (Video 2: 00:05–00:08)
// ---------------------------------------------------------------------------
export function AudienceSplit3ColWidget({ widget, categoryId, tokens, products }: CommonProps) {
  const catParam = encodeURIComponent(categoryId);
  const variant = widget.style_variant || "mint_framed";
  const frameColor =
    variant === "blush_framed"
      ? "#F6BDD6"
      : variant === "gold_framed"
        ? "#EBD3A5"
        : tokens.borderColor || "#C8E1FA";
  const softBg =
    variant === "blush_framed"
      ? "#FFF4F9"
      : variant === "gold_framed"
        ? "#FDF8EE"
        : tokens.softTintBg || "#F2F8FF";
  const wStyle = getWidgetStyle(widget);
  const hasCustomH = Boolean(wStyle.cardHeightMobile || wStyle.cardHeightDesktop);
  const cardHVars = hasCustomH
    ? ({
        "--cs-h-m": `${wStyle.cardHeightMobile || 135}px`,
        "--cs-h-d": `${wStyle.cardHeightDesktop || 195}px`,
      } as React.CSSProperties)
    : undefined;

  const cards: Array<{ id: string; title: string; image_url?: string; tag_filter?: string; destination_url?: string } & CardImageTransform> =
    Array.isArray(widget.config?.cards) ? widget.config.cards : [];

  if (cards.length === 0) return null;

  const gridClass = getResponsiveGridColsClass(
    wStyle.mobileCols,
    wStyle.desktopCols,
    "grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6"
  );

  return (
    <section
      className="max-w-[1440px] mx-auto px-3 md:px-6 py-3"
      style={typeof wStyle.paddingY === "number" ? { paddingTop: `${wStyle.paddingY}px`, paddingBottom: `${wStyle.paddingY}px` } : undefined}
    >
      {!wStyle.hideTitle && (
        <h2
          className={`font-black text-zinc-900 tracking-tight mb-3 ${getTitleSizeClass(wStyle.titleSize, "text-base md:text-xl")} ${getTitleAlignClass(wStyle.titleAlign, "text-left")}`}
          style={wStyle.titleColor ? { color: wStyle.titleColor } : undefined}
        >
          {widget.title}
        </h2>
      )}
      <div
        className={`grid ${gridClass} gap-2.5 md:gap-4`}
        style={typeof wStyle.gapPx === "number" ? { gap: `${wStyle.gapPx}px` } : undefined}
      >
        {cards.map((card, idx) => {
          const matchedProd =
            products.find((p) => card.tag_filter && p.storeTags.includes(card.tag_filter.toLowerCase())) ||
            products[idx * 2];
          const imgUrl = card.image_url || matchedProd?.image_url || "";
          const href = card.destination_url || `/products?category=${catParam}&tag=${encodeURIComponent(card.tag_filter || card.title)}`;

          return (
            <Link key={card.id || idx} href={href} className="group flex flex-col items-center">
              <div
                className={`w-full rounded-2xl overflow-hidden border-[1.5px] shadow-[0_6px_18px_rgba(15,23,42,0.06)] group-hover:shadow-md transition-all ${
                  hasCustomH ? "cs-h-responsive" : "aspect-[4/4.3]"
                }`}
                style={{
                  borderColor: frameColor,
                  backgroundColor: softBg,
                  ...(typeof wStyle.borderRadius === "number" ? { borderRadius: `${wStyle.borderRadius}px` } : {}),
                  ...cardHVars,
                }}
              >
                {imgUrl ? (
                  <SmartFitImage
                    src={imgUrl}
                    alt={card.title}
                    transform={card}
                    imgClassName="group-hover:scale-[1.03]"
                  />
                ) : (
                  <div
                    className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-3 text-center"
                    style={{
                      background: `radial-gradient(circle at 50% 35%, ${frameColor}28 0%, ${softBg} 85%)`,
                    }}
                  >
                    <Sparkles className="h-6 w-6 opacity-75" style={{ color: frameColor }} />
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-700 line-clamp-2">
                      {card.title}
                    </span>
                  </div>
                )}
              </div>
              <span className="mt-1.5 text-xs sm:text-sm font-extrabold text-zinc-900 text-center line-clamp-1">
                {card.title}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 2. "trendy" 2x2 Dark Lookbook + Horizontal Trend Rail OR Beauty 4:5 Strip
//    (Video 2: 00:12–00:17 & Video 1: 00:14)
// ---------------------------------------------------------------------------
export function TrendLookbookWidget({ widget, categoryId, tokens, products }: CommonProps) {
  const catParam = encodeURIComponent(categoryId);
  const variant = widget.style_variant || "dark_2x2_and_rail";
  const wStyle = getWidgetStyle(widget);
  const hasCustomH = Boolean(wStyle.cardHeightMobile || wStyle.cardHeightDesktop);
  const cardHVars = hasCustomH
    ? ({
        "--cs-h-m": `${wStyle.cardHeightMobile || 210}px`,
        "--cs-h-d": `${wStyle.cardHeightDesktop || 240}px`,
      } as React.CSSProperties)
    : undefined;
  const gridClass = getResponsiveGridColsClass(
    wStyle.mobileCols,
    wStyle.desktopCols,
    "grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
  );
  const manualItems: Array<{ title: string; offer?: string; tag?: string; image_url?: string; destination_url?: string } & CardImageTransform> =
    Array.isArray(widget.config?.items) ? widget.config.items : [];

  // VARIANT A: Beauty 4:5 Editorial Portrait Strip (Video 1: "Black Friday Specials")
  if (variant === "editorial_4x5_strip") {
    const cards =
      manualItems.length > 0
        ? manualItems.map((it, idx) => ({
            id: `ed-${idx}`,
            title: it.title,
            offer: it.offer || "Explore",
            image_url: it.image_url || products[idx * 2]?.image_url || "",
            href: it.destination_url || `/products?category=${catParam}&tag=${encodeURIComponent(it.tag || it.title)}`,
          }))
        : products.slice(0, 6).map((p) => ({
            id: `ed-p-${p.id}`,
            title: p.brand,
            offer: p.discountPercent >= 10 ? `Up to ${p.discountPercent}% Off` : `₹${p.price}`,
            image_url: p.image_url,
            href: `/products/${p.id}`,
          }));

    if (cards.length === 0) return null;

    return (
      <section className="max-w-[1440px] mx-auto px-3 md:px-6 py-3">
        <div className="mb-3">
          <h2 className="text-base md:text-xl font-black text-zinc-900 tracking-tight">{widget.title}</h2>
          {widget.subtitle && <p className="text-xs text-zinc-500 font-medium">{widget.subtitle}</p>}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2.5 md:gap-4">
          {cards.map((c) => (
            <Link
              key={c.id}
              href={c.href}
              data-keep-dark="true"
              className="group relative w-full aspect-[4/5] rounded-2xl overflow-hidden bg-gradient-to-br from-zinc-900 via-zinc-800 to-zinc-950 shadow-sm hover:shadow-lg transition-all"
            >
              {c.image_url && (
                <SmartFitImage
                  src={c.image_url}
                  alt={c.title}
                  imgClassName="group-hover:scale-[1.03]"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
              <div className="absolute bottom-3 inset-x-3 text-center">
                <p className="text-sm md:text-base font-black text-white uppercase tracking-tight leading-tight">
                  {c.title}
                </p>
                <span
                  className="inline-block mt-1 rounded-full px-2.5 py-0.5 text-[10px] font-black"
                  style={{ backgroundColor: tokens.accentBg, color: tokens.accentText }}
                >
                  {c.offer}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  // VARIANT B: Fashion "trendy" 2x2 Dark Grid + Horizontal Trend Rail (Video 2: 00:12–00:17)
  const sortedProds = [...products].filter((p) => p.image_url);
  if (sortedProds.length === 0 && manualItems.length === 0) return null;

  const topGrid = (manualItems.length >= 4 ? manualItems.slice(0, 4) : sortedProds.slice(0, 4).map((p) => ({
    title: p.name.split(" ").slice(0, 2).join(" "),
    offer: p.discountPercent >= 25 ? `Min. ${p.discountPercent}% Off` : `Under ₹${Math.ceil(p.price / 50) * 50}`,
    image_url: p.image_url,
    destination_url: `/products/${p.id}`,
  })));

  const trendRail = sortedProds.slice(4, 12);

  return (
    <section className="max-w-[1440px] mx-auto px-3 md:px-6 py-3 space-y-3">
      {/* Trendy Header Pill */}
      <div className="text-center py-1">
        <div className="inline-flex items-center gap-1.5 text-xl md:text-2xl font-black tracking-tight text-zinc-950">
          <span>{widget.config?.badge_brand || "trendy"}</span>
          <Flame className="h-5 w-5 text-orange-500 fill-orange-500" />
        </div>
        <div
          className="mt-1 inline-block rounded-full px-4 py-0.5 text-[11px] font-black uppercase tracking-wider"
          style={{ backgroundColor: tokens.accentBg, color: tokens.accentText }}
        >
          {widget.title}
        </div>
      </div>

      {/* Responsive Clean White Editorial Lookbook Grid (Video 00:04–00:05 signature!) */}
      <div
        className={`grid ${gridClass} gap-2.5 md:gap-4`}
        style={typeof wStyle.gapPx === "number" ? { gap: `${wStyle.gapPx}px` } : undefined}
      >
        {topGrid.map((item, idx) => (
          <Link
            key={`tr-grid-${idx}`}
            href={item.destination_url || `/products?category=${catParam}`}
            className="group flex flex-col rounded-[20px] overflow-hidden bg-white border border-zinc-200/90 shadow-[0_6px_18px_rgba(15,23,42,0.06)] hover:shadow-md transition-all"
            style={{
              ...(typeof wStyle.borderRadius === "number" ? { borderRadius: `${wStyle.borderRadius}px` } : {}),
            }}
          >
            <div
              className={`relative w-full bg-zinc-50 overflow-hidden ${
                hasCustomH ? "cs-h-responsive" : "aspect-[4/4.4]"
              }`}
              style={cardHVars}
            >
              {item.image_url ? (
                <SmartFitImage
                  src={item.image_url}
                  alt={item.title}
                  transform={item as CardImageTransform}
                  imgClassName="group-hover:scale-[1.03]"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-zinc-400">
                  {item.title}
                </div>
              )}
            </div>
            <div className="px-2.5 py-2.5 text-center bg-white border-t border-zinc-100">
              <p className="text-xs sm:text-sm font-black tracking-tight text-zinc-950 truncate">
                {item.title}
              </p>
              <p className="mt-0.5 text-[11px] font-extrabold text-zinc-700 truncate">
                {item.offer}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {/* Horizontal "INSTA FINDS" Social Lookbook Cards (Video 00:27–00:34 signature!) */}
      {trendRail.length > 0 && (
        <div className="pt-2 space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-[11px] font-black uppercase tracking-[0.18em] text-zinc-700">
            <Sparkles className="h-3.5 w-3.5 text-pink-500" />
            <span>INSTA FINDS • FEED WORTHY AESTHETICS</span>
          </div>
          <div className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth pt-1 pb-1">
            {trendRail.map((p) => (
              <Link
                key={`tr-rail-${p.id}`}
                href={`/products/${p.id}`}
                className="group shrink-0 w-[148px] sm:w-[172px] md:w-[192px] rounded-2xl overflow-hidden border border-[#EAE0D5] bg-[#FAF4EC] shadow-sm hover:shadow-md transition-all flex flex-col"
              >
                <p className="px-2.5 pt-2.5 pb-1.5 text-xs font-black tracking-tight text-zinc-900 truncate text-center">
                  {p.name.split(" ").slice(0, 2).join(" ")}
                </p>
                <div className="px-2">
                  <div className="aspect-[4/4.2] w-full rounded-xl bg-white overflow-hidden border border-white shadow-xs">
                    <SmartFitImage
                      src={p.image_url}
                      alt={p.name}
                      imgClassName="group-hover:scale-[1.04]"
                    />
                  </div>
                </div>
                <div className="px-2.5 py-1.5 flex items-center justify-between text-zinc-600">
                  <Heart className="h-3.5 w-3.5 fill-rose-500 text-rose-500" />
                  <Bookmark className="h-3.5 w-3.5 text-emerald-700 fill-emerald-700" />
                </div>
                <div
                  data-photo-overlay="true"
                  className="py-1.5 px-2 text-center text-[11px] font-black uppercase tracking-wider text-white"
                  style={{ backgroundColor: "#18181B", color: "#FFFFFF" }}
                >
                  {p.discountPercent >= 20 ? `MIN. ${p.discountPercent}% OFF` : `FROM ₹${p.price}`}
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. "Occasion coming up?" 2-Column Editorial Cards (Video 2: 00:13, 00:18)
// ---------------------------------------------------------------------------
export function Occasion2ColWidget({ widget, categoryId, tokens, products }: CommonProps) {
  const catParam = encodeURIComponent(categoryId);
  const wStyle = getWidgetStyle(widget);
  const hasCustomH = Boolean(wStyle.cardHeightMobile || wStyle.cardHeightDesktop);
  const cardHVars = hasCustomH
    ? ({
        "--cs-h-m": `${wStyle.cardHeightMobile || 190}px`,
        "--cs-h-d": `${wStyle.cardHeightDesktop || 230}px`,
      } as React.CSSProperties)
    : undefined;
  const gridClass = getResponsiveGridColsClass(
    wStyle.mobileCols,
    wStyle.desktopCols,
    "grid-cols-2 sm:grid-cols-3 md:grid-cols-4"
  );
  const cards: Array<{ id: string; title: string; image_url?: string; tag_filter?: string; destination_url?: string } & CardImageTransform> =
    Array.isArray(widget.config?.cards) ? widget.config.cards : [];

  if (cards.length === 0) return null;

  return (
    <section
      className="max-w-[1440px] mx-auto px-3 md:px-6 py-3"
      style={typeof wStyle.paddingY === "number" ? { paddingTop: `${wStyle.paddingY}px`, paddingBottom: `${wStyle.paddingY}px` } : undefined}
    >
      <div className={`${getTitleAlignClass(wStyle.titleAlign, "text-center")} mb-3`}>
        {!wStyle.hideTitle && (
          <h2
            className={`font-black text-zinc-950 tracking-tight ${getTitleSizeClass(wStyle.titleSize, "text-lg md:text-2xl")}`}
            style={wStyle.titleColor ? { color: wStyle.titleColor } : undefined}
          >
            {widget.title}
          </h2>
        )}
        {!wStyle.hideSubtitle && widget.subtitle && (
          <p
            className="inline-flex items-center gap-1 mt-0.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold"
            style={{ backgroundColor: tokens.accentBg, color: tokens.accentText }}
          >
            <Sparkles className="h-3 w-3" />
            {widget.subtitle}
          </p>
        )}
      </div>

      <div
        className={`grid ${gridClass} gap-3 md:gap-4`}
        style={typeof wStyle.gapPx === "number" ? { gap: `${wStyle.gapPx}px` } : undefined}
      >
        {cards.map((card, idx) => {
          const matchedProd =
            products.find((p) => card.tag_filter && p.storeTags.includes(card.tag_filter.toLowerCase())) ||
            products[idx + 2];
          const imgUrl = card.image_url || matchedProd?.image_url || "";
          const href = card.destination_url || `/products?category=${catParam}&tag=${encodeURIComponent(card.tag_filter || card.title)}`;

          return (
            <Link
              key={card.id || idx}
              href={href}
              className={`group relative rounded-2xl overflow-hidden border p-1.5 flex flex-col shadow-[0_6px_18px_rgba(15,23,42,0.07)] hover:shadow-md transition-all ${
                hasCustomH ? "cs-h-responsive" : "aspect-[4/4.6]"
              }`}
              style={{
                backgroundColor: tokens.softTintBg,
                borderColor: tokens.borderColor,
                ...(typeof wStyle.borderRadius === "number" ? { borderRadius: `${wStyle.borderRadius}px` } : {}),
                ...cardHVars,
              }}
            >
              <div className="relative flex-1 w-full rounded-xl overflow-hidden bg-white">
                {imgUrl ? (
                  <SmartFitImage
                    src={imgUrl}
                    alt={card.title}
                    transform={card}
                    imgClassName="group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Sparkles className="h-8 w-8 opacity-50" style={{ color: tokens.pillBg }} />
                  </div>
                )}
              </div>
              <div
                className="mt-1.5 rounded-xl py-1.5 px-2.5 text-center text-xs sm:text-sm font-black uppercase tracking-wide bg-white border"
                style={{ borderColor: tokens.borderColor, color: tokens.accentText }}
              >
                {card.title}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
