import { useEffect, useState } from "react";
import { createPause } from "../timers";

export function useTimer() {
  const [pause] = useState(createPause);
  useEffect(() => pause.stop, [pause]);
  return pause;
}
