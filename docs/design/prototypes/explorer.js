const desk = $("desk"),
  agenda = $("agenda");
let hotels = [
  {
    name: "Hana House",
    area: "Higashiyama",
    price: 17800,
    room: "Garden twin",
    access: "6 min to Gion-Shijo",
    policy: "Free until Mar 31",
    meal: "Included",
  },
  {
    name: "Kamo Terrace",
    area: "Nakagyo",
    price: 15200,
    room: "Standard twin",
    access: "3 min to Sanjo",
    policy: "Non-refundable",
    meal: "¥1,800 per person",
  },
  {
    name: "Nijo Courtyard",
    area: "Kamigyo",
    price: 19600,
    room: "Tatami suite",
    access: "9 min to Nijojo-mae",
    policy: "Free until Apr 3",
    meal: "Included",
  },
];
let nights = [0, 0, null, 1, 1],
  confirmed = [true, true, false, false, false],
  tab = -1,
  gallery = false,
  search = "",
  category = "",
  statusFilter = "";

let stayBookings = [null, null, null, null, null];
const demoStay = {
  reference: "KY-502",
  price: "35600",
  deadline: "2027-03-31",
};
stayBookings.fill(demoStay, 0, 2);
function reservation(booked, info = {}) {
  info = info || {};
  return `<div class="booking"><label class="row"><input type="checkbox" name="booked" ${booked ? "checked" : ""} onchange="this.closest('.booking').querySelector('fieldset').disabled=!this.checked">Booked</label>
 <fieldset ${booked ? "" : "disabled"}><label>Confirmation number<input name="reference" value="${esc(info.reference || "")}"></label><label>Booking link<input type="url" placeholder="https://" name="link" value="${esc(info.link || "")}"></label>
 <div class="row"><label>Total price (JPY)<input name="price" type="number" min="0" value="${esc(info.price || "")}"></label><label>Cancel by<input type="date" name="deadline" value="${esc(info.deadline || "")}"></label></div></fieldset></div>`;
}
function bookingData(f) {
  if (!f.booked) return null;
  return {
    reference: f.reference,
    link: f.link,
    price: f.price,
    deadline: f.deadline,
  };
}
function sameStay(a, b) {
  return (
    nights[a] !== null &&
    nights[a] === nights[b] &&
    confirmed[a] === confirmed[b] &&
    stayBookings[a] === stayBookings[b]
  );
}
function nightStrip() {
  let html = "";
  for (let start = 0; start < nights.length; ) {
    if (inTransit(start) || comparing(start)) {
      const transit = inTransit(start),
        end = transit ? 2 : 5;
      html += `<div class="stayGroup ${transit ? "transitNight" : "choiceNight"}" style="grid-column:span ${end - start}"><div class="nightDates">${days
        .slice(start, end)
        .map(
          (_, j) =>
            `<button class="night" onclick="stayEditor(${start + j})">${date(start + j)}</button>`,
        )
        .join(
          "",
        )}</div><button class="stayName" onclick="stayEditor(${start})"><b>${transit ? "In transit" : "Tokyo"}</b><span>${transit ? "SIN → HND" : "Comparing · 3 hotels"}</span></button></div>`;
      start = end;
      continue;
    }
    const property = nights[start],
      booked = confirmed[start];
    let end = start + 1;
    while (end < nights.length && sameStay(start, end)) end++;
    const title = property === null ? "Choose hotel" : hotels[property].name;
    const state =
      property === null ? "Needs accommodation" : booked ? "Booked" : "Planned";
    for (let left = start; left < end; ) {
      const right = Math.min(end, 7 * (1 + Math.floor(left / 7)));
      const count = right - left;
      const buttons = days
        .slice(left, right)
        .map(
          (_, j) =>
            `<button class="night" aria-label="${date(left + j)}, ${esc(title)}, ${state}" onclick="stayEditor(${left + j})">${date(left + j)}</button>`,
        )
        .join("");
      const length = end - start;
      const duration =
        property === null
          ? ""
          : length === count
            ? " · " + count + (count === 1 ? " night" : " nights")
            : " · Nights " +
              (left - start + 1) +
              "–" +
              (right - start) +
              " of " +
              length;
      const city =
        days.length > 7 && property !== null ? hotels[property].area : "";
      html += `<div class="stayGroup ${property === null ? "gap" : booked ? "booked" : "planned"}" style="grid-column:span ${count}"><div class="nightDates">${buttons}</div>
      <button class="stayName" onclick="stayEditor(${left})"><b>${esc(title)}${city ? "<em>" + esc(city) + "</em>" : ""}</b><span class="row">${icon(property === null ? "plus" : booked ? "badge-check" : "calendar-days")}${state}${duration}</span></button></div>`;
      left = right;
    }
    start = end;
  }
  if (days.length === 14)
    html += `<div class="stayGroup lastDay"><div class="nightDates"><button class="night" onclick="collection(-1);move(days.length)">${date(13)}</button></div><button class="stayName" onclick="collection(-1);move(days.length)"><b>Departure</b><span class="row">Itinerary ${icon("chevron-right")}</span></button></div>`;
  return html;
}
const navButtons = [...$("nav").querySelectorAll("button")];
navButtons.forEach((b) => b.setAttribute("aria-label", b.textContent.trim()));
function snapshot() {
  previous = {
    events: events.slice(),
    anytime: anytime.slice(),
    nights: nights.slice(),
    confirmed: confirmed.slice(),
    stayBookings: stayBookings.slice(),
    subtypes: new Map(subtypes),
    saved: saved.slice(),
    hotels: hotels.slice(),
  };
  $("undo").disabled = false;
}
function collection(i) {
  lastGap = -1;
  if (i !== -1 && focusMode) focusAgenda();
  tab = i;
  navButtons.forEach((b, j) => {
    b.classList.toggle("active", i === j - 1);
    if (i === j - 1) b.setAttribute("aria-current", "page");
    else b.removeAttribute("aria-current");
  });
  agenda.hidden = i !== -1;
  desk.hidden = !agenda.hidden;
  refresh();
  desk.scrollTop = 0;
  layout();
}
function refresh() {
  if (tab === -1) return;
  desk.innerHTML = "<div>" + [activities, stays, transport][tab]() + "</div>";
  if (tab === 1) {
    $("hotelSearch").value = hotelQuery;
    $("order").value = order;
    hotelRows();
  }
  if (tab === 0) {
    $("find").value = search;
    $("groupActivities").value =
      activityGroup === "region" && !groupActivityRegion() ? "" : activityGroup;
    $("categoryFilter").value = category;
    $("plannedFilter").value = statusFilter;
    results();
  }
}
function resetFilters() {
  search = category = statusFilter = "";
}
function heading(title, action = "") {
  return `<div class="row"><h1>${title}</h1>${action}</div>`;
}
// Group only by explicit saved fields. Trip dates do not determine group order.
let activityGroup = "",
  groupHotels = true;
