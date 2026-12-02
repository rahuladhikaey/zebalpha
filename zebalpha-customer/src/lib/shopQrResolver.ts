/**
 * Security-hardened QR payload parser for ZebAlpha Seller Shop QR codes.
 * Prevents open redirects to external domains while instantly routing valid
 * ZebAlpha seller storefronts, products, creator links, and raw store codes.
 */

export type ParsedShopQrResult =
  | {
      kind: "direct_route";
      path: string;
      label: string;
      storeSlug?: string;
    }
  | {
      kind: "needs_lookup";
      lookupValue: string;
    }
  | {
      kind: "invalid";
      reason: string;
    };

const ALLOWED_ZEBALPHA_HOSTS = new Set([
  "zebalpha.shop",
  "www.zebalpha.shop",
  "m.zebalpha.shop",
  "app.zebalpha.shop",
  "zebalpha.in",
  "www.zebalpha.in",
  "localhost",
  "127.0.0.1",
]);

function isAllowedHost(hostname: string, currentHost?: string | null): boolean {
  const host = hostname.toLowerCase().trim();
  if (!host) return false;
  if (ALLOWED_ZEBALPHA_HOSTS.has(host)) return true;
  if (host.endsWith(".zebalpha.shop") || host.endsWith(".zebalpha.in")) return true;
  if (host.startsWith("zebalpha") && host.endsWith(".vercel.app")) return true;
  if (currentHost && host === currentHost.toLowerCase().trim()) return true;
  return false;
}

function sanitizeSlug(raw: string): string {
  return decodeURIComponent(raw || "")
    .trim()
    .replace(/^\/+|\/+$/g, "");
}

