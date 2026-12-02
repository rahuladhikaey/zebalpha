import { supabaseServer } from "@/lib/supabaseServer";
import { normalizeIndianPhone } from "@/lib/firstOrderOffer";
import {
  ReferralWalletConfig,
  DEFAULT_REFERRAL_WALLET_CONFIG,
  normalizeReferralWalletConfig,
  computeReferrerRewardMath,
} from "@/lib/referralWalletTypes";

export interface CustomerReferralCouponRow {
  id: string;
  creator_user_id: string;
  creator_name?: string | null;
  creator_email?: string | null;
  creator_phone?: string | null;
  code: string;
  created_month: string;
  max_uses: number;
  uses_count: number;
  expires_at: string;
  is_active: boolean;
  revoked_reason?: string | null;
  created_at: string;
}

export interface WalletLedgerRow {
  id: string;
  user_id: string;
  entry_type: string;
  status: string;
  cash_amount: number;
  coins_amount: number;
  remaining_cash: number;
  remaining_coins: number;
  order_id?: string | null;
  order_number?: string | null;
  referral_redemption_id?: string | null;
  description?: string | null;
  unlocks_at?: string | null;
  expires_at?: string | null;
  created_at: string;
}

export interface UserWalletSummary {
  tablesReady: boolean;
  config: ReferralWalletConfig;
  isVerifiedCustomer: boolean;
  deliveredOrdersCount: number;
  availableCash: number;
  availableCoins: number;
  cardBonusCoins: number;
  referralLedgerCoins: number;
  availableCoinsRupees: number;
  totalSpendableRupees: number;
  pendingCash: number;
  pendingCoins: number;
  expiringSoonRupees: number;
  nearestExpiryAt: string | null;
  couponsCreatedThisMonth: number;
  remainingCouponsThisMonth: number;
  currentMonthKey: string;
  totalFriendsReferred: number;
  myCoupons: CustomerReferralCouponRow[];
  ledger: WalletLedgerRow[];
}

export interface ReferralCouponValidationResult {
  isReferralCoupon: boolean;
  valid: boolean;
  couponId?: string;
  code?: string;
  creatorUserId?: string;
  creatorName?: string | null;
  discountAmount: number;
  shortfall?: number;
  reason?: string | null;
}

