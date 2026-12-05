"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  X,
  Search,
  Package,
  Plus,
  Layers,
  Edit3,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
  Tag,
} from "lucide-react";

export interface CollectionProductsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string | null;
  coverImage?: string | null;
  badgeLabel?: string;
  products: any[];
  categoryQueryParam: string;
}

type StatusFilter = "ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "PENDING";

function parseSpecs(raw: any): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === "object" ? raw : {};
}

function extractProductSizes(p: any): string[] {
  const sizes = new Set<string>();
  if (Array.isArray(p.packages)) {
    for (const pkg of p.packages) {
      const sz = String(pkg?.size || pkg?.name || "").trim();
      if (sz && sz.toLowerCase() !== "default" && sz.toLowerCase() !== "standard") {
        sizes.add(sz);
      }
    }
  }
  const specs = parseSpecs(p.specifications);
  if (Array.isArray(specs.selected_sizes)) {
    for (const s of specs.selected_sizes) {
      const sz = String(s || "").trim();
      if (sz) sizes.add(sz);
    }
  }
  return Array.from(sizes).slice(0, 8);
}

function getEffectiveStock(p: any): number {
  if (typeof p.stock === "number") return p.stock;
  if (typeof p.stock_count === "number") return p.stock_count;
  if (Array.isArray(p.packages) && p.packages.length > 0) {
    return p.packages.reduce((sum: number, pkg: any) => sum + (Number(pkg?.stock) || 0), 0);
  }
  return Number(p.stock || 0) || 0;
}

function isProductPending(p: any): boolean {
  const appr = String(p.approval_status || "").toLowerCase().trim();
  const st = String(p.status || "").toUpperCase().trim();
  return appr === "pending" || st === "PENDING" || p.is_approved === false;
}

