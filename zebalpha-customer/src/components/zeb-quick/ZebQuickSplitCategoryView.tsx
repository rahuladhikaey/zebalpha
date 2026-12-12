"use client";

import { useEffect, useState } from "react";
import { X, Zap } from "lucide-react";
import { useZebQuick } from "@/context/ZebQuickContext";
import { ZebQuickProductCard, type ZebQuickProductRecord } from "@/components/zeb-quick/ZebQuickProductCard";
import { trackZebQuickAdImpressions } from "@/lib/zebQuickAdClient";

export function ZebQuickSplitCategoryView({
  mainCategory,
  initialSubSlug,
  onClose,
}: {
  mainCategory: string;
  initialSubSlug?: string;
  onClose?: () => void;
}) {
  const { pincode, userCoords, subcategories } = useZebQuick();
  const groupSubs = subcategories.filter((s) => s.category_group === mainCategory);
  const [selectedSubSlug, setSelectedSubSlug] = useState<string>(initialSubSlug || "__ALL__");
  const [products, setProducts] = useState<ZebQuickProductRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSelectedSubSlug(initialSubSlug || "__ALL__");
  }, [mainCategory, initialSubSlug]);

  useEffect(() => {
    if (!pincode || pincode.length !== 6) {
      setProducts([]);
      setLoading(false);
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
    params.set("category_group", mainCategory);
    if (selectedSubSlug !== "__ALL__") {
      params.set("subcategory", selectedSubSlug);
    }

    fetch(`/api/zeb-quick/products?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list: ZebQuickProductRecord[] = Array.isArray(data.products) ? data.products : [];
        setProducts(list);
        if (list.length > 0) {
          trackZebQuickAdImpressions(list, "CATEGORY_SHELF");
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pincode, userCoords?.lat, userCoords?.lng, mainCategory, selectedSubSlug]);

  return (
    <div className="mx-auto max-w-5xl bg-white min-h-[70vh] flex flex-col">
      {/* Category Header Bar with Close Pill */}
      <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 bg-white sticky top-0 z-10">
        <div>
          <h2 className="text-base font-black text-neutral-950">{mainCategory}</h2>
          <p className="text-[11px] font-semibold text-neutral-500">
            5–6 Hr Express • {groupSubs.length} subcategories
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close category view"
            data-photo-overlay="true"
            style={{ backgroundColor: "#FC5C2A", color: "#FFFFFF" }}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm hover:bg-[#E54816] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Split Layout: Left Vertical Subcategory Rail + Right Product Grid */}
      <div className="flex flex-1 min-h-0">
        {/* Left Subcategory Rail */}
        <aside className="w-[86px] sm:w-28 shrink-0 border-r border-[#FFE4CC] bg-[#FFF8F2] overflow-y-auto py-2 space-y-1">
          <button
            type="button"
            onClick={() => setSelectedSubSlug("__ALL__")}
            className={`relative flex w-full flex-col items-center gap-1 px-1.5 py-2.5 text-center transition cursor-pointer ${
              selectedSubSlug === "__ALL__" ? "bg-white text-[#FC5C2A]" : "text-[#6E5648] hover:bg-white/70"
            }`}
          >
            {selectedSubSlug === "__ALL__" && (
              <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FC5C2A]" />
            )}
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FFF0C2] text-[#FC5C2A] shadow-xs">
              <Zap className="h-5 w-5 fill-[#FFE047] text-[#FC5C2A]" />
            </div>
            <span className={`text-[10.5px] leading-tight ${selectedSubSlug === "__ALL__" ? "font-black" : "font-semibold"}`}>
              All
            </span>
          </button>

          {groupSubs.map((sub) => {
            const active = selectedSubSlug === sub.slug;
            return (
              <button
                key={sub.slug}
                type="button"
                onClick={() => setSelectedSubSlug(sub.slug)}
                className={`relative flex w-full flex-col items-center gap-1 px-1.5 py-2.5 text-center transition cursor-pointer ${
                  active ? "bg-white text-[#231814]" : "text-[#6E5648] hover:bg-white/60"
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#FC5C2A]" />
                )}
                <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-white border border-[#FFE0C7] shadow-xs">
                  {sub.image_url ? (
                    <img src={sub.image_url} alt={sub.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs font-black text-[#EA580C]">
                      {sub.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <span className={`text-[10.5px] leading-tight line-clamp-2 ${active ? "font-black" : "font-semibold"}`}>
                  {sub.name}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right Product Grid */}
        <div className="flex-1 p-3 overflow-y-auto bg-white">
          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-52 animate-pulse rounded-2xl bg-neutral-100" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-3xl border border-[#FFD6B8] bg-gradient-to-b from-[#FFF7EC] to-white p-6 text-center mt-4">
              <span className="inline-flex items-center gap-1 rounded-full border border-[#FDBA8C]/80 bg-[#FFF0C2] px-3 py-1 text-[10px] font-black uppercase text-[#C2410C]">
                Products Coming Soon
              </span>
              <p className="mt-2.5 text-sm font-black text-[#231814]">
                No items live in {selectedSubSlug === "__ALL__" ? mainCategory : groupSubs.find((s) => s.slug === selectedSubSlug)?.name} yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Local sellers in pincode {pincode} are adding fresh stock soon!
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {products.slice(0, 2).map((p) => (
                  <ZebQuickProductCard key={p.id} product={p} />
                ))}
              </div>

              {products.length > 2 && (
                <div className="rounded-2xl bg-neutral-50/90 border border-neutral-200/70 p-2.5 space-y-2">
                  <p className="text-xs font-black text-neutral-950">People also bought</p>
                  <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                    {products.slice(2, 8).map((p) => (
                      <div key={p.id} className="w-36 shrink-0">
                        <ZebQuickProductCard product={p} />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {products.length > 2 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {products.slice(2).map((p) => (
                    <ZebQuickProductCard key={`grid-${p.id}`} product={p} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
