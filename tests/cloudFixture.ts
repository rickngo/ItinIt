import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { readFileSync, readdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import type { AccountSettings } from "../lib/accountSettings";
import type { ActivityInterest, CloudTrip, InvitedTrip, Photos } from "../lib/cloud";
import { type AccountName, type Trip } from "../lib/model";
import type { z } from "zod";
import type { DatabaseFunctions } from "../lib/cloud/functions";
import type { changedTrip } from "../lib/cloud/trips";
import { databaseStatus } from "./databaseStatus";

const port = Number(process.env.FIXTURE_PORT ?? 3165);
export const fixtureUrl = "http://127.0.0.1:" + port;
export const uid = (n: number) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
export const email = (n: number) => "user" + n + "@example.test";
const fullName = (n: number) => ["", "Kai", "John Park"][n] ?? "Alex Morgan";
export function session(n: number) {
  return {
    access_token: "fictional-" + n,
    refresh_token: "fake",
    token_type: "bearer",
    expires_at: Date.UTC(2100, 0) / 1000,
    user: {
      id: uid(n),
      email: email(n),
      user_metadata: { full_name: fullName(n) },
    },
  };
}
export async function rpc<M extends Method>(n: number, method: M, ...args: unknown[]): Promise<Answers[M]> {
  const response = await fetch(fixtureUrl + "/rest/v1/rpc/itinit_" + method, {
    method: "POST",
    headers: n ? { Authorization: "Bearer fictional-" + n } : {},
    body: JSON.stringify(named(method, args)),
  });
  const result = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw Error(result.message);
  return result;
}
export async function invite(owner: number, id: string, friend: number, ask: typeof rpc = rpc) {
  const token = await ask(owner, "change_invite_link", id, "create");
  await ask(friend, "join_trip", token);
  await ask(owner, "change_invite_link", id, "off");
}
export async function row(n: number, id: string) {
  return (await rpc(n, "load_trips")).find((r) => r.trip.id === id)!;
}
export async function damage(id: string, visit?: string) {
  const response = await fetch(fixtureUrl + "/damage", {
    method: "POST",
    body: JSON.stringify({ id, visit }),
  });
  if (!response.ok) throw Error("No trip to damage: " + id);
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

type News = z.infer<typeof changedTrip>;
type Answers = {
  load_trips: CloudTrip[];
  load_trip: CloudTrip | null;
  account_name: AccountName;
  save_name: AccountName;
  account_settings: AccountSettings;
  save_settings: AccountSettings;
  photos: Photos;
  save_photo: void;
  delete_account: void;
  create_trip: CloudTrip;
  save_trip: CloudTrip;
  save_change: News & { saved: boolean };
  change_traveler: News;
  assign_traveler: News;
  view_link: string | null;
  change_view_link: string | null;
  read_link: Trip & { plans?: unknown };
  activity_interests: ActivityInterest[];
  set_activity_interest: ActivityInterest[];
  remove_editor: void;
  delete_trip: void;
  leave_trip: void;
  invite_link: string | null;
  change_invite_link: string | null;
  invitation: InvitedTrip | null;
  join_trip: string;
  send_feedback: void;
  count_map_requests: number;
  map_positions: { key: string; latitude: number | null; longitude: number | null }[];
  keep_map_positions: void;
};
type Method = keyof Answers;

type Parameter<Name extends keyof DatabaseFunctions> =
  Extract<keyof DatabaseFunctions[Name], string> extends `p_${infer Short}` ? Short : never;
const methods: {
  [M in Method]: `itinit_${M}` extends keyof DatabaseFunctions ? Parameter<`itinit_${M}`>[] : string[];
} = {
  load_trips: ["known", "open", "only"],
  load_trip: ["id"],
  account_name: [],
  save_name: ["first", "last", "preferred", "revision"],
  account_settings: [],
  save_settings: ["settings"],
  photos: ["known"],
  save_photo: ["photo"],
  delete_account: ["heirs"],
  assign_traveler: ["id", "revision", "traveler", "account"],
  create_trip: ["trip", "self"],
  save_trip: ["trip", "revision"],
  save_change: ["id", "revision", "change", "exact"],
  remove_editor: ["id", "account"],
  view_link: ["id"],
  change_view_link: ["id", "change"],
  delete_trip: ["id"],
  leave_trip: ["id"],
  invite_link: ["id"],
  change_invite_link: ["id", "change"],
  invitation: ["token"],
  join_trip: ["token"],
  send_feedback: ["report", "message", "trip", "section", "version", "browser", "screenshot"],
  count_map_requests: ["id", "kind", "wanted"],
  map_positions: ["id", "keys"],
  keep_map_positions: ["id", "found"],
  read_link: ["token"],
  activity_interests: ["id", "activities"],
  set_activity_interest: ["id", "activity_id", "interested"],
  change_traveler: ["id", "revision", "action", "traveler", "from", "change", "confirm_bookings"],
};

const named = (method: Method, args: unknown[]) =>
  Object.fromEntries(
    methods[method].map((key, i) => ["p_" + key, args[i]]).filter(([, value]) => value !== undefined),
  ) as Record<string, unknown>;

const migrations = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort();
const migrate = async (db: PGlite, files: string[]) => {
  for (const file of files) await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
};

const templates = new Map<string, Promise<PGlite>>();
async function startDatabase(files: string[]) {
  const db = new PGlite();
  await db.exec(readFileSync("tests/supabase.sql", "utf8"));
  await migrate(db, files);
  return db;
}

export async function database(before?: string) {
  const start = before ? migrations.findIndex((file) => file.includes(before)) : migrations.length;
  const key = String(start);
  if (!templates.has(key)) templates.set(key, startDatabase(migrations.slice(0, start)));
  const db = (await (await templates.get(key)!).clone()) as PGlite;
  async function ask<M extends Method>(keep: boolean, n: number, method: M, args: Record<string, unknown>) {
    return db.transaction(async (tx) => {
      await tx.exec("set local role " + (n ? "authenticated" : "anon"));
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [n ? uid(n) : ""]);
      const params = Object.keys(args)
        .map((name, i) => `${name} => $${i + 1}`)
        .join(",");
      const result = await tx.query<{ value: Answers[M] }>(
        "select public.itinit_" + method + "(" + params + ") as value",
        Object.values(args),
      );
      if (!keep) {
        await tx.exec("reset role; set constraints all immediate");
        await tx.rollback();
      }
      return result.rows[0].value;
    });
  }
  const rpc = <M extends Method>(n: number, method: M, ...args: unknown[]) =>
    ask(true, n, method, named(method, args));
  const trial = <M extends Method>(n: number, method: M, ...args: unknown[]) =>
    ask(false, n, method, named(method, args));
  async function register(n: number) {
    if (n > 5)
      await db.query("insert into auth.users values($1,$2,now(),$3) on conflict do nothing", [
        uid(n),
        email(n),
        JSON.stringify({ full_name: fullName(n) }),
      ]);
  }
  async function canListen(n: number, topic: string) {
    let allowed = false;
    await db.transaction(async (tx) => {
      await tx.query("select realtime.send('{}','probe',$1,true)", [topic]);
      await tx.query(
        "select set_config('request.jwt.claim.sub',$1,true), set_config('realtime.topic',$2,true)",
        [n ? uid(n) : "", topic],
      );
      await tx.exec("set local role authenticated");
      allowed = (await tx.query("select from realtime.messages where topic=$1", [topic])).rows.length > 0;
      await tx.rollback();
    });
    return allowed;
  }
  async function signals() {
    return (
      await db.query<{ topic: string; event: string; payload: { trip: string; revision: number | null } }>(
        "with sent as (delete from realtime.messages returning *) select topic,event,payload from sent order by n",
      )
    ).rows;
  }
  async function damageTrip(id: string, visit?: string) {
    if (visit)
      await db.query(
        `update itinit_private.visits set starts_at=starts_at+interval '1 year',ends_at=ends_at+interval '1 year',
          display_day=null where trip_id=$1 and id in (
            select visit_id from itinit_private.visit_options o join itinit_private.activities a
              on a.trip_id=o.trip_id and a.id=o.activity_id where o.trip_id=$1 and chosen and name=$2)`,
        [id, visit],
      );
    const { affectedRows } = await db.query(
      `update itinit_private.trips set revision=revision+1,changes_since=revision+1${visit ? "" : ", end_date=start_date"} where id=$1`,
      [id],
    );
    if (!affectedRows) throw Error("Trip not found");
  }
  const functions = async () =>
    (
      await db.query<{ name: string; anonymous: boolean }>(
        "select proname as name, has_function_privilege('anon',oid,'execute') as anonymous from pg_proc where pronamespace='public'::regnamespace",
      )
    ).rows;
  const parameters = async () =>
    (
      await db.query<{ name: string; parameter: string; type: string; optional: boolean }>(
        `select proname as name, proargnames[n] as parameter, format_type(proargtypes[n-1],null) as type,
            n>pronargs-pronargdefaults as optional
          from pg_proc left join lateral generate_series(1,pronargs) n on true
          where pronamespace='public'::regnamespace order by proname,n`,
      )
    ).rows;
  const openTables = async () =>
    (
      await db.query<{ name: string }>(
        `select c.oid::regclass::text as name from pg_class c, (values ('anon'),('authenticated')) r(role)
          where c.relkind in ('r','v') and c.relnamespace in ('public'::regnamespace,'itinit_private'::regnamespace)
            and has_schema_privilege(r.role,c.relnamespace,'usage')
            and has_table_privilege(r.role,c.oid,'select,insert,update,delete')`,
      )
    ).rows;
  const functionTexts = async () =>
    (
      await db.query<{ name: string; text: string }>(
        `select proname as name, prosrc as text from pg_proc
          where pronamespace in ('public'::regnamespace,'itinit_private'::regnamespace) order by 1`,
      )
    ).rows;
  const rulesAndTriggers = async () =>
    (
      await db.query<{ text: string }>(
        `select pg_get_constraintdef(oid) as text from pg_constraint where connamespace='itinit_private'::regnamespace
          union all select pg_get_triggerdef(oid) from pg_trigger where not tgisinternal`,
      )
    ).rows.map((row) => row.text);
  const linksWithoutIndex = async () =>
    (
      await db.query<{ link: string }>(
        `select conrelid::regclass || ': ' || pg_get_constraintdef(c.oid) as link from pg_constraint c
          where contype='f' and connamespace='itinit_private'::regnamespace and not exists(
            select from pg_index i where i.indrelid=c.conrelid and i.indpred is null
              and (select array_agg(key order by key) from unnest((i.indkey::int2[])[0:cardinality(c.conkey)-1]) key)
                =(select array_agg(key order by key) from unnest(c.conkey) key))`,
      )
    ).rows.map((row) => row.link);
  const brokenPromises = async () =>
    (
      await db.query<{ name: string }>(
        `with changing as (
          select proname from pg_proc where pronamespace in ('pg_catalog'::regnamespace,'itinit_private'::regnamespace)
            group by proname having bool_and(provolatile<>'i'))
        select p.oid::regprocedure::text as name from pg_proc p
          where pronamespace='itinit_private'::regnamespace and provolatile='i' and (
            prosrc ~ '::timestamptz|interval ''|at time zone' or exists(
              select from changing where prosrc ~ ('\\m' || proname || '\\(')))`,
      )
    ).rows.map((row) => row.name);
  const fingerprint = async () =>
    (await db.query<{ hash: string }>(readFileSync(".github/scripts/database-fingerprint.sql", "utf8")))
      .rows[0].hash;
  const change = (sql: string) => db.exec(sql);
  const feedback = async () =>
    (
      await db.query<{
        account_id: string;
        sent_at: Date;
        message: string;
        trip_id: string | null;
        section: string;
        screenshot: string | null;
        status: string;
        comment: string | null;
        changed_at: Date;
      }>("select * from itinit_private.feedback order by sent_at")
    ).rows;
  const settleFeedback = (status: string, comment: string) =>
    db.query("update itinit_private.feedback set status=$1,comment=$2", [status, comment]);
  const listeners = new Map<WebSocket, Set<string>>();
  async function deliver() {
    for (const { topic, event, payload } of await signals())
      for (const [socket, topics] of listeners)
        if (topics.has("realtime:" + topic))
          socket.send(
            JSON.stringify([
              null,
              null,
              "realtime:" + topic,
              "broadcast",
              { type: "broadcast", event, payload },
            ]),
          );
  }
  const preferences = new Map<number, object>();
  const user = (token = "") => Number(/^(?:Bearer )?fictional-(\d+)$/.exec(token)?.[1] ?? 0);
  const server = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "*");
    res.setHeader("Access-Control-Allow-Methods", "*");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS") return void res.end();
    try {
      const n = user(req.headers.authorization);
      await register(n);
      if (req.url?.startsWith("/auth/v1/logout")) return void res.end("{}");
      let body = "";
      for await (const chunk of req) body += chunk;
      if (req.url === "/auth/v1/user" && n) {
        const { user } = session(n);
        preferences.set(n, { ...preferences.get(n), ...JSON.parse(body || "{}").data });
        Object.assign(user.user_metadata, preferences.get(n));
        return void res.end(JSON.stringify(user));
      }
      if (req.url === "/damage") {
        const { id, visit } = JSON.parse(body);
        await damageTrip(id, visit);
        res.end("{}");
        return void (await deliver());
      }
      const method = req.url?.split("?")[0].replace(/^\/rest\/v1\/rpc\/itinit_/, "") as Method;
      if (!Object.hasOwn(methods, method))
        throw Object.assign(Error("Unexpected fixture request " + req.url), { code: "PGRST202" });
      const args = JSON.parse(body || "{}");
      const takes: string[] = methods[method];
      const unknown = Object.keys(args).filter((name) => !takes.includes(name.replace("p_", "")));
      if (unknown.length)
        throw Object.assign(Error(method + " doesn’t take " + unknown.join(", ")), { code: "PGRST202" });
      const result = await ask(true, n, method, args);
      if (result === "") res.writeHead(204).end();
      else res.end(JSON.stringify(result ?? null));
      await deliver();
    } catch (e) {
      const { message, code } = e as Error & { code?: string };
      res.statusCode = databaseStatus(code, !!user(req.headers.authorization));
      res.end(JSON.stringify({ message, code }));
    }
  });
  new WebSocketServer({ server }).on("connection", (socket) => {
    const topics = new Set<string>();
    listeners.set(socket, topics);
    socket.on("close", () => listeners.delete(socket));
    socket.on("message", async (data) => {
      const [join, ref, topic, event, payload] = JSON.parse(String(data));
      let status = "ok";
      if (event === "phx_join") {
        if (await canListen(user(payload.access_token), topic.replace(/^realtime:/, ""))) topics.add(topic);
        else status = "error";
      }
      if (event === "phx_leave") topics.delete(topic);
      if (event !== "access_token")
        socket.send(JSON.stringify([join, ref, topic, "phx_reply", { status, response: {} }]));
    });
  });
  return {
    rpc,
    query: db.query.bind(db) as PGlite["query"],
    trial,
    signals,
    canListen,
    functions,
    openTables,
    parameters,
    functionTexts,
    rulesAndTriggers,
    linksWithoutIndex,
    brokenPromises,
    fingerprint,
    change,
    feedback,
    settleFeedback,
    steps: migrations.slice(start).map((file) => ({ file, apply: () => migrate(db, [file]) })),
    listen: (on = port) =>
      new Promise<void>((resolve, reject) => server.once("error", reject).listen(on, "127.0.0.1", resolve)),
    close: async () => {
      for (const socket of listeners.keys()) socket.terminate();
      server.close();
      await db.close();
    },
  };
}
