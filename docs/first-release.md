# ItinIt MVP brief

ItinIt helps travelers see what they’re doing today, where they’re staying tonight, and whether a stop fits better tomorrow. Each trip has its own dates, itinerary, saved ideas and sharing settings.

## The planner comes first

Open on the agenda. Arrange days side by side and time from top to bottom so travelers can compare openings. On desktop, keep the date, destination and time easy to find while scrolling. On phones, give one day room to read and keep neighboring days within reach by scrolling or using the calendar arrows. Let a stop after midnight belong to the preceding evening.

Use spacing, typography and visible labels to make the day, time, activity and overnight stay easy to scan. Color and icons reinforce category labels. Keep directions, links and booking notes one action away. On every trip tab, put **Legend** beside the save status. Hover previews the key. Click, touch or keyboard opens it and gives access to **Category colors**, which can be customized per trip on the device for built-in and custom categories.

## Planning and changing a trip

- **Save an idea.** Activities (including meals), Accommodation and Transport sit alongside Itinerary. In either list or card view, **New** saves an item to its collection with just a name. Optional fields cover location, region, subregion and suggested duration for activities, location and region for hotels, and mode type for transport. Saved-item editors put **Add to itinerary** in the footer and delete in the header.
- **Find an idea.** Collection headers show **New**, name sorting and list/card controls, with search and filters on one row below. The default list has labeled columns and subcategory icons. Sort A to Z within each group by default, with a reverse option. Keep filters when switching tabs. The Activities tab and itinerary sidebar start with **Unplanned** open and **Planned** and **Reusable** collapsed. **Reusable** includes Break, Freshen Up, Check In and Check Out. The sidebar groups the plus, sort and layout controls and filters by region and category. Activities show region and subregion when available, offer category and subcategory selection, and retain previously saved custom categories.
- **Schedule a visit.** A day’s plus button starts an anytime idea. Selecting a grid time starts a timed visit. Both let travelers pick a saved activity or enter a new name. **More options** opens the editor for bookings, alternatives and region outings. **Add to itinerary** from another tab starts on the working day. Every timed visit has a start and end, using the activity’s suggested duration or one hour by default.
- **Start a split or transport leg.** Click **Split group** or **Add transport** to open its editor on the working day. Drag either button onto the timed agenda to open the same editor at the dropped day and start time. The split or leg is added only after the required details are filled in and saved.
- **Move a visit.** A sidebar drop creates another occurrence. Dragging an existing visit moves it and preserves its duration. Snap its top edge to the grid and preview the start in a translucent badge above the drop line. Travelers can also move by date or time using touch or keyboard, or edit or resize a timed visit. After scheduling or moving, show the destination day and make the saved result clear. Keep input available if saving fails.
- **Keep ideas reusable.** The saved activity holds its name, address, region, categories and suggested duration. Each occurrence holds its own times, booking details and notes. Removing a visit leaves the saved activity available.

### Time zones and transport

- **Time entry.** The searchable IANA list works without browser suggestions. On open, show up to six distinct zones, starting with the selected zone and drawing on trip, device and airport context. Typing searches the full list. Changing the trip’s zone preserves ordinary plans’ dates and local times.
- **Bookings and flights.** Enter a booking as shown on its confirmation. The agenda converts it for display, and the visit keeps the confirmed date, time and zone even when moved. Flights have a local date and time at each airport. Fill the zone from the IATA code or let the traveler choose it if the airport is missing.
- **Agenda clocks.** Start in the trip’s destination zone and switch to the arrival zone at each landing, including connections. Label zone changes and show departures and landings on their respective local days. Each transport leg spans the days it occupies and shows its route, local endpoint times and elapsed duration. If the local arrival time falls before the local departure time, draw the span on the departure clock and mark arrival at its own local date and time. Ordinary plans keep their entered date and time as flights change. During a repeated date or hour, use the latest applicable landing. Bookings retain their confirmed instant.
- **Schedule a leg.** **Add transport** starts on the working day. Choose Flight, Train, Bus, Car, Ferry or Walk, reuse a saved mode, or enter a custom mode. Each leg has its own locations, dates, times and booking details. The **Transport legs** summary lists scheduled legs in departure order with their route, local times, elapsed duration and **Booked** or **Planned** status. **Transport modes** below it lists the presets and saved custom modes, with search and name sorting.

### Overnight stays

Accommodation lists saved hotels and labels each night as **Booked**, **Planned** or **Needs accommodation**. A Friday check-in and Sunday checkout covers Friday and Saturday. Editing or moving the stay updates every affected night. Count through the night before the trip ends. Include the final night if a stay checks out after the trip’s end date. On the final day, show scheduled stays and omit the missing-accommodation prompt.

