# Test requirements

What must always work, and the cheapest kind of test that can prove it. Rick approved this list on December 23, 2026. When the app gains something that must keep working, add a line here with its test. When a test fails, its requirement says whether the test or the app is wrong.

## The kinds of test

| Kind | What it does | Folder |
|---|---|---|
| Rule | Calls the trip rules directly, without a screen | `tests/rules/` |
| Database | Checks who may read and change what, with the real migrations in PGlite | `tests/database/` |
| Page | Uses the real app in a simulated page (jsdom): forms, search, Undo, messages | `tests/page/` |
| Browser | Uses a real browser. Only for dragging, scrolling, size, position, the look, and what browsers do themselves | `tests/*.spec.ts` |
| Lint | Reads the code and the styles without running them | `eslint.config.mjs`, `stylelint.config.mjs` |

Every Monday, [Planted mistakes](../.github/workflows/mistakes.yml) changes the rules in `lib/model/` and `lib/planning/` in small ways, one at a time, and lists the changes that no rule test notices. It fails when they notice less than 90%. Add a test for a change that travelers would notice or that would save something else. Leave the harmless ones, without a list of them. GitHub runs it only once it is on `main`. Start it by hand on another branch, under Actions.

Choose the first kind in this table that can prove the requirement. A simulated page has no layout, no scrolling and no real dragging, and its pop-up windows are stand-ins.

## 1. Trips and their data

| | What must always work | Proved by |
|---|---|---|
| 1.1 | A trip that breaks a rule is refused: unknown references, plans outside the trip, duplicate IDs, impossible connections. | Rule |
| 1.2 | Trips saved by earlier versions still open. Nothing in them changes until somebody edits them, and tickets and quotes keep their dates. | Rule |
| 1.3 | Shortening or moving a trip never drops a plan silently. It is refused with a reason. | Rule |
| 1.4 | Saving one trip leaves every other trip as it was. | Database |
| 1.5 | A new trip needs a title, dates and a time zone. A known place fills in the zone. A place with several zones leaves it empty. Going back a step keeps everything typed. | Page |
| 1.6 | Finding places ignores accents and punctuation, puts well-known places first and tells same-named towns apart. | Rule |
| 1.7 | On beta, Use sample trip makes a new separate trip each time, with you, a friend and a separate plan in it. | Page |
| 1.8 | A trip that can’t be read never keeps the others from opening, or somebody from starting a new one. It is named, and not called deleted. | Page |
| 1.9 | A plan that breaks a rule is left out by its name, with what can still be read of it, and everything else stays. When the trip itself is wrong, no plan is blamed. | Rule |
| 1.10 | A trip with a damaged plan can only be read until somebody removes that plan. Only the plans they saw are removed. | Page |
| 1.11 | A trip that this browser or this version of the app is too old for is not called damaged. | Page |
| 1.12 | The app and the database have the same rules. What one takes, the other can save and open. | Database |
| 1.13 | Pressing anywhere in a date field opens the calendar, on desktop and phone. Every date field is the shared one. | Browser, lint |

## 2. Saving

| | What must always work | Proved by |
|---|---|---|
| 2.1 | Edits to different items both survive. Edits to the same item, or something it depends on, stop for review. | Rule |
| 2.2 | What the screen shows before the reply is what the server saves. | Rule |
| 2.3 | Saves go out one at a time, in order. When one fails, it and the edits built on it go back, and Retry is offered. | Page |
| 2.4 | Something new whose save fails comes back with everything typed, and a changed line offers Retry. Both leave a panel opened since then alone. | Page |
| 2.5 | Keep mine and Use theirs each keep the right version, and everything else the friend changed. | Page |
| 2.6 | A save with an outdated version is refused by the database, and the server merges and tries again. | Database |
| 2.7 | The page never says Saved while something is pending or failed. It says Offline in words, and warns before closing with unsaved work. | Page |
| 2.8 | Only the app’s own error messages reach the traveler, never a technical one. | Rule |
| 2.9 | A save reads one trip, only for its members, and neither a save nor switching sections loads everything again. | Database |
| 2.10 | A view preference that can’t be saved stays for the visit and can be retried. It never touches the trip. | Page |
| 2.11 | A crash stays in the part that broke. When a whole trip crashes, the others can still be opened, and a crash of the whole page offers Try again. | Page |
| 2.12 | Every failed change waits for Retry, whatever is changed after it, and closing the page warns until then. | Page |
| 2.13 | A save that arrived without its answer can be sent again. Nothing is added twice, and nobody is asked about their own change. | Rule, page |
| 2.14 | Opening, saving and a view link give up on a server that never answers, and offer to try again. | Page |
| 2.15 | Something typed in a trip that turns out to be damaged can still be copied, and no Retry is offered. | Page |
| 2.16 | Opening the app loads the plans of one trip only. Others load when they are opened, and a change by a friend loads only that change. | Page, database |

