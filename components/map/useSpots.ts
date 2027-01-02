import { useEffect, useEffectEvent } from "react";
import { findMapPositions } from "@/lib/cloud";
import type { Wanted } from "@/lib/map/schema";
import { isArea, isVague, type Spot, type Trip } from "@/lib/model";
import { noteProblem } from "@/lib/problems";
import { attempt } from "../ui/attempt";
import { createMemory, useMemory } from "../ui/hooks/memory";
import { keyOf, type Lookups } from "./lookups";

type Spots = Record<string, Spot | null>;
type Known = { spots: Spots; limited: boolean; failed: boolean };
type Resolved = { spot: Spot | null } | { ask: Wanted };

const initial: Known = { spots: {}, limited: false, failed: false };
const memory = createMemory<Known>();
const known = (trip: string) => memory.read(trip) ?? initial;

const fits = (found: Spot, ask: Wanted, { near, aboutArea }: Lookups) =>
  near || !isArea(found) || (!isVague(found) && ("placeId" in ask || !!aboutArea));

function resolve(lookups: Lookups, spots: Spots): Resolved {
  const { spot, wanted } = lookups;
  if (spot) return { spot };
  for (const ask of wanted) {
    const found = spots[keyOf(ask)];
    if (found === undefined) return { ask };
    if (found && fits(found, ask, lookups)) return { spot: found };
  }
  return { spot: null };
}

const underWay = new Set<string>();

async function ask(trip: Trip["id"], missing: string[]) {
  const nameOf = (key: string) => trip + "\n" + key;
  const keys = missing.filter((key) => !underWay.has(nameOf(key)));
  if (!keys.length) return;
  for (const key of keys) underWay.add(nameOf(key));
  const wanted = keys.map((key) => JSON.parse(key) as Wanted);
  await attempt(
    async () => {
      const { positions, limited, failed = false } = await findMapPositions(trip, wanted);
      const complete = !limited && !failed;
      const found = keys.flatMap((key, i) => {
        const spot = positions[i] ?? null;
        return spot || complete ? [[key, spot] as const] : [];
      });
      const spots = { ...known(trip).spots, ...Object.fromEntries(found) };
      memory.write(trip, { spots, limited, failed });
    },
    {
      failed: (error) => {
        noteProblem("Positions on the map", error);
        memory.write(trip, { ...known(trip), failed: true });
      },
      done: () => {
        for (const key of keys) underWay.delete(nameOf(key));
      },
    },
  );
}

export function useSpots({ id }: Trip, lookups: Lookups[], allowed: boolean) {
  const [{ spots, limited, failed }] = useMemory(memory, id, initial);
  const resolved = lookups.map((each) => resolve(each, spots));
  const missing = resolved.flatMap((each) => ("ask" in each ? [keyOf(each.ask)] : []));
  const asked = [...new Set(missing)].toSorted().join("\n");
  const askMissing = () => {
    if (allowed && asked) void ask(id, asked.split("\n"));
  };
  const askOnChange = useEffectEvent(askMissing);
  useEffect(() => {
    askOnChange();
  }, [asked, allowed, id]);
  return {
    spots: resolved.map((each) => ("ask" in each ? undefined : each.spot)),
    finding: allowed && !!asked && !limited && !failed,
    limited,
    failed,
    retry: askMissing,
  };
}
