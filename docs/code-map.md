# Code map

Where things are and which way they depend on each other. The [README](../README.md) covers running and checking the app.

```
app/          pages, the API route that saves, and the global styles
components/   what a traveler sees, one folder per part of the planner
lib/          trip rules, without any screens
supabase/     database migrations
tests/        automated tests, one folder per kind (see test-requirements.md)
```

Pages use components, and components use `lib`. Nothing in `lib` may import a component. The linter checks this, rejects imports that go in circles and keeps code and style files under 500 lines. It also limits the length, branches and inputs of a function, and refuses comments, repeated code and the words that the [glossary](../GLOSSARY.md) retired. Rules that no plugin offers are in [lint/rules.mjs](../lint/rules.mjs). One of them counts what a part takes out of the groups it is given.

## Trip rules

| Where | What |
| --- | --- |
| [lib/model](../lib/model/index.ts) | The shape of a trip and everything read from it: `schema`, `ids` with a type for each kind of ID, `access` for accounts and who may do what, `validate`, `decode` for checking a trip that arrives from outside, `agenda` for what the agenda shows, a file for each kind of item, `time`, `clock` for the time zone of each day, `days` for the days of the calendar, `dates`, `people` and `transport` |
| [lib/planning](../lib/planning/index.ts) | Every change to a trip. Each function takes a trip and returns the changed one, through `changing`, which copies and checks the trip, or `changingTravel`, which also moves the clock and separate plans along. `merging` combines edits by several people, `mergeConflicts` decides which of them need a review, `history` is behind Undo, and `salvage` finds the plans that are damaged |
| [lib/problems.ts](../lib/problems.ts) | The one place that every unexpected error goes through |
| [lib/editQuestions.ts](../lib/editQuestions.ts) | What to ask before an edit is saved, such as moving a booked visit |
| [lib/address.ts](../lib/address.ts) | The address of each trip and section, and where to return after signing in |
| [lib/cloud](../lib/cloud/index.ts) | Calls to Supabase, a file each for accounts, trips, sharing, interest and live signals. Every answer is checked before the app uses it |
| [lib/storage.ts](../lib/storage.ts) | Reading and keeping things on the device |
| [lib/map](../lib/map/google.ts) | Asking Google for places and positions, for `/api/map`. Only the server uses it, apart from `schema` and `key` |
| [lib/mapLists](../lib/mapLists/readLists.ts) | Reading the lists in a Google Takeout file, and which type a place on Google’s map becomes |
| [lib/suggestedPlaces.ts](../lib/suggestedPlaces.ts) | What `/api/places` suggests: towns from `places`, airports from `findAirports`, or both. Only the server loads these lists |

Import from `@/lib/model` and `@/lib/planning`, not from the files inside them. A lint checks it. Only `lib/address.ts` takes `asId` from its own file, because the sign-in page needs it and would otherwise load the whole model.

A new saved field touches more than the model. Also check `lib/cloud`, the API routes and the migrations, and decide whether a view link may show it. What only one person sees, such as view settings, never goes into the trip.

## Components

