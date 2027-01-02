import { isPlaceKind, suggestedPlaces } from "@/lib/suggestedPlaces";

export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  const query = asked.get("q")?.slice(0, 80) ?? "";
  const kind = asked.get("kind") ?? "town";
  if (!isPlaceKind(kind)) return Response.json({ error: "Unknown kind of place." }, { status: 400 });
  return Response.json(await suggestedPlaces(query, kind), {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
  });
}
