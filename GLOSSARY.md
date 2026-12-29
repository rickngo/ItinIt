# ItinIt

Travelers organize trips and decide when to visit the places they have saved.

## Language

**Trip**:
Time away with its own dates, saved ideas, **Itinerary** and sharing settings.

**Traveler**:
A person included in a **Trip**. Someone can plan for a traveler before that traveler signs in.

**Unlinked traveler**:
A **Traveler** whose profile on this **Trip** has no account attached.

**Traveler link**:
The association between an account and the **Traveler** it represents on one **Trip**. Viewing someone else's itinerary leaves this association unchanged.

**Owner**:
The person whose account a shared **Trip** belongs to. Each trip has one.
_Avoid_: Admin, host

**Editor**:
A person the **Owner** has invited to change a **Trip**. An editor may or may not be a **Traveler** on it.
_Avoid_: Collaborator, member

**Invite link**:
An address that lets anyone who has it become an **Editor** of a **Trip** after signing in.
_Avoid_: Share link, join link

**View link**:
An address that lets anyone who has it read a **Trip**'s schedule without an account.
_Avoid_: Public link, share link, invitation

**Itinerary**:
The plan for a **Trip**, including visits, transport and overnight stays.

**Agenda**:
The day-by-day view of an **Itinerary** that travelers use to see and change their plans.

**Library**:
The saved activities and places to stay of a **Trip**. They stay in the library when added to the **Itinerary**.
_Avoid_: Collection

**Item**:
Anything on the **Itinerary**: a **Visit**, a **Stay** or an idea for a day without a time. The code uses this word; the app names the kind.
_Avoid_: Entry

**Planning hours**:
The usual span of a traveler’s day. Plans can start or finish outside these hours.

**Gap**:
An interval between timed plans with nothing scheduled. Travel between locations may still take up some or all of that time.

**Activity**:
A saved idea for something to do on a **Trip**, including a meal. Its name, location, category, optional usual duration, research notes and traveler interest are shared across its visits.

**Visit**:
One occurrence of an **Activity** in an **Itinerary**. Each visit has its own schedule, notes and booking details.

**Quick item**:
Something on the **Itinerary** that isn’t a saved **Activity**, such as a walk or picking up a rental car. It exists only there.
_Avoid_: Note, task, event

**Parent activity**:
A **Visit** that can hold other **Visits** and possible stops, such as exploring an area. What is inside is **part of** it.
_Avoid_: Outing, region block

**Confirmed booking**:
A reservation made with a provider. Its confirmed date, time and time zone can differ from the current plan in the **Itinerary**.

**Place to stay**:
A saved place where the group can spend the night, such as a hotel, guesthouse or apartment. Saving it does not commit the group to dates.
_Avoid_: Hotel (except as a type), accommodation

**Stay**:
A period at one **Place to stay**, from check-in through the night before checkout. A stay can be planned before it has a **Confirmed booking**.

**Transport**:
Travel from an origin to a destination across one or more **Legs**. It can be assigned to a day before the traveler knows the times.
_Avoid_: Journey

**Leg**:
One segment of **Transport** with its own departure, arrival, mode of transport, passengers and optional booking.
_Avoid_: Part

**Separate plans**:
A period of a **Trip** when travelers follow two or more parallel **Paths**. It can last part of a day or span several days.
_Avoid_: Split

**Path**:
The plan followed by one traveler or several travelers together during **Separate plans**. It can include **Visits**, **Transport** and **Stays**. Several paths can share a single **Visit**.

**Linked visit**:
A single **Visit** shared across separate plans. Participants share its schedule, visit notes and any **Confirmed booking**, subject to their access.

**Option**:
One of several being considered for the same place in the **Itinerary**. Choosing between options is a separate decision from dividing travelers into **Paths**.
_Avoid_: Alternative
