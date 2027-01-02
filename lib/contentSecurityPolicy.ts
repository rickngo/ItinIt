import { supabaseUrl } from "./cloud/config";
import { mapConfigured } from "./map/key";

const google = (...hosts: string[]) => (mapConfigured ? " " + hosts.join(" ") : "");

export function contentSecurityPolicy(nonce: string) {
  const database = supabaseUrl && [supabaseUrl, supabaseUrl.replace(/^http/, "ws")].join(" ");
  // Outside: React explains errors with eval while developing.
  const developing = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${developing}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:" + google("https://*.googleapis.com", "https://*.gstatic.com"),
    `connect-src 'self' ${database}`.trim() + google("https://*.googleapis.com"),
    "worker-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join("; ");
}
