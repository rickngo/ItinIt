import { Navigation } from "lucide-react";

export function Directions({
  name,
  address,
  className,
  icon,
}: {
  name: string;
  address?: string;
  className: string;
  icon?: boolean;
}) {
  const query = encodeURIComponent([name, address].filter(Boolean).join(", "));
  return (
    <a
      className={className}
      href={"https://www.google.com/maps/search/?api=1&query=" + query}
      target="_blank"
      rel="noreferrer"
      aria-label={icon ? "Directions" : undefined}
      data-hint={icon ? "Directions" : undefined}
    >
      <Navigation size={icon ? 18 : 16} aria-hidden="true" /> {!icon && "Directions"}
    </a>
  );
}
