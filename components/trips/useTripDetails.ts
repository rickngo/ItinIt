import { useState } from "react";
import { isCalendarDate, type Trip } from "@/lib/model";
import { isTimeZone, timeZoneNames } from "@/lib/timeZones";
import { message } from "../ui/message";

function placeProblem(title: string, destination: string, start: string, end: string) {
  if (!title.trim() || !destination.trim()) return "Add a trip name and destination.";
  if (!isCalendarDate(start) || !isCalendarDate(end) || start > end)
    return "Choose a start and end date in order.";
  return "";
}

function zoneProblem(zone: string) {
  if (isTimeZone(zone)) return "";
  if (!zone) return "Choose the main time zone.";
  const listed = timeZoneNames().some((name) => name.toLowerCase() === zone.toLowerCase());
  return listed
    ? `This browser cannot use ${zone}. Choose a different time zone.`
    : "Choose a valid time zone.";
}

export function useTripDetails(initial?: Trip) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [start, setStart] = useState(initial?.startDate ?? "");
  const [end, setEnd] = useState(initial?.endDate ?? "");
  const [zone, setZone] = useState(initial?.timeZone ?? "");
  const [choices, setChoices] = useState<string[]>([]);
  const [error, setError] = useState("");

  function accept(problem: string) {
    setError(problem);
    return !problem;
  }

  return {
    title,
    setTitle,
    destination,
    setDestination,
    start,
    setStart,
    end,
    setEnd,
    zone,
    setZone,
    choices,
    setChoices,
    error,
    clearError: () => setError(""),
    acceptPlace: () => accept(placeProblem(title, destination, start, end)),
    acceptZone: () => accept(zoneProblem(zone.trim())),
    values: () => ({
      title: title.trim(),
      destination: destination.trim(),
      startDate: start,
      endDate: end,
      timeZone: zone.trim(),
    }),
    async save(run: () => Promise<void>) {
      setError("");
      try {
        await run();
      } catch (failure) {
        setError(message(failure, "Couldn’t save this trip. Try again."));
      }
    },
  };
}

export type TripDetails = ReturnType<typeof useTripDetails>;
