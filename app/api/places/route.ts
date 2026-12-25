import { findPlaces } from "@/lib/places";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.slice(0, 80) ?? "";
  return Response.json(await findPlaces(query), {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" },
  });
}
