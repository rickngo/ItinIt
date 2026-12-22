# Desktop design references

Start with [the implementation guide](../implementation.md). The [brief](../first-release.md) governs behavior and the [design guide](../../DESIGN.md) governs appearance. Use the archives to compare interactions and composition. The existing app remains the baseline for persistence, permissions, time zones, group planning and accessible controls.

## Explorer desktop study

Read the [pre-implementation comparison](explorer-audit.md) for existing capabilities, gaps in the study and the next review scenarios.

Open [Explorer V2](prototypes/explorer.html) locally with its adjacent CSS, JavaScript and repository fonts. Try scheduling an activity, choosing another hotel and editing a journey, then return to Itinerary. Switch between Daybreak and Explorer in the header. Both use separator lines in the Library. The theme stays in this browser when storage is available. Sample trip edits reset on reload. The short Kyoto sample has two booked nights, one gap and two planned nights. Switch trips from the trip title or open [Japan in Spring](prototypes/explorer.html#japan-stays) for 14 days and 13 nights. Open either half of the Kyoto stay, then fill April 14 with Namba Terrace. The [Activities list](prototypes/explorer.html#japan-activities) stacks subregions and subcategories under their parent values. Journey and booking flows are simplified. Try the [grouped Activities view](prototypes/explorer.html#japan-region-activities) and collapse a region using its heading. The [earlier comparison](prototypes/workspace.html) keeps the original navigation and style alternatives available. These studies are separate from the beta.

### Six-traveler calendar study

Open [Singapore & Japan](prototypes/explorer.html#group) or select it from the trip title. The third fixture adds a two-week group example. Open [Transport](prototypes/explorer.html#group-transport) to compare departure times and the overnight arrival. Open [Accommodation](prototypes/explorer.html#group-stays) to find the uncovered night and compare saved hotel statuses. Check the Apr 6 flight, choose among the Tokyo hotels, switch between Mia and Kai on Apr 8, and confirm the lunch stays shared. Try adding an idea to Anytime, assigning a time, switching to List, using Focus and adjusting cards in View. Kyoto in Spring illustrates a single saved region without grouping controls. Switching samples keeps edits in memory until reload.

The overnight flight and separate morning plans are fixed examples. Attendance editing, general time-zone conversion and full comparison and recovery behavior remain with the application. The audit describes the earlier prototype before this calendar study.

## Phase 7 appearance

Compare the same Kyoto trip at 1280 × 800 in [Daybreak](screenshots/daybreak.png) and [Rosewood](screenshots/rosewood.png). These Chrome captures of the implemented themes supersede the older header, event edges and palette below. Open [Appearance](screenshots/appearance.png) during a visit edit, switch themes, then change color mode. Compare [Daybreak in dark mode](screenshots/daybreak-dark.png) and [Rosewood in dark mode](screenshots/rosewood-dark.png). Check that the place, time, booking status and draft stay intact.

## Interactive references

Open the HTML files locally in a modern browser. Keep [icons.js](prototypes/icons.js) in the same folder. The prototypes use fictional data, require no credentials and reset on reload. The files live outside the application and public assets. The offline wrapper supplies a local [Lucide](prototypes/LUCIDE-LICENSE.txt) icon subset and title hints.

1. [Integrated desktop prototype](prototypes/activity-review.html) opens to Activities for editing review. Select Itinerary for the intended landing surface. Use the top tabs for the hotel and transport editors. It shows the most recent General menu and entry workflows.
2. [Hotel alternatives](prototypes/compare-stays.html) is authoritative only for the side-by-side comparison interaction. Select a Kyoto option, inspect the change in coverage and undo. Its older city labels, fixed totals and other tabs are superseded.

The Phase 3.5 interaction reference is the approved local `kyoto-travelers.html` prototype. Its name chips, existing-visit choices, booking default, subtle interval and other-plan preview guide the real agenda. The application uses the trip’s actual dates and times and preserves the existing grid scale. The reference is separate from the application and public assets.

## Earlier workflow references

Captured in desktop Chrome at 1440 × 900 CSS pixels, including content below the fold. These are reference images, not passing regression tests.

| Reference | What to compare |
| --- | --- |
| [Agenda](screenshots/agenda.png) and [dark appearance](screenshots/agenda-dark.png) | Agenda density and exact ranges. Use the Phase 7 references above for visual styling. |
| [Card styles](screenshots/card-styles.png) | Live example before applying a personal preference. Add the agreed Custom option. |
| [Activities](screenshots/activities.png) | Compare rows while editing Tea ceremony. Preserve the selected row and default duration explanation. |
| [Booking warning](screenshots/booking-warning.png) | Edit the Apr 12 Tea ceremony, change the day to Apr 13 and try to save. Show both plan and reservation. |
| [Hotel edit](screenshots/stay-edit.png) | Shorten Kamo House by one night. Explain the uncovered night and flag unchanged pricing. |
| [Hotel comparison](screenshots/comparison.png) | Compare three options beneath one date range. Selecting a hotel leaves it Planned. |
| [Journey](screenshots/connection.png) | Change the first arrival to 09:50. Check the resulting 10-minute connection and reachable save action. |

## Working values from the prototypes

Use these as starting values in Phase 1. Consolidate the small differences between the Activities and agenda samples into shared styles. Confirm the rendered result before treating measurements as final.

| Role | Light | Dark |
| --- | --- | --- |
| Main surface | `#FFFFFF` | `#1C2025` |
| Header and left panel | `#FAF7F1` | `#2A2623` |
| Calendar ink | `#172938` | `#EFF4FA` |
| Calendar secondary text | `#536573` | `#B4C0CB` |
| Grid line | `#DFE5EA` | `#3B424B` |
| Action and focus | `#006C64` | `#73D6C7` |

- The sample uses a 24 px trip title, 19–25 px headings, 13 px body, 12 px labels and 15–17 px icons. Allow text scaling. Retain clear click targets around small icons.
- Start with 8 px control corners, 7–8 px gaps, 12–18 px panel padding and thin separators. The compass is a reference mark. The final logo is open.
- The left panel starts near 224 px. The app now gives every side panel one width, which replaces the separate activity and booking widths in these studies. Adapt to content and test keyboard navigation at laptop height.
- The sample uses 53 px per hour, four days and a 12% category tint. Production Auto should aim for roughly five readable days when space permits. Offer independent vertical zoom.

## Prototype limitations to test explicitly

These were observed in the interactive mockups. They are acceptance cases for the implementation, not findings about the existing app.

| Reproduction | Required result |
| --- | --- |
| Start writing visit notes, select another activity and return. | Restore the draft or ask before discarding. Shared notes and visit notes stay separate. |
| Save a café at the same time as a booked tea ceremony. | Warn, allow the intentional overlap and keep both cards reachable. |
| Schedule a train from 07:00 to 09:00. | Show it in Grid and List. Expand the visible day for early, late and cross-midnight plans. |
| Edit checkout while the header says Saved. Switch tabs and return. | Distinguish pending changes from confirmed saves. Keep the draft and show affected nights. |
| Move a four-night stay to its previous checkout date. | Preserve four nights when moving. Clearly separate a move from resizing one end. |
| Preview a backup for a booked hotel. | Never erase the original booking or its reference. Preserve each option and require an explicit change of plan. |
| Change two arrival times or create an impossible connection. | Identify each leg in the summary. Keep the error visible when another row is selected. Save and recovery must be easy to reach at 1280 × 800. |

Test real keyboard and touch alternatives, draft recovery, storage, sharing and concurrency in the app. Prototype local arrays, HTML string rendering and fixed timezone examples are disposable.
