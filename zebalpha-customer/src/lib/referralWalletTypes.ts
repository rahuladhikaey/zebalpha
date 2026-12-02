export interface ReferralWalletConfig {
  enabled: boolean;
  min_order_value: number;
  friend_discount_amount: number;
  wallet_cash_percent: number;
  bonus_coins_per_referral: number;
  coins_per_rupee: number;
  monthly_coupon_limit: number;
  coupon_validity_days: number;
  max_uses_per_coupon: number;
  unlock_after_delivery_days: number;
  wallet_expiry_days: number;
  max_wallet_redeem_percent: number;
  max_wallet_redeem_rupees: number;
  max_coins_with_coupon: number;
  max_coins_with_coupon_percent: number;
  max_reward_cash_per_order: number;
}

export const DEFAULT_REFERRAL_WALLET_CONFIG: ReferralWalletConfig = {
  enabled: true,
  min_order_value: 449,
  friend_discount_amount: 50,
  wallet_cash_percent: 3,
  bonus_coins_per_referral: 100,
  coins_per_rupee: 10, // 10 Alpha Coins = ₹1 (100 Coins = ₹10 real value)
  monthly_coupon_limit: 2,
  coupon_validity_days: 8,
  max_uses_per_coupon: 5,
  unlock_after_delivery_days: 7,
  wallet_expiry_days: 75,
  max_wallet_redeem_percent: 20,
  max_wallet_redeem_rupees: 100,
  max_coins_with_coupon: 200, // Max 200 Coins = ₹20 when stacked with Friend Coupon
  max_coins_with_coupon_percent: 5,
  max_reward_cash_per_order: 150,
};

export function normalizeReferralWalletConfig(raw: unknown): ReferralWalletConfig {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_REFERRAL_WALLET_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  const num = (key: keyof ReferralWalletConfig, min: number, max: number) => {
    const v = Number(obj[key]);
    if (!Number.isFinite(v)) return DEFAULT_REFERRAL_WALLET_CONFIG[key] as number;
    return Math.min(max, Math.max(min, v));
  };

  return {
    enabled: obj.enabled !== false,
    min_order_value: Math.round(num("min_order_value", 99, 10000)),
    friend_discount_amount: Math.round(num("friend_discount_amount", 10, 500)),
    wallet_cash_percent: Number(num("wallet_cash_percent", 0, 20).toFixed(2)),
    bonus_coins_per_referral: Math.round(num("bonus_coins_per_referral", 0, 2000)),
    coins_per_rupee: Math.round(num("coins_per_rupee", 1, 100)),
    monthly_coupon_limit: Math.round(num("monthly_coupon_limit", 1, 20)),
    coupon_validity_days: Math.round(num("coupon_validity_days", 1, 60)),
    max_uses_per_coupon: Math.round(num("max_uses_per_coupon", 1, 100)),
    unlock_after_delivery_days: Math.round(num("unlock_after_delivery_days", 0, 30)),
    wallet_expiry_days: Math.round(num("wallet_expiry_days", 15, 365)),
    max_wallet_redeem_percent: Math.round(num("max_wallet_redeem_percent", 5, 50)),
    max_wallet_redeem_rupees: Math.round(num("max_wallet_redeem_rupees", 10, 1000)),
    max_coins_with_coupon: Math.round(num("max_coins_with_coupon", 0, 2000)),
    max_coins_with_coupon_percent: Math.round(num("max_coins_with_coupon_percent", 0, 20)),
    max_reward_cash_per_order: Math.round(num("max_reward_cash_per_order", 10, 1000)),
  };
}

export interface WalletCoinRedemptionInput {
  subtotal: number;
  subtotalAfterCoupon: number;
  availableCash: number;
  availableCoins: number;
  hasReferralCoupon: boolean;
  hasFirstOrderOffer: boolean;
  useWalletCash: boolean;
  useAlphaCoins: boolean;
  config: ReferralWalletConfig;
}