const folded = new Set();
function preference(key, fallback, value) {
  try {
    const id = "itinit.explorer.group." + key;
    if (value !== undefined) localStorage.setItem(id, value);
    return localStorage.getItem(id) ?? fallback;
  } catch {
    return fallback;
  }
}
function changeGrouping(select) {
  if (tab === 0) activityGroup = select.value;
  else groupHotels = !!select.value;
  preference(tab === 0 ? "activities" : "hotels", select.value, select.value);
  refresh();
  $(select.id).focus({ preventScroll: true });
}
function groupTools(enabled) {
  if (!enabled) return "";
  return (
    '<div class="row groupTools">' +
    [true, false]
      .map((expand) => {
        const label = expand ? "Expand all" : "Collapse all";
        const path = expand
          ? "M7 8l5-5 5 5 M7 16l5 5 5-5"
          : "M7 3l5 5 5-5 M7 21l5-5 5 5";
        return `<button title="${label}" aria-label="${label}" onclick="setGroups(${expand})"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg></button>`;
      })
      .join("") +
    "</div>"
  );
}
function setGroups(open) {
  desk.querySelectorAll(".cluster").forEach((el) => {
    el.open = open;
    if (!(tab === 1 ? hotelQuery : search).trim()) {
      if (open) folded.delete(el.dataset.key);
      else folded.add(el.dataset.key);
    }
  });
}
function pair(primary, secondary, parent, child) {
  if (
    parent === "region" &&
    activityGroup === "region" &&
    !groupActivityRegion()
  )
    return `<span class="pair">${esc(primary || "—")}<small>${esc(secondary || "—")}</small></span>`;
  if (activityGroup === parent)
    return "<span>" + esc(secondary || "—") + "</span>";
  return (
    '<span class="pair">' +
    esc(primary || "—") +
    (activityGroup === child
      ? ""
      : "<small>" + esc(secondary || "—") + "</small>") +
    "</span>"
  );
}

