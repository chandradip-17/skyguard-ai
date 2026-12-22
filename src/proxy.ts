import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, supabaseConfig as c } from "@/lib/supabase/config";

const SESSION = /^sb-.+-auth-token(\.\d+)?$/;
const PATIENCE_MS = 4000;

/**
 * Renews an expired session before the page loads and stores it in a server-set cookie, which browsers keep longer than one set by a script.
 * It makes no access decisions: every page is open to guests, and the database checks each request itself.
 */
export async function proxy(request: NextRequest) {
  const { nextUrl: url } = request;
  // Supabase falls back to the site's front page when a redirect address is not on its list.
  if (url.pathname === "/" && url.searchParams.has("code")) return NextResponse.redirect(new URL(`/auth/callback${url.search}`, url));

  let response = NextResponse.next({ request });
  if (!c || !request.cookies.getAll().some((k) => SESSION.test(k.name))) return response;
  const db = createServerClient(c.url, c.key, {
    cookieOptions: cookieOptions(url.protocol === "https:"),
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  // Contacts Supabase only when the session has expired. If Supabase is slow or down, the page still opens.
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([db.auth.getSession().catch(() => null), new Promise((ok) => { timer = setTimeout(ok, PATIENCE_MS); })]);
  clearTimeout(timer);
  return response;
}

export const config = {
  matcher: [{
    source: "/((?!api/|auth/|_next/|icon|opengraph-image|robots\\.txt|sitemap\\.xml).*)",
    missing: [{ type: "header", key: "next-router-prefetch" }, { type: "header", key: "purpose", value: "prefetch" }],
  }],
};
