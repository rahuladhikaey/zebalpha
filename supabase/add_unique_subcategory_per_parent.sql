-- ============================================================================
-- ZebAlpha Strict Anti-Duplicate Subcategory Index Migration
-- Prevents duplicate subcategories under the same Main Category (parent_id),
-- ignoring case, whitespace, hyphens, underscores, and punctuation.
-- Safe & Idempotent: Pre-checks for existing historical duplicates first.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.categories
    WHERE parent_id IS NOT NULL
      AND name IS NOT NULL
      AND TRIM(name) <> ''
    GROUP BY parent_id, LOWER(REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9]+', '', 'g'))
    HAVING COUNT(*) > 1
  ) THEN
    RAISE NOTICE 'Skipped idx_categories_parent_canonical_name_unique: existing duplicate subcategories found under the same parent_id in public.categories.';
  ELSE
    CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_parent_canonical_name_unique
      ON public.categories (parent_id, LOWER(REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9]+', '', 'g')))
      WHERE parent_id IS NOT NULL
        AND name IS NOT NULL
        AND TRIM(name) <> '';
  END IF;
END $$;
