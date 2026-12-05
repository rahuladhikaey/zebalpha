import { NextRequest, NextResponse } from "next/server";
import { supabaseServer, createSupabaseServerClient } from "@/shared/utils/supabaseServer";
import { triggerCacheInvalidation } from "@/shared/utils/cacheInvalidator";
import { validateProductVideoUrl } from "@/shared/utils/socialVideoUtils";

export const dynamic = "force-dynamic";

const MAX_API_BULK_ITEMS = 25;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function getAuthenticatedUser(req: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return user;
  } catch {}

  const authHeader = req.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.substring(7);
    const { data: tokenUser } = await supabaseServer.auth.getUser(token);
    if (tokenUser?.user) return tokenUser.user;
  }

  return null;
}

function sanitizeBulkPackages(packages: any[], fallbackImage: string, fallbackImages: string[]): any[] {
  if (!Array.isArray(packages)) return [];
  return packages.map((pkg) => {
    const cleanGallery = Array.isArray(pkg?.gallery)
      ? pkg.gallery.filter((u: any) => typeof u === "string" && u.trim().length > 0)
      : fallbackImages;
    const cover =
      typeof pkg?.image_url === "string" && pkg.image_url.trim()
        ? pkg.image_url.trim()
        : cleanGallery[0] || fallbackImage;
    return {
      ...pkg,
      image_url: cover,
      gallery: cleanGallery.length > 0 ? cleanGallery : cover ? [cover] : [],
      price: Number(pkg?.price) || 0,
      mrp: Number(pkg?.mrp) || Number(pkg?.price) || 0,
      stock: Math.max(0, Number(pkg?.stock) || 0),
    };
  });
}

/**
 * POST /api/products/bulk
 * Publishes up to 25 products in a single catalog batch for the authenticated seller.
 * Returns per-item success/failure details so one bad item never blocks the rest.
 */
