# Messages: the plan

**Status: live since 2026-12-22, channels like Slack included, not yet tried with two real accounts. Photos switched on 2026-12-26, for 18 and over to add.** What happened is in `LOG.md`. Club channels and messages between friends. The drawings are `design/friends-pond-chat.jpg` (screens 6 to 8, approved) and `design/messages.jpg` (approved by the owner 2026-12-22, with Report moved somewhere quieter). `ROADMAP.md` stays the source of truth for what was decided.

## What a skater gets

- **Sign in and everything is there**, on any phone, with no code to keep (the owner). Someone new in a channel can read all of it from the start (the owner).
- **Channels** in a club: open ones anyone in it can make, and locked ones only the people invited know about. Everyone posts in **# general**, and the president can post there as the club.
- **Messages between two friends** who both accepted. Never between an adult and someone under 18.
- **Messages between two clubmates who are both 18 or over**, without being friends (the owner, 2026-12-24, `0079`). Each can switch it off under Club members. Under 18 stays friends only. A block, or one of them leaving the club, ends the chat.
- **No bubbles** (the owner, 2026-12-26): everyone's messages start at the left, yours too, with a small picture, the name and the time, and the words straight on the page. Several in a row from one person show the picture once.
- **A time on every message, and the date on a very thin line above each day's first message** (the owner): "Dec 26th". A day nobody wrote on has no line. Times come from the server's clock and show in the phone's own time zone. Midnight starts a new day.
- **The list shows each chat's newest line** (`0069`, drawn and approved 2026-12-23): who wrote it, the start of it, and when. Looking at the list marks nothing as read.
- **Reply in a thread** (the owner). Under the message: "2 replies", with small pictures of who replied and when the last one came. On a phone that opens a page with only that message and its replies, and Back returns to the same message in the chat; on a computer it opens beside the chat. Everyone in the chat can read its threads: a thread is never a private side room.
- **Forward** (the owner) a channel's message to any chat you can already write in, with a line of your own if you like. Messages between two friends can't be forwarded at all, by either of them.
- **React** (the owner) with one of six: 👍 ❤️ 😂 🎉 ⛸️ 🔥, or any other emoji (the owner, 2026-12-26, `0095`): the 7th button opens the phone's own keyboard, and a computer shows them all. They sit just below the message. Tap your own again to take it back. "Who reacted" shows everyone in the chat who put which.
- **Copy** any message's words. **Delete your own** with the others. **Report and block** sit behind a small ⋯ on every message, away from the reactions (the owner: next to them, they are a downer). Nobody else's: only the club's president can also delete what someone else wrote, in the channels they can read (the owner, 2026-12-26). **What stays (the owner, 2026-12-26):** a deleted photo leaves one line, "glide_owl deleted a photo"; a deleted message leaves nothing, unless people replied to it.
- **@ someone by their name** (the owner, 2026-12-26: a username "would be hard to remember"). Type @ and the start of a name, pick the person, and it reads "@Grace Obi" to everyone. What is kept is still the username, and each reader sees the name they may know that person by: for someone under 18, only the first name.
- **Every message sends an alert** (the owner, 2026-12-26, `0096`: "We can not rely on people needing to check"): each message in a channel you're in, and each direct message. A reply in a thread alerts the people in that thread and anyone it names with an @. One chat rings a phone at most once every 15 seconds. With the chat open in front of you, it rings only if you haven't read it 20 seconds later. If Apple's or Google's alert service doesn't take an alert, it is tried again, seven times over about four and a half hours.
- **An alert** says only "New message in Skate Lodge", or "Someone mentioned you in Skate Lodge": never the words or a name.
- **Alerts are per phone.** Each person turns them on once on each device, and on an iPhone Skate Lodge has to be on the Home Screen first; no website can get around either. Messages shows a card with one button until they're on.

## Who can read a message

**The people in the chat, and Skate Lodge's server** (the owner, 2026-12-22: "Just sign in, like Slack"). This replaces the same day's "only the people in it", which needed a code to save and a library to download.

- **The app shows a chat only to the people in it.** The database checks this on every request, whatever the page asks for.
- **Words are locked before they are stored**, with a key kept in Doppler and the server's settings, never in the database. So a copy of the database alone shows no words.
- **Skate Lodge could read them**, because its server holds that key. The app and the privacy page say so in plain words. The rule: a message is opened only when someone in the chat reports it, and only that message and, if they tick it, the five before it. There is no page for browsing chats, and each opening is written down.
- **Skate Lodge also sees** who is in which chat, and when each message was sent.

## What a stranger could do with this

Nothing directly: every chat needs an accepted friend, an adult clubmate or a club membership, checked each time. What someone could try:

