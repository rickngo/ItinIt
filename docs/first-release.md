# ItinIt MVP brief

The first release should make it easy to answer three questions at a glance. What are we doing today? Where are we staying tonight? Would this stop fit better tomorrow?

## The planner comes first

Give each trip its own itinerary and list of ideas. Days run horizontally, with time moving from top to bottom inside each day. The strength of the reference spreadsheet is that a traveler can compare two afternoons side by side and see an opening. Keep that quality as the app grows.

On desktop, keep the date, destination and time easy to find as the traveler scrolls. On a phone, give one day enough space to read comfortably and make neighboring days easy to reach. A traveler opening the plan from home should see a train’s local departure time. An activity after midnight can still belong to the preceding evening.

## Planning and changing a trip

A friend recommends a museum. Save it to the trip’s activity list, or put it under Saturday as an untimed possibility. Every timed visit has a start and an end. Dropping the museum onto 13:30 creates a visit from 13:30 to 14:30. The traveler can resize the visit or edit its times. Moving an existing visit preserves its duration.

The activity sidebar can filter by region, category and planning status. Travelers can assign multiple categories, including their own. Show the region when available and give already-planned activities a subtle tint and an accessible status flag. Dragging from the sidebar creates another visit, even for an activity already on the agenda. Dragging an existing visit moves that occurrence. Snap its top edge to the grid and show the proposed start time in a translucent badge above the drop line. The saved activity owns its name, region, address and categories. Each visit owns its times, booking details and visit notes.

Activities, Accommodation and Transport sit alongside Itinerary in the main navigation. Activities include meals. The default list labels its columns and uses distinct icons for subcategories such as museums, gardens and cafés. Each collection offers quick entry in a blank row and an optional card view. Opening a saved item lets the traveler add it to the itinerary. Removing an occurrence leaves the saved item available for another day. Travelers can set colors for built-in types and custom categories for each trip on their device. Save a transport mode once, then select it for any number of legs. Each leg owns its departure and arrival locations and times. Accommodation lists possible hotels and displays each night as booked, planned or needing accommodation. Count nights through the night before the trip’s end date and include the last night when a stay extends beyond it. A hotel stay entered with Friday check-in and Sunday checkout appears on Friday and Saturday nights. Moving or editing that stay once updates both nights. Separate trips have independent dates, ideas and sharing settings.

## How the planner should feel

A timed region block can hold both possible stops and scheduled visits. For example, “Explore Gion” might run from 13:00 to 16:00 with three possible stops. Open its list to browse those suggestions. Close it with the close button, Escape, or a tap outside. A tea ceremony scheduled for 14:00 to 14:45 appears directly on the calendar even when the list is closed. Assigning an activity a region makes it discoverable in the sidebar. Adding it to a particular outing is a separate choice.

Moving a region block shifts its timed visits together, including booked visits. Preserve each visit’s duration and position relative to the block. Untimed suggestions follow the block and stay untimed. Before applying a move that shifts visits, show how many visits will move and call out any bookings. The traveler can confirm, cancel, or confirm with “Don’t warn me again.” Remember that choice for the traveler across future region moves and app restarts. A sensible default is to store it on their account when signed in and on the device in local mode. Changing a visit in the itinerary does not change an external reservation.

Allow overlapping entries and flag separate commitments that overlap. A region and its own nested visit naturally share time. Recheck conflicts after a move, including when the traveler has dismissed future move warnings.

Aim for a calm, modern agenda in which the day, time and activity name are easy to pick out on a busy screen. Use spacing and typography to establish that order. A restrained category color or icon can help someone find the hotel or train, and a readable label should carry the same meaning. Longer directions, links and booking notes can sit one action away.

Adding a stop should take little effort when all someone has is a name. Make moving it discoverable through drag and a date or time action usable by touch and keyboard. After an edit, keep the traveler near the day they were working on and make the saved result apparent. A failed save should leave their input available to retry. These are experience goals. The visual style and exact controls are open.

## Accounts and sharing

Support online planning, Google sign-in and multiple separate trips. A trip starts private. Its owner can invite editors and enable a read-only link that anyone can open. Disabling the link ends future reads through it. The public view is for following the itinerary. The working default keeps unplaced ideas, booking details and private planning notes in the planning workspace.

## What to validate first

A traveler can create a trip, save a suggestion, put it on a day, move it across days, and add a two-night hotel stay. They can reopen the trip and recognize the updated plan immediately. A friend with a view link can follow that plan on a phone, and an invited editor can help change it. Use this trip from start to finish to judge the MVP.

## Backlog

- [ ] Warn the traveler when they add a timed activity that overlaps another commitment in the same itinerary. Show which commitment conflicts and let the traveler adjust the time or keep the overlap. A visit can overlap its own region block without a warning.
- [ ] Once an activity is added to the itinerary, move it into a “Planned activities” submenu in the activity sidebar. Keep the submenu collapsed by default and let travelers expand it to find and reuse those activities.
- [ ] Let travelers enter an optional suggested duration when saving an activity. When they add it to a specific time on the itinerary, use the suggested duration for the new visit or default to one hour if they left it blank. Travelers can still edit the visit’s times, and moving an existing visit preserves its duration.
- [ ] Skip the missing-accommodation prompt on the trip’s final day. Show an overnight stay on that day if the traveler has explicitly scheduled one.
- [ ] Keep the parent activity’s name visible and readable on the itinerary when a nested activity is displayed inside it.
- [ ] Add a palette icon labeled “Category colors” to the itinerary legend so travelers can open the color settings from there. Try placing the legend above the itinerary where there’s room, and check that the layout still works on phones.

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
