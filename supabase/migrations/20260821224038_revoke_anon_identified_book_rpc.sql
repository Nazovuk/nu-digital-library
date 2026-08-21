-- Remove the explicit anonymous grant left outside PUBLIC privileges.
-- The RPC authenticates with auth.uid() and is intended for signed-in users only.
REVOKE EXECUTE ON FUNCTION public.add_identified_book_to_library(
  TEXT,
  TEXT,
  public.book_status,
  INTEGER,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  TEXT,
  DATE
) FROM anon;
