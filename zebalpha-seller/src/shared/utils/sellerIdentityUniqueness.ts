/**
 * ZebAlpha Strict 5-Field Seller Identity & Store Branding Normalization Utilities.
 *
 * Pure, zero-dependency helpers shared by:
 * - Client UI (/register, /dashboard/settings)
 * - Server APIs (/api/seller/check-identity, /api/otp, /api/auth/signup-verified, /api/seller/settings)
 * - Automated unit tests
 */

export const RESERVED_STORE_SLUGS: ReadonlySet<string> = new Set([
  "zebalpha",
  "zebquick",
  "official",
  "admin",
  "superadmin",
  "seller",
  "sellers",
  "support",
  "store",
  "stores",
  "shop",
  "api",
  "login",
  "signup",
  "register",
  "cart",
  "checkout",
  "products",
  "product",
  "go",
  "new-drops",
  "categories",
  "profile",
  "orders",
  "wishlist",
  "media",
  "help",
  "dashboard",
  "settings",
  "account",
  "auth",
  "verified",
  "zebalpha-official",
  "official-zebalpha",
  "zebalpha-store",
]);

export interface StoreNameValidationResult {
  valid: boolean;
  displayName: string;
  slug: string;
  error?: string;
}

export interface MobileNormalizationResult {
  valid: boolean;
  digits10: string;
  error?: string;
}

/**
 * Collapses repeated whitespace and trims edges for clean display storage.
 * e.g. "  Ab   Store  " -> "Ab Store"
 */
export function normalizeStoreName(raw: string | null | undefined): string {
  return String(raw || "")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Derives canonical URL-safe Store Slug for `zebalpha.shop/store/<slug>` & Shop QR.
 * Ensures "Ab Store", "ab  store", "ab-store", "AB_STORE", "ab.store" all resolve to "ab-store".
 */
export function deriveStoreSlug(raw: string | null | undefined): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Validates Store / Brand Name + canonical Store Slug against length bounds and reserved brand words.
 */
export function validateStoreNameAndSlug(raw: string | null | undefined): StoreNameValidationResult {
  const displayName = normalizeStoreName(raw);
  const slug = deriveStoreSlug(displayName);

  if (!displayName || slug.length < 3 || slug.length > 40) {
    return {
      valid: false,
      displayName,
      slug,
      error: "Store name must contain at least 3 letters or numbers (max 40 characters for your Store Link).",
    };
  }

  if (
    RESERVED_STORE_SLUGS.has(slug) ||
    slug === "zebalpha" ||
    slug.includes("zebalpha") ||
    slug.includes("zebquick")
  ) {
    return {
      valid: false,
      displayName,
      slug,
      error: "This store name uses a reserved ZebAlpha brand or system word. Please choose your own unique shop name.",
    };
  }

  return {
    valid: true,
    displayName,
    slug,
  };
}

/**
 * Normalizes an Indian mobile number (10 digits, optional +91/91/0 prefix) into canonical 10 digits.
 */
export function normalizeIndianMobile(raw: string | null | undefined): MobileNormalizationResult {
  let digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      digits10: digits,
      error: "Please enter a valid 10-digit Indian mobile number.",
    };
  }

  return {
    valid: true,
    digits10: digits,
  };
}

/**
 * Returns all common stored mobile format variants for exact DB `.in()` lookups.
 */
export function buildMobileMatchVariants(digits10: string): string[] {
  const clean = String(digits10 || "").replace(/\D/g, "").slice(-10);
  if (clean.length !== 10) return [];
  return Array.from(new Set([clean, `+91${clean}`, `91${clean}`, `0${clean}`]));
}

export function normalizeSellerEmail(raw: string | null | undefined): string {
  return String(raw || "").trim().toLowerCase();
}

export function normalizeSellerTaxId(raw: string | null | undefined): string {
  return String(raw || "").replace(/\s+/g, "").toUpperCase();
}

export function escapePostgrestLike(value: string): string {
  return String(value || "").replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export interface PostgresUniqueConflict {
  field: "storeName" | "email" | "mobile" | "taxId";
  code: string;
  message: string;
}

/**
 * Maps PostgreSQL unique violation error (23505) to a friendly field-level conflict without leaking PII.
 */
export function mapPostgresUniqueViolationToConflict(err: unknown): PostgresUniqueConflict | null {
  if (!err || typeof err !== "object") return null;
  const e = err as { code?: string; message?: string; details?: string; constraint?: string };
  const code = String(e.code || "");
  const haystack = `${e.constraint || ""} ${e.message || ""} ${e.details || ""}`.toLowerCase();

  if (code !== "23505" && !haystack.includes("duplicate key") && !haystack.includes("unique constraint")) {
    return null;
  }

  if (haystack.includes("store_slug") || haystack.includes("business_name") || haystack.includes("shop_name")) {
    return {
      field: "storeName",
      code: "DUPLICATE_STORE_NAME",
      message:
        "This Store Name / Store Link is already taken by another ZebAlpha seller. Every seller gets a unique Store Link & Shop QR — please choose a different store name.",
    };
  }

  if (haystack.includes("email")) {
    return {
      field: "email",
      code: "DUPLICATE_EMAIL",
      message: "An account with this email address already exists. Only one seller account is allowed per email.",
    };
  }

  if (haystack.includes("mobile") || haystack.includes("phone")) {
    return {
      field: "mobile",
      code: "DUPLICATE_MOBILE",
      message:
        "This mobile number is already registered with another ZebAlpha seller account. Only one seller account is allowed per mobile number.",
    };
  }

  if (haystack.includes("gstin") || haystack.includes("enrolment") || haystack.includes("enid")) {
    return {
      field: "taxId",
      code: "DUPLICATE_TAX_ID",
      message:
        "This GSTIN / Enrolment ID is already linked to another ZebAlpha seller account. Only one seller account is allowed per tax ID.",
    };
  }

  return {
    field: "storeName",
    code: "DUPLICATE_SELLER_IDENTITY",
    message:
      "A ZebAlpha seller account with one of these business details (Store Name, Email, Mobile, GSTIN, or ENID) already exists.",
  };
}
