"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BadgeCheck } from "lucide-react";

export interface OfficialPartnerBrandItem {
  id: string;
  name: string;
  icon_url: string;
  href: string;
  tile_color?: string;
  badge?: string;
  display_order: number;
  is_active: boolean;
}

export interface OfficialPartnerBrandsConfig {
  enabled: boolean;
  title: string;
  show_title: boolean;
  items: OfficialPartnerBrandItem[];
}

function darkenHex(hex: string, amount = 22): string {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.slice(1) : "DBEAFE";
  const r = Math.max(0, parseInt(clean.slice(0, 2), 16) - amount);
  const g = Math.max(0, parseInt(clean.slice(2, 4), 16) - amount);
  const b = Math.max(0, parseInt(clean.slice(4, 6), 16) - amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export function OfficialPartnerBrandsStrip({
  config,
}: {
  config: OfficialPartnerBrandsConfig | null;
}) {
  const [failedIcons, setFailedIcons] = useState<Record<string, boolean>>({});

  if (!config || config.enabled === false) return null;

  const activeItems = (config.items || [])
    .filter((item) => item && item.is_active !== false && item.name && item.icon_url)
    .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));

  if (activeItems.length === 0) return null;

  return (
    <section
      aria-label={config.title || "Official Partner Brands"}
      className="my-3.5 sm:my-5 select-none"
    >
      {config.show_title && config.title && (
        <div className="mb-2.5 flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <BadgeCheck className="h-4 w-4 text-[#1A63F5] shrink-0" />
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-[#111827]">
              {config.title}
            </h2>
          </div>
          <span className="text-[10px] font-bold text-[#4B5563]">
            {activeItems.length} Official {activeItems.length === 1 ? "Brand" : "Brands"}
          </span>
        </div>
      )}

      {/* Horizontal Flipkart-style 3D Pedestal Icon Rail — touch-auto preserves smooth vertical page scroll */}
      <div
        className="w-full overflow-x-auto no-scrollbar py-1.5 -mx-0.5 px-0.5"
        style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-x pan-y" }}
      >
        <div className="flex items-start gap-3 sm:gap-5 w-max min-w-full sm:justify-start">
          {activeItems.map((brand) => {
            const tileBg = /^#[0-9A-Fa-f]{6}$/.test(brand.tile_color || "")
              ? String(brand.tile_color)
              : "#E0F2FE";
            const tileLip = darkenHex(tileBg, 26);
            const targetHref = brand.href?.trim() || `/products?brand=${encodeURIComponent(brand.name)}`;
            const isExternal = /^https?:\/\//i.test(targetHref);
            const hasFailed = Boolean(failedIcons[brand.id]);

            const content = (
              <>
                {/* 3D Floating Icon Stage + Tilted Cushion Pedestal */}
                <div className="relative flex h-[68px] w-[68px] sm:h-[78px] sm:w-[78px] items-center justify-center">
                  {/* Soft 3D Tilted Pedestal Platform (Flipkart Style) */}
                  <div
                    aria-hidden="true"
                    style={{
                      background: `linear-gradient(180deg, #FFFFFF 0%, ${tileBg} 68%, ${tileBg} 100%)`,
                      boxShadow: `0 4px 0 ${tileLip}, 0 8px 14px rgba(15, 23, 42, 0.11)`,
                      transform: "perspective(160px) rotateX(46deg)",
                    }}
                    className="absolute bottom-[3px] left-1/2 -translate-x-1/2 h-[34px] w-[58px] sm:h-[38px] sm:w-[66px] rounded-[14px] border border-white/80 transition-transform duration-300 group-hover:scale-105"
                  />

                  {/* Official Brand Logo Floating Cleanly Above Pedestal */}
                  {hasFailed ? (
                    <div className="relative z-10 mb-2 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-white border border-[#DCEBFF] shadow-md">
                      <span className="text-sm font-black uppercase text-[#1A63F5]">
                        {brand.name.slice(0, 2)}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={brand.icon_url}
                      alt={`${brand.name} official logo`}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setFailedIcons((prev) => ({ ...prev, [brand.id]: true }))
                      }
                      className="relative z-10 mb-2 h-[52px] w-[52px] sm:h-[60px] sm:w-[60px] object-contain drop-shadow-[0_6px_9px_rgba(15,23,42,0.16)] transition-transform duration-300 group-hover:-translate-y-1 group-active:scale-95"
                    />
                  )}

                  {/* Optional Micro Badge */}
                  {brand.badge && (
                    <span
                      data-photo-overlay="true"
                      style={{ color: "#FFFFFF" }}
                      className="absolute -top-0.5 right-0 z-20 rounded-full bg-[#1A63F5] px-1.5 py-[1px] text-[8px] font-black uppercase tracking-wider shadow-sm"
                    >
                      {brand.badge}
                    </span>
                  )}
                </div>

                {/* Clean Crisp Black Brand Name */}
                <span className="mt-1 block w-full truncate text-center text-[11.5px] sm:text-[12.5px] font-bold tracking-tight text-[#111827] leading-tight group-hover:text-[#1A63F5] transition-colors">
                  {brand.name}
                </span>
              </>
            );

            if (isExternal) {
              return (
                <a
                  key={brand.id}
                  href={targetHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Shop official ${brand.name}`}
                  className="group flex w-[74px] sm:w-[88px] shrink-0 flex-col items-center cursor-pointer active:scale-95 transition-transform"
                >
                  {content}
                </a>
              );
            }

            return (
              <Link
                key={brand.id}
                href={targetHref}
                prefetch={false}
                aria-label={`Shop official ${brand.name}`}
                className="group flex w-[74px] sm:w-[88px] shrink-0 flex-col items-center cursor-pointer active:scale-95 transition-transform"
              >
                {content}
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
