import { supabaseServer } from "@/shared/utils/supabaseServer";
import { validateSellerTaxId, type SellerTaxIdType } from "@/shared/utils/indianGstCompliance";
import {
  buildMobileMatchVariants,
  deriveStoreSlug,
  escapePostgrestLike,
  mapPostgresUniqueViolationToConflict,
  normalizeIndianMobile,
  normalizeSellerEmail,
  normalizeSellerTaxId,
  normalizeStoreName,
  validateStoreNameAndSlug,
} from "@/shared/utils/sellerIdentityUniqueness";

export type SellerIdentityField = "storeName" | "email" | "mobile" | "taxId";

export interface SellerIdentityConflict {
  field: SellerIdentityField;
  code: string;
  message: string;
}

export interface SellerIdentityCheckInput {
  storeName?: string;
  email?: string;
  mobile?: string;
  taxId?: string;
  taxIdType?: SellerTaxIdType | "auto";
  excludeSellerId?: string | null;
  excludeUserId?: string | null;
  checkAuthUsers?: boolean;
}

export interface SellerIdentityCheckResult {
  ok: boolean;
  httpStatus: 200 | 400 | 409;
  conflicts: SellerIdentityConflict[];
  normalized: {
    storeName?: string;
    storeSlug?: string;
    email?: string;
    mobile?: string;
    taxId?: string;
    taxIdType?: SellerTaxIdType;
  };
}

export { mapPostgresUniqueViolationToConflict };

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isMissingColumnError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string };
  const code = String(e.code || "");
  const msg = String(e.message || "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    msg.includes("does not exist") ||
    msg.includes("could not find")
  );
}

function isSameSellerRow(
  row: { id?: unknown; user_id?: unknown } | null | undefined,
  excludeSellerId?: string | null,
  excludeUserId?: string | null
): boolean {
  if (!row) return false;
  const rowId = row.id ? String(row.id) : "";
  const rowUserId = row.user_id ? String(row.user_id) : "";
  if (excludeSellerId && (rowId === excludeSellerId || rowUserId === excludeSellerId)) {
    return true;
  }
  if (excludeUserId && (rowId === excludeUserId || rowUserId === excludeUserId)) {
    return true;
  }
  return false;
}

/**
 * Pagination-safe lookup across Supabase Auth users (avoids the 50-user default page cap).
 */
export async function emailExistsInAuthUsers(
  normalizedEmail: string,
  excludeUserId?: string | null
): Promise<boolean> {
  const target = normalizeSellerEmail(normalizedEmail);
  if (!target) return false;

  const perPage = 1000;
  const maxPages = 20;

  for (let page = 1; page <= maxPages; page++) {
    const { data, error } = await supabaseServer.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users) break;

    const users = data.users as Array<{ id?: string; email?: string }>;
    const matched = users.some(
      (u) =>
        u.email?.toLowerCase().trim() === target &&
        !(excludeUserId && u.id === excludeUserId)
    );
    if (matched) return true;
    if (users.length < perPage) break;
  }

  return false;
}

async function checkStoreNameConflict(
  rawStoreName: string,
  excludeSellerId?: string | null,
  excludeUserId?: string | null
): Promise<{
  conflict?: SellerIdentityConflict;
  storeName?: string;
  storeSlug?: string;
}> {
  const validation = validateStoreNameAndSlug(rawStoreName);
  if (!validation.valid) {
    return {
      conflict: {
        field: "storeName",
        code: "INVALID_OR_RESERVED_STORE_NAME",
        message: validation.error || "Invalid or reserved store name.",
      },
    };
  }

  const { displayName, slug } = validation;
  const tokenPattern = slug
    .split("-")
    .filter(Boolean)
    .map(escapePostgrestLike)
    .join("%");

  const [slugRes, nameRes] = await Promise.all([
    supabaseServer
      .from("sellers")
      .select("id, user_id, store_slug, business_name")
      .ilike("store_slug", slug)
      .limit(10),
    supabaseServer
      .from("sellers")
      .select("id, user_id, business_name")
      .ilike("business_name", tokenPattern ? `%${tokenPattern}%` : escapePostgrestLike(displayName))
      .limit(50),
  ]);

  if (slugRes.error && !isMissingColumnError(slugRes.error)) {
    throw slugRes.error;
  }
  if (nameRes.error && !isMissingColumnError(nameRes.error)) {
    throw nameRes.error;
  }

  const slugRows = Array.isArray(slugRes.data) ? slugRes.data : [];
  const nameRows = Array.isArray(nameRes.data) ? nameRes.data : [];

  const hasSlugMatch = slugRows.some(
    (row: any) =>
      !isSameSellerRow(row, excludeSellerId, excludeUserId) &&
      deriveStoreSlug(row.store_slug || row.business_name) === slug
  );

  const hasNameMatch = nameRows.some((row: any) => {
    if (isSameSellerRow(row, excludeSellerId, excludeUserId)) return false;
    const rowSlug = deriveStoreSlug(row.business_name);
    const rowNameLower = normalizeStoreName(row.business_name).toLowerCase();
    return rowSlug === slug || rowNameLower === displayName.toLowerCase();
  });

  if (hasSlugMatch || hasNameMatch) {
    return {
      conflict: {
        field: "storeName",
        code: "DUPLICATE_STORE_NAME",
        message:
          "This Store Name / Store Link is already taken by another ZebAlpha seller. Every seller gets a unique Store Link & Shop QR — please choose a different store name.",
      },
      storeName: displayName,
      storeSlug: slug,
    };
  }

  return { storeName: displayName, storeSlug: slug };
}

