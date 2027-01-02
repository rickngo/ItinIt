---
name: ItinIt
description: A compact desktop travel planner with a deep blue frame, a quiet calendar and clear editing feedback.
colors:
  action: "#255979"
  action-dark: "#95c9ea"
  paper: "#ffffff"
  paper-dark: "#14202b"
  canvas: "#f3f5f4"
  canvas-dark: "#1b2935"
  frame: "#173a52"
  frame-dark: "#0f2b3f"
  ink: "#142a3a"
  ink-dark: "#eff3f5"
  rosewood-action: "#8f3657"
  rosewood-action-dark: "#ffa6bb"
  rosewood-ink: "#402936"
  rosewood-ink-dark: "#f7e7e9"
  rosewood-paper: "#fffdf9"
  rosewood-paper-dark: "#251d28"
  rosewood-canvas: "#fcf3f1"
  rosewood-canvas-dark: "#332633"
  calm-action: "#17426d"
  calm-action-dark: "#bfdcf8"
  calm-ink: "#24211c"
  calm-ink-dark: "#f9f3e7"
  calm-paper: "#fdf8ec"
  calm-paper-dark: "#1c1b1a"
  calm-canvas: "#f4ecd9"
  calm-canvas-dark: "#292724"
typography:
  trip-title:
    fontFamily: 'Fraunces, Georgia, serif'
    fontSize: "2rem"
    lineHeight: 1.18
    letterSpacing: "-0.035em"
  rosewood-title:
    fontFamily: 'Newsreader, Georgia, serif'
    fontSize: "2rem"
    lineHeight: 1.18
  place:
    fontFamily: '"DM Sans", system-ui, sans-serif'
    fontSize: "0.875rem"
    lineHeight: 1.2
  rosewood-place:
    fontFamily: 'Newsreader, Georgia, serif'
    fontSize: "0.875rem"
    lineHeight: 1.2
  body:
    fontFamily: '"DM Sans", system-ui, sans-serif'
    fontSize: "0.8125rem"
    lineHeight: 1.4
  metadata:
    fontFamily: '"DM Sans", system-ui, sans-serif'
    fontSize: "0.75rem"
    lineHeight: 1.25
rounded:
  control: "8px"
  popup: "14px"
spacing:
  sidebar: "12px 14px"
  list: "16px"
components:
  trip-header:
    backgroundColor: "{colors.frame}"
    padding: "0 22px"
  planning-sidebar:
    backgroundColor: "{colors.canvas}"
    width: "14rem"
    padding: "{spacing.sidebar}"
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "7px 12px"
---

# Design System: ItinIt

## Overview

Four themes give the same itinerary distinct readings. Daybreak frames a white calendar in the swallow’s deep blue, with a sunrise print in the header and soft pastel blocks that show how long each stop takes. Rosewood pairs an engraved branch with open space and italic place names. Explorer uses teal accents, a compact plain header and DM Sans for headings and place names. Calm is the accessible theme, with a cream page, a plain header, blue accents and Lexend. All four keep the swallow mark, italic wordmark, controls and time axis. Themes differ only in colors, fonts and artwork. Sizes, corners, spacing, controls and hover behavior are the same in all four. The artwork is optional. Reserve the pagoda for Kyoto.

Make the schedule easy to read across days. A traveler comparing gaps should see the relative size and position of visits before noticing the controls. Keep the chrome quiet and use warmth in the trip title and navigation. Group related fields and show the impact of edits close to the action that applies them.

## Colors

Use a deep blue header and navigation around a white calendar and pale gray Library in Daybreak, plum and warm white in Rosewood, cream in Calm. Color the header and navigation with the frame tokens, and leave menus opened from them in the page’s own colors. Keep visit cards in light pastels and give every visit the same card treatment. Quick items are gray, with a dot in a circle, in every place that would show a category. Tint category icons from the traveler’s category colors, in one shade on every screen ([`--ag-icon`](components/ui/marks/CategoryColors.tsx)). Stay icons on the calendar are neutral. Toolbar icons are dark, and take the action color when pressed. Icons that add or plan something use the action color. Close buttons, drag handles and arrows that open something are gray, and trash in a header is red. Fill visits with a light tint in every theme. Respect the Outline style. Omit decorative side borders. Pair status colors with words or accessible marks, especially for bookings, unfilled nights and errors. Keep stay cards neutral and mark their status with an icon and a word. Check contrast in both light and dark modes with custom colors. In Calm, text has at least 7:1 contrast, or 4.5:1 when large, and the category colors differ in lightness as well as hue, so that color-blind people can tell them apart.

