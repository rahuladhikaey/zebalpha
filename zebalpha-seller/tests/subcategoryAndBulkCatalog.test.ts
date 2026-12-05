import test from "node:test";
import assert from "node:assert/strict";

import {
  canonicalizeSubcategoryKey,
  findDuplicateSubcategory,
  normalizeSubcategoryDisplayName,
} from "../src/shared/utils/subcategoryUniqueness";
import {
  MAX_BULK_CATALOG_ITEMS,
  buildBulkProductPayload,
  cleanTitleFromFilename,
  generateBulkCsvTemplate,
  parseBulkCsvText,
  validateBulkCatalogBatch,
  type BulkProductRowInput,
  type BulkSharedTemplate,
} from "../src/shared/utils/bulkCatalogBuilder";

test("TC-01: Duplicate subcategory variants under the same parent are caught reliably", () => {
  const siblings = [
    { id: "1", name: "T-Shirts", slug: "t-shirts", parent_id: "men" },
    { id: "2", name: "Kurtis", slug: "kurtis", parent_id: "women" },
    { id: "3", name: "Sarees", slug: "sarees", parent_id: "women" },
    { id: "4", name: "Casual Shirts", slug: "casual-shirts", parent_id: "men" },
  ];

  for (const variant of ["T-Shirts", "t shirt", "T-Shirt", "TSHIRTS", "t_shirt", "  t  shirts "]) {
    const match = findDuplicateSubcategory(variant, siblings);
    assert.equal(match?.id, "1", `Expected "${variant}" to collide with "T-Shirts"`);
  }

  assert.equal(findDuplicateSubcategory("Kurti", siblings)?.id, "2");
  assert.equal(findDuplicateSubcategory("Sari", siblings)?.id, "3");
  assert.equal(normalizeSubcategoryDisplayName("  Linen   Shirts  "), "Linen Shirts");
});

test("TC-02: Distinct subcategories under the same parent do NOT false-collide", () => {
  const siblings = [
    { id: "1", name: "T-Shirts", slug: "t-shirts", parent_id: "men" },
    { id: "2", name: "Shirts", slug: "shirts", parent_id: "men" },
  ];

  assert.equal(findDuplicateSubcategory("Polo T-Shirts", siblings), null);
  assert.equal(findDuplicateSubcategory("Oversized T-Shirts", siblings), null);
  assert.equal(findDuplicateSubcategory("Linen Shirts", siblings), null);
  assert.equal(canonicalizeSubcategoryKey("Polo T-Shirts"), "polotshirt");
  assert.equal(canonicalizeSubcategoryKey("Shirts"), "shirt");
});

const SAMPLE_TEMPLATE: BulkSharedTemplate = {
  category_id: "11111111-1111-4111-8111-111111111111",
  subcategory_id: "22222222-2222-4222-8222-222222222222",
  subcategory_name: "T-Shirts",
  brand: "Urban Studio",
  collection: "T-Shirt",
  selected_sizes: ["S", "M", "L", "XL"],
  default_price: "499",
  default_mrp: "999",
  default_stock_per_size: "15",
  measurement_unit: "inches",
  is_measurements_enabled: true,
  size_measurements: [
    { size: "S", chest: "38", length: "27", shoulder: "17", sleeve: "8" },
    { size: "M", chest: "40", length: "28", shoulder: "18", sleeve: "8.5" },
    { size: "L", chest: "42", length: "29", shoulder: "19", sleeve: "9" },
    { size: "XL", chest: "44", length: "30", shoulder: "20", sleeve: "9.5" },
  ],
  fabric: "240 GSM Cotton",
  fit_type: "Oversized",
  pattern: "Graphic Print",
  sleeve_type: "Drop Shoulder",
  neck_type: "Round Neck",
  care_instructions: "Machine Wash Cold",
  target_gender: "Men",
  weight_grams: "280",
  package_length: "30",
  package_width: "24",
  package_height: "2.5",
  country_of_origin: "India",
  manufacturer_name: "Urban Studio",
  manufacturer_address: "Kolkata",
  manufacturer_pincode: "700001",
  shared_description: "Heavyweight cotton graphic tee",
};

test("TC-03: buildBulkProductPayload builds shared sizes, stock sum, and size_chart cleanly", () => {
  const row: BulkProductRowInput = {
    id: "r1",
    name: "Street Art Graphic Tee - Jet Black",
    color: "Black",
    color_hex: "#18181B",
    price: "549",
    mrp: "1099",
    sku: "URB-01",
    description: "",
    images: ["https://res.cloudinary.com/demo/image/upload/v1/tee1.webp"],
    size_stocks: { L: "30" },
  };

  const payload = buildBulkProductPayload(SAMPLE_TEMPLATE, row, "ZEB_BULK_TEST", undefined, 0);
  assert.equal(payload.packages.length, 4);
  assert.equal(payload.stock, 15 + 15 + 30 + 15);
  assert.equal(payload.price, 549);
  assert.equal(payload.mrp, 1099);
  assert.equal(payload.description, "Heavyweight cotton graphic tee");
  assert.equal(payload.specifications.catalog_batch_id, "ZEB_BULK_TEST");
  assert.equal(payload.specifications.subcategory_name, "T-Shirts");
  assert.deepEqual(payload.specifications.selected_sizes, ["S", "M", "L", "XL"]);
  assert.equal(payload.specifications.size_chart.rows.length, 4);
  assert.equal(payload.packages[2].sku, "URB-01-L");
});

test("TC-04: validateBulkCatalogBatch catches invalid rows, missing photos, bad MRP & >20 items", () => {
  const badRows: BulkProductRowInput[] = [
    {
      id: "bad1",
      name: "Ab",
      color: "Black",
      price: "500",
      mrp: "300",
      sku: "SKU1",
      description: "",
      images: [],
    },
  ];

  const check = validateBulkCatalogBatch(SAMPLE_TEMPLATE, badRows);
  assert.equal(check.valid, false);
  assert.ok((check.rowErrors["bad1"] || []).length >= 3);

  const tooMany = Array.from({ length: MAX_BULK_CATALOG_ITEMS + 1 }, (_, i) => ({
    id: `m-${i}`,
    name: `Design Tee ${i + 1}`,
    color: "Black",
    price: "499",
    mrp: "999",
    sku: `SKU-${i}`,
    description: "",
    images: ["https://res.cloudinary.com/demo/image/upload/v1/t.webp"],
  }));
  const overLimit = validateBulkCatalogBatch(SAMPLE_TEMPLATE, tooMany);
  assert.equal(overLimit.valid, false);
  assert.ok(overLimit.templateErrors.some((e) => e.includes(String(MAX_BULK_CATALOG_ITEMS))));
});

test("TC-05: CSV template generator and RFC-4180 parser round-trip quoted commas cleanly", () => {
  const csv = generateBulkCsvTemplate("599", "1199", "25");
  const parsed = parseBulkCsvText(csv, {
    defaultPrice: "599",
    defaultMrp: "1199",
    defaultStock: "25",
    selectedSizes: ["S", "M", "L"],
  });

  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].name, "Oversized Graphic Cotton T-Shirt - Jet Black");
  assert.equal(parsed.rows[0].description, "240 GSM bio-washed cotton, relaxed drop-shoulder fit");
  assert.equal(parsed.rows[0].price, "599");
  assert.equal(parsed.rows[0].size_stocks?.M, "25");
  assert.equal(cleanTitleFromFilename("black_oversized-tee_01.webp"), "Black Oversized Tee 01");
});
