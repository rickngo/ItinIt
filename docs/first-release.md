# ItinIt product brief

What ItinIt should do for travelers, and why. Most of it is built and on beta. What isn’t is listed under [Backlog and open choices](#backlog-and-open-choices). Current sizes, colors and controls are in [DESIGN.md](../DESIGN.md), and [the guide to the planner](using-itinit.md) says where to find things.

ItinIt helps travelers see what they’re doing today, where they’re staying tonight, and whether a stop fits better tomorrow. Each trip has its own dates, itinerary, saved ideas and sharing settings.

## Keep everyday planning simple

Start with useful defaults across the app. Ask only for information needed to complete the current task. Keep optional details easy to find and let travelers fill them in later. Show comparison, customization and group controls when travelers choose those tasks. Keep booking warnings and unsaved changes visible.

Test each design with a simple weekend trip. A traveler should be able to save an idea, schedule a visit and add a two-night stay without configuring views, assigning destinations, comparing options or dismissing prompts about missing optional details. Then test it with a fictional two-week trip across several cities, with six travelers, connecting flights, several hotels, alternatives and separate plans.

## The planner comes first

Open on the agenda. On desktop, arrange days side by side and time from top to bottom so travelers can compare openings. Keep the date, destination and time easy to find while scrolling. Let a stop after midnight belong to the preceding evening.

Use spacing and typography to make the day, time, activity and overnight stay easy to scan. Color and icons reinforce category labels. Keep directions, links and booking notes one action away. On every trip tab, put **Legend** beside the save status. Hover previews the key. Click, touch or keyboard opens it and gives access to **Category colors**, which can be customized per trip on the device. The categories themselves are fixed. Travelers cannot add their own. Under Activity: Museum, Sightseeing, Garden, Outdoors, Beach, Shopping, Workshop, Entertainment and Wellness. Under Food & drink: Restaurant, Café, Dessert, Bar and Market. Temples, castles and other heritage count as Sightseeing.

### Desktop workspace

Design planning for desktop first. The phone is for checking what comes next, finding the way, saving an idea and making small changes, and has [its own layout](#on-a-phone).

Prioritize building the trip before departure. Travelers should be able to compare openings, place ideas and revise the schedule quickly. Give dates, times and activities visual priority over destination imagery. Keep photography out of the planner.

**Navigation.** Keep **Itinerary**, **Activities**, **Stays** and **Transport** as top-level tabs, in a rail with a short name under each icon. Switch to labeled top tabs in windows narrower than 1200 px, such as half a screen. Choose between them from the window width alone, so opening a visit never moves the navigation or the calendar. The trip name is the trip switcher, with the dates below it.

**Toolbar.** What changes the plan is on the left (**Select**, **Add transport**, **Plan separately**), whose plan it is in the middle, and what changes the view on the right. Previous day and Next day sit in the time gutter, and the day headers show the dates.

**Library.** A collapsible left sidebar holds saved items for scheduling. Its heading switches between activities, stays, transport and all types without leaving the agenda. Rows are separated by thin rules, can be dragged and have an accessible calendar-plus button. Keep the Library focused on scheduling.

**Details.** Selecting an event opens its details for viewing and editing on the right while the agenda stays usable. Reserve centered dialogs for decisions that require focused attention.

**Full tabs.** Each one opens its collection at full width and has a distinct purpose. Activities supports search, filters and list or card browsing. Stays shows night coverage and compares hotels. Transport puts departures in chronological order. A plus right after each heading adds to that collection: **New activity**, **Add stay**, **New hotel** and **Add transport**. Saving a hotel and adding a dated stay are separate actions.

**Themes.** Daybreak is the default, with Rosewood, Explorer and Calm as alternatives. They differ only in colors, fonts and artwork. Calm is the accessible one, listed as **Calm (accessible)**: little glare, text at 7:1 contrast, an easy-to-read font and category colors that color-blind people can tell apart. **Appearance** in **Profile** sets the theme, light or dark, and the trip illustration independently, and the account keeps them. Until someone chooses, light or dark follows the device. Switching keeps drafts, trip colors and planning settings, and never changes shared links or what others see.

**Visible days.** Offer 1, 3, 5 and 7 days, plus **Auto** as the default. Auto changes the number of days with the space and keeps their width nearly the same. It shows as many whole days of at least 180 px as fit: five on a typical laptop, two on half of it and more on a large screen. A trip with fewer days fills the width. Restore the last planning day, day count and sidebar state per trip on each device.

**Saving.** Save changes to descriptive fields such as names, categories and notes automatically, and show which were saved. A plan on the itinerary saves one line at a time, when its small window closes, and Undo takes it back. Before that, show affected nights and connections in the window, and ask before a confirmed reservation moves. Show optional confirmation number, booking link, price and cancellation deadline when the traveler marks a visit, stay or journey **Booked**.

Preserve existing capabilities unless a specific removal is agreed.

### Desktop agenda

Default to a proportional time grid. Let travelers switch to a compact chronological list that still shows gaps between plans. In the grid, offer **Compact**, **Comfortable**, **Detailed** and **Fit day** vertical zoom independently of the number of visible days. Start at **Comfortable**. Remember the view, zoom, planning hours and Anytime expansion per traveler and trip on this device. Focus is temporary.

Keep the date and overnight stay visible while scrolling. When space allows, show a place beneath the date. Open it for the day's timed and flexible plans, with the booked option and any changed reservation clearly identified. Today's local clock takes priority. Always split the **Stay** row by day, with check-in and checkout marked, whatever the number of hotels or their booking status. Keep its height steady. In narrow columns, shorten long area names instead of hiding them. On hover and keyboard focus, [expand the name in place](../DESIGN.md#components) with every area for the day in full. Omit a dedicated destination row. A day trip to Nara can appear in the day’s activities and transport while the **Stay** row still shows the hotel in Kyoto. Let travelers collapse additional summary rows such as **Anytime**.

#### Activity cards

Default to **Essentials**. Put the subcategory icon immediately to the left of the activity name and the exact time range below. Use the category icon if no subcategory icon is available. Omit category text by default and keep it available in details and the legend. Prioritize the title when space is tight and keep the full time range accessible.

Keep **Focus mode** and **Grid / List** in the agenda toolbar on desktop. Group visible days, grid zoom, **Planning hours** and **Card style** under **View settings** beside them. Show zoom only in Grid. Show live samples for **Essentials**, **Outline**, **With category** and **Custom**. In **Custom**, let travelers independently show or hide the activity icon, time range, duration, category name, region and traveler interest. Update the sample as each setting changes.

Always show a small, accessible booking indicator in the upper-right corner of a confirmed visit. Remember card appearance across the traveler’s trips on this device without changing collaborators’ views. Category colors remain specific to each trip.

At any zoom, use side-by-side lanes when cards would cover one another. Keep each visit anchored to its start. As space runs out, hide secondary details first, then the time line if it cannot fit. Keep the title, booking mark and full accessible description. A traveler can read the exact range in the editor or switch to List, where names wrap.

#### Gaps and focus mode

In the grid, leave gaps visually quiet until hover or keyboard focus reveals the duration and **Choose activity**. It opens a small window at that time with the saved activities by region, starting with the regions around it, and choosing one plans it there. A pin with a plus beside it starts a new activity. At the bottom of the window, **Quick item** and **New activity** add something that isn’t saved yet. The plus at the top of a day opens the same window and adds to **Anytime**. Between visits, also offer **Add transport**. Prefill the origin, destination and departure time from the surrounding visits where known. Let travelers correct these suggestions. On a touch screen, a first tap in free time shows these controls there and the next one uses them. A tap elsewhere hides them. The calendar on a phone opens the window right away. **Focus mode** hides the sidebar, editing handles and secondary controls for review. Keep a clear way back to editing.

Use **7 am to midnight** as the default planning hours. Let travelers choose any half hour as the start and end, right in the row in **View settings**. Use these hours for **Fit day** and open-time indicators. Always include earlier and later scheduled plans. During an active trip, mark the current destination-local time on today’s column. Never move the grid automatically while someone is planning.

In the compact list, show the duration of gaps of 15 minutes or more and a subtle separator for shorter gaps. Selecting a gap starts scheduling. Use cues such as **Morning open** or **Afternoon open** for unscheduled portions before or after the day’s plans.

### Rearranging the agenda

During a drag, preview the proposed start and end, whether the item fits, and the name and overlap duration of any conflicting plan. Travelers can still choose to keep an overlap.

Dropping an activity from the Library or moving one between days keeps the calendar at its current horizontal position. While dragging, holding near the left or right edge of the visible days scrolls in that direction. Scrolling speeds up closer to the edge and stops when the traveler moves away, drops the activity or cancels.

Show a move, resize, Undo or saved visit, stay or transport at once, and save it in the background. Travelers can keep planning meanwhile. When a save fails, put the plan back, say what stayed as it was and offer **Retry**, or reopen the form with everything typed. Keep the calendar layout in place while a move saves. Show the confirmation without shifting the grid.

Travelers decide what moves. Leave subsequent plans in place, even if a gap shrinks or an overlap results. Do not automatically rearrange this day or later days to compensate. Support multi-select with Cmd/Ctrl-click, Shift-click and a visible selection mode. Let travelers move the selection to another day, shift it earlier or later, duplicate it or remove it from the itinerary.

Move explicitly selected items together with their relative times intact. A selected parent activity carries the visits inside it and a selected split carries all paths. Count each visit once even if both it and its parent are selected. Individual selections still follow containment rules. Unbooked transport can move like other flexible plans. Keep confirmed bookings, including booked transport, fixed unless the traveler explicitly confirms a move after seeing a warning. Moving a plan in ItinIt does not change the external reservation.

Apply the whole selection together or leave it unchanged. Show overlaps and let travelers proceed with **Keep overlap** to resolve them later. If a move breaks a split’s containment rules, let travelers revise it before applying. Duplicating visits creates independent occurrences of the same saved activities with their durations and relative times. Omit booking details and confirmation references by default.

Offer visible **Undo** and **Redo** controls and keyboard shortcuts for the current session only. Undo a bulk change in one step. Undo affects the traveler’s own changes and preserves unrelated edits by others. If someone else has since edited the same item, explain the conflict before allowing a reversal.

#### Selection, group edits and Undo

- **Select** starts a deliberate selection in either agenda view or the full Activities collection. Click or tap again to toggle an item. Cmd/Ctrl-click can start directly. Shift-click selects a range in the displayed activity order or the agenda’s chronological order. Keep stays and untimed ideas out of timed ranges. A repeated stay or a multi-day leg counts once. **Cancel** or Escape leaves selection mode. Canceling a review returns to the selection.
- Selected agenda cards keep their activity colors and use a rounded outline in the current theme’s action color. Keyboard focus has a separate outer ring.
- **Move to day** anchors the earliest selected day. **Shift time** moves timed plans by whole minutes. A stay or standalone Anytime idea needs a date move. Keep each timed plan’s elapsed duration and spacing. A parent activity includes its timed visits and possible stops. A split includes its paths and shared activities. Selecting a child too never doubles the move. Show the resulting changes and any affected nights, connections, overlaps and reservations before saving.
- **Duplicate** copies only the selected occurrences and carried children. Keep the saved ideas, visit notes and attendance. Give copied plans their own identities. Leave confirmations, ticket references, seats and hotel quotes on the originals. A visit selected by itself stays within its parent activity or separate plan.
- **Remove** keeps saved activities. A confirmed removal removes the itinerary’s copy of the booking and cannot cancel a provider reservation. Ending a split keeps its visits together by default. Offer to remove separate unbooked activities. Keep linked visits, alternatives and confirmed bookings scheduled.
- Session history follows the current editor and trip across workspace tabs and traveler views within one browser tab. It starts empty on page load. Cmd/Ctrl+Z reverses one completed trip edit. Cmd/Ctrl+Shift+Z or Ctrl+Y reapplies it. Let text fields handle their own shortcuts. A new successful edit ends the redo sequence. Review affected bookings and overlaps on recovery too. Keep a blocked reversal from overwriting newer work and allow the editor to skip it. View settings, personal interest, account access and sharing settings stay separate.

## Planning and changing a trip

- **Save an idea.** Use **New activity** for activities and meals or **New hotel** for a property, both in the side panel. A name is enough in either list or card view. In the itinerary sidebar, a plus opposite the heading adds an activity, stay or journey to match the selected type. A stay starts on the working day. The panel of a saved item has **Add to itinerary** in the footer. **Delete from library** is the last line of an activity.
- **Find an idea.** Keep search, filters, sorting and list/card controls available in collections. In the itinerary sidebar, two buttons inside search open the filters, with the layout, and the sorting. The filter button shows how many filters are active. Sort A to Z by default. Keep filters when switching tabs. For activities, the itinerary sidebar starts with **Unplanned** open and **Anytime** and **Scheduled** collapsed. Searching or filtering opens them.
- **Schedule a visit.** A day’s plus button starts an anytime idea. Selecting a grid time starts a timed visit. Both let travelers pick a saved activity or enter a new name. A new activity opens in the panel with its name as a field, and typing offers saved activities. The other lines are optional. **Add to itinerary** from another tab starts on the working day. Every timed visit has a start and end, using the activity’s usual duration, or one hour when it has none.
- **Start a split or add transport.** Click **Plan separately** to start parallel planning on the working day or **Add transport** to start a journey. Drag either onto the timed agenda to use the dropped day and start time. Save a leg once the required details are complete.
- **Move a visit.** A sidebar drop creates another occurrence. Dragging an existing visit moves it and preserves its duration. Snap its top edge to the grid and show the drop line with the proposed time range beside it. Travelers can also move by date or time using touch or keyboard, or edit or resize a timed visit. After scheduling or moving, show the destination day and make the saved result clear. Keep input available if saving fails.
- **Pause an edit.** Closing something new for the itinerary with **×** keeps the draft in the open page. **Resume** reopens it, from an icon in the header or from the top of another open side panel. Let travelers choose among all paused drafts for this trip in the panel. Opening something without changing it never creates a draft. **Cancel** in the editor discards that draft. Closing an unchanged panel leaves no draft. **Escape** closes the panel the same way. Something already on the itinerary has no drafts, because each line saves when its small window closes.
- **Check a reservation.** When the itinerary and the confirmation disagree, flag the difference after saving and reopening. Keep the original times or nights available in the private plan. Switching back to a booked alternative while editing restores its own confirmation.
- **Schedule an activity again.** The saved activity holds its name, address, region, categories, usual duration and **Notes** for research. Each visit holds its own times, booking details and visit notes. Removing a visit leaves the saved activity available.

### Desktop Activities collection

Open to a continuous list of saved activities, including scheduled ones. Keep card view available. Use a fixed header and sortable, resizable columns with a choice of visible fields. Show the activity name and subcategory icon, region, subregion, category, interest and itinerary placements. The optional usual duration starts empty. Its column is hidden until a traveler turns it on, and its field sits with the kind of activity. Offer grouping by region, subregion, category or status. Use traveler interest alone for prioritization.

Distinguish unplanned activities, day assignments without a time, timed visits, alternatives and multiple visits. Show confirmed bookings in the list independently of placement status. Selecting the status reveals every placement and lets travelers jump to it. Make it clear which visits are booked when only some are confirmed.

Use **Select** in the full Activities list or card view to edit categories, subcategories, regions, subregions and usual durations together. **Select all shown** follows the current results. Narrowing results drops hidden rows from the selection. Leave untouched fields alone. A change between Activity and Food & drink resets an incompatible subcategory to General unless a replacement is chosen. Changes to the usual duration affect future visits only.

Allow inline edits to name, region, subregion, category, subcategory, usual duration and interest. Make adding one activity by name the primary flow. Support Enter and a visible add button. Keep bulk entry out of the default experience.

After adding an activity, open its details panel and show it once at the top of **Recently added**, newest first. Give this section a heading and a small gap before the rest of the list. Keep each new activity visible even if it falls outside the current search or filters and label those exceptions. Keep the current filters and sort order intact. Dismissing the section or leaving Activities returns the entries to their usual positions and applies the filters. Never dismiss the section on a timer.

At the bottom of the itinerary’s Activities sidebar, **Quick item** stays in view under the list. Drag it onto a day or time, or press it, and then name it. It suggests **Break** and **Freshen up**, which last 30 minutes, and **Check in** and **Check out**, which last 15. Another name lasts an hour. There are no reusable activities beside these.

Show details in a right-hand panel. Leave the list usable and preserve its filters and scroll position. Selecting another activity updates the same panel. Support keyboard navigation between activities. Offer a direct scheduling action on each row. The panel lists the activity’s visits, and each opens in the same panel.

Show each detail as a line in the outline of a field, so that it is clear without hovering that it can be edited. Pressing it opens a small window with the fields. The address line shows region and subregion underneath, and they are edited in its window. **Region** opens a list of every region in the trip, and **Subregion** a list of the subregions in the chosen region, so it needs a region first. Typing narrows the list or adds a new name. Another region clears a subregion that it doesn’t have, in one step for Undo. Several activities can get a subregion together only within one region. Keep failed edits available for retry, and name what didn’t change. When two people change the same thing, offer **Keep mine** and **Use theirs**. Support Undo. Require explicit confirmation when adding a visit or taking a destructive action.

Save each line by itself, for an activity and for its visits. A failed change says what wasn’t saved and offers **Retry**. Leave the start time blank to schedule an Anytime visit. The notes line shows the activity’s notes and those **Only for this visit** together. Let travelers resume unfinished new visits during the session. Show the original reservation alongside the proposed itinerary before confirming a booked move.

Allow multiple filter selections for geography, categories and subcategories, planning status, duration, interested travelers and interest count. Open them in a window of one size, with fields on the left, the choices of one field on the right, a count beside each field and **Clear all**. Defer additional research fields until map integration is designed.

Default to no grouping. Show region above subregion under **Location** and category above subcategory under **Category**, with lighter text on the second line and a dash for a missing value. When grouping by region or category, show only the subregion or subcategory in that field.

### Grouping in Activities and Saved hotels

Order region groups alphabetically, with missing regions last under **Unassigned**. Never infer visit order from locations. Each group can be collapsed and shows a count. **Expand all** and **Collapse all** are inside the **Group** menu. Remember the grouping independently per tab. When all entries have one region, omit the regional heading and keep the preference for later. Saved hotels are grouped by region by default.

### Time zones and transport

In the Transport sidebar, show **Add transport**, upcoming journeys in chronological order, and draggable untimed journeys. Dropping an untimed journey schedules that journey once.

- **Time entry.** The searchable IANA list works without browser suggestions. On open, show up to six distinct zones, starting with the selected zone and drawing on trip, device and airport context. Typing searches the full list. Changing the trip’s zone preserves ordinary plans’ dates and local times.
- **Bookings and flights.** Enter a booking as shown on its confirmation. It is in the time of that day unless the traveler chooses another zone, which the agenda then converts for display. The visit keeps the confirmed date and time even when moved. Flights have a local date and time at each airport. Fill the zone from the IATA code or let the traveler choose it if the airport is missing.
- **Agenda clocks.** Switch to the arrival zone whenever transport arrives in another one, including connections. [Destination time](#destination-time) has the rules. Label zone changes and show departures and landings on their respective local days. Each transport leg spans the days it occupies and shows its route, local endpoint times and elapsed duration. If the local arrival time falls before the local departure time, draw the span on the departure clock and mark arrival at its own local date and time. During a repeated date or hour, use the latest applicable arrival. A booking in a zone somebody chose retains its confirmed instant.
- **Review journeys.** Open Transport to a chronological list of journeys. Show the date, route, mode, available local times, elapsed duration when known and **Booked** or **Planned** status. Keep mode selection and custom mode management in the panel of the journey.
- **Plan a journey.** Start **Add transport** on the working day. Choose Flight, Train, Bus, Car, Ferry, Walk, Taxi or a custom mode. Show fields relevant to that mode. Let travelers save the route for a day before deciding on times. An untimed journey does not occupy the grid or establish overnight coverage. Once timed, each leg has a start and end. For a walk, a start and duration determine the end. Keep notes and booking details optional.
- **Add a connection.** **Add connection** suggests the previous destination, arrival day and zone. Each leg keeps its own locations, dates, times, passengers and booking details. Calculate layovers only between adjacent timed legs and show the total elapsed time when all legs are timed. Use actual instants across zones and clock changes. Reject impossible sequences, including conflicting local days when some times are pending. Each part opens in the panel of the journey, with the way back as its first line. Name the part that is at fault, keep what was entered on error and protect the original confirmation.
- **Passengers.** Allow different travelers on every leg, independently of separate plans. Default to everyone, or the selected traveler’s group at a known departure during a split. Carry an explicit choice forward when adding a connection and let travelers change it there. Show only the selected traveler’s legs and switch their clock at their own arrivals. The panel lists every part of the journey, also those of other travelers, so the planner can check the connection and the impact on them.

In the Transport tab, group departures by date and align the mode, departure, duration and connections, arrival, status and action across journeys. Include departures travelers intend to catch without a reservation. Show local times and the arrival date for overnight flights.

#### Destination time

Decided on December 23, 2026.

- **Starting time.** A trip uses its destination’s time from the first day. Once a transport leg changes the time zone, the days before it use that leg’s departure zone, so travelers see home time before they leave. Other transport added earlier, such as a taxi, does not decide this. When nobody said where it was, it keeps its hours and moves to the zone of the transport around it.
- **Only transport changes the zone.** Any mode can: when a leg arrives in another zone, the clock switches. Days have no time zone setting of their own. An untimed leg counts too, from its arrival day onward.
- **Finding places.** **Destination** and the **From** and **To** of transport without airport codes suggest places as the traveler types: towns, countries, states, islands and parks. Well-known places come first, with enough detail to tell two towns of the same name apart. Free text stays allowed. The place only sets a time zone, and nothing else is saved.
- **Create trip.** The time zone field stays visible and fills itself in when a place is picked. It stays empty, for the traveler to choose, when the place is unknown or has several zones.
- **Plans keep their clock times.** Adding or changing transport never moves a plan to another day or hour. This includes booked plans, unless someone chose the booking’s zone by hand. A plan for some of the travelers uses the zone those travelers are in.
- **Whose time.** Each traveler’s itinerary follows that traveler. The Everyone view and the view link follow the owner, or the first traveler when the owner isn’t on the trip. View settings has a row, **Itinerary time**, to pick another traveler. The row is always there, a question mark beside it explains that it is for the Everyone view, and it saves for the person who changes it.
- **Plans in another zone.** A plan sits at its own local time. When that differs from the calendar’s time at that moment, the zone follows the time on the card, as in “9:00–11:00 AM · Taipei time”. The **Clock** row keeps showing where the calendar itself switches.
- **Existing trips.** They keep their time zone, and every plan keeps the day and time it shows now.
- **View link.** It follows the owner without naming anyone. It can’t say that a plan is in another zone, because it doesn’t know who is on it.

The place list is built from GeoNames (towns and countries) and Natural Earth (states, islands and parks), like the airport list. A few names missing from both, such as Santorini, are added by hand. The list stays on the server, which answers with the best matches, so the app’s download does not grow.

### Overnight stays

Show an interactive date-based timeline of nights above saved accommodation. Display the hotel’s region when known. Leave uncovered nights without an assumed destination. Select a stay to edit it or an uncovered night to start a stay. Let travelers drop a saved hotel on a night, move a stay without changing its length and resize it from either end. Offer equivalent date controls and protect confirmed bookings.

Split a stay by night, as in the agenda’s **Stay** row. Every night shows the hotel name and booking status. Mark check-in on the first night and checkout on the day people leave, including the trip’s last day. Frame the nights of one stay together, so each reservation can be selected and resized as a whole. Show up to seven dates per row. A stay crossing the row boundary opens the same editor from either row.

A shortcut starts a stay at the earliest uncovered night. Each use advances to the next one and wraps around. It skips nights in transit or under comparison and disappears once all nights are covered. In Saved hotels, selecting **Booked** opens that reservation. Tell separate bookings at the same hotel apart by check-in date.

Label each night **Booked**, **Planned**, **Comparing · X options**, **In transit**, **No stay yet** or **No stay needed**. A Friday check-in and Sunday checkout covers Friday and Saturday. Editing or moving the stay updates every affected night. Count through the night before the trip ends. Include the final night if a stay checks out after the trip’s end date. On the final day, show scheduled stays and omit the missing-accommodation prompt.

Save accommodation with a name alone. To plan a stay, select or name the property and set the dates. Optional details include region, subregion, address, check-in and checkout times, notes, booking link, price, currency, cancellation deadline and confirmation number. A new booking starts ticked as **Booked**, and only **Done** or a change keeps it. Highlight cancellation deadlines in the app from seven days before the deadline through the deadline day. Defer external notifications. Allow concurrent stays and defer room management.

When travelers choose to compare hotels, show the options side by side beneath the selected date range, with no limit on how many. While undecided, show **Comparing · X options** on each affected night. Count these nights separately from planned and booked nights, even if a candidate has a reservation. Choosing one sets the plan and automatically keeps the others as backups. A choice alone does not confirm a booking.

Accept a nightly rate or total in the quoted currency, calculate the other amount and indicate whether taxes and fees are included when known. Changing the shared dates updates every option’s intended dates. Preserve the original quotes and flag them for review.

Let travelers mark **No stay needed** with an optional explanation. Show **In transit** automatically for a passenger when one timed leg spans the entire midnight–5 am window on the morning after that night, using the departure location’s local clock. Exclude layovers and never combine shorter legs to cover the window. Compare the actual departure and arrival instants with both window boundaries, including changes in UTC offset, daylight saving time and crossings of the date line. Allow manual overrides, including returning to automatic coverage, and preserve existing stays. Keep hotel policy times separate from intended arrival and departure. Show check-in and checkout in the **Stay** row and offer optional actions to schedule them as timed visits.

The agenda’s **Stay** row puts departures in the top slot and arrivals in the bottom slot. Door-and-arrow icons show **Check out** and **Check in** on hover or keyboard focus. An ongoing stay fills both slots.

## How the planner should feel

- **Quick items.** Something small, such as *Walk to the station* or *Pick up rental car*, can go on the itinerary without becoming an activity. It has a name, a day, a time and notes, and it is gray on the calendar. **Choose activity** adds it: typing a name turns **Quick item** into **Add “…”**, and Enter adds it when no saved activity matches. No list, search or option shows it, and nobody marks interest in it. Taking it off the itinerary deletes it, after a question that says so, and Undo brings it back. **Save as activity** puts it in the lists. It follows the local time of its day. Anything that changes the time zone is transport. A copy of one is separate. It stays on the calendar where other activities would go back to Unplanned.
- **Parent activities.** Any timed activity can hold others, such as *Explore Gion* with a walk and a tea house inside. **Single activity / Parent activity** sits under its name in the panel of something on the itinerary, never in that of a saved activity. A parent keeps its category, icon, notes and booking, and needs no region. It holds timed visits and possible stops. An activity inside shows its parent as the first line of its panel, right under the name, and can’t be a parent itself, so its panel leaves the toggle out. A parent goes on the calendar only by itself: dragged over another parent, it aims for the time and not for that parent. A parent can’t have options or a separate plan. Each visit is set on its own, so the same activity on another day starts as a single activity. Trips saved with outings open with parent activities in their place. The Grid follows the nested visit rules below. In the List, show the parent’s title and time above its grouped stops.
- **Back to a single activity.** When something is inside, ask right away. **Keep on calendar** leaves visits at their times and puts possible stops in Anytime that day. **Move to Unplanned** takes them off the itinerary, except booked visits and those with options. Removing a parent keeps what is inside on the calendar.
- **Moving a parent.** Moving it shifts its timed visits while preserving their durations and offsets. Untimed suggestions follow and stay untimed. Before shifting visits, show the count and flag bookings. Offer confirm, cancel and **Don’t warn me again** for ordinary moves. Remember that preference across restarts on the traveler’s account. Always require explicit confirmation for moves affecting bookings, even when ordinary warnings are disabled. External reservations keep their original times.
- **Conflicts.** When a new timed visit overlaps another commitment, show its name and time and let the traveler adjust or keep the overlap. A parent and the visits inside it may overlap. Recheck after moves even when parent move warnings are turned off.

### Nested visits in the Grid

Draw each stop from its actual start line to its actual end line at every zoom level. Give all stops the same left inset for the parent edge and use the remaining width when they fit in one lane. If a short stop has room for only one line, prioritize its title. Keyboard focus reveals its full name and time. One tap or Enter opens the stop.

Show the parent title, time range and **Possible stops** button above its stops while the full header and a small gap fit at the current zoom and column width. Tuck away the entire header if it would encroach on any stop in any lane. A parent with no scheduled stops keeps a visible title. If space is tight, use a compact single-line title within its actual time range and reveal full details on focus or tap.

- **Reveal the parent.** Keep a narrow edge along its duration, with a button showing the activity’s icon at the top of the visible portion of that edge. Hover briefly on the edge or on the parent’s own surface, hover on the button or reach the button by keyboard to show the title. The card itself grows upward from the parent’s start, with one outline and background around the title and the stops. It is never a separate window. Let the full title wrap. Apply a soft shadow where the card covers the preceding one. The cards keep their positions.
- **Open the parent.** One click or tap on the button, the edge or the card’s free surface opens the activity’s panel, like any other card. Its **Inside** list holds the stops and possible stops, so a phone needs no peek. Where nothing can be opened, as on a view link, a press pins the header open instead.
- **Scroll on intentional open.** When the header is pinned open, scroll only as far as needed to reveal it. At the first grid line, make enough room beneath the pinned day labels for the upward peek. Hover and focus previews preserve the scroll position and show whatever fits. When dismissing a pinned peek, restore the prior scroll position if the traveler only looked. Preserve their new position if they manually scrolled, moved a visit or selected another card.
- **Use and dismiss the peek.** Keep a hover preview open as the pointer moves into it. Leaving dismisses an unpinned preview. Open **Possible stops** from the top-right header button and keep the header open while using suggestions. The suggestions’ close button, Escape or a tap outside dismisses suggestions first. A second dismissal closes the header. On a view link, the reveal button also toggles a pinned peek. Return keyboard focus to the invoking control at each step. After explicit dismissal, a resting pointer or returned focus must not reopen the peek. A fresh activation or leaving and returning can reveal it again. One tap on an exposed stop opens that stop. The lifted header receives taps where it covers the preceding card.
- **Move or resize.** Drag a stop to move that visit. Drag the parent edge below the reveal button to move the whole parent under the moving rules. The panel can also move the parent. On touch, a tap on the edge opens the panel, an immediate swipe scrolls, and a brief hold with visible pressed feedback enables dragging. Keep the end-time resize handle centered on the bottom border, separate from the move edge. During a drag, tuck or restore the header as soon as the preview crosses the fit threshold. The dragged item keeps the gesture until drop or cancel. A canceled drag, rejected drop or canceled move warning restores the prior visit position and header state together.

**Gion acceptance check.** Schedule *Explore Gion* from 3–6 PM and *Walk Through Gion* from 3:00–3:15 PM. The walk starts level with 3 PM and ends one quarter of the way to 4 PM. The parent header tucks away. Move the walk to 3:15 PM and verify its top sits on its former end line. Move it to 4 PM at a zoom and width where the header fits and verify the title returns. Drag the walk back toward 3 PM and cancel. The walk and visible title return to their 4 PM layout.

### On a phone

- **Whole trip** opens first, as one list of every day. During the trip it opens on today, otherwise on the first day or the last one looked at. **One day** and **Three days** show the calendar. Changing the view keeps the day, and the device remembers the view. In Three days, a tap on a day opens it in One day.
- Hold a plan to lift it, then drag it to another time or day. It snaps to 15 minutes. Waiting at the side of the screen brings in the next day. After that, drag its top or bottom edge to change when it starts or ends. A tap elsewhere puts the edges away. The message about a move offers **Undo**.
- In Whole trip, a plan moves into free time or onto a day’s heading, which makes it Anytime. Its length changes in its details.
- During the trip, a bar above the tabs shows the next plan. It opens the way there, the rest of today and tonight’s stay.
- Held sideways, the phone keeps its own layout, with the tabs at the left. Turning the phone keeps the view and the day.
- Directions open Google Maps, also from the details of a visit, an activity and a stay.

## Accounts and sharing

Support online planning with Google sign-in. Trips start private. Owners can invite editors with one link, or enable a read-only link anyone can open. Every invited friend can edit the whole trip. There is no signed-in, view-only role. Trips live only in the cloud, and each trip keeps one view link that can be copied again. Friends' changes appear live, and the last trip opened can be read without a connection. Owners can delete a trip and editors can leave one. See the [sharing decisions and plan](sharing.md#decisions). Enforce editing permissions at the data boundary. Disabling a link ends future reads through it. Keep unplaced ideas, booking details and private planning notes in the workspace.

### Linking an account to a traveler

Keep first name, last name and an editable preferred display name on the account. Use the preferred name or default to the first name in the itinerary. Add a last initial when needed to distinguish people. Support a single name. Names alone never establish identity.

An account can represent one traveler per trip. Linking never changes access or other trips. Automatically link the creator to their traveler when creating a trip. When an invited editor first joins and there are no unlinked travelers, automatically create and link a new traveler using their display name. Skip the prompt. Never take over a linked profile, even for an exact name match. Let someone who is only helping plan opt out. Respect prior decisions and deliberate unlinking on later visits.

When unlinked travelers are available, offer just those names, suggesting a likely match first without automatically choosing it. Allow **I'm a new traveler**, **Decide later** and **I'm just helping plan**. The latter two create no traveler. Let people who defer identify themselves later from the traveler switcher without repeated prompts.

In **Manage travelers**, offer **This is me** for unlinked travelers, as a person icon with a hint. Allow linking without owner approval. Somebody who is already linked gets a switch icon there instead, and one confirmation naming both travelers. **Cancel** changes nothing. **Switch to Johnny** links the account to Johnny and leaves John unlinked. Preserve both profiles, plans and reservations. Never merge, transfer or delete plans when switching.

Travelers can unlink their own accounts. Owners can unlink anyone. Revoking trip access automatically unlinks that account. Unlinking preserves the traveler and their plans and makes the profile available to claim again. Viewing another itinerary never changes a link.

In **Manage travelers**, the owner can link a traveler to an account that already belongs to this trip. For a correction, show the affected accounts and travelers before confirmation. Keep one account per traveler and one traveler per account on the trip. Preserve displaced profiles and their plans. No invitations, access changes, merges or deletions occur through reassignment.

Offer **Delete traveler** separately in **Manage travelers**. Only unlinked travelers can be deleted. Owners and all editors, including those just helping plan, can delete them. Read-only visitors cannot. Review affected visits, stays and journeys before explicit permanent deletion. Remove only the departing traveler's participation in shared plans. Remove plans exclusive to them and retain saved activities and properties. Flag affected confirmed bookings and require an explicit override to proceed. Removing a record in ItinIt cannot cancel a provider reservation.

The first successful claim wins. If a claim or switch fails, preserve the existing link and both profiles, explain the conflict and refresh the available choices. Keep linking, switching, unlinking and permanent traveler deletion outside Undo and Redo.

**Current controls.** Open **Profile** to edit names. A single name goes in the first field. If two people also share the same last initial or have none, a number distinguishes them. The itinerary label is separate from the stored traveler name shown in **Manage travelers**. A distinct name entered explicitly when joining as a new traveler applies to that trip.

After automatic joining, **I'm just helping plan → Help plan only** unlinks the account and preserves the traveler, reservations and editing access. **Got it** dismisses the notice. Afterward, **Unlink account** remains available. Owners can use **Manage travelers → Link an account** to review a correction. Pending invitations stay in **Share trip** until accepted.

## Group planning

### Same-time options

Options share one calendar entry and its start and end. Moving or resizing the slot affects every option. A slot can stay undecided indefinitely, and any editor can mark an option **Chosen**. Options are a list like compared hotels: the circle chooses one and keeps the others as backups, and the name opens it in the same panel. Remove an option on its own page, and ask first when it is booked. The last one left becomes an ordinary visit. Each option has its own booking. Removing an option affects only that slot and preserves its saved activity, interest and other visits.

### Interest in an activity

Let travelers toggle **Interested** from the Activities page or the activity’s panel. The Library shows a heart only on what somebody is interested in. Interest belongs to the saved activity within the trip and follows it into visits and alternatives. When someone marks interest, stack level, unlettered hearts with a deep overlap and a single fill color. Show the complete list of interested travelers on hover or keyboard focus. Put the current traveler’s heart on top, outlined until they mark interest and filled afterward. Use the heart’s fill to indicate interest and keep the button background transparent. Show at most four hearts including the current traveler’s toggle. Use a + count for any additional interested travelers. Travelers can mark multiple options independently of the slot’s choice.

### Split paths and personal itineraries

Start from a traveler's itinerary. Default to the viewer's own profile when known and make switching travelers easy. Show the selected traveler's plans and shared events. Put a card around separate time, with the initials of everyone in the plan at its left edge. Open it to see what the others do meanwhile. Keep ordinary cards and calendar interactions. The end of the split indicates everyone is together again without a meetup event.

**Plan separately** opens a dialog for a period of hours or days. When viewing someone else's itinerary, confirm who the plan is for. Start with that person, ask who's joining and keep the remaining travelers together automatically. Use names instead of group or split titles. Editors can add guests by name without an account. Starting from a visit prefills its times and takes that visit into the separate plan.

During an existing split, someone can plan separately from their current group for the same period without disturbing other groups. Edit the participants later to let someone join an existing plan without reassigning each visit. Preserve booking warnings, personal views and public-link privacy.

Use the selected traveler's name in the confirmation action when planning for someone else. Offer a small read-only preview of the other travelers' plans from the opened card and switch profiles to edit those plans. **Everyone**, a read-only overview on the itinerary, shows all plans together.

Offer per-visit exceptions under **Customize**. Keep confirmed bookings shared by default. Keep visits crossing a boundary shared and flag the overlap. Offer to adjust the split or explicitly reassign the visit without dividing or moving it automatically. Removing a participant returns them to the original plan without changing the remaining participants' visits. Before dissolving the last separate plan, ask what to do with its visits.

Keep a linked visit as a single occurrence across plans. Ordinary edits update it for all attendees without another confirmation. Show who was affected and preserve booking warnings, conflict handling and access restrictions. Show a people icon only when attendance differs from the usual participants for that period. Make names available to authorized travelers through the details pane.

**Make independent** previews who will separate from the linked visit. Give them a separate occurrence of the same activity with the current times and visit notes. Preserve the original visit and its reservation for those remaining. Never duplicate confirmation details. Defer merging independently scheduled visits.

Show the profile switcher for every trip with multiple travelers, even on identical schedules. Hide it for a solo traveler. Keep the selection per trip across tabs during the session. Start a new session on the viewer's own profile when known. Changing profiles never changes identity, edit rights or access to private information.

Add a traveler joining the trip later to the original group in existing splits. Flag affected confirmed bookings for review without changing the reservations. Defer shortcuts for reusing previous groups.

Public links let viewers switch between anonymous plans such as **Group A** and **Group B** during a split. Exclude traveler names, private group labels, assignments and private booking data from the public response. Defer personalized sharing links.

Activities outside a split are for everyone. Use **Plan separately** even for a single visit with different attendees. During a split, new visits default to the selected traveler's group. Ordinary attendance follows group changes. Explicitly linked guests remain on the visit. Preserve reservation protections when attendance changes.

For existing visits offer **Start fresh** (default, leave visits with the others), **Keep shared** (one linked visit) and **Make a copy** (independent visits without copied bookings). Hide these choices when there are no affected visits. Show **Keep and link confirmed bookings** checked by default only when confirmed bookings exist and the selected action does not already keep everything shared.

Stays and journeys can have their own travelers even outside a split. Default to everyone or the selected traveler's group during a split. For a new stay, determine that group at the intended arrival time, falling back to the hotel’s check-in time and then 3 pm local time. Travelers can change the guest list independently of a split. Show each traveler's stays, missing nights, journeys and in-transit coverage in their itinerary. Only passengers on the leg covering the full overnight window qualify for automatic in-transit coverage.

**Current planning controls.** Open **Manage travelers** with the people button at the top right, on every tab. The selector also offers it. Add guests independently of a split. Undoing a split keeps any guests added with it.

Start a split from the toolbar or an existing timed visit. Open the card around the period to see the other plans. Select the names in it, or the pencil beside the switch, to edit who goes together, plan separately again or move the period. Moving the period carries each visit in it once, preserving offsets, durations and reservations. Parent activities and what is inside them stay together. Change the end with the date and time fields or the grid handle. Keep assigned visits inside the period or explicitly share them with everyone before moving them out.

When the last separate plan ends, keep all visits on the agenda by default. Travelers can explicitly return separate unbooked activities to the library after reviewing which visits and visit notes would be removed. Confirmed bookings, linked visits and alternatives stay scheduled. Earlier named plans remain readable. A plan without assigned travelers retains its old label in the private workspace.

## What to validate first

Create two trips. In one, save a suggestion, schedule it, move it across days by drag and keyboard, and edit a two-night stay. Reopen the trip and check that the plan survived. Confirm that a friend can read the shared itinerary on a phone, an invited editor can help, and a disabled link stops serving the itinerary. See the [contributor guide](../AGENTS.md#development) for the collaboration and split-planning checks.

## Backlog and open choices

Only what is still open. Take an item out when it is built. Building the live site's sign-in and database is step 4 of the [sharing plan](sharing.md#plan).

**Waiting for a decision**

- Show who is editing an activity, without locking it.
- Give a trip a cost total.
- Add a map beside the agenda, with numbered stops and grouping by area, hidden by default. The data source and provider are open.
- Add an overview of the whole trip with dates, destinations, overnight stays and major connections, from which travelers can jump to any day. How it looks is open.
- Make **Add transport**, **Plan separately** and **Select** easier to recognize while keeping text light. **Add transport** has the same icon as the Transport tab.
- Bring back a **Now** button in the agenda toolbar. It was removed for now.
- Add a welcome page for people who are signed out.

**Later**

- Imports with AI from pasted text, email files, PDFs and screenshots. Review data handling and verification first.
- Adding many activities at once. How it works is open.
- Notifications outside the app, such as for cancellation deadlines.
- Rooms within a stay, merging visits planned separately, reusing earlier groups for separate plans, and sharing links for one traveler.
