import { NextResponse } from "next/server";
import { supabaseServer } from "@shared/utils/supabaseServer";
import { requireSuperAdmin, authErrorResponse } from "@/lib/authGuard";
import { triggerCacheInvalidation } from "@/shared/utils/cacheInvalidator";

export const dynamic = "force-dynamic";

const SETTING_KEY = "homepage_official_partner_brands";

interface OfficialPartnerBrandItem {
  id: string;
  name: string;
  icon_url: string;
  href: string;
  tile_color?: string;
  badge?: string;
  display_order: number;
  is_active: boolean;
}

interface OfficialPartnerBrandsConfig {
  enabled: boolean;
  title: string;
  show_title: boolean;
  items: OfficialPartnerBrandItem[];
}

const DEFAULT_CONFIG: OfficialPartnerBrandsConfig = {
  enabled: true,
  title: "Official Partner Brands",
  show_title: false,
  items: [],
};

function sanitizeHexColor(raw: unknown, fallback = "#FCE7F3"): string {
  const s = String(raw || "").trim();
  return /^#[0-9A-Fa-f]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

function normalizeConfig(raw: any): OfficialPartnerBrandsConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_CONFIG };
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items: OfficialPartnerBrandItem[] = rawItems
    .map((item: any, idx: number) => {
      const name = String(item?.name || "").trim();
      const icon_url = String(item?.icon_url || "").trim();
      if (!name || !icon_url) return null;
      const defaultHref = `/products?brand=${encodeURIComponent(name)}`;
      const href = String(item?.href || "").trim() || defaultHref;
      return {
        id: String(item?.id || `brand_${Date.now()}_${idx}`),
        name,
        icon_url,
        href,
        tile_color: sanitizeHexColor(item?.tile_color, "#E0F2FE"),
        badge: String(item?.badge || "").trim().slice(0, 14) || "",
        display_order:
          typeof item?.display_order === "number" && Number.isFinite(item.display_order)
            ? item.display_order
            : idx,
        is_active: item?.is_active !== false,
      };
    })
    .filter(Boolean)
    .sort((a: any, b: any) => a.display_order - b.display_order)
    .map((item: any, idx: number) => ({ ...item, display_order: idx }));

  return {
    enabled: parsed.enabled !== false,
    title: String(parsed.title || DEFAULT_CONFIG.title).trim() || DEFAULT_CONFIG.title,
    show_title: Boolean(parsed.show_title),
    items,
  };
}

async function readStoredConfig(): Promise<OfficialPartnerBrandsConfig> {
  try {
    const { data, error } = await supabaseServer
      .from("store_settings")
      .select("value")
      .eq("key", SETTING_KEY)
      .maybeSingle();

    if (!error && data && data.value !== undefined && data.value !== null) {
      return normalizeConfig(data.value);
    }
  } catch (err) {
    console.warn("[PartnerBrands] store_settings read notice:", err);
  }

  try {
    const { data, error } = await supabaseServer
      .from("marketplace_settings")
      .select("setting_value")
      .eq("setting_key", SETTING_KEY)
      .maybeSingle();

    if (!error && data && data.setting_value !== undefined && data.setting_value !== null) {
      return normalizeConfig(data.setting_value);
    }
  } catch {}

  return { ...DEFAULT_CONFIG };
}

async function persistConfig(config: OfficialPartnerBrandsConfig): Promise<boolean> {
  const now = new Date().toISOString();

  try {
    const { data: existing, error: selErr } = await supabaseServer
      .from("store_settings")
      .select("id")
      .eq("key", SETTING_KEY)
      .maybeSingle();

    if (!selErr && existing?.id) {
      const { error: updErr } = await supabaseServer
        .from("store_settings")
        .update({ value: config, updated_at: now })
        .eq("id", existing.id);
      if (!updErr) return true;
      console.warn("[PartnerBrands] store_settings update err:", updErr.message);
    } else {
      const { error: insErr } = await supabaseServer
        .from("store_settings")
        .upsert({ key: SETTING_KEY, value: config, updated_at: now }, { onConflict: "key" });
      if (!insErr) return true;
      console.warn("[PartnerBrands] store_settings upsert err:", insErr.message);
    }
  } catch (err: any) {
    console.warn("[PartnerBrands] store_settings save notice:", err?.message);
  }

  try {
    const { error: mktErr } = await supabaseServer
      .from("marketplace_settings")
      .upsert(
        {
          setting_key: SETTING_KEY,
          setting_value: JSON.stringify(config),
          updated_at: now,
        },
        { onConflict: "setting_key" }
      );
    if (!mktErr) return true;
  } catch {}

  return false;
}

export async function GET(req: Request) {
  try {
    await requireSuperAdmin(req);
  } catch (authErr: any) {
    if (authErr?.name === "AuthError") return authErrorResponse(authErr);
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const [config, productsRes] = await Promise.all([
      readStoredConfig(),
      supabaseServer
        .from("products")
        .select("brand")
        .or("is_active.is.null,is_active.eq.true")
        .limit(500),
    ]);

    const brandSet = new Set<string>();
    for (const row of productsRes.data || []) {
      const b = String((row as any)?.brand || "").trim();
      if (b && b.toLowerCase() !== "generic" && b.toLowerCase() !== "unbranded") {
        brandSet.add(b);
      }
    }

    return NextResponse.json({
      success: true,
      config,
      availableBrands: Array.from(brandSet).sort((a, b) => a.localeCompare(b)),
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to load partner brands" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    await requireSuperAdmin(req);
  } catch (authErr: any) {
    if (authErr?.name === "AuthError") return authErrorResponse(authErr);
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const config = normalizeConfig(body?.config ?? body);
    const saved = await persistConfig(config);

    if (!saved) {
      return NextResponse.json(
        { success: false, message: "Database failed to save Official Partner Brands configuration." },
        { status: 500 }
      );
    }

    // Immediately invalidate live storefront homepage cache (L1 + Upstash Redis + Next.js ISR)
    await triggerCacheInvalidation({ target: "homepage" }).catch(() => false);

    return NextResponse.json({
      success: true,
      config,
      message: `Saved ${config.items.length} Official Partner Brand${config.items.length === 1 ? "" : "s"} & published live to homepage!`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || "Failed to save partner brands" },
      { status: 500 }
    );
  }
}
