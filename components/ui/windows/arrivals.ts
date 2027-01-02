import { createContext, useEffect, useRef, useState } from "react";

type Arriving = {
  waiting: boolean;
  whileArriving: (arriving: Promise<void>) => void;
  whenArrived: (act: () => void) => void;
};
export const Arrivals = createContext<Arriving>({
  waiting: false,
  whileArriving: () => {},
  whenArrived: (act) => act(),
});

export function useArrivals(): Arriving {
  const arriving = useRef(new Set<Promise<void>>());
  const open = useRef(true);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);
  async function wait(act: () => void) {
    setWaiting(true);
    await Promise.all(arriving.current);
    if (!open.current) return;
    setWaiting(false);
    act();
  }
  return {
    waiting,
    whileArriving(arrival) {
      arriving.current.add(arrival);
      void arrival.finally(() => arriving.current.delete(arrival));
    },
    whenArrived(act) {
      if (waiting) return;
      if (arriving.current.size) void wait(act);
      else act();
    },
  };
}