## Typography

Use local Fraunces for the wordmark, trip title, dates and headings in Daybreak. Use Newsreader for Rosewood headings. Set place and experience names in DM Sans in Daybreak and in the theme serif in Rosewood. Use DM Sans for controls, labels, times and compact entries. Calm uses Lexend for everything but the wordmark. Keep times and numbers aligned. Lead with the activity name, then the exact time range. Use eight text sizes in every theme: .6875, .75, .8125, .875, 1, 1.25, 1.5 and 2rem. Never write another size. Verify long names, localized dates and zoom.

## Layout

Design for full windows and for half a laptop screen. Use a rail with a short name under each icon from 1200 CSS pixels, and labeled top tabs in narrower windows. Decide from the window width alone, so navigation stays in place when panels open. In **Auto**, days keep close to one width and their number changes with the space. Give everything that has to fit text a size in rem, or in code times the [text scale](components/ui/hooks/useTextScale.ts), so that it grows with the browser’s text size. Use the same navigation, save status, Legend and traveler menu on every tab. Start on Itinerary. Keep the sidebar on the left, the working surface in the center and contextual details on the right. In the agenda toolbar, put what changes the plan on the left (Select, Add transport, Plan separately), whose plan it is in the middle, and what changes the view on the right (Focus, Grid / List). Controls that come and go sit at the free end of their group, so the others stay in place. **View settings**, just before the Grid / List switch, holds visible days, grid zoom, planning hours and card style. On short screens, let the previews and fields scroll above the actions. Underline the working date in the grid. Plans before the first planning hour also stand in the [Earlier row](components/agenda/days/EarlierRow.tsx), below Anytime. These rows always stay in sight. Together they take at most 40% of the calendar, and longer days scroll inside their row. The days make room for the Library. The details panel slides over the calendar, below the toolbar. A day it would cover moves into view, and the calendar returns when the panel closes. Preserve the working day, selection, scroll position and filter state. Show the first place and a count of additional areas under the date when space allows. The place opens a chronological day overview. Give today’s clock priority.

Let the user complete a common task without configuring the workspace. Use one-step creation for a saved name. Show optional details progressively. Keep the surrounding list or schedule available when editing. On narrow screens, keep actions reachable and give the current task room.

## Elevation & Depth

Use thin dividers and changes of surface color. Keep the grid flat. Reserve raised surfaces for menus, pickers and the details panel. Use a visible focus ring and distinct selected state in every theme. Limit motion to showing an interaction’s result and respect reduced motion. On the calendar, [a plan that was added, moved or changed by a friend](components/agenda/motion/PlanMotion.tsx) turns a stronger shade of its own color and fades back. In Calm it only gets a ring, so that its text keeps its contrast. What Undo, Redo or a failed save puts back glides there first. Never use another animation for the same thing. Controls that only show on hover in free time wait 0.1 seconds and then fade in quickly. Taps and the keyboard show them at once.

## Shapes

Use two corner sizes in every theme. Controls, cards, fields, hints and messages use `--radius` (8px). Dialogs, menus, pickers and other pop-ups use `--radius-popup` (14px). Never write another size, except on the traveler’s pill. [Avatars](components/ui/marks/Avatar.tsx), status dots and color dots are circles, and a surface that fills its container has square corners there. Messages float at the bottom of the page and never push the calendar down. A [part](components/ui/windows/Part.tsx) that can’t be shown says so in its own place, with **Try again**, and the rest keeps working. Preserve the calendar’s shared time axis. Never let a minimum card size hide another event or change its apparent start time.

## Components

