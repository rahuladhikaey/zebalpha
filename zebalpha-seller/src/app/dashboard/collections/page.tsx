"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { supabase } from "@shared/utils/supabaseClient";
import CollectionProductsDrawer from "@/components/catalog/CollectionProductsDrawer";
import {
  Sparkles,
  Layers,
  Eye,
  EyeOff,
  ArrowRight,
  Package,
  ShieldCheck,
  Plus,
  FolderKanban,
  CheckCircle2,
} from "lucide-react";

interface CategoryItem {
  id: string;
  name: string;
  title?: string;
  slug?: string;
  main_category: string;
  parent_id?: string | null;
  parent_name?: string | null;
  image_url: string | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
  link_url?: string | null;
}

function extractLinkUrlHint(linkUrl?: string | null): {
  categoryParam: string;
  searchParam: string;
  pathSlug: string;
} {
  if (!linkUrl || typeof linkUrl !== "string") {
    return { categoryParam: "", searchParam: "", pathSlug: "" };
  }
  try {
    const parsed = new URL(linkUrl, "https://zebalpha.shop");
    const categoryParam = (
      parsed.searchParams.get("category") ||
      parsed.searchParams.get("subcategory") ||
      parsed.searchParams.get("collection") ||
      ""
    )
      .toLowerCase()
      .trim();
    const searchParam = (
      parsed.searchParams.get("search") ||
      parsed.searchParams.get("q") ||
      ""
    )
      .toLowerCase()
      .trim();
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    const pathSlug =
      pathParts[0] === "category" && pathParts[1]
        ? decodeURIComponent(pathParts[1]).toLowerCase().trim()
        : "";
    return { categoryParam, searchParam, pathSlug };
  } catch {
    return { categoryParam: "", searchParam: "", pathSlug: "" };
  }
}

function parseProductSpecs(p: any): Record<string, any> {
  if (!p?.specifications) return {};
  if (typeof p.specifications === "string") {
    try {
      return JSON.parse(p.specifications);
    } catch {
      return {};
    }
  }
  return typeof p.specifications === "object" ? p.specifications : {};
}