## 3. Scheduling

| | What must always work | Proved by |
|---|---|---|
| 3.1 | Saving an idea, giving it a day and a time and moving it again keeps every detail. Removing the visit keeps the idea. | Rule |
| 3.2 | A new visit lasts its usual duration, or one hour. Changing the usual duration leaves existing visits alone. | Rule |
| 3.3 | Moving keeps the length. Later plans never move by themselves. | Rule |
| 3.4 | A visit after midnight belongs to the evening before. | Rule |
| 3.5 | Moving a parent activity carries the visits inside. Untimed stops stay untimed. Deleting it keeps the visits. | Rule |
| 3.6 | Questions come in the right order: stays, attendance, bookings, parent activity, overlaps. Each overlap is asked once. | Rule |
| 3.7 | A booked plan that moves keeps its original reservation, also after a second move, and is marked as different. | Rule |
| 3.8 | Adding from a day’s plus, a gap, the Library or a full tab all end in the same visit, at the time clicked. | Page |
| 3.9 | Wrong input puts the cursor in the field at fault and keeps what was typed. | Page |
| 3.10 | The parent activity warning can be turned off, but never for bookings. | Page |
| 3.11 | Everything dragging can do, a form or the keyboard can do too. | Page |
| 3.12 | Options can stay undecided. Choosing one keeps the others. Removing a booked one asks first, and the last one left becomes an ordinary visit. | Page |
| 3.13 | An overlap is named before saving. Adjust time returns to the same draft, and Keep overlap marks both. | Page |
| 3.14 | Each option keeps its own confirmation while somebody looks at the others, and the calendar names the booked one. | Page |
| 3.15 | Typing another name for a visit leaves the saved idea alone. | Page |
| 3.16 | Any timed activity can become a parent, and go back with what is inside kept on the calendar or unplanned. Bookings and options always stay. | Rule, page |
| 3.17 | Adding transport in a gap suggests the places before and after it, and they can be changed. | Page |
| 3.18 | A quick item is in no list, and leaves nothing behind when it is deleted. Undo brings all of it back. Copies are separate, and Save as activity puts it in the lists. Dropped from the sidebar, it asks for a name, and a usual one brings its length. | Rule, page |
| 3.19 | A view link marks quick items. | Database |
| 3.20 | A pasted reply is read with chat text around it, other markup or a part cut off, and only values that can’t be right are left out. | Rule |
| 3.21 | Pasted bookings are added together, only after the review, and one Undo takes them back. Missing details, unknown time zones and what is already in the trip are marked. Connecting legs are shown together and become one transport item. | Page |
| 3.22 | Closing, going back or a failed save keeps what was pasted and the form behind it. | Page |
| 3.23 | The paste window’s main button stays in place, and closing it returns the focus to what opened it. | Browser |
| 3.24 | The right-click menu offers what the panel does, for one plan or all that are selected. Removing asks first. It never opens by touch or on a view link. | Page |
| 3.25 | The right-click menu opens at the pointer, stays on the screen, works by keyboard and gives the focus back. | Browser |
| 3.26 | Rows in the lists offer the same menu for the same thing. A saved activity or place in use can’t be deleted from it. Fields keep the browser’s own menu. | Page, browser |
| 3.27 | An Anytime item can be for some travelers: it is on their itineraries only, keeps its people on another day, and can be joined or left. Giving it a time asks before it is shared. A view link never says who goes. | Rule, database, page |

## 4. Drafts and panels

