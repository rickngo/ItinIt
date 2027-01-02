# Decisions

What was chosen on purpose, and why. The app and its [tests](test-requirements.md) show how things work. This page holds what they can't show, so that nobody “improves” a choice by accident. Sizes, colors and controls are in [DESIGN.md](../DESIGN.md), and what is still open is in the [backlog](backlog.md).

Ask Rick before changing anything here. Add a decision when Rick makes one, with its reason. Leave out how it is built.

## The whole app

- **One word for each thing, in the app, the code and the database:** stay, place to stay, transport, leg, separate plans and option, as in the [glossary](../GLOSSARY.md). Not every place to stay is a hotel, and two words for one thing made both the app and the code harder to follow. **Hotel** stays as one type beside Guesthouse and Apartment.
- **A name is enough to start.** Every other detail is optional and can wait. Comparing, customizing and group controls appear only when somebody asks for them. A weekend trip must stay as easy as a two-week trip for six.
- **Travelers decide what moves.** Never rearrange the day or later days automatically, even when a gap shrinks or plans overlap. Show the overlap and let people keep it.
- **ItinIt never changes a real reservation.** Moving or removing a booked plan asks first, always, and keeps the original date and time. Copies carry no booking.
- **Nothing gets lost.** What somebody typed survives a failed save, a closed panel and a friend's edit. Undo covers only your own changes in the open page.
- **A failed save takes back only the edits that build on it.** An unrelated edit made just after is still saved, because undoing it on screen had no reason.
- **Desktop first for planning, the phone for the trip itself.** The phone is for checking what comes next, finding the way and small changes. It has [its own layout](../DESIGN.md#phones).
- **What works today stays** unless Rick agrees to remove it.
- **Lists start sorted from A to Z, and light or dark follows the device,** until somebody chooses otherwise, so that nothing depends on the order things were saved.
- **No photos of destinations in the planner.** Dates, times and activities come first.
- **Categories are fixed.** Travelers can't add their own, only subcategories. Temples, castles and other heritage are Sightseeing. Custom ways to travel are allowed.
- **Subcategories of food say what you eat,** such as ramen, pho or curry. Restaurant said nothing about a meal and was removed. A meal that fits none is General.
- **Travelers can add their own subcategories.** They belong to the trip, so friends can choose them too, and last as long as something uses them, like regions. So there is no list to manage.
- **Places have two flexible levels, Region and Subregion.** Not country, city and district. Never guess the order of a trip from its regions. An empty one says **Add region** or **Add subregion**, because a dash didn’t say what was missing, and a question mark gives an example.
- **Four themes that differ only in colors, fonts and artwork.** Calm is the accessible one. The look belongs to the account, not to the trip, and category colors belong to one trip on one device. **Profile** stays a pop-up, and everything in it waits for **Save changes**. A new look shows right away as a preview. Appearance used to save by itself between fields that didn’t.

## Calendar

- **The trip opens on the itinerary,** with days side by side and time from top to bottom, so openings can be compared.
- **Auto changes the number of days, not their width.** Big screens show more days instead of wider ones.
- **The calendar grows with the browser’s text size.** Hours get taller and days wider, so Auto shows fewer of them. Otherwise names and times are cut off for those who need larger text most.
- **The menu's place depends only on the window's width,** so opening a panel never moves it or the calendar.
- **A stay that isn’t for everyone shows how many people it is for,** and their names open over it. Circles there took the room of the stay’s name. With Everyone chosen, a line also says who has no stay yet.
- **The Stay row is divided by day,** with check-in and checkout marked, however many stays there are. No bar across several days.
- **The Stay row closes like the Anytime row,** to one line a day, because it takes room from the hours. The line shows where you sleep that night, and an arrow on a day with more, such as a checkout. A “+1” there looked like one more person beside the number of people.
- **Free time stays quiet** until somebody points at it. On a touch screen the first tap shows the controls and the next one uses them, because otherwise they fill every gap.
- **On a phone the whole trip opens first,** and today during the trip. Holding a plan lifts it, so that scrolling never moves or resizes anything by accident.
- **Only a change you could miss is animated:** where a plan went, what Undo did and what a friend changed. Nothing bounces, and no animation makes anybody wait.
- **A day is named after where you are.** The regions of its activities come first, then your stay’s, then the city where transport brings you, which stays on the days after. A layover doesn’t count, and a day in the air has no name. It never says “Day plan”, which told nobody anything. Of two days with one date, the second shows its time zone only when no place is known.
- **The calendar opens at the planning hours,** and scrolls up to the start of the day. One flight just after midnight used to push the whole day down behind hours of blank space. Earlier plans stand in a row of their own right above the hours, with their time, so that a flight in the night is never missed. Rick chose it over an arrow that floats over the calendar. The row is there only when some day has an earlier plan, and is closed to one line a day until opened.
- **Whenever planning hours or any plan on the trip pass midnight, each day runs from that end hour to the same hour the next morning,** such as 2 AM to 2 AM for 7 AM–2 AM or for a flight home over the date line that leaves after midnight. After-midnight plans stand under the evening before and overnight plans carry on across midnight into those rows; Rick chose to keep those after-midnight plans in the next day’s Earlier row too so they are never missed. Using the same cutoff across every day keeps flights and late plans consistent even when Planning hours still end at midnight. Desktop List view follows the same cutoff so Grid and List agree, while Whole trip on a phone stays midnight to midnight. On the first day of the trip, a plan before that hour stays on the first day and the grid scrolls up to 12 AM rather than adding a day before the trip.
- **The calendar never scrolls by itself while somebody plans,** also not to the current time. Holding something at its edge is asking for it, whether that is a plan, new transport or separate plans.
- **A stop after midnight belongs to the evening before.**
- **Right-clicking a plan opens a small menu** with Edit, Move to day, Duplicate, Plan separately, Add options and Remove, each only where its panel offers it. Free time offers what can be added there. Directions and Shift time are left out to keep it short. It never opens by touch, because holding a card lifts it, and Ctrl-click on a Mac still selects. Rows in the sidebar and on the Activities, Stays and Transport pages have it too. Day headers don’t, because a click does the main thing there. Trips and travelers don’t, because a slip would cost too much.
- **View settings belong to the person and the device.** They never change what friends see.

## Activities and visits

- **An activity is saved once and can be visited many times.** Name, address and research belong to the activity. Times, booking and visit notes belong to the visit. Removing a visit keeps the activity.
- **A visit lasts an hour unless the activity has a usual duration.** That duration is optional and starts empty.
- **One panel for everything on the itinerary.** Each detail is a line that saves by itself, outlined like a field so that people see it can be edited.
- **Quick items are only on the itinerary.** They are for small things such as a walk or picking up a rental car, and replaced reusable activities. Removing one deletes it. Anything that changes the time zone is transport instead.
- **An Anytime item can be for some travelers, and isn’t on anyone else’s calendar.** Not everybody does everything, also on a day without separate plans, so travelers decide whether it applies to them. It starts for everyone. **Not for me** takes it off your calendar, and **Join** is on the itinerary of a friend who goes. An outline of it on your own calendar and a line that counts the hidden ones were turned down.
- **A parent activity is an ordinary activity that holds others.** It needs no region. A parent can't go inside a parent and can't have options or a separate plan. Going back to a single activity asks what happens to what is inside, and booked visits always stay on the calendar.
- **The question before moving a parent can be turned off, but never for bookings.**
- **Options can stay undecided for as long as people like.** Any editor can choose, and the others stay as backups. Choosing never confirms a booking. The same goes for compared places to stay.
- **Interest is the only way to set priorities.** There are no priority levels.
- **A heart that couldn't be saved** says so and offers Reload interest, not Retry. The traveler taps the heart again.
- **A new activity stays at the top of the list until dismissed,** even when it doesn't match the filters. It never disappears on a timer.
- **Something new has one button that saves it.** Nothing is saved before that. Afterwards changes save by themselves and the panel says Saved, because it wasn’t clear when something was saved.
- **Everything new is added in one small window where the plus was pressed:** activities, stays, saved places to stay and transport, with only what is needed to start. More details opens the side panel. The panel far from the plus, with types that opened by themselves, held travelers by the hand and covered the other details.
- **A plus keeps new and saved apart:** a New activity or New stay button, and below it the saved ones with their own search. One box for both looked like a search only.
- **A new activity or place to stay gets a type suggested from words in its name,** and is General when none fits. It can be added without choosing one, and a type somebody picks is never replaced. The words are a list in the app, so the name isn’t sent anywhere.
- **A saved place to stay fills in a new stay but doesn’t add it,** because a stay needs a checkout and a guess could give the wrong nights.
- **The place you just stayed at extends that stay,** also when its name is typed, or the night before it. A switch keeps it separate, for a second reservation. Two stays in a row looked like checking out and back in.
- **Enter on a name that isn’t saved yet starts a new activity.** A quick item is the second choice, because it never reaches the list of activities.
- **Bookings can be pasted from a traveler’s own AI,** from the bottom of Add transport and Add stay. ItinIt gives the prompt and reads the reply, so it needs no AI of its own and gets no booking documents. One reply can hold several stays and transport. Nothing is added before a review, and what the booking doesn’t say stays empty instead of being guessed.
- **A pasted time stays as the booking shows it.** The airport or city gives the time zone, and an unknown place asks for it.
- **Adding many activities at once stays out of the way.** One name at a time is the main way.

## Map

- **The map shows where things are,** so that people see whether a day zigzags and which saved ideas are near it. During the trip it shows the day’s stops. Directions open in Google Maps, because ItinIt doesn’t need to do everything.
- **It opens beside the calendar and on the Activities page,** where **Map** is a third choice after List and Cards. In both places it stays closed until somebody opens it. On a phone, One day has a button that shows that day’s stops full screen.
- **It shows the visits and stays of the days in view,** and saved activities without a day in a quieter style.
- **Beside the calendar, people choose how many days the map shows:** all days on screen, one day or two days. Each day has its own color and numbered stops. All days shows when two days go to the same area, and one or two days keep the pins from crowding.
- **A thin straight line joins the stops of a day in order,** without routes or travel times. The line is enough to show a zigzag.
- **A pin opens the same details panel** as the activity does anywhere else, so there is nothing new to learn.
- **Typing a name or address suggests real places,** but choosing one is optional and typing by hand always works. What is typed there goes to Google.
- **Choosing a place fills in its name, address, region and subregion** in the usual fields, where people can change them, and they are saved with the trip. When Google names another region or subregion than somebody already entered in the details, a switch in the Address window offers **Yours** and **Google’s**, with theirs chosen first, because choosing an address used to replace it unasked. Google’s terms don’t clearly allow saving a name or address that comes from a place search. Rick chose it knowing that, because a planner has to show its plans, also offline. Ratings, photos and opening hours are never saved.
- **An address typed by hand gets a pin when there is one clear match.** Google gets the name with the address first. When it doesn’t know that name, as with “Tenryu-ji gardens”, an address with a number is tried alone. Without a number it is too vague for that. Everything without a pin is listed under **Not on the map**, so that nothing goes missing unnoticed. The Address line of its details says so too, once the map has looked, because nothing else told people that their address wasn’t found. It never asks Google just for this, and stays quiet when Google couldn’t answer.
- **A walk around Gion is an area, not a pin.** An area is a see-through rectangle, because Google describes areas that way and it fits long places. Google’s own outline of a neighborhood isn’t available to other apps. ItinIt decides by itself: first what somebody set by hand, then the chosen place, then the typed address, then the subregion. A typed address or subregion only gives an area when the name mentions it, as in Walk through Gion. An address that only repeats the region or subregion isn’t looked up, because Google then picks some business there. Morning coffee somewhere in a district has no known spot, so the map doesn’t pretend to know one. Anything more than 3 km across, such as a whole district or city, is never drawn by itself. What has no spot stays under **Not on the map**.
- **A parent activity is stop 4, and what is inside it 4a, 4b and so on.** The line of the day goes through what is inside when that has a place, and otherwise through the parent.
- **People can set the pin or area themselves** with **Edit on map**, or paste coordinates as the address. It is kept for good and never looked up, and the address can then describe the spot. Another place or address clears it, because it belonged to the old one. Saving without a change keeps Google’s position as Google’s, so that it is still refreshed after 30 days.
- **Google provides both the map and the places,** because finding the right restaurant matters most, and its places may not be shown on another company’s map. Open data, from OpenStreetMap and Overture, was considered: it may be saved freely and had 16 of the 17 places Rick had saved, but many duplicates of big sights, some far from the real one.
- **The map must never cost money.** The live site will have its own Google key with daily limits, and shows no map until then. Beta uses Google’s free Maps Demo Key, which has no card behind it and is only for testing, so beta can’t cost money or use up live’s share. ItinIt stops at 7,000 requests of each kind a month, because Google gives 10,000 and Rick wants to stay well under 8,000. Its daily limits are high enough for a group planning a trip together, and each person has one too, so that nobody uses up everyone’s share. At a limit the map or the suggestions stop until there is room again, and everything else keeps working.
- **ItinIt asks Google as little as it can.** Suggestions wait for three letters and a pause in typing. A place is looked up once when it is chosen, and a typed address again only after it changes. Positions may be kept for 30 days and are then refreshed only when somebody opens the map. The map loads only when it is opened and stays loaded while people switch days.
- **ItinIt counts its own requests to Google too,** per day and kind, without what people searched for, and stops before Google would charge. Google’s charts and emails are the second check: Rick gets an email when a day comes close to its limit, and when Google records any cost.
- **The map looks like ItinIt, not like Google Maps.** It has one quiet light style and one dark style for all themes, without Google’s place icons and buttons, so that people’s own places stand out. The pins and buttons are ours and follow the theme.
- **A Google Maps list comes in as a file** from Google Takeout, which people choose themselves. Names aren’t pasted. People check the matches before anything is added, and the same window opens from Activities and Stays. Hotels go to the saved places to stay without dates, restaurants and cafés to Food & drink, and the rest to activities. Each kind can be changed first.
- **A list’s places are never guessed.** The links in Google’s file name the exact place, so each is looked up once, without a search. What is already in the trip starts unticked and is looked up only when somebody ticks it. At a limit the rest can still be added, without an address. The file stays on the device, and only the places’ IDs go to the server.
- **The view link has no map.** Family can already read the schedule and where the group stays.

## Stays

- **Every night shows its stay.** Never one wide block for the whole stay.
- **With Everyone chosen, Stays shows the nights with circles or a table with a row for each place,** and people switch between the two. Transport has the same choice between its list and a table. Each device remembers it, and the table comes first.
- **A night counts as In transit only when one leg covers midnight to 5 am** where it leaves. Layovers and shorter legs added together don't count. Travelers can overrule it.
- **Several stays on one night are allowed.** Rooms within a stay are not planned yet.
- **Cancellation deadlines are flagged in the app from seven days ahead.** There are no notifications outside it.
- **Saved places to stay can keep a nightly price and a cancellation policy before dates or booking.** Adding or comparing a saved place pre-fills its nightly price into the stay option, and edits after that stay independent, like usual duration on activities.
- **Cancellation has its own line in a stay’s details,** holding the place’s cancellation policy and the stay’s **Cancel by** date, separate from **Booking** so adding cancellation terms never marks an unbooked stay as booked.
- **In Saved places to stay, unscheduled places show Add policy and Add price prompts when empty,** jumping straight to that field in the panel. View links never show prices or cancellation details.

## Transport and time zones

- **Times are local to where people are.** Before the first change of time zone, the trip shows the zone people leave from, so they see home time.
- **Creating a trip takes two steps, and the second is its main time zone,** with a short explanation of what it does and how Add transport changes it. Nothing else tells people that transport is how a trip gets another time zone.
- **The first and last day suggest transport there and back,** because nothing on an empty calendar said that it comes first. Each goes away once your itinerary has transport that day, however it was added, or when you close it. Stays need no suggestion, because every night already has Add stay.
- **Only transport changes the time zone.** Any kind can, also without times. Days have no time zone setting of their own.
- **Transport also sets the time zone of the day it leaves on,** when the itinerary was still in another one. A train in Bangkok shows that you are there, also after the flight to Bangkok is removed. The trip’s own time zone then applies only to the days before.
- **Plans keep their clock times.** Adding or changing transport never moves another plan to a different day or hour. The one exception is a booking whose zone somebody chose by hand.
- **Everyone's calendar and the view link follow the owner's clock.** View settings can follow another traveler. That row is always there, so that it doesn't come and go.
- **A line on the calendar shows where the time zone changes,** at the end of the transport that changes it, with the new zone’s name just above it on the transport’s card. It replaced a row above the hours that said the same thing far from where it happens. The name is on the card so that it stays in place when a plan starts right at the landing.
- **No home airport in Profile.** It only filled in the first and last flight.
- **A place sets the time zone and nothing else.** An unknown place, or one with several zones, leaves the choice to the traveler. Free text is always allowed.
- **A trip can end on the day a flight home lands, even when the ticket says it leaves the next day.** That happens over the date line, and the flight used to be refused.
- **A date shows twice when a flight lands before it leaves.** The second one is in the zone where it lands, and the hours in the air are gray, so that everything stands in the order it happens. A card for a landing ends at the landing. Cards that ran past it, and one card for the whole journey, were turned down because the order was hard to follow. A flight in the first hours after midnight stands at the end of the night before.
- **A time that comes twice is on the first of the two days,** unless a plan is put on the second one or its form says so.
- **The night of such a flight is not In transit** when it lands on or before the date it leaves, because the night comes after the landing.
- **Several legs are rows that open and close in place,** in Add transport and in the panel. Rick picked this over a small window for each leg, because adding and changing then look the same and an open leg doesn’t cover the others. Opening one doesn’t close another, and a leg is saved when it is left.
- **Each leg of transport has its own travelers and its own booking.** Transport can be saved for a day before anybody knows the times.

## Separate plans

- **Start from one traveler's itinerary.** Use people's names, not names for groups, except in the window that changes them. Everyone is an overview, and on the calendar it is for reading only. On Stays and Transport it can be edited, because a stay or transport says itself who it is for.
- **What began before the hours in view still says what it is.** The words of a card, and the sign and initials of separate plans, stay at the top of its visible part while the calendar scrolls. Opening such separate plans leaves the calendar where it is.
- **The card around separate plans is gray,** because a color on the calendar says what kind of plan it is. It shows everyone's initials and opens to the others' plans beside your own.
- **With Everyone chosen, cards in separate plans show initials,** because names don’t fit on short cards or on a phone.
- **Transport that differs makes separate plans automatically,** from the first departure to the last landing, because the group is apart for that whole time. Adding transport at the same time as the others’, or into the same city that day, puts only you on it and takes you off theirs. Cars, taxis and walks don’t count. Changing transport that is already there changes it for everyone on it. The plans follow the flights until somebody changes or ends them, and one Undo takes back both.
- **Separate plans that cross time zones can’t be dragged,** because their ends follow the flights. Their window still changes them, each end in its own time zone.
- **The card moves by its edge or any free time inside it,** so that people who grab the empty part of the card move it. A press there still adds an activity.
- **One window changes separate plans,** a grid with a row for each person and a column for each plan, because two or three windows in a row were confusing. Its columns are Plan A, Plan B and so on, short enough for four on a phone, and each heading opens the list of what the plan holds.
- **Nobody is left over.** Whoever doesn't join stays together in the original plan, and a new traveler joins that one until they choose otherwise.
- **Whoever leaves starts with an empty plan** unless they choose to share or copy the visits.
- **Bookings stay shared by default** when plans separate, and are never copied.
- **A visit that crosses the boundary stays shared and is flagged.** Never split or move it automatically.
- **Dragging an activity out of separate plans asks whether to share it with everyone,** because outside of them activities are for everyone. Typing a time outside of them, or making it longer than they last, asks the same. So does giving a time to an Anytime item that is for some. A plan moved to Anytime keeps its people and doesn’t ask.
- **Ending separate plans keeps every visit** unless somebody chooses otherwise.
- **The line that resizes separate plans looks like every other card’s,** centered inside the edge. Where cards end together, the height of the cursor decides which one is meant, because two lines at once looked wrong.
- **Different people at one visit is also a separate plan.** Outside of one, activities with a time are for everyone. Stays, transport and Anytime items can have their own travelers at any time.

## Travelers and accounts

- **A name never proves who somebody is.** A person links an account by choosing it, joining or creating the trip, or the owner corrects it. The likely match comes first and is never chosen automatically.
- **A friend who joins as a new traveler is asked who they go with,** for all separate plans at once, with the original plan chosen. The app used to decide this without saying so. Whoever takes the place of a traveler already on the trip keeps that traveler’s plans and isn’t asked.
- **Linking changes no plans and no access.** Switching, unlinking or removing access keeps the traveler and their plans.
- **Somebody can help plan without being a traveler,** and travelers don't need an account.
- **Everyone who can edit can delete a traveler without an account.** Plans that were only theirs go, and shared ones stay. This can't be undone, so it asks first and names the bookings.

## Sharing

[How sign-in and sharing work](sharing.md) has the details.

- **Every invited friend can edit the whole trip.** The group is small and plans together. Somebody who should only look gets the view link. A view-only role and approving each change were considered and set aside.
- **The invite link is the only way to invite.** Two ways were confusing, and an email invitation put a trip on somebody's list without asking. An invitation therefore can't be limited to one Google account, so removing a person also replaces the link.
- **One lasting invite link and one lasting view link per trip.** The owner can copy them again at any time, and only resetting replaces them. The database stores the links themselves, so anybody with full access to it could read them.
- **The view link shows the name and address of each stay,** so family knows where the group is. It never shows names, notes, prices, bookings or unplanned ideas.
- **Anyone with a Google account can sign in.** A stranger sees only their own trips.
- **One account can own 100 trips,** far more than anybody plans, so that a stranger who signs in can’t fill the database.
- **Trips live only in the cloud.** Signed-out visitors see no sample trip. An account without trips shows which Google address is in use, so that a friend notices a wrong one. On beta, **Use sample trip** fills in the fictional one.
- **Friends' changes appear live, but never disturb an edit in progress.**
- **Without a connection, the last trip can only be read.** Its page is simpler than the planner, which is an approved special case that the view link shares. Signing out erases the copy.
- **A trip with a damaged plan can only be read until that plan is removed,** after showing what is left of it. Planning around it would need a database that accepts broken trips, and a later save could then lose the plan without anybody noticing. Keeping the whole trip closed hides the plans that are fine. It uses the same page as a trip without a connection.
- **A damaged trip says so when it is opened,** not when the app starts, because the app loads only the trip that is open.
- **Owners delete a trip for good, right away,** after a warning that names who loses it. Editors can only leave.
- **Deleting an account passes shared trips to a friend the person picks.** Deleting them for everybody, or refusing until they are gone, were considered and set aside.
- **No restore points.** Undo works until the page reloads. Daily copies of each trip inside the app were considered and set aside.

## Sites and services

- **Every ID is a UUID, also in the database, and says nothing about what it belongs to.** A traveler’s ID used to hold their account’s ID, although a table already says who is linked to whom.
- **Send feedback is an icon in the header,** a speech bubble with an exclamation mark, and a line in the phone’s menu, so that friends find it when something goes wrong. It fits ideas as well as bugs.
- **Feedback is one text box and a picture of the page,** which the app takes. Nothing can be uploaded. What is open stays open behind it, so that the picture can show what is wrong there.
- **The feedback icon in the header stays lit while a window is open.** On the phone it takes the place of **More**. It is always in the same place and adds nothing to the windows. An icon in every window, and a small bar that waits until the right window is open, were considered and set aside.
- **An AI reads the feedback for Rick,** so the app has no list of reports, and nobody can read them through it. Each report keeps a status and a comment, to see what became of it.
- **Beta and the live site are fully separate,** each with its own database and Google client, so that a mistake on beta can't reach a real trip.
- **The app is stable before friends are invited.** There is no trial with one friend first.
- **The free Supabase plan for now.** Accepted risks: a project pauses after a week without activity, and Supabase makes no backups.
- **Google's sign-in screen names the Supabase address.** Changing that needs a custom domain. Tell friends to expect it.
- **Each kind of record has its own table,** with a column for each detail and no blocks of mixed data, so that the database itself guards values and links. A shared table with blocks was less code, but that is no reason to keep it.
- **The live site is released through a pull request** from `codex/beta` to `main`, which Rick approves by merging, so that everything going out is in one place and each release leaves a record. Beta takes direct pushes: nobody else reviews the code, so a pull request would only wait, and beta’s data can be reset.
- **A release converts all saved data at once,** and the app and the database know only the new form. Code that supports two forms makes both harder to change, and a few minutes without the live site are fine.
- **Beta’s data can be deleted at any time,** and copies kept offline on devices never hold back a change, because neither is the only copy of a real trip.
- **An app from before a change to saved trips has to reload.** Otherwise it could save a trip without the new details.
- **Keep the built-in date polyfill.** Swapping it was considered and turned down.
- **Browser tests only where a browser is needed,** and every test proves a line in the [requirements](test-requirements.md).
- **Browsers from spring 2024 and later work:** Safari 17.5, Chrome 123 and Firefox 125. One that can’t place a window beside its button opens it in the middle of the screen, because a friend may bring an older phone.
- **A sent link shows the sunrise from the app’s header** and nothing about the trip, because anybody in the chat can see it.
- **The code has no comments,** except for a cause outside it. AI writes all of it, and tends to explain away a workaround in a comment instead of fixing it.
- **Tests run in Chrome.** Safari’s engine is checked now and then instead of on every push, because it takes too much time.