function doesProductBelongToCollection(
  p: any,
  col: CategoryItem,
  catNameById: Map<string, string>
): boolean {
  const specs = parseProductSpecs(p);

  const pCatId = String(p.category_id || specs.category_id || "").toLowerCase().trim();
  const pSubcatId = String(p.subcategory_id || specs.subcategory_id || "").toLowerCase().trim();
  const resolvedCatName = (
    p.category_name ||
    (p.categories && typeof p.categories === "object" ? p.categories.name : "") ||
    (pCatId ? catNameById.get(pCatId) : "") ||
    p.category ||
    specs.category ||
    ""
  )
    .toLowerCase()
    .trim();
  const resolvedSubcatName = (
    p.subcategory_name ||
    (pSubcatId ? catNameById.get(pSubcatId) : "") ||
    specs.subcategory_name ||
    specs.subcategory ||
    ""
  )
    .toLowerCase()
    .trim();

  const pName = String(p.name || "").toLowerCase();
  const pDesc = String(p.description || "").toLowerCase();
  const pColl = String(p.collection || specs.collection || "").toLowerCase().trim();
  const pBrand = String(p.brand || "").toLowerCase();
  const pType = String(specs.product_type || specs.type || "").toLowerCase();
  const combined = `${pName} ${resolvedCatName} ${resolvedSubcatName} ${pColl} ${pType} ${pBrand} ${pDesc}`;
  const titleAndCat = `${pName} ${resolvedCatName} ${resolvedSubcatName} ${pColl} ${pType}`;

  const rawTitle = (col.name || col.title || "").toLowerCase().trim();
  const rawSlug = (col.slug || "").toLowerCase().trim();
  const linkHints = extractLinkUrlHint(col.link_url);
  const target = [
    rawTitle,
    rawSlug.replace(/-/g, " "),
    linkHints.categoryParam.replace(/-/g, " "),
    linkHints.searchParam,
    linkHints.pathSlug.replace(/-/g, " "),
  ]
    .filter(Boolean)
    .join(" ");

  // 1. Direct ID / slug / collection / link_url UUID matches
  const colIdLower = String(col.id || "").toLowerCase().trim();
  if (colIdLower && (pCatId === colIdLower || pSubcatId === colIdLower)) return true;
  if (linkHints.categoryParam && (pCatId === linkHints.categoryParam || pSubcatId === linkHints.categoryParam)) {
    return true;
  }
  if (
    pColl &&
    (pColl === rawTitle || pColl === rawSlug || (linkHints.categoryParam && pColl === linkHints.categoryParam))
  ) {
    return true;
  }
  if (resolvedCatName && (resolvedCatName === rawTitle || resolvedCatName === rawSlug.replace(/-/g, " "))) {
    return true;
  }
  if (resolvedSubcatName && (resolvedSubcatName === rawTitle || resolvedSubcatName === rawSlug.replace(/-/g, " "))) {
    return true;
  }

  // For standard database categories/subcategories (non-curated), stay strict to ID/name match
  if (col.main_category !== "CURATED") {
    return false;
  }

  // 2. Curated collection semantic matching
  if (/\b(crocs?|clogs?)\b/i.test(target)) {
    return /\b(crocs?|clogs?)\b/i.test(combined);
  }
  if (/\b(t[\s-]?shirts?|tees?)\b/i.test(target)) {
    if (/\b(saree|sari|kurti|kurta|clog|crocs?|shoe|sneaker|tote|bag)\b/i.test(titleAndCat)) {
      return /\bt[\s-]?shirts?\b/i.test(pName);
    }
    return (
      /\b(t[\s-]?shirts?|tees?)\b/i.test(titleAndCat) ||
      (/\boversized\b/i.test(pName) && /\b(cotton|graphic|tee|t[\s-]?shirt)\b/i.test(pName))
    );
  }
  if (/\b(kurtis?|kurtas?|anarkali|salwar|churidar|chikankari|sharara)\b/i.test(target)) {
    return /\b(kurtis?|kurtas?|anarkali|salwar|churidar|chikankari|sharara|tunic)\b/i.test(combined);
  }
  if (/\b(sarees?|saris?|blouse|lehenga|banarasi)\b/i.test(target)) {
    return /\b(sarees?|saris?|blouse|lehenga|banarasi|kanjivaram|jamdani|taant|tant|silk\s+saree|mall\s+cotton|mulmul)\b/i.test(
      combined
    );
  }
  if (/\b(tote|bags?|slings?|handbags?|backpacks?|purses?|clutches?)\b/i.test(target)) {
    return /\b(tote|bags?|slings?|handbags?|backpacks?|purses?|clutches?|pouch)\b/i.test(combined);
  }
  if (/\b(shoes?|sneakers?|footwear|sandals?|boots?|slippers?|slides?|loafers?|heels?)\b/i.test(target)) {
    const isFootwear =
      /\b(shoes?|sneakers?|footwear|sandals?|boots?|slippers?|slides?|loafers?|heels?|clogs?|crocs?)\b/i.test(
        combined
      );
    if (!isFootwear) return false;
    if (/\bmen'?s?\b/i.test(rawTitle) && /\bwomen'?s?\b/i.test(titleAndCat) && !/\b(men|unisex)\b/i.test(titleAndCat)) {
      return false;
    }
    if (/\bshoes?\b/i.test(rawTitle) && !/\b(crocs?|clogs?)\b/i.test(rawTitle)) {
      return /\b(shoes?|sneakers?|boots?|loafers?|running|sports?\s+shoe|footwear)\b/i.test(titleAndCat);
    }
    return true;
  }
  if (/\bpolos?\b/i.test(target)) {
    return /\bpolos?\b/i.test(combined);
  }
  if (/\b(hoodies?|sweatshirts?|winterwear|jackets?|fleece|sweaters?)\b/i.test(target)) {
    return /\b(hoodies?|sweatshirts?|winterwear|jackets?|fleece|sweaters?|bomber)\b/i.test(combined);
  }
  if (/\bshirts?\b/i.test(target) && !/\bt[\s-]?shirts?\b/i.test(target)) {
    const stripped = titleAndCat.replace(/\bt[\s-]?shirts?\b|\bsweatshirts?\b/gi, " ");
    return /\b(shirts?|overshirts?)\b/i.test(stripped);
  }
  if (/\b(dress(?:es)?|gowns?|frocks?|jumpsuits?|midi|maxi)\b/i.test(target)) {
    return /\b(dress(?:es)?|gowns?|frocks?|jumpsuits?|midi|maxi|one[\s-]?piece)\b/i.test(combined);
  }
  if (/\b(jeans?|denims?|cargos?|pants?|trousers?|joggers?|bottoms?|palazzo|leggings?)\b/i.test(target)) {
    return /\b(jeans?|denims?|cargos?|pants?|trousers?|joggers?|palazzo|leggings?)\b/i.test(titleAndCat);
  }
  if (/\b(jewell?ery|earrings?|necklaces?|bangles?|bracelets?|jhumkas?)\b/i.test(target)) {
    return /\b(jewell?ery|earrings?|necklaces?|bangles?|bracelets?|jhumkas?|pendants?)\b/i.test(combined);
  }
  if (/\bwatch(?:es)?\b/i.test(target)) {
    return /\bwatch(?:es)?\b/i.test(combined);
  }
  if (/\b(decor|home\s+decor|lamps?|candles?|vase|showpiece)\b/i.test(target)) {
    return /\b(decor|lamps?|candles?|vase|showpiece|wall\s+art|cushion)\b/i.test(combined);
  }

  const stopWords = new Set([
    "and",
    "the",
    "for",
    "with",
    "best",
    "all",
    "new",
    "collection",
    "collections",
    "store",
    "edit",
    "shop",
    "online",
    "wear",
  ]);
  const words = rawTitle
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  if (words.length === 0) return false;
  return words.some((w) => {
    const stem = w.endsWith("s") && w.length >= 4 ? w.slice(0, -1) : w;
    return titleAndCat.includes(w) || titleAndCat.includes(stem);
  });
}

