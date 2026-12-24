import { createContext, type ReactNode, useContext } from "react";

/** Photos of the open trip's travelers, by traveler ID. */
export const TravelerPhotos = createContext(new Map<string, string>());
export const useTravelerPhotos = () => useContext(TravelerPhotos);

/** A person's photo, or their initial. Their name always stands beside it or labels it. */
export function Avatar({
  name = "",
  photo,
  large,
  small,
  children,
}: {
  name?: string;
  photo?: string;
  large?: boolean;
  /** Fits the narrow edge of a calendar card. */
  small?: boolean;
  /** Shown instead of a person, such as the icon for everyone. */
  children?: ReactNode;
}) {
  return (
    <span
      className="avatar"
      data-large={large || undefined}
      data-small={small || undefined}
      aria-hidden="true"
    >
      {photo ? (
        // A small picture that is part of the data, so there is nothing to optimize.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" />
      ) : (
        (children ?? Array.from(name.trim())[0]?.toUpperCase())
      )}
    </span>
  );
}
