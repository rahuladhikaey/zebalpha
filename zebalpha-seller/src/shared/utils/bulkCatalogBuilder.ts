/**
 * ZebAlpha Bulk Catalog Builder, Validator & RFC-4180 CSV Utilities.
 *
 * Pure, zero-dependency helper shared by:
 * - BulkCatalogUploadModal.tsx (Step 1 Shared Template -> Step 2 Multi-Product Grid & CSV -> Step 3 Publish)
 * - POST /api/products/bulk
 * - Unit tests
 *
 * Produces the EXACT same `packages` + `specifications` + `size_chart` schema as
 * single-product CatalogUploadWizardModal so storefront PDP, size selector, size chart,
 * inventory, quality score, and orders work seamlessly.
 */

import { validateProductVideoUrl } from "./socialVideoUtils";

export const MAX_BULK_CATALOG_ITEMS = 20;

export interface BulkSizeMeasurementRow {
  size: string;
  chest?: string;
  length?: string;
  shoulder?: string;
  sleeve?: string;
  waist?: string;
}

export interface BulkSharedTemplate {
  category_id: string;
  subcategory_id: string;
  subcategory_name: string;
  brand: string;
  collection: string;
  selected_sizes: string[];
  default_price: string;
  default_mrp: string;
  default_defective_price?: string;
  default_stock_per_size: string;
  measurement_unit: "inches" | "cm";
  is_measurements_enabled: boolean;
  size_measurements: BulkSizeMeasurementRow[];
  fabric: string;
  fit_type: string;
  pattern: string;
  sleeve_type: string;
  neck_type: string;
  care_instructions: string;
  target_gender: string;
  weight_grams: string;
  package_length: string;
  package_width: string;
  package_height: string;
  country_of_origin: string;
  manufacturer_name: string;
  manufacturer_address: string;
  manufacturer_pincode: string;
  shared_description: string;
}

export interface BulkProductRowInput {
  id: string;
  name: string;
  color: string;
  color_hex?: string;
  price: string;
  mrp: string;
  defective_returns_price?: string;
  sku: string;
  style_code?: string;
  description: string;
  video_proof_url?: string;
  images: string[];
  /** Optional per-size stock overrides; omitted sizes inherit template.default_stock_per_size */
  size_stocks?: Record<string, string>;
}

export interface BulkSellerOrigin {
  name?: string;
  address?: string;
  pincode?: string;
}

export interface BulkBatchValidationResult {
  valid: boolean;
  templateErrors: string[];
  rowErrors: Record<string, string[]>;
}

export interface BuiltBulkProductPayload {
  clientRowId: string;
  name: string;
  description: string;
  price: number;
  mrp: number;
  category_id: string;
  image_url: string;
  images: string[];
  video_proof_url?: string;
  brand: string;
  stock: number;
  low_stock_limit: number;
  sku: string;
  collection: string;
  specifications: Record<string, any>;
  packages: Array<Record<string, any>>;
}

export function createAutoSku(
  prefixSource: string,
  index: number,
  batchCode?: string
): string {
  const cleanPrefix =
    String(prefixSource || "ZEB")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "")
      .slice(0, 5) || "ZEB";
  const tag = (batchCode || Date.now().toString(36).slice(-4)).toUpperCase();
  const num = String(index + 1).padStart(2, "0");
  return `${cleanPrefix}-${tag}-${num}`;
}

