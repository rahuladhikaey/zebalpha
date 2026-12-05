"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Layers,
  Upload,
  Plus,
  Copy,
  Trash2,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ChevronLeft,
  Download,
  FileSpreadsheet,
  Sparkles,
  Loader2,
  ChevronDown,
  ChevronUp,
  Video,
  RefreshCw,
  ImagePlus,
  Wand2,
} from "lucide-react";
import type { Category } from "@shared/types";
import { supabase } from "@shared/utils/supabaseClient";
import {
  compressToTargetWebP,
  STRICT_PRODUCT_IMAGE_MAX_BYTES,
  uploadToCloudinary,
} from "@shared/services";
import { validateProductVideoUrl } from "@/shared/utils/socialVideoUtils";
import { findDuplicateSubcategory } from "@/shared/utils/subcategoryUniqueness";
import {
  MAX_BULK_CATALOG_ITEMS,
  buildBulkProductPayload,
  cleanTitleFromFilename,
  createAutoSku,
  generateBulkCsvTemplate,
  parseBulkCsvText,
  validateBulkCatalogBatch,
  type BulkProductRowInput,
  type BulkSharedTemplate,
} from "@/shared/utils/bulkCatalogBuilder";

export interface BulkCatalogUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  sellerId: string;
  sellerProfile?: any;
  categories: Category[];
  initialCategoryHint?: string;
  onSuccess: (createdCount: number) => void;
}

const COLOR_PRESETS = [
  { name: "Black", hex: "#18181B" },
  { name: "White", hex: "#FFFFFF" },
  { name: "Navy Blue", hex: "#1E3A8A" },
  { name: "Maroon", hex: "#7F1D1D" },
  { name: "Olive Green", hex: "#4D7C0F" },
  { name: "Beige", hex: "#D6C5A5" },
  { name: "Dusty Rose", hex: "#DB7F8E" },
  { name: "Sky Blue", hex: "#38BDF8" },
  { name: "Mustard Yellow", hex: "#CA8A04" },
  { name: "Charcoal Grey", hex: "#52525B" },
  { name: "Red", hex: "#DC2626" },
  { name: "Lavender", hex: "#A78BFA" },
];

const SIZE_PRESETS_BY_TYPE: Record<string, string[]> = {
  apparel: ["XS", "S", "M", "L", "XL", "XXL", "3XL", "Free Size"],
  footwear: ["UK 5", "UK 6", "UK 7", "UK 8", "UK 9", "UK 10", "UK 11"],
  bottomwear: ["28", "30", "32", "34", "36", "38", "40"],
  kids: ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y", "12-13Y"],
};

function getInitialTemplate(sellerProfile?: any): BulkSharedTemplate {
  const manufName = (
    sellerProfile?.business_name ||
    sellerProfile?.store_name ||
    sellerProfile?.owner_name ||
    ""
  ).trim();
  const manufAddress = (
    sellerProfile?.pickup_address ||
    sellerProfile?.warehouse_address ||
    sellerProfile?.address ||
    ""
  ).trim();
  const manufPin = (sellerProfile?.pincode || "").trim();

  return {
    category_id: "",
    subcategory_id: "",
    subcategory_name: "",
    brand: manufName || "ZEBALPHA",
    collection: "",
    selected_sizes: ["S", "M", "L", "XL"],
    default_price: "499",
    default_mrp: "999",
    default_defective_price: "",
    default_stock_per_size: "20",
    measurement_unit: "inches",
    is_measurements_enabled: false,
    size_measurements: [
      { size: "S", chest: "38", length: "27", shoulder: "17", sleeve: "8" },
      { size: "M", chest: "40", length: "28", shoulder: "18", sleeve: "8.5" },
      { size: "L", chest: "42", length: "29", shoulder: "19", sleeve: "9" },
      { size: "XL", chest: "44", length: "30", shoulder: "20", sleeve: "9.5" },
    ],
    fabric: "100% Pure Cotton",
    fit_type: "Regular Fit",
    pattern: "Solid / Printed",
    sleeve_type: "Short Sleeve",
    neck_type: "Round Neck",
    care_instructions: "Machine Wash Cold",
    target_gender: "Unisex",
    weight_grams: "300",
    package_length: "30",
    package_width: "24",
    package_height: "2.5",
    country_of_origin: "India",
    manufacturer_name: manufName,
    manufacturer_address: manufAddress,
    manufacturer_pincode: manufPin,
    shared_description: "",
  };
}

