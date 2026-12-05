import test from "node:test";
import assert from "node:assert/strict";

import {
  buildMobileMatchVariants,
  deriveStoreSlug,
  mapPostgresUniqueViolationToConflict,
  normalizeIndianMobile,
  normalizeSellerEmail,
  normalizeSellerTaxId,
  normalizeStoreName,
  validateStoreNameAndSlug,
} from "../src/shared/utils/sellerIdentityUniqueness";

test("TC-01: Store Name variants collapse to identical canonical slug", () => {
  const variants = ["Ab Store", "ab  store", "ab-store", "AB_STORE", "  ab.store  "];
  const slugs = variants.map((v) => deriveStoreSlug(v));
  for (const slug of slugs) {
    assert.equal(slug, "ab-store");
  }
  assert.equal(normalizeStoreName("  Ab   Store  "), "Ab Store");
});

test("TC-02: Reserved ZebAlpha brand names and system slugs are blocked", () => {
  const reservedInputs = [
    "ZebAlpha",
    "ZebAlpha Official",
    "Official ZebAlpha",
    "ZebQuick",
    "Official",
    "Admin",
    "SuperAdmin",
    "Support",
    "Store",
    "Shop",
    "API",
    "Login",
    "Signup",
    "Register",
  ];

  for (const name of reservedInputs) {
    const res = validateStoreNameAndSlug(name);
    assert.equal(res.valid, false, `Expected "${name}" to be rejected`);
    assert.ok(res.error && res.error.length > 0);
  }
});

test("TC-03: Valid unique store names pass and produce clean Store Link slugs", () => {
  const r1 = validateStoreNameAndSlug("Urban Threads Studio");
  assert.equal(r1.valid, true);
  assert.equal(r1.displayName, "Urban Threads Studio");
  assert.equal(r1.slug, "urban-threads-studio");

  const r2 = validateStoreNameAndSlug("Riya's Saree Hub");
  assert.equal(r2.valid, true);
  assert.equal(r2.slug, "riya-s-saree-hub");
});

test("TC-04: Too-short or oversized store names are rejected cleanly", () => {
  assert.equal(validateStoreNameAndSlug("AB").valid, false);
  assert.equal(validateStoreNameAndSlug("!!").valid, false);
  assert.equal(validateStoreNameAndSlug("A".repeat(41)).valid, false);
});

test("TC-05: Indian mobile normalization handles +91/91/0 prefixes and builds query variants", () => {
  for (const input of ["9876543210", "+91 98765-43210", "919876543210", "09876543210"]) {
    const res = normalizeIndianMobile(input);
    assert.equal(res.valid, true, `Expected "${input}" to be valid`);
    assert.equal(res.digits10, "9876543210");
  }

  assert.equal(normalizeIndianMobile("1234567890").valid, false);
  assert.equal(normalizeIndianMobile("98765").valid, false);

  const variants = buildMobileMatchVariants("9876543210");
  assert.deepEqual(variants, ["9876543210", "+919876543210", "919876543210", "09876543210"]);
});

test("TC-06: Email, Tax ID normalization and 23505 DB violation mapping work accurately", () => {
  assert.equal(normalizeSellerEmail("  Seller@Example.COM "), "seller@example.com");
  assert.equal(normalizeSellerTaxId(" 19 aabcu 9603 r1zm "), "19AABCU9603R1ZM");

  assert.equal(
    mapPostgresUniqueViolationToConflict({ code: "23505", constraint: "idx_sellers_email_lower_unique" })?.field,
    "email"
  );
  assert.equal(
    mapPostgresUniqueViolationToConflict({ code: "23505", constraint: "idx_sellers_mobile_digits10_unique" })?.field,
    "mobile"
  );
  assert.equal(
    mapPostgresUniqueViolationToConflict({ code: "23505", constraint: "idx_sellers_gstin_upper_unique" })?.field,
    "taxId"
  );
  assert.equal(
    mapPostgresUniqueViolationToConflict({ code: "23505", constraint: "idx_sellers_store_slug_lower" })?.field,
    "storeName"
  );
  assert.equal(
    mapPostgresUniqueViolationToConflict({ code: "23505", constraint: "idx_sellers_business_name_slug_unique" })?.field,
    "storeName"
  );
  assert.equal(mapPostgresUniqueViolationToConflict({ code: "42P01", message: "other error" }), null);
});
