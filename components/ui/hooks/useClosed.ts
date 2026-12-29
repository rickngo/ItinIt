import { useEffect, useRef } from "react";

/** Tells work that is still running whether what started it has closed. */
export function useClosed() {
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => void (closed.current = true);
  }, []);
  return closed;
}
