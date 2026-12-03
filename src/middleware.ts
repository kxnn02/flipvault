import { NextResponse, type NextRequest } from "next/server";
import { extractForwardableSetCookies } from "@/lib/auth/owner-guard";

export async function middleware(request: NextRequest) {
  const verifier = request.nextUrl.searchParams.get("neon_auth_session_verifier");
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim().replace(/\/+$/, "");

  if (!verifier || !baseUrl) {
    return NextResponse.next();
  }

  const cleanUrl = request.nextUrl.clone();
  cleanUrl.searchParams.delete("neon_auth_session_verifier");
  const response = NextResponse.redirect(cleanUrl);

  try {
    const upstream = await fetch(
      `${baseUrl}/get-session?neon_auth_session_verifier=${encodeURIComponent(verifier)}`,
      {
        method: "GET",
        headers: {
          cookie: request.headers.get("cookie") ?? "",
          origin: request.nextUrl.origin,
          accept: "application/json",
        },
        cache: "no-store",
      }
    );

    for (const cookie of extractForwardableSetCookies(upstream.headers)) {
      response.headers.append("set-cookie", cookie);
    }
  } catch {
    // Redirect to cleanUrl; /app redirects to /sign-in if unauthenticated
  }

  return response;
}

export const config = {
  matcher: ["/app", "/app/:path*"],
};
