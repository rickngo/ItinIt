---
name: ItinIt
description: A compact desktop travel planner with warm navigation, a quiet calendar and clear editing feedback.
colors:
  action: "#006c64"
  action-dark: "#73d6c7"
  paper: "#ffffff"
  paper-dark: "#1c2025"
  canvas: "#faf7f1"
  canvas-dark: "#2a2623"
  ink: "#172938"
  ink-dark: "#eff4fa"
  grid: "#dfe5ea"
  grid-dark: "#3b424b"
typography:
  trip-title:
    fontFamily: 'Georgia, "Times New Roman", serif'
    fontSize: "1.5rem"
    lineHeight: 1.12
    letterSpacing: "-0.02em"
  body:
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "0.8125rem"
    lineHeight: 1.4
rounded:
  control: "8px"
  workspace: "13px"
spacing:
  sidebar: "12px"
  collection: "16px"
components:
  trip-header:
    backgroundColor: "{colors.canvas}"
    padding: "11px 15px"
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

Use **Harbor** for the agenda, event cards and density. Use **Postcard** for the trip header, navigation and left sidebar. The [desktop reference](docs/design/screenshots/agenda.png) shows how they fit together. The [reference guide](docs/design/README.md) records the working measurements and the places where the prototype falls short.

Make the schedule easy to read across days. A traveler comparing gaps should see the relative size and position of visits before noticing the controls. Keep the chrome quiet and use warmth in the trip title and navigation. Group related fields and show the impact of edits close to the action that applies them.

## Colors

Use warm ivory for the header and sidebar, white for the working surface, cool gray rules for the schedule and teal for actions and selection. Give categories distinct soft tints and a stronger edge. Preserve per-trip colors. Pair status colors with words or accessible marks, especially for bookings, unfilled nights and errors. Check the [dark agenda](docs/design/screenshots/agenda-dark.png) separately. Preserve contrast when colors are customized.

## Typography

Use Georgia or a similar installed serif for the brand, trip title and section headings. Use the system sans-serif for controls, tables, field labels and activity names. Keep times and numbers aligned. Lead with the activity name, then the exact time range. Treat text sizes in screenshots as starting points. Test zoom, long names and localized dates before locking the scale.

## Layout

Keep trip identity above the four tabs. Use the same navigation, save status and Legend on every tab. Start on Itinerary. Keep the sidebar on the left, the working surface in the center and contextual details on the right. Place the day count, Focus, Display and Grid / List at the right of the agenda toolbar. Use **Display** for grid zoom, planning hours and card style. On short screens, let the previews and fields scroll above the actions. Highlight the working date in the grid. Show fewer readable days when panels open. Preserve the working day, selection, scroll position and filter state. Avoid a dedicated destination row.

Let the user complete a common task without configuring the workspace. Use one-step creation for a saved name. Show optional details progressively. Keep the surrounding list or schedule available when editing. On narrow screens, keep actions reachable and give the current task room. The separate phone design is pending.

## Elevation & Depth

Use thin dividers and changes of surface color. Keep the grid flat. Reserve raised surfaces for temporary menus and pickers. Use a visible focus ring and distinct selected state in both themes. Limit motion to showing an interaction’s result and respect reduced motion.

## Shapes

Use gently rounded controls, compact rectangular event blocks and aligned rows. Preserve the calendar’s shared time axis. Never let a minimum card size hide another event or change its apparent start time.

## Components

The Phase 1 shell uses [shared tokens and fields](app/globals.css) and [workspace layout](app/workspace.css). The trip header and sidebar use the warm surface. The four section buttons use a teal underline for the current page. Sidebar buttons use a selected surface and pressed state. Keyboard focus uses a two-pixel ring. Disabled actions retain their labels.

Use one labeled creation action above search in each sidebar. Keep the plus beside each date for scheduling on that day. On the agenda, keep a booking mark even when card details are hidden. Use a warning mark when the original reservation differs from the plan. Keep unchanged reservations in neutral text.

Keep save status and Legend together. Show the storage destination after a successful save, identify pending edits, and expose failures with a way to recover. General and Expand have accessible names and visible hints on focus and hover.

For [separate plans](components/SplitEditor.tsx), keep the ordinary visit cards and time axis. Use a quiet tint and a compact header with names and the end time. Reserve the people icon for unusual attendance and show names in the private details pane. Keep the selected traveler’s name visible when travelers have identical schedules. Use anonymous group labels on shared links.

For [group edits](components/GroupEdits.tsx), keep Select quiet until requested. Show the count and relevant actions together on a teal-tinted strip. Keep booking marks visible alongside selection checks. Use the same pressed state on all segments of one itinerary item. The review holds the original booking, proposed schedule and conflicts above reachable actions. Keep [personal Undo and Redo](components/Recovery.tsx) beside save status across tabs. Provide the affected edit and shortcut on focus and hover.

At 730 CSS pixels and below, the sidebar opens in the space occupied by the calendar. Closing it returns to the working day. On desktop, the agenda takes the available width between the sidebar and the reserved editor column. Closing a changed visit, stay or journey pauses it. Reserve Cancel in the editor for discarding that draft.

## Do's and Don'ts

### Do

- **Do** distinguish a saved activity from a particular visit, and hotel policy from a scheduled arrival.
- **Do** put the subcategory icon immediately before the title and preserve a booking indicator in every card style.
- **Do** show draft, saving, saved and failed states accurately. Place a change summary and explicit action beside consequential edits.
- **Do** offer keyboard and touch alternatives to drag, resize and hover.
- **Do** compare real app screenshots with the archived examples, then run Impeccable on the implemented flows.

### Don't

- **Don't** display Saved for a pending edit or discard a draft on a row change.
- **Don't** require a category, priority, comparison, map or tutorial to make a simple plan.
- **Don't** copy fictional sample values, fixed day ranges or mock booking logic into production.
