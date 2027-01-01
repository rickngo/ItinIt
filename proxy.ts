import { type NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "./lib/contentSecurityPolicy";

// Outside: Next.js reads the nonce from the request's own policy and puts it on every script it writes.
export function proxy(request: NextRequest) {
  const policy = contentSecurityPolicy(crypto.randomUUID());
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = { matcher: "/((?!api/|_next/|sw\\.js|icon\\.svg).*)" };
