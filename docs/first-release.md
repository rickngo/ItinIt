# ItinIt MVP brief

The first release should make it easy to answer three questions at a glance. What are we doing today? Where are we staying tonight? Would this stop fit better tomorrow?

## The planner comes first

Give each trip its own itinerary and list of ideas. Days run horizontally, with time moving from top to bottom inside each day. The strength of the reference spreadsheet is that a traveler can compare two afternoons side by side and see an opening. Keep that quality as the app grows.

On desktop, keep the date, destination and time easy to find as the traveler scrolls. On a phone, give one day enough space to read comfortably and make neighboring days easy to reach. A traveler opening the plan from home should see a train’s local departure time. An activity after midnight can still belong to the preceding evening.

Enter a timed booking using the date, time and zone on the confirmation. Show its converted placement on the agenda and keep the original confirmation in the visit details when the plan moves. A flight uses a local date and time at each airport. Enter the IATA code to fill its time zone, or choose the zone if the airport is missing.

The agenda starts in the trip’s destination time zone. At each landing it switches to the arrival airport’s clock. Mark the departure and landing on their respective calendar days, label the change of zone, and repeat this for each connection. Ordinary plans keep their entered local date and time as flights change. Bookings retain their confirmed instant. If a flight repeats a local date or hour, an ordinary plan at that time uses the latest applicable landing.

## Planning and changing a trip

A friend recommends a museum. Save it to the trip’s activity list, or put it under Saturday as an untimed possibility. Every timed visit has a start and an end. Dropping the museum onto 13:30 uses its suggested duration if one was saved. Without a suggested duration, the visit runs from 13:30 to 14:30. The traveler can resize the visit or edit its times. Moving an existing visit preserves its duration.

The activity sidebar can filter by region, category and planning status. Travelers can assign multiple categories, including their own. Show the region and subregion when available. The sidebar keeps already-planned activities in a collapsed section with visible scheduling status. A separate collapsed section offers Break, Freshen Up, Check In and Check Out. Dragging from the sidebar creates another visit, even for an activity already on the agenda. Dragging an existing visit moves that occurrence. Snap its top edge to the grid and show the proposed start time in a translucent badge above the drop line. The saved activity owns its name, region, subregion, address, categories and suggested duration. Each visit owns its times, booking details and visit notes.

Activities, Accommodation and Transport sit alongside Itinerary in the main navigation. Activities include meals. The default list labels its columns and uses distinct icons for subcategories such as museums, gardens and cafés. Each collection offers quick entry in a blank row and an optional card view. Opening a saved item lets the traveler add it to the itinerary. Removing an occurrence leaves the saved item available for another day. Travelers can set colors for built-in types and custom categories for each trip on their device. Save a transport mode once, then select it for any number of legs. Each leg owns its departure and arrival locations and times. Accommodation lists possible hotels and displays each night as booked, planned or needing accommodation. Count nights through the night before the trip’s end date and include the last night when a stay extends beyond it. A hotel stay entered with Friday check-in and Sunday checkout appears on Friday and Saturday nights. Moving or editing that stay once updates both nights. Separate trips have independent dates, ideas and sharing settings.

### Saving and scheduling an activity

Save a name at the top of Activities in either list or card view. Keep the draft and filters when switching trip tabs. From a day on the itinerary, find a saved activity or enter a new name in a short form. The day heading starts an anytime idea. Choosing a time on the grid starts a timed visit with the saved duration or one hour. More options opens the detailed editor for bookings, alternatives and region outings.

Use the working itinerary day when scheduling from another tab. A saved activity lists its occurrences with their dates and times. Travelers can view or move one occurrence, or add another visit. After scheduling or moving an activity, show the destination day. Keep the saved item and its occurrence separate.

Quick entry also saves a hotel or transport mode by name. Offer flight, train, bus, car, ferry and walking presets when adding a leg. Routes and times belong to the leg. Keep Region and Location out of transport mode entry.

## How the planner should feel

A timed region block can hold both possible stops and scheduled visits. For example, “Explore Gion” might run from 13:00 to 16:00 with three possible stops. Open its list to browse those suggestions. Close it with the close button, Escape, or a tap outside. A tea ceremony scheduled for 14:00 to 14:45 appears directly on the calendar even when the list is closed. Assigning an activity a region makes it discoverable in the sidebar. Adding it to a particular outing is a separate choice.

Moving a region block shifts its timed visits together, including booked visits. Preserve each visit’s duration and position relative to the block. Untimed suggestions follow the block and stay untimed. Before applying a move that shifts visits, show how many visits will move and call out any bookings. The traveler can confirm, cancel, or confirm with “Don’t warn me again.” Remember that choice for the traveler across future region moves and app restarts. A sensible default is to store it on their account when signed in and on the device in local mode. Changing a visit in the itinerary does not change an external reservation.

Warn when a new timed visit overlaps other commitments and show their names and times. Travelers can adjust the draft or keep the overlap. A region and its own nested visit naturally share time. Recheck conflicts after a move, including when the traveler has dismissed future move warnings.

Aim for a calm, modern agenda in which the day, time and activity name are easy to pick out on a busy screen. Use spacing and typography to establish that order. A restrained category color or icon can help someone find the hotel or train, and a readable label should carry the same meaning. Longer directions, links and booking notes can sit one action away.