| | What must always work | Proved by |
|---|---|---|
| 4.1 | Closing something new pauses it, Resume brings it back, Cancel discards it. A panel in which nobody changed anything leaves no draft. | Page |
| 4.2 | Several drafts can wait at once, for the right traveler and tab, and survive a change of theme. | Page |
| 4.3 | Shared activity details save themselves. A failed field stays available when switching rows. | Page |
| 4.4 | Escape closes one thing at a time: a menu, the search, then the panel. Never the Library. | Page |
| 4.5 | Something that just closed no longer reacts to a press. | Page |
| 4.6 | A new activity or place to stay suggests a type from its name until one is picked. Nothing is saved before its button. | Rule, page |
| 4.7 | A panel says Saved only when everything is, and marks the line that was just saved. | Page |
| 4.8 | Enter on a name that matches nothing starts a new activity with that name. | Page |
| 4.9 | A subcategory somebody adds can be chosen everywhere in the trip, for its category only, and never exists twice. | Rule, page |
| 4.10 | However many types there are, the chosen one is in view and the button that saves stays in place. | Browser |

## 5. Undo and group changes

| | What must always work | Proved by |
|---|---|---|
| 5.1 | Undo and Redo restore exactly, in order, and only one’s own changes. | Rule |
| 5.2 | Undo stops when somebody else changed the same item. | Rule |
| 5.3 | Undo buttons and shortcuts work, text fields keep their own, a new edit clears Redo, and a blocked step can be skipped. | Page |
| 5.4 | Changing a selection counts each plan once, keeps relative times and happens completely or not at all. | Rule |
| 5.5 | Copies carry no bookings, references or seats. | Rule |
| 5.6 | Select, Shift-click and Cmd-click choose the right plans. Bookings, nights and overlaps are shown before applying. | Page |
| 5.7 | Editing activities together changes only the chosen fields. | Rule |
| 5.8 | History belongs to one trip, leaves out failed saves and starts empty after a reload. | Page |
| 5.9 | A friend’s edit to a selected plan during the review stops the whole change. | Page |

## 6. Clocks and transport

| | What must always work | Proved by |
|---|---|---|
| 6.1 | Only transport changes the calendar’s time zone, for its own passengers, from the arrival. When the transport there is missing, the transport that leaves next sets it for that day. | Rule |
| 6.2 | Adding, changing or removing transport never moves another plan to a different day or hour, except a booking whose zone was chosen by hand. | Rule |
| 6.3 | Clock changes, repeated hours and the date line give the right day, length and order. A time that doesn’t exist is refused. | Rule |
| 6.4 | Everyone’s calendar and the view link follow the owner, or the traveler chosen in View settings. | Rule |
| 6.5 | Transport without times keeps its day and can’t count as a night. Connections that can’t work are refused. | Rule |
| 6.6 | Editing one leg leaves the other legs, their confirmations and passengers alone. | Rule |
| 6.7 | Overnight transport is drawn on the right days. When it lands before it leaves, that date shows twice, plans keep the one they were put on, and the landing’s card ends at the landing. | Rule, browser |
| 6.8 | Transport shows the fields of its mode, suggests the next connection, and opens the leg and field that is wrong. Legs open and close in a list, one can go before the first or between two others, a gap in the route is marked, and each leg is saved when it is left. What can’t be saved stays with its message. | Page |
| 6.8a | An airport is found by its code, city or name, the large ones first, and gives its time zone. Other transport suggests it for its whole code. An arrival before the departure moves to the day it fits. | Rule, page |
| 6.9 | A time zone filled in late never replaces what somebody is typing. | Page |
| 6.10 | Giving times to a saved route schedules that same route once, without a second copy. | Rule |
| 6.11 | A line with the new time zone stands right below the transport that changes it, and only for its passengers. | Rule, page, browser |
| 6.12 | The first and last day suggest transport until that person has some there, however it was added, or closes it. | Page |
| 6.13 | With Everyone chosen, Transport shows all of it and who is on it, as a list or a table. | Page |

## 7. Stays

| | What must always work | Proved by |
|---|---|---|
| 7.1 | A Friday to Sunday stay covers two nights. Every night has the right status for each traveler. | Rule |
| 7.2 | In transit needs one leg over the whole midnight to 5 am window, on the departure clock. A flight that lands on or before the date it leaves has no such night. | Rule |
| 7.3 | Moving or resizing keeps the reservation’s original dates and names the nights left without a stay. | Rule |
| 7.4 | Nightly and total prices convert correctly, and an old quote is flagged after new dates. | Rule |
| 7.5 | Comparing places to stay can stay undecided. Choosing one keeps the others and never confirms a booking. | Page |
| 7.6 | Next uncovered night advances, wraps, skips nights that need nothing and disappears when all are covered. | Page |
| 7.6a | A saved place to stay fills in a new stay, which is added only by its button. A closed or failed window keeps what was entered. | Page |
| 7.6b | On a night beside a stay, its place extends that stay, and a switch makes a separate one. A booked stay asks first. | Page |
| 7.6c | With Everyone chosen, Stays shows who sleeps where and who has no stay, by night or by place, and remembers which. A stay or No stay needed from a gap is for those people only. | Rule, page |
| 7.7 | Two reservations at one place stay separate, and cancellation deadlines are flagged seven days ahead. | Rule |
| 7.8 | Saved places to stay keep a nightly price and cancellation policy before booking, show **Add price** / **Add policy** prompts when unscheduled, sort by price, pre-fill stays and comparisons independently, and edit cancellation separately from **Booking**. View links show neither. | Rule, database, page |

