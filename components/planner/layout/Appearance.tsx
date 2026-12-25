import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { type Design, designs } from "@/lib/accountSettings";
import type { Account } from "@/lib/cloud";
import { useListener } from "../../ui/hooks/useListener";
import { keepStored, readStored } from "@/lib/storage";

type Preferences = { design: Design; dark: boolean; illustration: boolean };
const keys = {
  design: "itinit.design",
  dark: "itinit.appearance",
  illustration: "itinit.illustration",
};
const initial: Preferences = {
  design: "daybreak",
  dark: false,
  illustration: true,
};

function readAppearance(): Preferences {
  const systemDark = matchMedia("(prefers-color-scheme: dark)").matches;
  const mode = readStored(keys.dark);
  const design = readStored(keys.design);
  return {
    design: design && Object.hasOwn(designs, design) ? (design as Design) : initial.design,
    dark: mode === "dark" || (mode !== "light" && systemDark),
    illustration: readStored(keys.illustration) !== "hidden",
  };
}

const keepOnDevice = ({ design, dark, illustration }: Preferences) =>
  keepStored(keys.design, design) &&
  keepStored(keys.dark, dark ? "dark" : "light") &&
  keepStored(keys.illustration, illustration ? "shown" : "hidden");

const never = () => () => {};

export function useAppearance(account: Account | null) {
  const [chosen, setValue] = useState<Preferences>();
  // The server can't read this device, so the first render uses the defaults.
  const onDevice = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const value = useMemo(() => chosen ?? (onDevice ? readAppearance() : initial), [chosen, onDevice]);
  const [unsaved, setUnsaved] = useState(false);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = value.dark ? "dark" : "light";
    root.dataset.design = value.design;
    return () => {
      delete root.dataset.theme;
      delete root.dataset.design;
    };
  }, [value.design, value.dark]);

  useListener("window", "storage", (e) => {
    if (!unsaved && (e.key === null || Object.values(keys).includes(e.key))) setValue(readAppearance());
  });

  const [adopted, setAdopted] = useState<string>();
  if (account && adopted !== account.id) {
    const { design = value.design, dark = value.dark, illustration = value.illustration } = account.settings;
    setAdopted(account.id);
    setValue({ design, dark, illustration });
  }
  // The device's copy only covers the moment before the account loads.
  const keep = useEffectEvent(() => void keepOnDevice(value));
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- Signing in finishes on the server, not in an event of this page.
    if (adopted) keep();
  }, [adopted]);

  function change(update: Partial<Preferences>) {
    const next = { ...value, ...update };
    setValue(next);
    setUnsaved(!keepOnDevice(next));
  }
  return { ...value, unsaved, change };
}