export function cleanTitleFromFilename(filename: string): string {
  return String(filename || "")
    .replace(/\.[^.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 120);
}

/**
 * Merges Shared Catalog Template + single row differences into a DB-ready product payload.
 */
export function buildBulkProductPayload(
  template: BulkSharedTemplate,
  row: BulkProductRowInput,
  batchId: string,
  sellerOrigin?: BulkSellerOrigin,
  rowIndex = 0
): BuiltBulkProductPayload {
  const price = parseFloat(row.price || template.default_price) || 0;
  const rawMrp = parseFloat(row.mrp || template.default_mrp) || price;
  const mrp = rawMrp >= price ? rawMrp : price;
  const defectivePrice = String(
    row.defective_returns_price || template.default_defective_price || ""
  ).trim();
  const defaultStock = Math.max(0, parseInt(template.default_stock_per_size || "20", 10) || 0);

  const cleanImages = (row.images || []).filter((u) => typeof u === "string" && u.trim().length > 0);
  const coverImage = cleanImages[0] || "";
  const cleanColor = (row.color || "Standard").trim() || "Standard";
  const cleanSku =
    (row.sku || "").trim() ||
    createAutoSku(template.subcategory_name || row.name, rowIndex, batchId.slice(-4));

  const sizesToBuild =
    Array.isArray(template.selected_sizes) && template.selected_sizes.length > 0
      ? template.selected_sizes
      : ["Free Size"];

  const packages = sizesToBuild.map((size, idx) => {
    const rawSizeStock = row.size_stocks?.[size];
    const sizeStock =
      rawSizeStock !== undefined && String(rawSizeStock).trim() !== ""
        ? Math.max(0, parseInt(String(rawSizeStock), 10) || 0)
        : defaultStock;

    return {
      id: `${cleanSku}-${size.replace(/[^a-zA-Z0-9]+/g, "")}-${idx + 1}`,
      name: size,
      size,
      color: cleanColor,
      ...(row.color_hex ? { color_hex: row.color_hex } : {}),
      price,
      mrp,
      ...(defectivePrice ? { defective_returns_price: parseFloat(defectivePrice) || 0 } : {}),
      stock: sizeStock,
      sku: `${cleanSku}-${size.replace(/[^a-zA-Z0-9]+/g, "").toUpperCase()}`,
      image_url: coverImage,
      gallery: cleanImages,
      isBestSeller: idx === 0,
    };
  });

  const totalStock = packages.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);

  const subcatText = `${template.subcategory_name || ""} ${row.name || ""}`.toLowerCase();
  const isFootwear =
    /\b(footwear|shoes?|sneakers?|crocs?|clogs?|sandals?|slippers?|slides?|chappal|loafers?|boots?|flip[\s-]?flops?)\b/i.test(
      subcatText
    );
  const isBottomwear =
    /\b(jeans?|pants?|trousers?|cargos?|shorts?|joggers?|trackpants?|leggings?|palazzo)\b/i.test(
      subcatText
    );

  const pkgL = parseFloat(template.package_length || "30") || 30;
  const pkgW = parseFloat(template.package_width || "24") || 24;
  const pkgH = parseFloat(template.package_height || "2.5") || 2.5;
  const volWeight = Math.round(((pkgL * pkgW * pkgH) / 5000) * 1000);
  const actualWeight = parseFloat(template.weight_grams || "300") || 300;
  const billableWeight = Math.max(actualWeight, volWeight);

  const manufName = (template.manufacturer_name || sellerOrigin?.name || "").trim();
  const manufAddr = (template.manufacturer_address || sellerOrigin?.address || "").trim();
  const manufPin = (template.manufacturer_pincode || sellerOrigin?.pincode || "").trim();

  const rawVideo = String(row.video_proof_url || "").trim();
  const videoCheck = rawVideo ? validateProductVideoUrl(rawVideo) : null;
  const normalizedVideoUrl = videoCheck?.valid ? videoCheck.normalizedUrl : "";

  const specs: Record<string, any> = {
    category_id: template.category_id || "",
    subcategory_id: template.subcategory_id || "",
    subcategory_name: template.subcategory_name || "",
    subcategory: template.subcategory_name || "",
    selected_sizes: sizesToBuild,
    catalog_batch_id: batchId,
    upload_mode: "bulk_catalog",
    pattern: template.pattern || "Solid / Plain",
    target_gender: template.target_gender || "Unisex",
    weight_grams: String(actualWeight),
    country_of_origin: template.country_of_origin || "India",
    manufacturer_name: manufName,
    manufacturer_address: manufAddr,
    manufacturer_pincode: manufPin,
    packer_name: manufName,
    packer_address: manufAddr,
    packer_pincode: manufPin,
    style_code: (row.style_code || cleanSku).trim(),
    defective_returns_price: defectivePrice,
    package_dimensions: {
      length: pkgL,
      width: pkgW,
      height: pkgH,
      unit: "cm",
    },
    package_length: String(pkgL),
    package_width: String(pkgW),
    package_height: String(pkgH),
    volumetric_weight: String(volWeight),
    billable_weight: String(billableWeight),
    collection: (template.collection || "").trim(),
    video_proof_url: normalizedVideoUrl,
    color: cleanColor,
    tier: "STANDARD",
  };

  if (isFootwear) {
    specs.care_instructions =
      template.care_instructions && !template.care_instructions.toLowerCase().includes("machine wash")
        ? template.care_instructions
        : "Wipe with a clean, dry cloth";
  } else if (isBottomwear) {
    specs.fabric = template.fabric || "100% Pure Cotton";
    specs.fit_type = template.fit_type || "Regular Fit";
    specs.care_instructions = template.care_instructions || "Machine Wash Cold";
  } else {
    specs.fabric = template.fabric || "100% Pure Cotton";
    specs.fit_type = template.fit_type || "Regular Fit";
    specs.sleeve_type = template.sleeve_type || "Short Sleeve";
    specs.neck_type = template.neck_type || "Round Neck";
    specs.care_instructions = template.care_instructions || "Machine Wash Cold";
  }

  // Attach size_chart in exact alias format expected by ZebAlpha customer storefront
  if (
    template.is_measurements_enabled &&
    Array.isArray(template.size_measurements) &&
    template.size_measurements.length > 0
  ) {
    const colDefs = [
      { key: "chest", label: "Chest" },
      { key: "length", label: "Length" },
      { key: "shoulder", label: "Shoulder" },
      { key: "sleeve", label: "Sleeve" },
      { key: "waist", label: "Waist" },
    ] as const;

    const activeCols = colDefs
      .filter((col) =>
        template.size_measurements.some(
          (r) => r[col.key] !== undefined && String(r[col.key]).trim() !== ""
        )
      )
      .map((c) => c.label);

    if (activeCols.length > 0) {
      specs.size_chart = {
        unit: template.measurement_unit || "inches",
        columns: activeCols,
        rows: template.size_measurements.map((r) => ({
          size: r.size,
          chest: r.chest || "",
          bust_chest: r.chest || "",
          Chest: r.chest || "",
          length: r.length || "",
          Length: r.length || "",
          shoulder: r.shoulder || "",
          Shoulder: r.shoulder || "",
          sleeve: r.sleeve || "",
          sleeve_length: r.sleeve || "",
          Sleeve: r.sleeve || "",
          waist: r.waist || "",
          Waist: r.waist || "",
        })),
      };
    }
  }

  const resolvedCategoryId = template.subcategory_id || template.category_id;
  const finalDescription = (row.description || template.shared_description || "").trim();

  return {
    clientRowId: row.id,
    name: row.name.trim(),
    description: finalDescription,
    price,
    mrp,
    category_id: resolvedCategoryId,
    image_url: coverImage,
    images: cleanImages,
    ...(normalizedVideoUrl ? { video_proof_url: normalizedVideoUrl } : {}),
    brand: (template.brand || "ZEBALPHA").trim() || "ZEBALPHA",
    stock: totalStock,
    low_stock_limit: 5,
    sku: cleanSku,
    collection: (template.collection || "").trim(),
    specifications: specs,
    packages,
  };
}