## 8. Travelers and separate plans

| | What must always work | Proved by |
|---|---|---|
| 8.1 | Everyone is in exactly one plan per period. Ending the last separate plan keeps its visits. | Rule |
| 8.2 | Start fresh, Keep shared and Make a copy each do what they say. Bookings are never copied. | Rule |
| 8.3 | Moving or resizing a period carries its visits once, and leaves other groups alone. An activity dragged out of it is shared with everyone only after asking. | Rule, browser |
| 8.4 | Attendance exceptions survive changes of members. No visit is left without anybody. A plan left without people goes away, and everyone gets what it held. | Rule, page |
| 8.5 | Deleting a traveler removes only their own plans and asks about bookings. The deleted person can’t return through an old save or Undo. | Rule |
| 8.6 | Same names are told apart with an initial, then a number. | Rule |
| 8.7 | Switching travelers shows their plans and clock, keeps the day and zoom, and never changes who is signed in. Everyone is read-only, and its cards show who goes. | Page, browser |
| 8.7a | A stay for some of the group shows how many, and opens their names by hover, keyboard or tap. The view link shows neither. | Page |
| 8.8 | Joining offers only free travelers. Decide later is remembered, and later visits don’t ask again. | Page |
| 8.8a | A new traveler is asked once who they go with in separate plans, however they joined. A failed save keeps the choice. | Rule, page |
| 8.8b | Adding transport that differs from the others’ makes separate plans from the first departure to the last landing, with connections kept together. They show the others’ transport, follow changes, and go with one Undo. The view link shows each group its own. | Rule, page |
| 8.9 | A trip with fewer than two travelers offers nobody to switch to. | Page |

## 9. Accounts and access

| | What must always work | Proved by |
|---|---|---|
| 9.1 | Only members can read or change a trip. A stranger, signed in or not, gets nothing. Every database function is checked. | Database |
| 9.2 | Only the owner can invite, remove people, manage links, link accounts and delete the trip. An editor can leave. | Database |
| 9.3 | The view link returns nothing private: names, notes, prices, bookings, ideas, undecided places to stay. | Database |
| 9.4 | Resetting or turning off a link stops the old one at once, for both kinds of link. | Database |
| 9.5 | Joining by link works once, and nobody can be added without joining. A removed person loses access at once, and so does the link they had. | Database |
| 9.6 | One account per traveler and one traveler per account, also when two people claim at once. | Database |
| 9.7 | Deleting an account passes on the chosen trips, deletes the rest, and stops if somebody joined or left meanwhile. | Database |
| 9.8 | Photos reach people on the same trips and nobody else. | Database |
| 9.9 | Change signals reach current members only, and hold no plans. | Database |
| 9.10 | Every database change applies in order, and a trip saved before each one still opens after the last. | Database |
| 9.11 | Signed out, no trips, missing trip, expired link and failed loading each explain themselves and offer a way on. | Page |
| 9.12 | The profile saves name and look together, also for the person’s other devices. A look shows at once, and closing without saving puts the old one back. A newer name from elsewhere is not overwritten. | Page |
| 9.13 | An ordinary save can’t add, remove or relink travelers around Manage travelers. | Database |
| 9.14 | Deleting a trip first names everyone who loses access. | Page |
| 9.15 | An invitation shows up by itself, on the empty page and during planning. | Page |
| 9.16 | A page runs only its own scripts and connects only to ItinIt and its database. | Browser |
| 9.17 | A refused sign-in is renewed once. One that has ended says so and keeps what was typed. | Page |
| 9.18 | One account can own at most 100 trips. | Database |
| 9.19 | Feedback says who sent it and when, whatever the page claims, names only a trip of that person, is kept once, and can’t be read through the app. | Database |
| 9.20 | Feedback takes a true picture of the page behind the form, which can be opened and removed. A window that was open stays open behind the form, with what was typed in it, and is in the picture. The icon for feedback stays within reach while a window is open, and never covers the window. What was typed survives closing the form and a failed send. | Browser |

