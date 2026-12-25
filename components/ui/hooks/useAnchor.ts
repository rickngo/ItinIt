import { useId } from "react";

/** A name that CSS accepts, for one element and what is placed beside it. */
export const useAnchor = (prefix: string) => prefix + "-" + useId().replace(/\W/g, "");