export interface WalletCoinRedemptionOutput {
  walletCashEligible: boolean;
  walletCashBlockedReason: string | null;
  walletCashUsed: number;
  alphaCoinsEligible: boolean;
  alphaCoinsBlockedReason: string | null;
  alphaCoinsUsed: number;
  alphaCoinsDiscountRupees: number;
  maxWalletCashAllowed: number;
  maxAlphaCoinsAllowed: number;
  maxAlphaCoinsRupeesAllowed: number;
  totalWalletAndCoinDiscount: number;
}

/**
 * Pure deterministic checkout wallet & Alpha Coins redemption calculator.
 * Enforces the locked ZebAlpha non-stacking matrix:
 *  - Min cart value: config.min_order_value (Rs 449)
 *  - FIRST100 + Friend Coupon: NEVER stacked (handled in resolveOrderDiscounts)
 *  - Friend Coupon + Own Wallet Cash: STRICTLY BLOCKED
 *  - Friend Coupon + Own Alpha Coins: ALLOWED (capped at min(200 Coins, 5% of cart))
 *  - FIRST100 + Own Wallet Cash: STRICTLY BLOCKED
 *  - Standalone (no Friend Coupon & no FIRST100): Wallet Cash + Alpha Coins combined
 *    up to min(20% of cart, Rs 100)
 */
