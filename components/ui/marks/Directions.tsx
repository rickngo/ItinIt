import { Navigation } from "lucide-react";

export function Directions({
  name,
  address,
  placeId,
  className,
  icon,
}: {
  name: string;
  address?: string;
  placeId?: string;
  className: string;
  icon?: boolean;
}) {
  const search = new URLSearchParams({
    api: "1",
    query: [name, address].filter(Boolean).join(", "),
    ...(placeId && { query_place_id: placeId }),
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