export async function POST(req: NextRequest) {
  try {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized: Please log in to upload products." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawProducts = Array.isArray(body.products) ? body.products : [];
    const batchId =
      typeof body.batchId === "string" && body.batchId.trim()
        ? body.batchId.trim().slice(0, 64)
        : `BATCH_${Date.now().toString(36).toUpperCase()}`;

    if (rawProducts.length === 0) {
      return NextResponse.json(
        { success: false, message: "At least 1 product is required for bulk upload." },
        { status: 400 }
      );
    }

    if (rawProducts.length > MAX_API_BULK_ITEMS) {
      return NextResponse.json(
        {
          success: false,
          message: `Maximum ${MAX_API_BULK_ITEMS} products are allowed per bulk upload request.`,
        },
        { status: 400 }
      );
    }

    // 1. Resolve seller profile & suspension guard once for the entire batch
    const { data: seller } = await supabaseServer
      .from("sellers")
      .select("id, user_id, email, status, account_status")
      .or(
        user.email
          ? `user_id.eq.${user.id},id.eq.${user.id},email.eq.${user.email.toLowerCase().trim()}`
          : `user_id.eq.${user.id},id.eq.${user.id}`
      )
      .maybeSingle();

    if (
      seller &&
      (seller.account_status?.toLowerCase() === "suspended" ||
        seller.status?.toLowerCase() === "suspended")
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Your seller account is suspended. Bulk product publishing is disabled.",
        },
        { status: 403 }
      );
    }

    let resolvedSellerId = seller?.id || user.id;
    if (!seller) {
      const generatedCode = `SEL-${Math.floor(100000 + Math.random() * 900000)}`;
      const { data: newSeller } = await supabaseServer
        .from("sellers")
        .insert([
          {
            id: user.id,
            user_id: user.id,
            email: user.email || "",
            business_name:
              user.user_metadata?.store_name || user.email?.split("@")[0] || "Seller Store",
            owner_name: user.user_metadata?.full_name || "Merchant",
            seller_id: generatedCode,
            status: "approved",
            account_status: "Active",
            created_at: new Date().toISOString(),
          },
        ])
        .select("id")
        .maybeSingle();
      if (newSeller?.id) resolvedSellerId = newSeller.id;
    }

    // 2. Pre-validate all distinct category_ids in one fast query
    const candidateCatIds = Array.from(
      new Set(
        rawProducts
          .map((p: any) => String(p?.category_id || "").trim())
          .filter((id: string) => UUID_REGEX.test(id))
      )
    );

    const validCatIdSet = new Set<string>();
    if (candidateCatIds.length > 0) {
      const { data: foundCats } = await supabaseServer
        .from("categories")
        .select("id")
        .in("id", candidateCatIds);
      for (const c of foundCats || []) {
        if (c?.id) validCatIdSet.add(String(c.id));
      }
    }

    const results: Array<{
      index: number;
      clientRowId: string;
      name: string;
      success: boolean;
      productId?: string;
      slug?: string;
      error?: string;
    }> = [];

    let createdCount = 0;
    const nowIso = new Date().toISOString();

    // 3. Insert products sequentially to guarantee clean per-item error isolation & unique slugs
    for (let i = 0; i < rawProducts.length; i++) {
      const item = rawProducts[i] || {};
      const clientRowId = String(item.clientRowId || `row-${i}`);
      const name = String(item.name || "").trim().slice(0, 255);

      if (!name || name.length < 2) {
        results.push({
          index: i,
          clientRowId,
          name: name || `Product #${i + 1}`,
          success: false,
          error: "Product title is required.",
        });
        continue;
      }

      const parsedPrice = parseFloat(item.price) || 0;
      const parsedMrp = parseFloat(item.mrp) || parsedPrice;
      if (parsedPrice <= 0) {
        results.push({
          index: i,
          clientRowId,
          name,
          success: false,
          error: "Selling price must be greater than ₹0.",
        });
        continue;
      }

      // Validate optional video proof URL
      const rawVideoUrl = String(
        item.video_proof_url || item.specifications?.video_proof_url || ""
      ).trim();
      let normalizedVideoUrl: string | null = null;
      if (rawVideoUrl) {
        const videoCheck = validateProductVideoUrl(rawVideoUrl);
        if (!videoCheck.valid) {
          results.push({
            index: i,
            clientRowId,
            name,
            success: false,
            error: videoCheck.error || "Invalid video proof URL.",
          });
          continue;
        }
        normalizedVideoUrl = videoCheck.normalizedUrl;
      }

      const cleanImages = Array.isArray(item.images)
        ? item.images.filter((u: any) => typeof u === "string" && u.trim().length > 0)
        : [];
      const finalCover =
        (typeof item.image_url === "string" && item.image_url.trim()) || cleanImages[0] || "";
      const finalImagesList =
        cleanImages.length > 0 ? cleanImages : finalCover ? [finalCover] : [];

      const rawCatId = String(item.category_id || "").trim();
      const validCategoryId = validCatIdSet.has(rawCatId) ? rawCatId : null;

      const baseSlug =
        name
          .toLowerCase()
          .replace(/[^\w\s-]/g, "")
          .replace(/[\s_-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 70) || "product";
      const rand4 = Math.random().toString(36).substring(2, 6);
      const uniqueSlug = `${baseSlug}-${Date.now().toString(36)}-${i + 1}${rand4}`;

      const finalPackages = sanitizeBulkPackages(
        Array.isArray(item.packages) ? item.packages : [],
        finalCover,
        finalImagesList
      );

      const calculatedStock =
        finalPackages.length > 0
          ? finalPackages.reduce((sum, pkg) => sum + (Number(pkg.stock) || 0), 0)
          : Math.max(0, Number(item.stock) || 0);

      const finalStatus = calculatedStock > 0 ? "IN_STOCK" : "OUT_OF_STOCK";

      const mergedSpecs = {
        ...(typeof item.specifications === "object" && item.specifications !== null
          ? item.specifications
          : {}),
        catalog_batch_id: batchId,
        upload_mode: "bulk_catalog",
        video_proof_url: normalizedVideoUrl || "",
        collection: String(item.collection || item.specifications?.collection || "").trim(),
        tier: "STANDARD",
      };

      const productPayload: Record<string, any> = {
        name,
        slug: uniqueSlug,
        description: String(item.description || "").trim(),
        price: parsedPrice,
        mrp: parsedMrp >= parsedPrice ? parsedMrp : parsedPrice,
        category_id: validCategoryId,
        image_url: finalCover,
        images: finalImagesList,
        ...(normalizedVideoUrl ? { video_proof_url: normalizedVideoUrl } : {}),
        brand: String(item.brand || "ZEBALPHA").trim().slice(0, 100),
        stock: calculatedStock,
        stock_count: calculatedStock,
        sku: item.sku
          ? String(item.sku).trim().slice(0, 100)
          : `SKU_${Date.now().toString(36).toUpperCase()}_${i + 1}`,
        low_stock_limit: Number(item.low_stock_limit) || 5,
        is_active: true,
        status: finalStatus,
        is_approved: true,
        approval_status: "approved",
        specifications: mergedSpecs,
        packages: finalPackages,
        seller_id: resolvedSellerId,
        created_at: nowIso,
        updated_at: nowIso,
      };

      let savedProduct: any = null;
      let insertErr: any = null;

      const try1 = await supabaseServer.from("products").insert([productPayload]).select("id, slug");
      if (!try1.error && try1.data && try1.data.length > 0) {
        savedProduct = try1.data[0];
      } else {
        insertErr = try1.error;
        const retryPayload = { ...productPayload };
        const msg = String(try1.error?.message || "").toLowerCase();
        if (msg.includes("category_id") || msg.includes("category")) retryPayload.category_id = null;
        if (msg.includes("seller_id")) retryPayload.seller_id = user.id;
        if (msg.includes("video_proof_url") || msg.includes("column")) delete retryPayload.video_proof_url;

        const try2 = await supabaseServer.from("products").insert([retryPayload]).select("id, slug");
        if (!try2.error && try2.data && try2.data.length > 0) {
          savedProduct = try2.data[0];
          insertErr = null;
        } else {
          insertErr = try2.error;
        }
      }

      if (insertErr || !savedProduct) {
        results.push({
          index: i,
          clientRowId,
          name,
          success: false,
          error: insertErr?.message || "Failed to insert product.",
        });
        continue;
      }

      createdCount++;
      results.push({
        index: i,
        clientRowId,
        name,
        success: true,
        productId: String(savedProduct.id),
        slug: String(savedProduct.slug || uniqueSlug),
      });

      // Sync inventory table quietly in background
      try {
        await supabaseServer.from("inventory").insert([
          {
            seller_id: resolvedSellerId,
            product_id: savedProduct.id,
            stock_count: calculatedStock,
            image_url: finalCover,
            updated_at: nowIso,
          },
        ]);
      } catch {}
    }

    // 4. Single storefront cache purge for the entire batch
    if (createdCount > 0) {
      try {
        await triggerCacheInvalidation({ target: "product" });
      } catch {}
      const storefrontUrl = (
        process.env.NEXT_PUBLIC_STOREFRONT_URL ||
        process.env.STOREFRONT_URL ||
        "https://zebalpha.shop"
      ).replace(/\/+$/, "");
      fetch(`${storefrontUrl}/api/cache/revalidate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: "product", batchId }),
      }).catch(() => {});
    }

    return NextResponse.json(
      {
        success: createdCount > 0,
        batchId,
        total: rawProducts.length,
        createdCount,
        failedCount: rawProducts.length - createdCount,
        results,
        message:
          createdCount === rawProducts.length
            ? `All ${createdCount} products published live successfully!`
            : `Published ${createdCount} of ${rawProducts.length} products.`,
      },
      { status: createdCount > 0 ? 201 : 400 }
    );
  } catch (err: any) {
    console.error("[POST /api/products/bulk Error]:", err);
    return NextResponse.json(
      { success: false, message: err?.message || "Bulk catalog upload failed." },
      { status: 500 }
    );
  }
}
