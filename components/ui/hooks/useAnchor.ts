import { useId } from "react";

export const useAnchor = (prefix: string) => prefix + "-" + useId().replace(/\W/g, "");
