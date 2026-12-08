import { supabaseServer, createSupabaseServerClient } from "@shared/utils/supabaseServer";

export interface SellerAdSettings {
  ads_enabled: boolean;
  min_budget_inr: number;
  max_budget_inr: number;
  min_cpc_inr: number;
  max_cpc_inr: number;
  default_banner_cpm_inr: number;
  max_sponsored_per_feed: number;
  sponsored_interval: number;
  attribution_window_hours: number;
  click_dedupe_hours: number;
}

export const DEFAULT_SELLER_AD_SETTINGS: SellerAdSettings = {
  ads_enabled: true,
  min_budget_inr: 3500,
  max_budget_inr: 20000,
  min_cpc_inr: 3,
  max_cpc_inr: 50,
  default_banner_cpm_inr: 250,
  max_sponsored_per_feed: 4,
  sponsored_interval: 6,
  attribution_window_hours: 72,
  click_dedupe_hours: 24,
};

export async function resolveZebQuickSeller(req: Request) {
  let user: { id: string; email?: string | null } | null = null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
  } catch {
    // Fall back to Bearer token
  }

  if (!user) {
    const token = (req.headers.get("authorization") || "")
      .replace(/^Bearer\s+/i, "")
      .trim();
    if (token) {
      const { data } = await supabaseServer.auth.getUser(token);
      user = data.user;
    }
  }
  if (!user) return null;

  let query = supabaseServer
    .from("sellers")
    .select(
      "id, user_id, business_name, full_name, pincode, city, phone_number, mobile_number, email"
    );
  if (user.email && user.email.trim()) {
    query = query.or(
      `user_id.eq.${user.id},email.eq.${user.email.toLowerCase().trim()}`
    );
  } else {
    query = query.eq("user_id", user.id);
  }
  const { data: seller } = await query.maybeSingle();
  if (!seller) return null;

  return {
    user,
    seller: {
      id: String(seller.id),
      user_id: String(seller.user_id || user.id),
      store_name: String(
        seller.business_name || seller.full_name || "ZebQuick Seller"
      ),
      email: String(seller.email || user.email || ""),
      phone: String(seller.mobile_number || seller.phone_number || ""),
      pincode: String(seller.pincode || ""),
      city: String(seller.city || ""),
    },
  };
}

export async function loadZebQuickAdSettings(): Promise<SellerAdSettings> {
  try {
    const db = supabaseServer.schema("zeb_quick");
    const { data, error } = await db
      .from("ad_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle();
    if (!error && data) {
      return {
        ads_enabled: data.ads_enabled !== false,
        min_budget_inr: Number(data.min_budget_inr ?? 3500),
        max_budget_inr: Number(data.max_budget_inr ?? 20000),
        min_cpc_inr: Number(data.min_cpc_inr ?? 3),
        max_cpc_inr: Number(data.max_cpc_inr ?? 50),
        default_banner_cpm_inr: Number(data.default_banner_cpm_inr ?? 250),
        max_sponsored_per_feed: Number(data.max_sponsored_per_feed ?? 4),
        sponsored_interval: Number(data.sponsored_interval ?? 6),
        attribution_window_hours: Number(data.attribution_window_hours ?? 72),
        click_dedupe_hours: Number(data.click_dedupe_hours ?? 24),
      };
    }
  } catch {
    // Graceful default
  }
  return { ...DEFAULT_SELLER_AD_SETTINGS };
}
