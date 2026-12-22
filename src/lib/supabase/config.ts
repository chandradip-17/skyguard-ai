/** Public Supabase settings, shared by the browser, the server and the proxy. Both names for the key are accepted. */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();

/** null when a value is missing or the address is malformed: the app then runs in guest mode instead of crashing. */
export const supabaseConfig: { url: string; key: string } | null = url && key && URL.canParse(url) ? { url, key } : null;

/** The browser client must read these cookies, so they cannot be HttpOnly. They are never sent on cross-site requests from other pages. */
export const cookieOptions = (https: boolean) => ({ path: "/", sameSite: "lax" as const, secure: https });