## 10. Friends’ changes and offline

| | What must always work | Proved by |
|---|---|---|
| 10.1 | A friend’s change appears by itself, but waits while something is selected or edited. An open panel follows the plan. | Page |
| 10.2 | Losing access closes the trip and erases the offline copy. A draft stays readable first. | Page |
| 10.3 | The last trip opens without a connection, read-only. No trip or email is left in the page cache. | Browser |
| 10.4 | Signing out erases the copy. | Browser |
| 10.5 | After a lost signal or a failed load, the page catches up without a reload. | Page |
| 10.6 | A friend’s change never redraws the calendar under a drag. | Browser |
| 10.7 | What a friend added, moved or changed lights up, and nothing else does. | Rule, browser |
| 10.8 | Loading brings only the items and photos that are newer, once when returning to the tab, and once for changes that come close together. | Database, page |
| 10.9 | A save sends only what changed, and gives the same trip as the whole edit. | Rule, database, page |
| 10.10 | Many people saving different things in one trip at once all succeed. | Database |
| 10.11 | A change is saved next to others’ changes to different things, and not when it depends on what they changed. | Database |
| 10.12 | After a trip was deleted or is no longer shared, ItinIt names it, also when that happened without a connection. | Page |
| 10.13 | Another trip’s address opened without a connection says so, and never shows the last trip as if it were that one. | Page |
| 10.14 | The last view link opens without a connection, read-only. A link that has ended erases its copy. | Browser |

## 11. Finding and listing

| | What must always work | Proved by |
|---|---|---|
| 11.1 | Search, filters, sorting and grouping give the right rows. Missing values come last. Lists start sorted from A to Z. | Rule, page |
| 11.2 | Search and filters stay when switching tabs. A new activity stays visible even if it doesn’t match. | Page |
| 11.3 | Select all takes only what is shown. Closed groups and hidden rows are left out. | Page |
| 11.4 | Interest shows the right hearts and names, the same in the row and the panel. | Page |
| 11.5 | Columns, grouping and view choices are remembered. | Page |
| 11.6 | Two activities with the same name stay separate, and the plus schedules the one clicked. | Page |
| 11.7 | The line under a name shows its region and subregion, and nothing when both are empty. Activities, Stays and the panel say which of the two to add. | Page |
| 11.8 | Region lists every region, and Subregion only those of the chosen region. Another region clears a subregion that it doesn’t have. | Page |

## 12. The calendar on screen

| | What must always work | Proved by |
|---|---|---|
| 12.1 | Drag a visit to another day and time. Its top edge lands where the line showed. | Browser |
| 12.2 | Drag from the Library onto a time, onto Anytime (also closed), onto a Stay night and into a parent activity. A saved route lands once. | Browser |
| 12.3 | Resize a visit, a period and both ends of a stay. | Browser |
| 12.3a | Separate plans move by their edge or free time, open or closed, with what is inside. Own plans stay in sight, and a press on free time still adds for that side only. | Browser |
| 12.4 | Holding a drag at the edge scrolls, faster nearer the edge, at the same speed on a slow device, and stops afterwards. Escape puts everything back, also while resizing. | Rule, browser |
| 12.5 | Overlapping cards get side-by-side lanes, and gaps are found correctly. | Rule |
| 12.6 | Cards start and end on their time lines at every zoom, none covers another, and short gaps can be clicked. | Browser |
| 12.7 | A parent activity’s title tucks away, grows upward and returns (the Gion check). | Browser |
| 12.8 | Dates, stays and the time axis stay in sight while scrolling. | Browser |
| 12.9 | Opening a day, a stay or a visit scrolls only as far as needed, and closing goes back. | Browser |
| 12.10 | Early trains and late visits show in both views, even outside the planning hours. | Page |
| 12.10a | A closed Anytime or Stay row shows one line a day, with an arrow where there is more. Stay shows the night’s stay first. Both stay closed after a reload. | Page |
| 12.10b | The calendar opens at the planning hours at every zoom and scrolls up to the start of the day. Whenever planning hours or a plan extend past midnight, each day runs from that end hour (including Desktop List, while Phone Whole trip stays midnight to midnight); Day 1 keeps pre-cutoff plans on Day 1 and scrolls up to 12 AM. A row above the hours names each day’s earlier plans, including those shown under the evening before. | Rule, browser |
| 12.10c | A card or separate plans that began before the hours in view say what they are at the top of their visible part, and opening them moves nothing. | Browser |
| 12.10d | A day is named after its activities, else the stay, else where transport brings you. A day without a name still opens its plans. | Rule, browser |
| 12.11 | Now uses the destination’s time and never scrolls the calendar while planning. | Page |
| 12.12 | The day window follows its day and stays inside the screen. | Browser |
| 12.13 | Every one of several quick clicks on Next day counts. | Browser |
| 12.14 | A parent activity is as long as what it holds, so its edge can be dragged and free time starts below it. | Rule, browser |

