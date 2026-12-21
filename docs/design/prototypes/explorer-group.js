// A fictional group itinerary. The two flight segments share one ticket.
const people = ["Mia", "Kai", "Ava", "Leo", "Noor", "Sam"];
const teams = [
  [1, 3, 5],
  [2, 4, 6],
];
const isGroup = () => activeTrip === 2;
const flyer = (e) => e[12] === "flight";
const team = (e) => (typeof e[12] === "number" ? e[12] : 0);
const attendees = (e) =>
  teams[team(e) - 1]?.map((id) => people[id - 1]).join(", ") || "Everyone";
const viewing = (e) =>
  !filter || !team(e) || teams[team(e) - 1].includes(filter);
const inTransit = (d) => isGroup() && d === 1;
const comparing = (d) =>
  isGroup() &&
  d >= 2 &&
  d <= 4 &&
  nights[d] === null &&
  stayBookings[d]?.choice;
function groupTrip() {
  const sample = japanSample();
  sample.places.splice(
    0,
    5,
    "Singapore",
    "Singapore",
    "Tokyo",
    "Tokyo",
    "Tokyo",
  );
  sample.events = sample.events.filter((e) => e[0] >= 5);
  sample.events.find((e) => e[0] === 5)[7] = ["Tokyo", "Kyoto"];
  sample.saved = sample.saved.filter((a) =>
    sample.events.some((e) => e[3] === a[0]),
  );
  const ideas = [
    ["Kaya toast", "food", "Singapore", "Katong", "Breakfast"],
    ["Cloud Forest", "nature", "Singapore", "Marina Bay", "Garden"],
    ["Yanaka stroll", "art", "Tokyo", "Yanaka", "Walking tour"],
    ["Kissa Aoi", "food", "Tokyo", "Ueno", "Café"],
    ["Kamo riverside", "nature", "Kyoto", "Gion", "Outdoors"],
    ["Menya Ino", "food", "Kyoto", "Nakagyo", "Ramen"],
    ["Namba arcade", "art", "Osaka", "Namba", "Shopping"],
  ];
  for (const [name, , , , sub] of ideas) sample.subtypes.set(name, sub);
  sample.saved.unshift(...ideas.map((a) => a.slice(0, 4)));
  function visit(d, t, h, name, kind, area, booked = false, group = 0) {
    const e = [d, t, h, name, kind, booked];
    e[12] = group;
    sample.events.push(e);
    sample.saved.push([name, kind, sample.places[d], area]);
    sample.subtypes.set(
      name,
      { food: "Dining", nature: "Outdoors", art: "Culture" }[kind],
    );
  }
  visit(0, 8, 1, "Kopi & eggs", "food", "Tiong Bahru");
  visit(0, 10, 2, "Botanic Gardens", "nature", "Tanglin");
  visit(0, 12.5, 1.5, "Hawker lunch", "food", "Maxwell");
  visit(0, 15, 2, "National Gallery", "art", "Civic District", true);
  visit(0, 19, 1.5, "Satay street", "food", "Lau Pa Sat");
  visit(1, 8.5, 2, "Gardens by the Bay", "nature", "Marina Bay", true);
  visit(1, 11.5, 1.5, "Laksa at Katong", "food", "Katong");
  visit(1, 14, 2, "Peranakan Museum", "art", "Bras Basah");
  sample.events.push([
    1,
    19,
    1,
    "Airport transfer",
    "ride",
    false,
    "",
    ["Katong", "Changi Airport"],
    "Airport bus",
    "Bus",
  ]);
  sample.events.push([
    1,
    23,
    8,
    "Singapore → Tokyo",
    "ride",
    true,
    "",
    ["Singapore · SIN", "Tokyo · HND"],
    "Overnight flight",
    "Flight",
    null,
    { reference: "SKY-061" },
    "flight",
  ]);
  visit(2, 10, 1.5, "Drop bags & brunch", "food", "Asakusa");
  visit(2, 13, 2, "Senso-ji", "art", "Asakusa");
  visit(2, 16, 1.5, "Sumida riverside", "nature", "Asakusa");
  visit(3, 9, 3, "Ueno Park", "nature", "Ueno", false, 1);
  visit(3, 9, 3, "Art lab", "art", "Azabudai", true, 2);
  visit(3, 12.5, 1.5, "Lunch together", "food", "Ginza", true);
  visit(3, 15, 2, "Imperial gardens", "nature", "Chiyoda");
  visit(4, 8, 1.5, "Tsukiji Market", "food", "Tsukiji");
  visit(4, 10.5, 2, "Meiji Jingu", "nature", "Shibuya");
  visit(4, 14, 2, "Tea workshop", "art", "Shibuya", true);
  visit(4, 18, 2, "Shibuya dinner", "food", "Shibuya");
  sample.hotels[1] = {
    name: "Katong House",
    area: "Singapore",
    subRegion: "Katong",
  };
  sample.hotels[8] = {
    name: "Ueno Garden",
    area: "Tokyo",
    subRegion: "Ueno",
    price: 18200,
    policy: "Free until Apr 3",
  };
  sample.nights.splice(0, 5, 1, null, null, null, null);
  sample.confirmed.splice(0, 5, true, false, false, false, false);
  const choice = { choice: true };
  sample.stayBookings.splice(
    0,
    5,
    { reference: "KT-25" },
    null,
    choice,
    choice,
    choice,
  );
  sample.anytime = [
    { d: 0, name: "Cloud Forest" },
    { d: 2, name: "Kissa Aoi" },
    { d: 4, name: "Yanaka stroll" },
  ];
  sample.others.set("Cloud Forest", ["Mia", "Noor"]);
  return sample;
}
function flight() {
  show(
    "Overnight flight",
    `<p class="row positive">${icon("badge-check")} Booked · All six travelers</p>
 <div class="flightTimes"><small>Tue, Apr 6 · Singapore</small><h2>23:00 SGT · SIN</h2><p>${icon("route")} 8 hours · Clocks ahead 1 hour</p><small>Wed, Apr 7 · Tokyo</small><h2>08:00 JST · HND</h2></div>
 <p>In transit overnight. No hotel needed on April 6.</p><button class="border" onclick="popup.close();collection(-1);setList(false);move(1-first);sc.scrollTop=sc.scrollHeight">Show departure</button>`,
  );
}
function hotelChoice() {
  show(
    "Tokyo · Apr 7 – 10",
    `<p>3 nights · 6 travelers</p><p>Choose a hotel to add it to the itinerary as planned. The other options stay in your Library.</p>` +
      [0, 6, 8]
        .map(
          (i) =>
            `<button class="option" onclick="selectHotel(${i})"><span><b>${esc(hotels[i].name)}</b><small>${esc(hotels[i].subRegion || "Tokyo")}</small></span><span class="push">${amount(hotels[i])} / night</span>${icon("chevron-right")}</button>`,
        )
        .join("") +
      '<p><button class="border" onclick="popup.close()">Keep undecided</button></p>',
    true,
  );
}
function selectHotel(i) {
  snapshot();
  nights.fill(i, 2, 5);
  stayBookings.fill(null, 2, 5);
  popup.close();
  render();
}
function choosePerson() {
  show(
    "Whose itinerary?",
    ["Everyone", ...people]
      .map(
        (name, i) =>
          `<button class="option ${filter === i ? "active" : ""}" onclick="setPerson(${i})">${icon(i === filter ? "check" : "group")}${name}<small class="push">${i === 0 ? "6 travelers" : teams[0].includes(i) ? "Ueno Park" : "Art lab"}</small></button>`,
      )
      .join("") +
      "<p>On Apr 8 the group splits for the morning and meets again at 12:30 for lunch.</p>",
  );
}
function setPerson(id) {
  filter = id;
  $("person").textContent = people[id - 1] || "Everyone · 6";
  popup.close();
  render();
}
function splitDetails() {
  show(
    "Separate plans",
    "<p>Thu, Apr 8 · 09:00 – 12:00 JST</p>" +
      events
        .filter(team)
        .map(
          (e) =>
            `<p><b>${esc(e[3])}${e[5] ? " · Booked" : ""}</b><br>${attendees(e)}</p>`,
        )
        .join("") +
      '<p>12:30 · Lunch together in Ginza</p><button class="primary" onclick="choosePerson()">View a traveler</button>',
  );
}
let focusMode = false,
  cardStyle = "Essentials",
  custom = {
    icon: true,
    times: true,
    duration: false,
    category: false,
    location: true,
    booking: true,
    interest: false,
  };
