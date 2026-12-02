-- ============================================================================
-- ZEBALPHA CUSTOMER REFERRAL COUPONS, WALLET CASH & ALPHA COINS ENGINE
-- 100% Additive & Non-Destructive Supabase SQL Migration
-- ============================================================================
-- Locked Business Defaults (Editable Live from SuperAdmin):
--   * Creator Eligibility : Verified Customers (>= 1 DELIVERED non-returned order)
--   * Monthly Limit       : Max 2 unique coupons per calendar month
--   * Coupon Validity     : 8 days from creation
--   * Max Accounts/Coupon : Max 5 different accounts, 1 use per account only
--   * Self-Use            : Strictly BLOCKED (user_id, phone & address guard)
--   * Min Order Value     : Rs 449
--   * Friend Discount     : Flat Rs 50 OFF (No stacking with FIRST100 or Wallet Cash)
--   * Referrer Reward     : 3% Wallet Cash + 100 Alpha Coins (10 Coins = Rs 1)
--   * Reward Unlock       : Pending on order -> Auto-Active 7 days after DELIVERED
--   * Wallet & Coin Expiry: 75 days from unlock date (FIFO oldest spent first)
--   * Redemption Caps     : Wallet+Coins (no coupon) = max 20% / Rs 100;
--                           Alpha Coins with Friend Coupon = max 5% / 200 Coins (Rs 20)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. CUSTOMER REFERRAL COUPONS (Max 2/month, 8-day validity, max 5 accounts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_referral_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_user_id UUID NOT NULL,
    creator_name TEXT,
    creator_email TEXT,
    creator_phone VARCHAR(20),
    code VARCHAR(32) NOT NULL,
    created_month VARCHAR(7) NOT NULL, -- 'YYYY-MM' (Asia/Kolkata)
    max_uses INT NOT NULL DEFAULT 5,
    uses_count INT NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    revoked_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT customer_referral_coupons_code_unique UNIQUE (code),
    CONSTRAINT customer_referral_coupons_uses_non_negative CHECK (uses_count >= 0),
    CONSTRAINT customer_referral_coupons_max_uses_positive CHECK (max_uses >= 1)
);

CREATE INDEX IF NOT EXISTS idx_ref_coupons_creator_month
    ON public.customer_referral_coupons (creator_user_id, created_month);

CREATE INDEX IF NOT EXISTS idx_ref_coupons_code_upper
    ON public.customer_referral_coupons (UPPER(code));

CREATE INDEX IF NOT EXISTS idx_ref_coupons_active_expires
    ON public.customer_referral_coupons (is_active, expires_at DESC);

-- ----------------------------------------------------------------------------
-- 2. REFERRAL REDEMPTIONS (1 use per friend per coupon, hard DB constraints)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.referral_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    coupon_id UUID NOT NULL REFERENCES public.customer_referral_coupons(id) ON DELETE CASCADE,
    coupon_code VARCHAR(32) NOT NULL,
    creator_user_id UUID NOT NULL,
    buyer_user_id UUID,
    buyer_phone VARCHAR(20),
    buyer_email TEXT,
    order_id UUID NOT NULL,
    order_number TEXT,
    order_subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
    order_net_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
    discount_given NUMERIC(10, 2) NOT NULL DEFAULT 50,
    reward_cash NUMERIC(10, 2) NOT NULL DEFAULT 0,
    reward_coins INT NOT NULL DEFAULT 100,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING | UNLOCKED | CANCELLED
    unlocks_at TIMESTAMPTZ,
    unlocked_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancel_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforce strictly 1 use per account per coupon
CREATE UNIQUE INDEX IF NOT EXISTS uq_ref_redemptions_coupon_buyer_user
    ON public.referral_redemptions (coupon_id, buyer_user_id)
    WHERE buyer_user_id IS NOT NULL AND status <> 'CANCELLED';

-- Enforce strictly 1 use per 10-digit phone number per coupon (blocks fake duplicate accounts)
CREATE UNIQUE INDEX IF NOT EXISTS uq_ref_redemptions_coupon_buyer_phone
    ON public.referral_redemptions (coupon_id, buyer_phone)
    WHERE buyer_phone IS NOT NULL AND buyer_phone <> '' AND status <> 'CANCELLED';

CREATE INDEX IF NOT EXISTS idx_ref_redemptions_creator_status
    ON public.referral_redemptions (creator_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ref_redemptions_order_id
    ON public.referral_redemptions (order_id);

-- ----------------------------------------------------------------------------
-- 3. CUSTOMER WALLET & ALPHA COINS LEDGER (Lot-based FIFO + 75-day expiry)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customer_wallet_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    entry_type VARCHAR(32) NOT NULL, -- REFERRAL_REWARD | ORDER_REDEMPTION | ORDER_REFUND | ADMIN_BONUS | CARD_SYNC
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING | ACTIVE | SPENT | CANCELLED | EXPIRED
    cash_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
    coins_amount INT NOT NULL DEFAULT 0,
    remaining_cash NUMERIC(10, 2) NOT NULL DEFAULT 0,
    remaining_coins INT NOT NULL DEFAULT 0,
    order_id UUID,
    order_number TEXT,
    referral_redemption_id UUID REFERENCES public.referral_redemptions(id) ON DELETE SET NULL,
    description TEXT,
    unlocks_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_status_expiry
    ON public.customer_wallet_ledger (user_id, status, expires_at ASC);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_order_id
    ON public.customer_wallet_ledger (order_id);

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_redemption_id
    ON public.customer_wallet_ledger (referral_redemption_id);

-- ----------------------------------------------------------------------------
-- 4. ROW LEVEL SECURITY (Users can read only their own records; server manages writes)
-- ----------------------------------------------------------------------------
ALTER TABLE public.customer_referral_coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_wallet_ledger ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'customer_referral_coupons' AND policyname = 'Users read own referral coupons'
    ) THEN
        CREATE POLICY "Users read own referral coupons"
            ON public.customer_referral_coupons
            FOR SELECT
            USING (auth.uid() = creator_user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'referral_redemptions' AND policyname = 'Users read own referral redemptions'
    ) THEN
        CREATE POLICY "Users read own referral redemptions"
            ON public.referral_redemptions
            FOR SELECT
            USING (auth.uid() = creator_user_id OR auth.uid() = buyer_user_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'customer_wallet_ledger' AND policyname = 'Users read own wallet ledger'
    ) THEN
        CREATE POLICY "Users read own wallet ledger"
            ON public.customer_wallet_ledger
            FOR SELECT
            USING (auth.uid() = user_id);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 5. SEED DEFAULT LIVE-EDITABLE CONFIG INTO store_settings
-- ----------------------------------------------------------------------------
INSERT INTO public.store_settings (key, value, updated_at)
VALUES (
    'referral_wallet_config',
    jsonb_build_object(
        'enabled', true,
        'min_order_value', 449,
        'friend_discount_amount', 50,
        'wallet_cash_percent', 3,
        'bonus_coins_per_referral', 100,
        'coins_per_rupee', 10,
        'monthly_coupon_limit', 2,
        'coupon_validity_days', 8,
        'max_uses_per_coupon', 5,
        'unlock_after_delivery_days', 7,
        'wallet_expiry_days', 75,
        'max_wallet_redeem_percent', 20,
        'max_wallet_redeem_rupees', 100,
        'max_coins_with_coupon', 200,
        'max_coins_with_coupon_percent', 5,
        'max_reward_cash_per_order', 150
    ),
    NOW()
)
ON CONFLICT (key) DO NOTHING;