| They try | What stops it |
|---|---|
| Reading a chat they aren't in, by changing a number in a request | The database gives out a chat only to its members, and refuses the same way whether or not it exists |
| An adult writing to a young skater alone | The server refuses, from both accounts' ages. If one friend turns 18 before the other, the chat closes to new messages |
| Reading a chat through the list's newest line | The database gives a line only for a chat that person could open right now, by the same check. A deleted message, or one from someone they blocked, is never the line. The server sends at most the first 90 characters, and the page keeps them only while it's open |
| Using a thread, a reaction or a forward to get around that | All go through the same check as a message |
| Joining a club to write to its people | Someone has to let them in or give them the club's code. Both must be 18 or over, both must have it switched on, and one account gets 20 tries a day, refused ones too. Block and report are on every card and message |
| Finding out who is under 18 | Every clubmate has the same Direct message button, and trying gives one answer whether they're under 18, switched it off, or removed you. Most adults leave it on, so someone who tries and is refused can still guess. Making the switch off to start would hide it better: the owner's choice |
| Writing again after being removed or blocked | Only the one who removed or blocked can open the chat again, for the 60 days it's kept. Becoming friends again opens it for both |
| Forwarding private words | The server refuses to forward from a direct message. Nothing can stop a screenshot |
| Making up a forward ("look what they said") | The server copies the original itself. The page only says which message |
| Learning about a channel through a forward | Its name and the writer's show only to people who can read that channel. Anyone else sees "Forwarded" |
| Joining a channel to read old words | Only a club admin's invite lets anyone in. The channel says that new members can read everything |
| Lying in a report | The server opens the stored message itself, so the words can't be changed |
| Sending words, a link or something rude as a "reaction" | The database takes exactly one emoji and nothing else, not the middle finger, and only a real country's flag. Everyone in the chat can see who reacted with what, without the people a block hides from them. One person can put 10 on a message, and a message holds 40 different ones |
| Flooding a chat | A limit a minute and a day. Reactions and forwards count |
| Writing something that runs on another phone | Words are only ever put on the page as text. Links aren't made tappable at first |
| Deleting a message, unfriending or blocking so it can't be reported | Any of those can still be reported. A deleted message's words are kept 14 days for that, shown to nobody. Since `0093` a deleted message leaves nothing in the chat, so it is reported from the line at the top ("Who can read this", then "Report a deleted message"), which lists who wrote it and when, 50 at a time, so deleting more never hides one. Since `0094` a block made after the message takes nothing off that list |
| An admin deleting the channel, or removing the reader, so it can't be reported | What the reader had seen can still be reported for 14 days |
| Blocking a club's admins, to write what they can't see | They see an empty place, with no name or words, and can delete it. They can report it too, and nothing they can read afterwards says whose it was (`0094`); the owner sees it |
| Making a club for one adult and one teen | A club's channels take new messages only while it has four or more members, whatever their ages. The owner can open one club's channels from its first member, and has chosen to for UW Figure Skating (2026-12-22): there, an adult and a teen could be the only two |
| Staying after being removed | Checked on every request, so it ends at once |
| Stealing the database | The words are locked with a key that isn't in it |
| Taking a phone | Words aren't kept on the phone. Signing out ends it |

## How it is built

1. **Sending:** the page gives the words to a function on our server. It locks them with Node's own AES-256-GCM, tied to its chat and that one message, so locked words moved anywhere else don't open, and stores them through a database function that checks who is asking.
2. **Reading:** the same function asks the database for the messages as that skater, so the database's rules decide, then unlocks them.
3. **The key** has a number, so it can be changed later without losing old messages. **Losing the key loses every message**, so Doppler keeps it, and it is never deleted while messages use it.
4. **A switch** turns all messages off at once, like the others.
5. **No library.** Everything used is already part of Node and Supabase.

New messages arrive by asking every 4 seconds, only while the chat is on screen (every 15 after three quiet minutes). Supabase's live connection could replace this later.

The pieces: `app/supabase/migrations/0054_messages.sql` (who may do what), `app/server/messages.js` and `app/api/messages.js` (the lock), `app/tools/messages-key.mjs` (makes the key), `app/public/messages.html` with `js/messages.js` and `js/messages/` (the page).

## Order of work

1. The database: chats, messages, threads, reactions, forwards, limits, block, report, the switch. Tests that try to break in.
2. The server function that locks and unlocks. The owner makes one new key in Doppler.
3. Messages between friends, with dates, times, reactions and threads. (Channels were built in the same step, so the separate review covered both, before anything went live.)
4. Channels, announcements and forwarding.
5. Alerts, "Download everything", starting fresh, deleting an account, and the privacy page.
6. A second separate review of the whole, then a try with two real accounts on two phones.

## Channels like Slack (live since 2026-12-22, photos on since 2026-12-26)

Drawn in `design/club-channels.jpg`, approved by the owner ("Yes, build it"). What was decided is in `ROADMAP.md`. The pieces: `app/supabase/migrations/0056_club_channels.sql`, `app/server/picture.js` (cleans a photo), and `js/messages/` (`words.js`, `channel.js`, `pictures.js`).