/**
 * Validates the shared catalog template and every product row before publishing.
 */
export function validateBulkCatalogBatch(
  template: BulkSharedTemplate,
  rows: BulkProductRowInput[]
): BulkBatchValidationResult {
  const templateErrors: string[] = [];
  const rowErrors: Record<string, string[]> = {};

  if (!template.category_id) {
    templateErrors.push("Please select a Main Category in Step 1.");
  }
  if (!Array.isArray(template.selected_sizes) || template.selected_sizes.length === 0) {
    templateErrors.push("Please select at least one shared Size (or Free Size) in Step 1.");
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    templateErrors.push("Please add at least 1 product row in Step 2.");
  } else if (rows.length > MAX_BULK_CATALOG_ITEMS) {
    templateErrors.push(`Maximum ${MAX_BULK_CATALOG_ITEMS} products are allowed per bulk upload batch.`);
  }

  for (const row of rows || []) {
    const errs: string[] = [];
    const cleanName = String(row.name || "").trim();
    if (cleanName.length < 3) {
      errs.push("Product title must be at least 3 characters.");
    }
    const validImages = (row.images || []).filter((u) => typeof u === "string" && u.trim().length > 0);
    if (validImages.length === 0) {
      errs.push("Upload at least 1 product photo.");
    }
    const price = parseFloat(row.price || template.default_price);
    const mrp = parseFloat(row.mrp || template.default_mrp || row.price || template.default_price);
    if (!Number.isFinite(price) || price <= 0) {
      errs.push("Selling price must be greater than ₹0.");
    }
    if (Number.isFinite(price) && Number.isFinite(mrp) && mrp < price) {
      errs.push("MRP cannot be lower than Selling Price.");
    }
    if (row.video_proof_url && row.video_proof_url.trim()) {
      const vCheck = validateProductVideoUrl(row.video_proof_url);
      if (!vCheck.valid) {
        errs.push(vCheck.error || "Invalid Video Proof link.");
      }
    }
    if (errs.length > 0) {
      rowErrors[row.id] = errs;
    }
  }

  return {
    valid: templateErrors.length === 0 && Object.keys(rowErrors).length === 0,
    templateErrors,
    rowErrors,
  };
}

/**
 * Generates an RFC-4180 CSV template for ZebAlpha Bulk Catalog Upload.
 */
