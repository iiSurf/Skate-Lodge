# Club life: fundraisers, volunteer hours, a calendar and team orders

**Status: built on the branch `club-life`, 2026-12-23, from the drawing (`design/club-life.jpg`) the owner approved the same day ("Yes, build it").** The database is `0060_club_life.sql`; the page is `/team`. `ROADMAP.md` says which details are the owner's and which are the agent's suggestions.

## Who can do what

| | Any member | Executive board | Team purchaser | President |
|---|---|---|---|---|
| See the calendar, set a reminder | Yes | Yes | Yes | Yes |
| Add, edit or remove a date | | | | Yes |
| Take a time at a fundraiser | Yes | Yes | Yes | Yes |
| Make a fundraiser and post it in a channel | | Yes | | Yes |
| Approve hours (never your own) | | Yes | | Yes |
| Set the quarter, the hours needed and who is on the competition team | | | | Yes |
| Order clothes | Yes | Yes | Yes | Yes |
| Make an order, move its deadline, see everyone's choices, mark who has paid | | | Yes | Yes |
| Tick who came to a calendar event (never yourself) | | Yes | | Yes |
| See the executive board's page, and someone's card | Yes | Yes | Yes | Yes |
| Write a card (only your own) | | Yes | | Yes |
| Give a title and jobs, start a new year's board, clear someone's card | | | | Yes |

A title is only words, so it gives no powers. The president switches a member's jobs on under the title: "Fundraisers and hours" (the executive board), "Team orders" (runs them), "Locked channels" (can make them) and "Competition team" (has hours to do each quarter). Picking one of the board's positions switches on Fundraisers and hours and Locked channels, and Co-Fundraiser also Team orders; the president can change them before saving (2026-12-26). A new board does the same for everyone new on it.

## How each part works

- **Fundraisers.** A name, place, day and times, cut into slots, with how many people each needs. A member taps a slot and types the name to show. The club sees that name. The account behind it is kept with it, so the hours reach the right person.
- **Hours.** After a fundraiser, the board marks who came and corrects the minutes. Only approved minutes count as served; the rest shows as waiting. A skater can also send in other volunteering for approval. Hours are kept as whole minutes, for one quarter each.
- **Calendar.** The seven kinds in the owner's own calendar: Fundraisers, Team bonding, Registration deadlines, Collegiate, Team practice, Competitions, Other. Fundraisers and order deadlines appear by themselves. Only the president adds, changes and removes.
- **How it looks** (`0101`, 2026-12-29; `design/club-calendar.jpg`). Month, Week and Schedule, on Home and on its own page. An event can end at a time, come back every week until a day (at least a week on, at most 371 days), and have one of 12 colors; without one it takes its kind's. Changing or removing one that comes back asks: only this one, or this one and those after it. Each member can hide kinds and show their own ice picks beside the club's events. That choice stays on their own device.
- **Reminders.** Each member picks their own for a date. If the date or deadline moves, the reminder moves with it. The database looks every 5 minutes and rings the site when one is due (0062), so an alert should come within about 5 minutes of its time. GitHub's job is only the spare.
- **On a phone's calendar.** Each member can have one private link per club that their phone's calendar follows (`/api/club-dates`). It gives the club's name, and what, when and where, never who signed up. They can replace it or turn it off, and it stops when they leave. Any one date can also be added by itself, as a copy.
- **Team orders.** Women's and men's pages, each item with a picture, sizes and a price; then a total and the purchaser's own words about paying. **Skate Lodge never takes or holds money.** A choice can be changed until the deadline, then it's locked. The purchaser can move the deadline later, which opens it again.

