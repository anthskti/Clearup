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

  // Old shared links now use the visitor's saved preference, just like clean URLs.
  if (request.nextUrl.searchParams.has("region")) {
    const url = request.nextUrl.clone();
    url.searchParams.delete("region");
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|assets/|favicon.ico|.*\\.(?:svg|png|jpe?g|webp|gif|ico|txt|xml|woff2?|css|js|map|pdf)$).*)"],
};
