// Fictional April 5–18 itinerary for reviewing the two-week layout.
function japanSample() {
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const places = [
    "Tokyo",
    "Tokyo",
    "Tokyo",
    "Kanazawa",
    "Kanazawa",
    "Kyoto",
    "Kyoto",
    "Kyoto",
    "Nara",
    "Osaka",
    "Osaka",
    "Osaka",
    "Osaka",
    "Osaka",
  ];
  const events = [],
    saved = [],
    subtypes = new Map();
  function idea(name, kind, region, area, sub) {
    saved.push([name, kind, region, area]);
    subtypes.set(name, sub);
  }
  idea("Kissa Aoi", "food", "Tokyo", "Ueno", "Café");
  idea(
    "Higashi Chaya stroll",
    "art",
    "Kanazawa",
    "Higashiyama",
    "Walking tour",
  );
  idea("Menya Ino", "food", "Kyoto", "Nakagyo", "Ramen");
  idea("Nakanoshima Park", "nature", "Osaka", "Kita", "Outdoors");
  function visit(day, start, hours, name, kind, area, sub, booked = false) {
    idea(name, kind, places[day], area, sub);
    events.push([day, start, hours, name, kind, booked]);
  }
  function train(day, start, hours, from, to, booked = true) {
    events.push([
      day,
      start,
      hours,
      "Train to " + to,
      "ride",
      booked,
      "",
      [from, to],
      "Train",
    ]);
  }
  visit(0, 11, 2, "Senso-ji", "art", "Asakusa", "Heritage");
  visit(0, 14, 1.5, "Sumida riverside", "nature", "Asakusa", "Outdoors");
  visit(1, 9, 2, "Ueno Park", "nature", "Ueno", "Garden");
  visit(1, 12, 1, "Market lunch", "food", "Ueno", "Street food");
  visit(1, 15, 2, "Ceramics gallery", "art", "Yanaka", "Gallery");
  visit(2, 9, 2, "Meiji Jingu", "art", "Shibuya", "Shrine");
  visit(2, 14, 1.5, "Coffee workshop", "food", "Shibuya", "Café", true);
  train(3, 8, 2.5, "Tokyo", "Kanazawa");
  visit(3, 12, 1, "Omicho Market", "food", "Musashimachi", "Seafood");
  visit(3, 14, 2, "Castle gardens", "nature", "Marunouchi", "Garden");
  visit(4, 9, 2, "Kenroku-en", "nature", "Kenrokumachi", "Garden");
  visit(
    4,
    13,
    1.5,
    "Gold leaf workshop",
    "art",
    "Higashiyama",
    "Workshop",
    true,
  );
  train(5, 9, 2.5, "Kanazawa", "Kyoto");
  visit(5, 14, 2, "Gion walk", "art", "Gion", "Walking tour");
  visit(6, 8, 2, "Bamboo grove", "nature", "Arashiyama", "Outdoors");
  visit(6, 12, 1, "Riverside soba", "food", "Arashiyama", "Soba");
  visit(7, 9, 2, "Kiyomizu-dera", "art", "Higashiyama", "Heritage");
  visit(7, 14, 1.5, "Pottery studio", "art", "Higashiyama", "Workshop", true);
  train(8, 8, 1, "Kyoto", "Nara", false);
  visit(8, 10, 2, "Nara Park", "nature", "Noborioji", "Outdoors");
  visit(8, 13, 1.5, "Todai-ji", "art", "Zoshicho", "Heritage");
  train(8, 16, 1, "Nara", "Kyoto", false);
  train(9, 10, 1, "Kyoto", "Osaka", false);
  visit(9, 12, 1.5, "Kuromon Market", "food", "Nipponbashi", "Street food");
  visit(9, 16, 2, "Canal walk", "nature", "Dotonbori", "Outdoors");
  visit(10, 9, 2, "Osaka Castle", "art", "Chuo", "Heritage");
  visit(10, 13, 1, "Okonomiyaki lunch", "food", "Namba", "Okonomiyaki");
  visit(11, 10, 2, "Aquarium", "art", "Minato", "Aquarium", true);
  visit(11, 15, 1, "Bay overlook", "nature", "Minato", "Outdoors");
  visit(12, 9, 2, "Minoh falls", "nature", "Minoh", "Hike");
  visit(12, 17, 2, "Farewell dinner", "food", "Umeda", "Izakaya", true);
  visit(13, 8, 1, "Last morning coffee", "food", "Namba", "Café");
  train(13, 11, 1, "Namba", "Kansai Airport");
  const hotels = [
    ["Sumida House", "Tokyo", 17600, "Free until Apr 1"],
    ["Korin Inn", "Kanazawa", 13800, "Free until Apr 4"],
    ["Hana House", "Kyoto", 17800, "Free until Apr 6"],
    ["Namba Terrace", "Osaka", 15200, "Free until Apr 9"],
    ["Umeda Garden", "Osaka", 14200, "Non-refundable"],
    ["Canal Lodge", "Osaka", 12900, "Free until Apr 11"],
    ["Yanaka Rooms", "Tokyo", 15600],
    ["Kamo Terrace", "Kyoto", 19200],
    ["Riverstone", "Kanazawa", 16100],
  ].map(([name, area, price, policy], i) => ({
    name,
    area,
    price,
    policy,
    subRegion: [
      "Asakusa",
      "Nagamachi",
      "Higashiyama",
      "Namba",
      "Umeda",
      "Dotonbori",
      "Yanaka",
      "Nakagyo",
      "Higashiyama",
    ][i],
  }));
  const nights = [0, 0, 0, 1, 1, 2, 2, 2, 2, null, 3, 3, 3];
  const tickets = [
    { reference: "TY-183" },
    null,
    { reference: "KY-502" },
    null,
  ];
  return {
    days: places.map((_, i) => weekdays[i % 7]),
    places,
    events,
    saved,
    hotels,
    nights,
    confirmed: nights.map((i) => !!tickets[i]),
    stayBookings: nights.map((i) => tickets[i] || null),
    subtypes,
    mine: new Set(["Menya Ino"]),
    others: new Map([
      ["Kissa Aoi", ["Mia"]],
      ["Menya Ino", ["Kai"]],
    ]),
    previous: null,
    first: 0,
  };
}
