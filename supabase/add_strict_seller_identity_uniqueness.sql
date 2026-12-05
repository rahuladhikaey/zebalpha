-- ============================================================================
-- ZebAlpha Strict 5-Field Seller Identity & Store Branding Uniqueness Migration
-- Enforces unique indexes on public.sellers for:
--   1. Email (case-insensitive trimmed)
--   2. Mobile Number (normalized 10-digit Indian mobile)
--   3. GSTIN / Enrolment ID (uppercase trimmed)
--   4. Store Name (canonical slug-normalized equivalence)
--   5. Store Slug (case-insensitive trimmed)
--
-- Safe & Idempotent: Pre-checks for existing duplicates in each column before
-- creating its unique index so dev/staging databases with historical test data
-- emit a clear NOTICE instead of aborting the migration transaction.
-- ============================================================================

-- 1. Unique normalized Email
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sellers
    WHERE email IS NOT NULL AND TRIM(email) <> ''
    GROUP BY LOWER(TRIM(email))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE 'Skipped idx_sellers_email_lower_unique: duplicate email rows already exist in public.sellers.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_email_lower_unique
      ON public.sellers (LOWER(TRIM(email)))
      WHERE email IS NOT NULL AND TRIM(email) <> '';
  END IF;
END $$;

-- 2. Unique normalized 10-digit Mobile Number
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sellers
    WHERE mobile_number IS NOT NULL
      AND LENGTH(REGEXP_REPLACE(mobile_number, '[^0-9]', '', 'g')) >= 10
    GROUP BY RIGHT(REGEXP_REPLACE(mobile_number, '[^0-9]', '', 'g'), 10)
    HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE 'Skipped idx_sellers_mobile_digits10_unique: duplicate mobile_number rows already exist in public.sellers.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_mobile_digits10_unique
      ON public.sellers (RIGHT(REGEXP_REPLACE(mobile_number, '[^0-9]', '', 'g'), 10))
      WHERE mobile_number IS NOT NULL
        AND LENGTH(REGEXP_REPLACE(mobile_number, '[^0-9]', '', 'g')) >= 10;
  END IF;
END $$;

-- 3. Unique uppercase GSTIN / Enrolment ID (ENID)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sellers
    WHERE gstin IS NOT NULL AND TRIM(gstin) <> ''
    GROUP BY UPPER(TRIM(gstin))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE 'Skipped idx_sellers_gstin_upper_unique: duplicate gstin/ENID rows already exist in public.sellers.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_gstin_upper_unique
      ON public.sellers (UPPER(TRIM(gstin)))
      WHERE gstin IS NOT NULL AND TRIM(gstin) <> '';
  END IF;
END $$;

-- 4. Unique slug-normalized Business / Store Name
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.sellers
    WHERE business_name IS NOT NULL
      AND LENGTH(TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(business_name, '[^a-zA-Z0-9]+', '-', 'g')))) >= 3
    GROUP BY TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(business_name, '[^a-zA-Z0-9]+', '-', 'g')))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE 'Skipped idx_sellers_business_name_slug_unique: duplicate store name rows already exist in public.sellers.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_business_name_slug_unique
      ON public.sellers (TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(business_name, '[^a-zA-Z0-9]+', '-', 'g'))))
      WHERE business_name IS NOT NULL
        AND LENGTH(TRIM(BOTH '-' FROM LOWER(REGEXP_REPLACE(business_name, '[^a-zA-Z0-9]+', '-', 'g')))) >= 3;
  END IF;
END $$;

-- 5. Ensure canonical case-insensitive unique Store Slug index exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'sellers'
      AND column_name = 'store_slug'
  ) THEN
    IF EXISTS (
      SELECT 1
      FROM public.sellers
      WHERE store_slug IS NOT NULL AND TRIM(store_slug) <> ''
      GROUP BY LOWER(TRIM(store_slug))
      HAVING COUNT(*) > 1
    ) THEN
      RAISE NOTICE 'Skipped idx_sellers_store_slug_lower: duplicate store_slug rows already exist in public.sellers.';
    ELSE
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sellers_store_slug_lower
        ON public.sellers (LOWER(TRIM(store_slug)))
        WHERE store_slug IS NOT NULL AND TRIM(store_slug) <> '';
    END IF;
  END IF;
END $$;