const groupKey = (field, value) => JSON.stringify([activeTrip, field, value]);
function groupRows(rows, field, wrap = false, searching = false) {
  const content = (items) =>
    wrap ? '<div class="gallery">' + items.join("") + "</div>" : items.join("");
  if (!field) return content(rows.map((r) => r.html));
  const groups = new Map();
  for (const r of rows) {
    const value = (r[field] || "").trim();
    if (!groups.has(value)) groups.set(value, []);
    groups.get(value).push(r.html);
  }
  return [...groups.keys()]
    .sort((a, b) =>
      !a
        ? 1
        : !b
          ? -1
          : a.localeCompare(b, undefined, {
              numeric: true,
              sensitivity: "base",
            }),
    )
    .map((value) => {
      const group = groups.get(value),
        key = groupKey(field, value);
      return `<details class="cluster" data-key="${esc(key)}" ${searching || !folded.has(key) ? "open" : ""}><summary>${icon("chevron-right")}<b>${esc(value || "Unassigned")}</b><span>${group.length}</span></summary>${content(group)}</details>`;
    })
    .join("");
}
desk.addEventListener(
  "toggle",
  (event) => {
    const el = event.target;
    if (
      !el.isConnected ||
      !el.matches(".cluster") ||
      (tab === 1 ? hotelQuery : search).trim()
    )
      return;
    if (el.open) folded.delete(el.dataset.key);
    else folded.add(el.dataset.key);
  },
  true,
);
function multiRegion(regions) {
  return new Set(regions.map((r) => (r || "").trim().toLowerCase())).size > 1;
}
function groupActivityRegion() {
  return multiRegion(
    items()
      .filter((a) => types[a[1]] && a[1] !== "ride")
      .map((a) => a[2]),
  );
}
function hotelRegions() {
  return multiRegion(hotels.map((h) => h.area));
}
function activities() {
  return (
    heading(
      "Activities",
      `<button class="primary" onclick="createIdea()">${icon("plus")}New activity</button>`,
    ) +
    `<div class="tools row"><div class="search row">${icon("search")}<input type="search" id="find" placeholder="Search activities or areas" aria-label="Search activities or areas" oninput="search=this.value;results()"></div>
 <select id="categoryFilter" aria-label="Category" onchange="category=this.value;results()"><option value="">All categories</option><option value="activity">Activity</option><option value="food">Food & drink</option></select>
 <select id="plannedFilter" aria-label="Planning status" onchange="statusFilter=this.value;results()"><option value="">All statuses</option><option>Unplanned</option><option>Planned</option></select>
 <select id="groupActivities" aria-label="Group by" onchange="changeGrouping(this)"><option value="">No grouping</option>${groupActivityRegion() ? '<option value="region">Group by region</option>' : ""}<option value="subRegion">Group by subregion</option><option value="category">Group by category</option><option value="status">Group by planning status</option></select>${groupTools(activityGroup === "region" ? groupActivityRegion() : activityGroup)}
 <div class="segment row push"><button class="${gallery ? "" : "active"}" onclick="gallery=false;refresh()">${icon("list")}List</button><button class="${gallery ? "active" : ""}" onclick="gallery=true;refresh()">${icon("shapes")}Gallery</button></div></div><div id="results"></div>`
  );
}
function results() {
  const records = items()
    .map(([name, k, loc, local = ""], i) => {
      if (
        !types[k] ||
        k === "ride" ||
        (category && category !== (k === "food" ? "food" : "activity")) ||
        !(name + " " + loc + " " + local + " " + (subtypes.get(name) || ""))
          .toLowerCase()
          .includes(search.trim().toLowerCase())
      )
        return "";
      const visits = [
        ...events.filter((e) => e[3] === name),
        ...anytime.filter((a) => a.name === name).map((a) => [a.d]),
      ];
      const state = visits.length ? "Planned" : "Unplanned";
      if (statusFilter && state !== statusFilter) return "";
      return {
        region: loc,
        subRegion: local,
        category: k === "food" ? "Food & drink" : "Activity",
        status: state,
        html: `<div class="record"><button onclick="inspect(${i})"><span class="tag ${k}">${icon(k)}</span><b>${esc(name)}</b></button>${pair(loc, local, "region", "subRegion")}${pair(k === "food" ? "Food & drink" : "Activity", subtypes.get(name), "category")}${heart(i)}<span class="${visits.length ? "positive" : "subtle"}">${visits.length ? "✓ " + visits.map((e) => "Apr " + (5 + e[0]) + (e.length === 1 ? " · Anytime" : "")).join(", ") : activityGroup === "status" ? "—" : state}</span><button class="schedule" title="Schedule ${esc(name)}" aria-label="Schedule ${esc(name)}" onclick="${isGroup() ? "placeIdea" : "schedule"}(${i})">${icon("calendar-plus")}</button></div>`,
      };
    })
    .filter(Boolean);
  const flatRegion =
    activityGroup === "region" && !multiRegion(records.map((r) => r.region));
  const tools = desk.querySelector(".groupTools");
  if (tools) tools.hidden = flatRegion;
  const labels = `<div class="record labels"><span>Activity</span><span>${activityGroup === "region" && groupActivityRegion() ? "Subregion" : activityGroup === "subRegion" ? "Region" : "Location"}</span><span>${activityGroup === "category" ? "Subcategory" : "Category"}</span><span>Interest</span><span>Itinerary</span><span></span></div>`;
  $("results").innerHTML = records.length
    ? (gallery ? "" : labels) +
      groupRows(
        records,
        flatRegion ? "" : activityGroup,
        gallery,
        !!search.trim(),
      )
    : '<p>No activities match these filters.</p><button class="border" onclick="resetFilters();refresh()">Clear filters</button>';
}
let subtypes = new Map(
  Object.entries({
    "Evening on the Kamo River": "River walk",
    "Kyoto Railway Museum": "Museum",
    "Sake tasting": "Tasting",
    "Garden of Fine Arts": "Garden",
    "Morning coffee": "Café",
    "Kiyomizu-dera": "Temple",
    "Lunch at Nishiki Market": "Market",
    "Explore Gion": "Walking tour",
    "Bamboo grove walk": "Trail",
    "Riverside soba": "Soba",
    "Tenryu-ji gardens": "Garden",
    "Fushimi Inari hike": "Hike",
    "Tea and wagashi": "Tea house",
    "Pottery studio visit": "Workshop",
    "Philosopher’s Path": "Walk",
    "Kyoto City Museum": "Museum",
    "Uji tea houses": "Tea house",
    "Matcha lunch": "Café",
    "Byodo-in Temple": "Temple",
    "Farewell brunch": "Brunch",
    "Menya Ino": "Ramen",
  }),
);
let mine = new Set(["Menya Ino", "Sake tasting", "Morning coffee"]);
let others = new Map([
  ["Menya Ino", ["Kai", "Mia"]],
  ["Evening on the Kamo River", ["Mia"]],
  ["Kyoto Railway Museum", ["Kai"]],
  ["Explore Gion", ["Kai"]],
]);
function heart(i) {
  const name = items()[i][0],
    active = mine.has(name),
    people = others.get(name) || [];
  const tip = [...(active ? ["You"] : []), ...people].join(", ");
  return `<button type="button" class="hearts" aria-label="Interested in ${esc(name)}" aria-pressed="${active}" title="${tip ? "Interested: " + tip : "Mark as interested"}" onclick="toggleHeart(${i})">${["You", ...people].map((who, j) => `<span class="${j || active ? "filled" : ""}">${icon("heart")}<b>${j || active ? who[0] : ""}</b></span>`).join("")}</button>`;
}
function toggleHeart(i) {
  const name = items()[i][0];
  if (mine.has(name)) mine.delete(name);
  else mine.add(name);
  if (tab === 0) results();
  if (popup.open) popup.querySelector(".hearts").outerHTML = heart(i);
  const root = popup.open ? popup : desk;
  [...root.querySelectorAll(".hearts")]
    .find((b) => b.getAttribute("aria-label") === "Interested in " + name)
    ?.focus({ preventScroll: true });
}
function inspect(i) {
  const [name, k, loc, local = ""] = items()[i];
  show(
    "Activity details",
    `<form id="activity"><label>Activity name<input name="title" required maxlength="50" value="${esc(name)}"></label><label>Region<input name="area" value="${esc(loc)}" required></label><label>Subregion<input name="local" value="${esc(local)}"></label>
 <label>Category<select name="kind"><option value="${k === "art" ? "art" : "nature"}">Activity</option><option value="food" ${k === "food" ? "selected" : ""}>Food &amp; drink</option></select></label>
 <label>Subcategory<input name="sub" placeholder="e.g. Ramen" value="${esc(subtypes.get(name) || "")}"></label>
 <div class="row">Interest ${heart(i)}</div><p class="saveHint" role="status">Details save automatically in this preview.</p></form>
 <div class="row visits"><h3>Visits</h3><button class="border push" onclick="${isGroup() ? "placeIdea" : "schedule"}(${i})">${icon("calendar-plus")} Schedule</button></div>` +
      (events
        .map((e, j) =>
          e[3] === name
            ? `<button onclick="edit(${j})">${date(e[0])} · ${time(e[1])} – ${time(e[1] + e[2])} ${icon("chevron-right")}</button>`
            : "",
        )
        .join("") || "<p>No visits scheduled.</p>"),
    true,
  );
  const form = $("activity");
  let current = name;
  form.onsubmit = (ev) => {
    ev.preventDefault();
    document.activeElement.blur();
  };
  form.onchange = () => {
    const data = Object.fromEntries(new FormData(form));
    const title = data.title.trim();
    if (
      !title ||
      !data.area.trim() ||
      (title !== current && items().some((a) => a[0] === title))
    ) {
      form.querySelector(".saveHint").textContent =
        "Enter a unique name and area to save.";
      return;
    }
    snapshot();
    const entry = [title, data.kind, data.area.trim(), data.local.trim()];
    const index = saved.findIndex((a) => a[0] === current);
    if (index < 0) saved.push(entry);
    else saved[index] = entry;
    events = events.map((e) =>
      e[3] === current
        ? [...e.slice(0, 3), title, data.kind, ...e.slice(5)]
        : e,
    );
    if (current !== title) {
      if (mine.has(current)) mine.add(title);
      if (others.has(current)) others.set(title, others.get(current));
    }
    subtypes.set(title, data.sub.trim());
    anytime = anytime.map((a) =>
      a.name === current ? { ...a, name: title } : a,
    );
    current = title;
    const next = items().findIndex((a) => a[0] === title);
    form.querySelector(".hearts").onclick = () => toggleHeart(next);
    popup.querySelector(".visits button").onclick = () => schedule(next);
    form.querySelector(".saveHint").textContent = "✓ Saved in this preview";
    render();
  };
}
const yen = (n) => "¥" + n.toLocaleString("en-US");
hotels.push(
  ...[
    [
      "Maple Lane Inn",
      "Gion",
      16800,
      "4 min to Gion-Shijo",
      "Free until Apr 2",
    ],
    ["Sora Guesthouse", "Shimogyo", 12400, "7 min to Kyoto", "Non-refundable"],
    [
      "Riverside Machiya",
      "Nakagyo",
      21900,
      "5 min to Sanjo",
      "Free until Mar 28",
    ],
    ["The Lantern", "Gion", 18400, "9 min to Gion-Shijo", "Free until Apr 1"],
    ["Kiyomizu Lodge", "Higashiyama", 14200, "12 min to Kiyomizu-Gojo"],
    ["West Gate Hotel", "Shimogyo", 13100, "2 min to Kyoto", "Non-refundable"],
    ["Moss Garden Inn", "Sakyo"],
    ["Yuzu House", "Gion"],
    ["Mori Townhouse"],
  ].map(([name, area, price, access, policy]) => ({
    name,
    area,
    price,
    access,
    policy,
  })),
);
// The shorter fixture stores Kyoto neighborhoods as its original area labels.
hotels = hotels.map((h) => ({ ...h, area: "Kyoto", subRegion: h.area }));
let hotelQuery = "",
  order = "Saved order";
