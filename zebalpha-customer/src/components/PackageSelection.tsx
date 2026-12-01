"use client";

import React, { useState, useMemo } from "react";
import { ProductPackage } from "@/lib/types";
import { Ruler, X, AlertTriangle, ShieldCheck, Check } from "lucide-react";
import { useOfficialTheme } from "@/lib/platform";

export interface ColorGroupSwatchMeta {
  colorName: string;
  colorHex?: string;
  thumbnail?: string;
  isAvailable?: boolean;
  basePrice?: number;
  baseMrp?: number;
  gallery?: string[];
}

interface PackageSelectionProps {
  packages: ProductPackage[];
  selectedColor: string;
  selectedSize: string;
  selectedVariant: ProductPackage | null;
  onColorChange: (color: string) => void;
  onSizeSelect: (size: string) => void;
  colorGroups?: ColorGroupSwatchMeta[];
  fallbackImage?: string | null;
  sizeChart?: {
    unit?: "inches" | "cm";
    columns?: string[];
    rows?: Array<Record<string, any>>;
    notes?: string;
    chart_image?: string;
  };
  validationError?: string;
  displayPrice?: number;
  displayMrp?: number;
  defaultColorName?: string;
  inCartVariants?: any[];
  isFootwear?: boolean;
}

const COLOR_HEX_MAP: Record<string, string> = {
  black: "#000000",
  white: "#ffffff",
  red: "#ef4444",
  navy: "#1e3a8a",
  "navy blue": "#1e3a8a",
  blue: "#3b82f6",
  green: "#22c55e",
  "olive green": "#556b2f",
  olive: "#556b2f",
  grey: "#6b7280",
  gray: "#6b7280",
  beige: "#f5f5dc",
  maroon: "#800000",
  pink: "#ec4899",
  yellow: "#eab308",
  purple: "#a855f7",
  orange: "#f97316",
  brown: "#78350f",
  charcoal: "#333333",
  lavender: "#e6e6fa",
  mustard: "#e1ad01",
  teal: "#0d9488",
  wine: "#722f37",
};

