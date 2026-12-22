interface DbError { message: string; code?: string }

/** Turns a database or network error into a sentence for the user. The original goes to the console only. */
export function dbMessage(e: DbError, fallback: string): string {
  console.error("[supabase]", e.code ?? "", e.message);
  if (e.code === "PGRST205" || e.code === "42P01") return "The database is connected, but its tables are not set up yet.";
  if (e.code === "PGRST301" || e.code === "PGRST303" || /jwt expired/i.test(e.message)) return "Your session has expired. Sign in again.";
  if (/too many reports/i.test(e.message)) return "You can send at most 5 reports an hour. Try again later.";
  if (/too many saved places/i.test(e.message)) return "Your account has reached its limit of saved places.";
  if (/fetch|network|timeout/i.test(e.message)) return "The account service could not be reached. Check your connection and try again.";
  return fallback;
}
