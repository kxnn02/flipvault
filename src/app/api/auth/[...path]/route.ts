import { NextResponse, type NextRequest } from "next/server";
import {
  extractForwardableSetCookies,
  isValidAuthProxyPath,
} from "@/lib/auth/owner-guard";
import { getNeonAuthBaseUrl } from "@/lib/auth/server";

async function proxyAuthRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const baseUrl = getNeonAuthBaseUrl();
  if (!baseUrl) {
    return NextResponse.json(
      { error: "Neon Auth is not configured in environment variables." },
      { status: 503 }
    );
  }

  const { path } = await context.params;
  if (!isValidAuthProxyPath(path)) {
    return NextResponse.json(
      { error: "Invalid authentication endpoint path." },
      { status: 400 }
    );
  }

  const targetUrl = new URL(`${baseUrl}/${path.join("/")}`);
  targetUrl.search = request.nextUrl.search;

  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const origin = request.headers.get("origin") ?? request.nextUrl.origin;
  headers.set("origin", origin);

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
    cache: "no-store",
  };

  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.text();
  }

  const upstream = await fetch(targetUrl.toString(), init);
  const responseHeaders = new Headers();

  const upstreamContentType = upstream.headers.get("content-type");
  if (upstreamContentType) {
    responseHeaders.set("content-type", upstreamContentType);
  }
  const location = upstream.headers.get("location");
  if (location) {
    responseHeaders.set("location", location);
  }

  for (const cookieHeader of extractForwardableSetCookies(upstream.headers)) {
    responseHeaders.append("set-cookie", cookieHeader);
  }

  const body = await upstream.arrayBuffer();
  return new NextResponse(body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyAuthRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyAuthRequest(request, context);
}
