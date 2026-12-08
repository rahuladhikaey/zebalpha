-- ============================================================================
-- ZebQuick Sponsored Ads Engine & 6-Factor Organic Product Ranking Migration
-- Isolated inside dedicated `zeb_quick` PostgreSQL schema.
--
-- Features:
--   1. Dynamic SuperAdmin Ad Settings (₹3,500–₹20,000 budget range, ₹3 floor CPC,
--      72-hour click-to-order ROAS attribution, 24-hour anti-fraud click shield)
--   2. Prepaid Seller Ad Wallet + Immutable Idempotent Transaction Ledger
--   3. Campaigns (SEARCH_PLA, CATEGORY_SHELF, HOME_SPOTLIGHT; MANUAL_CPC & SMART_AUTO_BID)
--   4. Atomic Second-Price Click Billing RPC with 24h Anti-Fraud Dedupe & Stock Guard
--   5. Atomic 72-Hour Order Attribution RPC for live ROAS calculation
--   6. Pre-aggregated 6-Factor Organic Product Ranking Metrics
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS zeb_quick;
GRANT USAGE ON SCHEMA zeb_quick TO anon, authenticated, service_role;

-- 1. Global ZebQuick Ad Engine Settings (SuperAdmin configurable singleton row)
CREATE TABLE IF NOT EXISTS zeb_quick.ad_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  ads_enabled BOOLEAN DEFAULT TRUE NOT NULL,
  min_budget_inr NUMERIC(12, 2) DEFAULT 3500.00 NOT NULL,
  max_budget_inr NUMERIC(12, 2) DEFAULT 20000.00 NOT NULL,
  min_cpc_inr NUMERIC(10, 2) DEFAULT 3.00 NOT NULL,
  max_cpc_inr NUMERIC(10, 2) DEFAULT 50.00 NOT NULL,
  default_banner_cpm_inr NUMERIC(10, 2) DEFAULT 250.00 NOT NULL,
  max_sponsored_per_feed INT DEFAULT 4 NOT NULL,
  sponsored_interval INT DEFAULT 6 NOT NULL,
  attribution_window_hours INT DEFAULT 72 NOT NULL,
  click_dedupe_hours INT DEFAULT 24 NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

