-- Migration: 20260727000001_repair_enlightenment_now_title.sql
-- Description: Repair title capitalization for Enlightenment Now record

UPDATE public.books
SET title = 'Enlightenment Now',
    updated_at = NOW()
WHERE LOWER(TRIM(title)) = 'enlightenment now'
  AND title != 'Enlightenment Now';
