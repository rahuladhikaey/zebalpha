"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, Zap, MapPinOff, ArrowRight } from "lucide-react";
import { useZebQuick } from "@/context/ZebQuickContext";
import { ZebQuickProductCard, type ZebQuickProductRecord } from "@/components/zeb-quick/ZebQuickProductCard";
import { ZebQuickSplitCategoryView } from "@/components/zeb-quick/ZebQuickSplitCategoryView";
import { ZebQuickMainCategoryView } from "@/components/zeb-quick/ZebQuickMainCategoryView";
import { trackZebQuickAdImpressions } from "@/lib/zebQuickAdClient";
import { ZEB_QUICK_FREE_DELIVERY_MIN } from "../../../../../shared/constants/zebQuick";

export default function ZebQuickHomePage() {
  const {
    pincode,
    userCoords,
    serviceability,
    setLocationModalOpen,
    searchQuery,
    selectedMainCategory,
    setSelectedMainCategory,
    mainCategories,
    subcategories,
  } = useZebQuick();
  const [products, setProducts] = useState<ZebQuickProductRecord[]>([]);
  const [bestsellerGroups, setBestsellerGroups] = useState<
    Array<{
      category_group: string;
      subcategory_slug: string;
      title: string;
      totalCount: number;
      moreCount: number;
      previewImages: string[];
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [splitSubSlug, setSplitSubSlug] = useState<string | null>(null);

  useEffect(() => {
    setSplitSubSlug(null);
  }, [selectedMainCategory]);

  useEffect(() => {
    if (selectedMainCategory !== "All" && !searchQuery.trim()) return;
    if (!pincode || pincode.length !== 6) {
      setProducts([]);
      setBestsellerGroups([]);
      setLoading(true);
      return;
    }
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    params.set("pincode", pincode);
    if (userCoords) {
      params.set("lat", String(userCoords.lat));
      params.set("lng", String(userCoords.lng));
    }
    if (selectedMainCategory !== "All") params.set("category_group", selectedMainCategory);
    if (searchQuery.trim()) params.set("q", searchQuery.trim());

    fetch(`/api/zeb-quick/products?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list: ZebQuickProductRecord[] = Array.isArray(data.products) ? data.products : [];
        setProducts(list);
        if (list.length > 0) {
          trackZebQuickAdImpressions(
            list,
            searchQuery.trim() ? "SEARCH_PLA" : "HOME_SPOTLIGHT"
          );
        }
        if (Array.isArray(data.bestsellerGroups)) {
          setBestsellerGroups(data.bestsellerGroups);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pincode, userCoords?.lat, userCoords?.lng, selectedMainCategory, searchQuery]);

  // Serviceability Warning if outside active delivery corridor
  if (serviceability.checked && !serviceability.serviceable) {
    return (
      <div className="mx-auto max-w-5xl px-3.5 py-6">
        <div className="rounded-3xl border border-[#BAE6FD] bg-gradient-to-b from-[#F0F9FF] via-white to-[#F0FDF4]/60 p-6 text-center shadow-[0_6px_24px_rgba(26,99,245,0.06)]">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#DBEAFE] text-[#1A63F5]">
            <MapPinOff className="h-7 w-7" />
          </div>
          <span className="mt-3 inline-block rounded-full border border-[#93C5FD]/80 bg-[#E0F2FE] px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1D4ED8]">
            Services Coming Soon
          </span>
          <h2 className="mt-2 text-lg font-black text-[#0B1F3A]">
            ZebQuick is Coming Soon to {pincode}!
          </h2>
          <p className="mt-1.5 text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            Our 5–6 Hour Express Delivery is currently live on the <strong>Sealdah → Krishnanagar</strong> corridor.
            We&apos;re expanding rapidly to your area!
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0C831F] hover:bg-[#096b18] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer transition"
            >
              Change Location / Pincode
            </button>
            <Link
              href="/"
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#1A63F5] hover:bg-[#1552D6] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition"
            >
              Switch to ZebAlpha <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Main Category Tab View (Featured + Top Deals) OR Split Subcategory View
  if (selectedMainCategory !== "All" && !searchQuery.trim()) {
    if (splitSubSlug !== null) {
      return (
        <ZebQuickSplitCategoryView
          mainCategory={selectedMainCategory}
          initialSubSlug={splitSubSlug}
          onClose={() => {
            setSplitSubSlug(null);
            setSelectedMainCategory("All");
          }}
        />
      );
    }
    return (
      <ZebQuickMainCategoryView
        mainCategory={selectedMainCategory}
        onOpenSplit={(subSlug) => setSplitSubSlug(subSlug)}
      />
    );
  }

  const liveSubSlugs = new Set(products.map((p) => p.subcategory_slug).filter(Boolean));

  return (
    <div className="mx-auto max-w-5xl px-3.5 py-4 space-y-5">
      {/* Bestsellers 2x2 Collage Grid right at the top when live products exist */}
      {!searchQuery.trim() && bestsellerGroups.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-base font-black tracking-tight text-neutral-950">Bestsellers</h2>
          <div className="grid grid-cols-3 gap-2.5">
            {bestsellerGroups.map((grp) => (
              <button
                key={grp.subcategory_slug || grp.title}
                type="button"
                onClick={() => {
                  setSelectedMainCategory(grp.category_group);
                  setSplitSubSlug(grp.subcategory_slug || "__ALL__");
                }}
                className="flex flex-col items-center rounded-2xl bg-neutral-100/90 p-2 pb-2.5 text-center transition hover:bg-neutral-200/70 active:scale-95 cursor-pointer"
              >
                <div className="relative w-full">
                  <div className="grid grid-cols-2 gap-1">
                    {Array.from({ length: 4 }).map((_, idx) => {
                      const img = grp.previewImages[idx];
                      return (
                        <div
                          key={idx}
                          className="aspect-square w-full overflow-hidden rounded-lg bg-white flex items-center justify-center p-0.5"
                        >
                          {img ? (
                            <img src={img} alt={grp.title} className="h-full w-full object-cover rounded-md" />
                          ) : (
                            <div className="h-full w-full rounded-md bg-neutral-50" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-neutral-200 bg-white px-2 py-0.5 text-[9.5px] font-extrabold text-neutral-700 shadow-xs">
                    {grp.moreCount > 0 ? `+${grp.moreCount} more` : `${grp.totalCount} items`}
                  </span>
                </div>
                <span className="mt-3.5 line-clamp-2 text-[11px] font-extrabold text-neutral-900 leading-tight">
                  {grp.title}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Main Category Headings + 4-Column Subcategory Cards (only live in this pincode when products exist) */}
      {!searchQuery.trim() && products.length > 0 && mainCategories.length > 0 && (
        <div className="space-y-5">
          {mainCategories.map((mc) => {
            const allGroupSubs = subcategories.filter((s) => s.category_group === mc.name);
            const liveGroupSubs = allGroupSubs.filter((s) => liveSubSlugs.has(s.slug));
            const subsToShow = liveGroupSubs.length > 0 ? liveGroupSubs : [];
            if (subsToShow.length === 0) return null;

            return (
              <section key={mc.id || mc.name} className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black tracking-tight text-neutral-950">{mc.name}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMainCategory(mc.name);
                      setSplitSubSlug("__ALL__");
                    }}
                    className="text-xs font-extrabold text-emerald-700 cursor-pointer"
                  >
                    See all →
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
                  {subsToShow.map((sub) => (
                    <button
                      key={sub.slug}
                      type="button"
                      onClick={() => {
                        setSelectedMainCategory(mc.name);
                        setSplitSubSlug(sub.slug);
                      }}
                      className="flex flex-col items-center text-center group cursor-pointer active:scale-95 transition"
                    >
                      <div className="aspect-square w-full overflow-hidden rounded-2xl bg-[#EFF8FF] p-2 flex items-center justify-center border border-[#DBEAFE]/80 group-hover:border-[#16A34A] transition">
                        {sub.image_url ? (
                          <img
                            src={sub.image_url}
                            alt={sub.name}
                            loading="lazy"
                            className="h-full w-full object-contain rounded-xl"
                          />
                        ) : (
                          <span className="text-xs font-black text-[#1A63F5]">
                            {sub.name.slice(0, 2).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <span className="mt-1.5 line-clamp-2 text-[11px] font-bold text-[#0B1F3A] leading-tight">
                        {sub.name}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Product Grid (only shown while searching, or Coming Soon when empty) */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-56 animate-pulse rounded-2xl bg-[#F0F9FF]" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-3xl border border-[#BAE6FD] bg-gradient-to-b from-[#F0F9FF] via-white to-[#F0FDF4]/65 p-8 text-center shadow-[0_6px_24px_rgba(26,99,245,0.06)]">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#93C5FD]/80 bg-[#E0F2FE] px-3 py-1 text-[10px] font-black uppercase tracking-wider text-[#1D4ED8]">
            <Zap className="h-3 w-3 fill-[#38BDF8] text-[#1A63F5]" />
            Products Coming Soon
          </span>
          <h2 className="mt-3 text-base font-black text-[#0B1F3A]">
            Products Coming Soon in {pincode}!
          </h2>
          <p className="mt-1.5 text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
            ZebQuick 5–6 Hr delivery service is active in your area. Local verified sellers are listing fresh innerwear &amp; dailywear inventory soon!
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/zeb-quick/categories"
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0C831F] hover:bg-[#096b18] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition"
            >
              Browse Categories
            </Link>
            <Link
              href="/"
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#1A63F5] hover:bg-[#1552D6] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition"
            >
              Shop on ZebAlpha <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : searchQuery.trim() ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {products.map((p) => (
            <ZebQuickProductCard key={p.id} product={p} searchQuery={searchQuery.trim()} />
          ))}
        </div>
      ) : (
        <section className="space-y-2.5 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-black tracking-tight text-neutral-950">
              Spotlight &amp; Trending Near You
            </h2>
            <span className="text-[11px] font-bold text-emerald-700">
              {products.length} express items
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {products.slice(0, 12).map((p) => (
              <ZebQuickProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
