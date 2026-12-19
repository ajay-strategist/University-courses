-- Migration: Add status to uct_students and hod_emails to uct_batches
ALTER TABLE public.uct_students
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE public.uct_batches
  ADD COLUMN IF NOT EXISTS hod_emails TEXT;

-- Refresh PostgREST schema cache (for Supabase API)
NOTIFY pgrst, 'reload schema';
