import { Navigation } from "lucide-react";
import { centerOf, type Spot } from "@/lib/model";

function pointOf(spot: Spot) {
  const { latitude, longitude } = centerOf(spot);
  return [latitude, longitude].join(",");
}

export function Directions({
  name,
  address,
  placeId,
  spot,
  className,
  icon,
}: {
  name: string;
  address?: string;
  placeId?: string;
  spot?: Spot;
  className: string;
  icon?: boolean;
}) {
  const search = new URLSearchParams({
    api: "1",
    query: spot ? pointOf(spot) : [name, address].filter(Boolean).join(", "),
    ...(!spot && placeId && { query_place_id: placeId }),
  });
  return (
    <a
      className={className}
      href={"https://www.google.com/maps/search/?" + search.toString()}
      target="_blank"
      rel="noreferrer"
      aria-label={icon ? "Directions" : undefined}
      data-hint={icon ? "Directions" : undefined}
    >
      <Navigation size={icon ? 18 : 16} aria-hidden="true" /> {!icon && "Directions"}
    </a>
  );
}