The agenda’s **Stay** row puts departures in the top slot and arrivals in the bottom slot. Door-and-arrow icons show **Check out** and **Check in** on hover or keyboard focus. An ongoing stay fills both slots.

## How the planner should feel

- **Region outings.** A timed region block can hold suggested stops and timed visits. Assigning a region makes an activity discoverable in the sidebar. Adding it to an outing is a separate choice. Timed visits use the full width beneath the outing header whenever they fit in one lane. Omit timestamps from activity cards and the region block itself; keep scheduled times in the plan. Align each activity icon with its title. Open **Possible stops** from the icon at the top right of the outing. Dismiss suggestions with the close button, Escape or a tap outside.
- **Region moves.** Moving the block shifts its timed visits, including booked ones, while preserving their durations and offsets. Untimed suggestions follow and stay untimed. Before shifting visits, show the count and flag bookings. Offer confirm, cancel and **Don’t warn me again**. Remember that preference across restarts on the traveler’s account or, in local mode, on the device. External reservations keep their original times.
- **Conflicts.** When a new timed visit overlaps another commitment, show its name and time and let the traveler adjust or keep the overlap. A region and its own nested visits may overlap. Recheck after moves even when region move warnings are turned off.

## Accounts and sharing

Support online planning with Google sign-in. Trips start private. Owners can invite editors or enable a read-only link anyone can open. Enforce editing permissions at the data boundary. Disabling a link ends future reads through it. Keep unplaced ideas, booking details and private planning notes in the workspace.

## Group planning

### Same-time alternatives

Alternatives share one calendar entry and its start and end. Moving or resizing the slot affects every option. A slot can stay undecided indefinitely, and any editor can mark an option **Chosen**. Ask the editor which remaining options to **Keep as backup** or **Remove from this slot**, with a separate choice for each. Show any booking before confirming removal. A booking stays with its original option. Removing an option affects only that slot and preserves its saved activity, interest and other visits.

### Interest in an activity

Let travelers toggle **Interested** from the Activities list or the activity popup. Interest belongs to the saved activity within the trip and follows it into visits and alternatives. When someone marks interest, show stacked hearts with traveler initials and reveal the interested travelers’ names on hover. Put the current traveler’s heart on top, outlined until they mark interest and filled afterward. Include other travelers who marked interest, with a count for any additional hearts. Travelers can mark multiple options independently of the slot’s choice.

### Split paths and personal itineraries

Use **Split group** to set a day and time window and name at least two paths. Editors can add and reassign named travelers, including guests without accounts. Assign existing timed visits or add one directly in a path. Each traveler or visit can belong to one path per split. Paths may be empty while plans are undecided.

The group view shows one path at a time in a stack on the agenda grid, alongside one copy of each shared event. Switch paths with the picker on the stack. A personal **Itinerary view** shows that traveler’s path and shared events, or the available path names if the traveler is unassigned. Remember the selected view per trip on the device. Public links show the group schedule and path names and keep traveler names and assignments private.

Visits can overlap across paths. Within one path, check for conflicts with that path and shared events. A path visit must fit the split window. To move it outside, switch it to **Whole group** or extend the split. Region outings and overnight stays are shared.

The stack occupies the split’s scheduled window. Select the split name to edit it, or use **Move** to change its date or start time and carry every path’s visits with it. Preserve the split’s duration, each visit’s offset and duration, and confirmed booking times. Drag the bottom handle or use its arrow keys to change the end time while keeping all assigned visits inside the split. Drop onto the visible path or onto a path in the picker. In the editor, reorder or remove individual paths. Keep at least two paths in a split. Removing a path returns its visits to **Whole group** and makes its travelers unassigned. **Delete split** returns all its visits to the shared itinerary and keeps the travelers on the trip.

## What to validate first

Create two trips. In one, save a suggestion, schedule it, move it across days by drag and keyboard, and edit a two-night stay. Reopen the trip and check that the plan survived. Confirm that a friend can read the shared itinerary on a phone, an invited editor can help, and a disabled link stops serving the itinerary. See the [contributor guide](../AGENTS.md#development) for the collaboration and split-planning checks.

## Backlog and open choices

- [x] Add booking status to the scheduled **Transport legs** summary.
- [x] Keep **Transport modes** to built-in presets and saved custom modes.
- [x] Show check-in and checkout in the itinerary’s **Stay** row.
- [x] Show activity interest as stacked hearts with traveler initials.
- The agenda’s visual treatment and exact controls are open where the brief gives an experience goal.