**What could a stranger do with this?** Nothing: every part needs a club membership, checked by the database each time. What someone inside could try:

| They try | What stops it |
|---|---|
| Finding a locked channel's name or members | It is left out of every list, count, alert and error for anyone not in it. Making a channel with the same name works, so a refusal never gives it away |
| Reading what was said before being invited, or after leaving | Invited people read everything in it, as in open channels, and the sheet says so before inviting. Leaving or being removed ends it at once |
| Taking words out of a locked channel | Nothing in it can be forwarded. A screenshot can't be stopped |
| Inviting someone who blocked them | Refused with the same words as any other failure |
| Using a locked channel to be alone with someone under 18 | Four people are needed, unless the owner has turned that club's switch on. **Where it is on, this is allowed**, by the owner's choice; reporting still works |
| Posting as the club | Only the president can, checked by the database when it is sent. The club's history keeps who sent it, and a report reaches the real person |
| Filling everyone's phones with alerts | 20 messages a minute and 500 a day each, and one chat rings a phone at most once every 15 seconds (every 5 minutes after 500 rings in a day), however messages are sent and deleted. Blocking or leaving stops it at once |
| Sending a bad link | The real address is shown and asked about before leaving. Only https. Nothing is fetched |
| Hiding something in a photo | Only a picture, with a size limit. The server saves its own fresh copy, which drops where it was taken and stops a disguised file |
| Getting at a photo by its address | Photos are private and locked like words, and only opened for someone who can read that chat |
| Someone under 18 adding a photo | Refused by the database (`0092`), and the Photo button isn't there for them. Ages are what each person picked, not proven. They still see the photos in their channels |
| Posting a harmful photo | Report works on photos, and keeps the photo for the owner to see. The law's part is below |
| Guessing a club's link, or passing it on | Ten random letters, and a limit on tries. By default the president says yes to each person, and everyone joins as a skater. It shows the club's name and logo, never who is in it |
| Coming back after being removed or told no | The link gives the same answer as a new ask, and the president isn't asked again. Someone removed needs a one-person invite. Someone told no can ask again after 30 days |
| Finding out who wrote a post from the club | Members are only ever given the club's name, in the chat, after reporting it, and in their own download |
| Using up everyone's photo space | A limit for one person (about 40 MB), one club (125 MB) and the whole site (250 MB) |
| Claiming to be on the board | Only the president gives a title, and "President" can't be given at all |

## A member's own photo (live and switched on 2026-12-26)

Drawn in `design/club-photos.jpg`. The pieces: `app/supabase/migrations/0091_board_and_photos.sql`, `set-face`, `faces` and `reported-face` in `app/server/messages.js`, `js/club/faces.js` and `js/team/photo.js`. It uses the same switch as photos in channels.

It shows in the club's pages, its channels and its member list. A direct message shows the skater, also between two clubmates. Each photo is 320 by 320, at most 60 KB, cleaned like a channel photo, and locked to its club: moved to another club, it doesn't open. The database picks which ones each person may see, and nothing of them is kept on a phone. All photos of this kind together may use about 40 MB. A reported one is hidden at once and waits on Reports, with the same steps as below. One the owner found fine can't be hidden again by reporting it again.

## If someone reports a photo of a child being abused

Read on 2026-12-22 from US law (18 U.S.C. 2258A, at law.cornell.edu) and missingkids.org. **This isn't legal advice.**

- A service that learns of what appears to be child sexual abuse material must report it to NCMEC's CyberTipline **as soon as reasonably possible**: report.cybertip.org, or 1-800-843-5678.
- What was reported must be kept for **one year**, in a secure place few people can reach.
- There is no duty to look through what people post.
- Knowingly not reporting can be fined, up to $600,000 the first time for a smaller service.

On Reports, a reported photo stays closed until the owner taps it. Under it are the steps, and a button that keeps a locked copy for a year.

The owner said on 2026-12-26 that they have read this.

**Registering with NCMEC** (looked up 2026-12-26 through web searches; NCMEC's own page was not opened): a copy of its CyberTipline page saved in 2017 says a US company that offers this kind of service to the public may register by emailing its name, company name, phone number and email address to espteam@ncmec.org, and someone writes back to finish it. That address may be out of date. Anyone can report through the public form without registering, but testimony to the US Senate says people who report as the public don't have the legal protection registered services have when they send the actual picture.

**Not confirmed:** whether a small club site counts as a "provider" under that law (we act as if it does), and whether that address still works. The owner decided on 2026-12-26 to switch photos on without registering first, as Skate Lodge is a personal project and not a company. The page says such a service "may" register, and the public form needs no registration. The duty to report doesn't mention being a company, so we still act as if it applies. The owner switched photos on the same day, after `0092` and the pages were live.
