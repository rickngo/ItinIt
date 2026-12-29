import { isCalendarDate, localEndpoint, ticketEndpoint, type TimeRange } from "@/lib/model";
import { isTimeZone } from "@/lib/timeZones";

export type LocalTime = ReturnType<typeof localEndpoint> & { later?: boolean };

export function ticketInput(endpoint: TimeRange["start"]): LocalTime {
  const local = localEndpoint(endpoint);
  return {
    ...local,
    later:
      Date.parse(ticketEndpoint(local.date, local.time, local.zone).instant) !== Date.parse(endpoint.instant),
  };
}

export function readTicket(start: LocalTime, end: LocalTime): TimeRange {
  function read(local: LocalTime) {
    if (!isTimeZone(local.zone)) throw Error("Choose a valid time zone for each local time.");
    return ticketEndpoint(local.date, local.time, local.zone, local.later);
  }
  const ticket = { start: read(start), end: read(end) };
  if (Date.parse(ticket.end.instant) <= Date.parse(ticket.start.instant))
    throw Error("The arrival or end must follow the start after converting both time zones.");
  return ticket;
}

export function ticketProblem(start: LocalTime, end: LocalTime): string {
  if (!isTimeZone(start.zone)) return "ticketStartZone";
  for (const [name, local] of [
    ["ticketStart", start],
    ["ticketEnd", end],
  ] as const) {
    if (!isCalendarDate(local.date)) return name + "Date";
    try {
      ticketEndpoint(local.date, local.time, local.zone, local.later);
    } catch {
      return name + "Time";
    }
  }
  return "ticketEndTime";
}