function makeEmptyRow(template: BulkSharedTemplate, idx: number, batchTag: string): BulkProductRowInput {
  return {
    id: `bulk-row-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: "",
    color: "Black",
    color_hex: "#18181B",
    price: template.default_price || "",
    mrp: template.default_mrp || "",
    sku: createAutoSku(template.subcategory_name || "ZEB", idx, batchTag),
    description: "",
    video_proof_url: "",
    images: [],
  };
}

async function fileToCompressedWebpDataUrl(file: File): Promise<string> {
  const { blob } = await compressToTargetWebP(file, STRICT_PRODUCT_IMAGE_MAX_BYTES);
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => resolve(String(ev.target?.result || ""));
    reader.onerror = () => reject(new Error("Failed to read compressed image"));
    reader.readAsDataURL(blob);
  });
}

export default function BulkCatalogUploadModal({
  isOpen,
  onClose,
  sellerId,
  sellerProfile,
  categories,
  initialCategoryHint,
  onSuccess,
}: BulkCatalogUploadModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [step2Mode, setStep2Mode] = useState<"VISUAL" | "CSV">("VISUAL");
  const [batchTag] = useState(() => Date.now().toString(36).slice(-4).toUpperCase());

  const [template, setTemplate] = useState<BulkSharedTemplate>(() =>
    getInitialTemplate(sellerProfile)
  );
  const [rows, setRows] = useState<BulkProductRowInput[]>([]);
  const [expandedStockRowId, setExpandedStockRowId] = useState<string | null>(null);

  // Inline Add Subcategory state (with strict duplicate guard)
  const [createdSubcategories, setCreatedSubcategories] = useState<any[]>([]);
  const [showAddSubcat, setShowAddSubcat] = useState(false);
  const [newSubcatName, setNewSubcatName] = useState("");
  const [subcatSubmitting, setSubcatSubmitting] = useState(false);
  const [subcatError, setSubcatError] = useState("");
  const [serverDupSubcat, setServerDupSubcat] = useState<{ id: string; name: string } | null>(null);

  // Image processing & CSV messages
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState("");
  const [csvFeedback, setCsvFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Publish state
  const [publishing, setPublishing] = useState(false);
  const [publishProgressText, setPublishProgressText] = useState("");
  const [publishSummary, setPublishSummary] = useState<{
    batchId: string;
    total: number;
    createdCount: number;
    failedCount: number;
    results: Array<{
      index: number;
      clientRowId: string;
      name: string;
      success: boolean;
      productId?: string;
      error?: string;
    }>;
  } | null>(null);

  const bodyScrollRef = useRef<HTMLDivElement>(null);

  // Database main categories
  const dbMainCategories = useMemo(
    () =>
      (categories || []).filter(
        (c: any) => !c.parent_id && c.is_active !== false && c.main_category !== "CURATED"
      ),
    [categories]
  );

  // Initialize template + pre-select category from hint when opened
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setStep2Mode("VISUAL");
    setPublishSummary(null);
    setPublishProgressText("");
    setCsvFeedback(null);
    setPhotoStatusMsg("");

    const base = getInitialTemplate(sellerProfile);

    // Pre-match initialCategoryHint (from Collections "Bulk Upload Here" button)
    const hint = (initialCategoryHint || "").trim().toLowerCase();
    if (hint && categories.length > 0) {
      const exactSub = categories.find(
        (c: any) => c.parent_id && String(c.name || "").toLowerCase().trim() === hint
      ) as any;
      if (exactSub) {
        base.category_id = String(exactSub.parent_id);
        base.subcategory_id = String(exactSub.id);
        base.subcategory_name = String(exactSub.name);
        base.collection = String(exactSub.name);
      } else {
        const partialSub = categories.find(
          (c: any) =>
            c.parent_id &&
            (String(c.name || "").toLowerCase().includes(hint) ||
              hint.includes(String(c.name || "").toLowerCase()))
        ) as any;
        if (partialSub) {
          base.category_id = String(partialSub.parent_id);
          base.subcategory_id = String(partialSub.id);
          base.subcategory_name = String(partialSub.name);
          base.collection = initialCategoryHint || "";
        } else {
          const matchedMain = dbMainCategories.find(
            (c: any) =>
              String(c.name || "").toLowerCase().includes(hint) ||
              hint.includes(String(c.name || "").toLowerCase())
          );
          if (matchedMain) {
            base.category_id = String(matchedMain.id);
          }
          base.collection = initialCategoryHint || "";
        }
      }
    }

    if (!base.category_id && dbMainCategories.length > 0) {
      base.category_id = String(dbMainCategories[0].id);
    }

    setTemplate(base);
    setRows([makeEmptyRow(base, 0, batchTag)]);
  }, [isOpen, initialCategoryHint, sellerProfile, dbMainCategories, categories, batchTag]);

  // Keep size_measurements synced with selected_sizes
  useEffect(() => {
    setTemplate((prev) => {
      const existingBySize = new Map(prev.size_measurements.map((r) => [r.size, r]));
      const nextMeasurements = prev.selected_sizes.map(
        (sz) => existingBySize.get(sz) || { size: sz, chest: "", length: "", shoulder: "", sleeve: "" }
      );
      return { ...prev, size_measurements: nextMeasurements };
    });
  }, [template.selected_sizes]);

  const currentMainCat = useMemo(
    () => dbMainCategories.find((c: any) => String(c.id) === String(template.category_id)) || null,
    [dbMainCategories, template.category_id]
  );

  const activeSubcategories = useMemo(() => {
    if (!currentMainCat) return [];
    const fromProps = (categories || []).filter(
      (c: any) => String(c.parent_id) === String(currentMainCat.id) && c.is_active !== false
    );
    const fromCreated = createdSubcategories.filter(
      (c: any) => String(c.parent_id) === String(currentMainCat.id)
    );
    const merged = [...fromProps];
    for (const c of fromCreated) {
      if (!merged.some((m: any) => String(m.id) === String(c.id))) {
        merged.push(c);
      }
    }
    return merged;
  }, [categories, currentMainCat, createdSubcategories]);

  const liveDupSubcat = useMemo(() => {
    if (!newSubcatName.trim() || newSubcatName.trim().length < 2) return null;
    return findDuplicateSubcategory(newSubcatName, activeSubcategories);
  }, [newSubcatName, activeSubcategories]);

  const sizePresetGroup = useMemo(() => {
    const txt = `${currentMainCat?.name || ""} ${template.subcategory_name || ""}`.toLowerCase();
    if (/\b(footwear|shoe|sneaker|croc|clog|sandal|boot|slipper|loafer|heel)\b/.test(txt)) {
      return "footwear";
    }
    if (/\b(jean|pant|trouser|cargo|jogger|short|bottom)\b/.test(txt)) {
      return "bottomwear";
    }
    if (/\b(kid|boy|girl|baby|infant)\b/.test(txt)) {
      return "kids";
    }
    return "apparel";
  }, [currentMainCat, template.subcategory_name]);

  const availableSizePills = SIZE_PRESETS_BY_TYPE[sizePresetGroup] || SIZE_PRESETS_BY_TYPE.apparel;

  const validation = useMemo(() => validateBulkCatalogBatch(template, rows), [template, rows]);

  if (!isOpen) return null;

  const toggleSize = (sz: string) => {
    setTemplate((prev) => {
      const exists = prev.selected_sizes.includes(sz);
      const next = exists
        ? prev.selected_sizes.filter((s) => s !== sz)
        : [...prev.selected_sizes, sz];
      return { ...prev, selected_sizes: next };
    });
  };

  const handleSelectExistingSubcat = (existing: { id?: string | number; name?: string | null }) => {
    if (!currentMainCat || !existing?.name) return;
    const sid = existing.id ? String(existing.id) : "";
    const sname = String(existing.name);
    if (sid && !activeSubcategories.some((s: any) => String(s.id) === sid)) {
      setCreatedSubcategories((prev) => [
        ...prev,
        { id: sid, name: sname, parent_id: currentMainCat.id, is_active: true },
      ]);
    }
    setTemplate((prev) => ({
      ...prev,
      subcategory_id: sid,
      subcategory_name: sname,
    }));
    setNewSubcatName("");
    setSubcatError("");
    setServerDupSubcat(null);
    setShowAddSubcat(false);
  };

  const handleCreateSubcat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMainCat) return;
    const clean = newSubcatName.trim();
    if (clean.length < 2) {
      setSubcatError("Enter at least 2 characters.");
      return;
    }
    if (liveDupSubcat) {
      setSubcatError(`Subcategory "${liveDupSubcat.name}" already exists under ${currentMainCat.name}.`);
      return;
    }
    setSubcatSubmitting(true);
    setSubcatError("");
    setServerDupSubcat(null);
    try {
      const res = await fetch("/api/seller/category-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parent_category_id: currentMainCat.id, name: clean }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (res.status === 409 && json.existingCategory?.name) {
          setServerDupSubcat({
            id: String(json.existingCategory.id || ""),
            name: String(json.existingCategory.name),
          });
        }
        throw new Error(json.error || "Could not create subcategory.");
      }
      const created = json.category;
      if (created) {
        setCreatedSubcategories((prev) => [...prev, created]);
        setTemplate((prev) => ({
          ...prev,
          subcategory_id: String(created.id),
          subcategory_name: String(created.name),
        }));
      }
      setNewSubcatName("");
      setShowAddSubcat(false);
    } catch (err: any) {
      setSubcatError(err?.message || "Failed to create subcategory.");
    } finally {
      setSubcatSubmitting(false);
    }
  };

  // Drop/select multiple cover images -> auto-create 1 product row per photo!
  const handleMultiPhotoSpawn = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const existingFilled = rows.filter((r) => r.name.trim() || r.images.length > 0);
    const remainingSlots = MAX_BULK_CATALOG_ITEMS - existingFilled.length;
    if (remainingSlots <= 0) {
      setPhotoStatusMsg(`Maximum ${MAX_BULK_CATALOG_ITEMS} products reached for this batch.`);
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    setProcessingPhotos(true);
    setPhotoStatusMsg(`Compressing ${toProcess.length} product photo(s) to <100KB WebP...`);

    try {
      const spawned: BulkProductRowInput[] = [];
      for (let i = 0; i < toProcess.length; i++) {
        const f = toProcess[i];
        const dataUrl = await fileToCompressedWebpDataUrl(f);
        const autoTitle = cleanTitleFromFilename(f.name) || `${template.subcategory_name || "Product"} Design ${existingFilled.length + i + 1}`;
        spawned.push({
          id: `bulk-row-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: autoTitle,
          color: COLOR_PRESETS[(existingFilled.length + i) % COLOR_PRESETS.length].name,
          color_hex: COLOR_PRESETS[(existingFilled.length + i) % COLOR_PRESETS.length].hex,
          price: template.default_price || "",
          mrp: template.default_mrp || "",
          sku: createAutoSku(template.subcategory_name || "ZEB", existingFilled.length + i, batchTag),
          description: "",
          video_proof_url: "",
          images: [dataUrl],
        });
      }

      setRows([...existingFilled, ...spawned]);
      setPhotoStatusMsg(
        `✅ Added ${spawned.length} product row(s) automatically with compressed WebP cover photos!${
          files.length > remainingSlots
            ? ` (${files.length - remainingSlots} extra file(s) skipped — max ${MAX_BULK_CATALOG_ITEMS} per batch)`
            : ""
        }`
      );
    } catch (err: any) {
      setPhotoStatusMsg(`❌ ${err?.message || "Failed to process photos."}`);
    } finally {
      setProcessingPhotos(false);
    }
  };

  // Add images to an individual product row (max 4 images per product)
  const handleRowImageAdd = async (rowId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const targetRow = rows.find((r) => r.id === rowId);
    if (!targetRow) return;
    const slotsLeft = 4 - targetRow.images.length;
    if (slotsLeft <= 0) return;

    setProcessingPhotos(true);
    try {
      const compressed: string[] = [];
      for (const f of files.slice(0, slotsLeft)) {
        const url = await fileToCompressedWebpDataUrl(f);
        if (url) compressed.push(url);
      }
      setRows((prev) =>
        prev.map((r) =>
          r.id === rowId
            ? {
                ...r,
                images: [...r.images, ...compressed].slice(0, 4),
                name: r.name.trim() ? r.name : cleanTitleFromFilename(files[0].name),
              }
            : r
        )
      );
    } finally {
      setProcessingPhotos(false);
    }
  };

  const updateRow = (rowId: string, patch: Partial<BulkProductRowInput>) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
  };

  const cloneRow = (row: BulkProductRowInput) => {
    if (rows.length >= MAX_BULK_CATALOG_ITEMS) return;
    const copy: BulkProductRowInput = {
      ...row,
      id: `bulk-row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: row.name ? `${row.name} (Copy)` : "",
      sku: createAutoSku(template.subcategory_name || "ZEB", rows.length, batchTag),
      size_stocks: row.size_stocks ? { ...row.size_stocks } : undefined,
      images: [...row.images],
    };
    setRows((prev) => [...prev, copy]);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.id !== rowId)));
  };

  const applyDefaultsToAll = (kind: "price" | "stock" | "sku") => {
    setRows((prev) =>
      prev.map((r, idx) => {
        if (kind === "price") {
          return { ...r, price: template.default_price, mrp: template.default_mrp };
        }
        if (kind === "stock") {
          return { ...r, size_stocks: undefined };
        }
        return {
          ...r,
          sku: createAutoSku(template.subcategory_name || r.name || "ZEB", idx, batchTag),
        };
      })
    );
  };

  const handleDownloadCsv = () => {
    const csv = generateBulkCsvTemplate(
      template.default_price || "499",
      template.default_mrp || "999",
      template.default_stock_per_size || "20"
    );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `zebalpha-bulk-catalog-${template.subcategory_name?.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "template"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCsvFeedback(null);
    try {
      const text = await file.text();
      const parsed = parseBulkCsvText(text, {
        defaultPrice: template.default_price || "499",
        defaultMrp: template.default_mrp || "999",
        defaultStock: template.default_stock_per_size || "20",
        selectedSizes: template.selected_sizes,
      });

      if (parsed.rows.length === 0) {
        setCsvFeedback({
          type: "error",
          text: parsed.warnings[0] || "No valid product rows found in CSV file.",
        });
        return;
      }

      const withSkus = parsed.rows.map((r, idx) => ({
        ...r,
        sku: r.sku || createAutoSku(template.subcategory_name || r.name, idx, batchTag),
      }));

      setRows(withSkus);
      setCsvFeedback({
        type: "success",
        text: `Imported ${withSkus.length} products from CSV! Switch to Visual Grid to attach or preview photos before publishing.${
          parsed.warnings.length > 0 ? ` Note: ${parsed.warnings.join(" ")}` : ""
        }`,
      });
      setStep2Mode("VISUAL");
    } catch (err: any) {
      setCsvFeedback({ type: "error", text: err?.message || "Failed to parse CSV file." });
    }
  };

  const runPublishRows = async (targetRows: BulkProductRowInput[]) => {
    setPublishing(true);
    setPublishSummary(null);
    const batchId = `ZEB_BULK_${Date.now().toString(36).toUpperCase()}`;

    try {
      // 1. Deduplicate and upload all local base64 images to Cloudinary in parallel chunks of 3
      const uploadCache = new Map<string, string>();
      const uniqueLocalImages: string[] = [];
      for (const r of targetRows) {
        for (const img of r.images) {
          if (img && img.startsWith("data:") && !uniqueLocalImages.includes(img)) {
            uniqueLocalImages.push(img);
          }
        }
      }

      let uploadedCount = 0;
      const CHUNK_SIZE = 3;
      for (let i = 0; i < uniqueLocalImages.length; i += CHUNK_SIZE) {
        const chunk = uniqueLocalImages.slice(i, i + CHUNK_SIZE);
        setPublishProgressText(
          `Uploading product photos to CDN (${Math.min(i + chunk.length, uniqueLocalImages.length)}/${uniqueLocalImages.length})...`
        );
        const urls = await Promise.all(
          chunk.map(async (b64) => {
            const cloudUrl = await uploadToCloudinary(b64);
            return { b64, cloudUrl };
          })
        );
        for (const { b64, cloudUrl } of urls) {
          uploadCache.set(b64, cloudUrl);
          uploadedCount++;
        }
      }

      // 2. Build DB-ready payloads for every product row
      setPublishProgressText(`Publishing ${targetRows.length} products to ZebAlpha...`);
      const sellerOrigin = {
        name: template.manufacturer_name || sellerProfile?.business_name || "",
        address: template.manufacturer_address || sellerProfile?.pickup_address || "",
        pincode: template.manufacturer_pincode || sellerProfile?.pincode || "",
      };

      const builtProducts = targetRows.map((row, idx) => {
        const resolvedImages = row.images.map((img) => uploadCache.get(img) || img);
        return buildBulkProductPayload(
          template,
          { ...row, images: resolvedImages },
          batchId,
          sellerOrigin,
          idx
        );
      });

      // 3. Submit batch to POST /api/products/bulk
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) {
        headers["Authorization"] = `Bearer ${session.access_token}`;
      }

      const res = await fetch("/api/products/bulk", {
        method: "POST",
        headers,
        body: JSON.stringify({
          batchId,
          sellerId,
          products: builtProducts,
        }),
      });

      const data = await res.json();
      if (!res.ok && !Array.isArray(data.results)) {
        throw new Error(data.message || "Bulk catalog upload failed.");
      }

      setPublishSummary({
        batchId: data.batchId || batchId,
        total: data.total ?? targetRows.length,
        createdCount: data.createdCount ?? 0,
        failedCount: data.failedCount ?? 0,
        results: Array.isArray(data.results) ? data.results : [],
      });

      if ((data.createdCount || 0) > 0) {
        onSuccess(data.createdCount);
      }
    } catch (err: any) {
      setPublishSummary({
        batchId,
        total: targetRows.length,
        createdCount: 0,
        failedCount: targetRows.length,
        results: targetRows.map((r, i) => ({
          index: i,
          clientRowId: r.id,
          name: r.name || `Product #${i + 1}`,
          success: false,
          error: err?.message || "Network or upload error.",
        })),
      });
    } finally {
      setPublishing(false);
      setPublishProgressText("");
    }
  };

  const handleRetryFailed = () => {
    if (!publishSummary) return;
    const failedIds = new Set(
      publishSummary.results.filter((r) => !r.success).map((r) => r.clientRowId)
    );
    const failedRows = rows.filter((r) => failedIds.has(r.id));
    if (failedRows.length > 0) {
      runPublishRows(failedRows);
    }
  };

  const totalVariantsCount = rows.length * Math.max(1, template.selected_sizes.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14120F]/65 backdrop-blur-sm p-2 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget && !publishing) onClose();
      }}
    >
      <div className="relative flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[2rem] border-[1.5px] border-[#DFBE6F] bg-[#FFFDF8] text-[#14120F] shadow-[0_28px_80px_rgba(20,18,15,0.4)]">
        {/* Official Accent Top Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#F03A46] via-[#F5B922] to-[#F03A46]" />

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAD296] bg-gradient-to-r from-[#FFF8DB] via-[#FFFDF8] to-[#FFF2EE] px-5 sm:px-7 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F03A46] to-[#FF5757] text-white shadow-md">
              <Layers size={21} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-[#14120F]">
                  ZebAlpha Bulk Catalog Upload
                </h2>
                <span className="rounded-full bg-white border border-[#DFBE6F] px-2.5 py-0.5 text-[10px] font-black uppercase text-[#9A6503]">
                  Up to {MAX_BULK_CATALOG_ITEMS} Products / Batch
                </span>
              </div>
              <p className="text-xs font-medium text-[#5C4E35]">
                Set shared Category, Sizes &amp; Specs once — publish multiple different designs in a single click.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={publishing}
            onClick={onClose}
            className="rounded-xl border border-[#EAD296] bg-white p-2 text-[#5C4E35] hover:border-[#F03A46] hover:text-[#F03A46] disabled:opacity-40 cursor-pointer transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="border-b border-[#F0E2BE] bg-white px-5 sm:px-7 py-3">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {[
              { id: 1 as const, label: "1. Shared Category & Sizes", sub: "Set once for all items" },
              { id: 2 as const, label: `2. Add Products (${rows.length}/${MAX_BULK_CATALOG_ITEMS})`, sub: "Multi-photo drop or CSV" },
              { id: 3 as const, label: "3. Review & Publish All", sub: `${totalVariantsCount} total size variants` },
            ].map((s) => {
              const active = step === s.id;
              const done = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={publishing}
                  onClick={() => {
                    if (s.id === 1 || (s.id === 2 && template.category_id && template.selected_sizes.length > 0) || s.id === 3) {
                      setStep(s.id);
                      bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  className={`rounded-2xl border px-3 py-2 text-left transition cursor-pointer ${
                    active
                      ? "border-[#F03A46] bg-[#FFF4F2] shadow-xs"
                      : done
                      ? "border-emerald-300 bg-emerald-50/70"
                      : "border-[#EAD296] bg-[#FFFDF8] hover:border-[#C68A12]"
                  }`}
                >
                  <p className={`text-xs font-black ${active ? "text-[#F03A46]" : done ? "text-emerald-800" : "text-[#14120F]"}`}>
                    {s.label}
                  </p>
                  <p className="text-[10px] font-semibold text-[#6E5C3D] truncate">{s.sub}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Step Body */}
        <div ref={bodyScrollRef} className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {/* ================= STEP 1: SHARED TEMPLATE ================= */}
          {step === 1 && (
            <div className="space-y-6">
              {/* 1A. Main Category + Subcategory (with anti-duplicate + Add Subcategory) */}
              <div className="rounded-3xl border border-[#EAD296] bg-white p-5 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h3 className="text-sm font-black uppercase text-[#14120F]">
                      Shared Main Category &amp; Subcategory *
                    </h3>
                    <p className="text-xs text-[#5C4E35]">
                      All products in this bulk batch will be published inside this category &amp; subcategory.
                    </p>
                  </div>
                  {currentMainCat && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddSubcat((v) => !v);
                        setSubcatError("");
                        setServerDupSubcat(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 text-xs font-black text-indigo-700 cursor-pointer transition"
                    >
                      <Plus size={14} />
                      <span>Add Subcategory</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                  {dbMainCategories.map((cat: any) => {
                    const selected = String(template.category_id) === String(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setTemplate((prev) => ({
                            ...prev,
                            category_id: String(cat.id),
                            subcategory_id: "",
                            subcategory_name: "",
                          }))
                        }
                        className={`rounded-xl border px-3 py-2.5 text-xs font-black text-left truncate transition cursor-pointer ${
                          selected
                            ? "border-[#F03A46] bg-gradient-to-r from-[#F03A46] to-[#FF5757] text-white shadow-sm"
                            : "border-[#EAD296] bg-[#FFFDF8] text-[#14120F] hover:border-[#C68A12]"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>

                {currentMainCat && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#F0E2BE]">
                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#4A3F2B] mb-1.5">
                        Subcategory under {currentMainCat.name} *
                      </label>
                      <select
                        value={template.subcategory_name}
                        onChange={(e) => {
                          const sname = e.target.value;
                          const found = activeSubcategories.find((s: any) => s.name === sname);
                          setTemplate((prev) => ({
                            ...prev,
                            subcategory_id: found ? String(found.id) : "",
                            subcategory_name: sname,
                          }));
                        }}
                        className="w-full rounded-xl border-[1.5px] border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2.5 text-xs font-bold text-[#14120F] outline-none focus:border-[#F03A46]"
                      >
                        <option value="">-- Select Subcategory ({activeSubcategories.length} available) --</option>
                        {activeSubcategories.map((sub: any) => (
                          <option key={sub.id} value={sub.name}>
                            {sub.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold uppercase tracking-wider text-[#4A3F2B] mb-1.5">
                        Collection Tag (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. T-Shirt, Summer Drop, Festive Edit"
                        value={template.collection}
                        onChange={(e) => setTemplate((p) => ({ ...p, collection: e.target.value }))}
                        className="w-full rounded-xl border-[1.5px] border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2.5 text-xs font-bold text-[#14120F] outline-none focus:border-[#F03A46]"
                      />
                    </div>
                  </div>
                )}

                {/* Inline Anti-Duplicate Subcategory Creator */}
                {showAddSubcat && currentMainCat && (
                  <form
                    onSubmit={handleCreateSubcat}
                    className="rounded-2xl border border-[#DFBE6F] bg-[#FFF9EB] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#14120F]">
                        Create New Subcategory under {currentMainCat.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddSubcat(false)}
                        className="text-xs font-bold text-[#6E5C3D] hover:text-[#14120F] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    {(liveDupSubcat || subcatError) && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs font-bold text-rose-700 space-y-1.5">
                        <p>
                          {liveDupSubcat
                            ? `Subcategory "${liveDupSubcat.name}" already exists under ${currentMainCat.name}. Duplicate subcategories are not allowed.`
                            : subcatError}
                        </p>
                        {(liveDupSubcat || serverDupSubcat) && (
                          <button
                            type="button"
                            onClick={() => handleSelectExistingSubcat(liveDupSubcat || serverDupSubcat!)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#14120F] px-3 py-1 text-[11px] font-black text-[#FCE08A] cursor-pointer"
                          >
                            <CheckCircle2 size={12} />
                            Select &quot;{(liveDupSubcat || serverDupSubcat)?.name}&quot; Instead
                          </button>
                        )}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="e.g. Oversized Tees, Linen Shirts"
                        value={newSubcatName}
                        onChange={(e) => {
                          setNewSubcatName(e.target.value);
                          setSubcatError("");
                          setServerDupSubcat(null);
                        }}
                        className="flex-1 rounded-xl border border-[#EAD296] bg-white px-3.5 py-2 text-xs font-bold text-[#14120F] outline-none focus:border-[#F03A46]"
                      />
                      <button
                        type="submit"
                        disabled={subcatSubmitting || !newSubcatName.trim() || Boolean(liveDupSubcat)}
                        className="rounded-xl bg-[#14120F] px-4 py-2 text-xs font-black uppercase text-[#FCE08A] disabled:opacity-40 cursor-pointer"
                      >
                        {subcatSubmitting ? "Saving..." : "Create"}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* 1B. Shared Sizes, Default Pricing & Stock + Optional Size Chart */}
              <div className="rounded-3xl border border-[#EAD296] bg-white p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black uppercase text-[#14120F]">
                      Shared Sizes, Default Price &amp; Stock *
                    </h3>
                    <p className="text-xs text-[#5C4E35]">
                      Select sizes once — every product in this batch automatically inherits these exact sizes &amp; default stock.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {sizePresetGroup === "apparel" && (
                      <button
                        type="button"
                        onClick={() =>
                          setTemplate((p) => ({ ...p, selected_sizes: ["S", "M", "L", "XL", "XXL"] }))
                        }
                        className="rounded-xl border border-[#DFBE6F] bg-[#FFF8DB] hover:bg-[#FCE08A] px-3 py-1 text-[11px] font-black text-[#14120F] cursor-pointer"
                      >
                        Select S – XXL
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTemplate((p) => ({ ...p, selected_sizes: ["Free Size"] }))}
                      className="rounded-xl border border-[#EAD296] bg-[#FFFDF8] hover:border-[#C68A12] px-3 py-1 text-[11px] font-bold text-[#5C4E35] cursor-pointer"
                    >
                      Free Size Only
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {availableSizePills.map((sz) => {
                    const active = template.selected_sizes.includes(sz);
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => toggleSize(sz)}
                        className={`rounded-xl border px-3.5 py-2 text-xs font-black transition cursor-pointer ${
                          active
                            ? "border-[#14120F] bg-[#14120F] text-[#FCE08A] shadow-xs"
                            : "border-[#EAD296] bg-[#FFFDF8] text-[#4A3F2B] hover:border-[#C68A12]"
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#F0E2BE]">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-[#4A3F2B] mb-1">
                      Default Selling Price (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={template.default_price}
                      onChange={(e) => setTemplate((p) => ({ ...p, default_price: e.target.value }))}
                      className="w-full rounded-xl border-[1.5px] border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2.5 text-sm font-black text-[#14120F] outline-none focus:border-[#F03A46]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-[#4A3F2B] mb-1">
                      Default MRP (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={template.default_mrp}
                      onChange={(e) => setTemplate((p) => ({ ...p, default_mrp: e.target.value }))}
                      className="w-full rounded-xl border-[1.5px] border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2.5 text-sm font-black text-[#14120F] outline-none focus:border-[#F03A46]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase text-[#4A3F2B] mb-1">
                      Default Stock Per Size *
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={template.default_stock_per_size}
                      onChange={(e) =>
                        setTemplate((p) => ({ ...p, default_stock_per_size: e.target.value }))
                      }
                      className="w-full rounded-xl border-[1.5px] border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2.5 text-sm font-black text-[#14120F] outline-none focus:border-[#F03A46]"
                    />
                  </div>
                </div>

                {/* Optional Shared Size Chart Table */}
                <div className="pt-2 border-t border-[#F0E2BE] space-y-3">
                  <label className="inline-flex items-center gap-2 text-xs font-black text-[#14120F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={template.is_measurements_enabled}
                      onChange={(e) =>
                        setTemplate((p) => ({ ...p, is_measurements_enabled: e.target.checked }))
                      }
                      className="h-4 w-4 accent-[#F03A46]"
                    />
                    <span>Attach Shared Size Chart Measurements (applied to all products in this batch)</span>
                  </label>

                  {template.is_measurements_enabled && template.size_measurements.length > 0 && (
                    <div className="overflow-x-auto rounded-2xl border border-[#EAD296]">
                      <table className="w-full text-xs">
                        <thead className="bg-[#FFF8DB] text-[#5C4E35] uppercase text-[10px] font-black">
                          <tr>
                            <th className="px-3 py-2 text-left">Size</th>
                            <th className="px-3 py-2 text-left">Chest (in)</th>
                            <th className="px-3 py-2 text-left">Length (in)</th>
                            <th className="px-3 py-2 text-left">Shoulder (in)</th>
                            <th className="px-3 py-2 text-left">Sleeve (in)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0E2BE] bg-white">
                          {template.size_measurements.map((m, idx) => (
                            <tr key={m.size}>
                              <td className="px-3 py-1.5 font-black text-[#14120F]">{m.size}</td>
                              {(["chest", "length", "shoulder", "sleeve"] as const).map((col) => (
                                <td key={col} className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    value={m[col] || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setTemplate((prev) => ({
                                        ...prev,
                                        size_measurements: prev.size_measurements.map((row, i) =>
                                          i === idx ? { ...row, [col]: val } : row
                                        ),
                                      }));
                                    }}
                                    placeholder="—"
                                    className="w-20 rounded-lg border border-[#EAD296] bg-[#FFFDF8] px-2 py-1 text-xs font-bold text-[#14120F]"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* 1C. Shared Attributes & Logistics */}
              <div className="rounded-3xl border border-[#EAD296] bg-white p-5 space-y-4 shadow-xs">
                <h3 className="text-sm font-black uppercase text-[#14120F]">
                  Shared Attributes, Brand &amp; Packaging Defaults
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Brand Name
                    </label>
                    <input
                      type="text"
                      value={template.brand}
                      onChange={(e) => setTemplate((p) => ({ ...p, brand: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Fabric / Material
                    </label>
                    <input
                      type="text"
                      value={template.fabric}
                      onChange={(e) => setTemplate((p) => ({ ...p, fabric: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Fit Type
                    </label>
                    <input
                      type="text"
                      value={template.fit_type}
                      onChange={(e) => setTemplate((p) => ({ ...p, fit_type: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Target Gender
                    </label>
                    <select
                      value={template.target_gender}
                      onChange={(e) => setTemplate((p) => ({ ...p, target_gender: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    >
                      <option value="Unisex">Unisex</option>
                      <option value="Men">Men</option>
                      <option value="Women">Women</option>
                      <option value="Boys">Boys</option>
                      <option value="Girls">Girls</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Pattern
                    </label>
                    <input
                      type="text"
                      value={template.pattern}
                      onChange={(e) => setTemplate((p) => ({ ...p, pattern: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Sleeve / Neck
                    </label>
                    <input
                      type="text"
                      value={template.sleeve_type}
                      onChange={(e) => setTemplate((p) => ({ ...p, sleeve_type: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Weight (grams)
                    </label>
                    <input
                      type="number"
                      min="10"
                      value={template.weight_grams}
                      onChange={(e) => setTemplate((p) => ({ ...p, weight_grams: e.target.value }))}
                      className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                      Package L × W × H (cm)
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      <input
                        type="number"
                        value={template.package_length}
                        onChange={(e) => setTemplate((p) => ({ ...p, package_length: e.target.value }))}
                        className="rounded-lg border border-[#EAD296] bg-[#FFFDF8] px-2 py-2 text-xs font-bold text-[#14120F]"
                      />
                      <input
                        type="number"
                        value={template.package_width}
                        onChange={(e) => setTemplate((p) => ({ ...p, package_width: e.target.value }))}
                        className="rounded-lg border border-[#EAD296] bg-[#FFFDF8] px-2 py-2 text-xs font-bold text-[#14120F]"
                      />
                      <input
                        type="number"
                        value={template.package_height}
                        onChange={(e) => setTemplate((p) => ({ ...p, package_height: e.target.value }))}
                        className="rounded-lg border border-[#EAD296] bg-[#FFFDF8] px-2 py-2 text-xs font-bold text-[#14120F]"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                    Shared Product Description Template (applied when individual row description is left blank)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Premium 240 GSM breathable cotton tee with durable print, soft hand-feel, and pan-India doorstep delivery."
                    value={template.shared_description}
                    onChange={(e) =>
                      setTemplate((p) => ({ ...p, shared_description: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3.5 py-2 text-xs font-semibold text-[#14120F] outline-none focus:border-[#F03A46]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ================= STEP 2: MULTI-PRODUCT GRID & CSV IMPORT ================= */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Mode Switcher + Batch Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-[#EAD296] bg-[#FFFBF0] p-1 text-xs font-black">
                  <button
                    type="button"
                    onClick={() => setStep2Mode("VISUAL")}
                    className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer ${
                      step2Mode === "VISUAL"
                        ? "bg-[#14120F] text-[#FCE08A]"
                        : "text-[#5C4E35] hover:text-[#14120F]"
                    }`}
                  >
                    Visual Multi-Product Grid ({rows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep2Mode("CSV")}
                    className={`rounded-lg px-3.5 py-1.5 transition cursor-pointer inline-flex items-center gap-1.5 ${
                      step2Mode === "CSV"
                        ? "bg-[#14120F] text-[#FCE08A]"
                        : "text-[#5C4E35] hover:text-[#14120F]"
                    }`}
                  >
                    <FileSpreadsheet size={13} />
                    <span>CSV Spreadsheet Import</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyDefaultsToAll("price")}
                    className="rounded-xl border border-[#EAD296] bg-white hover:bg-[#FFF8DB] px-3 py-1.5 text-[11px] font-extrabold text-[#4A3F2B] cursor-pointer"
                  >
                    Apply ₹{template.default_price}/{template.default_mrp} to All
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDefaultsToAll("stock")}
                    className="rounded-xl border border-[#EAD296] bg-white hover:bg-[#FFF8DB] px-3 py-1.5 text-[11px] font-extrabold text-[#4A3F2B] cursor-pointer"
                  >
                    Reset Stock ({template.default_stock_per_size}/size)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyDefaultsToAll("sku")}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#EAD296] bg-white hover:bg-[#FFF8DB] px-3 py-1.5 text-[11px] font-extrabold text-[#4A3F2B] cursor-pointer"
                  >
                    <Wand2 size={12} />
                    Auto SKUs
                  </button>
                </div>
              </div>

              {csvFeedback && (
                <div
                  className={`rounded-2xl border p-3.5 text-xs font-bold flex items-center justify-between gap-2 ${
                    csvFeedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-700"
                  }`}
                >
                  <span>{csvFeedback.text}</span>
                  <button onClick={() => setCsvFeedback(null)} className="font-black cursor-pointer">
                    ✕
                  </button>
                </div>
              )}

              {step2Mode === "CSV" ? (
                <div className="rounded-3xl border-[1.5px] border-dashed border-[#DFBE6F] bg-white p-8 text-center space-y-4">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF8DB] border border-[#DFBE6F] text-[#9A6503]">
                    <FileSpreadsheet size={26} />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#14120F]">
                      Import Products from Excel / Google Sheets CSV
                    </h3>
                    <p className="mt-1 text-xs font-medium text-[#5C4E35] max-w-lg mx-auto">
                      Download our ready CSV template, fill up to {MAX_BULK_CATALOG_ITEMS} rows (Title, Color, Price, MRP, Stock, SKU, Description, Image URLs), and upload. Imported products open in the Visual Grid so you can attach local photos or review before publishing.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      className="inline-flex items-center gap-2 rounded-2xl border border-[#DFBE6F] bg-[#FFF8DB] hover:bg-[#FCE08A] px-5 py-3 text-xs font-black uppercase tracking-wider text-[#14120F] cursor-pointer transition"
                    >
                      <Download size={15} />
                      <span>Download ZebAlpha CSV Template</span>
                    </button>
                    <label className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-md cursor-pointer transition">
                      <Upload size={15} />
                      <span>Upload Filled CSV</span>
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        onChange={handleCsvUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <>
                  {/* Multi-Photo Dropzone -> Auto-creates 1 Product Card per Photo! */}
                  <div className="rounded-3xl border-2 border-dashed border-[#F03A46]/45 bg-gradient-to-r from-[#FFF4F2] via-[#FFFDF8] to-[#FFF8DB] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#F03A46]/30 text-[#F03A46] shadow-xs">
                        <ImagePlus size={20} />
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-[#14120F]">
                          Fastest Way: Select Multiple Product Photos at Once!
                        </h4>
                        <p className="text-xs font-medium text-[#5C4E35] mt-0.5">
                          Select 5–{MAX_BULK_CATALOG_ITEMS} design photos together — each photo automatically creates a ready product card with your shared sizes ({template.selected_sizes.join(", ")}) &amp; <span className="font-bold">&lt;100KB WebP</span> compression.
                        </p>
                        {photoStatusMsg && (
                          <p className="mt-1.5 text-xs font-bold text-[#9A6503]">{photoStatusMsg}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-sm cursor-pointer transition">
                        {processingPhotos ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <Upload size={15} />
                        )}
                        <span>{processingPhotos ? "Compressing..." : "Drop / Select Photos"}</span>
                        <input
                          type="file"
                          multiple
                          accept="image/*"
                          disabled={processingPhotos || rows.length >= MAX_BULK_CATALOG_ITEMS}
                          onChange={handleMultiPhotoSpawn}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={rows.length >= MAX_BULK_CATALOG_ITEMS}
                        onClick={() =>
                          setRows((prev) => [...prev, makeEmptyRow(template, prev.length, batchTag)])
                        }
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-[#DFBE6F] bg-white hover:bg-[#FFF8DB] px-3.5 py-2.5 text-xs font-black text-[#14120F] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus size={14} />
                        <span>Add Row</span>
                      </button>
                    </div>
                  </div>

                  {/* Individual Product Cards */}
                  <div className="space-y-4">
                    {rows.map((row, idx) => {
                      const rowErrs = validation.rowErrors[row.id] || [];
                      const isExpanded = expandedStockRowId === row.id;
                      const videoCheck = row.video_proof_url?.trim()
                        ? validateProductVideoUrl(row.video_proof_url)
                        : null;

                      return (
                        <div
                          key={row.id}
                          className={`rounded-3xl border bg-white p-4 sm:p-5 shadow-xs space-y-3.5 transition ${
                            rowErrs.length > 0 ? "border-rose-300" : "border-[#EAD296]"
                          }`}
                        >
                          {/* Row Header */}
                          <div className="flex items-center justify-between gap-2 border-b border-[#F5E9CB] pb-2.5">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#14120F] text-[11px] font-black text-[#FCE08A]">
                                {idx + 1}
                              </span>
                              <span className="text-xs font-black text-[#14120F] uppercase">
                                {row.name.trim() || `Product #${idx + 1}`}
                              </span>
                              <span className="rounded-full bg-[#FFF8DB] border border-[#EAD296] px-2 py-0.5 text-[10px] font-bold text-[#7A5300]">
                                {template.selected_sizes.length} Sizes Shared
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={rows.length >= MAX_BULK_CATALOG_ITEMS}
                                onClick={() => cloneRow(row)}
                                title="Clone product row"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#EAD296] bg-[#FFFDF8] hover:bg-[#FFF8DB] px-2.5 py-1 text-[11px] font-bold text-[#4A3F2B] disabled:opacity-40 cursor-pointer"
                              >
                                <Copy size={12} />
                                <span>Clone</span>
                              </button>
                              <button
                                type="button"
                                disabled={rows.length <= 1}
                                onClick={() => removeRow(row.id)}
                                title="Remove product row"
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 disabled:opacity-40 cursor-pointer"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          {/* Row Grid: Photos + Core Fields */}
                          <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr] gap-4">
                            {/* Photos Box */}
                            <div className="space-y-2">
                              <div className="grid grid-cols-2 gap-1.5">
                                {row.images.map((img, iIdx) => (
                                  <div
                                    key={iIdx}
                                    className="relative aspect-square overflow-hidden rounded-xl border border-[#EAD296] bg-[#FFF9EB]"
                                  >
                                    <img src={img} alt="" className="h-full w-full object-cover" />
                                    {iIdx === 0 && (
                                      <span className="absolute bottom-1 left-1 rounded bg-[#14120F]/85 px-1.5 py-0.5 text-[9px] font-black text-[#FCE08A]">
                                        COVER
                                      </span>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateRow(row.id, {
                                          images: row.images.filter((_, k) => k !== iIdx),
                                        })
                                      }
                                      className="absolute top-1 right-1 rounded-full bg-black/70 p-0.5 text-white hover:bg-rose-600 cursor-pointer"
                                    >
                                      <X size={11} />
                                    </button>
                                  </div>
                                ))}

                                {row.images.length < 4 && (
                                  <label className="flex aspect-square flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed border-[#DFBE6F] bg-[#FFFDF8] hover:border-[#F03A46] text-[#7A6847] hover:text-[#F03A46] cursor-pointer transition">
                                    <Plus size={18} />
                                    <span className="text-[10px] font-bold mt-0.5">
                                      {row.images.length === 0 ? "Add Photo*" : "Extra Pic"}
                                    </span>
                                    <input
                                      type="file"
                                      multiple
                                      accept="image/*"
                                      onChange={(e) => handleRowImageAdd(row.id, e)}
                                      className="hidden"
                                    />
                                  </label>
                                )}
                              </div>
                            </div>

                            {/* Core Editable Fields */}
                            <div className="space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                                <div className="sm:col-span-2">
                                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                                    Product Title *
                                  </label>
                                  <input
                                    type="text"
                                    placeholder="e.g. Urban Graphic Oversized Tee - Jet Black"
                                    value={row.name}
                                    onChange={(e) => updateRow(row.id, { name: e.target.value })}
                                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F] outline-none focus:border-[#F03A46]"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                                    Color *
                                  </label>
                                  <input
                                    type="text"
                                    list={`colors-${row.id}`}
                                    value={row.color}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const preset = COLOR_PRESETS.find(
                                        (c) => c.name.toLowerCase() === val.toLowerCase()
                                      );
                                      updateRow(row.id, {
                                        color: val,
                                        color_hex: preset?.hex || row.color_hex,
                                      });
                                    }}
                                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-bold text-[#14120F] outline-none focus:border-[#F03A46]"
                                  />
                                  <datalist id={`colors-${row.id}`}>
                                    {COLOR_PRESETS.map((c) => (
                                      <option key={c.name} value={c.name} />
                                    ))}
                                  </datalist>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                                    SKU Code
                                  </label>
                                  <input
                                    type="text"
                                    value={row.sku}
                                    onChange={(e) => updateRow(row.id, { sku: e.target.value })}
                                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-mono font-bold text-[#14120F] outline-none focus:border-[#F03A46]"
                                  />
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                                    Selling Price (₹) *
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    value={row.price}
                                    onChange={(e) => updateRow(row.id, { price: e.target.value })}
                                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-black text-[#14120F] outline-none focus:border-[#F03A46]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1">
                                    MRP (₹) *
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    value={row.mrp}
                                    onChange={(e) => updateRow(row.id, { mrp: e.target.value })}
                                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-black text-[#14120F] outline-none focus:border-[#F03A46]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-extrabold uppercase text-[#5C4E35] mb-1 flex items-center gap-1">
                                    <Video size={11} className="text-[#F03A46]" />
                                    <span>Video Proof Link (Optional)</span>
                                  </label>
                                  <input
                                    type="url"
                                    placeholder="Instagram / FB / YT Reel URL"
                                    value={row.video_proof_url || ""}
                                    onChange={(e) =>
                                      updateRow(row.id, { video_proof_url: e.target.value })
                                    }
                                    className="w-full rounded-xl border border-[#EAD296] bg-[#FFFDF8] px-3 py-2 text-xs font-semibold text-[#14120F] outline-none focus:border-[#F03A46]"
                                  />
                                  {videoCheck && (
                                    <p
                                      className={`mt-0.5 text-[10px] font-bold ${
                                        videoCheck.valid ? "text-emerald-700" : "text-rose-600"
                                      }`}
                                    >
                                      {videoCheck.valid
                                        ? `✓ ${videoCheck.platformLabel}`
                                        : videoCheck.error}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {/* Expandable Per-Size Stock & Description Override */}
                              <div className="pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedStockRowId(isExpanded ? null : row.id)
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#9A6503] hover:text-[#F03A46] cursor-pointer"
                                >
                                  {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                                  <span>
                                    {isExpanded
                                      ? "Hide Per-Size Stock & Custom Description"
                                      : `Customize Per-Size Stock (currently ${template.default_stock_per_size}/size) or Description`}
                                  </span>
                                </button>

                                {isExpanded && (
                                  <div className="mt-2.5 rounded-2xl border border-[#F0E2BE] bg-[#FFFDF8] p-3 space-y-2.5">
                                    <div className="flex flex-wrap gap-2">
                                      {template.selected_sizes.map((sz) => (
                                        <div key={sz} className="flex items-center gap-1.5 rounded-lg border border-[#EAD296] bg-white px-2 py-1">
                                          <span className="text-[10px] font-black text-[#14120F]">
                                            {sz}:
                                          </span>
                                          <input
                                            type="number"
                                            min="0"
                                            value={
                                              row.size_stocks?.[sz] ?? template.default_stock_per_size
                                            }
                                            onChange={(e) =>
                                              updateRow(row.id, {
                                                size_stocks: {
                                                  ...(row.size_stocks || {}),
                                                  [sz]: e.target.value,
                                                },
                                              })
                                            }
                                            className="w-14 text-xs font-bold text-[#14120F] outline-none"
                                          />
                                        </div>
                                      ))}
                                    </div>
                                    <input
                                      type="text"
                                      placeholder="Custom product description (leave blank to inherit shared template)"
                                      value={row.description}
                                      onChange={(e) =>
                                        updateRow(row.id, { description: e.target.value })
                                      }
                                      className="w-full rounded-xl border border-[#EAD296] bg-white px-3 py-1.5 text-xs font-semibold text-[#14120F]"
                                    />
                                  </div>
                                )}
                              </div>

                              {rowErrs.length > 0 && (
                                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-700 flex items-center gap-1.5">
                                  <AlertCircle size={13} className="shrink-0" />
                                  <span>{rowErrs.join(" • ")}</span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================= STEP 3: REVIEW & PUBLISH ================= */}
          {step === 3 && (
            <div className="space-y-5">
              {publishSummary ? (
                <div className="rounded-3xl border-[1.5px] border-[#DFBE6F] bg-white p-6 space-y-5 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 ${
                          publishSummary.failedCount === 0
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                            : "border-amber-300 bg-amber-50 text-amber-700"
                        }`}
                      >
                        <CheckCircle2 size={28} />
                      </div>
                      <div>
                        <h3 className="text-lg font-black text-[#14120F]">
                          {publishSummary.failedCount === 0
                            ? `All ${publishSummary.createdCount} Products Published Live!`
                            : `Published ${publishSummary.createdCount} of ${publishSummary.total} Products`}
                        </h3>
                        <p className="text-xs font-semibold text-[#5C4E35]">
                          Batch ID: <span className="font-mono">{publishSummary.batchId}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {publishSummary.failedCount > 0 && (
                        <button
                          type="button"
                          onClick={handleRetryFailed}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 px-4 py-2 text-xs font-black text-rose-700 cursor-pointer"
                        >
                          <RefreshCw size={14} />
                          <span>Retry Failed ({publishSummary.failedCount})</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl bg-[#14120F] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#FCE08A] cursor-pointer"
                      >
                        Done &amp; View My Products
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-[#F0E2BE] rounded-2xl border border-[#EAD296] overflow-hidden">
                    {publishSummary.results.map((r) => (
                      <div
                        key={`${r.index}-${r.clientRowId}`}
                        className="flex items-center justify-between gap-3 bg-[#FFFDF8] px-4 py-2.5 text-xs"
                      >
                        <span className="font-bold text-[#14120F] truncate">
                          #{r.index + 1} • {r.name}
                        </span>
                        {r.success ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-black text-emerald-700 shrink-0">
                            <CheckCircle2 size={11} />
                            Live
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[10px] font-black text-rose-700 shrink-0">
                            <AlertCircle size={11} />
                            {r.error || "Failed"}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {/* Batch Overview KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-2xl border border-[#EAD296] bg-white p-4">
                      <span className="text-[10px] font-extrabold uppercase text-[#7A6847]">
                        Total Products
                      </span>
                      <p className="text-2xl font-black text-[#14120F] mt-0.5">{rows.length}</p>
                    </div>
                    <div className="rounded-2xl border border-[#EAD296] bg-white p-4">
                      <span className="text-[10px] font-extrabold uppercase text-[#7A6847]">
                        Size Variants
                      </span>
                      <p className="text-2xl font-black text-[#14120F] mt-0.5">
                        {totalVariantsCount}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#EAD296] bg-white p-4">
                      <span className="text-[10px] font-extrabold uppercase text-[#7A6847]">
                        Category
                      </span>
                      <p className="text-xs font-black text-[#14120F] mt-1 truncate">
                        {currentMainCat?.name || "—"}
                        {template.subcategory_name ? ` → ${template.subcategory_name}` : ""}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#EAD296] bg-white p-4">
                      <span className="text-[10px] font-extrabold uppercase text-[#7A6847]">
                        Shared Sizes
                      </span>
                      <p className="text-xs font-black text-[#14120F] mt-1 truncate">
                        {template.selected_sizes.join(", ") || "None"}
                      </p>
                    </div>
                  </div>

                  {validation.templateErrors.length > 0 && (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-bold text-rose-700 space-y-1">
                      {validation.templateErrors.map((e, i) => (
                        <p key={i}>• {e}</p>
                      ))}
                    </div>
                  )}

                  {/* Per-Row Validation Table */}
                  <div className="rounded-3xl border border-[#EAD296] bg-white overflow-hidden">
                    <div className="bg-[#FFF8DB] px-5 py-3 text-xs font-black uppercase text-[#5C4E35] flex items-center justify-between">
                      <span>Pre-Publish Checklist</span>
                      <span>
                        {rows.length - Object.keys(validation.rowErrors).length}/{rows.length} Ready
                      </span>
                    </div>
                    <div className="divide-y divide-[#F0E2BE]">
                      {rows.map((r, idx) => {
                        const errs = validation.rowErrors[r.id] || [];
                        return (
                          <div
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-[#EAD296] bg-[#FFF9EB] flex items-center justify-center">
                                {r.images[0] ? (
                                  <img
                                    src={r.images[0]}
                                    alt=""
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Sparkles size={16} className="text-[#9A6503]" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-black text-[#14120F] truncate">
                                  #{idx + 1} {r.name.trim() || "(Untitled Product)"}
                                </p>
                                <p className="text-[11px] font-semibold text-[#6E5C3D]">
                                  ₹{r.price || template.default_price} (MRP ₹
                                  {r.mrp || template.default_mrp}) • {r.color} •{" "}
                                  {r.images.length} photo(s) • SKU: {r.sku}
                                </p>
                              </div>
                            </div>

                            {errs.length === 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-black text-emerald-700">
                                <CheckCircle2 size={12} />
                                Ready
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setStep(2)}
                                className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[10px] font-black text-rose-700 hover:bg-rose-100 cursor-pointer"
                              >
                                <AlertCircle size={12} />
                                <span>{errs[0]} (Fix)</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {publishing && (
                    <div className="rounded-2xl border border-[#DFBE6F] bg-[#FFF8DB] p-4 flex items-center gap-3">
                      <Loader2 size={18} className="animate-spin text-[#F03A46]" />
                      <span className="text-xs font-black text-[#14120F]">
                        {publishProgressText || "Publishing batch..."}
                      </span>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Controls */}
        {!publishSummary && (
          <div className="flex items-center justify-between gap-3 border-t border-[#EAD296] bg-white px-5 sm:px-7 py-4">
            <button
              type="button"
              disabled={publishing}
              onClick={() => {
                if (step === 1) onClose();
                else {
                  setStep((s) => (s === 3 ? 2 : 1));
                  bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[#EAD296] bg-[#FFFDF8] hover:border-[#C68A12] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#4A3F2B] disabled:opacity-40 cursor-pointer transition"
            >
              <ChevronLeft size={15} />
              <span>{step === 1 ? "Cancel" : "Back"}</span>
            </button>

            <div className="flex items-center gap-2.5">
              {step === 1 && (
                <button
                  type="button"
                  disabled={!template.category_id || template.selected_sizes.length === 0}
                  onClick={() => {
                    setStep(2);
                    bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-md disabled:opacity-40 cursor-pointer transition"
                >
                  <span>Next: Add Products</span>
                  <ChevronRight size={15} />
                </button>
              )}

              {step === 2 && (
                <button
                  type="button"
                  disabled={rows.length === 0}
                  onClick={() => {
                    setStep(3);
                    bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-md disabled:opacity-40 cursor-pointer transition"
                >
                  <span>Review {rows.length} Product{rows.length === 1 ? "" : "s"}</span>
                  <ChevronRight size={15} />
                </button>
              )}

              {step === 3 && (
                <button
                  type="button"
                  disabled={publishing || !validation.valid}
                  onClick={() => runPublishRows(rows)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] hover:brightness-105 px-7 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg disabled:opacity-40 cursor-pointer transition"
                >
                  {publishing ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Publishing...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} />
                      <span>Publish All {rows.length} Products</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
