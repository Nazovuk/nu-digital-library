-- NU Digital Library — Migration 20260727000002
-- Adds 'to_buy' status value to public.book_status enum

ALTER TYPE public.book_status ADD VALUE IF NOT EXISTS 'to_buy';
