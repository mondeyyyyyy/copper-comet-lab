import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  function middleware(req) {
    const { pathname } = req.nextUrl;

    const publicPages = ["/", "/login", "/register", "/redeem", "/expired", "/status", "/reset"];
    if (publicPages.includes(pathname) || pathname.startsWith("/papers")) {
      return NextResponse.next();
    }

    const token = req.nextauth.token;
    if (!token) {
      return NextResponse.redirect(new URL("/login", req.url));
    }

    const isExpired =
      token.tier === "EXPIRED" ||
      (token.tierExpiresAt && new Date(token.tierExpiresAt as string) < new Date());

    if (isExpired && !pathname.startsWith("/expired") && !pathname.startsWith("/redeem")) {
      return NextResponse.redirect(new URL("/expired", req.url));
    }

    const isAdmin = (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .includes((token.email as string).toLowerCase());

    if (pathname.startsWith("/admin") && !isAdmin) {
      return NextResponse.redirect(new URL("/dashboard", req.url));
    }

    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ token, req }) => {
        const { pathname } = req.nextUrl;
        if (
          pathname === "/" ||
          pathname === "/login" ||
          pathname === "/register" ||
          pathname === "/redeem" ||
          pathname === "/expired" ||
          pathname === "/reset" ||
          pathname.startsWith("/status") ||
          pathname.startsWith("/papers") ||
          pathname.startsWith("/api/auth") ||
          pathname.startsWith("/api/status") ||
          pathname.startsWith("/api/waitlist") ||
          pathname.startsWith("/api/cron") ||
          pathname.startsWith("/api/calendar/ical") ||
          pathname.startsWith("/api/changelog")
        ) {
          return true;
        }
        return !!token;
      },
    },
  }
);

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|api/auth|api/status|api/waitlist|api/cron|api/calendar/ical|api/changelog).*)"],
};