function focusAgenda() {
  focusMode = !focusMode;
  document.body.classList.toggle("focusMode", focusMode);
  $("focusAgenda").innerHTML =
    icon("maximize-2") + (focusMode ? "Exit focus" : "Focus");
  $("focusAgenda").setAttribute("aria-pressed", String(focusMode));
  layout();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && focusMode && !popup.open) focusAgenda();
});
function viewOptions() {
  show(
    "Calendar view",
    `<p><label>Days in view<select id="viewDays">${[1, 3, 4, 5, 6].map((n) => `<option value="${n}" ${n === limit ? "selected" : ""}>Up to ${n} day${n === 1 ? "" : "s"}</option>`).join("")}</select></label></p>
 <label>Card style<select id="cardStyle" onchange="$('fields').hidden=this.value!=='Custom'">${["Essentials", "Outline", "With category", "Custom"].map((s) => `<option ${cardStyle === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>
 <div id="fields" ${cardStyle === "Custom" ? "" : "hidden"}>${Object.keys(
   custom,
 )
   .map(
     (k, j) =>
       `<label class="row"><input type="checkbox" id="field-${k}" ${custom[k] ? "checked" : ""}>${["Icon", "Time range", "Duration", "Category", "Location", "Booked label", "Interest"][j]}</label>`,
   )
   .join("")}</div>
 <div class="row actions"><button onclick="popup.close();focusAgenda()">${focusMode ? "Exit focus" : "Focus mode"}</button><button class="primary push" onclick="applyView()">Apply</button></div>`,
  );
}
function applyView() {
  limit = +$("viewDays").value;
  cardStyle = $("cardStyle").value;
  for (const k of Object.keys(custom)) custom[k] = $("field-" + k).checked;
  popup.close();
  render();
}
function card(e, i) {
  const [d, t, h, name, k, booked] = e;
  if (flyer(e)) return flightCard(false);
  const on = (f) =>
    cardStyle === "Custom"
      ? custom[f]
      : ["icon", "times", "booking"].includes(f) ||
        (f === "category" && cardStyle === "With category");
  const meta = [];
  const range = time(t) + " – " + time(t + h);
  if (on("duration")) meta.push(Math.round(h * 60) + " min");
  if (on("category"))
    meta.push(
      {
        art: "Culture",
        food: "Food & drink",
        nature: "Outdoors",
        ride: "Transport",
      }[k],
    );
  if (on("location"))
    meta.push(items().find((a) => a[0] === name)?.[3] || places[d]);
  const interest = (others.get(name)?.length || 0) + Number(mine.has(name));
  if (on("interest") && interest) meta.push(interest + " interested");
  const split = team(e),
    half = split && !filter;
  const title = esc(
    [name, range, attendees(e), booked ? "Booked" : "", ...meta]
      .filter(Boolean)
      .join(" · "),
  );
  return `<button class="event ${k} ${h > 1 ? "tall" : ""} ${half ? "half lane" + split : ""}" draggable="${!booked && !split && !focusMode}" ondragstart="drag(event,${i})" onclick="${split ? "splitDetails()" : "edit(" + i + ")"}" title="${title}" aria-label="${title}" style="top:calc(var(--hour)*${t - 7} + 2px);height:calc(var(--hour)*${h} - 4px)">
 <b>${on("icon") ? icon(k) : ""}${esc(name)}</b>
 ${on("times") ? "<small>" + range + "</small>" : ""}
 ${split ? '<small class="teamNames">' + attendees(e) + "</small>" : ""}
 ${e[10] ? "<small>Check ticket</small>" : booked ? "<small>" + icon("badge-check") + (on("booking") ? "Booked" : "") + "</small>" : ""}
 ${meta.length ? '<small class="cardMeta">' + esc(meta.join(" · ")) + "</small>" : ""}</button>`;
}
function flightCard(arrival) {
  return `<button class="event ride" style="top:calc(var(--hour)*${arrival ? 0 : 16} + 2px);height:calc(var(--hour) - 4px)" onclick="flight()"><b>${icon("route")}${arrival ? "Arrive Tokyo" : "Fly to Tokyo"}</b><small>${arrival ? "08:00 JST" : "23:00 SGT"} · ✓ Booked</small></button>`;
}
function groupColumn(d) {
  const timed = events
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e[0] === d && viewing(e))
    .sort((a, b) => a.e[1] - b.e[1]);
  let html = d === 2 ? flightCard(true) : "";
  if (d === 3)
    html +=
      '<button class="splitTitle" onclick="splitDetails()">' +
      icon("split") +
      (filter ? "Separate plan" : "2 plans") +
      " · until 12:00</button>";
  let end = d === 2 ? 8 : 7;
  for (const { e, i } of timed) {
    if (e[1] - end >= 1) html += gapButton(d, end, e[1]);
    html += card(e, i);
    end = Math.max(end, e[1] + e[2]);
  }
  if (end < 22) html += gapButton(d, end, 22);
  return html;
}
function gapButton(d, t, end) {
  return `<button class="gapAdd" style="top:calc(var(--hour)*${t - 7});height:calc(var(--hour)*${end - t})" aria-label="Add on ${date(d)} at ${time(t)}" onclick="pickIdea(${d},${t})">+ Add at ${time(t)}</button>`;
}
function libraryNew() {
  if (!isGroup() || $("kind").selectedIndex === 1) return createIdea();
  if ($("kind").selectedIndex === 2) return hotelEditor();
  if ($("kind").selectedIndex === 3)
    return journeyEditor(-1, [first, 18, 1, "", "ride"]);
  show(
    "New in Library",
    `<button class="option" onclick="createIdea()">${icon("plus")}Activity</button><button class="option" onclick="hotelEditor()">${icon("bed-double")}Hotel</button><button class="option" onclick="journeyEditor(-1,[first,18,1,'','ride'])">${icon("route")}Transport</button>`,
  );
}
function groupLibrary() {
  const kind = $("kind").selectedIndex,
    q = $("query").value.toLowerCase().trim();
  const sections = [
    ["Unplanned", []],
    ["Anytime", []],
    ["Scheduled", []],
  ];
  items()
    .map((item, i) => ({
      item,
      i,
      day:
        anytime.find((a) => a.name === item[0])?.d ??
        events.find((e) => e[3] === item[0])?.[0] ??
        -1,
    }))
    .sort((a, b) => a.day - b.day)
    .forEach(({ item: [name, k, region, sub], i }) => {
      const hotel = k === "bed-double",
        ride = k === "ride";
      if (
        (kind && kind !== (hotel ? 2 : ride ? 3 : 1)) ||
        ![name, region, sub, subtypes.get(name)]
          .join(" ")
          .toLowerCase()
          .includes(q)
      )
        return;
      const timed = events.findIndex((e) => e[3] === name),
        flex = anytime.findIndex((a) => a.name === name);
      const planned = hotel ? nights.includes(i - saved.length) : timed >= 0;
      const action = hotel
        ? `hotelEditor(${i - saved.length})`
        : ride
          ? `edit(${timed})`
          : flex >= 0
            ? `timeIdea(${flex})`
            : `placeIdea(${i})`;
      const info = hotel || ride || flex >= 0;
      const detail = ride
        ? date(events[timed][0])
        : flex >= 0
          ? date(anytime[flex].d)
          : [region, sub].filter(Boolean).join(" · ");
      sections[flex >= 0 ? 1 : planned ? 2 : 0][1].push(
        `<div class="row idea" draggable="${!info}" ondragstart="drag(event,${-1 - i})"><span class="tag ${hotel ? "nature" : k}">${icon(k)}</span><button class="ideaName" onclick="${info ? action : "inspect(" + i + ")"}"><b>${esc(name)}</b><small>${esc(detail)}</small></button><button title="${info ? "Open" : "Schedule"} ${esc(name)}" aria-label="${info ? "Open" : "Schedule"} ${esc(name)}" onclick="${action}">${icon(info ? "chevron-right" : "calendar-plus")}</button></div>`,
      );
    });

  $("ideas").innerHTML =
    sections
      .map(([title, entries], j) =>
        entries.length
          ? `<details ${q || kind > 1 || j < 2 ? "open" : ""}><summary>${title} <small>${entries.length}</small></summary>${entries.join("")}</details>`
          : "",
      )
      .join("") || "<small>No matches</small>";
}
function pickIdea(d, t = null) {
  show(
    date(d) + (t === null ? " · Anytime" : " · " + time(t)),
    `<button class="primary" onclick="newSlot(${d},${t})">${icon("plus")}New activity</button><p>From your Library</p><input aria-label="Find an activity" placeholder="Find an activity" oninput="for(const b of this.form?.elements||popup.querySelectorAll('.pick'))b.hidden=!b.textContent.toLowerCase().includes(this.value.toLowerCase())">` +
      saved
        .map(
          ([name, k, loc], i) =>
            `<button class="option pick" onclick="placeIdea(${i},${d},${t})">${icon(k)}${esc(name)}<small class="push">${esc(loc)}</small></button>`,
        )
        .join(""),
    true,
  );
}
function newSlot(d, t) {
  if (t !== null) return edit(-1, false, [d, t, 1, "", "nature"]);
  show(
    "New activity · " + date(d),
    '<form id="newSlot"><label>Name<input required maxlength="50"></label><button class="primary">Add to Anytime</button></form>',
  );
  $("newSlot").onsubmit = (ev) => {
    ev.preventDefault();
    const name = ev.target.querySelector("input").value.trim();
    if (!name) return;
    snapshot();
    saved.unshift([name, "nature", places[d]]);
    anytime.push({ name, d });
    popup.close();
    render();
  };
}
function placeIdea(i, d = first, t = null) {
  if (t !== null) return schedule(i, d, t);
  const [name] = items()[i];
  show(
    name,
    `<label>Day<select id="placeDay">${days.map((_, j) => `<option value="${j}" ${j === d ? "selected" : ""}>${date(j)} · ${places[j]}</option>`).join("")}</select></label><div class="row"><button class="border" onclick="schedule(${i},+$('placeDay').value)">Set time</button><button class="primary push" onclick="assignIdea(${i},+$('placeDay').value)">Add to Anytime</button></div>`,
  );
}
function assignIdea(i, d) {
  snapshot();
  anytime.push({ name: items()[i][0], d });
  first = d < first || d >= first + count ? d : first;
  popup.close();
  render();
}
function timeIdea(i) {
  const entry = anytime[i],
    k = saved.find((a) => a[0] === entry.name)?.[1] || "nature";
  let t = 9;
  while (
    t < 21 &&
    events.some((e) => e[0] === entry.d && e[1] < t + 1 && e[1] + e[2] > t)
  )
    t += 0.5;
  const next = [entry.d, t, 1, entry.name, k];
  next[13] = i;
  edit(-1, false, next);
}
function flexRow(d) {
  const list = anytime.map((a, i) => ({ ...a, i })).filter((a) => a.d === d);
  return list.length
    ? `<button class="row free flexRow" onclick="openFlex(${d})">${icon("calendar-clock")}<span>${esc(list[0].name)}${list.length > 1 ? " +" + (list.length - 1) : ""}</span></button>`
    : '<div class="free"></div>';
}
function openFlex(d) {
  const rows = anytime.map((a, i) => ({ ...a, i })).filter((a) => a.d === d);
  if (rows.length === 1) return timeIdea(rows[0].i);
  show(
    "Anytime · " + date(d),
    rows
      .map(
        (a) =>
          `<button class="option" onclick="timeIdea(${a.i})">${esc(a.name)}<small class="push">Set time</small></button>`,
      )
      .join(""),
  );
}
function groupList(d) {
  const rows = events
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e[0] === d && viewing(e))
    .sort((a, b) => a.e[1] - b.e[1]);
  return (
    `<h3>${date(d)} · ${places[d]}</h3><button onclick="stayEditor(${Math.min(d, 12)})">${nightLabel(d)}</button>${flexRow(d)}${d === 2 ? '<button onclick="flight()">08:00 JST · Tokyo arrival</button>' : ""}` +
    rows
      .map(
        ({ e, i }) =>
          `<button class="listEntry" onclick="edit(${i})"><b>${time(e[1])} – ${flyer(e) ? "08:00 (+1)" : time(e[1] + e[2])}</b>${icon(e[4])}${esc(e[3])} ${team(e) ? " · " + attendees(e) : ""}${e[5] ? " · Booked" : ""}</button>`,
      )
      .join("") +
    "<hr>"
  );
}