## 12a. The map

Google is never asked in a test. A stand-in answers instead, and the browser tests cannot reach Google at all.

| | What must always work | Proved by |
|---|---|---|
| 12a.1 | The map is closed until somebody opens it, and nothing is asked of Google before. Its script and each position are asked for once. | Browser |
| 12a.2 | All, 1 day and 2 days show the right stops, numbered by time, each day in its own color. Saved ideas and the stay show too. | Rule, browser |
| 12a.3 | A pin opens the usual details, and the map doesn’t move. | Browser |
| 12a.4 | What has no pin is listed. Choosing a place there fills in and saves its address, and gives it a pin. Typing another address lets go of the place. | Rule, browser |
| 12a.4a | An address chosen in the details keeps the region and subregion somebody entered and fills in empty ones. When Google names others, a switch goes between both, and nothing moves when it appears. | Rule, browser |
| 12a.4b | The Address line says **Not on the map** when the map found nothing for it, and not before the map has looked, at a limit or after an error at Google. An error can be tried again. | Database, browser |
| 12a.5 | The Activities page shows on the map what search and filters leave. | Browser |
| 12a.6 | On a phone, One day shows that day’s stops and goes back to the calendar. | Browser |
| 12a.7 | Each request is counted before Google is asked, for everyone a month and a day and for each person a day, and searches apart from place lookups. A search asks only for the place’s ID, which keeps it free. At a limit the map says so and the plans keep working. | Database, browser |
| 12a.8 | A position is kept for 30 days at most, and only people on the trip can ask for it. | Database |
| 12a.9 | A neighborhood is an area and a whole city is neither. What is inside a parent activity has its number and a letter. | Rule, database, browser |
| 12a.10 | A pin or area set by hand, or pasted as coordinates, is saved with the activity and never looked up. Another place or address clears it. | Rule, browser |
| 12a.11 | A pin and the corners of an area can be moved by dragging and with the arrow keys. | Rule, browser |
| 12a.12 | A Google Takeout file is read in any language, as a zip or a single list, with its notes and exact places. Anything else in it is left out. | Rule |
| 12a.13 | The places of a list are added together as activities, food and places to stay, only after the review, and one Undo takes them back. What is already in the trip starts unticked. | Page |
| 12a.14 | Each place of a list is looked up once, also after closing the window. At a limit or without an answer it can still be added. | Database, page |
| 12a.15 | The import window’s main button stays in place, and closing it returns the focus to what opened it. | Browser |

## 13. Nothing jumps

| | What must always work | Proved by |
|---|---|---|
| 13.1 | Opening and closing panels, menus, filters, selection, Undo, saving and messages moves no other control. | Browser |
| 13.2 | At half screen, laptop and large sizes everything fits, days keep their width, menus stay inside the screen, Save is reachable and navigation changes only at 1200. | Browser |
| 13.3 | A drop, a save or reopening the sidebar leaves the calendar at the same day and time. | Browser |
| 13.4 | A moved plan lights up where it lands. After Undo or a failed save it glides back from where it was. With motion turned off on the device, neither happens. | Browser |

## 14. The look