async function checkEmailConflict(
  rawEmail: string,
  excludeSellerId?: string | null,
  excludeUserId?: string | null,
  checkAuthUsers?: boolean
): Promise<{ conflict?: SellerIdentityConflict; email?: string }> {
  const normEmail = normalizeSellerEmail(rawEmail);
  if (!EMAIL_FORMAT_REGEX.test(normEmail)) {
    return {
      conflict: {
        field: "email",
        code: "INVALID_EMAIL",
        message: "Please enter a valid business email address.",
      },
    };
  }

  const { data: sellerRows, error: sellerErr } = await supabaseServer
    .from("sellers")
    .select("id, user_id, email")
    .ilike("email", normEmail)
    .limit(5);

  if (sellerErr && !isMissingColumnError(sellerErr)) {
    throw sellerErr;
  }

  const sellerDup = (sellerRows || []).some(
    (row: any) => !isSameSellerRow(row, excludeSellerId, excludeUserId)
  );

  if (sellerDup) {
    return {
      conflict: {
        field: "email",
        code: "DUPLICATE_EMAIL",
        message:
          "An account with this email address already exists. Only one seller account is allowed per email.",
      },
      email: normEmail,
    };
  }

  if (checkAuthUsers) {
    const { data: profileRows, error: profileErr } = await supabaseServer
      .from("profiles")
      .select("id, email")
      .ilike("email", normEmail)
      .limit(5);

    if (!profileErr && Array.isArray(profileRows)) {
      const profileDup = profileRows.some(
        (row: any) => !(excludeUserId && String(row.id) === excludeUserId)
      );
      if (profileDup) {
        return {
          conflict: {
            field: "email",
            code: "DUPLICATE_EMAIL",
            message:
              "An account with this email address already exists. Only one seller account is allowed per email.",
          },
          email: normEmail,
        };
      }
    }

    const authDup = await emailExistsInAuthUsers(normEmail, excludeUserId);
    if (authDup) {
      return {
        conflict: {
          field: "email",
          code: "DUPLICATE_EMAIL",
          message:
            "An account with this email address already exists. Only one seller account is allowed per email.",
        },
        email: normEmail,
      };
    }
  }

  return { email: normEmail };
}

async function checkMobileConflict(
  rawMobile: string,
  excludeSellerId?: string | null,
  excludeUserId?: string | null
): Promise<{ conflict?: SellerIdentityConflict; mobile?: string }> {
  const norm = normalizeIndianMobile(rawMobile);
  if (!norm.valid) {
    return {
      conflict: {
        field: "mobile",
        code: "INVALID_MOBILE",
        message: norm.error || "Please enter a valid 10-digit Indian mobile number.",
      },
    };
  }

  const variants = buildMobileMatchVariants(norm.digits10);
  const [mobRes, phoneRes] = await Promise.all([
    supabaseServer
      .from("sellers")
      .select("id, user_id, mobile_number")
      .in("mobile_number", variants)
      .limit(10),
    supabaseServer
      .from("sellers")
      .select("id, user_id, phone_number")
      .in("phone_number", variants)
      .limit(10),
  ]);

  if (mobRes.error && !isMissingColumnError(mobRes.error)) {
    throw mobRes.error;
  }
  if (phoneRes.error && !isMissingColumnError(phoneRes.error)) {
    throw phoneRes.error;
  }

  const combined = [
    ...(Array.isArray(mobRes.data) ? mobRes.data : []),
    ...(Array.isArray(phoneRes.data) ? phoneRes.data : []),
  ];

  const hasDup = combined.some(
    (row: any) => !isSameSellerRow(row, excludeSellerId, excludeUserId)
  );

  if (hasDup) {
    return {
      conflict: {
        field: "mobile",
        code: "DUPLICATE_MOBILE",
        message:
          "This mobile number is already registered with another ZebAlpha seller account. Only one seller account is allowed per mobile number.",
      },
      mobile: norm.digits10,
    };
  }

  return { mobile: norm.digits10 };
}

