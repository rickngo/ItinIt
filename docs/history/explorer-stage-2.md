# Explorer Stage 2 review

Calendar and the desktop Library follow the [group study](../design/prototypes/explorer.html#group). The [Stage 1](explorer-stage-1.md) minimum stays at 176 CSS px in Auto. The app retains its local dates, proportional time scale, booking information, existing edit panels and personal preferences. The prototype uses different example reservations and a simplified clock. No trip schema, planning operation, public link or permission changes were needed.

The Library starts on Activities and remembers the selected type. All types searches activities, hotels and journeys together. Dated Anytime rows open individual visits. The separate repeat action creates a fresh visit. Everyone is a temporary read-only overview. It keeps the previous personal itinerary available on Escape and does not create a traveler profile.

## Measured in Chrome

Full days in Auto matched Stage 1 in both fictional trips. The editor column uses Kai’s booked Art lab visit. Horizontal offsets and day widths are for Kai with the Library open. The phone shows the agenda with the drawer closed.

| Viewport | Open | Closed | With editor | Day width | Scroll left |
| --- | --- | --- | --- | --- | --- |
| 1440 × 900 | 5 | 5 | 4 | 215.4 px | 646 px |
| 1280 × 800 | 5 | 5 | 3 | 186.8 px | 560 px |
| 1162 × 640 | 5 | 5 | 3 | 176 px | 528 px |
| 1024 × 640 | 4 | 5 | 2 | 185.5 px | 557 px |
| 800 × 640 | 3 | 4 | Full width | 176 px | 528 px |
| 390 × 844 | Drawer | 1 | Full width | 332 px | 996 px |

Singapore & Japan opened on April 8 for the comparison, with 402 px of vertical scroll. Kyoto started on April 5 with both offsets at zero. Everyone showed both morning plans. Kai, Leo and Sam saw Art lab. Mia, Ava and Noor saw Ueno Park. All six saw lunch together and Imperial gardens.

## Review and fixes

The requested Stage 2 Impeccable critique used two independent reviewers with automatic hooks off. It covered only the new Calendar and Library work. The pre-fix score was 28/40. Verification used the original reproductions in Chrome.

| Finding | Verified result |
| --- | --- |
| Dated visit could be duplicated accidentally | Enter on the row reopens its notes. The distinct repeat icon shows “Add another visit” on keyboard focus and opens a blank visit. |
| Everyone range after resizing | Switching from 800 to 1280 px and selecting Everyone shows April 8–12. Both edges align within one pixel. |
| Escape closed the Library | Escape dismisses the New menu and returns focus to its button. |
| Day selector clipped | Auto fits beside the editor. The 800 px capture shows the complete “3 days” label. |
| Split intervals clipped | Both morning cards show their full intervals, names and applicable booking mark. |
| Anytime jumped to midnight | Saving Kaya toast kept the scroll offset at 402 px. A short Anytime strip stays visible. Taller strips scroll with the agenda to leave room for timed visits. |
| Repeating dark mode arrows | Library type, day count and Grid zoom each show one arrow. |

The full local Playwright run passed 162 checks with Chrome and the fictional cloud fixture. Five focused checks passed again after final adjustments. The duplicate-name check follows the same occurrence through Anytime, a one-hour drop, a keyboard date and time change, Undo, Redo and reopening. Coverage includes booking preferences, nested visits, attendance, time zones, stays and shared access. Type checking and the optimized local build passed. Phone checks used Chrome emulation. Physical devices and hosted accounts remain unverified.