| | What must always work | Proved by |
|---|---|---|
| 14.1 | Every theme, light and dark, keeps text and what is in fields readable. | Browser |
| 14.2 | Themes differ only in colors, fonts and artwork: the same sizes, corners and positions. | Browser |
| 14.3 | Only the allowed text sizes and corner sizes appear in the styles. | Lint |
| 14.4 | Every icon has a name, and shows it on hover and keyboard focus without moving anything. | Browser |
| 14.5 | Shortened names expand where they are. | Browser |
| 14.6 | The same thing looks the same everywhere: the Booked mark, toggles, category colors, written times, toolbar icons and panel width. | Browser |
| 14.7 | A new device starts in its own light or dark, and follows it until somebody chooses. | Page |
| 14.8 | Every screen and window on desktop and phone follows WCAG 2.2, levels A and AA: contrast, names, headings and the size of what can be clicked. | Browser |
| 14.9 | With larger text in the browser, hours get taller and days wider, and the hours and the menu names fit. | Browser |

## 15. The browser itself

| | What must always work | Proved by |
|---|---|---|
| 15.1 | Refresh, Back, Forward, a copied address and signing in return to the same trip and section. Back after a refresh doesn’t load the page again, never drops a form and passes over a deleted trip. | Browser |
| 15.2 | Keyboard focus follows the visual order, goes into a panel or dialog and comes back after it closes. | Browser |
| 15.3 | The view link opens without signing in, isn’t indexed, and other sites can’t show the app inside theirs. | Browser |
| 15.4 | A photo is cropped to the part shown, kept, and shown to friends. | Browser |
| 15.5 | A browser that can’t place a window beside its button opens it in the middle of the screen. | Browser |
| 15.6 | A link sent to somebody shows ItinIt’s picture and nothing about the trip. | Browser |
| 15.7 | A wrong address says so and leads back to the trips. | Browser |
| 15.8 | Each page starts with only the code it needs. The planner’s pages and windows open without loading more, and say so when their code didn’t load. | Browser |
| 15.9 | A click or a drag in a large trip redraws only the days that change, and days far off screen aren’t drawn. | Browser |

## 16. Whole trips

| | What must always work | Proved by |
|---|---|---|
| 16.1 | Create two trips, save an idea, schedule it, move it by drag and keyboard, edit a two-night stay, reload, and find it all there. | Browser |
| 16.2 | Two people edit the same trip in two browsers, clash, and both keep their work. | Browser |
| 16.3 | An owner shares, a friend joins by link and picks a traveler, a visitor reads the view link, and the owner turns it off. | Browser |
| 16.4 | Plan separately, see each side, open the others’ plan beside your own without anything moving, end it. On the last day the others’ plans open to the left. With more plans than fit, the names scroll inside the card. | Browser |
| 16.5 | A flight abroad with a connection and an overnight leg. | Browser |
| 16.6 | A large two-week trip for six people opens and stays usable. | Browser |
| 16.7 | On a phone: move a visit with its fields and edit a stay. | Browser |
| 16.8 | On a phone: the whole trip opens first, each view keeps the day, and the device remembers the view. | Browser |
| 16.9 | By touch: a swipe only scrolls. Holding a plan moves it to another time or day, its edges change when it starts and ends, and Undo puts it back. | Browser |
| 16.10 | What comes next shows only during the trip, with the way there, the rest of today and tonight’s stay. | Browser and rule |
| 16.11 | A phone on its side keeps the phone layout, the view and the day. A tablet and a short window on a computer get the desktop one. | Browser |
| 16.12 | On a phone: separate plans switch between the groups in every view, and closing them brings your own plan back. Names that don’t fit become a menu. | Browser |
| 16.13 | On a phone: list buttons hold their icons at every width, also with a filter on, and nothing moves. | Browser |
| 16.14 | On a phone: a tap beside an open menu or small window only closes it. | Browser |

## 17. The documents

| | What must always work | Proved by |
|---|---|---|
| 17.1 | Links between the documents and to the code lead somewhere, and the guide names only what the app shows. | Rule |

## Not tested on purpose

| What | Why |
|---|---|
| The exact place of small decorations, such as the “1h” at the left of a gap, the centered traveler name or how hearts overlap | A test for them fails whenever the design changes, even for the better. A few of those places were chosen on purpose and are listed in [DESIGN.md](../DESIGN.md). Areas 13 and 14 still check that nothing jumps and the same thing looks the same. |
| The same look on many separate screens, themes and widths | One sweep over all themes and one over four widths cover them. |
| The same rule twice, once directly and once through a browser | The direct check is enough. One whole trip shows that the screen uses the rule. |
| Hover hints and icon names one button at a time | One sweep checks every icon. |
| Selecting several plans by touch | It uses the same rules as on desktop. |
| Exact wording of messages | Tests look for the fact a message must give, such as the name of the overlapping visit. |