Adding a stop should take little effort when all someone has is a name. Make moving it discoverable through drag and a date or time action usable by touch and keyboard. After an edit, keep the traveler near the day they were working on and make the saved result apparent. A failed save should leave their input available to retry. These are experience goals. The visual style and exact controls are open.

## Accounts and sharing

Support online planning, Google sign-in and multiple separate trips. A trip starts private. Its owner can invite editors and enable a read-only link that anyone can open. Disabling the link ends future reads through it. The public view is for following the itinerary. The working default keeps unplaced ideas, booking details and private planning notes in the planning workspace.

## What to validate first

A traveler can create a trip, save a suggestion, put it on a day, move it across days, and add a two-night hotel stay. They can reopen the trip and recognize the updated plan immediately. A friend with a view link can follow that plan on a phone, and an invited editor can help change it. Use this trip from start to finish to judge the MVP.

## Backlog

- [x] Warn the traveler when they add a timed activity that overlaps another commitment in the same itinerary. Show which commitment conflicts and let the traveler adjust the time or keep the overlap. A visit can overlap its own region block without a warning.
- [x] Once an activity is added to the itinerary, move it into a “Planned activities” submenu in the activity sidebar. Keep the submenu collapsed by default and let travelers expand it to find and reuse those activities.
- [x] Let travelers enter an optional suggested duration when saving an activity. When they add it to a specific time on the itinerary, use the suggested duration for the new visit or default to one hour if they left it blank. Travelers can still edit the visit’s times, and moving an existing visit preserves its duration.
- [x] Skip the missing-accommodation prompt on the trip’s final day. Show an overnight stay on that day if the traveler has explicitly scheduled one.
- [x] Keep the parent activity’s name visible and readable on the itinerary when a nested activity is displayed inside it.
- [x] Add a palette icon labeled “Category colors” to the itinerary legend above the itinerary on desktop and phone.
- [x] Provide a full, searchable list of IANA time zones in the destination time zone field when creating or editing a trip. The list works without browser-provided suggestions. Editing the trip’s zone preserves the agenda’s existing dates and local clock times.
- [x] Let travelers choose a time zone for an individual booking and enter the date and times as shown on the booking. Convert them to the itinerary’s time zone and place the booking on the correct day and time, including when the conversion crosses midnight. Keep the original time zone and local times visible in the booking details.
- [x] Offer reusable activities travelers can add to the itinerary, including **Break**, **Freshen Up**, **Check In**, and **Check Out**, in a section that’s collapsed by default.
- [x] Add a **SubRegion** column next to **Region** in the Activities list so travelers can record a more specific area within a region.
- [x] When a traveler enters a flight, infer the departure and arrival time zones from the airports. Interpret the dates and times as local to each airport, then place both ends of the flight on the itinerary automatically. Show the local date, time and zone at each end, and verify placement for overnight flights and International Date Line crossings. Switch the itinerary to the arrival airport’s time zone at landing and show the change on connection days.
- [ ] Review how travelers add an activity, hotel, or transport item to its list, including quick entry and the pop-up forms on desktop and phone. Check whether travelers can find where to start, tell which fields are required, and understand whether they’re saving an item to the list or putting it on the itinerary. Use the findings to simplify the flows and make save and cancel actions clear.

## Options and future group planning

### Same-time alternatives

All alternatives in a slot share its start and end time. For a lunch from 12:00 to 13:00, ramen and sushi appear under one calendar entry. Moving or resizing lunch changes the time for both. The group can leave the slot undecided indefinitely. Any trip editor can mark an option as **Chosen** when the group decides.

If an editor chooses ramen, ask “Keep sushi as a backup for this lunch?” Offer **Keep as backup** and **Remove from this slot**. When several alternatives remain, let the editor keep some and remove others in the same prompt. Removing an alternative applies only to that slot. Its saved activity, interest badges and other visits remain available. If an alternative has a booking, show the booking before confirming removal. A reservation belongs to the restaurant where it was made.

### Interest in an activity

Let a traveler mark or clear their interest directly in the Activities list or in the activity popup. Show the same state in both places, including for unscheduled ideas. Interest belongs to the saved activity within the trip. If someone marks a museum before it has a date, their badge follows that museum when an editor schedules it or adds it as an alternative. Scheduling it twice still gives that traveler one badge.

Use a small Interested toggle and compact traveler badges beside the activity name. Keep the planning-status flag in its own column. A list row can show a few initials and an overflow count, with the full names available in the popup. Travelers can express interest in multiple alternatives. Choosing one for the slot is a separate, optional action.

### Split paths and personal itineraries

Choose **Split group** on the itinerary to set a day, start and end time, and name two or more paths. Editors can add named travelers, including guests without accounts, and assign or reassign any traveler. Select existing timed visits for each path or add a visit directly in a path on the agenda. A traveler or visit can belong to one path per split. A split may include an empty path while the group is still deciding what to do.

The group view shows concurrent paths during the split. Shared events stay visible. A shared dinner after the split appears once for everyone. Choose a name in **Itinerary view** to see that traveler’s path and the shared itinerary. A traveler who hasn’t picked a path sees the split with the available choices. The selected view is remembered on the device for that trip.

Overlapping visits on separate paths can run at the same time. Visits on one path still conflict with each other and with shared commitments. A path visit fits within its split window. To move it outside that window, change its group path to **Whole group** or extend the split. Region outings and overnight stays are shared. Deleting a split returns its visits to the shared itinerary. Public links show the group’s schedule and path names, and keep traveler names and assignments private.
