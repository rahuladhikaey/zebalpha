"use client";

import { useState, useEffect, useMemo, useContext } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { Product, ProductPackage } from "@/lib/types";
import { AddToCartButton } from "@/components/AddToCartButton";
import { BuyNowButton } from "@/components/BuyNowButton";
import { WishlistButton } from "@/components/WishlistButton";
import { useCart } from "@/context/CartContext";
import { ShieldCheck, Truck, RefreshCcw, Tag, ChevronRight, ChevronDown, Star, Bell, CheckCircle2, Flame, Share2, Shirt, Gift, Play, Store, ArrowRight } from "lucide-react";
import { parseProductVideoProof } from "@/lib/socialVideoUtils";
import { RealVideoProofModal } from "@/components/RealVideoProofModal";
import { useFirstOrderOffer } from "@/hooks/useFirstOrderOffer";
import Link from "next/link";
import ProductImageCarousel from "@/components/ProductImageCarousel";
import { PackageSelection } from "@/components/PackageSelection";
import { PdpStickyTopSummary } from "@/components/pdp/PdpStickyTopSummary";
import { normalizeProductImages, isDeadLegacySupabaseImage } from "@/lib/productImageUtils";
import { VirtualTryOnButton } from "@/components/vto/VirtualTryOnButton";

