import { Suspense, cache } from "react";
import { Metadata } from "next";
import Link from "next/link";
import { Star } from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabaseServer";
import { getCachedOrFetch } from "@/lib/cacheHelper";
import { Product } from "@/lib/types";
import { Header } from "@/components/Header";
import ProductDetailTemplate from "./ProductDetailTemplate";
import SimilarProductsCarousel from "@/components/catalog/SimilarProductsCarousel";
import { RecentlyViewedSection } from "@/components/recommendations/RecentlyViewedSection";
import { PdpMoreForYouFeed } from "@/components/recommendations/PdpMoreForYouFeed";
import { getSimilarProducts, detectProductFamily } from "@/lib/similarProducts";
import { computeRatingBreakdown, type PublicReview } from "@/lib/productRatings";
import { ProductNotFoundSignal } from "@/components/ProductDetailsLoadingScreen";
import { NativePlatformProvider } from "@/lib/platform";
import { detectNativeAppOnServer } from "@/lib/platformServer";
import { sanitizeProductMedia } from "@/lib/productImageUtils";
import { isSellerStorePassActive } from "@/lib/smartStoreSearch";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_A_URL || "https://placeholder.supabase.co").trim();
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_A_ANON_KEY || "dummy-anon-key-for-build").trim();

const supabase = createClient(supabaseUrl, supabaseAnonKey);

type PageProps = {
  params: Promise<{ productId: string }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
};

export const revalidate = 30;

// Explicit minimal projection of fields genuinely required by the PDP
const SLIM_PDP_FIELDS = "id, name, brand, price, mrp, stock, status, is_active, image_url, images, category_id, seller_id, description, packages, offers, specifications, created_at";

