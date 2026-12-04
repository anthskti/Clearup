import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

function hasBetterAuthSessionCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(({ name }) => {
    if (name === "better-auth.session_token") return true;
    if (name.startsWith("better-auth.session_token.")) return true;
    return false;
  });
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isStaticAsset = pathname.startsWith("/assets/") || /\.(?:svg|png|jpe?g|webp|gif|ico|txt|xml|woff2?|css|js|map|pdf)$/i.test(pathname);

  const isAuthPage =
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/verify-email");

  if (isAuthPage && hasBetterAuthSessionCookie(request)) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  if (isStaticAsset) return NextResponse.next();

  // Keep the selected market in every navigable URL. Query state wins over the
  // remembered preference so shared links render the same currency.
  const regions = request.nextUrl.searchParams.getAll("region");
  const queryRegion = regions[0];
  const rememberedRegion = request.cookies.get("clearup-region")?.value;
  const region = queryRegion === "US" || queryRegion === "CA"
    ? queryRegion
    : rememberedRegion === "US" ? "US" : "CA";
  if (regions.length !== 1 || queryRegion !== region) {
    const url = request.nextUrl.clone();
    url.searchParams.delete("region");
    url.searchParams.set("region", region);
    return NextResponse.redirect(url);
  }

  const forwardedHeaders = new Headers(request.headers);
  forwardedHeaders.set("x-clearup-region", region);
  const response = NextResponse.next({ request: { headers: forwardedHeaders } });
  response.cookies.set("clearup-region", region, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  return response;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|assets/|favicon.ico|.*\\.(?:svg|png|jpe?g|webp|gif|ico|txt|xml|woff2?|css|js|map|pdf)$).*)"],
};