import { supabase } from "@/lib/supabaseClient";
import { evaluateProductTryOnEligibility } from "@/shared/constants/tryOnEligibility";
import { DeliveryEstimateWidget } from "@/components/DeliveryEstimateWidget";
import { RecommendationProductCard } from "@/components/recommendations/RecommendationProductCard";
import { trackRecommendationEvent } from "@/lib/recommendationClient";
import { getProductDisplayPricing } from "@/lib/productPricing";
import { useOfficialTheme } from "@/lib/platform";
import { buildProductSharePayload, shareProfessionally } from "@/lib/shareService";
import { ProductRatingWidget } from "@/components/ProductRatingWidget";
import { computeRatingBreakdown, type PublicReview } from "@/lib/productRatings";
import {
  completeProductNavigation,
  hasFreshCachedProductDetail,
  preloadProductImage,
  PRODUCT_IMAGE_PRELOAD_DEADLINE_MS,
  setCachedProductDetail,
} from "@/lib/productDetailCache";
export default function ProductDetailTemplate({
  product,
  relatedProducts = [],
  relatedProductsSlot,
  initialReviews = [],
}: {
  product: Product;
  relatedProducts?: Product[];
  relatedProductsSlot?: React.ReactNode;
  initialReviews?: PublicReview[];
}) {
  const isNativeApp = useOfficialTheme();
  const {
    config: firstOrderConfig,
    eligible: isFirstOrderEligible,
    loading: firstOrderLoading,
  } = useFirstOrderOffer();
  // 1. Normalize packages from product
  const normalizedPackages = useMemo(() => {
    if (!product.packages || product.packages.length === 0) return [];
    return product.packages.map((pkg, idx) => {
      let col = (pkg.color || "").trim();
      if (!col && pkg.name?.includes(" / ")) col = pkg.name.split(" / ")[0].trim();
      else if (!col && pkg.name?.includes(" - ")) col = pkg.name.split(" - ")[0].trim();
      col = col || "Default";

      let sz = (pkg.size || "").trim();
      if (!sz && pkg.name?.includes(" / ")) sz = pkg.name.split(" / ")[1].trim();
      else if (!sz && pkg.name?.includes(" - ")) sz = pkg.name.split(" - ")[1].trim();
      sz = sz || "Free Size";

      const pkgPriceNum =
        pkg.price != null && !isNaN(Number(pkg.price)) && Number(pkg.price) > 0
          ? Number(pkg.price)
          : product.price;
      const pkgMrpNum =
        pkg.mrp != null && !isNaN(Number(pkg.mrp)) && Number(pkg.mrp) > 0
          ? Number(pkg.mrp)
          : (product.mrp != null && !isNaN(Number(product.mrp)) ? Number(product.mrp) : pkgPriceNum);

      const parentImages = normalizeProductImages(product);
      const rawGallery = Array.isArray(pkg.gallery)
        ? pkg.gallery.filter((u: any) => typeof u === "string" && u.trim() && !isDeadLegacySupabaseImage(u))
        : [];
      const cleanImgUrl =
        pkg.image_url && !isDeadLegacySupabaseImage(pkg.image_url)
          ? pkg.image_url
          : rawGallery[0] || parentImages[0] || product.image_url;
      const cleanGallery =
        rawGallery.length > 0
          ? rawGallery
          : cleanImgUrl && !isDeadLegacySupabaseImage(cleanImgUrl)
            ? [cleanImgUrl]
            : parentImages;

      return {
        ...pkg,
        color: col,
        size: sz,
        price: pkgPriceNum,
        mrp: pkgMrpNum,
        image_url: cleanImgUrl,
        gallery: cleanGallery,
      };
    });
  }, [product, product.packages, product.price, product.mrp]);

  // 2. Extract Color Groups & Available Colors
  const { colorGroups, defaultColorName } = useMemo(() => {
    const map = new Map<string, {
      colorName: string;
      colorHex?: string;
      thumbnail?: string;
      gallery: string[];
      variants: ProductPackage[];
      isAvailable: boolean;
      basePrice: number;
      baseMrp: number;
    }>();

    normalizedPackages.forEach((pkg) => {
      const col = pkg.color || "Default";
      if (!map.has(col)) {
        map.set(col, {
          colorName: col,
          colorHex: pkg.color_hex,
          thumbnail: pkg.image_url || pkg.gallery?.[0],
          gallery: [],
          variants: [],
          isAvailable: false,
          basePrice: pkg.price,
          baseMrp: pkg.mrp || pkg.price,
        });
      }
      const grp = map.get(col)!;
      grp.variants.push(pkg);
      if (pkg.stock === undefined || Number(pkg.stock) > 0) {
        grp.isAvailable = true;
      }
      // Keep price and MRP strictly paired to the lowest-priced variant so discount is never distorted
      if (pkg.price < grp.basePrice) {
        grp.basePrice = pkg.price;
        grp.baseMrp = pkg.mrp || pkg.price;
      }

      const pkgGallery = Array.isArray(pkg.gallery) && pkg.gallery.length > 0
        ? pkg.gallery.filter(Boolean)
        : pkg.image_url
          ? [pkg.image_url]
          : [];

      // A photoshoot gallery belongs to the color group, not to individual sizes.
      // We adopt the gallery from the variant that provides it, and if another variant
      // has a richer gallery for this color, adopt the fuller gallery.
      // We DO NOT concatenate duplicate photos across size variants!
      if (grp.gallery.length === 0 && pkgGallery.length > 0) {
        grp.gallery = [...pkgGallery];
      } else if (pkgGallery.length > grp.gallery.length) {
        grp.gallery = [...pkgGallery];
      }
    });

    const groups = Array.from(map.values());

    // Resolve Main / Default Product Color (Priority: 1. Main/default color -> ALWAYS FIRST)
    const mainColorIdentifier = (
      product.default_color ||
      product.main_color ||
      product.mainColorId ||
      product.defaultColorId ||
      (product.specifications as any)?.default_color ||
      (product.specifications as any)?.main_color ||
      (product.specifications as any)?.mainColorId ||
      (product.specifications as any)?.defaultColorId ||
      // Match parent image with variant:
      normalizedPackages.find(
        (p) => p.image_url && (p.image_url === product.image_url || p.gallery?.includes(product.image_url))
      )?.color ||
      // Fallback: first package color
      normalizedPackages[0]?.color ||
      ""
    ).trim().toLowerCase();

    if (mainColorIdentifier) {
      const mainIdx = groups.findIndex(
        (g) => g.colorName.toLowerCase() === mainColorIdentifier
      );
      if (mainIdx > 0) {
        const [mainGrp] = groups.splice(mainIdx, 1);
        groups.unshift(mainGrp);
      }
    }

    // For default/main color, synchronize gallery with parent product images if parent images is fuller
    const defaultGroup = groups.find(
      (g) => g.colorName.toLowerCase() === mainColorIdentifier
    ) || groups[0];

    if (
      defaultGroup &&
      Array.isArray(product.images) &&
      product.images.length > defaultGroup.gallery.length
    ) {
      defaultGroup.gallery = [...product.images.filter(Boolean)];
    }

    const defColor = groups[0]?.colorName || "";

    return { colorGroups: groups, defaultColorName: defColor };
  }, [normalizedPackages, product]);

  const hasVariants = normalizedPackages.length > 0;
  const hasMultipleColors = useMemo(() => {
    return (
      colorGroups.length > 1 &&
      !(
        colorGroups.length === 1 &&
        (colorGroups[0]?.colorName === "Default" || colorGroups[0]?.colorName === "Standard")
      )
    );
  }, [colorGroups]);

  // 3. Single Source of Truth State
  const { cart } = useCart();

  // Find all variants of this product currently in customer's cart
  const inCartVariants = useMemo(() => {
    return cart.filter((item) =>
      String(item.id) === String(product.id) ||
      (item.cart_item_key && item.cart_item_key.startsWith(`${product.id}_`))
    );
  }, [cart, product.id]);

  // Customer-Facing Clean Specifications (Filtered like Flipkart / Meesho)
  const SENSITIVE_SPEC_KEYS = useMemo(() => new Set([
    "defective_returns_price",
    "return_price",
    "cost_price",
    "wholesale_price",
    "settlement_price",
    "margin",
    "hsn_code",
    "gst_percent",
    "tax_rate",
    "packer_name",
    "packer_address",
    "packer_pincode",
    "packer_city",
    "packer_state",
    "manufacturer_name",
    "manufacturer_address",
    "manufacturer_pincode",
    "manufacturer_city",
    "manufacturer_state",
    "importer_name",
    "importer_address",
    "importer_pincode",
    "seller_name",
    "seller_id",
    "seller_city",
    "seller_address",
    "seller_phone",
    "seller_email",
    "business_name",
    "style_code",
    "stylecode",
    "sku",
    "weight_grams",
    "volumetric_weight",
    "volumetricweight",
    "billable_weight",
    "billableweight",
    "weight",
    "package_weight",
    "packageweight",
    "shipping_weight",
    "shippingweight",
    "package_length",
    "packagelength",
    "package_width",
    "packagewidth",
    "package_height",
    "packageheight",
    "package_dimensions",
    "packagedimensions",
    "estimated_shipping_fee",
    "shipping_fee",
    "custom_attributes",
    "maincategory",
    "subcategory",
    "product_type",
    "category",
    "sub_category",
    "size_chart",
    "tier",
    "collection",
    "is_premium",
    "is_new_drop",
    "target_drop_date",
    "maincolorid",
    "defaultcolorid",
    "default_color",
    "main_color",
    "dimensions",
    "unit",
    "gsm",
    "video_proof_url",
  ]), []);

  const CUSTOMER_FRIENDLY_SPEC_LABELS: Record<string, string> = useMemo(() => ({
    fabric: "Fabric",
    material: "Material",
    pattern: "Pattern",
    fit_type: "Fit",
    fit: "Fit",
    neck_type: "Neck Type",
    neck: "Neck Type",
    collar: "Collar",
    sleeve_type: "Sleeve Type",
    sleeves: "Sleeve Type",
    sleeve_length: "Sleeve Length",
    target_gender: "Ideal For",
    gender: "Ideal For",
    ideal_for: "Ideal For",
    care_instructions: "Wash Care",
    wash_care: "Wash Care",
    country_of_origin: "Country of Origin",
    origin: "Country of Origin",
    occasion: "Occasion",
    length: "Length",
    hemline: "Hemline",
    weave_type: "Weave Type",
    transparency: "Transparency",
    type: "Style Type",
    kurti_type: "Kurti Type",
    top_type: "Top Type",
    dress_type: "Dress Type",
    closure: "Closure",
    closure_type: "Closure",
    fastening: "Fastening",
    upper_material: "Upper Material",
    sole_material: "Sole Material",
    toe_shape: "Toe Shape",
    water_resistant: "Water Resistance",
    insole: "Insole",
    ankle_height: "Ankle Height",
    cushioning: "Cushioning",
    heel_height: "Heel Height",
    lining: "Lining",
    surface_styling: "Ornamentation",
    ornamentation: "Ornamentation",
    multipack_set: "Multipack",
    net_quantity: "Net Quantity",
  }), []);

  // Category classification for clean domain-specific specifications
  const isFootwear = useMemo(() => {
    const textToCheck = [
      product.name || "",
      product.category || "",
      product.category_name || "",
      (product.specifications as any)?.subcategory || "",
      (product.specifications as any)?.category || "",
      (product.specifications as any)?.product_type || "",
      (product.specifications as any)?.upper_material || "",
      (product.specifications as any)?.sole_material || "",
    ].join(" ").toLowerCase();

    return /\b(footwear|shoes?|sneakers?|crocs?|clogs?|sandals?|slippers?|slides?|chappal|loafers?|boots?|flip[\s-]?flops?|heels?|flats?)\b/i.test(textToCheck);
  }, [product]);

  const isBottomwear = useMemo(() => {
    const textToCheck = [
      product.name || "",
      product.category || "",
      product.category_name || "",
      (product.specifications as any)?.subcategory || "",
      (product.specifications as any)?.category || "",
      (product.specifications as any)?.product_type || "",
    ].join(" ").toLowerCase();

    return /\b(jeans?|pants?|trousers?|cargos?|shorts?|joggers?|trackpants?|leggings?|pyjamas?|boxers?|briefs?)\b/i.test(textToCheck);
  }, [product]);

  const sanitizedSpecs = useMemo(() => {
    if (!product.specifications || typeof product.specifications !== "object") return [];

    const entries = Object.entries(product.specifications);
    const results: Array<{ key: string; label: string; value: string }> = [];
    const seenLabels = new Set<string>();

    // Check if footwear already has a specific material field
    const hasFootwearMaterial = Boolean(
      (product.specifications as any)?.upper_material ||
      (product.specifications as any)?.material
    );

    for (const [rawKey, rawVal] of entries) {
      if (!rawVal || typeof rawVal !== "string") continue;
      let valStr = rawVal.trim();
      if (!valStr || valStr === "null" || valStr === "undefined") continue;

      const normalizedKey = rawKey.toLowerCase().replace(/[^a-z0-9]/g, "");

      // 1. Strict blacklist check (courier, shipping, margins, internal codes)
      if (SENSITIVE_SPEC_KEYS.has(rawKey.toLowerCase()) || SENSITIVE_SPEC_KEYS.has(normalizedKey)) {
        continue;
      }

      // 2. Heuristic check to prevent any leak of seller warehouse / logistics / pricing data
      if (
        normalizedKey.includes("packer") ||
        normalizedKey.includes("manufacturer") ||
        normalizedKey.includes("importer") ||
        normalizedKey.includes("defective") ||
        normalizedKey.includes("returnprice") ||
        normalizedKey.includes("costprice") ||
        normalizedKey.includes("wholesaleprice") ||
        normalizedKey.includes("settlement") ||
        normalizedKey.includes("stylecode") ||
        normalizedKey.includes("weightgram") ||
        normalizedKey.includes("volumetric") ||
        normalizedKey.includes("billableweight") ||
        normalizedKey.includes("packagelength") ||
        normalizedKey.includes("packagewidth") ||
        normalizedKey.includes("packageheight") ||
        normalizedKey.includes("packagedimension") ||
        normalizedKey.includes("shippingfee") ||
        normalizedKey.includes("pincode") ||
        normalizedKey.includes("selleraddress")
      ) {
        continue;
      }

      // 3. Category-Aware Filtering: Never show apparel attributes on footwear
      if (isFootwear) {
        const isApparelExclusiveKey =
          normalizedKey.includes("neck") ||
          normalizedKey.includes("collar") ||
          normalizedKey.includes("sleeve") ||
          normalizedKey.includes("sleevelength") ||
          normalizedKey.includes("kurtitype") ||
          normalizedKey.includes("toptype") ||
          normalizedKey.includes("dresstype") ||
          normalizedKey.includes("weavetype") ||
          normalizedKey.includes("hemline") ||
          normalizedKey.includes("transparency") ||
          normalizedKey.includes("fittype") ||
          normalizedKey === "fit";

        if (isApparelExclusiveKey) {
          continue;
        }

        // For footwear, "fabric: 100% Pure Cotton" is a catalog upload default bug
        if (normalizedKey === "fabric") {
          if (hasFootwearMaterial || valStr.toLowerCase().includes("cotton")) {
            continue;
          }
        }

        // For footwear care, don't show "Machine Wash Cold"
        if (normalizedKey.includes("care") || normalizedKey.includes("wash")) {
          if (valStr.toLowerCase().includes("machine wash") || valStr.toLowerCase().includes("wash cold")) {
            valStr = "Wipe with a clean, dry cloth";
          }
        }
      }

      // 4. Category-Aware Filtering: Never show neck/sleeve attributes on bottomwear
      if (isBottomwear) {
        const isUpperBodyExclusive =
          normalizedKey.includes("neck") ||
          normalizedKey.includes("collar") ||
          normalizedKey.includes("sleeve") ||
          normalizedKey.includes("sleevelength") ||
          normalizedKey.includes("kurtitype") ||
          normalizedKey.includes("toptype") ||
          normalizedKey.includes("dresstype");

        if (isUpperBodyExclusive) {
          continue;
        }
      }

      // 5. Resolve customer-friendly label
      const label =
        CUSTOMER_FRIENDLY_SPEC_LABELS[rawKey.toLowerCase()] ||
        CUSTOMER_FRIENDLY_SPEC_LABELS[normalizedKey] ||
        rawKey
          .replace(/_/g, " ")
          .replace(/\b\w/g, (l) => l.toUpperCase());

      if (seenLabels.has(label.toLowerCase())) continue;
      seenLabels.add(label.toLowerCase());

      results.push({
        key: rawKey,
        label,
        value: valStr,
      });
    }

    return results;
  }, [product.specifications, SENSITIVE_SPEC_KEYS, CUSTOMER_FRIENDLY_SPEC_LABELS, isFootwear, isBottomwear]);

  const cleanSellerName = useMemo(() => {
    const raw = product.seller_name || product.business_name || product.brand || "ZebAlpha Official Store";
    return raw.replace(/\b(warehouse|godown)\b/gi, "Store").trim() || "ZebAlpha Official Store";
  }, [product.seller_name, product.business_name, product.brand]);

  const originCountry = useMemo(() => {
    const specs = (product.specifications as any) || {};
    return specs.country_of_origin || specs.origin || "India";
  }, [product.specifications]);

  // Initial color & size: The Main / Default Product Color is ALWAYS loaded first (Req #1)
  const initialGroup = useMemo(() => {
    return (
      colorGroups.find((g) => g.colorName.toLowerCase() === defaultColorName.toLowerCase()) ||
      colorGroups[0] ||
      null
    );
  }, [colorGroups, defaultColorName]);

  const initialVariant = useMemo(() => {
    if (!initialGroup || initialGroup.variants.length === 0) return null;
    return (
      initialGroup.variants.find((v) => v.stock === undefined || Number(v.stock) > 0) ||
      initialGroup.variants[0] ||
      null
    );
  }, [initialGroup]);

  const [selectedColor, setSelectedColor] = useState<string>(defaultColorName);
  const [selectedSize, setSelectedSize] = useState<string>(() => initialVariant?.size || "");
  const [validationError, setValidationError] = useState<string>("");
  const [activeDetailTab, setActiveDetailTab] = useState<"specifications" | "description" | "highlights">("specifications");
  const [isDescExpanded, setIsDescExpanded] = useState<boolean>(true);
  const [isSpecsExpanded, setIsSpecsExpanded] = useState<boolean>(true);
  const [isHighlightsExpanded, setIsHighlightsExpanded] = useState<boolean>(true);

  // Sync selectedColor and selectedSize if defaultColorName / initialVariant resolves
  useEffect(() => {
    if (!selectedColor && defaultColorName) {
      setSelectedColor(defaultColorName);
    }
    if (!selectedSize && initialVariant?.size) {
      setSelectedSize(initialVariant.size);
    }
  }, [defaultColorName, selectedColor, initialVariant, selectedSize]);

  // Active color group - ONLY active if a color is explicitly selected
  const currentColorGroup = useMemo(() => {
    if (!selectedColor) return null;
    return (
      colorGroups.find((g) => g.colorName.toLowerCase() === selectedColor.toLowerCase()) ||
      null
    );
  }, [colorGroups, selectedColor]);

  // Auto-select size on mount or when returning from Buy Now / checkout
  useEffect(() => {
    if (!currentColorGroup || currentColorGroup.variants.length === 0) return;

    // A. If an item for this product is already in the cart, prioritize that variant!
    if (inCartVariants.length > 0 && !selectedSize) {
      const matchInColor = inCartVariants.find(it =>
        (it.selected_color || "").toLowerCase() === currentColorGroup.colorName.toLowerCase()
      ) || inCartVariants[0];

      if (matchInColor) {
        if (matchInColor.selected_color && matchInColor.selected_color.toLowerCase() !== selectedColor.toLowerCase()) {
          setSelectedColor(matchInColor.selected_color);
        }
        if (matchInColor.selected_size) {
          setSelectedSize(matchInColor.selected_size);
          return;
        }
      }
    }

    // B. Otherwise auto-select the first in-stock variant size so customer immediately sees accurate pricing/stock
    if (!selectedSize) {
      const firstInStock = currentColorGroup.variants.find(
        (v) => v.stock === undefined || Number(v.stock) > 0
      ) || currentColorGroup.variants[0];

      if (firstInStock?.size) {
        setSelectedSize(firstInStock.size);
      }
    }
  }, [currentColorGroup, inCartVariants, selectedSize, selectedColor]);

  // Exact selected variant combination
  const selectedVariant = useMemo(() => {
    if (!currentColorGroup || !selectedSize) return null;
    return (
      currentColorGroup.variants.find(
        (v) => (v.size || "").toLowerCase() === selectedSize.toLowerCase()
      ) || null
    );
  }, [currentColorGroup, selectedSize]);

  // Handle color change:
  // When customer clicks another color:
  // Black -> Red:
  // Selected Color = Red, Main Image = Red image, Gallery = Red gallery, Sizes = Red sizes, Price/Stock = Red price/stock.
  // The newly selected color becomes active.
  // The color selector ordering itself remains: Black, Red, Olive Green, Navy Blue.
  const handleColorChange = (newColor: string) => {
    if (!newColor || selectedColor.toLowerCase() === newColor.toLowerCase()) {
      return;
    }

    setSelectedColor(newColor);
    setValidationError("");

    const newGroup = colorGroups.find((g) => g.colorName.toLowerCase() === newColor.toLowerCase());
    if (newGroup && selectedSize) {
      const matched = newGroup.variants.find(
        (v) => (v.size || "").toLowerCase() === selectedSize.toLowerCase()
      );
      if (matched && (matched.stock === undefined || Number(matched.stock) > 0)) {
        // Size preserved
      } else {
        setSelectedSize("");
      }
    }
  };

  // Handle size selection
  const handleSizeSelect = (newSize: string) => {
    setSelectedSize(newSize);
    setValidationError("");
  };

  // Color-specific gallery images for the main hero carousel
  // When page loads with the main product color selected, displays that color's primary image and gallery!
  const images = useMemo(() => {
    if (currentColorGroup && currentColorGroup.gallery.length > 0) {
      if (selectedVariant?.image_url && currentColorGroup.gallery.includes(selectedVariant.image_url)) {
        return [
          selectedVariant.image_url,
          ...currentColorGroup.gallery.filter((img) => img !== selectedVariant.image_url),
        ];
      }
      return currentColorGroup.gallery;
    }

    if (currentColorGroup?.thumbnail) {
      return [currentColorGroup.thumbnail];
    }

    // Default: Show the main parent product images
    const parentImages = normalizeProductImages(product);
    if (parentImages.length > 0) {
      return parentImages;
    }

    return [product.image_url || "/placeholder.jpg"].filter(Boolean);
  }, [currentColorGroup, selectedVariant, product]);

  // Price & MRP
  const displayPrice = selectedVariant
    ? selectedVariant.price
    : currentColorGroup
      ? currentColorGroup.basePrice
      : product.price;

  const displayMrp = selectedVariant && selectedVariant.mrp
    ? selectedVariant.mrp
    : currentColorGroup
      ? currentColorGroup.baseMrp
      : product.mrp;

  const hasDiscount = displayMrp && displayMrp > displayPrice;
  const discountPercent = hasDiscount ? Math.round(((displayMrp! - displayPrice) / displayMrp!) * 100) : 0;

  // Stock status
  const isCurrentVariantInStock = useMemo(() => {
    if (selectedVariant) {
      return selectedVariant.stock !== undefined ? Number(selectedVariant.stock) > 0 : true;
    }
    if (hasVariants) {
      return currentColorGroup ? currentColorGroup.isAvailable : true;
    }
    return product.stock !== undefined ? Number(product.stock) > 0 : true;
  }, [selectedVariant, hasVariants, currentColorGroup, product.stock]);

  // Computed product object for Cart & Checkout
  const computedProduct = useMemo(() => {
    const pkgName = selectedVariant
      ? (selectedColor ? `${selectedColor} / ${selectedSize}` : selectedSize)
      : (selectedColor || "Standard");

    const pkgImg =
      selectedVariant?.image_url ||
      currentColorGroup?.thumbnail ||
      images[0] ||
      product.image_url;

    const skuVal = selectedVariant?.sku || product.sku || "";

    return {
      ...product,
      price: displayPrice,
      mrp: displayMrp,
      stock: selectedVariant?.stock !== undefined ? selectedVariant.stock : (currentColorGroup?.isAvailable ? 20 : 0),
      name: selectedVariant
        ? `${product.name} (${selectedColor ? `${selectedColor} - ` : ''}${selectedSize})`
        : product.name,
      package_name: pkgName,
      variant_id: selectedVariant?.id,
      selected_color: selectedColor,
      selected_size: selectedSize,
      selected_sku: skuVal,
      selected_image: pkgImg,
      image_url: pkgImg,
      cart_item_key: `${product.id}_${selectedVariant?.id || pkgName}`,
    };
  }, [
    product,
    selectedVariant,
    selectedColor,
    selectedSize,
    displayPrice,
    displayMrp,
    currentColorGroup,
    images,
  ]);

  // Virtual Try-On Centralized Product Eligibility
  const tryOnEligibility = useMemo(() => {
    return evaluateProductTryOnEligibility(product, selectedVariant);
  }, [product, selectedVariant]);

  const tryOnUrl = useMemo(() => {
    const params = new URLSearchParams();
    params.set("productId", String(product.id));
    if (selectedColor && selectedColor !== "Default") {
      params.set("color", selectedColor);
    }
    if (selectedSize && selectedSize !== "Free Size") {
      params.set("size", selectedSize);
    }
    if (selectedVariant?.id) {
      params.set("variantId", String(selectedVariant.id));
    }
    return `/virtual-try-on?${params.toString()}`;
  }, [product.id, selectedColor, selectedSize, selectedVariant]);

  // Validation before Add to Cart or Buy Now
  const handleValidateAndProceed = () => {
    if (hasVariants) {
      if (hasMultipleColors && !selectedColor) {
        setValidationError("Please select a color variant");
        const el = document.getElementById("color-selection-section");
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      if (!selectedSize || !selectedVariant) {
        setValidationError("Please select a size");
        const el = document.getElementById("size-selection-section");
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        return false;
      }
      if (selectedVariant.stock !== undefined && Number(selectedVariant.stock) <= 0) {
        setValidationError("Selected variant is out of stock");
        return false;
      }
    }
    setValidationError("");
    return true;
  };

  const [reviews, setReviews] = useState<PublicReview[]>(initialReviews);
  const [userReview, setUserReview] = useState<PublicReview | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    async function fetchReviews() {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(
          `/api/reviews?productId=${encodeURIComponent(String(product.id))}`,
          { headers, cache: "no-store" }
        );
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.success) {
          if (Array.isArray(json.reviews)) setReviews(json.reviews);
          setUserReview(json.userReview ?? null);
        }
      } catch {
        // Retain initialReviews SSR state if network hiccups
      }
    }
    fetchReviews();
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  const queryClient = useContext(QueryClientContext);
  const primaryHeroImage = images[0] || product.image_url || null;

  // Hydrate L1 cache, preload hero visual cleanly, and dismiss full-screen product loader
  useEffect(() => {
    if (!product?.id) return;
    const pid = String(product.id);
    const wasAlreadyCached = hasFreshCachedProductDetail(pid);

    setCachedProductDetail(product, initialReviews);
    if (queryClient) {
      try {
        queryClient.setQueryData(["product", pid], product);
      } catch {
        // Non-fatal if cache update fails
      }
    }

    if (wasAlreadyCached) {
      completeProductNavigation(pid);
      return;
    }

    let cancelled = false;
    preloadProductImage(primaryHeroImage, PRODUCT_IMAGE_PRELOAD_DEADLINE_MS).finally(() => {
      if (!cancelled) {
        completeProductNavigation(pid);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [product, initialReviews, primaryHeroImage, queryClient]);

  // Record product view behavioral signal for cross-platform personalization & recently viewed
  useEffect(() => {
    if (product?.id) {
      trackRecommendationEvent({
        eventType: "product_viewed",
        productId: product.id,
        categoryId: product.category_id,
      }).catch(() => { });
    }
  }, [product?.id, product?.category_id]);

  const ratingBreakdown = useMemo(() => computeRatingBreakdown(reviews), [reviews]);

  const averageRating = useMemo(() => {
    if (ratingBreakdown.count > 0) return ratingBreakdown.average;
    return Number(product.rating || 0);
  }, [ratingBreakdown, product.rating]);

  const totalReviewCount = ratingBreakdown.count > 0 ? ratingBreakdown.count : Number(product.review_count || 0);
  const starCounts = ratingBreakdown.breakdown;

  const handleReviewSubmitted = (saved: PublicReview) => {
    setUserReview(saved);
    setReviews((prev) => {
      const idx = prev.findIndex(
        (item) =>
          (item.id && saved.id && String(item.id) === String(saved.id)) ||
          (item.user_id && saved.user_id && String(item.user_id) === String(saved.user_id))
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = saved;
        return next;
      }
      return [saved, ...prev];
    });
  };

  const [isDropNotified, setIsDropNotified] = useState(false);
  const [dropToast, setDropToast] = useState("");
  const [videoProofOpen, setVideoProofOpen] = useState(false);

  const videoProofInfo = useMemo(
    () =>
      parseProductVideoProof(
        product.video_proof_url || (product.specifications as any)?.video_proof_url
      ),
    [product.video_proof_url, product.specifications]
  );

  const isNewDrop = false;
  const isLive = true;
  const isUpcomingDrop = false;
  const dropStatusInfo = { label: "", badgeLabel: "", dateText: "", isLive: true, targetDate: null as Date | null, countdownLabel: "" };

  const handleNotifyDrop = () => {
    setIsDropNotified(true);
    setDropToast(`🔔 VIP Launch Alert Registered! We'll notify you as soon as ${product.name} drops.`);
    setTimeout(() => setDropToast(""), 4500);
  };

  return (
    <div className="bg-black text-white relative">
      <PdpStickyTopSummary
        productName={product.name}
        thumbnailUrl={primaryHeroImage}
        selectedColor={selectedColor}
        displayPrice={displayPrice}
        displayMrp={displayMrp}
        hasDiscount={Boolean(hasDiscount)}
        discountPercent={discountPercent}
        hasVariants={hasVariants}
      />

      <RealVideoProofModal
        isOpen={videoProofOpen}
        onClose={() => setVideoProofOpen(false)}
        videoInfo={videoProofInfo}
        productName={product.name}
        isNativeApp={isNativeApp}
      />

      {dropToast && (
        <div className="sticky top-[68px] z-50 bg-emerald-950/90 border-b border-emerald-500/50 backdrop-blur-xl px-4 py-3 text-center text-xs font-black text-emerald-200 animate-in fade-in slide-in-from-top-2 duration-300">
          {dropToast}
        </div>
      )}

      <div className="mx-auto max-w-[1440px] px-3.5 pt-2.5 pb-6 md:px-8 lg:py-10">
        <div className="grid grid-cols-1 gap-3.5 sm:gap-6 lg:gap-12 lg:grid-cols-12 lg:items-start">

          {/* LEFT COLUMN: Interactive Image Carousel */}
          <div className="lg:col-span-7 lg:sticky lg:top-24">
            <div className="flex flex-col gap-2">
              {/* Image Carousel with Flipkart-style Top-Right Wishlist & Share Actions */}
              <ProductImageCarousel
                images={images}
                fallbackImages={normalizeProductImages(product)}
                productName={product.name}
                topRightAction={
                  <div className="flex flex-col items-center gap-2">
                    <WishlistButton product={product} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const pricing = getProductDisplayPricing(product);
                        void shareProfessionally(
                          buildProductSharePayload({
                            id: product.id,
                            name: product.name,
                            brand: product.brand,
                            price: pricing.price,
                            mrp: pricing.mrp,
                            image_url: product.image_url,
                            images,
                          })
                        );
                      }}
                      aria-label="Share this product"
                      title="Share product"
                      className={`flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border backdrop-blur-md shadow-md transition-all active:scale-90 cursor-pointer ${isNativeApp
                          ? "bg-[#FFFFFF]/95 border-[#93C5FD] text-[#14120F] hover:bg-[#EFF8FF]"
                          : "bg-black/65 border-white/20 text-white hover:bg-black/85"
                        }`}
                    >
                      <Share2 className="h-4 w-4" strokeWidth={2.25} />
                    </button>
                  </div>
                }
              />

              {/* Real Product & Packaging Video Proof Pill Banner (Bright Coral Signature Edition) */}
              {videoProofInfo && (
                <button
                  type="button"
                  onClick={() => setVideoProofOpen(true)}
                  aria-label="Watch product video and quality proof in ZebAlpha"
                  style={{
                    boxShadow:
                      "0 8px 26px -6px rgba(255, 95, 86, 0.44), 0 2px 10px -2px rgba(255, 111, 97, 0.26), inset 0 1px 1px rgba(255, 255, 255, 0.96)",
                  }}
                  className="group relative mt-1 w-full overflow-hidden rounded-full border-[1.5px] border-[#FF6F61]/85 bg-[#FFFFFF] px-2.5 py-2.5 sm:px-3.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-3 transition-all duration-200 hover:-translate-y-[1px] hover:border-[#FF5252] active:scale-[0.985] cursor-pointer"
                >
                  {/* Left Bright Coral Organic Ribbon Waves & Motion Accents */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 150 76"
                    preserveAspectRatio="none"
                    className="pointer-events-none select-none absolute left-0 inset-y-0 h-full w-28 sm:w-36"
                    fill="none"
                  >
                    <defs>
                      <linearGradient id="zaCoralWaveL1" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#FF8E7F" stopOpacity="0.48" />
                        <stop offset="100%" stopColor="#FF6B5B" stopOpacity="0.12" />
                      </linearGradient>
                      <linearGradient id="zaCoralWaveL2" x1="0%" y1="100%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#FF4F5A" stopOpacity="0.92" />
                        <stop offset="60%" stopColor="#FF6F61" stopOpacity="0.58" />
                        <stop offset="100%" stopColor="#FFA094" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M0 30C22 34 38 52 72 58C104 64 128 62 150 76H0V30Z"
                      fill="url(#zaCoralWaveL1)"
                    />
                    <path
                      d="M0 44C18 46 34 60 64 66C92 71 114 70 132 76H0V44Z"
                      fill="url(#zaCoralWaveL2)"
                    />
                    {/* Playful coral motion accents top-left */}
                    <path
                      d="M21 15L26 22"
                      stroke="#FF5252"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M14 23L21 26"
                      stroke="#FF6F61"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                    <path
                      d="M11 33L12.6 36.4L16 38L12.6 39.6L11 43L9.4 39.6L6 38L9.4 36.4L11 33Z"
                      fill="#FF7A68"
                      fillOpacity="0.72"
                    />
                  </svg>

                  {/* Right Bright Coral Organic Ribbon Waves */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 150 76"
                    preserveAspectRatio="none"
                    className="pointer-events-none select-none absolute right-0 inset-y-0 h-full w-28 sm:w-36"
                    fill="none"
                  >
                    <defs>
                      <linearGradient id="zaCoralWaveR1" x1="100%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#FF8E7F" stopOpacity="0.48" />
                        <stop offset="100%" stopColor="#FF6B5B" stopOpacity="0.1" />
                      </linearGradient>
                      <linearGradient id="zaCoralWaveR2" x1="100%" y1="100%" x2="0%" y2="0%">
                        <stop offset="0%" stopColor="#FF4F5A" stopOpacity="0.9" />
                        <stop offset="60%" stopColor="#FF6F61" stopOpacity="0.55" />
                        <stop offset="100%" stopColor="#FFA094" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M150 28C124 38 104 42 74 54C46 65 26 66 4 76H150V28Z"
                      fill="url(#zaCoralWaveR1)"
                    />
                    <path
                      d="M150 42C130 50 110 54 84 62C60 69 40 70 22 76H150V42Z"
                      fill="url(#zaCoralWaveR2)"
                    />
                    <path
                      d="M90 14L91.8 18.2L96 20L91.8 21.8L90 26L88.2 21.8L84 20L88.2 18.2L90 14Z"
                      fill="#FF7A68"
                      fillOpacity="0.75"
                    />
                    <path
                      d="M78 30L79.1 32.4L81.5 33.5L79.1 34.6L78 37L76.9 34.6L74.5 33.5L76.9 32.4L78 30Z"
                      fill="#FF9B8C"
                      fillOpacity="0.7"
                    />
                  </svg>

                  {/* Left: Rounded-Square Bright Coral Play Icon + Pulsing Gold Badge (2nd Pic Style) + Divider */}
                  <div className="relative z-10 flex items-center gap-2 sm:gap-3 shrink-0 pl-0.5 sm:pl-1">
                    <span
                      data-photo-overlay="true"
                      className="relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-br from-[#FF7E6B] via-[#FF5E57] to-[#FF4252] text-white shadow-[0_5px_14px_rgba(255,82,82,0.45)] transition-transform duration-200 group-hover:scale-105"
                    >
                      <Play className="h-[18px] w-[18px] sm:h-5 sm:w-5 fill-white text-white ml-0.5" />
                      <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#38BDF8] opacity-75" />
                        <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#1A63F5] border-[1.75px] border-white shadow-sm" />
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-7 sm:h-8 w-[1.5px] shrink-0 rounded-full bg-[#14120F]/75"
                    />
                  </div>

                  {/* Center: Signature Typography + Bright Coral Verified Shield */}
                  <div className="relative z-10 flex-1 min-w-0 flex flex-col items-center justify-center text-center px-0.5 sm:px-1">
                    <div className="flex items-center justify-center flex-wrap gap-x-1 gap-y-0.5 leading-tight">
                      <span className="text-[11px] sm:text-[14px] md:text-[15px] font-extrabold tracking-tight text-[#14120F]">
                        watch products video &amp;
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="text-[11.5px] sm:text-[14.5px] md:text-[15.5px] font-black italic tracking-tight text-[#FF5252]">
                          qualityproof
                        </span>
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 24 24"
                          className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 drop-shadow-[0_2px_4px_rgba(255,82,82,0.38)]"
                          fill="none"
                        >
                          <defs>
                            <linearGradient id="zaCoralShield" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#FF7E6B" />
                              <stop offset="100%" stopColor="#FF4252" />
                            </linearGradient>
                          </defs>
                          <path
                            d="M12 2L4.5 5.2V11.3C4.5 16.3 7.7 20.8 12 22C16.3 20.8 19.5 16.3 19.5 11.3V5.2L12 2Z"
                            fill="url(#zaCoralShield)"
                          />
                          <path
                            d="M8.8 12.1L11 14.3L15.4 9.7"
                            stroke="#FFFFFF"
                            strokeWidth="2.3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-center gap-2 w-full">
                      <span
                        aria-hidden="true"
                        className="h-[1px] w-4 sm:w-8 bg-[#14120F]/50 rounded-full"
                      />
                      <span className="text-[10px] sm:text-[11.5px] font-semibold tracking-wide text-[#3D332E] whitespace-nowrap">
                        just in ZebAlpha
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-[1px] w-4 sm:w-8 bg-[#14120F]/50 rounded-full"
                      />
                    </div>
                  </div>

                  {/* Right: Circular Jet-Black Chevron Action Button */}
                  <span
                    data-photo-overlay="true"
                    className="relative z-10 flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-full bg-[#14120F] text-white ring-[2.5px] ring-white shadow-[0_4px_12px_rgba(20,18,15,0.24)] transition-transform duration-200 group-hover:scale-105"
                  >
                    <ChevronRight
                      className="h-4 w-4 sm:h-5 sm:w-5 text-white transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={2.75}
                    />
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Product Info */}
          <div className="lg:col-span-5 space-y-3.5 sm:space-y-5 lg:space-y-8">
            {/* Breadcrumbs */}
            <nav className="flex items-center gap-1.5 text-[11px] sm:text-xs font-bold text-zinc-400 uppercase tracking-widest">
              <span>Home</span> <ChevronRight size={12} aria-hidden="true" />
              <span>{product.category_name || "Products"}</span> <ChevronRight size={12} aria-hidden="true" />
              <span className="text-white truncate text-[10px] sm:text-xs">{product.name}</span>
            </nav>

            <div className="space-y-1.5 sm:space-y-2.5">
              {isNewDrop && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black uppercase tracking-wider ${isLive
                      ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                      : "border border-amber-500/30 bg-amber-500/10 text-amber-400"
                    }`}>
                    {isLive && <Flame className="h-3.5 w-3.5 text-emerald-400 fill-emerald-400" />}
                    {dropStatusInfo.badgeLabel}
                  </span>
                  <span className="text-xs font-bold text-zinc-400">
                    • {dropStatusInfo.dateText}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-[11px] sm:text-xs font-black tracking-widest text-zinc-400 uppercase">
                  {product.brand || "ZEBALPHA"}
                </span>
                {product.seller_store_active && product.seller_store_slug && (
                  <Link
                    href={`/store/${product.seller_store_slug}`}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-black transition-all ${
                      isNativeApp
                        ? "border-[#93C5FD] bg-[#EFF8FF] text-[#1A63F5] hover:bg-[#DBEAFE] hover:text-[#14120F]"
                        : "border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
                    }`}
                  >
                    <Store size={12} />
                    <span>Visit {cleanSellerName} Store</span>
                    <ArrowRight size={11} />
                  </Link>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-white md:text-3xl leading-snug">
                {product.name}
              </h1>
              <a
                href="#reviews"
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-black transition cursor-pointer ${isNativeApp
                    ? "border-[#93C5FD] bg-[#FFFFFF] text-[#111111] hover:bg-[#EFF8FF]"
                    : "border-zinc-800 bg-zinc-950 text-white hover:border-zinc-600"
                  }`}
              >
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <Star size={13} className="fill-amber-400 text-amber-400" aria-hidden="true" />
                  <span className={isNativeApp ? "text-[#111111]" : "text-white"}>
                    {totalReviewCount > 0 ? averageRating.toFixed(1) : "Be first"}
                  </span>
                </span>
                <span className={isNativeApp ? "text-[#475569] font-bold" : "text-zinc-400 font-bold"}>
                  {totalReviewCount > 0
                    ? `• ${totalReviewCount} review${totalReviewCount === 1 ? "" : "s"}`
                    : "• Rate this product"}
                </span>
              </a>
            </div>

            {isUpcomingDrop && (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-2">
                <div className="flex items-center gap-2 text-amber-400 font-black text-xs uppercase tracking-wider">
                  ⚡ Upcoming Exclusive Drop • {dropStatusInfo.dateText}
                </div>
                <p className="text-xs text-zinc-300 font-medium leading-relaxed">
                  This product is currently in upcoming preview stage and will be available for direct orders upon launch date. Click &quot;Notify Me on Drop&quot; to receive instant VIP launch alerts!
                </p>
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-3xl sm:text-4xl font-black text-white">₹{displayPrice}</span>
                {hasDiscount && (
                  <>
                    <span className="text-base sm:text-lg font-bold text-zinc-500 line-through">₹{displayMrp}</span>
                    <span className="text-xs sm:text-sm font-black text-white bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-lg">{discountPercent}% OFF</span>
                  </>
                )}
              </div>
              <p className="text-xs font-bold text-zinc-400">
                {isUpcomingDrop ? "Preview Price (Inclusive of all taxes)" : "Special Price including all taxes"}
              </p>

              {/* Meesho-Style 1st Order Instant Price Hook (Only shown to eligible 1st-time buyers) */}
              {!firstOrderLoading &&
                !isUpcomingDrop &&
                firstOrderConfig.isActive &&
                isFirstOrderEligible &&
                firstOrderConfig.discountAmount > 0 && (
                  <div
                    className={`mt-2.5 flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${isNativeApp
                        ? "border-[#93C5FD] bg-gradient-to-r from-[#EFF8FF] via-white to-[#DBEAFE]/80 shadow-[0_4px_16px_rgba(26,99,245,0.08)]"
                        : "border-emerald-500/35 bg-gradient-to-r from-emerald-950/55 via-zinc-900/90 to-zinc-950"
                      }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        data-photo-overlay="true"
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${isNativeApp
                            ? "bg-gradient-to-br from-[#2563EB] to-[#0EA5E9]"
                            : "bg-emerald-600"
                          }`}
                      >
                        <Gift size={15} strokeWidth={2.4} />
                      </span>
                      <div className="min-w-0">
                        {displayPrice >= firstOrderConfig.minOrderAmount ? (
                          <>
                            <p
                              className={`text-xs sm:text-sm font-black leading-tight ${isNativeApp ? "text-[#0B1F3A]" : "text-emerald-300"
                                }`}
                            >
                              ₹{Math.max(0, displayPrice - firstOrderConfig.discountAmount).toLocaleString("en-IN")}{" "}
                              <span
                                className={`font-bold text-[11px] ${isNativeApp ? "text-[#1A63F5]" : "text-white"
                                  }`}
                              >
                                with {firstOrderConfig.badgeText}
                              </span>
                            </p>
                            <p
                              className={`text-[10px] sm:text-[11px] font-semibold mt-0.5 ${isNativeApp ? "text-slate-600" : "text-zinc-400"
                                }`}
                            >
                              Flat ₹{firstOrderConfig.discountAmount} OFF auto-applied at checkout
                            </p>
                          </>
                        ) : (
                          <>
                            <p
                              className={`text-xs sm:text-sm font-black leading-tight ${isNativeApp ? "text-[#0B1F3A]" : "text-emerald-300"
                                }`}
                            >
                              {firstOrderConfig.badgeText}: Flat ₹{firstOrderConfig.discountAmount} OFF
                            </p>
                            <p
                              className={`text-[10px] sm:text-[11px] font-semibold mt-0.5 ${isNativeApp ? "text-slate-600" : "text-zinc-400"
                                }`}
                            >
                              Add ₹{(firstOrderConfig.minOrderAmount - displayPrice).toLocaleString("en-IN")} more in cart (Min ₹{firstOrderConfig.minOrderAmount}) to unlock
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-lg border px-2 py-1 font-mono text-[10px] font-black uppercase tracking-wider ${isNativeApp
                          ? "border-[#93C5FD] bg-white text-[#1D4ED8]"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                        }`}
                    >
                      {firstOrderConfig.code}
                    </span>
                  </div>
                )}
            </div>

            {hasVariants && (
              <PackageSelection
                packages={normalizedPackages}
                selectedColor={selectedColor}
                selectedSize={selectedSize}
                selectedVariant={selectedVariant}
                onColorChange={handleColorChange}
                onSizeSelect={handleSizeSelect}
                colorGroups={colorGroups}
                fallbackImage={primaryHeroImage}
                defaultColorName={defaultColorName}
                sizeChart={(product.specifications as any)?.size_chart}
                validationError={validationError}
                displayPrice={displayPrice}
                displayMrp={displayMrp}
                inCartVariants={inCartVariants}
                isFootwear={isFootwear}
              />
            )}

            {/* VIRTUAL TRY-ON BUTTON - Coming Soon (07/07/2027) */}
            {tryOnEligibility.isEligible && (
              <div className="pt-2 pb-1">
                <VirtualTryOnButton
                  href={tryOnUrl}
                  label="TRY IT ON"
                  subtitle="Coming Soon • Launching 07/07/2027"
                  variant="pdp"
                />
              </div>
            )}

            {/* Action Buttons: [ Add to Cart ] [ Buy Now ] - Visible exclusively on desktop (hidden on mobile to prevent double sticky buttons) */}
            <div className="pt-2 hidden lg:block">
              {isUpcomingDrop ? (
                <button
                  type="button"
                  onClick={handleNotifyDrop}
                  className={`flex h-14 sm:h-16 w-full items-center justify-center gap-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all active:scale-95 cursor-pointer shadow-xl ${isDropNotified
                      ? "bg-emerald-950 text-emerald-400 border border-emerald-800 cursor-default"
                      : "bg-white text-black hover:bg-neutral-200 shadow-white/10"
                    }`}
                >
                  {isDropNotified ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      Registered for Drop
                    </>
                  ) : (
                    <>
                      <Bell className="h-5 w-5" />
                      Notify Me on Drop ⚡
                    </>
                  )}
                </button>
              ) : isCurrentVariantInStock ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4">
                  <AddToCartButton
                    product={computedProduct}
                    onBeforeAdd={handleValidateAndProceed}
                    className="flex h-14 sm:h-16 items-center justify-center gap-2 rounded-2xl bg-zinc-900 border border-zinc-800 text-xs sm:text-sm font-black uppercase tracking-widest text-white shadow-xl hover:bg-zinc-800 active:scale-95 cursor-pointer"
                  />
                  <BuyNowButton
                    product={computedProduct}
                    onBeforeBuy={handleValidateAndProceed}
                    className="flex h-14 sm:h-16 w-full items-center justify-center gap-2 rounded-2xl bg-white text-xs sm:text-sm font-black uppercase tracking-widest text-black shadow-xl shadow-white/10 transition-all hover:bg-zinc-200 active:scale-95 cursor-pointer"
                  />
                </div>
              ) : (
                <button disabled className="flex h-14 sm:h-16 w-full items-center justify-center rounded-2xl bg-zinc-900 text-sm font-black uppercase tracking-widest text-zinc-500 border border-zinc-800 cursor-not-allowed">
                  Out of Stock
                </button>
              )}
            </div>

            {/* Real Dynamic Delivery Estimation + Clean Horizontal Trust Pills (Video 00:09 Style) */}
            <div className="pt-2 space-y-2.5">
              <DeliveryEstimateWidget
                productId={product.id}
                sellerId={product.seller_id}
              />

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
                <div
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] font-bold shrink-0 ${
                    isNativeApp
                      ? "bg-[#FFFFFF] border-neutral-200 text-[#14120F]"
                      : "bg-zinc-950 border-zinc-800 text-zinc-200"
                  }`}
                >
                  <RefreshCcw className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                  <span>7-Day Return</span>
                </div>
                <div
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] font-bold shrink-0 ${
                    isNativeApp
                      ? "bg-[#FFFFFF] border-neutral-200 text-[#14120F]"
                      : "bg-zinc-950 border-zinc-800 text-zinc-200"
                  }`}
                >
                  <Truck className="h-3.5 w-3.5 text-[#15803D] shrink-0" />
                  <span>Cash on Delivery</span>
                </div>
                <div
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11.5px] font-bold shrink-0 ${
                    isNativeApp
                      ? "bg-[#FFFFFF] border-neutral-200 text-[#14120F]"
                      : "bg-zinc-950 border-zinc-800 text-zinc-200"
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                  <span>ZebAlpha Assured</span>
                </div>
              </div>
            </div>

            {/* Available Offers */}
            {product.offers && product.offers.length > 0 && (
              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <h3 className="text-base font-black text-white">Available Offers</h3>
                <div className="space-y-3">
                  {product.offers.map((offer, i) => (
                    <div key={i} className="flex gap-3 text-sm font-medium text-zinc-300">
                      <Tag className="shrink-0 text-white mt-0.5" size={16} />
                      <span>{offer} <span className="text-zinc-400 underline font-black cursor-pointer ml-1 text-xs">T&C</span></span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Flipkart-Style Collapsible Product Highlights & All Details Accordions (Video 00:14-00:17) */}
            <div
              className={`pt-2 border-t divide-y ${
                isNativeApp
                  ? "border-neutral-200 divide-neutral-200"
                  : "border-zinc-800 divide-zinc-800"
              }`}
            >
              {/* Accordion 1: Product highlights (2-column clean key/value grid) */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsHighlightsExpanded(!isHighlightsExpanded)}
                  aria-expanded={isHighlightsExpanded}
                  className="flex w-full items-center justify-between py-3.5 text-left cursor-pointer select-none"
                >
                  <div>
                    <h3
                      className={`text-[15px] sm:text-base font-extrabold leading-tight ${
                        isNativeApp ? "text-[#14120F]" : "text-white"
                      }`}
                    >
                      Product highlights
                    </h3>
                    <p
                      className={`text-xs mt-0.5 ${
                        isNativeApp ? "text-neutral-500" : "text-zinc-400"
                      }`}
                    >
                      Key features, specifications and more
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 transition-transform duration-200 ${
                      isNativeApp ? "text-neutral-600" : "text-zinc-400"
                    } ${isHighlightsExpanded ? "rotate-180" : ""}`}
                  />
                </button>

                {isHighlightsExpanded && (
                  <div className="pb-4 pt-1 animate-in fade-in duration-150">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-3.5">
                      {selectedColor &&
                        selectedColor !== "Default" &&
                        selectedColor !== "Standard" && (
                          <div className="flex flex-col">
                            <span
                              className={`text-[11.5px] font-medium ${
                                isNativeApp ? "text-neutral-500" : "text-zinc-400"
                              }`}
                            >
                              Color
                            </span>
                            <span
                              className={`text-[13.5px] font-bold capitalize mt-0.5 ${
                                isNativeApp ? "text-[#14120F]" : "text-white"
                              }`}
                            >
                              {selectedColor}
                            </span>
                          </div>
                        )}
                      {sanitizedSpecs.slice(0, 6).map((item) => (
                        <div key={item.key} className="flex flex-col">
                          <span
                            className={`text-[11.5px] font-medium ${
                              isNativeApp ? "text-neutral-500" : "text-zinc-400"
                            }`}
                          >
                            {item.label}
                          </span>
                          <span
                            className={`text-[13.5px] font-bold capitalize mt-0.5 ${
                              isNativeApp ? "text-[#14120F]" : "text-white"
                            }`}
                          >
                            {item.value}
                          </span>
                        </div>
                      ))}
                      {sanitizedSpecs.length === 0 && (
                        <>
                          <div className="flex flex-col">
                            <span className="text-[11.5px] text-neutral-500">Quality</span>
                            <span
                              className={`text-[13.5px] font-bold mt-0.5 ${
                                isNativeApp ? "text-[#14120F]" : "text-white"
                              }`}
                            >
                              100% Genuine Verified
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[11.5px] text-neutral-500">Origin</span>
                            <span
                              className={`text-[13.5px] font-bold mt-0.5 ${
                                isNativeApp ? "text-[#14120F]" : "text-white"
                              }`}
                            >
                              {originCountry}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Accordion 2: All details (Specifications | Description | Manufacturer Info sub-pills) */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsSpecsExpanded(!isSpecsExpanded)}
                  aria-expanded={isSpecsExpanded}
                  className="flex w-full items-center justify-between py-3.5 text-left cursor-pointer select-none"
                >
                  <div>
                    <h3
                      className={`text-[15px] sm:text-base font-extrabold leading-tight ${
                        isNativeApp ? "text-[#14120F]" : "text-white"
                      }`}
                    >
                      All details
                    </h3>
                    <p
                      className={`text-xs mt-0.5 ${
                        isNativeApp ? "text-neutral-500" : "text-zinc-400"
                      }`}
                    >
                      Features, description and more
                    </p>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 transition-transform duration-200 ${
                      isNativeApp ? "text-neutral-600" : "text-zinc-400"
                    } ${isSpecsExpanded ? "rotate-180" : ""}`}
                  />
                </button>

                {isSpecsExpanded && (
                  <div className="pb-4 pt-1 space-y-3.5 animate-in fade-in duration-150">
                    {/* Sub-Pills (Exact Video 00:17 Style) */}
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                      <button
                        type="button"
                        onClick={() => setActiveDetailTab("specifications")}
                        data-photo-overlay={activeDetailTab === "specifications" ? "true" : undefined}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                          activeDetailTab === "specifications"
                            ? "bg-[#14120F] text-white"
                            : isNativeApp
                              ? "bg-white border border-neutral-200 text-neutral-700"
                              : "bg-zinc-900 border border-zinc-700 text-zinc-300"
                        }`}
                      >
                        Specifications
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDetailTab("description")}
                        data-photo-overlay={activeDetailTab === "description" ? "true" : undefined}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                          activeDetailTab === "description"
                            ? "bg-[#14120F] text-white"
                            : isNativeApp
                              ? "bg-white border border-neutral-200 text-neutral-700"
                              : "bg-zinc-900 border border-zinc-700 text-zinc-300"
                        }`}
                      >
                        Description
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDetailTab("highlights")}
                        data-photo-overlay={activeDetailTab === "highlights" ? "true" : undefined}
                        className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                          activeDetailTab === "highlights"
                            ? "bg-[#14120F] text-white"
                            : isNativeApp
                              ? "bg-white border border-neutral-200 text-neutral-700"
                              : "bg-zinc-900 border border-zinc-700 text-zinc-300"
                        }`}
                      >
                        Manufacturer Info
                      </button>
                    </div>

                    {activeDetailTab === "specifications" && (
                      <div className="space-y-3">
                        <h4
                          className={`text-sm font-extrabold ${
                            isNativeApp ? "text-[#14120F]" : "text-white"
                          }`}
                        >
                          General
                        </h4>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                          <div className="flex flex-col">
                            <span className="text-[11.5px] text-neutral-500">Brand</span>
                            <span
                              className={`text-[13px] font-semibold mt-0.5 ${
                                isNativeApp ? "text-[#14120F]" : "text-white"
                              }`}
                            >
                              {product.brand || "ZEBALPHA"}
                            </span>
                          </div>
                          {sanitizedSpecs.map((item) => (
                            <div key={item.key} className="flex flex-col">
                              <span className="text-[11.5px] text-neutral-500">
                                {item.label}
                              </span>
                              <span
                                className={`text-[13px] font-semibold capitalize mt-0.5 ${
                                  isNativeApp ? "text-[#14120F]" : "text-white"
                                }`}
                              >
                                {item.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {activeDetailTab === "description" && (
                      <p
                        className={`text-sm leading-relaxed whitespace-pre-line ${
                          isNativeApp ? "text-neutral-700" : "text-zinc-300"
                        }`}
                      >
                        {product.description || "No description provided for this product."}
                      </p>
                    )}

                    {activeDetailTab === "highlights" && (
                      <div className="space-y-2 text-xs leading-relaxed text-neutral-600">
                        <p>
                          <strong className={isNativeApp ? "text-[#14120F]" : "text-white"}>
                            Marketed By:
                          </strong>{" "}
                          {cleanSellerName}
                        </p>
                        <p>
                          <strong className={isNativeApp ? "text-[#14120F]" : "text-white"}>
                            Country of Origin:
                          </strong>{" "}
                          {originCountry}
                        </p>
                        <p>
                          <strong className={isNativeApp ? "text-[#14120F]" : "text-white"}>
                            Customer Care:
                          </strong>{" "}
                          support@zebalpha.shop
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Seller / Retailer Info (Storefront Link Strictly Gated to Active Store Pass!) */}
            <div className="p-5 sm:p-6 rounded-2xl bg-zinc-950 border border-zinc-800 flex flex-wrap items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-4 min-w-0">
                <div className="h-12 w-12 rounded-full bg-zinc-900 flex items-center justify-center border border-zinc-800 text-white overflow-hidden shrink-0" aria-hidden="true">
                  {product.seller_logo ? (
                    <img src={product.seller_logo} alt={cleanSellerName} className="h-full w-full object-cover" />
                  ) : (
                    <ShieldCheck className="h-6 w-6 text-emerald-400" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-black text-white truncate">
                      {cleanSellerName}
                    </h4>
                    <span className="text-[10px] font-extrabold text-emerald-400 bg-emerald-950/70 border border-emerald-800/80 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                      ★ 4.2
                    </span>
                  </div>
                  <p className="text-xs font-bold text-zinc-400 mt-0.5 line-clamp-1">
                    {product.seller_store_active && product.seller_store_tagline
                      ? product.seller_store_tagline
                      : "Verified Seller • 100% Genuine Quality • 7-Day Easy Returns"}
                  </p>
                </div>
              </div>
              {product.seller_store_active && product.seller_store_slug ? (
                <Link
                  href={`/store/${product.seller_store_slug}`}
                  className={
                    isNativeApp
                      ? "inline-flex items-center gap-1.5 rounded-full border border-[#1A63F5]/70 bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] px-4 py-2 text-xs font-black uppercase tracking-wider text-white shadow-sm hover:brightness-105 shrink-0"
                      : "inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-black uppercase tracking-wider text-black hover:bg-zinc-200 transition-colors shrink-0"
                  }
                >
                  <Store className="h-3.5 w-3.5" />
                  <span>Visit Store</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              ) : (
                <span className="text-xs font-black uppercase tracking-wider text-white bg-zinc-900 border border-zinc-700 px-3.5 py-1.5 rounded-full flex items-center gap-1.5 shadow-sm shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Verified
                </span>
              )}
            </div>

            {/* Features (Bottom Icons) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 py-12">
              <div className="flex flex-col items-center text-center p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <Truck className="mb-4 text-white" size={32} aria-hidden="true" />
                <span className="text-xs font-black text-white uppercase">Fast Delivery</span>
              </div>
              <div className="flex flex-col items-center text-center p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <ShieldCheck className="mb-4 text-white" size={32} aria-hidden="true" />
                <span className="text-xs font-black text-white uppercase">Secure Pay</span>
              </div>
              <div className="flex flex-col items-center text-center p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <RefreshCcw className="mb-4 text-white" size={32} aria-hidden="true" />
                <span className="text-xs font-black text-white uppercase">Easy Returns</span>
              </div>
              <div className="flex flex-col items-center text-center p-4 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <Tag className="mb-4 text-white" size={32} aria-hidden="true" />
                <span className="text-xs font-black text-white uppercase">Original Item</span>
              </div>
            </div>

            {/* Premium Ratings & Reviews Section */}
            <div id="reviews" className="mt-8 border-t border-zinc-800 pt-8 space-y-6 scroll-mt-24">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-[0.3em] text-zinc-400">Feedback</span>
                  <h3 className={`text-xl font-black mt-0.5 ${isNativeApp ? "text-[#111111]" : "text-white"}`}>
                    Ratings &amp; Reviews
                  </h3>
                </div>
                <span
                  className={`text-xs font-black uppercase tracking-wider px-3.5 py-1.5 rounded-full flex items-center gap-1 ${isNativeApp
                      ? "bg-[#EFF8FF] text-[#111111] border border-[#93C5FD]"
                      : "text-black bg-white shadow-xl shadow-white/10"
                    }`}
                >
                  ★ {totalReviewCount > 0 ? `${averageRating.toFixed(1)} / 5` : "0 / 5"}
                </span>
              </div>

              {/* Rating Card & Breakdown Grid */}
              <div
                className={`grid grid-cols-1 md:grid-cols-12 gap-6 items-center p-6 rounded-[2rem] border shadow-xl ${isNativeApp
                    ? "bg-[#FFFFFF] border-[#BAE6FD]"
                    : "bg-zinc-950 border-zinc-800"
                  }`}
              >
                <div
                  className={`md:col-span-4 text-center md:border-r md:pr-6 space-y-2 ${isNativeApp ? "border-[#BAE6FD]" : "border-zinc-800"
                    }`}
                >
                  <p className={`text-5xl font-black leading-none ${isNativeApp ? "text-[#111111]" : "text-white"}`}>
                    {averageRating > 0 ? averageRating.toFixed(1) : "0.0"}
                  </p>
                  <div className="flex items-center justify-center gap-0.5 text-amber-400">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        size={18}
                        className={i < Math.round(averageRating) ? "fill-amber-400 text-amber-400" : isNativeApp ? "text-[#BAE6FD]" : "text-zinc-700"}
                      />
                    ))}
                  </div>
                  <p
                    className={`text-[10px] font-extrabold uppercase tracking-wider ${isNativeApp ? "text-[#475569]" : "text-zinc-400"
                      }`}
                  >
                    Based on {totalReviewCount} review{totalReviewCount === 1 ? "" : "s"}
                  </p>
                </div>

                <div className="md:col-span-8 space-y-2 text-xs">
                  {([5, 4, 3, 2, 1] as const).map((star) => (
                    <div key={star} className="flex items-center gap-3">
                      <span className={`w-3 font-extrabold text-right ${isNativeApp ? "text-[#0B1F3A]" : "text-zinc-300"}`}>
                        {star}
                      </span>
                      <Star size={10} className="text-amber-400 shrink-0 fill-amber-400" aria-hidden="true" />
                      <div
                        className={`flex-1 h-2.5 rounded-full overflow-hidden border ${isNativeApp ? "bg-[#E0F2FE] border-[#BAE6FD]" : "bg-zinc-900 border-zinc-800"
                          }`}
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${isNativeApp ? "bg-amber-400" : "bg-white"
                            }`}
                          style={{ width: `${starCounts[star]}%` }}
                        />
                      </div>
                      <span className={`w-8 text-right font-extrabold ${isNativeApp ? "text-[#475569]" : "text-zinc-400"}`}>
                        {starCounts[star]}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Interactive Customer Rating & Review Form */}
              <ProductRatingWidget
                key={userReview === undefined ? "loading" : (userReview?.id ?? "guest")}
                productId={product.id}
                productName={product.name}
                variant="card"
                initialReview={userReview}
                onSubmitted={(saved) => handleReviewSubmitted(saved)}
              />

              {/* Reviews List */}
              <div className="space-y-4 max-h-[420px] overflow-y-auto pr-2 no-scrollbar">
                {reviews.length > 0 ? (
                  reviews.map((r, i) => (
                    <div
                      key={r.id || i}
                      className={`p-5 rounded-[1.75rem] border shadow-xl space-y-2.5 transition ${isNativeApp
                          ? "bg-[#FFFFFF] border-[#BAE6FD] hover:border-[#93C5FD]"
                          : "bg-zinc-950 border-zinc-800 hover:border-zinc-700"
                        }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex items-center gap-3">
                          <div
                            className={`h-9 w-9 rounded-full flex items-center justify-center font-black text-sm border ${isNativeApp
                                ? "bg-[#EFF8FF] text-[#111111] border-[#93C5FD]"
                                : "bg-zinc-900 text-white border-zinc-800"
                              }`}
                          >
                            {r.user_name?.[0]?.toUpperCase() || "C"}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className={`text-xs font-black ${isNativeApp ? "text-[#111111]" : "text-white"}`}>
                                {r.user_name || "Customer"}
                              </h4>
                              {r.is_verified_buyer && (
                                <span
                                  className={`text-[9px] font-extrabold px-2 py-0.5 rounded-md border flex items-center gap-0.5 ${isNativeApp
                                      ? "text-emerald-800 bg-emerald-50 border-emerald-200"
                                      : "text-emerald-300 bg-emerald-950/60 border-emerald-700/50"
                                    }`}
                                >
                                  Verified Buyer ✓
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-0.5 text-amber-400 mt-1">
                              {Array.from({ length: 5 }).map((_, si) => (
                                <Star
                                  key={si}
                                  size={11}
                                  className={
                                    si < r.rating
                                      ? "fill-amber-400 text-amber-400"
                                      : isNativeApp
                                        ? "text-[#BAE6FD]"
                                        : "text-zinc-700"
                                  }
                                  aria-hidden="true"
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                        <span className={`text-[9px] font-extrabold uppercase tracking-wider ${isNativeApp ? "text-[#475569]" : "text-zinc-500"}`}>
                          {new Date(r.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      {r.comment && (
                        <p className={`text-xs font-bold leading-relaxed pl-12 ${isNativeApp ? "text-[#0B1F3A]" : "text-zinc-300"}`}>
                          {r.comment}
                        </p>
                      )}
                    </div>
                  ))
                ) : (
                  <div
                    className={`text-center py-8 border-2 border-dashed rounded-[2rem] space-y-2 ${isNativeApp ? "border-[#BAE6FD] bg-[#FFFFFF]" : "border-zinc-800 bg-zinc-950"
                      }`}
                  >
                    <p className={`text-sm font-black ${isNativeApp ? "text-[#111111]" : "text-zinc-400"}`}>
                      No reviews yet
                    </p>
                    <p className={`text-xs font-bold ${isNativeApp ? "text-[#475569]" : "text-zinc-500"}`}>
                      Tap the stars above to submit the first global rating for this product!
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-2 sm:px-4 md:px-8">
        {relatedProductsSlot ? (
          relatedProductsSlot
        ) : relatedProducts.length > 0 ? (
          <div className="mt-20 border-t border-zinc-800 pt-16">
            <div className="flex items-center justify-between mb-8">
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-[#FF1E6F]">Suggestions</span>
                <h2 className="text-2xl font-black text-white mt-1">You Might Also Like</h2>
              </div>
              <Link href="/products" className="text-sm font-black text-white hover:underline">View All Products</Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3.5 sm:gap-5">
              {relatedProducts.map((p, idx) => (
                <RecommendationProductCard
                  key={p.id}
                  product={p}
                  surface="similar_products"
                  positionIndex={idx}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* STICKY BOTTOM BAR FOR MOBILE */}
      <div
        style={
          isNativeApp
            ? {
                backgroundColor: "var(--dems-card-bg, #FFFFFF)",
                borderColor: "var(--dems-border, #BAE6FD)",
              }
            : undefined
        }
        className={`fixed bottom-0 left-0 right-0 z-[60] flex w-full items-center border-t lg:hidden px-3 gap-2 overflow-x-hidden ${isNativeApp
            ? "min-h-[68px] py-2.5 pb-[max(env(safe-area-inset-bottom,10px),12px)] bg-white border-[#BAE6FD] shadow-[0_-10px_28px_rgba(26,99,245,0.10)]"
            : "h-16 bg-black/95 backdrop-blur-md border-zinc-800 shadow-2xl"
          }`}
      >
        {isUpcomingDrop ? (
          <div className="flex-1 flex gap-2 h-11">
            <button
              type="button"
              onClick={handleNotifyDrop}
              data-photo-overlay={isNativeApp && !isDropNotified ? "true" : undefined}
              style={isNativeApp && !isDropNotified ? { color: "#FFFFFF" } : undefined}
              className={`flex-1 flex items-center justify-center rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${isDropNotified
                  ? isNativeApp
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border border-[#93C5FD] cursor-default"
                    : "bg-emerald-950 text-emerald-400 border border-emerald-800 cursor-default"
                  : isNativeApp
                    ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white border border-[#1D4ED8] shadow-sm"
                    : "bg-white text-black"
                }`}
            >
              {isDropNotified ? "Registered 🔔" : "Notify Me on Drop ⚡"}
            </button>
            <Link
              href="/new-drops"
              className={`px-3 flex items-center justify-center rounded-xl border text-[10px] font-black ${isNativeApp
                  ? "bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]"
                  : "bg-zinc-900 border-zinc-800 text-white"
                }`}
            >
              Drops ⚡
            </Link>
          </div>
        ) : isCurrentVariantInStock ? (
          <div className="flex h-11 w-full min-w-0 flex-1 gap-2 items-center">
            {tryOnEligibility.isEligible && (
              <Link
                href={tryOnUrl}
                style={
                  isNativeApp
                    ? {
                        backgroundColor: "var(--dems-btn-secondary-bg, #EFF6FF)",
                        borderColor: "var(--dems-border, #93C5FD)",
                        color: "var(--dems-btn-secondary-text, #1D4ED8)",
                      }
                    : undefined
                }
                className={`flex flex-col items-center justify-center min-w-[56px] px-2 h-11 rounded-xl border text-[9px] font-black uppercase tracking-wider transition-all shadow-xs active:scale-95 shrink-0 ${isNativeApp
                    ? "bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8] hover:bg-[#DBEAFE]"
                    : "bg-gradient-to-r from-zinc-900 to-zinc-850 border-zinc-700/80 text-white hover:border-white"
                  }`}
                aria-label="Virtual Try-On"
              >
                <Shirt
                  size={13}
                  style={isNativeApp ? { color: "var(--dems-primary, #1A63F5)" } : undefined}
                  className={isNativeApp ? "text-[#1A63F5]" : "text-sky-400"}
                />
                <span className="mt-0.5 leading-none whitespace-nowrap">Try On</span>
              </Link>
            )}
            <div className="grid grid-cols-2 h-11 flex-1 min-w-0 gap-2">
              <AddToCartButton
                product={computedProduct}
                variant="outline"
                onBeforeAdd={handleValidateAndProceed}
                className={`flex h-11 w-full min-w-0 items-center justify-center rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors border cursor-pointer ${isNativeApp
                    ? "bg-[#EFF6FF] text-[#1D4ED8] border-[#93C5FD]"
                    : "bg-zinc-900 text-white hover:bg-zinc-800 border-zinc-800"
                  }`}
              />
              <BuyNowButton
                product={computedProduct}
                onBeforeBuy={handleValidateAndProceed}
                className={`flex h-11 w-full min-w-0 items-center justify-center rounded-xl text-[10px] font-black uppercase tracking-widest transition-colors cursor-pointer ${isNativeApp
                    ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white shadow-sm"
                    : "bg-white text-black hover:bg-zinc-200"
                  }`}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 h-11">
            <button
              disabled
              className={`flex h-full w-full items-center justify-center rounded-xl text-[10px] font-black uppercase tracking-widest border cursor-not-allowed ${isNativeApp
                  ? "bg-slate-100 text-slate-500 border-slate-200"
                  : "bg-zinc-900 text-zinc-500 border-zinc-800"
                }`}
            >
              Out of Stock
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
