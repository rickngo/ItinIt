import { isCalendarDate } from "./model";
import { firstOf, sure } from "./sure";

const fields = {
  stay: [
    "name",
    "address",
    "check-in date",
    "check-in from",
    "checkout date",
    "checkout by",
    "free cancellation until",
    "confirmation number",
  ],
  transport: [
    "kind",
    "from",
    "from city",
    "from airport code",
    "to",
    "to city",
    "to airport code",
    "departure date",
    "departure time",
    "arrival date",
    "arrival time",
    "number",
    "seat",
    "confirmation number",
    "connects",
  ],
} as const;

type Kind = keyof typeof fields;
type Values<K extends Kind> = Partial<Record<(typeof fields)[K][number], string>>;
export type PastedBooking = { kind: "stay"; values: Values<"stay"> } | PastedTransport;
export type PastedTransport = { kind: "transport"; values: Values<"transport"> };

const kinds: Record<string, string> = {
  Flight: "flight plane airplane air",
  Train: "train rail subway metro tram",
  Bus: "bus coach shuttle",
  Car: "car rental",
  Ferry: "ferry boat ship",
  Taxi: "taxi cab transfer",
};
const kindChoices = new Intl.ListFormat("en", { type: "disjunction" }).format(Object.keys(kinds));

const START = "ITINIT BOOKINGS 1";
const END = "END";

const template = (kind: Kind) =>
  [`[${kind}]`, ...fields[kind].map((name) => name + ":" + (name === "kind" ? " " + kindChoices : ""))].join(
    "\n",
  );

export const bookingPrompt = `Turn the bookings I give you into the format below, so I can paste them into my trip planner.

Rules:
- Reply with one code block and nothing else.
- Start with "${START}" and finish with "${END}".
- Write one [stay] for each hotel or other place to stay, and one [transport] for each flight, train, bus, car, ferry or taxi.
- A return trip is two [transport] blocks. For a connection, write each leg as its own [transport], and add "connects: yes" to every leg after the first.
- Copy dates and times exactly as the booking shows them, in local time. Do not convert time zones.
- Write dates like 2027-04-05 and times like 18:30.
- "from" and "to" are the station, stop or port. "from city" and "to city" are the city and country, such as "Paris, France".
- If something is not in the booking, leave it empty. Never guess, not even the year. You may add only the city, country and airport codes yourself.
- Leave out names of people, payment details and passport numbers.

${START}

${template("stay")}

${template("transport")}

${END}

My bookings:
`;

const letters = (text: string) => text.toLowerCase().replace(/[^a-z]/g, "");
const nothing = /^([-–—]|n\/?a|none|unknown|null|empty|not .*)$/i;

function readDate(text: string) {
  const day = text.replaceAll("/", "-");
  return isCalendarDate(day) ? day : undefined;
}

function readTime(text: string) {
  const [, hour, minute, half] = /^(\d{1,2}):(\d\d)(?::00)?\s*([ap])?\.?(?:m\.?)?$/i.exec(text) ?? [];
  if (!hour || !minute) return;
  const twelve = half?.toLowerCase();
  if (twelve && (+hour < 1 || +hour > 12)) return;
  const hours = twelve ? (+hour % 12) + (twelve === "p" ? 12 : 0) : +hour;
  if (hours < 24 && +minute < 60) return String(hours).padStart(2, "0") + ":" + minute;
}

const readKind = (text: string) =>
  Object.keys(kinds).find((kind) =>
    sure(kinds[kind])
      .split(" ")
      .includes(firstOf(text.toLowerCase().split(" "))),
  );

const readCode = (text: string) => (/^[a-z]{3}$/i.test(text) ? text.toUpperCase() : undefined);

function readValue(name: string, text: string) {
  if (/ (date|until)$/.test(name)) return readDate(text);
  if (/ time$|^check-in from$|^checkout by$/.test(name)) return readTime(text);
  if (name === "kind") return readKind(text);
  if (name.endsWith(" code")) return readCode(text);
  if (name === "connects") return /^(yes|true)$/i.test(text) ? "yes" : undefined;
  return text;
}

const plain = (line: string) =>
  line
    .replace(/[\u200b\ufeff]/g, "")
    .replaceAll("\u00a0", " ")
    .replace(/\*\*|__|`|\\/g, "")
    .replace(/^[\s>*•·#-]+/, "")
    .trim();

/** Reads an AI's reply, also with chat text around it. What can't be read is left out. */
export function readBookings(reply: string): { bookings: PastedBooking[]; cutOff: boolean } {
  const read: { kind: Kind; values: Record<string, string> }[] = [];
  let open = false;
  for (const line of reply.split(/\r?\n/).map(plain)) {
    const heading = /^\[?\s*(stay|transport)\s*\d*\s*\]?:?$/i.exec(line);
    if (heading) {
      read.push({ kind: sure(heading[1]).toLowerCase() as Kind, values: {} });
      open = true;
    } else if (line === END) {
      open = false;
    }
    const pair = open && /^([^:：]+)[:：](.*)$/.exec(line);
    const now = read.at(-1);
    if (!pair || !now) continue;
    const text = sure(pair[2])
      .trim()
      .replace(/^["“”]|["“”]$/g, "");
    const name = fields[now.kind].find((field) => letters(field) === letters(sure(pair[1])));
    if (!name || !text || nothing.test(text) || text === kindChoices) continue;
    const value = readValue(name, text);
    if (value) now.values[name] = value;
  }
  const bookings = read.filter(({ values }) => Object.keys(values).length) as PastedBooking[];
  return { bookings, cutOff: bookings.length > 0 && open };
}