export default function CollectionProductsDrawer({
  isOpen,
  onClose,
  title,
  subtitle,
  coverImage,
  badgeLabel = "YOUR COLLECTION",
  products,
  categoryQueryParam,
}: CollectionProductsDrawerProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  useEffect(() => {
    if (!isOpen) return;
    setSearch("");
    setStatusFilter("ALL");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    let inStock = 0;
    let lowOrOut = 0;
    let pending = 0;
    let minPrice = Infinity;
    let maxPrice = 0;

    for (const p of products) {
      const stock = getEffectiveStock(p);
      const lowLimit = Number(p.low_stock_limit) || 5;
      if (isProductPending(p)) pending++;
      if (stock <= 0 || stock <= lowLimit) {
        lowOrOut++;
      }
      if (stock > 0 && !isProductPending(p)) {
        inStock++;
      }
      const pr = Number(p.price) || 0;
      if (pr > 0) {
        if (pr < minPrice) minPrice = pr;
        if (pr > maxPrice) maxPrice = pr;
      }
    }

    return {
      total: products.length,
      inStock,
      lowOrOut,
      pending,
      priceRange:
        minPrice !== Infinity && maxPrice > 0
          ? minPrice === maxPrice
            ? `₹${Math.round(minPrice)}`
            : `₹${Math.round(minPrice)} – ₹${Math.round(maxPrice)}`
          : "—",
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const stock = getEffectiveStock(p);
      const lowLimit = Number(p.low_stock_limit) || 5;
      const pending = isProductPending(p);

      if (statusFilter === "IN_STOCK" && (stock <= 0 || pending)) return false;
      if (statusFilter === "LOW_STOCK" && !(stock > 0 && stock <= lowLimit)) return false;
      if (statusFilter === "OUT_OF_STOCK" && stock > 0) return false;
      if (statusFilter === "PENDING" && !pending) return false;

      if (!q) return true;
      const specs = parseSpecs(p.specifications);
      const haystack = `${p.name || ""} ${p.sku || ""} ${p.brand || ""} ${specs.subcategory_name || ""}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [products, search, statusFilter]);

  if (!isOpen) return null;

  const encodedCategory = encodeURIComponent(categoryQueryParam || title);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#14120F]/55 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex h-full w-full max-w-3xl flex-col bg-[#FFFDF8] border-l-[1.5px] border-[#DFBE6F] shadow-[0_24px_70px_rgba(20,18,15,0.32)]">
        {/* Top Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#F03A46] via-[#F5B922] to-[#F03A46]" />

        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EAD296] bg-gradient-to-br from-[#FFF8DB] via-[#FFFDF8] to-[#FFF2EE] p-5 sm:p-6">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-[#DFBE6F] bg-white flex items-center justify-center shadow-sm">
              {coverImage ? (
                <img src={coverImage} alt={title} className="h-full w-full object-cover" />
              ) : (
                <Layers size={24} className="text-[#9A6503]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="rounded-full bg-white border border-[#DFBE6F] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#9A6503]">
                  {badgeLabel}
                </span>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  Your Store Only
                </span>
              </div>
              <h2 className="mt-1 text-lg sm:text-xl font-black text-[#14120F] uppercase tracking-tight truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs font-medium text-[#5C4E35] line-clamp-1">{subtitle}</p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close collection products"
            className="rounded-xl border border-[#EAD296] bg-white p-2 text-[#5C4E35] hover:border-[#F03A46] hover:text-[#F03A46] transition cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* KPI Bar + Quick Upload Actions */}
        <div className="border-b border-[#F0E2BE] bg-white px-5 sm:px-6 py-4 space-y-3.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#7A6847] block">
                Your Products
              </span>
              <span className="text-lg font-black text-[#14120F]">{stats.total}</span>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 block">
                Live &amp; In Stock
              </span>
              <span className="text-lg font-black text-emerald-800">{stats.inStock}</span>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800 block">
                Low / Out of Stock
              </span>
              <span className="text-lg font-black text-amber-900">{stats.lowOrOut}</span>
            </div>
            <div className="rounded-2xl border border-[#EAD296] bg-[#FFF8DB]/60 px-3.5 py-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#9A6503] block">
                Price Range
              </span>
              <span className="text-sm sm:text-base font-black text-[#14120F]">{stats.priceRange}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C7A56]"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your products by title or SKU..."
                className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] pl-9 pr-3.5 py-2 text-xs font-semibold text-[#14120F] placeholder:text-[#9C8B6B] outline-none focus:border-[#F03A46] focus:bg-white transition"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                href={`/dashboard/products?category=${encodedCategory}&add=1`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAD296] bg-[#FFF8DB] hover:bg-[#FCE08A] px-3 py-2 text-[11px] font-black uppercase tracking-wider text-[#14120F] transition"
              >
                <Plus size={13} />
                <span>Add Product</span>
              </Link>
              <Link
                href={`/dashboard/products?bulk=1&category=${encodedCategory}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-3.5 py-2 text-[11px] font-black uppercase tracking-wider text-white shadow-sm transition"
              >
                <Layers size={13} />
                <span>Bulk Upload</span>
              </Link>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { key: "ALL", label: `All (${products.length})` },
                { key: "IN_STOCK", label: `In Stock (${stats.inStock})` },
                { key: "LOW_STOCK", label: "Low Stock" },
                { key: "OUT_OF_STOCK", label: "Out of Stock" },
                ...(stats.pending > 0 ? [{ key: "PENDING", label: `Pending (${stats.pending})` }] : []),
              ] as Array<{ key: StatusFilter; label: string }>
            ).map((pill) => (
              <button
                key={pill.key}
                type="button"
                onClick={() => setStatusFilter(pill.key)}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition whitespace-nowrap cursor-pointer border ${
                  statusFilter === pill.key
                    ? "bg-[#14120F] text-[#FCE08A] border-[#14120F]"
                    : "bg-[#FFFDF8] text-[#5C4E35] border-[#EAD296] hover:border-[#C68A12]"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Products Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3">
          {products.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-3xl border-[1.5px] border-dashed border-[#DFBE6F] bg-white px-6 py-14 text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF8DB] border border-[#DFBE6F] text-[#9A6503]">
                <Sparkles size={28} />
              </div>
              <h3 className="text-base font-black text-[#14120F]">
                No products from your store in {title} yet
              </h3>
              <p className="mt-1.5 max-w-md text-xs font-medium text-[#5C4E35] leading-relaxed">
                Start listing single items or upload multiple products sharing the same sizes in one batch using ZebAlpha Bulk Catalog Upload.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <Link
                  href={`/dashboard/products?category=${encodedCategory}&add=1`}
                  className="inline-flex items-center gap-1.5 rounded-2xl border border-[#DFBE6F] bg-[#FFF8DB] hover:bg-[#FCE08A] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#14120F] transition"
                >
                  <Plus size={15} />
                  <span>Add Single Product</span>
                </Link>
                <Link
                  href={`/dashboard/products?bulk=1&category=${encodedCategory}`}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-md transition"
                >
                  <Layers size={15} />
                  <span>Bulk Upload to {title}</span>
                </Link>
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#EAD296] bg-white p-10 text-center">
              <p className="text-sm font-black text-[#14120F]">No matching products found</p>
              <p className="mt-1 text-xs font-medium text-[#5C4E35]">
                Try clearing your search or switching the stock filter above.
              </p>
            </div>
          ) : (
            filteredProducts.map((p) => {
              const cover =
                p.image_url ||
                (Array.isArray(p.images) && p.images[0]) ||
                "";
              const price = Number(p.price) || 0;
              const mrp = Number(p.mrp) || price;
              const discountPct = mrp > price && mrp > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0;
              const stock = getEffectiveStock(p);
              const lowLimit = Number(p.low_stock_limit) || 5;
              const pending = isProductPending(p);
              const sizes = extractProductSizes(p);
              const specs = parseSpecs(p.specifications);
              const subcatLabel = specs.subcategory_name || specs.subcategory || p.categories?.name || "";

              return (
                <div
                  key={p.id}
                  className="group rounded-2xl border border-[#EAD296] bg-white p-3.5 sm:p-4 shadow-xs hover:border-[#F03A46]/60 hover:shadow-md transition-all flex flex-col sm:flex-row gap-3.5"
                >
                  {/* Thumbnail */}
                  <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-[#F0E2BE] bg-[#FFF9EB] flex items-center justify-center">
                    {cover ? (
                      <img src={cover} alt={p.name} className="h-full w-full object-cover" />
                    ) : (
                      <Package size={24} className="text-[#9A6503]" />
                    )}
                  </div>

                  {/* Product Details */}
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-black text-[#14120F] leading-snug line-clamp-1">
                          {p.name}
                        </h4>
                        <div className="mt-0.5 flex items-center gap-2 flex-wrap text-[11px] font-semibold text-[#6E5C3D]">
                          {p.sku && (
                            <span className="font-mono text-[10px] rounded-md bg-[#FFF8DB] border border-[#EAD296] px-1.5 py-0.5 text-[#7A5300]">
                              SKU: {p.sku}
                            </span>
                          )}
                          {subcatLabel && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5C4E35]">
                              <Tag size={10} className="text-[#9A6503]" />
                              {subcatLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Status Badge */}
                      {pending ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-800 shrink-0">
                          <Clock size={11} />
                          Pending
                        </span>
                      ) : stock <= 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-black uppercase text-rose-700 shrink-0">
                          <AlertTriangle size={11} />
                          Out of Stock
                        </span>
                      ) : stock <= lowLimit ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-300 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-800 shrink-0">
                          <AlertTriangle size={11} />
                          Low: {stock}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-700 shrink-0">
                          <CheckCircle2 size={11} />
                          {stock} In Stock
                        </span>
                      )}
                    </div>

                    {/* Price + Sizes */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-base font-black text-[#14120F]">
                          ₹{price.toLocaleString("en-IN")}
                        </span>
                        {mrp > price && (
                          <span className="text-xs font-semibold text-[#9C8B6B] line-through">
                            ₹{mrp.toLocaleString("en-IN")}
                          </span>
                        )}
                        {discountPct > 0 && (
                          <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-black text-emerald-700">
                            {discountPct}% OFF
                          </span>
                        )}
                      </div>

                      {sizes.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                          {sizes.map((sz) => (
                            <span
                              key={sz}
                              className="rounded-lg border border-[#EAD296] bg-[#FFFDF8] px-2 py-0.5 text-[10px] font-extrabold text-[#4A3F2B]"
                            >
                              {sz}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="pt-1.5 border-t border-[#F5E9CB] flex items-center justify-end gap-2">
                      <a
                        href={`https://zebalpha.shop/product/${encodeURIComponent(p.slug || p.id)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-[#EAD296] bg-[#FFFDF8] hover:border-[#C68A12] px-3 py-1.5 text-[11px] font-extrabold text-[#4A3F2B] transition"
                      >
                        <ExternalLink size={12} />
                        <span>View Live</span>
                      </a>
                      <Link
                        href={`/dashboard/products?edit=${encodeURIComponent(p.id)}`}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#14120F] hover:bg-[#2B251D] px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider text-[#FCE08A] transition"
                      >
                        <Edit3 size={12} />
                        <span>Edit Product</span>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