Follow the [UI rules](AGENTS.md#ui-rules) on consistency, special cases and movement.

Use two control heights: 36px for buttons and fields, 32px in toolbars and rows. Toolbar icons share one button: the `tool` class, 32px with a 16px icon and no border, in a `tools` group with 4px gaps. Give a pressed one the selected background. Whose plan the page shows is the traveler’s name in a pill, without an arrow. Its hint says whose plan you see and that a click switches it. It is the only fully rounded button. It sits centered over the calendar, and the selection actions take its place while selecting. In a narrow toolbar they also take the place of the view tools. Every switch between a few settings, such as Grid / List, List / Cards, Timed / Anytime or Light / Dark, is a `toggle`: a darker track as tall as the controls beside it, with no border, and the chosen one raised on a soft shadow. Use it for new ones too. Fields people type in have a border with at least 3:1 contrast (`--field`). Buttons and toolbar menus use the lighter `--line`.

Build the panel of an activity, planned or not, from [lines](components/ui/windows/DetailLine.tsx) that save by themselves. Its [header](components/library/PanelHeader.tsx) holds the icon, the name with a pencil and close. The pencil turns the name into a field in the same place, and only something new starts with that field. Each line has three columns: a gray 16px icon at the left, the value in a box with the outline of a field, and one icon at the right for what can be done with the value, such as Directions. Nothing else goes inside the box. An empty line says what to add, such as “Add booking”. A missing region or subregion says so on its own, in gray, also [in lists](components/library/areaPrompt.ts). What something belongs to, such as its parent activity, comes first, so that the way back is always in the same place. The type of an activity or stay comes next. Its window shows [every type at once](components/library/TypePicker.tsx). One press chooses, and a press elsewhere closes the window. The Single / Parent toggle has the same edges and its icon outside as well. Pressing a box opens a small window with its fields right below it, over the other lines, so nothing moves. **Done**, Enter and a click elsewhere keep what was entered, and Escape puts it back. Under the lines come other actions, as an icon and words, and last, after a divider, the red removal. The footer of something new has Cancel and one main action, and nothing is saved before that. Afterwards every change saves by itself, and the footer says **Saved**, with **Add to itinerary** beside it for a saved activity. A check takes the place of the icon of the line that was just saved, then fades away. While the day and time window of something new is open first, its button is the main action.

Add anything new in [one small window](components/adding/WindowForm.tsx) where the plus was pressed, and in a sheet on the phone. Where something saved can be used, it starts with a **New activity** or **New stay** button, then the saved ones with their own search. The rarer choice, **Quick item** or **No stay needed this night**, is at the bottom. The fields are few: a name, the dates or times and the types as chips, or from and to for transport. Types that don’t fit [scroll in their own place](components/library/TypePicker.tsx), with a row cut off to show that there are more. **Add your own** is last and turns into a field. Below them are **More details** and one main button. An arrow at the top leads back. The window keeps one size on a day, and an error takes the place of the row at the bottom, so nothing moves. The type of a saved place to stay is shown but can’t be changed there. For the place of a stay right beside that night, an **Extend stay** / **Separate stay** toggle takes the place of the types, so nothing moves while a name is typed. Extending has no More details, because the stay has its own panel. Closing it with something entered pauses a draft. **Paste booking**, at the bottom of Add transport and Add stay, takes the place of the form in [the same window](components/adding/paste/PasteWindow.tsx), which then keeps one size through its steps: the reply, the bookings found, and one of them to change. Its main button has its own row at the bottom, and an error comes right above that, so the button stays in place. A found booking is a row with a checkbox, and what is missing stands under its name in the alert color. Closing it keeps what was pasted. **Import Google Maps list**, a button right after the plus of Activities and Saved places to stay, opens [a window](components/adding/mapList/ImportWindow.tsx) with the same steps and rows. A checkbox beside the list’s name chooses all of them.

A stay and [transport](components/transport/TransportLines.tsx) have the same panel. Transport has no pencil, because its places name it. [Several legs](components/transport/LegCards.tsx) are rows that open and close in place, in Add transport too: only what is below a row moves, the line above each row has a plus and says the wait or the gap after the leg before it, and an open leg has the trash at its bottom right. Several places to stay to compare are a list in the panel, and pressing one opens it in the same place with the way back as its first line. So are the options of an activity. In a list of [options](components/ui/fields/ChoiceList.tsx), the circle beside a name chooses it. A value that follows from others, such as the total time of transport, has no box. A window can also show what its change does, such as a night that becomes **In transit**. A dialog in [steps](components/trips/NewTrip.tsx) keeps its size and place, says “1 of 2” beside its close button, and has Back at the left of the footer. Confirm removals in [one dialog](components/ui/windows/RemoveDialog.tsx). **Remove** takes something out of the itinerary and **Delete** erases it from the library.

Right-clicking the itinerary or a row in the lists, or the menu key, opens [a menu at the pointer](components/ui/windows/ContextMenu.tsx) that looks like the traveler’s menu. Its rows have the words and icons used for the same action elsewhere, and the removal comes last, in red, after a divider.

Give an element a hint with `data-hint`, shown by [one shared hint](components/ui/windows/Hints.tsx). Every icon shows its label this way after the same short delay, including category icons and marks that aren’t buttons, unless its words stand beside it. The rows above the calendar’s hours have an icon alone: a bed for Stay, an open clock for Anytime and a sunrise for Earlier. A press on it [closes the row](components/agenda/days/FoldingRow.tsx) to one line a day, with the first name and, where more is hidden, a small down arrow that opens it again. Stay puts the night’s stay first. An icon with only an accessible name uses that name. Never use `title` or a custom hint. When a setting’s name needs explaining, put a small [question mark](components/ui/marks/HelpMark.tsx) after it with one sentence as its hint, instead of text on screen. A tap shows it too. Mark a booking with [one filled badge](components/ui/marks/BookingMark.tsx) at one size, for stays, activities and transport on every screen. It turns into a red warning when the plan no longer matches the reservation. Calendar cards show the badge without the word. Use one icon for one meaning: a calendar for planned, a calendar with a plus for adding to the itinerary, also for another visit and a pencil for editing. A person is a small circle with their photo, or their initial without one, always the same component. The traveler’s pill shows only the name. A parent activity keeps its own icon, and trips have a suitcase. Select is a pointer in a dashed square. [Two icons are our own](components/ui/marks/toolIcons.ts): a train with a plus for Add transport and a path that splits in two for Plan separately. Icons are 16px in buttons and rows, 14px in front of names on cards and in small links, and 18px in the rail and close buttons. Confirm a finished action with one short message at the bottom. It disappears by itself.

Use the [theme tokens](app/tokens.css) with the [shared fields](components/ui/fields/form.css) and [workspace layout](components/planner/workspace.css). Show the active tab with a soft fill. Use a short underline for the sidebar selection and a two-pixel ring for keyboard focus. Disabled actions retain their labels. A field with [a list of existing values](components/ui/fields/SuggestField.tsx) has a menu’s arrow and opens on all of them. **Appearance** in Profile changes the whole workspace on every device. **View settings** controls the agenda. **Legend** holds personal trip colors.

Use the [shared list header](components/ui/lists/ListHeading.tsx). A plus right after the title, on a 14% tint of the action color, adds to that list. The Library uses the same one (`add-button`). Its hint names the action. On every collection tab, search has its own row below the title, at one size. Beside it come three matching buttons, [Filter, Group and Sort](components/ui/lists/ListMenus.tsx), with column and layout tools at the right end. Each button has a fixed width, keeps its name and adds the choice once it differs from the usual one, such as “Sort: Category”. Expand all and Collapse all are inside Group. In Activities, **Select** sits in the list’s header above the icons, and each checkbox takes its icon’s place, so nothing moves. **Compare** does the same for saved places to stay, in place of the drag handles. In the Library, make the type menu the heading and put that plus opposite it. Search takes the full width and holds two icon buttons, **Filter** and **Sort**. Menus open in [one kind of pop-up](components/ui/lists/ViewMenu.tsx) over the list. [Filters](components/ui/lists/FilterMenu.tsx) have fields on the left and the choices of one field on the right. The window keeps one size, long lists scroll on the right, and a number beside a field and on the button counts what is chosen. The Library is always a list. Only the full pages switch between list and cards. Page titles carry no count. The [number in the list](components/ui/lists/ListCount.tsx) sits at the right end of the controls row and becomes “4 of 17” while searching or filtering. In the Library, the heart sits right above the calendar, and the pair is centered on the row. Without a heart, the calendar is centered alone. Hearts of several people overlap in one width. A row has a heart only when somebody is interested. Travelers add theirs in the panel or on the Activities page. Reveal the drag handle on hover or focus. Desktop keyboard order follows the visible buttons from left to right. Keep the plus beside each date for scheduling on that day. On the agenda, keep a booking mark even when card details are hidden. Use a warning mark when the original reservation differs from the plan.

With **Everyone** chosen, Stays and Transport show people as [overlapping circles](components/travelers/PeopleMarks.tsx) in neutral gray, up to four and then “+3”, with the names as their hint. Leave them out when it is everyone, except in a table. Their [table](components/ui/lists/DayTable.tsx) has a row for each stay or transport and a column for each day, and goes on below when the days don’t fit. The `toggle` for the layout stands left of the traveler’s name, so that the name stays in place.

Keep what belongs to the whole trip, such as Edit trip, Manage travelers and Share trip, at the top right of the header on every tab. **Send feedback** comes after them, before the traveler’s photo. Its icon [stays lit](components/feedback/LitFeedback.tsx) in front of any window that covers the header, and turns into a check once feedback is sent from there. In windows up to 800px wide it moves to the top right corner, above the window. Keep save status and Legend together. Show the storage destination after a successful save, identify pending edits, and expose failures with a way to recover. Icon-only Library actions have accessible names and visible hints on focus and hover.

Expand a shortened or hidden name in place on hover and keyboard focus. The name stays exactly where it is, and nothing around it moves. A name on a card opens into a small window over itself, using [the shared expansion](components/ui/marks/ExpandingNames.tsx). A day’s label opens [one window](components/agenda/days/DayPlaces.tsx) with every area of the day, and a click grows the same window into the day’s agenda. Never show two windows for one label, and keep its names and arrow in place while it grows. A card with a hidden title [grows upward](components/agenda/cards/ParentHeader.tsx) as one card. A stay for only some of the group shows a people icon and a number on the calendar, and the same window lists their names, also after a tap in the read-only overview. Expand only when something is left out. Use this instead of a separate hint or list wherever a name is cut short.

For [separate plans](components/travelers/SeparatePlansEditor.tsx), keep the ordinary visit cards and time axis. Put [a card](components/agenda/separatePlans/SeparatePlansCard.tsx) with a dashed outline around the period, like a parent activity’s but in neutral gray, because a color on the calendar says what kind of plan it is. Its left edge holds the icon for separate plans and the initials of everyone in the plan on screen. On the desktop grid it opens upward with the time and sideways with the others’ plans at the same hours, to read only, each with its own initials at the left. It opens to the left when the days on the right have no room, as on the last day, and switches like a phone when neither side has. The traveler’s own plans stay where they are, and a side without plans says **Nothing planned**. It moves and resizes like a parent activity: drag its left edge or the free time inside, open or closed, and everything in it comes along. A press on free time still adds a plan. Its resize line looks like every other card’s, and the words in free time stop above it. Only the card under the cursor shows its line. Where cards end together, also in a parent activity, the lowest part of the edge resizes the outer card and the part above it the one inside. On a phone, on shared links and in every list, one button for each plan switches between them in place: the chosen one dark, the others in a soft gray without an outline. They are not a `toggle`, because the plans must read as separate. The row stays inside the card: with three plans or more each button shows one name and “+1”, and the row scrolls when they don’t fit. On a phone, names that don’t fit become a menu with everyone’s name. On a day too narrow for the buttons beside it, that menu holds those too. [One window](components/travelers/EditPlans.tsx) changes them: the times, then a [grid](components/travelers/PlanGrid.tsx) with a row for each person and a column for each plan. The chosen cell is filled and checked, the others are empty. A line is kept free below it for what happens to a plan left without people, so that nothing moves. With **Everyone** chosen, each plan inside shows the initials of who goes, up to three marks and then “+4”. They sit at the top right, or at the bottom of a card too narrow for them beside the name, and only a card that is also too short leaves them out. Reserve the people icon for unusual attendance in one traveler’s itinerary. Use anonymous group labels on shared links.

Where the time zone changes, a thin neutral [line](components/agenda/days/ZoneLine.tsx) crosses the day at the end of the transport. The new zone, such as “Tokyo time”, is at the bottom right of that card. In a list, it stands in the middle of the line. Transport without times has no card, so there the line is at the start of the day and carries the name. On a date that shows twice, the hours before the landing or after the departure are gray, and nothing can be placed there.

The first and last day show [Add transport there and Add transport back](components/agenda/days/AddWay.tsx) in the first free time, on a soft fill with a close button. Use this only for what a new trip needs first.

For [group edits](components/selection/GroupEdits.tsx), keep Select quiet until requested. Show the count and relevant actions together in the free space of the toolbar, where other controls stay in place and dim. Outline selected agenda cards with the theme’s action color, following each card’s corners. Keep activity colors and booking marks visible, and give keyboard focus a separate outer ring. Use the same pressed state on all segments of one itinerary item. The review holds the original booking, proposed schedule and conflicts above reachable actions. Keep [personal Undo and Redo](components/planner/saving/Recovery.tsx) beside save status across tabs. Provide the affected edit and shortcut on focus and hover.

The [phone layout](#phones) applies at 600 CSS pixels and below, and on a touch screen up to 500px high, which is a phone on its side. Tablets and short windows on a computer keep the desktop layout. On desktop, the agenda takes the width beside the sidebar. Every side panel has the same width, whatever it edits or shows. Closing something new pauses it. Reserve Cancel in the editor for discarding that draft.

The [map](components/map/TripMap.tsx) has one quiet light and one dark style for every theme, and only our own pins and zoom buttons. A stop is a 28px circle with its number, in the color of its day. The same color is a dot beside the weekday. An Anytime activity has an outline and an icon, a stay is a rounded square with its icon in the text color, and a saved idea is smaller and pale. On the Activities page pins have category colors, filled when planned and outlined when not. An area is a see-through rectangle in the color of its day, with the smaller corner size and its number in the middle. **Edit on map** is a dialog with one map, a Pin and Area switch in its corner, and round handles on the corners of an area. Every name shows when there is room, stops first. Names that would cover each other are left out until a pin is pressed or hovered. Details open beside the map, or over it in a narrow window, and the map stays where it is.

### Phones

- **Header.** One row holds the trip’s name, which opens **My trips**, whose plan is shown, the **View** button and a **More** menu with every other action. In Whole trip and One day, the trip’s dates sit under it.
- **Sections.** Itinerary, Activities, Stays and Transport are tabs at the bottom. There is no sidebar.
- **Views.** Whole trip is a list, One day and Three days are the calendar. Three days show only the start of each visit.
- **Sheets.** Details, forms, settings and questions slide up from the bottom over a dimmed page, with the larger corners at the top. They cover at most 86% of the screen. Above them, Send feedback takes the place of More, or stands beside the sheet when the phone is held sideways.
- **Stays.** Each stay is one row with its dates, and nights that still need one are a row together. With Everyone chosen, the same rows can also be listed by night. Transport is always a list.
- **Touch.** Holding a plan lifts it. After it is let go, a handle shows at its top and bottom. On a tablet, holding something in the sidebar lifts it too, to drop it on the calendar. A swipe always scrolls. Buttons are 44px high where there is room, and never under 36px.
- **Held sideways.** The dates join the header’s row, the tabs stand at the left, and sheets slide in from the right at 380px wide. Everything else stays the same.
- **Next bar.** During the trip, one row above the tabs shows what comes next. It is the only bar that desktop doesn’t have.

## Do's and Don'ts

### Do

- **Do** distinguish a saved activity from a particular visit, and a place’s check-in hours from a scheduled arrival.
- **Do** put the subcategory icon immediately before the title and preserve a booking indicator in every card style.
- **Do** show draft, saving, saved and failed states accurately. Place a change summary and explicit action beside consequential edits.
- **Do** offer keyboard and touch alternatives to drag, resize and hover.
- **Do** mark where a dragged card will land with the `--selected` fill, the same for a day, a cell or a parent activity, with no added outline.

### Don't

- **Don't** display Saved for a pending edit or discard a draft on a row change.
- **Don't** require a category, priority, comparison, map or tutorial to make a simple plan.
- **Don't** copy fictional sample values, fixed day ranges or mock booking logic into production.
