import { coordinatesIn } from "../model";

type Linked = { placeId?: string; address?: string; name: string };

const placeNumbers = /(?:!1s|[?&]ftid=)0x([0-9a-f]{1,16}):0x([0-9a-f]{1,16})/i;
const named = /\/maps\/place\/([^/]+)/;
const pointedAt = /\/maps\/search\/([^/?]+)/;
const mapsPage = /^https?:\/\/((www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)([/?]|$)/;

function placeIdOf(first: string, second: string) {
  const bytes = new DataView(new ArrayBuffer(20));
  bytes.setUint8(0, 0x0a);
  bytes.setUint8(1, 0x12);
  bytes.setUint8(2, 0x09);
  bytes.setBigUint64(3, BigInt("0x" + first), true);
  bytes.setUint8(11, 0x11);
  bytes.setBigUint64(12, BigInt("0x" + second), true);
  return btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function decoded(text: string) {
  try {
    return decodeURIComponent(text.replaceAll("+", " ")).trim();
  } catch {
    return "";
  }
}

export function readPlaceLink(link: string): Linked | undefined {
  if (!mapsPage.test(link)) return;
  const [, first, second] = placeNumbers.exec(link) ?? [];
  const point = decoded(pointedAt.exec(link)?.[1] ?? "").replace(/\s+/g, "");
  return {
    name: decoded(named.exec(link)?.[1] ?? ""),
    placeId: first && second ? placeIdOf(first, second) : undefined,
    address: coordinatesIn(point) ? point.replace(",", ", ") : undefined,
  };
}