const getProduct = cache(async (productId: string) => {
  if (!productId || typeof productId !== "string") return null;

  return getCachedOrFetch<Product | null>(
    `pdp:product:v4:${productId}`,
    async () => {
      let productData: any = null;

      // 1. Authoritative Server Query (Service Role / Server Client)
      try {
        const { data, error } = await supabaseServer
          .from("products")
          .select(`${SLIM_PDP_FIELDS}, seller:sellers(business_name, city, state, business_logo_url, social_page_url, social_platform, store_slug, store_pass_status, store_pass_expires_at, store_slug_blocked, store_tagline)`)
          .eq("id", productId)
          .maybeSingle();

        if (data && !error) {
          productData = data;
        } else if (error) {
          const fallbackJoin = await supabaseServer
            .from("products")
            .select(`${SLIM_PDP_FIELDS}, seller:sellers(business_name, city, state, business_logo_url, social_page_url, social_platform)`)
            .eq("id", productId)
            .maybeSingle();

          if (fallbackJoin.data && !fallbackJoin.error) {
            productData = fallbackJoin.data;
          } else {
            const fallbackServer = await supabaseServer
              .from("products")
              .select(SLIM_PDP_FIELDS)
              .eq("id", productId)
              .maybeSingle();

            if (fallbackServer.data) {
              productData = fallbackServer.data;
            }
          }
        }
      } catch (serverErr) {
        console.warn("supabaseServer product fetch failed, attempting public fallback:", serverErr);
      }

      // 2. Resilient Public Fallback (only if server client unavailable)
      if (!productData) {
        try {
          const { data, error } = await supabase
            .from("products")
            .select(`${SLIM_PDP_FIELDS}, seller:sellers(business_name, city, state, business_logo_url, store_slug, store_pass_status, store_pass_expires_at, store_slug_blocked, store_tagline)`)
            .eq("id", productId)
            .maybeSingle();

          if (data && !error) {
            productData = data;
          } else if (error) {
            const fallback = await supabase
              .from("products")
              .select(SLIM_PDP_FIELDS)
              .eq("id", productId)
              .maybeSingle();

            if (fallback.data) {
              productData = fallback.data;
            }
          }
        } catch (anonErr) {
          console.error("Anon client product fetch failed:", anonErr);
        }
      }

      if (!productData) {
        return null;
      }

      if (productData.is_active === false || String(productData.status || "").toUpperCase() === "DELETED") {
        return null;
      }

      if (productData.seller) {
        const s = Array.isArray(productData.seller) ? productData.seller[0] : productData.seller;
        if (s) {
          productData.seller_name = s.business_name || s.owner_name;
          productData.business_name = s.business_name;
          productData.seller_city = s.city;
          productData.seller_logo = s.business_logo_url;
          if (s.social_page_url) productData.seller_social_url = s.social_page_url;
          if (s.social_platform) productData.seller_social_platform = s.social_platform;
          const storeActive =
            Boolean(s.store_slug && String(s.store_slug).trim()) &&
            isSellerStorePassActive({
              store_pass_status: s.store_pass_status,
              store_pass_expires_at: s.store_pass_expires_at,
              store_slug_blocked: s.store_slug_blocked,
            });
          productData.seller_store_active = storeActive;
          productData.seller_store_slug = storeActive ? String(s.store_slug).trim().toLowerCase() : null;
          productData.seller_store_tagline = storeActive ? s.store_tagline || null : null;
        }
        delete productData.seller;
      }

      if (!productData.seller_name && productData.seller_id) {
        try {
          const client = process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseServer : supabase;
          const { data: s } = await client
            .from("sellers")
            .select("business_name, city, state, business_logo_url, store_slug, store_pass_status, store_pass_expires_at, store_slug_blocked, store_tagline")
            .eq("id", productData.seller_id)
            .maybeSingle();
          if (s) {
            productData.seller_name = s.business_name;
            productData.business_name = s.business_name;
            productData.seller_city = s.city;
            productData.seller_logo = s.business_logo_url;
            const storeActive =
              Boolean(s.store_slug && String(s.store_slug).trim()) &&
              isSellerStorePassActive({
                store_pass_status: s.store_pass_status,
                store_pass_expires_at: s.store_pass_expires_at,
                store_slug_blocked: s.store_slug_blocked,
              });
            productData.seller_store_active = storeActive;
            productData.seller_store_slug = storeActive ? String(s.store_slug).trim().toLowerCase() : null;
            productData.seller_store_tagline = storeActive ? s.store_tagline || null : null;
          }
        } catch (_) {}
      }

      const specs = productData.specifications || {};
      const sanitized = sanitizeProductMedia(productData);
      sanitized.thumbnail_url = sanitized.thumbnail_url || sanitized.image_url || (Array.isArray(sanitized.images) && sanitized.images[0]) || "";
      sanitized.video_proof_url = sanitized.video_proof_url || specs.video_proof_url || "";
      sanitized.category_name = sanitized.category_name || specs.category || "Apparel";
      sanitized.is_premium = sanitized.is_premium ?? (sanitized.tier === "PREMIUM" || specs.is_premium === true || specs.is_premium === "true");
      sanitized.is_new_drop = sanitized.is_new_drop ?? (specs.is_new_drop === true || specs.is_new_drop === "true" || sanitized.status === "COMING_SOON");
      sanitized.tier = sanitized.tier || specs.tier || "STANDARD";

      return sanitized as Product;
    },
    120 // 2 min L1 RAM + Singleflight + Upstash Redis TTL so Store Pass toggles reflect promptly
  );
});

const getProductReviews = cache(async (productId: string): Promise<PublicReview[]> => {
  if (!productId) return [];
  return getCachedOrFetch<PublicReview[]>(
    `pdp:reviews:v1:${productId}`,
    async () => {
      try {
        const client = process.env.SUPABASE_SERVICE_ROLE_KEY ? supabaseServer : supabase;
        const { data, error } = await client
          .from("reviews")
          .select("id, product_id, user_id, user_name, rating, comment, is_approved, created_at, updated_at")
          .eq("product_id", productId)
          .eq("is_approved", true)
          .order("created_at", { ascending: false })
          .limit(50);

        if (error || !Array.isArray(data)) return [];
        return data.map((r: any) => ({
          id: r.id,
          product_id: String(r.product_id),
          user_id: r.user_id ?? null,
          user_name: r.user_name || "Customer",
          rating: Number(r.rating),
          comment: typeof r.comment === "string" ? r.comment : "",
          is_approved: r.is_approved !== false,
          created_at: r.created_at,
          updated_at: r.updated_at,
        }));
      } catch {
        return [];
      }
    },
    300 // 5 min L1 RAM + Redis TTL
  );
});

