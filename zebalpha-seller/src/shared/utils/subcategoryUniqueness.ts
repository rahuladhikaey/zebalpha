/**
 * ZebAlpha Canonical Subcategory Uniqueness & Duplicate Detection Utilities.
 *
 * Pure, zero-dependency helper shared by:
 * - Seller + Add Subcategory modal (Step1AddProduct.tsx & BulkCatalogUploadModal.tsx)
 * - Seller subcategory creation API (/api/seller/category-requests)
 * - Unit tests
 *
 * Catches case, spacing, hyphen/punctuation, spelling, and singular/plural duplicates
 * under the same Main Category (e.g., "T-Shirts", "t shirt", "T-Shirt", "TSHIRTS", "t_shirt").
 */

export interface SubcategoryLike {
  id?: string | number;
  name?: string | null;
  slug?: string | null;
  parent_id?: string | number | null;
  is_active?: boolean | null;
}

const TOKEN_SYNONYMS: Record<string, string> = {
  tshirts: "tshirt",
  tshirt: "tshirt",
  tees: "tshirt",
  tee: "tshirt",
  saris: "saree",
  sari: "saree",
  sarees: "saree",
  saree: "saree",
  kurtis: "kurti",
  kurti: "kurti",
  kurtas: "kurta",
  kurta: "kurta",
  hoodies: "hoodie",
  hoodie: "hoodie",
  jewelry: "jewellery",
  jewelleries: "jewellery",
  jewellery: "jewellery",
  sandles: "sandal",
  sandals: "sandal",
  sandal: "sandal",
  sneakers: "sneaker",
  sneaker: "sneaker",
  shoes: "shoe",
  shoe: "shoe",
  dresses: "dress",
  dress: "dress",
  watches: "watch",
  watch: "watch",
  bags: "bag",
  bag: "bag",
  jeans: "jean",
  jean: "jean",
  shirts: "shirt",
  shirt: "shirt",
  polos: "polo",
  polo: "polo",
  jackets: "jacket",
  jacket: "jacket",
  cargos: "cargo",
  cargo: "cargo",
  clogs: "clog",
  clog: "clog",
  crocs: "croc",
  croc: "croc",
  joggers: "jogger",
  jogger: "jogger",
  trousers: "trouser",
  trouser: "trouser",
  blouses: "blouse",
  blouse: "blouse",
  lehengas: "lehenga",
  lehenga: "lehenga",
  sweatshirts: "sweatshirt",
  sweatshirt: "sweatshirt",
  leggings: "legging",
  legging: "legging",
  palazzos: "palazzo",
  palazzo: "palazzo",
  slippers: "slipper",
  slipper: "slipper",
  loafers: "loafer",
  loafer: "loafer",
  boots: "boot",
  boot: "boot",
  heels: "heel",
  heel: "heel",
  earrings: "earring",
  earring: "earring",
  necklaces: "necklace",
  necklace: "necklace",
  bangles: "bangle",
  bangle: "bangle",
  bracelets: "bracelet",
  bracelet: "bracelet",
  sunglasses: "sunglass",
  sunglass: "sunglass",
  caps: "cap",
  cap: "cap",
  hats: "hat",
  hat: "hat",
  belts: "belt",
  belt: "belt",
  wallets: "wallet",
  wallet: "wallet",
  perfumes: "perfume",
  perfume: "perfume",
  lipsticks: "lipstick",
  lipstick: "lipstick",
  serums: "serum",
  serum: "serum",
  bedsheets: "bedsheet",
  bedsheet: "bedsheet",
  curtains: "curtain",
  curtain: "curtain",
  lamps: "lamp",
  lamp: "lamp",
  candles: "candle",
  candle: "candle",
};

/**
 * Collapses repeated whitespace and trims edges for clean display.
 */
export function normalizeSubcategoryDisplayName(raw: string | null | undefined): string {
  return String(raw || "")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Generates clean URL-safe slug for a subcategory name.
 */
export function deriveSubcategorySlug(raw: string | null | undefined): string {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function stemToken(token: string): string {
  if (!token) return "";
  if (TOKEN_SYNONYMS[token]) return TOKEN_SYNONYMS[token];

  if (token.length >= 5 && token.endsWith("ies")) {
    return `${token.slice(0, -3)}y`;
  }
  if (
    token.length >= 5 &&
    (token.endsWith("ches") ||
      token.endsWith("shes") ||
      token.endsWith("sses") ||
      token.endsWith("xes") ||
      token.endsWith("zes"))
  ) {
    return token.slice(0, -2);
  }
  if (token.length >= 4 && token.endsWith("s") && !token.endsWith("ss") && !token.endsWith("us")) {
    return token.slice(0, -1);
  }
  return token;
}

/**
 * Produces a canonical comparison key for subcategory deduplication.
 * Examples:
 * - "T-Shirts", "T-Shirt", "t shirt", "TShirts", "t_shirts" -> "tshirt"
 * - "Polo T-Shirts" -> "polotshirt"
 * - "Shirts" -> "shirt"
 * - "Kurtis", "Kurti" -> "kurti"
 * - "Sarees", "Sari" -> "saree"
 */
export function canonicalizeSubcategoryKey(raw: string | null | undefined): string {
  const cleaned = String(raw || "")
    .toLowerCase()
    .replace(/['’]s\b/g, "")
    .replace(/['’]/g, "")
    .replace(/\bt[\s._-]+shirts?\b/g, "tshirt")
    .replace(/\btee[\s._-]+shirts?\b/g, "tshirt")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  if (!cleaned) return "";

  const tokens = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map(stemToken);

  return tokens.join("");
}

/**
 * Finds an existing duplicate subcategory among siblings (under the same parent category).
 */
export function findDuplicateSubcategory<T extends SubcategoryLike>(
  inputName: string,
  siblings: T[],
  excludeId?: string | null
): T | null {
  const cleanDisplay = normalizeSubcategoryDisplayName(inputName).toLowerCase();
  const inputSlug = deriveSubcategorySlug(inputName);
  const inputKey = canonicalizeSubcategoryKey(inputName);

  if (!cleanDisplay && !inputKey) return null;

  for (const item of siblings || []) {
    if (!item) continue;
    if (excludeId && item.id && String(item.id) === String(excludeId)) continue;

    const existingDisplay = normalizeSubcategoryDisplayName(item.name).toLowerCase();
    const existingSlug = deriveSubcategorySlug(item.slug || item.name);
    const existingKey = canonicalizeSubcategoryKey(item.name);

    if (cleanDisplay && existingDisplay && cleanDisplay === existingDisplay) {
      return item;
    }
    if (inputSlug && existingSlug && inputSlug === existingSlug) {
      return item;
    }
    if (inputKey.length >= 2 && existingKey && inputKey === existingKey) {
      return item;
    }
  }

  return null;
}
