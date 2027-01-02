import { useEffect, useEffectEvent } from "react";
import { findMapPositions } from "@/lib/cloud";
import type { Position, Wanted } from "@/lib/map/schema";
import type { Trip } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { attempt } from "../ui/attempt";
import { createMemory, useMemory } from "../ui/hooks/memory";
import { keyOf, type Pin } from "./pins";

type Known = { positions: Record<string, Position | null>; limited: boolean; failed: boolean };

const initial: Known = { positions: {}, limited: false, failed: false };
const memory = createMemory<Known>();

export type Located = { pin: Pin; position: Position };

const known = (trip: string) => memory.read(trip) ?? initial;

async function ask(trip: Trip["id"], keys: string[]) {
  const wanted = keys.map((key) => JSON.parse(key) as Wanted);
  await attempt(
    async () => {
      const answer = await findMapPositions(trip, wanted);
      const found = keys.flatMap((key, i) => {
        const position = answer.positions[i] ?? null;
        return position || !answer.limited ? [[key, position] as const] : [];
      });
      const positions = { ...known(trip).positions, ...Object.fromEntries(found) };
      memory.write(trip, { positions, limited: answer.limited, failed: false });
    },
    {
      failed: (error) => {
        noteProblem("Positions on the map", error);
        memory.write(trip, { ...known(trip), failed: true });
      },
    },
  );
}

export function usePositions({ id }: Trip, pins: Pin[], allowed: boolean) {
  const [{ positions, limited, failed }] = useMemory(memory, id, initial);
  const missing = pins.flatMap(({ wanted }) => (wanted && !(keyOf(wanted) in positions) ? [wanted] : []));
  const asked = [...new Set(missing.map(keyOf))].toSorted().join("\n");
  const askMissing = () => {
    if (allowed && asked) void ask(id, asked.split("\n"));
  };
  const askOnChange = useEffectEvent(askMissing);
  useEffect(() => {
    askOnChange();
  }, [asked, allowed, id]);

  const located: Located[] = [];
  const without: Pin[] = [];
  for (const pin of pins) {
    const position = pin.wanted && positions[keyOf(pin.wanted)];
    if (position) located.push({ pin, position });
    else if (!pin.wanted || position === null) without.push(pin);
  }
  return {
    located,
    without,
    finding: allowed && !!asked && !limited && !failed,
    limited,
    failed,
    retry: askMissing,
  };
}
