import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { type Design, designs } from "@/lib/accountSettings";
import type { Account } from "@/lib/cloud";
import { useListener } from "../../ui/hooks/useListener";
import { useDarkDevice } from "../../ui/hooks/useMedia";
import { eraseStored, keepStored, readStored } from "@/lib/storage";

type Preferences = { design: Design; dark?: boolean; illustration: boolean };
const keys = {
  design: "itinit.design",
  dark: "itinit.color-mode",
  illustration: "itinit.illustration",
};
const initial: Preferences = {
  design: "daybreak",
  illustration: true,
};

function readAppearance(): Preferences {
  const mode = readStored(keys.dark);
  const design = readStored(keys.design);
  return {
    design: design && Object.hasOwn(designs, design) ? (design as Design) : initial.design,
    dark: mode ? mode === "dark" : undefined,
    illustration: readStored(keys.illustration) !== "hidden",
  };
}

const keepOnDevice = ({ design, dark, illustration }: Preferences) =>
  keepStored(keys.design, design) &&
  (dark === undefined ? eraseStored(keys.dark) : keepStored(keys.dark, dark ? "dark" : "light")) &&
  keepStored(keys.illustration, illustration ? "shown" : "hidden");

const never = () => () => {};

export function useAppearance(account: Account | null) {
  const [chosen, setValue] = useState<Preferences>();
  const [previewed, setPreviewed] = useState<Partial<Preferences>>({});
  // The server can't read this device, so the first render uses the defaults.
  const onDevice = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const value = useMemo(() => chosen ?? (onDevice ? readAppearance() : initial), [chosen, onDevice]);
  const deviceDark = useDarkDevice();
  const shown = { ...value, ...previewed };
  const dark = shown.dark ?? deviceDark;
  const { design } = shown;
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? "dark" : "light";
    root.dataset.design = design;
    return () => {
      delete root.dataset.theme;
      delete root.dataset.design;
    };
  }, [design, dark]);

  useListener("window", "storage", (e) => {
    if (e.key === null || Object.values(keys).includes(e.key)) setValue(readAppearance());
  });

  const [adopted, setAdopted] = useState<string>();
  if (account && adopted !== account.id) {
    const { settings } = account;
    setAdopted(account.id);
    setValue({
      design: settings.design ?? value.design,
      dark: settings.dark ?? value.dark,
      illustration: settings.illustration ?? value.illustration,
    });
  }
  const keepAdopted = useEffectEvent(() => void keepOnDevice(value));
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- Signing in finishes on the server, not in an event of this page.
    if (adopted) keepAdopted();
  }, [adopted]);

  const changed =
    design !== value.design || shown.dark !== value.dark || shown.illustration !== value.illustration;
  return {
    ...shown,
    dark,
    changed,
    preferences: shown,
    preview: (update: Partial<Preferences>) => setPreviewed((now) => ({ ...now, ...update })),
    discard: useCallback(() => setPreviewed({}), []),
    keep: () => {
      setValue(shown);
      setPreviewed({});
      keepOnDevice(shown);
    },
  };
}

export function usePreview({ discard }: Pick<ReturnType<typeof useAppearance>, "discard">) {
  useEffect(() => discard, [discard]);
}
