// Loopback only. The auth shim supplies fictional users. All grants, validation,
// invitation acceptance, reads and writes run through the actual migrations.
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import type { Page } from "@playwright/test";

export const uid = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
export const email = (n: number) => "user" + n + "@example.test";
function session(n: number) {
  return {
    access_token: "fictional-" + n,
    refresh_token: "fake",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: {
      id: uid(n),
      email: email(n),
      user_metadata: { full_name: n === 2 ? "John Park" : "Alex Morgan" },
    },
  };
}
export async function login(page: Page, n: number, trip: string) {
  await page.addInitScript(
    ({ auth, trip }) => {
      localStorage.setItem("sb-127-auth-token", JSON.stringify(auth));
      localStorage.setItem("itinit.active", trip);
    },
    { auth: session(n), trip },
  );
  await page.goto("/");
}

const methods = {
  load_trips: [],
  account_name: [],
  save_name: ["first", "last", "preferred", "revision"],
  assign_traveler: ["id", "revision", "traveler", "account"],
  save_trip: ["trip", "revision"],
  invite_editor: ["id", "email"],
  list_editors: ["id"],
  remove_editor: ["id", "email"],
  enable_link: ["id"],
  revoke_link: ["id"],
  read_link: ["token"],
  activity_interests: ["id"],
  set_activity_interest: ["id", "activity_id", "interested"],
  change_traveler: ["id", "revision", "action", "traveler", "from", "trip", "confirm_bookings"],
};

export async function database() {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    insert into auth.users select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,
      'user'||i||'@example.test',now(),jsonb_build_object('full_name',case i
        when 1 then 'Kai' when 2 then 'John Park' else 'Alex Morgan' end)
      from generate_series(1,5) i;
  `);
  const migrations = readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const migrate = async (files: string[]) => {
    for (const file of files) await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  };
  async function rpc(n: number, method: keyof typeof methods, ...args: unknown[]) {
    return db.transaction(async (tx) => {
      await tx.exec("set local role " + (n ? "authenticated" : "anon"));
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [n ? uid(n) : ""]);
      const params = args.map((_, i) => "$" + (i + 1)).join(",");
      const result = await tx.query<{ value: any }>(
        "select public.itinit_" + method + "(" + params + ") as value",
        args,
      );
      return result.rows[0].value;
    });
  }
  const server = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS") return void res.end();
    try {
      const match = /^Bearer fictional-([1-5])$/.exec(req.headers.authorization ?? "");
      const n = Number(match?.[1] ?? 0);
      if (req.url === "/auth/v1/user" && n) return void res.end(JSON.stringify(session(n).user));
      const method = req.url?.split("?")[0].replace(/^\/rest\/v1\/rpc\/itinit_/, "") as keyof typeof methods;
      if (!Object.hasOwn(methods, method)) throw Error("Unexpected fixture request " + req.url);
      let body = "";
      for await (const chunk of req) body += chunk;
      const args = JSON.parse(body || "{}");
      const result = await rpc(n, method, ...methods[method].map((k) => args["p_" + k]));
      res.end(JSON.stringify(result ?? null));
    } catch (e) {
      res.statusCode = 400;
      res.end(JSON.stringify({ message: (e as Error).message, code: (e as { code: string }).code }));
    }
  });
  const index = migrations.findIndex((f) => f.endsWith("_traveler_links.sql"));
  await migrate(migrations.slice(0, index));
  return {
    rpc,
    upgrade: () => migrate(migrations.slice(index)),
    linksOnly: () => migrate(migrations.slice(index, index + 1)),
    joining: () => migrate(migrations.slice(index + 1)),
    listen: () =>
      new Promise<void>((resolve, reject) => server.once("error", reject).listen(3165, "127.0.0.1", resolve)),
    close: async () => {
      server.close();
      await db.close();
    },
  };
}