export function computeWalletAndCoinRedemptionMath(
  input: WalletCoinRedemptionInput
): WalletCoinRedemptionOutput {
  const cfg = input.config;
  const subtotal = Math.max(0, Math.round(Number(input.subtotal) || 0));
  const subtotalAfterCoupon = Math.max(0, Math.round(Number(input.subtotalAfterCoupon) || 0));
  const availableCash = Math.max(0, Math.floor(Number(input.availableCash) || 0));
  const availableCoins = Math.max(0, Math.floor(Number(input.availableCoins) || 0));
  const coinsPerRupee = Math.max(1, cfg.coins_per_rupee || 10);

  if (!cfg.enabled || subtotal < cfg.min_order_value) {
    const shortfall = Math.max(0, cfg.min_order_value - subtotal);
    const reason = !cfg.enabled
      ? "Wallet & Alpha Coins redemption is currently paused."
      : `Add ₹${shortfall} more (min ₹${cfg.min_order_value}) to redeem Wallet & Alpha Coins.`;
    return {
      walletCashEligible: false,
      walletCashBlockedReason: reason,
      walletCashUsed: 0,
      alphaCoinsEligible: false,
      alphaCoinsBlockedReason: reason,
      alphaCoinsUsed: 0,
      alphaCoinsDiscountRupees: 0,
      maxWalletCashAllowed: 0,
      maxAlphaCoinsAllowed: 0,
      maxAlphaCoinsRupeesAllowed: 0,
      totalWalletAndCoinDiscount: 0,
    };
  }

  // Case 1: Friend Referral Coupon IS applied -> Wallet Cash BLOCKED, Alpha Coins ALLOWED (capped)
  if (input.hasReferralCoupon) {
    const percentRupeeCap = Math.floor((subtotal * cfg.max_coins_with_coupon_percent) / 100);
    const coinsRupeeCap = Math.floor(cfg.max_coins_with_coupon / coinsPerRupee);
    const availCoinsRupees = Math.floor(availableCoins / coinsPerRupee);
    const maxCoinRupees = Math.max(
      0,
      Math.min(percentRupeeCap, coinsRupeeCap, availCoinsRupees, subtotalAfterCoupon)
    );
    const maxCoinsAllowed = maxCoinRupees * coinsPerRupee;

    const alphaCoinsEligible = maxCoinRupees > 0;
    const alphaCoinsDiscountRupees =
      input.useAlphaCoins && alphaCoinsEligible ? maxCoinRupees : 0;
    const alphaCoinsUsed = alphaCoinsDiscountRupees * coinsPerRupee;

    return {
      walletCashEligible: false,
      walletCashBlockedReason:
        "Wallet Cash cannot be combined with a Friend Referral Coupon. You can still redeem Alpha Coins!",
      walletCashUsed: 0,
      alphaCoinsEligible,
      alphaCoinsBlockedReason:
        availableCoins < coinsPerRupee
          ? `Need at least ${coinsPerRupee} Alpha Coins (₹1) to redeem.`
          : null,
      alphaCoinsUsed,
      alphaCoinsDiscountRupees,
      maxWalletCashAllowed: 0,
      maxAlphaCoinsAllowed: maxCoinsAllowed,
      maxAlphaCoinsRupeesAllowed: maxCoinRupees,
      totalWalletAndCoinDiscount: alphaCoinsDiscountRupees,
    };
  }

  // Case 2: FIRST100 Auto-Offer IS applied -> Do not stack Wallet Cash or Coins on top of 1st Order CAC
  if (input.hasFirstOrderOffer) {
    return {
      walletCashEligible: false,
      walletCashBlockedReason:
        "Wallet Cash & Alpha Coins cannot be combined with the ₹100 1st Order Offer.",
      walletCashUsed: 0,
      alphaCoinsEligible: false,
      alphaCoinsBlockedReason:
        "Wallet Cash & Alpha Coins cannot be combined with the ₹100 1st Order Offer.",
      alphaCoinsUsed: 0,
      alphaCoinsDiscountRupees: 0,
      maxWalletCashAllowed: 0,
      maxAlphaCoinsAllowed: 0,
      maxAlphaCoinsRupeesAllowed: 0,
      totalWalletAndCoinDiscount: 0,
    };
  }

  // Case 3: Standalone Repeat Order -> Wallet Cash + Alpha Coins combined up to min(20%, Rs 100)
  const combinedCapRupees = Math.max(
    0,
    Math.min(
      Math.floor((subtotal * cfg.max_wallet_redeem_percent) / 100),
      cfg.max_wallet_redeem_rupees,
      subtotalAfterCoupon
    )
  );

  const availCoinsRupees = Math.floor(availableCoins / coinsPerRupee);
  const maxWalletCashAllowed = Math.min(availableCash, combinedCapRupees);
  const walletCashEligible = maxWalletCashAllowed > 0;

  const walletCashUsed = input.useWalletCash && walletCashEligible ? maxWalletCashAllowed : 0;
  const remainingCapForCoins = Math.max(0, combinedCapRupees - walletCashUsed);

  const maxCoinRupees = Math.min(availCoinsRupees, remainingCapForCoins);
  const maxCoinsAllowed = maxCoinRupees * coinsPerRupee;
  const alphaCoinsEligible = availCoinsRupees > 0 && remainingCapForCoins > 0;

  const alphaCoinsDiscountRupees =
    input.useAlphaCoins && alphaCoinsEligible ? maxCoinRupees : 0;
  const alphaCoinsUsed = alphaCoinsDiscountRupees * coinsPerRupee;

  return {
    walletCashEligible,
    walletCashBlockedReason:
      availableCash <= 0 ? "No unlocked Wallet Cash available yet." : null,
    walletCashUsed,
    alphaCoinsEligible,
    alphaCoinsBlockedReason:
      availCoinsRupees <= 0
        ? `Need at least ${coinsPerRupee} Alpha Coins (₹1) to redeem.`
        : remainingCapForCoins <= 0
          ? `Max ₹${combinedCapRupees} combined redemption limit reached with Wallet Cash.`
          : null,
    alphaCoinsUsed,
    alphaCoinsDiscountRupees,
    maxWalletCashAllowed,
    maxAlphaCoinsAllowed: maxCoinsAllowed,
    maxAlphaCoinsRupeesAllowed: maxCoinRupees,
    totalWalletAndCoinDiscount: walletCashUsed + alphaCoinsDiscountRupees,
  };
}

export function computeReferrerRewardMath(
  paidProductAmount: number,
  config: ReferralWalletConfig
): { rewardCash: number; rewardCoins: number } {
  const netBase = Math.max(0, Number(paidProductAmount) || 0);
  const rawCash = Math.round((netBase * config.wallet_cash_percent) / 100);
  const rewardCash = Math.min(config.max_reward_cash_per_order, Math.max(0, rawCash));
  const rewardCoins = Math.max(0, Math.round(config.bonus_coins_per_referral));
  return { rewardCash, rewardCoins };
}
