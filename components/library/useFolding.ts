import { useState } from "react";
import { useScoped } from "../ui/hooks/useScoped";

const nothing = new Set<string>();

export function useFolding(groups: { key: string }[], filtered: boolean, search: unknown) {
  const [folded, setFolded] = useState(nothing);
  const [searchFolded, setSearchFolded] = useScoped(JSON.stringify(search), nothing);
  const collapsed = filtered ? searchFolded : folded;
  function fold(keys: string[], close: boolean) {
    const next = new Set(collapsed);
    for (const key of keys) {
      if (close) next.add(key);
      else next.delete(key);
    }
    (filtered ? setSearchFolded : setFolded)(next);
  }
  return {
    collapsed,
    fold: (key: string, close: boolean) => fold([key], close),
    foldAll: (close: boolean) =>
      fold(
        groups.map(({ key }) => key),
        close,
      ),
  };
}
