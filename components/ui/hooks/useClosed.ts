import { useEffect, useRef } from "react";

export function useClosed() {
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => void (closed.current = true);
  }, []);
  return closed;
}