export function PackageSelection({
  packages,
  selectedColor,
  selectedSize,
  selectedVariant,
  onColorChange,
  onSizeSelect,
  colorGroups = [],
  fallbackImage = null,
  sizeChart,
  validationError,
  displayPrice,
  displayMrp,
  defaultColorName,
  inCartVariants = [],
  isFootwear = false,
}: PackageSelectionProps) {
  const isNativeApp = useOfficialTheme();
  const [showChartModal, setShowChartModal] = useState(false);
  const [activeUnit, setActiveUnit] = useState<"inches" | "cm">(
    sizeChart?.unit === "cm" ? "cm" : "inches"
  );

  // Group packages by color
  const { colorMap, availableColors, allDistinctSizes, hasMultipleColors } = useMemo(() => {
    const cMap = new Map<string, ProductPackage[]>();
    const sizeSet = new Set<string>();

    (packages || []).forEach((pkg) => {
      let colorName = (pkg.color || "").trim();
      if (!colorName && pkg.name?.includes(" / ")) {
        colorName = pkg.name.split(" / ")[0].trim();
      } else if (!colorName && pkg.name?.includes(" - ")) {
        colorName = pkg.name.split(" - ")[0].trim();
      }
      colorName = colorName || "Default";

      let sizeName = (pkg.size || "").trim();
      if (!sizeName && pkg.name?.includes(" / ")) {
        sizeName = pkg.name.split(" / ")[1].trim();
      } else if (!sizeName && pkg.name?.includes(" - ")) {
        sizeName = pkg.name.split(" - ")[1].trim();
      }
      sizeName = sizeName || "Free Size";

      if (!cMap.has(colorName)) {
        cMap.set(colorName, []);
      }
      cMap.get(colorName)!.push({ ...pkg, color: colorName, size: sizeName });
      sizeSet.add(sizeName);
    });

    const colors = Array.from(cMap.keys());
    // Prioritize Main / Default product color: ALWAYS FIRST (Req #1)
    if (defaultColorName) {
      const defIdx = colors.findIndex(
        (c) => c.toLowerCase() === defaultColorName.toLowerCase()
      );
      if (defIdx > 0) {
        const [def] = colors.splice(defIdx, 1);
        colors.unshift(def);
      }
    }

    const isMultiColor =
      colors.length > 1 &&
      !(colors.length === 1 && (colors[0] === "Default" || colors[0] === "Standard"));

    // Popular apparel and waist size order
    const sizeOrder = [
      "Free Size",
      "XS",
      "S",
      "M",
      "L",
      "XL",
      "XXL",
      "2XL",
      "3XL",
      "4XL",
      "5XL",
      "26",
      "28",
      "30",
      "32",
      "34",
      "36",
      "38",
      "40",
      "42",
      "44",
    ];

    const sortedSizes = Array.from(sizeSet).sort((a, b) => {
      const idxA = sizeOrder.indexOf(a.toUpperCase());
      const idxB = sizeOrder.indexOf(b.toUpperCase());
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });

    return {
      colorMap: cMap,
      availableColors: colors,
      allDistinctSizes: sortedSizes,
      hasMultipleColors: isMultiColor,
    };
  }, [packages, defaultColorName]);

  // Packages under the currently active color
  const packagesInActiveColor = useMemo(() => {
    if (!selectedColor) return packages || [];
    return colorMap.get(selectedColor) || [];
  }, [colorMap, selectedColor, packages]);

  // Sizes strictly available for the active color (Req #7 & #8)
  // When a color is selected, only show sizes that actually exist for that color.
  // Non-existent combinations are hidden completely; created combinations with stock <= 0 show as OOS.
  const activeSizesForDisplay = useMemo(() => {
    if (selectedColor && colorMap.has(selectedColor)) {
      const colorPkgs = colorMap.get(selectedColor) || [];
      const distinctSizesForColor = Array.from(
        new Set(colorPkgs.map((p) => (p.size || "").trim()).filter(Boolean))
      );
      return allDistinctSizes.filter((sz) => distinctSizesForColor.includes(sz));
    }
    return allDistinctSizes;
  }, [selectedColor, colorMap, allDistinctSizes]);

  // Size chart extraction — only consider valid if real measurements or a chart image exist
  const chartRows = Array.isArray(sizeChart?.rows) ? sizeChart.rows : [];
  const hasChartImage = Boolean(
    typeof sizeChart?.chart_image === "string" && sizeChart.chart_image.trim().length > 0
  );

  const isMeaningfulMeasurement = (val: unknown): boolean => {
    if (val === null || val === undefined) return false;
    const str = String(val).trim();
    if (!str) return false;
    const lower = str.toLowerCase();
    return (
      lower !== "-" &&
      lower !== "—" &&
      lower !== "–" &&
      lower !== "n/a" &&
      lower !== "na" &&
      lower !== "null" &&
      lower !== "undefined" &&
      lower !== "none" &&
      lower !== "refer guide"
    );
  };

  const hasValidChart = useMemo(() => {
    if (hasChartImage) return true;
    if (!chartRows.length) return false;

    const GARMENT_ONLY_KEYS = new Set([
      "chest",
      "bust",
      "bust_chest",
      "waist",
      "shoulder",
      "sleeve",
      "sleeve_length",
      "hip",
      "inseam",
      "thigh",
      "neck",
      "collar",
    ]);

    const populatedKeys = new Set<string>();
    for (const row of chartRows) {
      if (!row || typeof row !== "object") continue;
      for (const [k, v] of Object.entries(row)) {
        const lowerKey = k.toLowerCase().trim();
        if (lowerKey === "size" || lowerKey === "id") continue;
        if (isMeaningfulMeasurement(v)) {
          populatedKeys.add(lowerKey);
        }
      }
    }

    if (populatedKeys.size === 0) return false;

    // For footwear/shoes, ignore accidental legacy garment-only measurement defaults (Chest/Shoulder/Sleeve etc.)
    if (isFootwear) {
      const hasNonGarmentKey = Array.from(populatedKeys).some(
        (k) => !GARMENT_ONLY_KEYS.has(k)
      );
      if (!hasNonGarmentKey) return false;
    }

    return true;
  }, [chartRows, hasChartImage, isFootwear]);

  const baseChartUnit = sizeChart?.unit || "inches";

  // Filter size chart rows relevant to the currently selected color's available sizes (Req #13)
  const filteredChartRows = useMemo(() => {
    if (!chartRows.length) return [];
    if (!selectedColor) return chartRows;
    const allowed = new Set(activeSizesForDisplay.map((s) => s.toLowerCase().trim()));
    const filtered = chartRows.filter((r) => {
      const sz = (r.size || r.Size || "").toLowerCase().trim();
      return sz ? allowed.has(sz) : true;
    });
    return filtered.length > 0 ? filtered : chartRows;
  }, [chartRows, selectedColor, activeSizesForDisplay]);

  // Helper to extract measurement values with alias support across various key naming schemes
  const getMeasurementValue = (row: any, colName: string) => {
    if (!row) return "—";
    const c = (colName || "").toLowerCase().trim();

    // 1. Direct key match (case-insensitive)
    const directKey = Object.keys(row).find((k) => k.toLowerCase().trim() === c);
    if (directKey && row[directKey] !== undefined && String(row[directKey]).trim() !== "" && String(row[directKey]).trim() !== "—") {
      return row[directKey];
    }

    // 2. Chest / Bust aliases (e.g. bust_chest, chest, bust, Chest, Bust)
    if (c === "chest" || c === "bust" || c.includes("chest") || c.includes("bust")) {
      const v = row.bust_chest ?? row.chest ?? row.bust ?? row.Chest ?? row.Bust;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 3. Waist aliases
    if (c === "waist" || c.includes("waist")) {
      const v = row.waist ?? row.Waist;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 4. Shoulder aliases
    if (c === "shoulder" || c.includes("shoulder")) {
      const v = row.shoulder ?? row.Shoulder;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 5. Length aliases
    if (c === "length" || c.includes("length")) {
      const v = row.length ?? row.Length;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 6. Hip aliases
    if (c === "hip" || c.includes("hip")) {
      const v = row.hip ?? row.Hip;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 7. Sleeve aliases
    if (c === "sleeve" || c.includes("sleeve")) {
      const v = row.sleeve_length ?? row.sleeve ?? row.Sleeve ?? row["Sleeve Length"];
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 8. Inseam aliases
    if (c === "inseam" || c.includes("inseam")) {
      const v = row.inseam ?? row.Inseam;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    // 9. Thigh aliases
    if (c === "thigh" || c.includes("thigh")) {
      const v = row.thigh ?? row.Thigh;
      if (v !== undefined && String(v).trim() !== "" && String(v).trim() !== "—") return v;
    }

    return row[colName] ?? "—";
  };

  // Dynamic columns: detect all columns that actually contain data across the size rows
  const dynamicColumns = useMemo(() => {
    const standardCandidates = [
      { label: "Chest", check: ["chest", "bust_chest", "bust", "Chest", "Bust"] },
      { label: "Waist", check: ["waist", "Waist"] },
      { label: "Shoulder", check: ["shoulder", "Shoulder"] },
      { label: "Length", check: ["length", "Length"] },
      { label: "Hip", check: ["hip", "Hip"] },
      { label: "Sleeve", check: ["sleeve", "sleeve_length", "Sleeve"] },
      { label: "Inseam", check: ["inseam", "Inseam"] },
      { label: "Thigh", check: ["thigh", "Thigh"] },
    ];

    if (chartRows.length > 0) {
      const detected = new Set<string>();

      // Check standard candidates that have at least one populated cell
      standardCandidates.forEach(({ label }) => {
        const hasData = chartRows.some((r) => {
          const val = getMeasurementValue(r, label);
          return val !== undefined && String(val).trim() !== "" && String(val).trim() !== "—";
        });
        if (hasData) {
          detected.add(label);
        }
      });

      // Also check explicit columns from sizeChart that have data
      if (Array.isArray(sizeChart?.columns) && sizeChart.columns.length > 0) {
        sizeChart.columns.forEach((col) => {
          if (!col || col.toLowerCase() === "size") return;
          const hasData = chartRows.some((r) => {
            const val = getMeasurementValue(r, col);
            return val !== undefined && String(val).trim() !== "" && String(val).trim() !== "—";
          });
          if (hasData) {
            detected.add(col);
          }
        });
      }

      // Check any arbitrary custom keys across rows
      const ignoredKeys = new Set([
        "size",
        "Size",
        "id",
        "ID",
        ...standardCandidates.flatMap((s) => s.check.map((k) => k.toLowerCase())),
      ]);
      chartRows.forEach((r) => {
        Object.keys(r).forEach((k) => {
          if (
            !ignoredKeys.has(k.toLowerCase()) &&
            r[k] !== undefined &&
            String(r[k]).trim() !== "" &&
            String(r[k]).trim() !== "—"
          ) {
            const formatted = k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, " ");
            detected.add(formatted);
          }
        });
      });

      if (detected.size > 0) {
        return Array.from(detected);
      }
    }

    if (Array.isArray(sizeChart?.columns) && sizeChart.columns.length > 0) {
      return sizeChart.columns.filter((c) => c && c.toLowerCase() !== "size");
    }

    return ["Chest", "Length", "Shoulder", "Sleeve"];
  }, [sizeChart, chartRows]);

  // Helper to convert measurements if user toggles inches/cm
  const formatMeasurement = (val: any) => {
    if (!val || val === "—") return "—";
    const num = parseFloat(String(val).replace(/[^0-9.]/g, ""));
    if (isNaN(num)) return String(val);

    if (baseChartUnit === "inches" && activeUnit === "cm") {
      return (num * 2.54).toFixed(1);
    }
    if (baseChartUnit === "cm" && activeUnit === "inches") {
      return (num / 2.54).toFixed(1);
    }
    return String(num);
  };

  // Check how many items of current selected variant are in cart
  const selectedVariantInCartQty = useMemo(() => {
    if (!selectedSize) return 0;
    const item = (inCartVariants || []).find((it: any) => {
      const itemSize = (it.selected_size || it.size || "").toLowerCase().trim();
      const itemColor = (it.selected_color || it.color || "").toLowerCase().trim();
      const sizeMatches = itemSize === selectedSize.toLowerCase().trim();
      const colorMatches = !selectedColor || !itemColor || itemColor === selectedColor.toLowerCase().trim();
      return sizeMatches && colorMatches;
    });
    return item?.quantity || 0;
  }, [inCartVariants, selectedSize, selectedColor]);

  return (
    <div className="space-y-5 pt-4 border-t border-zinc-800/80">
      {/* Inline Validation Alert */}
      {validationError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 flex items-center gap-2.5 text-rose-300 text-xs font-bold animate-in fade-in slide-in-from-top-1 duration-200">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* 1. COLOR SELECTION */}
      {hasMultipleColors && (
        <div id="color-selection-section" className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold uppercase tracking-wider text-zinc-400">
              {selectedColor ? (
                <>
                  SELECTED COLOR:{" "}
                  <strong className="text-white text-sm font-black tracking-normal capitalize ml-1">
                    {selectedColor}
                  </strong>
                </>
              ) : (
                <>
                  SELECT COLOR:{" "}
                  <span className="text-zinc-500 text-xs font-semibold normal-case ml-1">
                    (Choose a color)
                  </span>
                </>
              )}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-zinc-500">
                {availableColors.length} {availableColors.length === 1 ? "Color" : "Colors"}
              </span>
            </div>
          </div>

          {/* Flipkart-Style Portrait Photo-Thumbnail Color Swatch Strip */}
          <div className="flex items-start gap-2.5 sm:gap-3 overflow-x-auto pb-2 pt-1 no-scrollbar scroll-smooth">
            {availableColors.map((col) => {
              const isSelected = selectedColor.toLowerCase() === col.toLowerCase();
              const colorPackages = colorMap.get(col) || [];
              const firstPkg = colorPackages[0];
              const groupMatch = colorGroups.find(
                (g) => g.colorName.toLowerCase() === col.toLowerCase()
              );
              const colorThumbnail =
                groupMatch?.thumbnail ||
                groupMatch?.gallery?.[0] ||
                firstPkg?.image_url ||
                firstPkg?.gallery?.[0] ||
                (defaultColorName && col.toLowerCase() === defaultColorName.toLowerCase()
                  ? fallbackImage || undefined
                  : undefined) ||
                fallbackImage ||
                undefined;

              const isAnyInStock =
                groupMatch?.isAvailable !== undefined
                  ? groupMatch.isAvailable
                  : colorPackages.some(
                      (p) => p.stock === undefined || Number(p.stock) > 0
                    );

              const colorCartQty = (inCartVariants || [])
                .filter(
                  (it: any) =>
                    (it.selected_color || it.color || "").toLowerCase().trim() ===
                    col.toLowerCase().trim()
                )
                .reduce((acc: number, it: any) => acc + (it.quantity || 1), 0);

              return (
                <button
                  key={col}
                  type="button"
                  disabled={!isAnyInStock}
                  onClick={() => onColorChange(col)}
                  className={`group flex flex-col items-center w-[68px] sm:w-[76px] shrink-0 transition-all duration-200 ${
                    isAnyInStock ? "cursor-pointer" : "cursor-not-allowed opacity-55"
                  }`}
                  title={isAnyInStock ? `Select ${col}` : `${col} is Out of Stock`}
                >
                  {/* Portrait Photo Frame (64x80 mobile / 72x88 desktop) */}
                  <div
                    className={`relative w-16 h-20 sm:w-[72px] sm:h-[88px] rounded-xl overflow-hidden border-2 transition-all duration-200 flex items-center justify-center ${
                      isSelected
                        ? isNativeApp
                          ? "border-[#1A63F5] ring-2 ring-[#93C5FD] shadow-[0_6px_16px_rgba(26,99,245,0.18)] -translate-y-0.5 bg-white"
                          : "border-white ring-2 ring-white/45 shadow-xl -translate-y-0.5 bg-zinc-900"
                        : isAnyInStock
                        ? isNativeApp
                          ? "border-[#BAE6FD] bg-[#F0F9FF] hover:border-[#1A63F5]"
                          : "border-zinc-800 bg-zinc-950 hover:border-zinc-600"
                        : "border-zinc-800/60 bg-zinc-950/50"
                    }`}
                  >
                    {colorThumbnail ? (
                      <img
                        src={colorThumbnail}
                        alt={`${col} color variant`}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <span
                        className="w-7 h-7 rounded-full border border-white/20 shadow-inner"
                        style={{
                          backgroundColor:
                            groupMatch?.colorHex ||
                            COLOR_HEX_MAP[col.toLowerCase()] ||
                            "#27272a",
                        }}
                      />
                    )}

                    {/* Active Checkmark Badge */}
                    {isSelected && isAnyInStock && (
                      <span
                        data-photo-overlay="true"
                        className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#14120F] text-white ring-1 ring-white shadow-sm"
                      >
                        <Check size={10} strokeWidth={3} />
                      </span>
                    )}

                    {/* Cart Count Pill */}
                    {colorCartQty > 0 && isAnyInStock && (
                      <span
                        data-photo-overlay="true"
                        className="absolute bottom-1 inset-x-1 rounded bg-emerald-600/95 py-0.5 text-center text-[8px] font-black text-white shadow-sm"
                      >
                        {colorCartQty} in cart
                      </span>
                    )}

                    {/* Out of Stock Overlay */}
                    {!isAnyInStock && (
                      <div
                        data-photo-overlay="true"
                        className="absolute inset-0 bg-black/65 flex items-end justify-center pb-1.5"
                      >
                        <span className="rounded bg-rose-600/95 px-1.5 py-0.5 text-[7.5px] font-extrabold uppercase tracking-tight text-white">
                          Out of stock
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Color Label Underneath Card */}
                  <span
                    className={`mt-1.5 w-full truncate text-center text-[11px] capitalize leading-tight ${
                      isSelected
                        ? isNativeApp
                          ? "font-black text-[#1A63F5]"
                          : "font-black text-white"
                        : isNativeApp
                        ? "font-semibold text-slate-600"
                        : "font-semibold text-zinc-400 group-hover:text-zinc-200"
                    }`}
                  >
                    {col}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. SIZE SELECTION & SIZE CHART LINK (Hide if only 1 default 'Free Size' or 'Standard' option) */}
      {(allDistinctSizes.length > 1 || (allDistinctSizes.length === 1 && !["Free Size", "Standard", "Default"].includes(allDistinctSizes[0]))) && (
      <div id="size-selection-section" className="space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold uppercase tracking-wider text-zinc-400">
              SELECT SIZE / OPTION
            </span>
            {selectedSize && (
              <span className="text-white font-black">: {selectedSize}</span>
            )}
          </div>

          {hasValidChart && (
            <button
              type="button"
              onClick={() => setShowChartModal(true)}
              className="flex items-center gap-1.5 text-xs font-black text-white hover:text-zinc-300 transition-colors cursor-pointer group underline underline-offset-4 decoration-zinc-600 hover:decoration-white"
            >
              <Ruler className="w-3.5 h-3.5 text-zinc-400 group-hover:text-white transition-colors" />
              <span>Size Chart</span>
            </button>
          )}
        </div>

        {/* Size Buttons Grid - Strictly per-color available sizes (Req #7 & #8) */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {activeSizesForDisplay.map((sizeName) => {
            const matchedPkg = packagesInActiveColor.find(
              (p) => (p.size || "").toLowerCase() === sizeName.toLowerCase()
            );

            const stockQty = matchedPkg?.stock !== undefined ? Number(matchedPkg.stock) : 20;
            const isOutOfStock = stockQty <= 0;
            const isSelected =
              selectedSize.toLowerCase() === sizeName.toLowerCase() && !isOutOfStock;

            const inCartItem = (inCartVariants || []).find((it: any) => {
              const itemSize = (it.selected_size || it.size || "").toLowerCase().trim();
              const itemColor = (it.selected_color || it.color || "").toLowerCase().trim();
              const sizeMatches = itemSize === sizeName.toLowerCase().trim();
              const colorMatches = !selectedColor || !itemColor || itemColor === selectedColor.toLowerCase().trim();
              return sizeMatches && colorMatches;
            });
            const cartQty = inCartItem?.quantity || 0;

            return (
              <button
                key={sizeName}
                type="button"
                disabled={isOutOfStock}
                onClick={() => onSizeSelect(sizeName)}
                data-photo-overlay={isSelected && isNativeApp ? "true" : undefined}
                style={isSelected && isNativeApp ? { color: "#FFFFFF" } : undefined}
                className={`relative flex min-w-[58px] sm:min-w-[66px] h-12 flex-col items-center justify-center rounded-xl border px-3 text-center transition-all ${
                  isOutOfStock
                    ? "border-zinc-850 bg-zinc-950/40 text-zinc-600 cursor-not-allowed overflow-hidden opacity-45"
                    : isSelected
                    ? isNativeApp
                      ? "border-[#1D4ED8] bg-gradient-to-b from-[#2563EB] to-[#1A63F5] text-white shadow-[0_6px_16px_rgba(26,99,245,0.28)] font-black scale-105"
                      : "border-white bg-white text-black shadow-xl font-black scale-105"
                    : isNativeApp
                    ? "border-[#BAE6FD] bg-white text-[#0B1F3A] hover:border-[#1A63F5] hover:bg-[#F0F9FF] cursor-pointer"
                    : "border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900 cursor-pointer"
                }`}
                title={
                  isOutOfStock
                    ? `${sizeName} is Out of Stock${selectedColor ? ` for ${selectedColor}` : ""}`
                    : cartQty > 0
                    ? `${cartQty} in cart. Select size ${sizeName}`
                    : `Select size ${sizeName}`
                }
              >
                {/* Out of Stock Diagonal Strike Line */}
                {isOutOfStock && (
                  <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="w-[120%] h-[1.5px] bg-rose-500/70 rotate-[-25deg]" />
                  </span>
                )}

                {/* In-Cart Quantity Badge */}
                {cartQty > 0 && (
                  <span
                    title={`${cartQty} in cart`}
                    className="absolute -top-1.5 -right-1.5 z-10 min-w-[18px] h-[18px] px-1 bg-emerald-500 text-black text-[9px] font-black rounded-full shadow-md border border-zinc-950 flex items-center justify-center"
                  >
                    {cartQty}
                  </span>
                )}

                <span
                  className={`text-xs font-black uppercase tracking-wider ${
                    isOutOfStock
                      ? "text-zinc-600 line-through"
                      : isSelected
                      ? isNativeApp
                        ? "text-white"
                        : "text-black"
                      : isNativeApp
                      ? "text-[#0B1F3A]"
                      : "text-white"
                  }`}
                >
                  {sizeName}
                </span>

                {isOutOfStock ? (
                  <span className="text-[8px] font-bold text-rose-400 mt-0.5 uppercase tracking-tighter">
                    OOS
                  </span>
                ) : matchedPkg?.price ? (
                  <span
                    className={`text-[9px] font-bold ${
                      isSelected
                        ? isNativeApp
                          ? "text-sky-100"
                          : "text-zinc-800"
                        : isNativeApp
                        ? "text-slate-500"
                        : "text-zinc-400"
                    }`}
                  >
                    ₹{matchedPkg.price}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
      )}

      {/* 3. CLEAN SELECTED VARIANT SUMMARY (SINGLE-LINE ALIGNED — NO UNEVEN STAGGER) */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-3 space-y-2.5">
        {/* Row 1: Selected label + Color & Size pills strictly aligned on ONE horizontal line */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <span className="text-[10.5px] sm:text-[11px] font-extrabold text-zinc-400 uppercase tracking-wider shrink-0 whitespace-nowrap">
            Selected:
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 overflow-x-auto no-scrollbar">
            <span
              className={`inline-flex items-center text-[11px] sm:text-xs font-black px-2.5 py-1 rounded-lg border whitespace-nowrap truncate max-w-[165px] sm:max-w-none leading-none ${
                selectedColor
                  ? "text-white bg-zinc-900 border-zinc-800"
                  : "text-amber-400 bg-amber-500/10 border-amber-500/30"
              }`}
              title={`Color: ${selectedColor || "Select a color"}`}
            >
              Color: {selectedColor || "Select"}
            </span>
            {(allDistinctSizes.length > 1 || (allDistinctSizes.length === 1 && !["Free Size", "Standard", "Default"].includes(allDistinctSizes[0]))) && (
              <span
                className={`inline-flex items-center text-[11px] sm:text-xs font-black px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 leading-none ${
                  selectedSize
                    ? "text-white bg-zinc-900 border-zinc-800"
                    : "text-amber-400 bg-amber-500/10 border-amber-500/30"
                }`}
              >
                Size: {selectedSize || "Select"}
              </span>
            )}
          </div>
        </div>

        {/* Row 2: Dynamic Price (left) + Stock & In-Cart Status (right) cleanly aligned on ONE line */}
        <div className="pt-2.5 border-t border-zinc-850 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            {displayPrice !== undefined && (
              <>
                <span className="text-xl sm:text-2xl font-black text-white leading-none">
                  ₹{displayPrice}
                </span>
                {displayMrp && displayMrp > displayPrice && (
                  <span className="text-xs font-bold text-zinc-500 line-through leading-none">
                    ₹{displayMrp}
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {selectedVariantInCartQty > 0 && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full shadow-sm whitespace-nowrap">
                🛒 {selectedVariantInCartQty} in cart
              </span>
            )}
            {selectedVariant ? (
              selectedVariant.stock !== undefined && Number(selectedVariant.stock) <= 0 ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-black uppercase tracking-wider text-rose-400 bg-rose-500/10 border border-rose-500/30 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  ✕ Out of Stock
                </span>
              ) : selectedVariant.stock !== undefined && Number(selectedVariant.stock) <= 5 ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2.5 py-0.5 rounded-full animate-pulse whitespace-nowrap">
                  ⚡ Only {selectedVariant.stock} left
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10.5px] sm:text-[11px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                  ✓ In Stock
                </span>
              )
            ) : (
              <span className="text-[11px] font-bold text-zinc-500 whitespace-nowrap">
                Select size
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 4. SIZE CHART MODAL & RESPONSIVE BOTTOM SHEET */}
      {hasValidChart && showChartModal && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setShowChartModal(false)}
          />

          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-zinc-950 border border-zinc-800 p-5 sm:p-7 shadow-2xl space-y-5 z-10 animate-in slide-in-from-bottom-6 duration-300">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-zinc-900 border border-zinc-800 text-white">
                  <Ruler className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black uppercase text-white tracking-wide">
                    Garment Size & Measurement Guide
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Find your accurate fit across sizes
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowChartModal(false)}
                className="p-2 rounded-full bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Measurement Unit Toggle */}
            <div className="flex items-center justify-between bg-zinc-900/60 p-2 rounded-xl border border-zinc-800/80">
              <span className="text-xs font-bold text-zinc-400 pl-2">
                Measurement Unit:
              </span>
              <div className="flex items-center gap-1 bg-black p-1 rounded-lg border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setActiveUnit("inches")}
                  className={`px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider transition-all ${
                    activeUnit === "inches"
                      ? "bg-white text-black shadow-md"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Inches (in)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveUnit("cm")}
                  className={`px-3 py-1 rounded-md text-xs font-black uppercase tracking-wider transition-all ${
                    activeUnit === "cm"
                      ? "bg-white text-black shadow-md"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Centimeters (cm)
                </button>
              </div>
            </div>

            {/* Measurements Table */}
            <div className="overflow-x-auto rounded-2xl border border-zinc-800 shadow-inner">
              <table className="w-full text-left text-xs text-zinc-300">
                <thead className="bg-zinc-900 uppercase font-black text-[10px] text-zinc-400 border-b border-zinc-800">
                  <tr>
                    <th className="py-3 px-4 sticky left-0 bg-zinc-900 z-10">Size</th>
                    {dynamicColumns.map((col) => (
                      <th key={col} className="py-3 px-3.5 capitalize font-black">
                        {col} ({activeUnit})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-850 bg-zinc-950 font-mono text-xs">
                  {filteredChartRows.map((row, i) => {
                    const rowSize = row.size || row.Size || `Size ${i + 1}`;
                    const isRowSelected =
                      selectedSize.toLowerCase() === String(rowSize).toLowerCase();

                    return (
                      <tr
                        key={i}
                        className={`transition-colors ${
                          isRowSelected
                            ? "bg-white/5 font-bold"
                            : "hover:bg-zinc-900/40"
                        }`}
                      >
                        <td className="py-2.5 px-4 font-sans font-black text-white sticky left-0 bg-zinc-950 z-10 border-r border-zinc-850">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-md border ${
                              isRowSelected
                                ? "bg-white text-black border-white"
                                : "bg-zinc-900 text-zinc-200 border-zinc-800"
                            }`}
                          >
                            {rowSize}
                          </span>
                        </td>

                        {dynamicColumns.map((col) => {
                          const rawVal = getMeasurementValue(row, col);
                          const formatted = formatMeasurement(rawVal);

                          return (
                            <td key={col} className="py-2.5 px-3.5 text-zinc-200">
                              {formatted}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Optional Chart Infographic Image */}
            {sizeChart?.chart_image && (
              <div className="rounded-2xl border border-zinc-800 overflow-hidden bg-zinc-900 max-h-56 flex items-center justify-center">
                <img
                  src={sizeChart.chart_image}
                  alt="Size measurement guide diagram"
                  className="max-h-56 object-contain"
                />
              </div>
            )}

            {/* Notes / Tips Footer */}
            <div className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 text-white font-extrabold">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>How to Measure</span>
              </div>
              <p className="text-zinc-400 leading-relaxed text-[11px]">
                {sizeChart?.notes ||
                  "All measurements are garment dimensions. For the best fit, measure a similar garment that fits you well and compare it with the size chart above."}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