export default function SellerCollectionsPage() {
  const [curatedCollections, setCuratedCollections] = useState<CategoryItem[]>([]);
  const [storeCategories, setStoreCategories] = useState<CategoryItem[]>([]);
  const [sellerProducts, setSellerProducts] = useState<any[]>([]);
  const [catNameMap, setCatNameMap] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<"CURATED" | "MY_CATEGORIES">("CURATED");
  const [onlyWithMyProducts, setOnlyWithMyProducts] = useState(true);

  // Interactive Seller-Only Collection/Category Product Drawer state
  const [selectedView, setSelectedView] = useState<{
    item: CategoryItem;
    products: any[];
    badgeLabel: string;
  } | null>(null);

  const loadAllData = async () => {
    try {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const authHeaders: Record<string, string> = {};
      if (session?.access_token) {
        authHeaders["Authorization"] = `Bearer ${session.access_token}`;
      }

      // 1. Fetch Curated Collections, Marketplace Categories taxonomy, and Seller Profile in parallel
      // STRICT SELLER ISOLATION: Never fetch other sellers' products!
      const [curatedRes, allCatsRes, sellerProfileRes] = await Promise.all([
        supabase
          .from("curated_collections")
          .select("id, title, slug, short_description, link_url, image_url, display_order, is_active, created_at")
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("categories")
          .select("id, name, slug, parent_id, image_url, description, is_active, display_order, created_at")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true })
          .limit(400),
        user
          ? supabase
              .from("sellers")
              .select("id, user_id")
              .or(
                `user_id.eq.${user.id},id.eq.${user.id}${
                  user.email ? `,email.eq.${user.email.toLowerCase().trim()}` : ""
                }`
              )
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      const nameLookup = new Map<string, string>();
      const rawCats = Array.isArray(allCatsRes.data) ? (allCatsRes.data as any[]) : [];
      for (const c of rawCats) {
        if (c.id && c.name) {
          nameLookup.set(String(c.id).toLowerCase(), String(c.name));
        }
      }
      setCatNameMap(nameLookup);

      // Build Store Categories & Subcategories list
      const builtStoreCats: CategoryItem[] = rawCats
        .filter((c) => c.is_active !== false && c.name)
        .map((c) => ({
          id: String(c.id),
          name: String(c.name),
          title: String(c.name),
          slug: c.slug || String(c.name).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          main_category: c.parent_id ? "SUBCATEGORY" : "MAIN CATEGORY",
          parent_id: c.parent_id ? String(c.parent_id) : null,
          parent_name: c.parent_id ? nameLookup.get(String(c.parent_id).toLowerCase()) || null : null,
          image_url: c.image_url || null,
          description: c.description || null,
          sort_order: typeof c.display_order === "number" ? c.display_order : 99,
          is_active: c.is_active !== false,
          created_at: c.created_at,
        }));
      setStoreCategories(builtStoreCats);

      // Build Curated Collections list
      const list: CategoryItem[] = [];
      const seenTitles = new Set<string>();
      if (curatedRes.data && curatedRes.data.length > 0) {
        for (const c of curatedRes.data) {
          const title = (c.title || (c as any).name || "").trim();
          if (title) {
            const key = title.toLowerCase();
            if (!seenTitles.has(key)) {
              seenTitles.add(key);
              list.push({
                id: String(c.id),
                name: title,
                title,
                slug: c.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
                main_category: "CURATED",
                image_url: c.image_url || null,
                description: c.short_description || null,
                sort_order: typeof c.display_order === "number" ? c.display_order : 0,
                is_active: c.is_active !== false,
                created_at: c.created_at,
                link_url: c.link_url || null,
              });
            }
          }
        }
      }
      setCuratedCollections(list);

      // 2. Fetch ONLY this logged-in seller's own products
      let myProds: any[] = [];
      if (user) {
        try {
          const apiRes = await fetch("/api/products", { headers: authHeaders, cache: "no-store" });
          if (apiRes.ok) {
            const apiJson = await apiRes.json();
            if (apiJson?.success && Array.isArray(apiJson.products)) {
              myProds = apiJson.products;
            }
          }
        } catch {
          // Fall back to seller-scoped direct query
        }

        if (myProds.length === 0) {
          const sellerIds = [user.id];
          const resolvedSellerId = (sellerProfileRes as any)?.data?.id;
          if (resolvedSellerId && !sellerIds.includes(resolvedSellerId)) {
            sellerIds.push(resolvedSellerId);
          }
          const { data: pData } = await supabase
            .from("products")
            .select("*")
            .in("seller_id", sellerIds)
            .order("created_at", { ascending: false });
          myProds = pData || [];
        }
      }

      const activeMyProds = myProds.filter((p) => String(p.status || "").toUpperCase() !== "DELETED");
      setSellerProducts(activeMyProds);
    } catch (err: any) {
      console.error("Failed to fetch collections and seller products:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();

    const channel = supabase
      .channel("seller-curated-collections-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "curated_collections" },
        () => loadAllData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "products" },
        () => loadAllData()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Precompute strictly SELLER-OWNED matching products per Curated Collection
  const curatedProductsMap = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const col of curatedCollections) {
      const matched = sellerProducts.filter((p) =>
        doesProductBelongToCollection(p, col, catNameMap)
      );
      map.set(col.id, matched);
    }
    return map;
  }, [curatedCollections, sellerProducts, catNameMap]);

  // Precompute strictly SELLER-OWNED matching products per Store Category / Subcategory
  const storeCategoryProductsMap = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const cat of storeCategories) {
      const matched = sellerProducts.filter((p) =>
        doesProductBelongToCollection(p, cat, catNameMap)
      );
      map.set(cat.id, matched);
    }
    return map;
  }, [storeCategories, sellerProducts, catNameMap]);

  const visibleStoreCategories = useMemo(() => {
    const sorted = [...storeCategories].sort((a, b) => {
      const countDiff =
        (storeCategoryProductsMap.get(b.id)?.length || 0) -
        (storeCategoryProductsMap.get(a.id)?.length || 0);
      if (countDiff !== 0) return countDiff;
      return a.name.localeCompare(b.name);
    });
    if (!onlyWithMyProducts) return sorted;
    return sorted.filter((c) => (storeCategoryProductsMap.get(c.id)?.length || 0) > 0);
  }, [storeCategories, storeCategoryProductsMap, onlyWithMyProducts]);

  const categoriesWithProductsCount = useMemo(
    () =>
      storeCategories.filter((c) => (storeCategoryProductsMap.get(c.id)?.length || 0) > 0).length,
    [storeCategories, storeCategoryProductsMap]
  );

  const openCollectionDrawer = (item: CategoryItem, matchedProducts: any[], badgeLabel: string) => {
    setSelectedView({ item, products: matchedProducts, badgeLabel });
  };

  return (
    <div className="space-y-6 select-none">
      {/* 1. Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-br from-[#FFF8DB] via-[#FFFDF8] to-[#FFF2EE] p-6 rounded-3xl border-[1.5px] border-[#DFBE6F] shadow-[0_12px_30px_rgba(166,124,28,0.1)] relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h1 className="text-2xl font-black tracking-tight text-[#14120F] uppercase">
              My Collections &amp; Categories
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-wider bg-white text-[#9A6503] border border-[#DFBE6F] uppercase flex items-center gap-1 shadow-sm">
              <ShieldCheck size={12} className="text-[#047857]" />
              <span>Your Store Only ({sellerProducts.length} Products)</span>
            </span>
          </div>
          <p className="text-xs text-[#5C4E35] max-w-2xl font-medium">
            Inspect your own products organized by curated collection and store category. Click any card to view only your listings inside that category, edit items, or bulk upload new designs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap relative z-10">
          <Link
            href="/dashboard/products?bulk=1"
            className="flex items-center justify-center gap-2 rounded-2xl border-[1.5px] border-[#DFBE6F] bg-white hover:bg-[#FFF8DB] px-4 py-3 text-xs font-black uppercase tracking-wider text-[#14120F] transition-all shadow-sm cursor-pointer"
          >
            <Layers size={15} className="text-[#F03A46]" />
            <span>Bulk Upload Catalog</span>
          </Link>
          <Link
            href="/dashboard/products?add=1"
            data-photo-overlay="true"
            className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#F03A46] to-[#FF5757] px-5 py-3 text-xs font-black uppercase tracking-wider text-white transition-all hover:brightness-105 active:scale-95 shadow-[0_8px_20px_rgba(240,58,70,0.28)] cursor-pointer"
          >
            <Plus size={16} className="text-white" />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAD296] pb-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("CURATED")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "CURATED"
                ? "bg-gradient-to-r from-[#F03A46] to-[#FF5757] text-white shadow-md"
                : "bg-white border border-[#EAD296] text-[#5C4E35] hover:border-[#C68A12]"
            }`}
          >
            <Layers size={14} />
            <span>Curated Collections ({curatedCollections.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("MY_CATEGORIES")}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
              activeTab === "MY_CATEGORIES"
                ? "bg-gradient-to-r from-[#F03A46] to-[#FF5757] text-white shadow-md"
                : "bg-white border border-[#EAD296] text-[#5C4E35] hover:border-[#C68A12]"
            }`}
          >
            <FolderKanban size={14} />
            <span>My Store Categories ({categoriesWithProductsCount})</span>
          </button>
        </div>

        {activeTab === "MY_CATEGORIES" && (
          <div className="inline-flex rounded-xl border border-[#EAD296] bg-[#FFFBF0] p-1 text-[11px] font-black">
            <button
              type="button"
              onClick={() => setOnlyWithMyProducts(true)}
              className={`rounded-lg px-3 py-1 transition cursor-pointer ${
                onlyWithMyProducts
                  ? "bg-[#14120F] text-[#FCE08A]"
                  : "text-[#6E5C3D] hover:text-[#14120F]"
              }`}
            >
              With My Products ({categoriesWithProductsCount})
            </button>
            <button
              type="button"
              onClick={() => setOnlyWithMyProducts(false)}
              className={`rounded-lg px-3 py-1 transition cursor-pointer ${
                !onlyWithMyProducts
                  ? "bg-[#14120F] text-[#FCE08A]"
                  : "text-[#6E5C3D] hover:text-[#14120F]"
              }`}
            >
              All Categories ({storeCategories.length})
            </button>
          </div>
        )}
      </div>

      {/* 3. Cards Grid */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-[#F0E2BE] border-t-[#F03A46]" />
          <span className="text-xs font-bold text-[#5C4E35]">Loading your category collections...</span>
        </div>
      ) : activeTab === "CURATED" ? (
        curatedCollections.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 rounded-3xl border border-[#EAD296] bg-white text-center">
            <div className="w-16 h-16 rounded-full bg-[#FFF8DB] flex items-center justify-center text-[#9A6503] mb-4 border border-[#DFBE6F]">
              <Sparkles size={28} />
            </div>
            <h3 className="text-base font-black text-[#14120F] uppercase">No Curated Collections Added Yet</h3>
            <p className="text-xs text-[#5C4E35] max-w-sm mt-1">
              Switch to &quot;My Store Categories&quot; to browse all of your products grouped by category and subcategory.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {curatedCollections.map((cat) => {
              const myMatches = curatedProductsMap.get(cat.id) || [];
              const inStockCount = myMatches.filter((p) => (Number(p.stock ?? p.stock_count) || 0) > 0).length;
              const previewThumbs = myMatches
                .map((p) => p.image_url || (Array.isArray(p.images) ? p.images[0] : ""))
                .filter(Boolean)
                .slice(0, 3);

              return (
                <div
                  key={cat.id}
                  onClick={() => openCollectionDrawer(cat, myMatches, "CURATED COLLECTION")}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openCollectionDrawer(cat, myMatches, "CURATED COLLECTION");
                    }
                  }}
                  className={`group relative rounded-3xl border transition-all duration-300 p-5 flex flex-col justify-between cursor-pointer text-left ${
                    cat.is_active
                      ? "bg-white border-[#EAD296] hover:border-[#F03A46] shadow-[0_10px_28px_rgba(166,124,28,0.08)] hover:shadow-[0_16px_36px_rgba(240,58,70,0.14)]"
                      : "bg-[#FFF9EB]/60 border-[#F0E2BE] opacity-70"
                  }`}
                >
                  <div>
                    {/* Top Bar */}
                    <div className="flex items-center justify-between mb-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#FFF8DB] border border-[#DFBE6F] text-[#9A6503]">
                        CURATED
                      </span>
                      <span
                        className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                          cat.is_active
                            ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                            : "border-[#EAD296] bg-[#FFF9EB] text-[#7A6847]"
                        }`}
                      >
                        {cat.is_active ? <Eye size={12} /> : <EyeOff size={12} />}
                        <span>{cat.is_active ? "Live" : "Hidden"}</span>
                      </span>
                    </div>

                    {/* Cover Image + Mini Seller Product Thumbnails */}
                    <div className="relative w-full h-40 rounded-2xl bg-[#FFF9EB] border border-[#F0E2BE] overflow-hidden flex items-center justify-center mb-4">
                      {cat.image_url ? (
                        <img
                          src={cat.image_url}
                          alt={cat.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-[#9A6503]">
                          <Sparkles size={24} />
                          <span className="text-[10px] uppercase tracking-wider font-bold">Collection</span>
                        </div>
                      )}

                      {previewThumbs.length > 0 && (
                        <div className="absolute bottom-2 left-2 flex items-center -space-x-2 rounded-full bg-white/95 border border-[#DFBE6F] px-2 py-1 shadow-sm">
                          {previewThumbs.map((src, idx) => (
                            <img
                              key={idx}
                              src={src}
                              alt=""
                              className="h-6 w-6 rounded-full object-cover border border-white"
                            />
                          ))}
                          <span className="pl-2.5 text-[10px] font-black text-[#14120F]">
                            {myMatches.length} Yours
                          </span>
                        </div>
                      )}
                    </div>

                    <h3 className="text-sm font-black text-[#14120F] uppercase tracking-tight line-clamp-1">
                      {cat.name}
                    </h3>
                    {cat.description && (
                      <p className="text-xs text-[#5C4E35] mt-1 line-clamp-2">{cat.description}</p>
                    )}
                  </div>

                  {/* Seller-Only Footer */}
                  <div className="mt-5 pt-3 border-t border-[#F0E2BE] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCollectionDrawer(cat, myMatches, "CURATED COLLECTION");
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[10px] font-black uppercase tracking-wider transition cursor-pointer ${
                        myMatches.length > 0
                          ? "bg-emerald-50 border border-emerald-200 text-[#047857] hover:bg-emerald-100"
                          : "bg-[#FFF9EB] border border-[#EAD296] text-[#7A6847] hover:border-[#C68A12]"
                      }`}
                    >
                      <Package size={12} className="shrink-0" />
                      <span>
                        {myMatches.length} Your {myMatches.length === 1 ? "Product" : "Products"}
                      </span>
                      {inStockCount > 0 && (
                        <CheckCircle2 size={11} className="text-emerald-600 shrink-0" />
                      )}
                    </button>

                    <Link
                      href={`/dashboard/products?category=${encodeURIComponent(cat.name)}&add=1`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-[#F03A46] hover:text-[#DC2626] font-black text-[11px] uppercase tracking-wider flex items-center gap-1 shrink-0"
                    >
                      <span>List Product</span>
                      <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : visibleStoreCategories.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 px-4 rounded-3xl border border-[#EAD296] bg-white text-center">
          <div className="w-16 h-16 rounded-full bg-[#FFF8DB] flex items-center justify-center text-[#9A6503] mb-4 border border-[#DFBE6F]">
            <FolderKanban size={28} />
          </div>
          <h3 className="text-base font-black text-[#14120F] uppercase">
            No Products Listed in Categories Yet
          </h3>
          <p className="text-xs text-[#5C4E35] max-w-sm mt-1 mb-4">
            Add products individually or use Bulk Upload to populate your store categories right away.
          </p>
          <button
            type="button"
            onClick={() => setOnlyWithMyProducts(false)}
            className="rounded-xl border border-[#DFBE6F] bg-[#FFF8DB] px-4 py-2 text-xs font-black text-[#14120F] hover:bg-[#FCE08A] cursor-pointer"
          >
            Browse All Marketplace Categories
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {visibleStoreCategories.map((cat) => {
            const myMatches = storeCategoryProductsMap.get(cat.id) || [];
            const cover =
              cat.image_url ||
              myMatches.find((p) => p.image_url || (Array.isArray(p.images) && p.images[0]))?.image_url ||
              null;

            return (
              <div
                key={cat.id}
                onClick={() =>
                  openCollectionDrawer(
                    cat,
                    myMatches,
                    cat.parent_name ? `${cat.parent_name} • SUBCATEGORY` : "MAIN CATEGORY"
                  )
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openCollectionDrawer(
                      cat,
                      myMatches,
                      cat.parent_name ? `${cat.parent_name} • SUBCATEGORY` : "MAIN CATEGORY"
                    );
                  }
                }}
                className="group relative rounded-3xl border border-[#EAD296] bg-white hover:border-[#F03A46] shadow-[0_10px_28px_rgba(166,124,28,0.08)] hover:shadow-[0_16px_36px_rgba(240,58,70,0.14)] transition-all duration-300 p-5 flex flex-col justify-between cursor-pointer text-left"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#FFF8DB] border border-[#DFBE6F] text-[#9A6503] truncate max-w-[70%]">
                      {cat.parent_name || cat.main_category}
                    </span>
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-700 shrink-0">
                      {myMatches.length} {myMatches.length === 1 ? "Item" : "Items"}
                    </span>
                  </div>

                  <div className="relative w-full h-32 rounded-2xl bg-[#FFF9EB] border border-[#F0E2BE] overflow-hidden flex items-center justify-center mb-3.5">
                    {cover ? (
                      <img
                        src={cover}
                        alt={cat.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <FolderKanban size={26} className="text-[#9A6503]" />
                    )}
                  </div>

                  <h3 className="text-sm font-black text-[#14120F] uppercase tracking-tight line-clamp-1">
                    {cat.name}
                  </h3>
                  <p className="text-[11px] font-medium text-[#6E5C3D] mt-0.5">
                    Click to inspect all of your {cat.name} listings
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#F0E2BE] flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-[#047857] flex items-center gap-1">
                    <Eye size={12} />
                    <span>View Products</span>
                  </span>
                  <Link
                    href={`/dashboard/products?bulk=1&category=${encodeURIComponent(cat.name)}`}
                    onClick={(e) => e.stopPropagation()}
                    className="text-[#F03A46] hover:text-[#DC2626] font-black text-[11px] uppercase tracking-wider flex items-center gap-1"
                  >
                    <span>Bulk Add</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Seller-Only Collection / Category Product Inspector Drawer */}
      <CollectionProductsDrawer
        isOpen={Boolean(selectedView)}
        onClose={() => setSelectedView(null)}
        title={selectedView?.item.name || ""}
        subtitle={selectedView?.item.description || (selectedView?.item.parent_name ? `Under ${selectedView.item.parent_name}` : null)}
        coverImage={selectedView?.item.image_url || null}
        badgeLabel={selectedView?.badgeLabel || "YOUR COLLECTION"}
        products={selectedView?.products || []}
        categoryQueryParam={selectedView?.item.name || ""}
      />
    </div>
  );
}
