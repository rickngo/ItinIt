type Values = Record<string, string>;

const block = (kind: string, values: Values) =>
  [`[${kind}]`, ...Object.entries(values).map(([name, value]) => `${name}: ${value}`.trim())].join("\n");
export const transport = (values: Values) => block("transport", values);
export const stay = (values: Values) => block("stay", values);
export const reply = (...blocks: string[]) => ["ITINIT BOOKINGS 1", ...blocks, "END"].join("\n\n");

export const flight = {
  kind: "Flight",
  from: "Edmonton International Airport",
  "from city": "Edmonton, Canada",
  "from airport code": "YEG",
  to: "Haneda Airport",
  "to city": "Tokyo, Japan",
  "to airport code": "HND",
  "departure date": "2027-04-05",
  "departure time": "13:00",
  "arrival date": "2027-04-06",
  "arrival time": "15:30",
  number: "AB 123",
  seat: "",
  "confirmation number": "K7M2QX",
  connects: "",
};
export const train = {
  kind: "Train",
  from: "Tokyo Station",
  "from city": "Tokyo, Japan",
  to: "Kyoto Station",
  "to city": "Kyoto, Japan",
  "departure date": "2027-04-07",
  "departure time": "09:00",
  "arrival date": "2027-04-07",
  "arrival time": "11:15",
};
export const placeToStay = {
  name: "Kamo Garden Hotel: East Wing",
  address: "12 Riverside, Kyoto",
  "check-in date": "2027-04-07",
  "check-in from": "15:00",
  "checkout date": "2027-04-10",
  "checkout by": "11:00",
  "free cancellation until": "",
  "confirmation number": "5521904",
};
export const airReply = reply(transport(flight), stay(placeToStay), transport(train));
