import { createContext, type ReactNode, useContext } from "react";

export const TravelerPhotos = createContext(new Map<string, string>());
export const useTravelerPhotos = () => useContext(TravelerPhotos);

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
  small?: boolean;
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