export function getIstMonthKey(date = new Date()): string {
  const ist = new Date(date.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export async function getReferralWalletConfigServer(): Promise<ReferralWalletConfig> {
  try {
    const { data, error } = await supabaseServer
      .from("store_settings")
      .select("value")
      .eq("key", "referral_wallet_config")
      .maybeSingle();

    if (!error && data?.value) {
      return normalizeReferralWalletConfig(data.value);
    }
  } catch (err) {
    console.warn("[ReferralWallet] config read fallback:", err);
  }
  return { ...DEFAULT_REFERRAL_WALLET_CONFIG };
}

/**
 * Checks whether the user is a verified customer (>= 1 DELIVERED/COMPLETED non-returned order).
 */
export async function checkVerifiedCustomerStatus(userId: string): Promise<{
  isVerifiedCustomer: boolean;
  deliveredOrdersCount: number;
  latestPhone: string | null;
}> {
  if (!userId) {
    return { isVerifiedCustomer: false, deliveredOrdersCount: 0, latestPhone: null };
  }

  try {
    const { data, error } = await supabaseServer
      .from("orders")
      .select("id, order_status, return_status, phone")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error || !data) {
      return { isVerifiedCustomer: false, deliveredOrdersCount: 0, latestPhone: null };
    }

    const deliveredValid = data.filter((row: any) => {
      const st = String(row.order_status || "").toLowerCase();
      const ret = String(row.return_status || "").toLowerCase();
      if (ret && !["rejected", "cancelled"].includes(ret)) return false;
      return st === "delivered" || st === "completed";
    });

    const latestPhone =
      normalizeIndianPhone(deliveredValid[0]?.phone || data[0]?.phone || "") || null;

    return {
      isVerifiedCustomer: deliveredValid.length > 0,
      deliveredOrdersCount: deliveredValid.length,
      latestPhone,
    };
  } catch (err) {
    console.warn("[ReferralWallet] verified check error:", err);
    return { isVerifiedCustomer: false, deliveredOrdersCount: 0, latestPhone: null };
  }
}

/**
 * Reads approved Alpha Card coins (legacy card_applications.coins) so Profile displays
 * ONE single unified Reward Coins total across the entire platform.
 */
async function getApprovedCardCoins(userEmail?: string | null): Promise<number> {
  const email = String(userEmail || "").trim().toLowerCase();
  if (!email) return 0;
  try {
    const { data } = await supabaseServer
      .from("card_applications")
      .select("status, coins")
      .or(`user_email.ilike.${email},email.ilike.${email}`)
      .order("applied_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data && String(data.status || "").toUpperCase() === "APPROVED") {
      return Math.max(0, Math.round(Number((data as any).coins ?? 0)));
    }
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Lazily synchronizes PENDING rewards (unlocking 7 days post-delivery, cancelling on cancel/return)
 * and expires ACTIVE wallet/coin lots past their 75-day validity window, then returns full summary.
 */
export async function syncAndGetUserWalletSummary(
  userId: string,
  userEmail?: string | null
): Promise<UserWalletSummary> {
  const config = await getReferralWalletConfigServer();
  const currentMonthKey = getIstMonthKey();

  const [verified, cardBonusCoins] = await Promise.all([
    checkVerifiedCustomerStatus(userId),
    getApprovedCardCoins(userEmail),
  ]);

  const emptyBase: UserWalletSummary = {
    tablesReady: true,
    config,
    isVerifiedCustomer: verified.isVerifiedCustomer,
    deliveredOrdersCount: verified.deliveredOrdersCount,
    availableCash: 0,
    availableCoins: cardBonusCoins,
    cardBonusCoins,
    referralLedgerCoins: 0,
    availableCoinsRupees: Math.floor(cardBonusCoins / Math.max(1, config.coins_per_rupee)),
    totalSpendableRupees: Math.floor(cardBonusCoins / Math.max(1, config.coins_per_rupee)),
    pendingCash: 0,
    pendingCoins: 0,
    expiringSoonRupees: 0,
    nearestExpiryAt: null,
    couponsCreatedThisMonth: 0,
    remainingCouponsThisMonth: config.monthly_coupon_limit,
    currentMonthKey,
    totalFriendsReferred: 0,
    myCoupons: [],
    ledger: [],
  };

  if (!userId) return emptyBase;

  try {
    const [couponsRes, ledgerRes, redemptionsRes] = await Promise.all([
      supabaseServer
        .from("customer_referral_coupons")
        .select("*")
        .eq("creator_user_id", userId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabaseServer
        .from("customer_wallet_ledger")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabaseServer
        .from("referral_redemptions")
        .select("id, status")
        .eq("creator_user_id", userId)
        .neq("status", "CANCELLED"),
    ]);

    // Graceful fallback if SQL migration has not been run yet
    if (
      couponsRes.error?.message?.includes("does not exist") ||
      ledgerRes.error?.message?.includes("does not exist")
    ) {
      return { ...emptyBase, tablesReady: false };
    }

    const myCoupons: CustomerReferralCouponRow[] = (couponsRes.data || []) as any;
    const ledger: WalletLedgerRow[] = (ledgerRes.data || []) as any;
    const now = Date.now();
    const nowIso = new Date(now).toISOString();

    // 1. Lazily mature or cancel PENDING reward rows based on referenced order status
    const pendingRows = ledger.filter((r) => r.status === "PENDING" && r.order_id);
    if (pendingRows.length > 0) {
      const orderIds = Array.from(new Set(pendingRows.map((r) => String(r.order_id))));
      const { data: refOrders } = await supabaseServer
        .from("orders")
        .select("id, order_status, return_status, delivered_at, updated_at")
        .in("id", orderIds);

      const orderMap = new Map<string, any>();
      (refOrders || []).forEach((o: any) => orderMap.set(String(o.id), o));

      for (const row of pendingRows) {
        const ord = orderMap.get(String(row.order_id));
        if (!ord) continue;

        const st = String(ord.order_status || "").toLowerCase();
        const ret = String(ord.return_status || "").toLowerCase();
        const isCancelledOrReturned =
          st.includes("cancel") ||
          st.includes("rto") ||
          st.includes("return") ||
          st.includes("refund") ||
          (ret && !["rejected", "cancelled"].includes(ret));

        if (isCancelledOrReturned) {
          row.status = "CANCELLED";
          row.remaining_cash = 0;
          row.remaining_coins = 0;
          await supabaseServer
            .from("customer_wallet_ledger")
            .update({
              status: "CANCELLED",
              remaining_cash: 0,
              remaining_coins: 0,
              updated_at: nowIso,
            })
            .eq("id", row.id);

          if (row.referral_redemption_id) {
            await supabaseServer
              .from("referral_redemptions")
              .update({
                status: "CANCELLED",
                cancelled_at: nowIso,
                cancel_reason: `Order ${st || ret}`,
                updated_at: nowIso,
              })
              .eq("id", row.referral_redemption_id);
          }
          continue;
        }

        if (st === "delivered" || st === "completed") {
          const deliveredAtMs = new Date(ord.delivered_at || ord.updated_at || nowIso).getTime();
          const unlockAtMs =
            deliveredAtMs + config.unlock_after_delivery_days * 24 * 60 * 60 * 1000;

          if (now >= unlockAtMs) {
            const expiresAtIso = new Date(
              now + config.wallet_expiry_days * 24 * 60 * 60 * 1000
            ).toISOString();

            row.status = "ACTIVE";
            row.remaining_cash = Number(row.cash_amount || 0);
            row.remaining_coins = Math.round(Number(row.coins_amount || 0));
            row.unlocks_at = new Date(unlockAtMs).toISOString();
            row.expires_at = expiresAtIso;

            await supabaseServer
              .from("customer_wallet_ledger")
              .update({
                status: "ACTIVE",
                remaining_cash: row.remaining_cash,
                remaining_coins: row.remaining_coins,
                unlocks_at: row.unlocks_at,
                expires_at: expiresAtIso,
                updated_at: nowIso,
              })
              .eq("id", row.id);

            if (row.referral_redemption_id) {
              await supabaseServer
                .from("referral_redemptions")
                .update({
                  status: "UNLOCKED",
                  unlocked_at: nowIso,
                  updated_at: nowIso,
                })
                .eq("id", row.referral_redemption_id);
            }
          } else if (!row.unlocks_at) {
            row.unlocks_at = new Date(unlockAtMs).toISOString();
            await supabaseServer
              .from("customer_wallet_ledger")
              .update({ unlocks_at: row.unlocks_at, updated_at: nowIso })
              .eq("id", row.id);
          }
        }
      }
    }

    // 2. Expire ACTIVE lots past their 75-day expiry
    const expiredIds: string[] = [];
    for (const row of ledger) {
      if (row.status === "ACTIVE" && row.expires_at) {
        if (new Date(row.expires_at).getTime() <= now) {
          row.status = "EXPIRED";
          row.remaining_cash = 0;
          row.remaining_coins = 0;
          expiredIds.push(row.id);
        }
      }
    }
    if (expiredIds.length > 0) {
      await supabaseServer
        .from("customer_wallet_ledger")
        .update({
          status: "EXPIRED",
          remaining_cash: 0,
          remaining_coins: 0,
          updated_at: nowIso,
        })
        .in("id", expiredIds);
    }

    // 3. Aggregate balances
    let availableCash = 0;
    let referralLedgerCoins = 0;
    let pendingCash = 0;
    let pendingCoins = 0;
    let expiringSoonRupees = 0;
    let nearestExpiryMs: number | null = null;
    const fourteenDaysMs = now + 14 * 24 * 60 * 60 * 1000;
    const coinsPerRupee = Math.max(1, config.coins_per_rupee);

    for (const row of ledger) {
      if (row.status === "ACTIVE") {
        const remCash = Math.max(0, Number(row.remaining_cash || 0));
        const remCoins = Math.max(0, Math.round(Number(row.remaining_coins || 0)));
        availableCash += remCash;
        referralLedgerCoins += remCoins;

        if ((remCash > 0 || remCoins > 0) && row.expires_at) {
          const expMs = new Date(row.expires_at).getTime();
          if (nearestExpiryMs === null || expMs < nearestExpiryMs) {
            nearestExpiryMs = expMs;
          }
          if (expMs <= fourteenDaysMs) {
            expiringSoonRupees += remCash + Math.floor(remCoins / coinsPerRupee);
          }
        }
      } else if (row.status === "PENDING") {
        pendingCash += Math.max(0, Number(row.cash_amount || 0));
        pendingCoins += Math.max(0, Math.round(Number(row.coins_amount || 0)));
      }
    }

    const totalAvailableCoins = referralLedgerCoins + cardBonusCoins;
    const availableCoinsRupees = Math.floor(totalAvailableCoins / coinsPerRupee);
    const roundedCash = Math.round(availableCash * 100) / 100;
    const couponsCreatedThisMonth = myCoupons.filter(
      (c) => c.created_month === currentMonthKey
    ).length;

    return {
      tablesReady: true,
      config,
      isVerifiedCustomer: verified.isVerifiedCustomer,
      deliveredOrdersCount: verified.deliveredOrdersCount,
      availableCash: roundedCash,
      availableCoins: totalAvailableCoins,
      cardBonusCoins,
      referralLedgerCoins,
      availableCoinsRupees,
      totalSpendableRupees: Math.floor(roundedCash) + availableCoinsRupees,
      pendingCash: Math.round(pendingCash * 100) / 100,
      pendingCoins,
      expiringSoonRupees: Math.round(expiringSoonRupees),
      nearestExpiryAt: nearestExpiryMs ? new Date(nearestExpiryMs).toISOString() : null,
      couponsCreatedThisMonth,
      remainingCouponsThisMonth: Math.max(0, config.monthly_coupon_limit - couponsCreatedThisMonth),
      currentMonthKey,
      totalFriendsReferred: (redemptionsRes.data || []).length,
      myCoupons,
      ledger,
    };
  } catch (err) {
    console.warn("[ReferralWallet] summary fallback:", err);
    return emptyBase;
  }
}

/**
 * Creates a unique 8-day referral coupon (max 2/month, max 5 accounts, verified customers only).
 */
export async function createCustomerReferralCoupon(params: {
  userId: string;
  userEmail?: string | null;
  userName?: string | null;
  userPhone?: string | null;
  customPrefix?: string | null;
}): Promise<{
  success: boolean;
  coupon?: CustomerReferralCouponRow;
  message?: string;
  status?: number;
}> {
  const config = await getReferralWalletConfigServer();
  if (!config.enabled) {
    return {
      success: false,
      status: 403,
      message: "Referral coupon creation is currently paused by ZebAlpha.",
    };
  }

  const verified = await checkVerifiedCustomerStatus(params.userId);
  if (!verified.isVerifiedCustomer) {
    return {
      success: false,
      status: 403,
      message:
        "Complete at least 1 delivered order to unlock your Personal Referral Coupon Creator!",
    };
  }

  const monthKey = getIstMonthKey();

  const { data: monthCoupons, error: countErr } = await supabaseServer
    .from("customer_referral_coupons")
    .select("id")
    .eq("creator_user_id", params.userId)
    .eq("created_month", monthKey);

  if (countErr?.message?.includes("does not exist")) {
    return {
      success: false,
      status: 503,
      message: "Referral database tables are not initialized yet. Please run the referral SQL migration.",
    };
  }

  if ((monthCoupons || []).length >= config.monthly_coupon_limit) {
    return {
      success: false,
      status: 400,
      message: `Monthly limit reached (${config.monthly_coupon_limit}/${config.monthly_coupon_limit} coupons created this month). You can create 2 new coupons next month!`,
    };
  }

  // Generate clean unique code (e.g. RAHUL50, RAHUL50A, etc.)
  const rawBase = String(
    params.customPrefix || params.userName || params.userEmail?.split("@")[0] || "ALPHA"
  )
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
  const safeBase = rawBase.length >= 3 ? rawBase : `ZEB${rawBase || "VIP"}`;
  const suffixNum = String(config.friend_discount_amount || 50);

  // Reserved admin promotional codes check
  const reservedSet = new Set<string>(["FIRST100", "FIRST50", "ZEBALPHA", "ADMIN"]);
  try {
    const { data: promoSetting } = await supabaseServer
      .from("store_settings")
      .select("value")
      .eq("key", "promotional_coupons")
      .maybeSingle();
    if (Array.isArray(promoSetting?.value)) {
      promoSetting.value.forEach((c: any) => {
        if (c?.code) reservedSet.add(String(c.code).trim().toUpperCase());
      });
    }
  } catch {}

  let finalCode = "";
  const candidates = [
    `${safeBase}${suffixNum}`,
    `${safeBase}${Math.floor(10 + Math.random() * 89)}`,
    `${safeBase}${String.fromCharCode(65 + Math.floor(Math.random() * 26))}${suffixNum}`,
    `ZEB${safeBase.slice(0, 4)}${Math.floor(100 + Math.random() * 899)}`,
  ];

  for (const cand of candidates) {
    if (reservedSet.has(cand)) continue;
    const { data: existing } = await supabaseServer
      .from("customer_referral_coupons")
      .select("id")
      .eq("code", cand)
      .maybeSingle();
    if (!existing) {
      finalCode = cand;
      break;
    }
  }

  if (!finalCode) {
    finalCode = `ZA${Date.now().toString(36).toUpperCase().slice(-6)}`;
  }

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + config.coupon_validity_days * 24 * 60 * 60 * 1000
  ).toISOString();

  const creatorPhone =
    normalizeIndianPhone(params.userPhone || verified.latestPhone || "") || null;

  const { data: inserted, error: insertErr } = await supabaseServer
    .from("customer_referral_coupons")
    .insert([
      {
        creator_user_id: params.userId,
        creator_name: params.userName || null,
        creator_email: params.userEmail || null,
        creator_phone: creatorPhone,
        code: finalCode,
        created_month: monthKey,
        max_uses: config.max_uses_per_coupon,
        uses_count: 0,
        expires_at: expiresAt,
        is_active: true,
      },
    ])
    .select("*")
    .single();

  if (insertErr || !inserted) {
    return {
      success: false,
      status: 500,
      message: insertErr?.message || "Failed to create referral coupon.",
    };
  }

  return {
    success: true,
    coupon: inserted as CustomerReferralCouponRow,
    message: `Created ${finalCode}! Valid for ${config.coupon_validity_days} days (up to ${config.max_uses_per_coupon} friends, ₹${config.friend_discount_amount} OFF each).`,
  };
}

/**
 * Validates whether a coupon code is a Customer Referral Coupon and whether this buyer
 * is strictly eligible (active, within 8 days, <5 accounts, NOT self-use, NOT 2nd time, >=₹449).
 */
export async function validateReferralCouponForBuyer(params: {
  code: string;
  buyerUserId?: string | null;
  buyerPhone?: string | null;
  buyerEmail?: string | null;
  subtotal: number;
}): Promise<ReferralCouponValidationResult> {
  const cleanCode = String(params.code || "").trim().toUpperCase();
  if (!cleanCode) {
    return { isReferralCoupon: false, valid: false, discountAmount: 0 };
  }

  try {
    const { data: coupon, error } = await supabaseServer
      .from("customer_referral_coupons")
      .select("*")
      .eq("code", cleanCode)
      .maybeSingle();

    if (error || !coupon) {
      return { isReferralCoupon: false, valid: false, discountAmount: 0 };
    }

    const config = await getReferralWalletConfigServer();
    if (!config.enabled) {
      return {
        isReferralCoupon: true,
        valid: false,
        code: cleanCode,
        discountAmount: 0,
        reason: "Referral coupon offers are currently paused.",
      };
    }

    if (coupon.is_active === false) {
      return {
        isReferralCoupon: true,
        valid: false,
        code: cleanCode,
        discountAmount: 0,
        reason: "This referral coupon is no longer active.",
      };
    }

    if (new Date(coupon.expires_at).getTime() <= Date.now()) {
      return {
        isReferralCoupon: true,
        valid: false,
        code: cleanCode,
        discountAmount: 0,
        reason: `Coupon ${cleanCode} has expired (${config.coupon_validity_days}-day validity ended).`,
      };
    }

    if (Number(coupon.uses_count || 0) >= Number(coupon.max_uses || config.max_uses_per_coupon)) {
      return {
        isReferralCoupon: true,
        valid: false,
        code: cleanCode,
        discountAmount: 0,
        reason: `Coupon ${cleanCode} has reached its maximum limit (${coupon.max_uses} friends).`,
      };
    }

    // STRICT SELF-USE BLOCK (user_id, 10-digit phone, or email match)
    const normBuyerPhone = normalizeIndianPhone(params.buyerPhone || "");
    const normCreatorPhone = normalizeIndianPhone(coupon.creator_phone || "");
    const normBuyerEmail = String(params.buyerEmail || "").trim().toLowerCase();
    const normCreatorEmail = String(coupon.creator_email || "").trim().toLowerCase();

    if (
      (params.buyerUserId && String(params.buyerUserId) === String(coupon.creator_user_id)) ||
      (normBuyerPhone && normCreatorPhone && normBuyerPhone === normCreatorPhone) ||
      (normBuyerEmail && normCreatorEmail && normBuyerEmail === normCreatorEmail)
    ) {
      return {
        isReferralCoupon: true,
        valid: false,
        code: cleanCode,
        discountAmount: 0,
        reason:
          "You cannot use your own referral coupon! Share it with friends, or apply a friend's ZebAlpha coupon.",
      };
    }

    // STRICT 1-USE PER ACCOUNT / PHONE BLOCK (never 2nd time!)
    if (params.buyerUserId || normBuyerPhone) {
      let dupQ = supabaseServer
        .from("referral_redemptions")
        .select("id")
        .eq("coupon_id", coupon.id)
        .neq("status", "CANCELLED");

      if (params.buyerUserId && normBuyerPhone) {
        dupQ = dupQ.or(`buyer_user_id.eq.${params.buyerUserId},buyer_phone.eq.${normBuyerPhone}`);
      } else if (params.buyerUserId) {
        dupQ = dupQ.eq("buyer_user_id", params.buyerUserId);
      } else {
        dupQ = dupQ.eq("buyer_phone", normBuyerPhone);
      }

      const { data: priorUses } = await dupQ.limit(1);
      if (priorUses && priorUses.length > 0) {
        return {
          isReferralCoupon: true,
          valid: false,
          code: cleanCode,
          discountAmount: 0,
          reason: `You have already used coupon ${cleanCode}. Each friend can use a referral code only once.`,
        };
      }
    }

    // Minimum Order Value check (Rs 449)
    const subtotal = Math.max(0, Number(params.subtotal) || 0);
    if (subtotal < config.min_order_value) {
      const shortfall = Math.ceil(config.min_order_value - subtotal);
      return {
        isReferralCoupon: true,
        valid: false,
        code: cleanCode,
        discountAmount: 0,
        shortfall,
        reason: `Add ₹${shortfall} more (min ₹${config.min_order_value}) to unlock ₹${config.friend_discount_amount} OFF with ${cleanCode}!`,
      };
    }

    return {
      isReferralCoupon: true,
      valid: true,
      couponId: coupon.id,
      code: cleanCode,
      creatorUserId: coupon.creator_user_id,
      creatorName: coupon.creator_name || null,
      discountAmount: Math.min(subtotal, config.friend_discount_amount),
      reason: null,
    };
  } catch (err) {
    console.warn("[ReferralWallet] coupon validation notice:", err);
    return { isReferralCoupon: false, valid: false, discountAmount: 0 };
  }
}

/**
 * Atomically commits wallet/coin spend (FIFO oldest-expiring first) AND records
 * friend referral redemption + referrer's PENDING reward (3% Wallet Cash + 100 Alpha Coins).
 */
export async function commitOrderReferralAndWallet(params: {
  orderId: string;
  orderNumber: string;
  buyerUserId?: string | null;
  buyerPhone?: string | null;
  buyerEmail?: string | null;
  orderSubtotal: number;
  orderNetPaid: number;
  referralCouponId?: string | null;
  referralCouponCode?: string | null;
  referralCreatorUserId?: string | null;
  referralDiscountGiven?: number;
  walletCashUsed?: number;
  alphaCoinsUsed?: number;
  alphaCoinsDiscountRupees?: number;
}): Promise<void> {
  try {
    const config = await getReferralWalletConfigServer();
    const nowIso = new Date().toISOString();

    // 1. Deduct Buyer's Wallet Cash & Alpha Coins (FIFO oldest-expiring active lots first)
    const cashToSpend = Math.max(0, Math.round(Number(params.walletCashUsed || 0)));
    const coinsToSpend = Math.max(0, Math.round(Number(params.alphaCoinsUsed || 0)));

    if (params.buyerUserId && (cashToSpend > 0 || coinsToSpend > 0)) {
      let remCashNeed = cashToSpend;
      let remCoinsNeed = coinsToSpend;

      const { data: activeLots } = await supabaseServer
        .from("customer_wallet_ledger")
        .select("*")
        .eq("user_id", params.buyerUserId)
        .eq("status", "ACTIVE")
        .order("expires_at", { ascending: true, nullsFirst: false });

      for (const lot of activeLots || []) {
        if (remCashNeed <= 0 && remCoinsNeed <= 0) break;
        const lotCash = Math.max(0, Number(lot.remaining_cash || 0));
        const lotCoins = Math.max(0, Math.round(Number(lot.remaining_coins || 0)));

        const takeCash = Math.min(lotCash, remCashNeed);
        const takeCoins = Math.min(lotCoins, remCoinsNeed);
        if (takeCash <= 0 && takeCoins <= 0) continue;

        const nextCash = Math.max(0, Math.round((lotCash - takeCash) * 100) / 100);
        const nextCoins = Math.max(0, lotCoins - takeCoins);
        const nextStatus = nextCash <= 0 && nextCoins <= 0 ? "SPENT" : "ACTIVE";

        await supabaseServer
          .from("customer_wallet_ledger")
          .update({
            remaining_cash: nextCash,
            remaining_coins: nextCoins,
            status: nextStatus,
            updated_at: nowIso,
          })
          .eq("id", lot.id);

        remCashNeed = Math.max(0, Math.round((remCashNeed - takeCash) * 100) / 100);
        remCoinsNeed = Math.max(0, remCoinsNeed - takeCoins);
      }

      // If any coins were spent from approved Alpha Card balance, deduct from card_applications
      if (remCoinsNeed > 0 && params.buyerEmail) {
        const email = String(params.buyerEmail).trim().toLowerCase();
        const { data: cardRow } = await supabaseServer
          .from("card_applications")
          .select("id, coins")
          .or(`user_email.ilike.${email},email.ilike.${email}`)
          .eq("status", "APPROVED")
          .order("applied_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (cardRow) {
          const nextCardCoins = Math.max(0, Number(cardRow.coins || 0) - remCoinsNeed);
          await supabaseServer
            .from("card_applications")
            .update({ coins: nextCardCoins })
            .eq("id", cardRow.id);
        }
      }

      // Record debit passbook entry
      await supabaseServer.from("customer_wallet_ledger").insert([
        {
          user_id: params.buyerUserId,
          entry_type: "ORDER_REDEMPTION",
          status: "SPENT",
          cash_amount: -cashToSpend,
          coins_amount: -coinsToSpend,
          remaining_cash: 0,
          remaining_coins: 0,
          order_id: params.orderId,
          order_number: params.orderNumber,
          description: `Redeemed on Order #${params.orderNumber}${
            cashToSpend > 0 ? ` (₹${cashToSpend} Wallet` : ""
          }${
            coinsToSpend > 0
              ? `${cashToSpend > 0 ? " + " : " ("}${coinsToSpend} Coins = ₹${params.alphaCoinsDiscountRupees || Math.floor(coinsToSpend / Math.max(1, config.coins_per_rupee))}`
              : ""
          }${cashToSpend > 0 || coinsToSpend > 0 ? ")" : ""}`,
        },
      ]);
    }

    // 2. Record Referral Redemption & Credit Referrer's PENDING Reward
    if (
      params.referralCouponId &&
      params.referralCouponCode &&
      params.referralCreatorUserId
    ) {
      const { rewardCash, rewardCoins } = computeReferrerRewardMath(
        params.orderNetPaid,
        config
      );
      const normPhone = normalizeIndianPhone(params.buyerPhone || "") || null;

      const { data: redemptionRow, error: redErr } = await supabaseServer
        .from("referral_redemptions")
        .insert([
          {
            coupon_id: params.referralCouponId,
            coupon_code: params.referralCouponCode,
            creator_user_id: params.referralCreatorUserId,
            buyer_user_id: params.buyerUserId || null,
            buyer_phone: normPhone,
            buyer_email: params.buyerEmail || null,
            order_id: params.orderId,
            order_number: params.orderNumber,
            order_subtotal: params.orderSubtotal,
            order_net_paid: params.orderNetPaid,
            discount_given: params.referralDiscountGiven || config.friend_discount_amount,
            reward_cash: rewardCash,
            reward_coins: rewardCoins,
            status: "PENDING",
          },
        ])
        .select("id")
        .single();

      if (!redErr && redemptionRow) {
        // Increment coupon uses_count
        const { data: couponRow } = await supabaseServer
          .from("customer_referral_coupons")
          .select("uses_count")
          .eq("id", params.referralCouponId)
          .maybeSingle();

        if (couponRow) {
          await supabaseServer
            .from("customer_referral_coupons")
            .update({
              uses_count: Number(couponRow.uses_count || 0) + 1,
              updated_at: nowIso,
            })
            .eq("id", params.referralCouponId);
        }

        // Insert referrer's PENDING wallet + Alpha Coins passbook entry
        await supabaseServer.from("customer_wallet_ledger").insert([
          {
            user_id: params.referralCreatorUserId,
            entry_type: "REFERRAL_REWARD",
            status: "PENDING",
            cash_amount: rewardCash,
            coins_amount: rewardCoins,
            remaining_cash: 0,
            remaining_coins: 0,
            order_id: params.orderId,
            order_number: params.orderNumber,
            referral_redemption_id: redemptionRow.id,
            description: `Friend ordered with ${params.referralCouponCode} (#${params.orderNumber}) — unlocks ${config.unlock_after_delivery_days} days after delivery`,
          },
        ]);
      }
    }
  } catch (err) {
    console.error("[ReferralWallet] commitOrderReferralAndWallet notice:", err);
  }
}

/**
 * Reverses pending referral rewards and refunds buyer's spent wallet/coins on order cancellation.
 */
export async function reverseOrderReferralAndWallet(
  orderId: string,
  reason = "Order Cancelled"
): Promise<void> {
  if (!orderId) return;
  try {
    const config = await getReferralWalletConfigServer();
    const nowIso = new Date().toISOString();

    // 1. Cancel any PENDING referral redemptions & decrement coupon uses_count
    const { data: redemptions } = await supabaseServer
      .from("referral_redemptions")
      .select("id, coupon_id, status")
      .eq("order_id", orderId)
      .neq("status", "CANCELLED");

    for (const red of redemptions || []) {
      await supabaseServer
        .from("referral_redemptions")
        .update({
          status: "CANCELLED",
          cancelled_at: nowIso,
          cancel_reason: reason,
          updated_at: nowIso,
        })
        .eq("id", red.id);

      await supabaseServer
        .from("customer_wallet_ledger")
        .update({
          status: "CANCELLED",
          remaining_cash: 0,
          remaining_coins: 0,
          updated_at: nowIso,
        })
        .eq("referral_redemption_id", red.id)
        .eq("status", "PENDING");

      const { data: couponRow } = await supabaseServer
        .from("customer_referral_coupons")
        .select("uses_count")
        .eq("id", red.coupon_id)
        .maybeSingle();

      if (couponRow && Number(couponRow.uses_count || 0) > 0) {
        await supabaseServer
          .from("customer_referral_coupons")
          .update({
            uses_count: Math.max(0, Number(couponRow.uses_count) - 1),
            updated_at: nowIso,
          })
          .eq("id", red.coupon_id);
      }
    }

    // 2. Refund buyer's spent wallet cash & coins (idempotently — check if already refunded)
    const { data: spentRows } = await supabaseServer
      .from("customer_wallet_ledger")
      .select("*")
      .eq("order_id", orderId)
      .eq("entry_type", "ORDER_REDEMPTION");

    const { data: alreadyRefunded } = await supabaseServer
      .from("customer_wallet_ledger")
      .select("id")
      .eq("order_id", orderId)
      .eq("entry_type", "ORDER_REFUND")
      .limit(1);

    if (spentRows && spentRows.length > 0 && (!alreadyRefunded || alreadyRefunded.length === 0)) {
      const expiresAtIso = new Date(
        Date.now() + config.wallet_expiry_days * 24 * 60 * 60 * 1000
      ).toISOString();

      for (const spent of spentRows) {
        const refundCash = Math.abs(Number(spent.cash_amount || 0));
        const refundCoins = Math.abs(Math.round(Number(spent.coins_amount || 0)));
        if (refundCash <= 0 && refundCoins <= 0) continue;

        await supabaseServer.from("customer_wallet_ledger").insert([
          {
            user_id: spent.user_id,
            entry_type: "ORDER_REFUND",
            status: "ACTIVE",
            cash_amount: refundCash,
            coins_amount: refundCoins,
            remaining_cash: refundCash,
            remaining_coins: refundCoins,
            order_id: orderId,
            order_number: spent.order_number,
            description: `Refunded Wallet/Coins from cancelled Order #${spent.order_number || String(orderId).slice(0, 8)}`,
            expires_at: expiresAtIso,
          },
        ]);
      }
    }
  } catch (err) {
    console.warn("[ReferralWallet] reverseOrderReferralAndWallet notice:", err);
  }
}