async function checkTaxIdConflict(
  rawTaxId: string,
  taxIdType: SellerTaxIdType | "auto",
  excludeSellerId?: string | null,
  excludeUserId?: string | null
): Promise<{
  conflict?: SellerIdentityConflict;
  taxId?: string;
  taxIdType?: SellerTaxIdType;
}> {
  const normTax = normalizeSellerTaxId(rawTaxId);
  const fmt = validateSellerTaxId(normTax, taxIdType);
  if (!fmt.valid || !fmt.idType) {
    return {
      conflict: {
        field: "taxId",
        code: "INVALID_TAX_ID",
        message:
          fmt.error ||
          "Please enter a valid 15-character Enrolment ID (ENID) or 15-character GSTIN.",
      },
    };
  }

  const { data: rows, error } = await supabaseServer
    .from("sellers")
    .select("id, user_id, gstin")
    .ilike("gstin", fmt.normalized)
    .limit(5);

  if (error && !isMissingColumnError(error)) {
    throw error;
  }

  const hasDup = (rows || []).some(
    (row: any) => !isSameSellerRow(row, excludeSellerId, excludeUserId)
  );

  if (hasDup) {
    const isGst = fmt.idType === "gstin";
    return {
      conflict: {
        field: "taxId",
        code: isGst ? "DUPLICATE_GSTIN" : "DUPLICATE_ENID",
        message: isGst
          ? "This GSTIN is already linked to another ZebAlpha seller account. Only one seller account is allowed per GSTIN."
          : "This Enrolment ID (ENID) is already linked to another ZebAlpha seller account. Only one seller account is allowed per Enrolment ID.",
      },
      taxId: fmt.normalized,
      taxIdType: fmt.idType,
    };
  }

  return { taxId: fmt.normalized, taxIdType: fmt.idType };
}

/**
 * Authoritative server-side uniqueness & format verification across all 5 seller identity fields:
 * Store Name (+ derived Store Slug), Email, Mobile Number, GSTIN, and Enrolment ID (ENID).
 */
export async function checkSellerIdentityUniqueness(
  input: SellerIdentityCheckInput
): Promise<SellerIdentityCheckResult> {
  const conflicts: SellerIdentityConflict[] = [];
  const normalized: SellerIdentityCheckResult["normalized"] = {};

  const storePromise =
    input.storeName !== undefined
      ? checkStoreNameConflict(input.storeName, input.excludeSellerId, input.excludeUserId)
      : Promise.resolve(null);

  const emailPromise =
    input.email !== undefined && input.email.trim() !== ""
      ? checkEmailConflict(
          input.email,
          input.excludeSellerId,
          input.excludeUserId,
          input.checkAuthUsers
        )
      : Promise.resolve(null);

  const mobilePromise =
    input.mobile !== undefined && input.mobile.trim() !== ""
      ? checkMobileConflict(input.mobile, input.excludeSellerId, input.excludeUserId)
      : Promise.resolve(null);

  const taxPromise =
    input.taxId !== undefined && input.taxId.trim() !== ""
      ? checkTaxIdConflict(
          input.taxId,
          input.taxIdType || "auto",
          input.excludeSellerId,
          input.excludeUserId
        )
      : Promise.resolve(null);

  const [storeRes, emailRes, mobileRes, taxRes] = await Promise.all([
    storePromise,
    emailPromise,
    mobilePromise,
    taxPromise,
  ]);

  if (storeRes) {
    if (storeRes.storeName) normalized.storeName = storeRes.storeName;
    if (storeRes.storeSlug) normalized.storeSlug = storeRes.storeSlug;
    if (storeRes.conflict) conflicts.push(storeRes.conflict);
  }

  if (emailRes) {
    if (emailRes.email) normalized.email = emailRes.email;
    if (emailRes.conflict) conflicts.push(emailRes.conflict);
  }

  if (mobileRes) {
    if (mobileRes.mobile) normalized.mobile = mobileRes.mobile;
    if (mobileRes.conflict) conflicts.push(mobileRes.conflict);
  }

  if (taxRes) {
    if (taxRes.taxId) normalized.taxId = taxRes.taxId;
    if (taxRes.taxIdType) normalized.taxIdType = taxRes.taxIdType;
    if (taxRes.conflict) conflicts.push(taxRes.conflict);
  }

  let httpStatus: 200 | 400 | 409 = 200;
  if (conflicts.length > 0) {
    httpStatus = conflicts.some((c) => c.code.startsWith("DUPLICATE_")) ? 409 : 400;
  }

  return {
    ok: conflicts.length === 0,
    httpStatus,
    conflicts,
    normalized,
  };
}
