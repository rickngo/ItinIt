---
name: ItinIt
description: A compact desktop travel planner with warm navigation, a quiet calendar and clear editing feedback.
---
<!-- SEED: established with the user before implementation; re-run $impeccable document once there's code to capture the actual tokens and components. -->

# Design System: ItinIt

## Overview

Use **Harbor** for the agenda, event cards and density. Use **Postcard** for the trip header, navigation and left sidebar. The [desktop reference](docs/design/screenshots/agenda.png) shows how they fit together. The [reference guide](docs/design/README.md) records the working measurements and the places where the prototype falls short.

Make the schedule easy to read across days. A traveler comparing gaps should see the relative size and position of visits before noticing the controls. Keep the chrome quiet and use warmth in the trip title and navigation. Group related fields and show the impact of edits close to the action that applies them.

## Colors

Use warm ivory for the header and sidebar, white for the working surface, cool gray rules for the schedule and teal for actions and selection. Give categories distinct soft tints and a stronger edge. Preserve per-trip colors. Pair status colors with words or accessible marks, especially for bookings, unfilled nights and errors. Check the [dark agenda](docs/design/screenshots/agenda-dark.png) separately. Preserve contrast when colors are customized.

## Typography

Use Georgia or a similar installed serif for the brand, trip title and section headings. Use the system sans-serif for controls, tables, field labels and activity names. Keep times and numbers aligned. Lead with the activity name, then the exact time range. Treat text sizes in screenshots as starting points. Test zoom, long names and localized dates before locking the scale.

## Layout

Keep trip identity above the four tabs. Use the same navigation, save status and Legend on every tab. Start on Itinerary. Keep the sidebar on the left, the working surface in the center and contextual details on the right. Position Grid / List on the right of the agenda toolbar. Show fewer readable days when panels open. Preserve the working day, selection, scroll position and filter state. Avoid a dedicated destination row.

Let the user complete a common task without configuring the workspace. Use one-step creation for a saved name. Show optional details progressively. Keep the surrounding list or schedule available when editing. On narrow screens, keep actions reachable and give the current task room. The separate phone design is pending.

## Elevation & Depth

Use thin dividers and changes of surface color. Keep the grid flat. Reserve raised surfaces for temporary menus and pickers. Use a visible focus ring and distinct selected state in both themes. Limit motion to showing an interaction’s result and respect reduced motion.

## Shapes

Use gently rounded controls, compact rectangular event blocks and aligned rows. Preserve the calendar’s shared time axis. Never let a minimum card size hide another event or change its apparent start time.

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