function SimilarProductsSkeleton() {
  return (
    <div className="w-full py-4 space-y-3">
      <div className="h-5 w-36 bg-zinc-900 rounded animate-pulse" />
      <div className="flex gap-3 overflow-hidden pb-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="shrink-0 w-[150px] sm:w-[175px] md:w-[190px] rounded-xl bg-[#0f0f12] border border-[#232328] overflow-hidden"
          >
            <div className="aspect-[3/4] w-full bg-zinc-900 animate-pulse" />
            <div className="p-2.5 space-y-2">
              <div className="h-3 w-4/5 bg-zinc-800 rounded animate-pulse" />
              <div className="h-2.5 w-1/2 bg-zinc-800 rounded animate-pulse" />
              <div className="h-4 w-20 bg-zinc-850 rounded animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

async function SimilarProductsSection({ product }: { product: Product }) {
  const similarProducts = await getSimilarProducts(product, 20);
  if (!similarProducts || similarProducts.length === 0) return null;

  const { title } = detectProductFamily(product);

  return (
    <SimilarProductsCarousel 
      products={similarProducts} 
      title={title} 
      subtitle="Customers viewing this item also viewed"
    />
  );
}

import { extractProductAeoData } from "@/lib/aeo-geo/productAeo";
import { buildProductSchema, buildBreadcrumbSchema, buildFaqSchema } from "@/lib/aeo-geo/schemaGenerator";
import { DynamicFaqSection } from "@/components/aeo/DynamicFaqSection";
import { BreadcrumbsNav } from "@/components/aeo/BreadcrumbsNav";
import { resolveCategoryAeo } from "@/lib/aeo-geo/categoryAeo";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { productId } = await params;
  const product = await getProduct(productId);

  if (!product) {
    return {
      title: "Product Not Found | ZebAlpha",
      robots: { index: false, follow: false },
    };
  }

  const aeo = extractProductAeoData(product);
  const images = Array.isArray(product.images) && product.images.length > 0 ? product.images : [product.image_url].filter(Boolean);

  return {
    title: `${aeo.name} | ${aeo.brand}`,
    description: aeo.shortDirectAnswer,
    alternates: {
      canonical: `https://zebalpha.shop/products/${product.id}`,
    },
    keywords: [
      aeo.name,
      aeo.brand,
      aeo.categoryName,
      aeo.material,
      aeo.fitType,
      "ZebAlpha",
      "buy online India",
      ...aeo.colors,
      ...aeo.sizes
    ],
    openGraph: {
      title: `${aeo.name} | ${aeo.brand}`,
      description: aeo.shortDirectAnswer,
      url: `https://zebalpha.shop/products/${product.id}`,
      siteName: "ZebAlpha",
      images: images.map(img => ({ url: img, alt: aeo.name })),
      locale: "en_IN",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${aeo.name} | ${aeo.brand}`,
      description: aeo.shortDirectAnswer,
      images: images,
    },
    robots: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  };
}

export default async function ProductDetailPage({ params, searchParams }: PageProps) {
  const [{ productId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ?? Promise.resolve(undefined),
  ]);
  const [product, initialReviews, serverIsNative] = await Promise.all([
    getProduct(productId),
    getProductReviews(productId),
    detectNativeAppOnServer(resolvedSearchParams),
  ]);

  if (!product) {
    return (
      <NativePlatformProvider initialIsNativeApp={serverIsNative}>
        <main
          data-ssr-native={serverIsNative ? "true" : undefined}
          className="min-h-screen bg-[#FFFFFF] flex items-center justify-center p-6 text-[#111111]"
        >
          <ProductNotFoundSignal productId={productId} />
          <div className="max-w-md w-full rounded-[2.5rem] bg-zinc-950 p-10 text-center border border-zinc-800 shadow-2xl">
            <div className="mx-auto h-20 w-20 flex items-center justify-center rounded-full bg-zinc-900 border border-zinc-800 text-3xl mb-6">🚫</div>
            <h1 className="text-2xl font-black text-white">Product not found</h1>
            <p className="mt-3 text-zinc-400 font-medium">This product might have been moved or removed. (ID: {productId})</p>
            <Link href="/products" className="mt-8 inline-flex w-full items-center justify-center rounded-2xl bg-white px-6 py-4 text-sm font-black uppercase tracking-widest text-black shadow-xl shadow-white/10 transition hover:bg-zinc-200 active:scale-95">
              Back to store
            </Link>
          </div>
        </main>
      </NativePlatformProvider>
    );
  }

  const ratingSummary = computeRatingBreakdown(initialReviews);
  const productWithRating: Product = {
    ...product,
    rating: ratingSummary.count > 0 ? ratingSummary.average : 0,
    review_count: ratingSummary.count,
  };

  const aeo = extractProductAeoData(productWithRating);
  const images = Array.isArray(product.images) && product.images.length > 0
    ? product.images
    : [product.image_url].filter(Boolean);

  const breadcrumbs = [
    { name: "Collections", url: "https://zebalpha.shop/products" },
    { name: aeo.categoryName, url: `https://zebalpha.shop/category/${aeo.categorySlug}` },
    { name: aeo.name, url: aeo.canonicalUrl },
  ];

  const categoryData = resolveCategoryAeo(aeo.categorySlug);

  const breadcrumbSchema = buildBreadcrumbSchema(breadcrumbs);
  const productSchema = buildProductSchema(
    aeo,
    images,
    ratingSummary.count > 0
      ? { average: ratingSummary.average, count: ratingSummary.count }
      : undefined
  );
  const faqSchema = buildFaqSchema(aeo.faqs);

  const jsonLdGraph = {
    "@context": "https://schema.org",
    "@graph": [
      breadcrumbSchema,
      productSchema,
      ...(faqSchema ? [faqSchema] : [])
    ]
  };

  return (
    <NativePlatformProvider initialIsNativeApp={serverIsNative}>
      <main
        data-ssr-native={serverIsNative ? "true" : undefined}
        className="min-h-screen bg-[#FFFFFF] text-[#111111] overflow-x-hidden selection:bg-[#1A63F5]/30 selection:text-[#111111]"
      >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdGraph) }}
      />
      <Header title={product.name} subtitle={aeo.categoryName || "Premium Quality"} />

      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
        {/* Visible Breadcrumbs */}
        <BreadcrumbsNav items={breadcrumbs} className="pt-3 pb-2" />

        {/* Existing Product Interactive Template (Photos, Variants, Cart, Buy Now, Reviews + Similar Products Slot) */}
        <ProductDetailTemplate
          product={productWithRating}
          initialReviews={initialReviews}
          relatedProductsSlot={
            <div className="mt-3 pt-3 border-t border-neutral-200/80 space-y-3">
              <Suspense fallback={<SimilarProductsSkeleton />}>
                <SimilarProductsSection product={productWithRating} />
              </Suspense>
            </div>
          }
        />

        {/* Separate Recently Viewed Module (tight Flipkart spacing, zero giant gap) */}
        <div className="mt-2">
          <RecentlyViewedSection excludeProductId={String(product.id)} />
        </div>

        {/* Flipkart-Style Never-Ending Bottom Discovery Loop ("More products for you" + "Bought Together") */}
        <PdpMoreForYouFeed seedProductId={String(product.id)} />

        {/* Customer Help & Dynamic FAQs (Clean E-Commerce Standard) */}
        <div className="mt-6 space-y-6 pb-24 lg:pb-12">
          <DynamicFaqSection
            title="Frequently Asked Questions"
            subtitle="Quick answers about materials, sizing accuracy, delivery and returns"
            faqs={aeo.faqs}
          />
        </div>
      </div>
    </main>
    </NativePlatformProvider>
  );
}