export function generateBulkCsvTemplate(
  defaultPrice = "499",
  defaultMrp = "999",
  defaultStock = "20"
): string {
  const headers = [
    "Title",
    "Color",
    "Price",
    "MRP",
    "Stock_Per_Size",
    "SKU",
    "Description",
    "Image_URL_1",
    "Image_URL_2",
    "Video_Proof_URL",
  ];
  const sampleRows = [
    [
      "Oversized Graphic Cotton T-Shirt - Jet Black",
      "Black",
      defaultPrice,
      defaultMrp,
      defaultStock,
      "ZEB-TSH-01",
      "240 GSM bio-washed cotton, relaxed drop-shoulder fit",
      "",
      "",
      "",
    ],
    [
      "Oversized Graphic Cotton T-Shirt - Sage Olive",
      "Olive Green",
      defaultPrice,
      defaultMrp,
      defaultStock,
      "ZEB-TSH-02",
      "240 GSM bio-washed cotton, breathable everyday comfort",
      "",
      "",
      "",
    ],
  ];

  const escapeCsvCell = (val: string): string => {
    const str = String(val ?? "");
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  return [
    headers.join(","),
    ...sampleRows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\r\n");
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses an RFC-4180 CSV string into BulkProductRowInput records (capped at MAX_BULK_CATALOG_ITEMS).
 */
export function parseBulkCsvText(
  csvText: string,
  defaults: {
    defaultPrice: string;
    defaultMrp: string;
    defaultStock: string;
    selectedSizes: string[];
  }
): { rows: BulkProductRowInput[]; warnings: string[] } {
  const warnings: string[] = [];
  const rawLines = String(csvText || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    return {
      rows: [],
      warnings: ["CSV file must contain a header row and at least 1 product row."],
    };
  }

  const headerCells = parseCsvLine(rawLines[0]).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const colIdx = (candidates: string[]) =>
    headerCells.findIndex((h) => candidates.includes(h));

  const titleIdx = colIdx(["title", "product_title", "name", "product_name"]);
  const colorIdx = colIdx(["color", "colour"]);
  const priceIdx = colIdx(["price", "selling_price"]);
  const mrpIdx = colIdx(["mrp", "list_price"]);
  const stockIdx = colIdx(["stock_per_size", "stock", "qty", "quantity"]);
  const skuIdx = colIdx(["sku", "style_code"]);
  const descIdx = colIdx(["description", "desc"]);
  const img1Idx = colIdx(["image_url_1", "image_url", "image1", "image"]);
  const img2Idx = colIdx(["image_url_2", "image2"]);
  const videoIdx = colIdx(["video_proof_url", "video_url", "video"]);

  if (titleIdx === -1) {
    return {
      rows: [],
      warnings: ['CSV header is missing the required "Title" column. Please use the ZebAlpha CSV template.'],
    };
  }

  const rows: BulkProductRowInput[] = [];
  const dataLines = rawLines.slice(1);

  if (dataLines.length > MAX_BULK_CATALOG_ITEMS) {
    warnings.push(
      `Only the first ${MAX_BULK_CATALOG_ITEMS} rows were imported (maximum ${MAX_BULK_CATALOG_ITEMS} products per batch).`
    );
  }

  for (let i = 0; i < Math.min(dataLines.length, MAX_BULK_CATALOG_ITEMS); i++) {
    const cells = parseCsvLine(dataLines[i]);
    const title = (cells[titleIdx] || "").trim();
    if (!title) continue;

    const rowStockVal = stockIdx >= 0 ? (cells[stockIdx] || "").trim() : "";
    const sizeStocks: Record<string, string> = {};
    if (rowStockVal && defaults.selectedSizes.length > 0) {
      for (const sz of defaults.selectedSizes) {
        sizeStocks[sz] = rowStockVal;
      }
    }

    const images: string[] = [];
    if (img1Idx >= 0 && cells[img1Idx] && /^https?:\/\//i.test(cells[img1Idx])) {
      images.push(cells[img1Idx]);
    }
    if (img2Idx >= 0 && cells[img2Idx] && /^https?:\/\//i.test(cells[img2Idx])) {
      images.push(cells[img2Idx]);
    }

    rows.push({
      id: `csv-row-${Date.now()}-${i}`,
      name: title,
      color: (colorIdx >= 0 ? cells[colorIdx] : "") || "Standard",
      price: (priceIdx >= 0 ? cells[priceIdx] : "") || defaults.defaultPrice || "",
      mrp: (mrpIdx >= 0 ? cells[mrpIdx] : "") || defaults.defaultMrp || "",
      sku: (skuIdx >= 0 ? cells[skuIdx] : "") || "",
      description: (descIdx >= 0 ? cells[descIdx] : "") || "",
      video_proof_url: (videoIdx >= 0 ? cells[videoIdx] : "") || "",
      images,
      size_stocks: Object.keys(sizeStocks).length > 0 ? sizeStocks : undefined,
    });
  }

  return { rows, warnings };
}