const picks = new Set();
const amount = (h, n = 1) => (h.price ? yen(h.price * n) : "—");
function nightLabel(d) {
  if (inTransit(d)) return "In transit · 23:00 SIN";
  if (comparing(d)) return "Comparing · 3 hotels";
  const i = nights[Math.min(nights.length - 1, d)];
  if (i === null) return d === nights.length ? "" : "Needs accommodation";
  return (
    esc(hotels[i].name) +
    " · " +
    (d === nights.length ? "Checkout" : confirmed[d] ? "Booked" : "Planned")
  );
}
function hotelStatus(i) {
  const bookings = [];
  nights.forEach((hotel, day) => {
    if (hotel === i && confirmed[day] && !sameStay(day, day - 1))
      bookings.push(day);
  });
  const labels = bookings.map((day) => {
    const label = "Open " + esc(hotels[i].name) + " stay starting " + date(day);
    return `<button class="status reserved" aria-label="${label}" title="${label}" onclick="stayEditor(${day})">${icon("badge-check")}Booked${bookings.length > 1 ? " · Apr " + (5 + day) : ""}${icon("chevron-right")}</button>`;
  });
  if (nights.some((hotel, d) => hotel === i && !confirmed[d]))
    labels.push(`<span class="status">${icon("calendar-days")}Planned</span>`);
  if (comparing(2) && [0, 6, 8].includes(i))
    labels.push(`<span class="status review">${icon("diff")}Comparing</span>`);
  return labels.join("") || '<small class="savedOnly">Saved</small>';
}
let lastGap = -1;
function uncoveredNights() {
  return nights.flatMap((v, d) =>
    v === null && !inTransit(d) && !comparing(d) ? [d] : [],
  );
}
function nextGap(gaps) {
  return gaps.find((d) => d > lastGap) ?? gaps[0];
}
function gapLabel(gaps) {
  const day = nextGap(gaps);
  const position =
    gaps.length > 1
      ? `<small>${gaps.indexOf(day) + 1} of ${gaps.length}</small>`
      : "";
  return `${icon("moon")}Plan Apr ${5 + day}${position}${icon("chevron-right")}`;
}
function planGap(button) {
  const gaps = uncoveredNights();
  lastGap = nextGap(gaps);
  stayEditor(lastGap);
  button.innerHTML = gapLabel(gaps);
}
function stays() {
  const gaps = uncoveredNights();
  const booked = confirmed.filter(Boolean).length,
    missing = gaps.length,
    special = nights.filter((v, d) => inTransit(d) || comparing(d)).length;
  return (
    heading(
      "Accommodation",
      `<button class="primary" onclick="hotelEditor()">${icon("plus")}New hotel</button>`,
    ) +
    `<div class="row savedTitle"><h3>${nights.length} nights</h3><small>${booked} booked · ${nights.length - booked - missing - special} planned${isGroup() ? (comparing(2) ? " · 3 comparing" : "") + " · 1 in transit" : ""} · ${missing} uncovered</small>${missing ? `<button class="push findGap" onclick="planGap(this)">${gapLabel(gaps)}</button>` : ""}</div>
 <div class="nights ${days.length > 7 ? "weeks" : ""}">${nightStrip()}</div>
 <div class="row savedTitle properties"><h3>Saved hotels</h3><small>${hotels.length}</small></div>
 <div class="row tools shortlist"><div class="search row">${icon("search")}<input type="search" aria-label="Search hotels" id="hotelSearch" placeholder="Search hotel or area" oninput="hotelQuery=this.value;hotelRows()"></div>
 <select ${hotelRegions() ? "" : "hidden"} aria-label="Group hotels" id="groupHotels" onchange="changeGrouping(this)"><option value="region">Group by region</option><option value="" ${groupHotels ? "" : "selected"}>No grouping</option></select>${groupTools(groupHotels && hotelRegions())}
 <select id="order" aria-label="Sort hotels" onchange="order=this.value;hotelRows()"><option>Saved order</option><option>Lowest price</option><option>Subregion</option></select>
 <small class="push" id="hint"></small><button class="border" id="compare" onclick="compareHotels()">${icon("diff")}Compare</button></div>
 <div class="hotel labels"><span></span><span>Hotel</span><span>${groupHotels ? "Subregion" : "Location"}</span><span>Itinerary</span><span>Cancellation</span><span class="rate">Per night</span><span></span></div><div id="options"></div>`
  );
}
function hotelRows() {
  const alternatives = hotels
    .map((h, i) => ({ h, i }))
    .filter(({ h, i }) =>
      [h.name, h.area, h.subRegion]
        .join(" ")
        .toLowerCase()
        .includes(hotelQuery.trim().toLowerCase()),
    );
  if (order === "Lowest price")
    alternatives.sort(
      (a, b) => (a.h.price || Infinity) - (b.h.price || Infinity),
    );
  if (order === "Subregion")
    alternatives.sort((a, b) =>
      (a.h.subRegion || "~").localeCompare(b.h.subRegion || "~"),
    );
  const regionGroups =
    groupHotels && multiRegion(alternatives.map(({ h }) => h.area));
  const tools = desk.querySelector(".groupTools");
  if (tools) tools.hidden = !regionGroups;
  const properties = alternatives.map(({ h, i }) => ({
    hotelRegion: h.area,
    html: `<div class="hotel" data-hotel="${i}"><input type="checkbox" aria-label="Compare ${esc(h.name)}" value="${i}" ${picks.has(i) ? "checked" : ""} onchange="this.checked?picks.add(${i}):picks.delete(${i});selection()"><button onclick="hotelEditor(${i})"><b>${esc(h.name)}</b></button><span>${esc((groupHotels ? h.subRegion : [h.area, h.subRegion].filter(Boolean).join(" · ")) || "—")}</span><div>${hotelStatus(i)}</div><span class="subtle">${esc(h.policy || "—")}</span><b class="rate">${amount(h)}</b><button class="positive" onclick="stayEditor(nextGap(uncoveredNights()) ?? 0,${i})">Add stay ${icon("chevron-right")}</button></div>`,
  }));
  $("options").innerHTML =
    groupRows(
      properties,
      regionGroups ? "hotelRegion" : "",
      false,
      !!hotelQuery.trim(),
    ) || "<p>No hotels match this search.</p>";
  selection();
}
function selection() {
  $("compare").disabled = !picks.size;
  $("hint").innerHTML = picks.size
    ? `<button onclick="picks.clear();hotelRows()">Clear ${picks.size} selected ${icon("x")}</button>`
    : "Select up to 3 to compare";
  document
    .querySelectorAll(".hotel input")
    .forEach((box) => (box.disabled = !box.checked && picks.size === 3));
}
function hotelEditor(i = -1) {
  const h = hotels[i] || {};
  show(
    i < 0 ? "New hotel" : "Hotel details",
    `<form id="property">${Object.entries({
      name: "Hotel name",
      area: "Region",
      subRegion: "Subregion",
      price: "Nightly rate (JPY)",
      policy: "Cancellation",
      access: "Nearest station",
      room: "Room",
      meal: "Breakfast",
    })
      .map(
        ([k, label]) =>
          `<label>${label}<input name="${k}" value="${esc(h[k] || "")}" ${k === "name" ? 'required maxlength="50"' : k === "price" ? 'type="number" min="1"' : 'maxlength="60"'}></label>`,
      )
      .join(
        "",
      )}<small>${i < 0 ? "Only a name is required. Save now and choose dates later." : "These changes apply to this hotel."}</small><p><button class="primary">${i < 0 ? "Save hotel" : "Save changes"}</button></p></form>`,
    true,
  );
  if (i >= 0) {
    const form = $("property");
    form.querySelector("p").innerHTML =
      '<small class="saveHint" role="status">Details save automatically in this preview.</small>';
    form.onsubmit = (ev) => {
      ev.preventDefault();
      document.activeElement.blur();
    };
    form.onchange = () => {
      const data = Object.fromEntries(new FormData(form));
      if (!data.name.trim() || !form.checkValidity()) {
        form.querySelector(".saveHint").textContent =
          "Check the hotel details to save.";
        return;
      }
      snapshot();
      if (hotels[i].area !== data.area)
        folded.delete(groupKey("hotelRegion", data.area.trim()));
      hotels[i] = data;
      render();
      form.querySelector(".saveHint").textContent = "✓ Saved in this preview";
    };
    return;
  }
  $("property").onsubmit = (ev) => {
    ev.preventDefault();
    const value = Object.fromEntries(new FormData(ev.target));
    if (!value.name.trim()) return;
    snapshot();
    hotels[i < 0 ? hotels.length : i] = value;
    if (i < 0) {
      folded.delete(groupKey("hotelRegion", value.area.trim()));
      hotelQuery = "";
      order = "Saved order";
    }
    popup.close();
    render();
    if (i < 0 && tab === 1)
      desk
        .querySelector(`[data-hotel="${hotels.length - 1}"]`)
        .scrollIntoView({ block: "nearest" });
  };
}
function compareHotels(indices = [...picks]) {
  const columns = indices;
  const row = (label, fn) =>
    "<tr><th>" +
    label +
    "</th>" +
    columns.map((i) => "<td>" + fn(hotels[i], i) + "</td>").join("") +
    "</tr>";
  show(
    "Compare stays",
    `<p>Compare nightly rates and policies. Choose dates when you add a stay.</p><table>${row("Hotel", (h) => "<b>" + esc(h.name) + "</b>")}${["area", "access", "room", "meal", "policy"].map((key, j) => row(["Area", "Station", "Room", "Breakfast", "Cancellation"][j], (h) => esc(h[key] || "—"))).join("")}${row("Per night", (h) => amount(h))}${row("Plan", (h, i) => `<button class="primary" onclick="stayEditor(nextGap(uncoveredNights()) ?? 0,${i})">Add stay</button>`)}</table>`,
  );
}
function stayEditor(d, choice) {
  if (inTransit(d)) return flight();
  if (comparing(d) && choice === undefined) return hotelChoice();
  let start = d,
    end = d + 1;
  const existing = choice === undefined && nights[d] !== null;
  if (existing) {
    while (start > 0 && sameStay(d, start - 1)) start--;
    while (end < nights.length && sameStay(d, end)) end++;
  }
  const options = (selected, offset) =>
    Array.from(
      { length: nights.length },
      (_, j) =>
        `<option value="${j + offset}" ${j + offset === selected ? "selected" : ""}>${date(j + offset)}</option>`,
    ).join("");
  show(
    existing ? "Edit stay" : "Add stay",
    `<form id="stayForm"><label>Hotel<select name="property" required><option value="">Choose a saved hotel</option>${hotels.map((h, i) => `<option value="${i}" ${i === (choice ?? nights[d]) ? "selected" : ""}>${esc(h.name)}</option>`).join("")}</select></label>
 <div class="row"><label>Check-in<select name="start">${options(start, 0)}</select></label><label>Checkout<select name="end">${options(end, 1)}</select></label></div>
 ${reservation(existing && confirmed[d], existing ? stayBookings[d] : null)}
 <p id="impact" role="status"></p><small>Changes apply to this itinerary only. Update any reservation with the hotel separately.</small>
 <div class="row actions">${existing ? '<button type="button" id="remove">Remove stay</button>' : ""}<button class="primary push">Save stay</button></div></form>`,
    true,
  );
  const form = $("stayForm");
  function update(apply = false, remove = false) {
    const f = Object.fromEntries(new FormData(form)),
      a = +f.start,
      b = +f.end;
    const other = nights.some(
      (v, j) =>
        (v !== null || inTransit(j) || comparing(j)) &&
        j >= a &&
        j < b &&
        !(existing && j >= start && j < end),
    );
    const invalid =
      !remove &&
      (a >= b
        ? "Checkout must follow check-in."
        : other
          ? "A stay already covers part of this range. Edit that stay first."
          : "");
    $("impact").textContent =
      invalid ||
      b -
        a +
        " night" +
        (b - a === 1 ? "" : "s") +
        " · " +
        (f.property ? amount(hotels[+f.property], b - a) : "Select a hotel");
    if (!apply || invalid) return;
    if (
      existing &&
      confirmed[d] &&
      !confirm(
        "Change this booked stay in the itinerary? The hotel reservation will remain unchanged.",
      )
    )
      return;
    snapshot();
    if (existing) {
      lastGap = -1;
      nights.fill(null, start, end);
      confirmed.fill(false, start, end);
      stayBookings.fill(null, start, end);
    }
    if (!remove) {
      nights.fill(+f.property, a, b);
      confirmed.fill(!!f.booked, a, b);
      stayBookings.fill(bookingData(f), a, b);
    }
    picks.clear();
    popup.close();
    render();
    desk.scrollTop = 0;
  }
  update();
  form.onchange = () => update();
  form.onsubmit = (ev) => {
    ev.preventDefault();
    update(true);
  };
  if (existing) $("remove").onclick = () => update(true, true);
}
function endpoints(e) {
  return (
    e[7]?.map((s, j) =>
      s === null
        ? hotels[nights[4]]?.name || "Kyoto"
        : s || (j ? "Arrival" : "Departure"),
    ) || ["Departure", "Arrival"]
  );
}
function autoDescribe(form, i, keys) {
  if (i < 0) return;
  const hint = document.createElement("small");
  hint.className = "saveHint";
  hint.setAttribute("role", "status");
  hint.textContent =
    "Descriptions save automatically. Save to apply schedule and booking changes.";
  form.querySelector(".primary").parentElement.before(hint);
  form.addEventListener("change", (ev) => {
    const field = ev.target;
    if (!Object.hasOwn(keys, field.name)) return;
    const value = field.value.trim();
    if (keys[field.name] === 3 && !value) return;
    snapshot();
    const copy = events[i].slice();
    copy[keys[field.name]] = value;
    events[i] = copy;
    render();
    hint.textContent =
      "✓ Description saved. Schedule and booking changes still require Save.";
  });
}
function journeyEditor(i, e) {
  const stops = endpoints(e),
    transfer = stops.length === 3;
  const mode = e[9] || "Train";
  show(
    i >= 0 ? "Edit journey" : "Add transport",
    `<form id="travel">
 <label>Day<select name="day">${days.map((_, d) => `<option value="${d}" ${e[0] === d ? "selected" : ""}>${date(d)}</option>`).join("")}</select></label>
 <label>${transfer ? "Second leg mode" : "Mode"}<select name="mode">${["Train", "Bus", "Taxi", "Car", "Walk", "Flight", "Ferry"].map((m) => `<option ${mode === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>
 <label>From<input name="origin" required value="${esc(e[7] ? stops[0] : "")}"></label>
 ${transfer ? '<p class="row">' + icon("route") + " Change at Kyoto Station after 30 min</p>" : ""}
 <label>To<input name="destination" required value="${esc(e[7] ? stops.at(-1) : "")}"></label>
 <div class="row"><label>Departure<input type="time" name="at" required min="07:00" max="21:59" value="${time(e[1]).padStart(5, "0")}"></label><label>Arrival<input type="time" required name="arrival" min="07:01" max="22:00" value="${time(e[1] + e[2]).padStart(5, "0")}"></label></div>
 <p id="elapsed" role="status"></p>
 ${reservation(e[5], e[11])}
 <details><summary>Journey details</summary> <label>Journey name (optional)<input name="label" value="${esc(e[3])}"></label><label>Notes<input name="notes" value="${esc(e[6] || "")}"></label></details>
 <div class="row actions"><button class="primary push">${i < 0 ? "Schedule" : "Save changes"}</button></div></form>`,
    true,
  );
  const mins = (val) => {
    const [h, m] = val.split(":").map(Number);
    return h * 60 + m;
  };
  function elapsed() {
    const fields = $("travel").elements;
    const diff = mins(fields.arrival.value) - mins(fields.at.value);
    const valid = diff > (transfer ? 30 : 0);
    $("elapsed").textContent = valid
      ? diff + " min · Japan local time"
      : transfer
        ? "Allow more than 30 minutes for this connection."
        : "Arrival must follow departure.";
    return valid;
  }
  elapsed();
  $("travel").oninput = elapsed;
  autoDescribe($("travel"), i, { notes: 6, label: 3 });
  $("travel").onsubmit = (ev) => {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.target));
    if (!elapsed()) return;
    const route = transfer
      ? [
          f.origin === (hotels[nights[4]]?.name || "Kyoto") ? null : f.origin,
          stops[1],
          f.destination,
        ]
      : [f.origin, f.destination];
    const next = [
      +f.day,
      mins(f.at) / 60,
      (mins(f.arrival) - mins(f.at)) / 60,
      f.label.trim() || f.origin + " → " + f.destination,
      "ride",
      !!f.booked,
      f.notes,
      route,
      f.mode === mode && f.origin === stops[0] && f.destination === stops.at(-1)
        ? e[8]
        : null,
      f.mode,
      undefined,
      bookingData(f),
    ];
    if (
      e[5] &&
      next[5] &&
      (e[0] !== next[0] ||
        e[1] !== next[1] ||
        e[2] !== next[2] ||
        f.origin !== stops[0] ||
        f.destination !== stops.at(-1))
    ) {
      next[10] =
        e[10] ||
        date(e[0]) +
          " · " +
          time(e[1]) +
          " – " +
          time(e[1] + e[2]) +
          " · " +
          stops.join(" → ");
    } else if (next[5]) next[10] = e[10];
    if (
      e[5] &&
      !confirm(
        "Change this booked journey in the itinerary? The ticket will remain unchanged.",
      )
    )
      return;
    commit(i, next);
  };
}
function journeyRow(e, i) {
  const [
    day,
    start,
    hours,
    name,
    ,
    booked,
    notes,
    ,
    service,
    mode = "Train",
    warning,
  ] = e;
  const overnight = flyer(e),
    stops = endpoints(e),
    transfer = stops.length === 3;
  const detail = transfer
    ? "Local bus → " + (service || mode)
    : overnight
      ? name
      : (service || mode) === mode && name.startsWith(mode + " ")
        ? ""
        : service || mode;
  const symbol =
    {
      Train: "ride",
      Bus: "bus",
      Flight: "plane",
      Taxi: "car",
      Car: "car",
      Walk: "footprints",
      Ferry: "ship",
    }[mode] || "route";
  const minutes = Math.round(hours * 60);
  const duration = [
    minutes >= 60 && Math.floor(minutes / 60) + "h",
    minutes % 60 && (minutes % 60) + "m",
  ]
    .filter(Boolean)
    .join(" ");
  const zone = isGroup() ? (day < 2 ? "SGT" : "JST") : "";
  const point = (at, place, arrival) =>
    `<div class="endpoint"><strong>${time(at).padStart(5, "0")}</strong> <small>${arrival && overnight ? "JST" : zone}</small>${arrival && overnight ? '<span class="nextDay">Apr 7</span>' : ""}<div>${esc(place)}</div></div>`;
  const state = warning ? "Check ticket" : booked ? "Booked" : "Planned";
  return `<div class="ticket">
    <div class="service row"><span class="vehicle ${symbol}">${icon(symbol)}</span>
      <div><b>${esc(overnight ? service : name)}</b>${detail ? "<small>" + esc(detail) + "</small>" : ""}</div>
    </div>
    ${point(start, stops[0], false)}
    <div class="routeLine">${duration}<div></div>${transfer ? "1 change" : "Direct"}</div>
    ${point(overnight ? 8 : start + hours, stops.at(-1), true)}
    <span class="status ${warning ? "review" : booked ? "reserved" : ""}">${icon(warning ? "ticket" : booked ? "badge-check" : "calendar-days")}${state}</span>
    ${overnight ? '<button onclick="flight()">Details ' + icon("chevron-right") + "</button>" : `<button aria-label="Edit ${esc(name)}" onclick="edit(${i})">${icon("pencil")} Edit</button>`}
    ${transfer ? `<div class="routeNote">${icon("bus")} Change at ${esc(stops[1])} · ${time(start + 0.5)}</div>` : ""}
    ${warning ? '<div class="routeNote review">Original ticket · ' + esc(warning) + "</div>" : ""}
    ${notes ? '<div class="routeNote">' + esc(notes) + "</div>" : ""}
  </div>`;
}
function transport() {
  const rides = events
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e[4] === "ride")
    .sort((a, b) => a.e[0] - b.e[0] || a.e[1] - b.e[1]);
  const booked = rides.filter(({ e }) => e[5]).length;
  const title = heading(
    "Transport",
    `<button class="primary" onclick="journeyEditor(-1,[first,18,1,'','ride'])">${icon("plus")}Add transport</button>
    <small class="push row">${icon("clock")}${isGroup() ? "Local departure and arrival times" : "Japan local time · JST"}</small>`,
  );
  if (!rides.length)
    return (
      title +
      "<p>Add a departure you plan to catch, even if you haven’t booked it yet.</p>"
    );
  return (
    title +
    `<p class="tripTotals">${rides.length} ${rides.length === 1 ? "journey" : "journeys"} · ${booked} booked · ${rides.length - booked} planned</p>` +
    rides
      .map(({ e, i }, index) => {
        const dateHeader =
          rides[index - 1]?.e[0] === e[0]
            ? ""
            : `<h3 class="journeyDate">${date(e[0])}</h3>`;
        return dateHeader + journeyRow(e, i);
      })
      .join("")
  );
}

let anytime = [];
const titles = ["Kyoto in Spring", "Japan in Spring", "Singapore & Japan"];
function tripState() {
  return {
    days,
    places,
    events,
    saved,
    hotels,
    nights,
    confirmed,
    stayBookings,
    subtypes,
    mine,
    others,
    previous,
    first,
    anytime,
  };
}
// Use the same explicit region for the Kyoto-only example; keep districts below it.
saved = saved.map(([name, k, region, district]) => [
  name,
  k,
  "Kyoto",
  district || region,
]);
for (const e of events)
  if (e[4] !== "ride" && !saved.some((a) => a[0] === e[3]))
    saved.push([e[3], e[4], "Kyoto", places[e[0]]]);
let activeTrip = 0;
const examples = [tripState(), { ...japanSample(), anytime: [] }, groupTrip()];
function trip() {
  show(
    "My trips",
    titles
      .map(
        (title, i) =>
          `<button class="example ${i === activeTrip ? "active" : ""}" onclick="openTrip(${i})"><b>${title}</b><small>Apr 5 – ${examples[i].days.length + 4} · ${examples[i].days.length} days</small></button>`,
      )
      .join("") +
      "<p><small>Fictional trips. Reload to reset preview edits.</small></p>",
  );
}
function openTrip(i) {
  popup.close();
  examples[activeTrip] = tripState();
  if (focusMode) focusAgenda();
  activeTrip = i;
  library.hidden = false;
  sc.scrollTop = 0;
  filter = 0;
  limit = 5;
  document.body.classList.toggle("groupTrip", isGroup());
  $("person").textContent = isGroup() ? "Everyone · 6" : "Everyone";
  $("focusAgenda").hidden = !isGroup();
  ({
    days,
    places,
    events,
    saved,
    hotels,
    nights,
    confirmed,
    stayBookings,
    subtypes,
    mine,
    others,
    previous,
    first,
    anytime,
  } = examples[i]);
  document.querySelector("header h2").textContent = titles[i];
  document.querySelector("header span.muted").textContent =
    "Apr 5 – " + (days.length + 4) + ", 2027 · " + days.length + " days";
  grid.style.setProperty("--trip-days", days.length);
  $("undo").disabled = !previous;
  $("query").value = "";
  $("kind").selectedIndex = isGroup() ? 1 : 0;
  picks.clear();
  hotelQuery = "";
  order = "Saved order";
  resetFilters();
  render();
  collection(tab);
}
lucide.createIcons();
// Change styles in place so the planner keeps its scroll position and edits.
function applyTheme(theme) {
  $("daybreakStyles").disabled = theme === "explorer";
  for (const button of $("themes").children) {
    const selected = button.value === theme;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  }
}
for (const button of $("themes").children) {
  button.onclick = () => {
    preference("theme", button.value, button.value);
    applyTheme(button.value);
  };
}
applyTheme(preference("theme", "daybreak"));
function openExampleLink() {
  activityGroup = location.hash.includes("-region-")
    ? "region"
    : preference("activities", "");
  groupHotels = preference("hotels", "region") === "region";
  tab = location.hash.endsWith("transport")
    ? 2
    : location.hash.endsWith("stays")
      ? 1
      : location.hash.endsWith("activities")
        ? 0
        : -1;
  openTrip(
    location.hash.startsWith("#group")
      ? 2
      : location.hash.startsWith("#japan")
        ? 1
        : 0,
  );
}
openExampleLink();
window.addEventListener("hashchange", openExampleLink);
new ResizeObserver(layout).observe(document.body);
new ResizeObserver(layout).observe(sc);