INSERT INTO zeb_quick.ad_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 2. Prepaid Seller Ad Wallets (Non-expiring balance isolated from order payouts)
CREATE TABLE IF NOT EXISTS zeb_quick.ad_wallets (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id UUID NOT NULL UNIQUE REFERENCES public.sellers(id) ON DELETE CASCADE,
  balance_inr NUMERIC(12, 2) DEFAULT 0.00 NOT NULL CHECK (balance_inr >= 0),
  total_recharged_inr NUMERIC(12, 2) DEFAULT 0.00 NOT NULL,
  total_spent_inr NUMERIC(12, 2) DEFAULT 0.00 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 3. Immutable Seller Ad Wallet Ledger
CREATE TABLE IF NOT EXISTS zeb_quick.ad_wallet_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  campaign_id UUID,
  tx_type VARCHAR(40) NOT NULL CHECK (
    tx_type IN ('TOPUP_RAZORPAY', 'AD_CLICK_DEBIT', 'AD_IMPRESSION_DEBIT', 'ADMIN_ADJUSTMENT', 'REFUND')
  ),
  amount_inr NUMERIC(12, 2) NOT NULL,
  balance_after_inr NUMERIC(12, 2) NOT NULL,
  idempotency_key VARCHAR(160) UNIQUE,
  razorpay_order_id VARCHAR(120),
  razorpay_payment_id VARCHAR(120),
  note TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 4. Seller Sponsored Ad Campaigns
CREATE TABLE IF NOT EXISTS zeb_quick.ad_campaigns (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  campaign_type VARCHAR(30) DEFAULT 'SEARCH_PLA' NOT NULL CHECK (
    campaign_type IN ('SEARCH_PLA', 'CATEGORY_SHELF', 'HOME_SPOTLIGHT')
  ),
  bid_strategy VARCHAR(30) DEFAULT 'MANUAL_CPC' NOT NULL CHECK (
    bid_strategy IN ('MANUAL_CPC', 'SMART_AUTO_BID')
  ),
  max_cpc_inr NUMERIC(10, 2) DEFAULT 5.00 NOT NULL CHECK (max_cpc_inr >= 1),
  total_budget_inr NUMERIC(12, 2) NOT NULL CHECK (total_budget_inr >= 500),
  daily_budget_inr NUMERIC(12, 2) NOT NULL CHECK (daily_budget_inr >= 100),
  target_keywords TEXT[] DEFAULT '{}' NOT NULL,
  target_categories TEXT[] DEFAULT '{}' NOT NULL,
  target_pincodes TEXT[] DEFAULT '{}' NOT NULL,
  status VARCHAR(30) DEFAULT 'ACTIVE' NOT NULL CHECK (
    status IN ('ACTIVE', 'PAUSED', 'BUDGET_EXHAUSTED', 'ENDED', 'ADMIN_PAUSED')
  ),
  today_spend_inr NUMERIC(12, 2) DEFAULT 0.00 NOT NULL,
  today_spend_date DATE DEFAULT CURRENT_DATE NOT NULL,
  total_spend_inr NUMERIC(12, 2) DEFAULT 0.00 NOT NULL,
  impressions_count BIGINT DEFAULT 0 NOT NULL,
  clicks_count BIGINT DEFAULT 0 NOT NULL,
  blocked_clicks_count BIGINT DEFAULT 0 NOT NULL,
  attributed_orders INT DEFAULT 0 NOT NULL,
  attributed_revenue_inr NUMERIC(14, 2) DEFAULT 0.00 NOT NULL,
  starts_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 5. Products Linked Inside Each Campaign
CREATE TABLE IF NOT EXISTS zeb_quick.ad_campaign_products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES zeb_quick.ad_campaigns(id) ON DELETE CASCADE,
  zeb_quick_product_id UUID NOT NULL REFERENCES zeb_quick.products(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  custom_cpc_inr NUMERIC(10, 2),
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  impressions_count BIGINT DEFAULT 0 NOT NULL,
  clicks_count BIGINT DEFAULT 0 NOT NULL,
  spend_inr NUMERIC(12, 2) DEFAULT 0.00 NOT NULL,
  attributed_orders INT DEFAULT 0 NOT NULL,
  attributed_revenue_inr NUMERIC(14, 2) DEFAULT 0.00 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE (campaign_id, zeb_quick_product_id)
);

-- 6. Click Events & Anti-Fraud Audit Log
CREATE TABLE IF NOT EXISTS zeb_quick.ad_click_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  campaign_id UUID NOT NULL REFERENCES zeb_quick.ad_campaigns(id) ON DELETE CASCADE,
  zeb_quick_product_id UUID NOT NULL REFERENCES zeb_quick.products(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  visitor_id VARCHAR(120) NOT NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ip_hash VARCHAR(80),
  placement VARCHAR(30) DEFAULT 'SEARCH_PLA' NOT NULL,
  search_query VARCHAR(160),
  clearing_cpc_inr NUMERIC(10, 2) DEFAULT 0.00 NOT NULL,
  is_billable BOOLEAN DEFAULT TRUE NOT NULL,
  block_reason VARCHAR(80),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 7. Click-to-Order ROAS Attributions
CREATE TABLE IF NOT EXISTS zeb_quick.ad_order_attributions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES zeb_quick.orders(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL UNIQUE REFERENCES zeb_quick.order_items(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES zeb_quick.ad_campaigns(id) ON DELETE CASCADE,
  click_event_id UUID REFERENCES zeb_quick.ad_click_events(id) ON DELETE SET NULL,
  zeb_quick_product_id UUID NOT NULL REFERENCES zeb_quick.products(id) ON DELETE CASCADE,
  seller_id UUID NOT NULL REFERENCES public.sellers(id) ON DELETE CASCADE,
  attributed_amount_inr NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- 8. Pre-Aggregated 6-Factor Organic Product Ranking Metrics
CREATE TABLE IF NOT EXISTS zeb_quick.product_ranking_metrics (
  zeb_quick_product_id UUID PRIMARY KEY REFERENCES zeb_quick.products(id) ON DELETE CASCADE,
  orders_7d INT DEFAULT 0 NOT NULL,
  orders_30d INT DEFAULT 0 NOT NULL,
  impressions_14d BIGINT DEFAULT 0 NOT NULL,
  clicks_14d BIGINT DEFAULT 0 NOT NULL,
  return_count_30d INT DEFAULT 0 NOT NULL,
  avg_rating NUMERIC(3, 2) DEFAULT 4.40 NOT NULL,
  organic_score NUMERIC(6, 2) DEFAULT 50.00 NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Performance Indexes
CREATE INDEX IF NOT EXISTS idx_zq_ad_campaigns_active ON zeb_quick.ad_campaigns (status, campaign_type, seller_id);
CREATE INDEX IF NOT EXISTS idx_zq_ad_camp_prods_prod ON zeb_quick.ad_campaign_products (zeb_quick_product_id, is_active);
CREATE INDEX IF NOT EXISTS idx_zq_ad_camp_prods_camp ON zeb_quick.ad_campaign_products (campaign_id, is_active);
CREATE INDEX IF NOT EXISTS idx_zq_ad_clicks_dedupe ON zeb_quick.ad_click_events (campaign_id, zeb_quick_product_id, visitor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_zq_ad_clicks_ip_dedupe ON zeb_quick.ad_click_events (campaign_id, zeb_quick_product_id, ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_zq_ad_clicks_attr_user ON zeb_quick.ad_click_events (user_id, zeb_quick_product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_zq_ad_clicks_attr_visitor ON zeb_quick.ad_click_events (visitor_id, zeb_quick_product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_zq_ad_tx_seller ON zeb_quick.ad_wallet_transactions (seller_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_zq_ad_attr_campaign ON zeb_quick.ad_order_attributions (campaign_id, created_at DESC);

-- Enable RLS & Service-Role Full Grants
ALTER TABLE zeb_quick.ad_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.ad_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.ad_wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.ad_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.ad_campaign_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.ad_click_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.ad_order_attributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE zeb_quick.product_ranking_metrics ENABLE ROW LEVEL SECURITY;

GRANT ALL ON ALL TABLES IN SCHEMA zeb_quick TO service_role;
GRANT SELECT ON zeb_quick.ad_settings TO anon, authenticated;

-- ============================================================================
-- ATOMIC RPC 1: Idempotent Razorpay Ad Wallet Top-Up
-- ============================================================================
CREATE OR REPLACE FUNCTION zeb_quick.credit_ad_wallet(
  p_seller_id UUID,
  p_amount_inr NUMERIC,
  p_idempotency_key TEXT,
  p_razorpay_order_id TEXT DEFAULT NULL,
  p_razorpay_payment_id TEXT DEFAULT NULL,
  p_tx_type TEXT DEFAULT 'TOPUP_RAZORPAY',
  p_note TEXT DEFAULT 'Prepaid ZebQuick Ad Wallet Recharge'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = zeb_quick, public
AS $$
DECLARE
  v_existing_tx UUID;
  v_wallet zeb_quick.ad_wallets%ROWTYPE;
BEGIN
  IF p_amount_inr IS NULL OR p_amount_inr <= 0 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Amount must be greater than 0');
  END IF;

  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    SELECT id INTO v_existing_tx
    FROM zeb_quick.ad_wallet_transactions
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;

    IF v_existing_tx IS NOT NULL THEN
      SELECT * INTO v_wallet FROM zeb_quick.ad_wallets WHERE seller_id = p_seller_id;
      RETURN jsonb_build_object(
        'success', TRUE,
        'idempotent', TRUE,
        'balance_inr', COALESCE(v_wallet.balance_inr, 0)
      );
    END IF;
  END IF;

  INSERT INTO zeb_quick.ad_wallets (seller_id, balance_inr, total_recharged_inr)
  VALUES (p_seller_id, 0, 0)
  ON CONFLICT (seller_id) DO NOTHING;

  SELECT * INTO v_wallet
  FROM zeb_quick.ad_wallets
  WHERE seller_id = p_seller_id
  FOR UPDATE;

  UPDATE zeb_quick.ad_wallets
  SET balance_inr = balance_inr + p_amount_inr,
      total_recharged_inr = total_recharged_inr + CASE WHEN p_tx_type = 'TOPUP_RAZORPAY' THEN p_amount_inr ELSE 0 END,
      updated_at = NOW()
  WHERE seller_id = p_seller_id
  RETURNING * INTO v_wallet;

  INSERT INTO zeb_quick.ad_wallet_transactions (
    seller_id, tx_type, amount_inr, balance_after_inr,
    idempotency_key, razorpay_order_id, razorpay_payment_id, note
  ) VALUES (
    p_seller_id, p_tx_type, p_amount_inr, v_wallet.balance_inr,
    NULLIF(p_idempotency_key, ''), p_razorpay_order_id, p_razorpay_payment_id, p_note
  );

  RETURN jsonb_build_object(
    'success', TRUE,
    'idempotent', FALSE,
    'balance_inr', v_wallet.balance_inr,
    'total_recharged_inr', v_wallet.total_recharged_inr
  );
END;
$$;

-- ============================================================================
-- ATOMIC RPC 2: Anti-Fraud, Stock-Aware Second-Price Click Billing
-- ============================================================================
CREATE OR REPLACE FUNCTION zeb_quick.record_billable_ad_click(
  p_campaign_id UUID,
  p_product_id UUID,
  p_visitor_id TEXT,
  p_user_id UUID DEFAULT NULL,
  p_ip_hash TEXT DEFAULT NULL,
  p_placement TEXT DEFAULT 'SEARCH_PLA',
  p_search_query TEXT DEFAULT NULL,
  p_clearing_cpc NUMERIC DEFAULT 3.00
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = zeb_quick, public
AS $$
DECLARE
  v_settings zeb_quick.ad_settings%ROWTYPE;
  v_camp zeb_quick.ad_campaigns%ROWTYPE;
  v_wallet zeb_quick.ad_wallets%ROWTYPE;
  v_stock INT;
  v_is_active BOOLEAN;
  v_charge NUMERIC(10, 2);
  v_recent_dup BOOLEAN := FALSE;
  v_today_spend NUMERIC(12, 2);
  v_next_status VARCHAR(30);
BEGIN
  SELECT * INTO v_settings FROM zeb_quick.ad_settings WHERE id = 1;
  IF v_settings.ads_enabled IS FALSE THEN
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'ADS_DISABLED');
  END IF;

  -- Lock campaign row first
  SELECT * INTO v_camp
  FROM zeb_quick.ad_campaigns
  WHERE id = p_campaign_id
  FOR UPDATE;

  IF NOT FOUND OR v_camp.status <> 'ACTIVE' THEN
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'CAMPAIGN_NOT_ACTIVE');
  END IF;

  -- Stock-aware check: never charge for an out-of-stock product
  SELECT zeb_quick_stock, is_active INTO v_stock, v_is_active
  FROM zeb_quick.products
  WHERE id = p_product_id;

  IF NOT FOUND OR COALESCE(v_stock, 0) <= 0 OR v_is_active IS FALSE THEN
    INSERT INTO zeb_quick.ad_click_events (
      campaign_id, zeb_quick_product_id, seller_id, visitor_id, user_id, ip_hash,
      placement, search_query, clearing_cpc_inr, is_billable, block_reason
    ) VALUES (
      v_camp.id, p_product_id, v_camp.seller_id, COALESCE(NULLIF(p_visitor_id, ''), 'anon'),
      p_user_id, p_ip_hash, p_placement, p_search_query, 0, FALSE, 'OUT_OF_STOCK'
    );
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'OUT_OF_STOCK');
  END IF;

  -- Anti-Fraud 24h click deduplication by visitor_id OR ip_hash
  SELECT EXISTS (
    SELECT 1
    FROM zeb_quick.ad_click_events
    WHERE campaign_id = v_camp.id
      AND zeb_quick_product_id = p_product_id
      AND is_billable = TRUE
      AND created_at >= NOW() - make_interval(hours => GREATEST(1, COALESCE(v_settings.click_dedupe_hours, 24)))
      AND (
        visitor_id = COALESCE(NULLIF(p_visitor_id, ''), 'anon')
        OR (p_ip_hash IS NOT NULL AND p_ip_hash <> '' AND ip_hash = p_ip_hash)
      )
  ) INTO v_recent_dup;

  IF v_recent_dup THEN
    INSERT INTO zeb_quick.ad_click_events (
      campaign_id, zeb_quick_product_id, seller_id, visitor_id, user_id, ip_hash,
      placement, search_query, clearing_cpc_inr, is_billable, block_reason
    ) VALUES (
      v_camp.id, p_product_id, v_camp.seller_id, COALESCE(NULLIF(p_visitor_id, ''), 'anon'),
      p_user_id, p_ip_hash, p_placement, p_search_query, 0, FALSE, 'DUPLICATE_CLICK_24H'
    );
    UPDATE zeb_quick.ad_campaigns
    SET blocked_clicks_count = blocked_clicks_count + 1,
        updated_at = NOW()
    WHERE id = v_camp.id;
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'DUPLICATE_CLICK_24H');
  END IF;

  -- Clamp clearing CPC safely between floor CPC and campaign max CPC
  v_charge := LEAST(
    v_camp.max_cpc_inr,
    GREATEST(COALESCE(v_settings.min_cpc_inr, 3.00), COALESCE(p_clearing_cpc, v_settings.min_cpc_inr))
  );

  -- Reset daily spend on new calendar day
  IF v_camp.today_spend_date < CURRENT_DATE THEN
    v_today_spend := 0;
  ELSE
    v_today_spend := v_camp.today_spend_inr;
  END IF;

  IF (v_today_spend + v_charge) > v_camp.daily_budget_inr THEN
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'DAILY_BUDGET_REACHED');
  END IF;

  IF (v_camp.total_spend_inr + v_charge) > v_camp.total_budget_inr THEN
    UPDATE zeb_quick.ad_campaigns
    SET status = 'BUDGET_EXHAUSTED', updated_at = NOW()
    WHERE id = v_camp.id;
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'TOTAL_BUDGET_EXHAUSTED');
  END IF;

  -- Lock wallet & check balance
  SELECT * INTO v_wallet
  FROM zeb_quick.ad_wallets
  WHERE seller_id = v_camp.seller_id
  FOR UPDATE;

  IF NOT FOUND OR v_wallet.balance_inr < v_charge THEN
    UPDATE zeb_quick.ad_campaigns
    SET status = 'BUDGET_EXHAUSTED', updated_at = NOW()
    WHERE id = v_camp.id;
    RETURN jsonb_build_object('billed', FALSE, 'reason', 'INSUFFICIENT_WALLET_BALANCE');
  END IF;

  -- Deduct from prepaid wallet atomically
  UPDATE zeb_quick.ad_wallets
  SET balance_inr = balance_inr - v_charge,
      total_spent_inr = total_spent_inr + v_charge,
      updated_at = NOW()
  WHERE seller_id = v_camp.seller_id
  RETURNING * INTO v_wallet;

  v_next_status := CASE
    WHEN (v_camp.total_spend_inr + v_charge + COALESCE(v_settings.min_cpc_inr, 3.00)) > v_camp.total_budget_inr
      OR v_wallet.balance_inr < COALESCE(v_settings.min_cpc_inr, 3.00)
    THEN 'BUDGET_EXHAUSTED'
    ELSE 'ACTIVE'
  END;

  UPDATE zeb_quick.ad_campaigns
  SET today_spend_inr = v_today_spend + v_charge,
      today_spend_date = CURRENT_DATE,
      total_spend_inr = total_spend_inr + v_charge,
      clicks_count = clicks_count + 1,
      status = v_next_status,
      updated_at = NOW()
  WHERE id = v_camp.id;

  UPDATE zeb_quick.ad_campaign_products
  SET clicks_count = clicks_count + 1,
      spend_inr = spend_inr + v_charge
  WHERE campaign_id = v_camp.id
    AND zeb_quick_product_id = p_product_id;

  INSERT INTO zeb_quick.ad_click_events (
    campaign_id, zeb_quick_product_id, seller_id, visitor_id, user_id, ip_hash,
    placement, search_query, clearing_cpc_inr, is_billable, block_reason
  ) VALUES (
    v_camp.id, p_product_id, v_camp.seller_id, COALESCE(NULLIF(p_visitor_id, ''), 'anon'),
    p_user_id, p_ip_hash, p_placement, p_search_query, v_charge, TRUE, NULL
  );

  INSERT INTO zeb_quick.ad_wallet_transactions (
    seller_id, campaign_id, tx_type, amount_inr, balance_after_inr, note
  ) VALUES (
    v_camp.seller_id, v_camp.id, 'AD_CLICK_DEBIT', -v_charge, v_wallet.balance_inr,
    'Sponsored click (' || COALESCE(p_placement, 'SEARCH_PLA') || ')'
  );

  -- Increment organic click metrics for 6-factor scoring
  INSERT INTO zeb_quick.product_ranking_metrics (zeb_quick_product_id, clicks_14d, updated_at)
  VALUES (p_product_id, 1, NOW())
  ON CONFLICT (zeb_quick_product_id) DO UPDATE
  SET clicks_14d = zeb_quick.product_ranking_metrics.clicks_14d + 1,
      updated_at = NOW();

  RETURN jsonb_build_object(
    'billed', TRUE,
    'charged_inr', v_charge,
    'wallet_balance_inr', v_wallet.balance_inr,
    'campaign_status', v_next_status
  );
END;
$$;

-- ============================================================================
-- ATOMIC RPC 3: 72-Hour Click-to-Order ROAS Attribution
-- ============================================================================
CREATE OR REPLACE FUNCTION zeb_quick.attribute_ad_order(
  p_order_id UUID,
  p_user_id UUID DEFAULT NULL,
  p_visitor_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = zeb_quick, public
AS $$
DECLARE
  v_window_hours INT := 72;
  v_item RECORD;
  v_click RECORD;
  v_attributed_count INT := 0;
  v_attributed_total NUMERIC(14, 2) := 0;
  v_item_revenue NUMERIC(12, 2);
BEGIN
  SELECT COALESCE(attribution_window_hours, 72) INTO v_window_hours
  FROM zeb_quick.ad_settings WHERE id = 1;

  FOR v_item IN
    SELECT id, zeb_quick_product_id, seller_id, quantity, unit_price
    FROM zeb_quick.order_items
    WHERE order_id = p_order_id
      AND zeb_quick_product_id IS NOT NULL
  LOOP
    -- Also update organic sales velocity counter
    INSERT INTO zeb_quick.product_ranking_metrics (zeb_quick_product_id, orders_7d, orders_30d, updated_at)
    VALUES (v_item.zeb_quick_product_id, GREATEST(1, v_item.quantity), GREATEST(1, v_item.quantity), NOW())
    ON CONFLICT (zeb_quick_product_id) DO UPDATE
    SET orders_7d = zeb_quick.product_ranking_metrics.orders_7d + GREATEST(1, v_item.quantity),
        orders_30d = zeb_quick.product_ranking_metrics.orders_30d + GREATEST(1, v_item.quantity),
        updated_at = NOW();

    -- Find most recent ad click for this product by this user or visitor within attribution window
    SELECT id, campaign_id INTO v_click
    FROM zeb_quick.ad_click_events
    WHERE zeb_quick_product_id = v_item.zeb_quick_product_id
      AND created_at >= NOW() - make_interval(hours => GREATEST(1, v_window_hours))
      AND (
        (p_user_id IS NOT NULL AND user_id = p_user_id)
        OR (p_visitor_id IS NOT NULL AND p_visitor_id <> '' AND visitor_id = p_visitor_id)
      )
    ORDER BY created_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_item_revenue := COALESCE(v_item.unit_price, 0) * GREATEST(1, COALESCE(v_item.quantity, 1));

      INSERT INTO zeb_quick.ad_order_attributions (
        order_id, order_item_id, campaign_id, click_event_id,
        zeb_quick_product_id, seller_id, attributed_amount_inr
      ) VALUES (
        p_order_id, v_item.id, v_click.campaign_id, v_click.id,
        v_item.zeb_quick_product_id, v_item.seller_id, v_item_revenue
      )
      ON CONFLICT (order_item_id) DO NOTHING;

      IF FOUND THEN
        UPDATE zeb_quick.ad_campaigns
        SET attributed_orders = attributed_orders + 1,
            attributed_revenue_inr = attributed_revenue_inr + v_item_revenue,
            updated_at = NOW()
        WHERE id = v_click.campaign_id;

        UPDATE zeb_quick.ad_campaign_products
        SET attributed_orders = attributed_orders + 1,
            attributed_revenue_inr = attributed_revenue_inr + v_item_revenue
        WHERE campaign_id = v_click.campaign_id
          AND zeb_quick_product_id = v_item.zeb_quick_product_id;

        v_attributed_count := v_attributed_count + 1;
        v_attributed_total := v_attributed_total + v_item_revenue;
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'attributed_items', v_attributed_count,
    'attributed_revenue_inr', v_attributed_total
  );
END;
$$;

GRANT EXECUTE ON FUNCTION zeb_quick.credit_ad_wallet(UUID, NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION zeb_quick.record_billable_ad_click(UUID, UUID, TEXT, UUID, TEXT, TEXT, TEXT, NUMERIC) TO service_role;
GRANT EXECUTE ON FUNCTION zeb_quick.attribute_ad_order(UUID, UUID, TEXT) TO service_role;
