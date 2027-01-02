import { sameName } from "@/lib/model";
import { airportCode, type LegDraft } from "./transportDraft";

export function betweenLegs({ to }: LegDraft, { from }: LegDraft, connection: string) {
  const known = to.trim() && from.trim();
  if (!known || sameName(to, from))
    return { gap: false, text: connection && known ? connection + " in " + from : connection };
  const gap = airportCode(to) && airportCode(from);
  const places = gap ? `No leg from ${to} to ${from}` : `${to} → ${from}`;
  return { gap, text: [places, connection].filter(Boolean).join(" · ") };
}
