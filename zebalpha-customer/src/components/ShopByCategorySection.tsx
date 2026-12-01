"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { Category } from "@/lib/types";
import { CheckCircle2 } from "lucide-react";
import { useCategories } from "@/hooks/useCatalogQueries";
import { useOfficialTheme } from "@/lib/platform";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";

const CLOTHING_TABS = ["ALL", "POLOS", "T-SHIRTS", "HOODIES", "SHIRTS", "BOTTOMS", "LIMITED", "ACCESSORIES"];

export function ShopByCategorySection({ initialCategories = [] }: { initialCategories?: Category[] }) {
  const isNativeApp = useOfficialTheme();
  const { data: categories = initialCategories } = useCategories(
    initialCategories.length > 0 ? initialCategories : undefined
  );
  const [selectedMainTab, setSelectedMainTab] = useState<string>("ALL");
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const displayList = categories || [];

  const filteredCategories = displayList.filter((c) => {
    if (c.is_active === false) return false;
    if (selectedMainTab === "ALL") return true;
    const mainCat = (c.main_category || c.description || c.name || "").toUpperCase();
    return mainCat.includes(selectedMainTab);
  });

  // Split filtered categories into groups of maximum 6 items per row
  const rowGroups: Category[][] = [];
  for (let i = 0; i < filteredCategories.length; i += 6) {
    rowGroups.push(filteredCategories.slice(i, i + 6));
  }

  return (
    <section className="mt-10 sm:mt-14 relative select-none">
      {/* 1. Header with Verified Badge */}
      <div className="flex items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-2.5">
          <h2 className={`text-xl sm:text-2xl font-black tracking-tight uppercase flex items-center gap-2 ${isNativeApp ? "text-[#111827]" : "text-white"}`}>
            <span>Curated Collections</span>
            <CheckCircle2 className={`w-5 h-5 ${isNativeApp ? "text-[#1A63F5] fill-[#E0F2FE]" : "text-violet-400 fill-violet-500/20"}`} />
          </h2>
        </div>
      </div>

      {/* 2. Taxonomy Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 no-scrollbar">
        {CLOTHING_TABS.map((tab) => {
          const isActive = selectedMainTab === tab;
          return (
            <button
              key={tab}
              onClick={() => {
                setSelectedMainTab(tab);
                if (scrollContainerRef.current) {
                  scrollContainerRef.current.scrollTo({ left: 0, behavior: "smooth" });
                }
              }}
              className={`px-4 py-2 rounded-full text-[11px] font-black tracking-wider transition-all uppercase whitespace-nowrap cursor-pointer ${
                isActive
                  ? isNativeApp
                    ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white shadow-[0_4px_14px_rgba(26,99,245,0.28)] scale-105"
                    : "bg-violet-600 text-white shadow-[0_0_20px_rgba(139,92,246,0.5)] scale-105"
                  : isNativeApp
                    ? "bg-[#FFFFFF] text-[#0B1F3A] border border-[#BAE6FD] hover:border-[#1A63F5]"
                    : "bg-neutral-900 text-neutral-400 border border-neutral-800 hover:bg-neutral-800 hover:text-white"
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* 3. Automatic 6-Column Horizontal-Scroll Rows (Cards 1–6 in Row 1, 7–12 in Row 2, etc.) */}
      <div className="space-y-4 sm:space-y-6">
        {rowGroups.map((group, rowIndex) => (
          <div
            key={`row-${rowIndex}`}
            className="w-full overflow-x-auto pb-2 pt-1 no-scrollbar scroll-smooth"
          >
            <div className="grid grid-cols-6 gap-3 sm:gap-4 min-w-[840px] lg:min-w-full">
              {group.map((cat, idx) => {
                const globalIndex = rowIndex * 6 + idx;
                const keyId = String(cat.id || globalIndex);
                let imageSrc = cat.image_url;
                const isBroken = imgErrors[keyId];

                if (!imageSrc || isBroken || imageSrc.length < 5) {
                  return null;
                }

                return (
                  <Link
                    key={cat.id || keyId}
                    href={`/products?category=${encodeURIComponent(cat.name)}`}
                    className={`group relative flex flex-col items-center rounded-3xl border transition-all duration-300 transform hover:-translate-y-1.5 active:scale-95 text-center overflow-hidden cursor-pointer p-3 ${
                      isNativeApp
                        ? "bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#93C5FD] shadow-[0_8px_20px_rgba(15,23,42,0.06)]"
                        : "bg-neutral-900/90 border-neutral-800 hover:border-violet-500/50 hover:shadow-[0_12px_30px_rgba(139,92,246,0.18)] hover:bg-neutral-850 shadow-lg"
                    }`}
                  >
                    {/* Soft Curved Cover Image Box */}
                    <div className={`relative w-full aspect-square rounded-2xl border flex items-center justify-center overflow-hidden transition-all duration-300 p-2 ${
                      isNativeApp
                        ? "bg-[#FFFFFF] border-[#F1F5F9] group-hover:border-[#93C5FD]"
                        : "bg-gradient-to-b from-neutral-800/80 to-neutral-950/90 border-neutral-800/70 group-hover:border-violet-500/40"
                    }`}>
                      <Image
                        src={IMAGE_VARIANTS.curatedCollection(imageSrc)}
                        alt={cat.name}
                        fill
                        sizes="(max-width: 640px) 140px, (max-width: 1024px) 200px, 16vw"
                        className="object-cover group-hover:scale-108 transition-transform duration-500 rounded-xl"
                        onError={() => {
                          setImgErrors((prev) => ({ ...prev, [keyId]: true }));
                        }}
                        unoptimized
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