function parseInternalPath(pathname: string, search: string): ParsedShopQrResult | null {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";

  // 1. Primary Seller Mini-Storefront: /store/<slug> (or /shop/<slug>)
  const storeMatch = cleanPath.match(/^\/(?:store|shop)\/([^/?#]+)$/i);
  if (storeMatch && storeMatch[1]) {
    const slug = sanitizeSlug(storeMatch[1]);
    if (slug) {
      return {
        kind: "direct_route",
        path: `/store/${encodeURIComponent(slug)}${search || ""}`,
        label: `Opening Shop (@${slug})`,
        storeSlug: slug,
      };
    }
  }

  // 2. Direct Seller Product QR: /products/<id>
  const productMatch = cleanPath.match(/^\/products\/([^/?#]+)$/i);
  if (productMatch && productMatch[1]) {
    const productId = sanitizeSlug(productMatch[1]);
    if (productId) {
      return {
        kind: "direct_route",
        path: `/products/${encodeURIComponent(productId)}${search || ""}`,
        label: "Opening Product",
      };
    }
  }

  // 3. Creator / Affiliate Short Link: /go/<refCode>
  const goMatch = cleanPath.match(/^\/go\/([^/?#]+)$/i);
  if (goMatch && goMatch[1]) {
    const refCode = sanitizeSlug(goMatch[1]);
    if (refCode) {
      return {
        kind: "direct_route",
        path: `/go/${encodeURIComponent(refCode)}${search || ""}`,
        label: "Opening Featured Drop",
      };
    }
  }

  // 4. Category / Collection / Referral landing page on ZebAlpha
  const categoryMatch = cleanPath.match(/^\/category\/([^/?#]+)$/i);
  if (categoryMatch && categoryMatch[1]) {
    return {
      kind: "direct_route",
      path: `${cleanPath}${search || ""}`,
      label: "Opening Collection",
    };
  }

  if (cleanPath === "/" && search && (search.includes("fref=") || search.includes("ref="))) {
    return {
      kind: "direct_route",
      path: `/${search}`,
      label: "Applying Referral Offer",
    };
  }

  return null;
}

export function parseShopQrPayload(
  rawInput: string,
  currentHostname?: string | null
): ParsedShopQrResult {
  const raw = String(rawInput || "").trim();
  if (!raw) {
    return { kind: "invalid", reason: "Empty QR code." };
  }

  // Block UPI / payment / tel / mailto / javascript schemes explicitly with a helpful message
  if (/^(upi|paytm|phonepe|gpay|tez|mailto|tel|sms|wifi|javascript|data):/i.test(raw)) {
    return {
      kind: "invalid",
      reason: "This looks like a payment or system QR. Scan a ZebAlpha Seller Shop QR instead.",
    };
  }

  // 1. Custom app deep-link scheme: zebalpha://store/<slug> or zebalpha://shop/<slug>
  const deepLinkMatch = raw.match(/^zebalpha:\/\/(?:store|shop)\/([^/?#\s]+)(.*)?$/i);
  if (deepLinkMatch && deepLinkMatch[1]) {
    const slug = sanitizeSlug(deepLinkMatch[1]);
    if (slug) {
      return {
        kind: "direct_route",
        path: `/store/${encodeURIComponent(slug)}`,
        label: `Opening Shop (@${slug})`,
        storeSlug: slug,
      };
    }
  }

  // 2. Prefix shorthand: store:<slug>, shop:<slug>, seller:<id>
  const prefixMatch = raw.match(/^(?:store|shop|zebalpha-store):([a-z0-9._-]{2,80})$/i);
  if (prefixMatch && prefixMatch[1]) {
    const slug = sanitizeSlug(prefixMatch[1]);
    return {
      kind: "direct_route",
      path: `/store/${encodeURIComponent(slug)}`,
      label: `Opening Shop (@${slug})`,
      storeSlug: slug,
    };
  }

  const sellerIdPrefix = raw.match(/^seller:([a-z0-9-]{4,80})$/i);
  if (sellerIdPrefix && sellerIdPrefix[1]) {
    return {
      kind: "needs_lookup",
      lookupValue: sellerIdPrefix[1].trim(),
    };
  }

  // 3. Relative path like /store/urban-threads
  if (raw.startsWith("/")) {
    try {
      const parsed = new URL(raw, "https://zebalpha.shop");
      const internal = parseInternalPath(parsed.pathname, parsed.search);
      if (internal) return internal;
    } catch {
      // Fall through
    }
  }

  // 4. Full URL (with or without protocol, e.g., zebalpha.shop/store/abc)
  const looksLikeUrl =
    /^https?:\/\//i.test(raw) ||
    /^(?:www\.)?zebalpha\.(?:shop|in)\//i.test(raw);

  if (looksLikeUrl) {
    try {
      const normalizedUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const url = new URL(normalizedUrl);

      if (!isAllowedHost(url.hostname, currentHostname)) {
        return {
          kind: "invalid",
          reason: "This QR is not a ZebAlpha Seller Shop QR. Please scan an official ZebAlpha Store QR.",
        };
      }

      const internal = parseInternalPath(url.pathname, url.search);
      if (internal) return internal;

      // Also check query params like ?store=slug or ?seller=id
      const queryStore = url.searchParams.get("store") || url.searchParams.get("shop");
      if (queryStore && queryStore.trim()) {
        const slug = sanitizeSlug(queryStore);
        return {
          kind: "direct_route",
          path: `/store/${encodeURIComponent(slug)}`,
          label: `Opening Shop (@${slug})`,
          storeSlug: slug,
        };
      }
      const querySeller = url.searchParams.get("seller") || url.searchParams.get("sellerId");
      if (querySeller && querySeller.trim()) {
        return {
          kind: "needs_lookup",
          lookupValue: querySeller.trim(),
        };
      }

      return {
        kind: "invalid",
        reason: "No Seller Shop found in this ZebAlpha link. Please scan a Seller Store QR.",
      };
    } catch {
      return {
        kind: "invalid",
        reason: "Could not read this QR link. Please try scanning again.",
      };
    }
  }

  // 5. Reject random non-ZebAlpha domains (e.g., example.com/foo)
  if (/^[a-z0-9-]+\.[a-z]{2,}(?:\/|$)/i.test(raw)) {
    return {
      kind: "invalid",
      reason: "This QR belongs to an external website. Scan an official ZebAlpha Seller Shop QR.",
    };
  }

  // 6. Plain store slug, Seller UUID, or store name (max 80 chars, no newlines)
  if (raw.length >= 2 && raw.length <= 80 && !raw.includes("\n")) {
    return {
      kind: "needs_lookup",
      lookupValue: raw,
    };
  }

  return {
    kind: "invalid",
    reason: "Unsupported QR code. Please scan an official ZebAlpha Seller Shop QR.",
  };
}