- **The executive board's page** (`0091`, 2026-12-26; `design/our-board-2.jpg`). Everyone the president has given the board's job stands on a step of ice, the president on the gold one. Their card says their title, the year they were voted in for, their year in school, and one fun fact or team memory. A new year's board is one save: the old jobs stop and the new ones start in the same moment, or nothing changes. Someone who stays is asked for a fresh card. Their title also shows in a gold bar on their own Home.
- **Your picture** (`0091`; `design/club-photos.jpg`). A member of 18 or over can show their own photo in the club in place of their skater. **Live, and switched on 2026-12-26** with the photos in channels. Everyone else's pictures in a club follow the same age rule (`0092`).
- **Who came.** Once a calendar event is over, the board ticks who came. At a fundraiser, the times the board approves count. Each skater gets 40 XP, for one event a day, and it counts toward six trophies (`0061_club_rewards.sql`).
- **Someone who has left.** Whoever runs orders can take their order off, never a member's. If they had paid, that stays on the list until it's marked as given back, or the order clears 14 days after it closes (`0090`).
- **Paid.** The purchaser or president ticks who has paid. It's only their note: Skate Lodge can't see the club's account. The amount is kept with the tick, so an order changed later shows what's still owed.

## What could a stranger do with this?

A stranger can do nothing: every part needs a membership, checked by the database on each request. What someone inside could try:

| They try | What stops it |
|---|---|
| Making up their own hours | Only approved minutes count. The database refuses anyone approving their own, the president included |
| A friend on the board approving too much | Never longer than the time sent in or the slot without a written reason; the club's history says who approved what |
| Learning where a young skater will be, and when | Only the club sees who took a slot. An account under 18 shows its first name there (0064; before, its username). The sign-up is never on a public page, and names on past fundraisers are hidden from members |
| Typing something unkind, or someone else's name | The blocked-word check; the username is one tap away; the board can clear it; it can be reported |
| Sending people's money somewhere else | The "how to pay" words are shown with who wrote them and when they last changed, and a change is written in the club's history. Links are https only, shown in full, and ask before opening |
| Seeing someone who blocked them | A taken place with no name, for the board too, until that time is over. Then the board sees it, because the hours need approving. The purchaser and president see every order |
| Guessing or finding someone's calendar link | It is 43 random letters, one per member and club, and it only shows the club's name, and what, when and where. A wrong, old or ended link gives an empty calendar, always the same. If one gets out, the member replaces it |
| Keeping a job by blocking the president | The president always sees who holds a job, and can take it away |
| Learning someone's clothing size | Only the purchaser, the president and the person see an order |
| Uploading a harmful picture | Pictures of clothes only, from the purchaser or president, redrawn as a plain picture on the way in, with a size limit, and reportable |
| Adding or changing an event without being the president | The database asks who the president is each time, for one event and for every week of one. Hiding the buttons is never the only check |
| Filling the calendar with an event that never ends | It needs a last day, and each week counts toward the club's 1,000 |
| Flooding the club | Limits a day on fundraisers, dates, orders and posts |
| Reading a lock screen | Alerts say only that something on the club's calendar is coming up |
| Staying after being removed | Every part checks membership each time |
| Making up events to collect XP | A club needs four members. Nobody ticks themself. One event a day gives XP, only once it's over, and only for people who were members then. Ticks close after 14 days |
| Writing something unkind on their board card | The blocked-word check, a limit of 120 characters, reporting, and the president can clear it. The president can't write one for them |
| Staying on the board after the vote | A new board takes every old job away in the same save |
| Leaving a club with no president | A new board can't be saved without exactly one, who is a member |
| Putting up a harmful photo, or one of somebody else | 18 and over only, checked by the database. A reported one is hidden from everyone at once, and they can't add another until the owner has looked. The president can take one down. A saved copy or a screenshot can't be stopped |
| Marking their own order as paid | Only the purchaser and president can. If they mark their own, the president sees it in the club's history |
| Naming a club after UW Figure Skating for the clothes | A switch only the owner has decides it, never a name |

An order's pictures, things, prices and sizes are deleted 14 days after it closes; who ordered, and who still owes, after 90. Approved hours stay for the school year.

## Order of building

1. The "Executive board" and "Team purchaser" ticks, the calendar and reminders.
2. Fundraisers, slots and posting to a channel.
3. Quarters and hours.
4. Team orders.

Each ends with its own separate review, since all four touch permissions, and orders touch uploads.