The build runs [React Compiler](https://react.dev/learn/react-compiler), which redraws only what changed. The linter refuses code it can't handle, such as `try` with `finally`. In a component or hook, use [attempt](../components/ui/attempt.ts). Work that outlives a click, such as the save queue, goes in a plain file, where the normal `try` works.

| Folder | What |
| --- | --- |
| [planner](../components/planner/Planner.tsx) | The screen around everything. `usePlanner` puts together a hook each for the open trip, the screen, saving, the panels, adding, and what may interrupt. Each part takes only the groups it needs |
| [agenda](../components/agenda/Agenda.tsx) | The calendar and the list. `useAgenda` puts together its layout, dragging, resizing and scrolling |
| [phone](../components/phone/PhoneHeader.tsx) | The phone’s header, menu, date strip, next bar and sheets. The phone’s calendar and list are in agenda |
| [library](../components/library/Sidebar.tsx) | Saved activities and places to stay, in the sidebar and in full, with their panels |
| [adding](../components/adding/WindowForm.tsx) | The small windows behind every plus: activities, stays, saved places to stay and transport. `paste` reads bookings from an AI’s reply, in the format of [lib/bookingFormat.ts](../lib/bookingFormat.ts), and `mapList` imports a Google Maps list. The suggested types are in [lib/suggestedType.ts](../lib/suggestedType.ts) |
| [visits](../components/visits/VisitLines.tsx) | The details of a visit or idea, a line each, and the small windows that change them |
| [stays](../components/stays/StayLines.tsx) | Places to stay and nights |
| [transport](../components/transport/TransportLines.tsx) | Transport and its legs |
| [travelers](../components/travelers/Travelers.tsx) | People, and separate plans |
| [map](../components/map/TripMap.tsx) | The map beside the calendar and on the Activities page, and the places suggested while typing. `pins` decides what is on it, `arrange` keeps pins and names apart, and only `TripMap` and the hooks beside it know Google |
| [selection](../components/selection/GroupEdits.tsx) | Changing several things at once |
| [feedback](../components/feedback/SendFeedback.tsx) | Reporting a problem or an idea, with a picture of the page |
| [trips](../components/trips/Welcome.tsx) | Accounts and Profile, creating and sharing trips, the view link, the offline page and trips that can’t be opened |
| [ui](../components/ui/windows/Dialog.tsx) | Small shared pieces. Look here before writing a new one. Every wait goes through [timers.ts](../components/ui/timers.ts). [PressArea](../components/ui/PressArea.ts) is a large area to click that only repeats what a button inside it or a key does |

The three largest folders are grouped:

| Folder | What |
| --- | --- |
| planner/panels | The side panels. `DraftPanel` is for something new, and `ItemPanel` for something saved |
| planner/drafts | Unfinished forms that wait to be resumed |
| planner/dialogs | The questions and windows in front of the page |
| planner/removals | The question before a plan or something saved is removed, from its panel or its menu |
| planner/saving | Sending edits, showing friends' changes, and Undo |
| planner/header | The trip's header, its messages and the traveler's pill |
| planner/layout | Tabs, sidebar, widths and theme |
| agenda/days | The day columns, with their heads, free time, stays and places |
| agenda/cards | The cards of visits and parent activities |
| agenda/controls | The toolbar, the date in view and View settings |
| agenda/dragging | Moving and resizing by mouse, finger and keyboard |
| agenda/menu | The right-click menu of plans and free time |
| agenda/motion | Showing which plans moved or changed |
| agenda/scrolling | Which day and hour are in view |
| agenda/separatePlans | Separate plans on the calendar |
| ui/hooks | Listening for keys and presses, measuring, loading, and what is kept on the device |
| ui/windows | Dialogs, small windows, right-click menus, removals and hints |
| ui/fields | Fields with suggestions, places, people, time zones and dates |
| ui/lists | Headings, filters, sorting and menus of lists |
| ui/marks | Icons, colors, booking badges, avatars and links |

A large form or screen has one hook that holds its state, such as `useStayForm`. Its sections receive what the hook returns as one property.

The larger forms keep their steps in a file without a screen, such as [visitDraft](../components/visits/visitDraft.ts) and [separatePlansDraft](../components/travelers/separatePlansDraft.ts), so that rule tests can check them.

## What loads when

- `/` is the sign-in page. It loads the planner only for someone who has an account or an invitation.
- `/signed-in` is the same address with the planner included. [next.config.ts](../next.config.ts) shows it to a device with the cookie from [signedIn.ts](../lib/cloud/signedIn.ts), which holds only that somebody was signed in.
- [parts.tsx](../components/planner/parts.tsx) lists the panels and windows that load right after the planner appears. Make a new large one with [later](../components/ui/later.tsx) and add it there.

## What redraws

A click must redraw only what it changes, also in a trip of 60 days. Days and rows are memoized, so pass them nothing that is new each time. React Compiler skips a hook that calls no other hook, so that one needs `"use memo"`. [dayMemo](../components/agenda/days/dayMemo.ts) compares what the calendar gives each day, [useSteady](../components/ui/hooks/useSteady.ts) keeps handlers for events, and [useFar](../components/ui/hooks/useFar.ts) lets the browser skip what is far off screen.

## How an edit is saved

1. A component calls a function in `lib/planning` and passes the changed trip to [useTripSaves](../components/planner/saving/useTripSaves.ts), which asks any questions first.
2. The change shows at once and joins [the save queue](../components/planner/saving/saveQueue.ts).
3. The app sends [only what changed](../lib/planning/changes.ts). [The API route](../app/api/trips/saveTrip.ts) passes it to the database, which checks access and the rules and writes only that. When others changed something it depends on, the answer holds their changes. The app [merges both](../lib/planning/merging.ts) and sends the result.
4. If the save fails, the change is taken back, with the waiting changes that build on it. The others are still saved. A form returns, and a line or a drag offers Retry in a message.

## Styles

Every style name has one home file, beside the part of the app it belongs to, also for how it looks on a phone or inside something else. A selector belongs to the last name in it, so `.activity-panel .icon` is in [marks.css](../components/ui/marks/marks.css) with `.icon`. When two parts share a look, give both elements the same name, as with `.sheet`. The linter checks this, and that a more specific rule comes after a less specific one.

[globals.css](../app/globals.css) imports every file in one list, because between equal rules the later one wins. Add a new file there. A component never imports a style itself, because the build then splits the list and pages load the pieces in different orders. Colors, corner sizes and text sizes come from [tokens.css](../app/tokens.css), which the linter checks.
